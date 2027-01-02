// Derives new evolutions from PokeAPI chains and writes work/x6r/stage/data/evos6.json.
// node tools/x6r_evos.mjs
import fs from 'node:fs';
import { W, SD, BASE, DB, STONES, REGIONAL, readJSON, writeLines, loadGame, clamp, learnPath, chainPath, isLegend, OLD_EVOS } from './x6r_lib.mjs';

const { SPECIES } = await loadGame();
const OLD = OLD_EVOS;
const st = readJSON(`${W}/state.json`); const NEW = new Set(st.sel.filter(id => st.src[id]));
const has = id => NEW.has(id) || !!SPECIES[id];
const formOf = id => ({ lycanroc: 'lycanroc-midnight', toxtricity: 'toxtricity-amped' })[id] || readJSON(`${W}/dex/${id}.json`, {}).form || id;

const REG = /-(alola|galar|hisui|paldea)/;
const isRegional = d => REG.test(d.required_pokemon_form?.name || '') || REG.test(d.evolved_pokemon_form?.name || '');
const regionalOnly = node => REGIONAL.has(node.species.name) || (node.evolution_details.length > 0 && node.evolution_details.every(isRegional));

const stoneOf = d => { const s = (d.item?.name || '').replace(/-stone$/, ''); return d.trigger?.name === 'use-item' && /-stone$/.test(d.item?.name || '') && STONES.includes(s) ? s : null; };
const TYPE_STONE = { fire: ['fire', 'sun'], water: ['water', 'ice'], electric: ['thunder', 'shiny'], grass: ['leaf', 'sun'], ice: ['ice', 'dawn'], psychic: ['dawn', 'moon', 'shiny'], fairy: ['shiny', 'moon', 'dawn'], ghost: ['dusk', 'moon'], dark: ['dusk', 'moon'], poison: ['dusk', 'moon'], dragon: ['dawn', 'moon', 'shiny'], rock: ['sun', 'moon'], ground: ['sun', 'moon'], steel: ['shiny', 'thunder'], fighting: ['sun', 'dawn'], flying: ['dawn', 'sun'], bug: ['leaf', 'sun'], normal: ['moon', 'shiny', 'sun'] };
const ITEM_STONE = { 'kings-rock': 'shiny', 'tart-apple': 'leaf', 'sweet-apple': 'sun', 'syrupy-apple': 'shiny', 'metal-coat': 'shiny', 'dragon-scale': 'water', 'protector': 'sun', 'electirizer': 'thunder', 'magmarizer': 'fire', 'reaper-cloth': 'dusk', 'prism-scale': 'water', 'deep-sea-tooth': 'water', 'deep-sea-scale': 'ice', 'whipped-dream': 'shiny', 'sachet': 'moon', 'cracked-pot': 'dusk', 'chipped-pot': 'dusk', 'auspicious-armor': 'fire', 'malicious-armor': 'dusk', 'scroll-of-darkness': 'dusk', 'scroll-of-waters': 'water', 'oval-stone': 'shiny', 'razor-claw': 'dusk', 'razor-fang': 'dusk', 'black-augurite': 'sun', 'up-grade': 'thunder', 'dubious-disc': 'dusk', 'metal-alloy': 'thunder', 'galarica-cuff': 'leaf', 'galarica-wreath': 'leaf' };
const FIXED = { 'cosmoem>solgaleo': { lv: 40, time: 'd' }, 'cosmoem>lunala': { lv: 40, time: 'n' }, 'cosmog>cosmoem': { lv: 20 }, 'tyrogue>hitmonlee': { lv: 20, time: 'd' }, 'tyrogue>hitmonchan': { lv: 20, time: 'n' }, 'tyrogue>hitmontop': { stone: 'moon' } };

function detail(node) {
  const ds = node.evolution_details.filter(d => !isRegional(d)); const f = formOf(node.species.name);
  const score = d => (stoneOf(d) ? 8 : 0) + (d.is_default ? 4 : 0) + (d.evolved_pokemon_form?.name === f ? 3 : 0) + (d.version_group?.name === 'legends-arceus' ? -2 : 0) + (d.min_level ? 1 : 0);
  return ds.map((d, i) => [d, score(d) - i * 0.01]).sort((a, b) => b[1] - a[1])[0]?.[0] || { trigger: { name: 'level-up' } };
}
const timeOf = d => ({ day: 'd', night: 'n', 'full-moon': 'n', dusk: 'n' })[d.time_of_day];

// kind: 'first' (has a further stage), 'final' (second step), 'single'
function squeeze(L, kind) {
  if (kind === 'first') return L <= 10 ? 10 : clamp(Math.round(L <= 18 ? L : 18 + (L - 18) * 0.17), 14, 20);
  if (kind === 'final') return L <= 14 ? 18 : clamp(Math.round(L < 32 ? 32 : L <= 36 ? L : 36 + (L - 36) * 0.4), 32, 40);
  return clamp(Math.round(L <= 24 ? L : 24 + (L - 24) * 0.4), 20, 30);
}
const guess = (kind, to) => ({ first: 18, final: 36, single: clamp(Math.round(20 + (DB[to].bst - 400) / 15), 22, 30) })[kind];

function convert(from, node, kind) {
  const to = node.species.name; if (FIXED[`${from}>${to}`]) return { to, ...FIXED[`${from}>${to}`] };
  const d = detail(node), trig = d.trigger?.name || 'level-up', item = d.item?.name || d.held_item?.name;
  const time = timeOf(d); const lv = (v, t = time) => ({ to, lv: v, ...(t ? { time: t } : {}) });
  const s = stoneOf(d); if (s) return { to, stone: s };
  const baby = DB[from].baby && !DB[to].baby && from !== 'riolu' && from !== 'toxel';
  if (d.min_level) return lv(baby ? clamp(d.min_level, 8, 14) : squeeze(d.min_level, kind));
  if (baby) return lv(10);
  if (trig === 'trade') return lv(kind === 'final' ? 36 : kind === 'first' ? 18 : 30);
  if (d.min_happiness || d.min_affection || d.min_beauty) return lv(kind === 'final' ? 34 : kind === 'first' ? 16 : 24);
  if (d.location) { const t = DB[to].types; const ls = t.includes('electric') ? 'thunder' : t.includes('ice') ? 'ice' : t.includes('grass') ? 'leaf' : null; return ls ? { to, stone: ls } : lv(guess(kind, to)); }
  if (trig === 'use-item') {
    if (item === 'peat-block') return lv(guess(kind, to));
    if (isLegend(from) || isLegend(to)) return lv(40);
    const is = ITEM_STONE[item]; if (is) return { to, stone: is };
    return lv(guess(kind, to));
  }
  if (isLegend(from)) return lv(40);
  if (d.known_move) { const L = readJSON(learnPath(from)); const e = L.lv[d.known_move.name]; const v = e && Math.max(...Object.values(e)); if (v > 1) return lv(squeeze(v, kind)); }
  return lv(guess(kind, to));
}

function freeStone(from, to, node, taken) {
  const d = detail(node), item = d.item?.name || d.held_item?.name;
  const types = [...DB[to].types].sort((a, b) => DB[from].types.includes(a) - DB[from].types.includes(b)); // new types first
  const c = [ITEM_STONE[item], ...types.flatMap(t => TYPE_STONE[t] || []), ...STONES].filter(Boolean);
  return c.find(s => !taken.has(s));
}

const out = {};
const kids = n => n.evolves_to.filter(c => has(c.species.name) && (!regionalOnly(c) || SPECIES[c.species.name]));
function walk(node, depth) {
  const from = node.species.name; const K = has(from) ? kids(node) : [];
  if (K.length) {
    const old = OLD[from] || []; const list = [];
    const cand = K.filter(c => (NEW.has(from) || NEW.has(c.species.name)) && !old.some(e => e.to === c.species.name) && !regionalOnly(c));
    const made = cand.map(c => ({ c, e: convert(from, c, depth > 0 ? 'final' : kids(c).length ? 'first' : 'single') }));
    made.sort((a, b) => (a.e.stone ? 1 : 0) - (b.e.stone ? 1 : 0));
    const taken = new Set([...old, ...made.map(m => m.e)].filter(e => e.stone).map(e => e.stone));
    const all = [...old]; const used = new Set(old.filter(e => e.stone).map(e => e.stone));
    for (const { c, e: e0 } of made) {
      let e = e0; const lvls = all.filter(x => !x.stone);
      if (e.stone && used.has(e.stone)) e = { to: e.to, stone: freeStone(from, e.to, c, taken) };
      else if (!e.stone && lvls.length) {
        const o = lvls[0]; const fresh = list.includes(o);
        if (lvls.length === 1 && fresh && !o.time && !e.time) { // two plain level branches: split by day and night
          const dark = id => DB[id].types.some(t => ['dark', 'ghost', 'poison'].includes(t)) ? 1 : 0;
          const [a, b] = dark(e.to) < dark(o.to) ? ['n', 'd'] : ['d', 'n']; o.time = a; e = { to: e.to, lv: o.lv, time: b };
        } else if (lvls.length === 1 && fresh && (o.time || e.time) && o.time !== e.time) { const t = o.time || e.time, u = t === 'd' ? 'n' : 'd'; o.time ||= u; e = { to: e.to, lv: o.lv, time: e.time || u }; }
        else if (lvls.length === 1 && o.time && o.time !== e.time) e = { to: e.to, lv: o.lv, time: o.time === 'd' ? 'n' : 'd' };
        else e = { to: e.to, stone: freeStone(from, e.to, c, taken) };
      }
      if (e.stone) { used.add(e.stone); taken.add(e.stone); }
      all.push(e); list.push(e);
    }
    if (list.length) out[from] = list;
  }
  for (const c of node.evolves_to) walk(c, has(from) && !DB[from].baby ? depth + 1 : has(from) ? 0 : 0);
}
const chains = [...new Set([...NEW].map(id => readJSON(learnPath(id)).chain))].sort((a, b) => a - b);
for (const ch of chains) walk(readJSON(chainPath(ch)).chain, 0);
writeLines(`${SD}/evos6.json`, out);
if (process.env.SHOW) for (const [f, l] of Object.entries(out)) console.log(f.padEnd(12), l.map(e => `${e.to} ${e.stone || e.lv + (e.time || '')}`).join(' | '));
console.log(Object.values(out).flat().length, 'new evolutions');
