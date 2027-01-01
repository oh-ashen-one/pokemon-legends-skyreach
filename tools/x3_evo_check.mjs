// Verifies the evolution expansion: ids, files, learnset rules and evolution coverage.
import fs from 'node:fs'; import sharp from 'sharp'; import { execFileSync } from 'node:child_process';
import { W, readJSON, kebab, loadGame, SIG, SIG_EXTRA } from './x3_evo_data.mjs';

const G = await loadGame(); const { MOVES, SPECIES, BASE_IDS, REGIONS } = G;
const R2 = readJSON('src/roster.json'), R3 = readJSON('src/roster3.json'), EV = readJSON('src/evos.json'), LS = readJSON('src/learnsets.json');
const ALL = [...BASE_IDS, ...Object.keys(R2), ...Object.keys(R3)], has = new Set(ALL);
const SRC = readJSON(`${W}/src.json`), dims = readJSON(`${W}/sheet.json`);
const err = []; const ok = (c, m) => { if (!c) err.push(m); };
let bytes = 0; const file = p => { if (!fs.existsSync(p)) { err.push('missing ' + p); return false; } bytes += fs.statSync(p).size; return true; };
const img = async (p, n) => { if (!file(p)) return; const m = await sharp(p).metadata(); ok(m.width === n && m.height === n && m.format === 'webp', `bad image ${p}`); };
const glb = p => { const b = fs.readFileSync(p); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))); };

const KEYS = Object.keys(R2.raichu), BEH = 'scurry graze wander play daze haunt patrol prowl train guard meditate lurk herd'.split(' ');
const games = {};
for (const [id, e] of Object.entries(R3)) {
  ok(!R2[id] && !BASE_IDS.includes(id), id + ' already exists');
  for (const k of KEYS) ok(e[k] !== undefined && typeof e[k] === typeof R2.raichu[k], `${id} field ${k}`);
  ok(REGIONS[e.biome], id + ' biome'); ok(BEH.includes(e.behavior), id + ' behavior'); ok(['shy', 'calm', 'bold'].includes(e.temper), id + ' temper');
  ok(['a', 'd', 'n'].includes(e.time), id + ' time'); ok(!e.water, id + ' water');
  ok(e.moves.length === 4 && new Set(e.moves).size === 4 && e.moves.every(m => MOVES[m]), id + ' moves');
  if (id === 'eternatus') ok(e.final === true && e.rarity === 'l' && Math.abs(e.scale * dims[id].size[1] - 6) < 0.2, 'eternatus fields');
  else { ok(['c', 'u'].includes(e.rarity), id + ' rarity'); ok(EV[id], id + ' has no evolution'); }
  const g = `assets/models/${id}.glb`;
  if (file(g)) { const j = glb(g); ok(j.animations.length >= 12 && j.skins?.length, id + ' clips/skin'); if (!e.final) ok(fs.statSync(g).size < 1e6, id + ' over 1 MB'); }
  await img(`assets/img/art/${id}.webp`, 400); await img(`assets/img/shiny/${id}.webp`, 400); await img(`assets/img/icon/${id}.webp`, 160);
  const c = `assets/audio/cries/${id}.mp3`;
  if (file(c)) ok(+execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', c]).toString() > 0.1, 'bad cry ' + id);
  games[SRC[id].game] = (games[SRC[id].game] || 0) + 1;
}
for (const id of BASE_IDS) await img(`assets/img/shiny/${id}.webp`, 400);
const items = fs.readFileSync('tools/x3_evo_fetch.py', 'utf8').match(/ITEMS = """([^"]+)"""/)[1].split(/\s+/);
for (const i of items) if (file(`assets/img/${i}.png`)) ok((await sharp(`assets/img/${i}.png`).metadata()).format === 'png', 'bad item ' + i);
for (const f of ['roster3', 'evos', 'learnsets']) file(`src/${f}.json`);

const STONES = 'fire water thunder leaf ice shiny dusk dawn moon'.split(' '); const kinds = new Set();
for (const [f, list] of Object.entries(EV)) for (const e of list) {
  ok(has.has(f) && has.has(e.to), `evo ${f} -> ${e.to}`);
  if (e.stone) { ok(STONES.includes(e.stone) && e.lv === undefined, `stone ${f}`); kinds.add('stone'); }
  else { ok(Number.isInteger(e.lv), `lv ${f}`); if (e.time) { ok(['d', 'n'].includes(e.time), `time ${f}`); kinds.add('time'); } else kinds.add('level'); }
}
ok(kinds.size === 3, 'evolution methods'); ok(EV.eevee.length === 8, 'eevee');
const roots = Object.keys(EV).filter(f => !Object.values(EV).flat().some(e => e.to === f));
const lines = roots.filter(r => { const walk = i => !!R3[i] || (EV[i] || []).some(e => walk(e.to)); return walk(r); });
ok(lines.length >= 22, 'too few lines');

ok(Object.keys(LS).length === ALL.length, 'learnset count');
for (const id of ALL) {
  const l = LS[id]; if (!l) { err.push('no learnset ' + id); continue; }
  const S = R3[id] || R2[id] || SPECIES[id], D = readJSON(`${W}/learn/${id}.json`), ms = l.map(e => e[1]);
  ok(new Set(ms).size === ms.length, id + ' duplicate move');
  for (const m of S.moves) ok(ms.includes(m), `${id} missing default ${m}`);
  for (const [lv, m] of l) {
    ok(MOVES[m], `${id} unknown move ${m}`);
    if ((SIG.has(m) || SIG_EXTRA.has(m)) && !S.moves.includes(m)) ok(D.all[kebab(m)], `${id} foreign signature ${m}`);
    if (m === 'hyperBeam' || m === 'gigaImpact') ok(lv >= 40, `${id} early ${m}`);
  }
  for (let i = 1; i < l.length; i++) ok(l[i][0] > l[i - 1][0], id + ' order');
  if (id === 'magikarp') { ok(l.length === 4, 'magikarp'); continue; }
  const legend = S.rarity === 'l'; ok(legend ? l.length >= 6 && l.length <= 8 : l.length >= 8 && l.length <= 12, `${id} has ${l.length} entries`);
  ok(l.filter(e => e[0] <= 5).length >= 4, id + ' starting moves');
  const rest = l.filter(e => e[0] > 5);
  rest.forEach(([lv], i) => { ok(lv >= 8 && lv <= 50, `${id} level ${lv}`); if (i) ok(lv - rest[i - 1][0] >= 3, `${id} spacing ${lv}`); });
  if (G.movesAt) ok(G.movesAt(id, 5).length === 4 && G.movesAt(id, 50).every(m => MOVES[m]), id + ' movesAt');
}
for (const f of fs.readdirSync('tools').filter(f => f.startsWith('x3_evo'))) ok(!fs.readFileSync('tools/' + f, 'utf8').includes('/' + 'Users/'), 'absolute path in ' + f);

const show = i => i + (EV[i] ? ' -> ' + (EV[i].length > 1 ? '(' + EV[i].map(e => show(e.to)).join(' | ') + ')' : show(EV[i][0].to)) : '');
console.log(lines.map(show).join('\n'));
console.log({ lines: lines.length, species: Object.keys(R3).length, games, MB: +(bytes / 1e6).toFixed(1), learnsets: Object.keys(LS).length, evolutions: Object.values(EV).flat().length, items: items.length });
if (err.length) { console.log(err.join('\n')); process.exit(1); } console.log('all checks passed');
