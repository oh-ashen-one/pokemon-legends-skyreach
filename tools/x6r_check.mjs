// Validates the staged output of the sixth roster expansion in work/x6r/stage.
// node tools/x6r_check.mjs [--render]   (--render reloads every staged model in headless Chrome)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
import sharp from 'sharp'; import { build } from 'esbuild';
import { W, SA, SD, BASE, DB, NEXT, SIG, STONES, REQUIRED, BAD_BEHAVIORS, BAD_KEYS, REGIONAL, WEATHERS, readJSON, loadGame, kebab, isLegend, learnPath, chainPath, glbJSON, OLD_EVOS, SEASONS, DEN_REGIONS, FAVORITES, isStarter } from './x6r_lib.mjs';

const { MOVES, SPECIES, REGIONS, BEHAVIORS, TYPE_COLORS } = await loadGame();
const R4 = readJSON(`${BASE}/roster4.json`), R3 = R4, R2 = readJSON(`${BASE}/roster.json`), EV0 = OLD_EVOS, REF = Object.values(R4).find(e => !e.air && !e.also && !e.wx);
const R = readJSON(`${SD}/roster6.json`), EV = readJSON(`${SD}/evos6.json`), LS = readJSON(`${SD}/learnsets6.json`), REP = readJSON(`${SD}/report.json`);
const FIX = readJSON('tools/x6r_fixes.json', {});
const err = [], warn = []; const ok = (c, m) => { if (!c) err.push(m); return !!c; };
const ids = Object.keys(R); const has = id => !!(R[id] || SPECIES[id]);
let bytes = 0, mbytes = 0; const file = p => { if (!ok(fs.existsSync(p), 'missing ' + p)) return false; bytes += fs.statSync(p).size; return true; };
const img = async (p, n) => { if (!file(p)) return; try { const m = await sharp(p).metadata(); ok(m.width === n && m.height === n && m.format === 'webp', `bad image ${p}`); const s = await sharp(p).stats(); ok(!s.isOpaque && s.channels[3].mean > 5, `empty or opaque image ${p}`); } catch (e) { err.push(`unreadable ${p}`); } };
const TEMPERS = new Set(Object.values(R2).map(e => e.temper));
const KEYS = Object.keys(REF), EXTRA = ['air', 'also', 'wx', 'season'];
ok(Object.keys(SPECIES).length === 405, `baseline has ${Object.keys(SPECIES).length} species`);
const ROLES = ['idle', 'walk', 'attack', 'hit', 'faint', 'battle', 'run', 'attack2', 'ranged', 'hit2', 'roar', 'notice', 'cheer', 'fidget', 'sleep', 'wake', 'eat', 'beamStart', 'beam'];
ok(ids.length === 200, `roster has ${ids.length} species`);

const tally = {}, cries = new Map(), dexes = new Set(Object.values(SPECIES).map(s => s.dex));
const run = promisify(execFile);
async function one(id) {
  const e = R[id];
  ok(!SPECIES[id], id + ' already exists'); ok(!dexes.has(e.dex), id + ' duplicate dex'); dexes.add(e.dex); ok(DB[id]?.dex === e.dex, id + ' dex mismatch');
  for (const k of KEYS) ok(e[k] !== undefined && typeof e[k] === typeof REF[k] && Array.isArray(e[k]) === Array.isArray(REF[k]), `${id} field ${k}`);
  for (const k in e) { ok(!BAD_KEYS.includes(k), `${id} forbidden field ${k}`); ok(KEYS.includes(k) || EXTRA.includes(k), `${id} unknown field ${k}`); }
  for (const k of ['name', 'genus', 'flavor']) ok(typeof e[k] === 'string' && e[k].length > 1 && !/[\n\f\u00ad]/.test(e[k]), `${id} ${k}`);
  ok(e.types.length >= 1 && e.types.length <= 2 && e.types.every(t => TYPE_COLORS[t]), id + ' types');
  ok(e.stats.length === 6 && e.stats.every(v => Number.isInteger(v) && v > 0 && v < 256), id + ' stats');
  for (const k of ['height', 'weight', 'rate', 'scale', 'radius', 'speed', 'hue']) ok(Number.isFinite(e[k]), `${id} ${k} not finite`);
  ok(e.scale > 0.3 && e.scale < 6, `${id} scale ${e.scale}`); ok(e.radius >= 0.45 && e.radius <= 3.2, `${id} radius ${e.radius}`); ok(e.speed >= 4 && e.speed <= 12, id + ' speed');
  ok(REGIONS[e.biome], id + ' biome'); ok(BEHAVIORS[e.behavior] && !BAD_BEHAVIORS.has(e.behavior), `${id} behavior ${e.behavior}`);
  ok(TEMPERS.has(e.temper), id + ' temper'); ok(['a', 'd', 'n'].includes(e.time), id + ' time');
  ok(isLegend(id) ? e.rarity === 'l' : ['c', 'u', 'r', 'e'].includes(e.rarity), `${id} rarity ${e.rarity}`);
  ok(e.moves.length === 4 && new Set(e.moves).size === 4 && e.moves.every(m => MOVES[m]), id + ' moves');
  if (e.also !== undefined) ok(Array.isArray(e.also) && e.also.length <= 2 && new Set(e.also).size === e.also.length && e.also.every(b => REGIONS[b] && b !== e.biome), id + ' also');
  if (e.wx !== undefined) ok(WEATHERS.includes(e.wx), `${id} wx ${e.wx}`);
  if (e.air !== undefined) ok(e.air === true, id + ' air');
  ok(SEASONS.includes(e.season), `${id} season ${e.season}`);
  for (const k of ['biome', 'rarity', 'behavior', 'temper', 'time', 'wx', 'season']) if (e[k]) (tally[k] ||= {})[e[k]] = (tally[k][e[k]] || 0) + 1;

  const g = `${SA}/models/${id}.glb`;
  if (file(g)) {
    const sz = fs.statSync(g).size; mbytes += sz; ok(sz <= (isLegend(id) ? 1.0e6 : 0.8e6), `${id} model too large ${sz}`);
    const j = glbJSON(g); const meta = j.nodes.find(n => n.extras?.alias)?.extras; const names = new Set((j.animations || []).map(a => a.name));
    ok(meta?.v2, id + ' missing v2 extras'); ok(j.skins?.length, id + ' no skin'); ok(j.meshes?.length, id + ' no meshes');
    for (const r of ROLES) ok(names.has(r) || names.has(meta?.alias?.[r]), `${id} no clip ${r}`);
    if (e.air) ok(names.has('fly') || names.has(meta?.alias?.fly), id + ' air without fly clip');
    ok(!!meta?.air === !!e.air, id + ' air mismatch');
    for (const x of j.extensionsRequired || []) ok(['EXT_meshopt_compression', 'KHR_mesh_quantization', 'EXT_texture_webp', 'KHR_texture_transform'].includes(x), `${id} extension ${x}`);
    const q = readJSON(`${W}/qa/${id}.json`, null);
    if (ok(q, id + ' not render-checked')) {
      const acc = FIX[id]?.accept; for (const f of q.fail || []) if (!(acc && new RegExp(acc).test(f))) err.push(`${id} render check: ${f}`);
      for (const r of REQUIRED) ok(q.motion?.[r]?.bones > 0, `${id} ${r} moves no bones`);
      const h = Math.max(q.size[1], Math.max(q.size[0], q.size[2]) * 0.55) * e.scale; ok(h > 0.6 && h < 6.5, `${id} in-game size ${h.toFixed(2)}`);
    }
  }
  await img(`${SA}/img/art/${id}.webp`, 320); await img(`${SA}/img/shiny/${id}.webp`, 320); await img(`${SA}/img/icon/${id}.webp`, 160);
  const c = `${SA}/audio/cries/${id}.mp3`;
  if (file(c)) {
    const hsh = crypto.createHash('md5').update(fs.readFileSync(c)).digest('hex'); ok(!cries.has(hsh), `${id} shares a cry with ${cries.get(hsh)}`); cries.set(hsh, id);
    const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,format_name', '-of', 'csv=p=0', c]); const [fmt, dur] = stdout.trim().split(',');
    ok(fmt === 'mp3' && +dur > 0.1, 'bad cry ' + id);
  }
}
const queue = [...ids]; await Promise.all(Array.from({ length: 10 }, async () => { while (queue.length) await one(queue.shift()); }));
for (const f of fs.readdirSync('assets/audio/cries')) { const h = crypto.createHash('md5').update(fs.readFileSync(`assets/audio/cries/${f}`)).digest('hex'); if (cries.has(h) && f !== cries.get(h) + '.mp3') err.push(`${cries.get(h)} shares a cry with existing ${f}`); }
for (const d of ['models', 'img/art', 'img/shiny', 'img/icon', 'audio/cries']) for (const f of fs.readdirSync(`${SA}/${d}`)) ok(R[f.replace(/\.\w+$/, '')], `stray file ${d}/${f}`);
for (const b of Object.keys(REGIONS)) ok((tally.biome?.[b] || 0) >= 5, `biome ${b} has only ${tally.biome?.[b] || 0} species`);
const wx = ids.filter(i => R[i].wx).length / ids.length; ok(wx > 0.1 && wx < 0.2, `wx share ${wx.toFixed(2)}`);
ok(mbytes / ids.length <= 450e3, `average model ${(mbytes / ids.length / 1000).toFixed(0)} KB`);
if (bytes > 130e6) warn.push('total assets over 130 MB');

// ---------- evolutions ----------
const ALL = {}; for (const s of [EV0, EV]) for (const f in s) ALL[f] = [...(ALL[f] || []), ...s[f]];
const into = {}; for (const f in ALL) for (const e of ALL[f]) { ok(!into[e.to], `${e.to} has two parents`); into[e.to] = { from: f, ...e }; }
for (const [f, list] of Object.entries(EV)) {
  ok(Array.isArray(list) && list.length, 'empty evo list ' + f);
  for (const e of list) {
    const tag = `evo ${f} -> ${e.to}`; ok(has(f) && has(e.to), tag + ' unknown species'); ok(R[f] || R[e.to], tag + ' is not new');
    ok(!(EV0[f] || []).some(o => o.to === e.to), tag + ' already exists'); ok(!REGIONAL.has(e.to), tag + ' is regional');
    const ks = Object.keys(e).sort().join();
    if (e.stone !== undefined) ok(ks === 'stone,to' && STONES.includes(e.stone), tag + ' stone');
    else { ok(ks === 'lv,to' || ks === 'lv,time,to', tag + ' keys'); ok(Number.isInteger(e.lv) && e.lv >= 5 && e.lv <= 40, `${tag} lv ${e.lv}`); if (e.time !== undefined) ok(['d', 'n'].includes(e.time), tag + ' time'); if (into[f]?.lv) ok(e.lv > into[f].lv, tag + ' level not above previous stage'); }
  }
  const all = ALL[f], st = all.filter(e => e.stone).map(e => e.stone), lv = all.filter(e => !e.stone);
  ok(new Set(st).size === st.length, `${f} duplicate stone branches`);
  ok(lv.length <= 1 || (lv.length === 2 && lv.every(e => e.time) && lv[0].time !== lv[1].time), `${f} ambiguous level branches`);
}
const REG = /-(alola|galar|hisui|paldea)/; const seen = new Set();
for (const id of [...Object.keys(SPECIES), ...ids]) {
  const ch = readJSON(learnPath(id)).chain; if (seen.has(ch)) continue; seen.add(ch);
  const walk = (n, from) => { const s = n.species.name; const ds = n.evolution_details;
    const regional = REGIONAL.has(s) || (ds.length && ds.every(d => REG.test(d.required_pokemon_form?.name || '') || REG.test(d.evolved_pokemon_form?.name || '')));
    if (from && has(from) && has(s) && !regional) ok((ALL[from] || []).some(e => e.to === s), `missing evolution ${from} -> ${s}`);
    for (const c of n.evolves_to) walk(c, s); };
  walk(readJSON(chainPath(ch)).chain, null);
}
const rootOf = id => { while (into[id]) id = into[id].from; return id; };
const famSeason = {}; for (const id of ids) { const r = rootOf(id); famSeason[r] ||= R[id].season; ok(famSeason[r] === R[id].season, `${id} season differs from its family`); }
for (const s of SEASONS) ok(Math.abs((tally.season?.[s] || 0) - ids.length / 4) <= 8, `season ${s} has ${tally.season?.[s] || 0} species`);
const LEGS = ids.filter(isLegend); ok(LEGS.length >= 10 && LEGS.length <= 22, `${LEGS.length} legendaries`);
// Complete lines: every non-baby, non-regional relative of a new species should be present.
for (const id of ids) for (const k in DB) if (DB[k].chain === DB[id].chain && !has(k) && !DB[k].baby && !REGIONAL.has(k) && k !== 'shedinja') warn.push(`${id}: relative ${k} is absent`);

// ---------- learnsets ----------
ok(Object.keys(LS).length === ids.length, 'learnset count');
for (const id of ids) {
  const l = LS[id]; if (!ok(l, 'no learnset ' + id)) continue;
  const S = R[id], D = readJSON(learnPath(id)), ms = l.map(e => e[1]);
  ok(new Set(ms).size === ms.length, id + ' duplicate move');
  for (const m of S.moves) ok(ms.includes(m), `${id} missing default ${m}`);
  for (const [lv, m] of l) { ok(MOVES[m], `${id} unknown move ${m}`); ok(Number.isInteger(lv) && lv >= 1 && lv <= 50, `${id} level ${lv}`); if (SIG.has(m) && !S.moves.includes(m)) ok(D.all[kebab(m)], `${id} foreign signature ${m}`); if (m === 'hyperBeam' || m === 'gigaImpact') ok(lv >= 40, `${id} early ${m}`); }
  for (let i = 1; i < l.length; i++) ok(l[i][0] > l[i - 1][0], id + ' order');
  const legend = S.rarity === 'l' && !ALL[id]; ok(legend ? l.length >= 6 && l.length <= 8 : l.length >= 8 && l.length <= 12, `${id} has ${l.length} entries`);
  ok(l.filter(e => e[0] <= 5).length >= 4, id + ' starting moves');
  const rest = l.filter(e => e[0] > 5); rest.forEach(([lv], i) => { ok(lv >= 8 && lv <= 50, `${id} level ${lv}`); if (i) ok(lv - rest[i - 1][0] >= 3, `${id} spacing ${lv}`); });
}

// ---------- dry-run integration: bundle the game data with the new files merged in ----------
{
  const merged = { 'roster4.json': { ...R4, ...R }, 'evos4.json': Object.fromEntries(Object.keys({ ...readJSON(`${BASE}/evos4.json`), ...EV }).map(f => [f, [...(readJSON(`${BASE}/evos4.json`)[f] || []), ...(EV[f] || [])]])), 'learnsets4.json': { ...readJSON(`${BASE}/learnsets4.json`), ...LS } };
  const plug = { name: 'merge', setup(b) { b.onLoad({ filter: /(roster|evos|learnsets)4\.json$/ }, a => { const k = path.basename(a.path); return merged[k] ? { contents: JSON.stringify(merged[k]), loader: 'json' } : null; }); } };
  const out = `${W}/tmp/merged.${process.pid}.mjs`; await build({ entryPoints: [`${BASE}/data.js`], bundle: true, format: 'esm', outfile: out, logLevel: 'error', plugins: [plug] });
  const G = await import(path.resolve(out)); fs.rmSync(out, { force: true }); G.setX4(true);
  for (const id of ids) { try { const m = G.makeMon(id, 30); ok(m.maxHp > 0 && m.atk > 0, id + ' makeMon'); ok(G.movesAt(id, 5).length === 4 && G.movesAt(id, 50).length === 4, id + ' movesAt'); G.evoLine(id); G.formAt(id, 10); } catch (e) { err.push(`${id} integration: ${e.message}`); } }
}

// ---------- report ----------
ok(JSON.stringify(Object.keys(REP)) === JSON.stringify(['added', 'rejected', 'replaced', 'sources', 'totalMB']), 'report keys');
ok(REP.added.length === ids.length && REP.added.every(i => R[i]), 'report.added');
ok(Object.values(REP.sources).reduce((a, b) => a + b, 0) === ids.length, 'report.sources');
ok(Math.abs(REP.totalMB - bytes / 1e6) < 0.2, `report.totalMB ${REP.totalMB} vs ${(bytes / 1e6).toFixed(1)}`);
const rej = new Set(REP.rejected.map(r => r.id)); for (const e of NEXT) ok(R[e.id] || rej.has(e.id), e.id + ' neither added nor rejected');
for (const r of REP.replaced) ok(R[r.in] && (r.out === null || rej.has(r.out)), 'bad replacement ' + JSON.stringify(r));
console.log('favorites included:', FAVORITES.filter(id => R[id]).join(' '));

// ---------- extra ----------
{
  const X = readJSON(`${SD}/extra.json`); const str = s => typeof s === 'string' && s.trim().length > 2;
  ok(JSON.stringify(Object.keys(X)) === JSON.stringify(['starters', 'dens', 'hunts', 'roam']), 'extra keys');
  for (const [id, b] of X.starters) { ok(R[id] && !into[id] && ALL[id] && !isLegend(id), `starter ${id}`); const n = String(b).trim().split(/\s+/).length; ok(n >= 3 && n <= 4, `starter ${id} blurb has ${n} words`); }
  for (const id of ids) if (isStarter(id) && !into[id]) ok(X.starters.some(s => s[0] === id), `starter ${id} missing from extra`);
  const placed = [];
  for (const [reg, l] of Object.entries(X.dens)) { ok(DEN_REGIONS.includes(reg) && Array.isArray(l), 'den ' + reg); placed.push(...l); }
  ok(X.hunts.length <= 4, 'too many hunts');
  for (const h of X.hunts) {
    ok(JSON.stringify(Object.keys(h)) === JSON.stringify(['id', 'name', 'reg', 'intro', 'clues', 'appear', 'waves']), `hunt ${h.id} keys`);
    ok(DEN_REGIONS.includes(h.reg) && str(h.name) && str(h.intro) && str(h.appear) && h.clues.length === 3 && h.clues.every(str), `hunt ${h.id} fields`);
    ok(h.waves.length === 2 && h.waves.every(w => has(w) && !isLegend(w) && SPECIES[w]?.rarity !== 'l'), `hunt ${h.id} waves`); placed.push(h.id);
  }
  placed.push(...X.roam);
  for (const id of LEGS) ok(placed.filter(p => p === id).length === 1, `legendary ${id} placed ${placed.filter(p => p === id).length} times`);
  for (const id of placed) ok(LEGS.includes(id), `placed non-legendary ${id}`);
  for (const f of ['CREDITS.md', 'NOTES.md']) ok(fs.existsSync(`${W}/${f}`), 'missing ' + f);
}

if (process.argv.includes('--render')) {
  const { check } = await import('./x6r_preview.mjs'); const dir = `${W}/tmp/recheck`;
  const res = await check(ids.map(id => ({ id, glb: `${SA}/models/${id}.glb`, dir })), 6);
  for (const id of ids) for (const f of res[id].fail) if (!(FIX[id]?.accept && new RegExp(FIX[id].accept).test(f))) err.push(`${id} render: ${f}`);
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log(tally);
console.log({ species: ids.length, evolutions: Object.values(EV).flat().length, learnsets: Object.keys(LS).length, avgModelKB: Math.round(mbytes / ids.length / 1000), totalMB: +(bytes / 1e6).toFixed(1), sources: REP.sources });
for (const w of warn) console.log('WARN', w);
if (err.length) { console.log(err.join('\n')); console.log(err.length, 'errors'); process.exit(1); }
console.log('all checks passed');
