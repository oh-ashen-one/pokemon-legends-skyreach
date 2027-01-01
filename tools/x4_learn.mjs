// Builds work/x4/stage/data/learnsets4.json for the new species, with the same rules as tools/x3_evo_learn.mjs.
// node tools/x4_learn.mjs   (SHOW=1 to print them)
import { SD, BASE, SIG, readJSON, writeLines, kebab, loadGame, learnPath } from './x4_lib.mjs';

const { MOVES: M, SPECIES } = await loadGame();
const NEW = readJSON(`${SD}/roster4.json`);
const ALL = { ...SPECIES, ...NEW };
const EVOS = {}; for (const src of [readJSON(`${BASE}/evos.json`), readJSON(`${SD}/evos4.json`)]) for (const f in src) EVOS[f] = [...(EVOS[f] || []), ...src[f]];
const L = Object.fromEntries(Object.keys(ALL).map(id => [id, readJSON(learnPath(id))]));
const PARENT = {}; for (const [f, list] of Object.entries(EVOS)) for (const e of list) PARENT[e.to] = f;
const isSig = id => SIG.has(id);
const LATE = new Set(['hyperBeam', 'gigaImpact']);
const ODD = new Set('splash flail bounce babyDollEyes mistyExplosion zapCannon boomburst'.split(' '));
const PHYS = new Set('quickAttack ironTail flameWheel flareBlitz extremeSpeed dragonClaw aquaTail vineWhip tackle bodySlam earthquake bite crunch closeCombat meteorMash dragonAscent stoneEdge flail bounce'.split(' '));
const cat = m => m.cat || (PHYS.has(m.id) ? 'p' : 's');
// Moves that rarely suit a species unless it learns them by levelling up.
const NICHE = new Set('dynamicPunch headSmash waveCrash signalBeam overheat leafStorm focusBlast futureSight surf outrage eruption megahorn highJumpKick poltergeist'.split(' '));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Preferred source games for real levels, newest mainline first.
const VG = [25, 20, 23, 18, 17, 16, 15, 14, 11, 10, 9, 8, 6, 5, 7, 4, 3, 30, 24, 19, 2, 1];
const rank = k => { const i = VG.indexOf(parseInt(k)); return i < 0 ? 99 : i; };
function realLevel(id, mv) {
  const e = L[id].lv[kebab(mv)]; if (!e) return null;
  const ks = Object.keys(e).filter(k => rank(k) < 99).sort((a, b) => rank(a) - rank(b)); if (!ks.length) return null;
  const main = L[id].main; const hit = ks.find(k => k === main);
  let v = e[hit || ks[0]];
  if (v <= 1 && PARENT[id]) { // evolved forms often list everything at level 1; look further back
    for (let p = PARENT[id]; p; p = PARENT[p]) { const r = realLevel(p, mv); if (r && r.v > 1) return { v: r.v, main: !!hit }; }
    const other = ks.map(k => e[k]).find(x => x > 1); v = other ?? (M[mv].power <= 65 ? 1 : -1);
  }
  return { v, main: !!hit };
}
for (const id in L) { const cnt = {}; for (const m in L[id].lv) for (const k in L[id].lv[m]) cnt[k] = (cnt[k] || 0) + 1; L[id].main = Object.keys(cnt).filter(k => cnt[k] >= 3).sort((a, b) => rank(a) - rank(b))[0]; }

const family = id => { const out = []; const walk = i => { for (const e of EVOS[i] || []) { out.push(e.to); walk(e.to); } }; walk(id); return out; };
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 100003; return h / 100003; };

const rootOf = id => { while (PARENT[id]) id = PARENT[id]; return id; };
const out = { ...readJSON(`${BASE}/learnsets.json`) };

function learnset(id) {
  const S = ALL[id], D = L[id], def = S.moves;
  const legend = S.rarity === 'l' && !EVOS[id]; // Meltan and Kubfu grow like ordinary young species
  const phys = D.stats[1] >= D.stats[3];
  const stab = m => D.types.includes(m.type);
  const root = rootOf(id), young = !!EVOS[id], kin = new Set((out[PARENT[id]] || []).map(e => e[1]));
  const gap = Math.abs(D.stats[1] - D.stats[3]);
  const pool = new Map();
  for (const m of Object.values(M)) {
    const how = D.all[kebab(m.id)], isDef = def.includes(m.id);
    if (!isDef) {
      if (!how || m.power <= 0) continue;
      if (how.every(h => /stadium|purification/.test(h))) continue;
      if (isSig(m.id) && !D.lv[kebab(m.id)]) continue;
    }
    const r = realLevel(id, m.id);
    if (!isDef && ODD.has(m.id) && !(r && r.main && !['flail', 'bounce', 'splash'].includes(m.id))) continue;
    pool.set(m.id, { ...m, def: isDef, real: r ? r.v : null, main: !!r?.main, sig: isSig(m.id) });
  }
  // Species with almost no learnable moves borrow from their evolutions.
  const own = pool.size;
  if (own < 9) for (const f of family(id)) for (const m of Object.values(M)) {
    if (pool.has(m.id) || !L[f].all[kebab(m.id)] || m.power > 100 || isSig(m.id) || ODD.has(m.id) || LATE.has(m.id) || m.power <= 0) continue;
    pool.set(m.id, { ...m, def: false, real: null, main: false, sig: false, borrowed: true });
  }
  // Species that still have too few moves (cocoons, Meltan) get plain same-type and Normal moves.
  const need = legend ? 8 : 9;
  if (pool.size < need + 3) {
    const extra = Object.values(M).filter(m => !pool.has(m.id) && m.power > 0 && m.power <= 100 && !isSig(m.id) && !ODD.has(m.id) && !LATE.has(m.id) && !NICHE.has(m.id) && (stab(m) || m.type === 'normal'))
      .sort((a, b) => (stab(b) - stab(a)) || (hash(root + a.id) - hash(root + b.id)));
    for (const m of extra) { if (pool.size >= need + 3) break; pool.set(m.id, { ...m, def: false, real: null, main: false, sig: false, borrowed: true }); }
  }
  const P = [...pool.values()];
  const fit = m => {
    const off = (cat(m) === 'p') !== phys;
    return (stab(m) ? 4.5 : 0) + (off ? -(0.8 + Math.min(gap, 60) / 15) * (m.real !== null ? 0.5 : 1) : 1.2) + (m.real !== null ? (m.main ? 3.5 : 2) : 0)
      + (m.def ? 1.5 : 0) + (m.borrowed ? -3 : 0) + (NICHE.has(m.id) && m.real === null ? (stab(m) ? -1 : -3.5) : 0) + (kin.has(m.id) ? 2 : 0) + hash(root + m.id) * 0.8;
  };
  const count = (list, f) => list.filter(f).length;

  // ---- starting moves ----
  const start = [];
  const startScore = m => {
    const early = m.real !== null && m.real >= 0 && m.real <= 20;
    let s = fit(m) - (m.power - 45) * (legend ? 0.08 : 0.14);
    if (early) s += 5 - m.real * 0.12; else if (m.real !== null && m.real > 20) s -= 1.5;
    if (m.type === 'normal' && m.power <= 60) s += count(start, x => x.type === 'normal') ? -4 : 2;
    else if (!stab(m) && m.real === null) s -= 3;
    if (m.def && m.power <= 75) s += 5;
    if (legend && m.power < 60) s -= 3;
    s -= count(start, x => x.type === m.type) * 1.5 + count(start, x => x.kind === m.kind) * 0.5;
    return s;
  };
  const okStart = (m, cap) => !start.includes(m) && !LATE.has(m.id) && (!m.sig || (m.def && m.power <= 60)) && m.power <= cap && !(m.def && (legend || m.power > 80));
  // one same-type opener per type where a reasonable one exists
  for (const t of D.types) {
    const c = P.filter(m => m.type === t && okStart(m, legend ? 90 : 80)).sort((a, b) => (startScore(b) - b.power * 0.3) - (startScore(a) - a.power * 0.3));
    if (c[0]) start.push(c[0]);
  }
  for (const cap of legend ? [90, 100, 110, 125] : [75, 80, 90, 100, 125]) {
    while (start.length < 4) { const c = P.filter(m => okStart(m, cap)).sort((a, b) => startScore(b) - startScore(a)); if (!c.length) break; start.push(c[0]); }
  }
  if (start.length < 4) for (const m of P.filter(m => !start.includes(m) && !LATE.has(m.id)).sort((a, b) => a.power - b.power)) if (start.length < 4) start.push(m);
  if (start.length < 4) throw new Error(id + ' lacks starting moves');
  start.sort((a, b) => a.power - b.power);

  // ---- later moves ----
  const later = P.filter(m => m.def && !start.includes(m));
  const want = legend ? 4 : own < 12 ? 4 : clamp(Math.round(4 + own / 12), 5, 7);
  const n = Math.min(Math.max(want, later.length, 4), P.length - 4);
  const lo = clamp(start[3].power, 65, 85), hi = legend ? 135 : young ? 115 : 122;
  const laterScore = (m, target) => {
    let s = fit(m) - Math.abs(m.power - target) * 0.22;
    const same = count(later, x => x.type === m.type);
    s -= same * (stab(m) ? 1.6 : 5) + count(later, x => x.kind === m.kind) * 0.5;
    if (!stab(m) && count(later, x => !stab(x)) >= 2) s -= 4;
    if (!stab(m) && m.real === null && m.power >= 100) s -= 4;
    if (m.power < start[3].power) s -= 6;
    if (m.power >= 110 && count(later, x => x.power >= 110) >= 2) s -= 3;
    if (LATE.has(m.id)) s -= stab(m) ? 1 : 6;
    if (m.sig) s += 6;
    if (m.power >= 130 && !legend) s -= 1.5;
    return s;
  };
  // fill the emptiest power slot first
  const slots = Array.from({ length: n }, (_, i) => lo + 5 + (hi - lo - 5) * (n === 1 ? 1 : i / (n - 1)));
  for (const m of later) { let bi = 0; slots.forEach((t, i) => { if (Math.abs(t - m.power) < Math.abs(slots[bi] - m.power)) bi = i; }); slots.splice(bi, 1); }
  for (const t of slots.reverse()) {
    const c = P.filter(m => !start.includes(m) && !later.includes(m) && !(LATE.has(m.id) && later.some(x => LATE.has(x.id)))).sort((a, b) => laterScore(b, t) - laterScore(a, t));
    if (c.length) later.push(c[0]);
  }

  // order by power, nudged by the real level
  const maxReal = Math.max(50, ...later.map(m => m.real ?? 0));
  const key = m => m.power + (m.real > 1 ? (m.real / maxReal - 0.5) * 10 : 0) + (m.sig ? 10 : 0) + (LATE.has(m.id) ? 40 : 0);
  later.sort((a, b) => key(a) - key(b));
  // the strongest move closes the list (a signature move wins close calls)
  const fin = m => m.power + (m.sig ? 10 : 0) + (stab(m) ? 6 : 0) + (LATE.has(m.id) ? 40 : 0);
  const top = later.reduce((a, b) => (fin(b) > fin(a) ? b : a), later[0]);
  if (top) { later.splice(later.indexOf(top), 1); later.push(top); }

  const k = later.length, first = legend ? 14 : 9 + Math.floor(hash(id) * 3), last = 46 + Math.floor(hash(id + 'z') * 5);
  const lvls = later.map((m, i) => {
    const even = first + (last - first) * (k === 1 ? 1 : i / (k - 1));
    const real = m.real > 1 ? 8 + (m.real / maxReal) * 42 : even;
    return i === k - 1 ? last : Math.round(even * 0.75 + clamp(real, even - 5, even + 5) * 0.25);
  });
  for (let i = 0; i < k; i++) lvls[i] = Math.max(lvls[i], i ? lvls[i - 1] + 3 : 8, LATE.has(later[i].id) ? 40 : 0);
  for (let i = k - 1; i >= 0; i--) lvls[i] = Math.min(lvls[i], i < k - 1 ? lvls[i + 1] - 3 : 50);
  return [...start.map((m, i) => [[1, 2, 4, 5][i], m.id]), ...later.map((m, i) => [lvls[i], m.id])];
}

const depth = id => (PARENT[id] ? 1 + depth(PARENT[id]) : 0);
for (const id of Object.keys(NEW).sort((a, b) => depth(a) - depth(b))) out[id] = learnset(id);
writeLines(`${SD}/learnsets4.json`, Object.fromEntries(Object.keys(NEW).map(k => [k, out[k]])));
if (process.env.SHOW) for (const id of Object.keys(NEW)) console.log(id.padEnd(12), L[id].types.join('/').padEnd(16), out[id].map(([l, m]) => `${l}:${m}(${M[m].power})`).join(' '));
console.log(Object.keys(NEW).length, 'learnsets');
