// Drives model conversion: fetch -> convert in parallel -> render and check -> fall back to other sources -> replace rejects.
//   node tools/x6r_models.mjs run [ids...]     convert and check (default: the whole selection); skips finished work
//   node tools/x6r_models.mjs redo ids...      reconvert, e.g. after editing tools/x6r_fixes.json
//   node tools/x6r_models.mjs alt id@game ...  try another source without adopting it
//   node tools/x6r_models.mjs fill             replace rejected species from work/x6r/fams.json
//   node tools/x6r_models.mjs sheets           write contact sheets to work/x6r/sheets
//   node tools/x6r_models.mjs status
//   node tools/x6r_models.mjs clean            delete raw downloads
import fs from 'node:fs'; import os from 'node:os'; import { spawn } from 'node:child_process';
import { W, DB, NEXT, readJSON, writeJSON, isLegend } from './x6r_lib.mjs';
import { check, sheet } from './x6r_preview.mjs';

const STATE = `${W}/state.json`, OUT = `${W}/out`, META = `${W}/meta`, QA = `${W}/qa`, CAND = `${W}/cand`;
for (const d of [OUT, META, QA, CAND, `${W}/tmp`, `${W}/raw`]) fs.mkdirSync(d, { recursive: true });
const FIX = readJSON('tools/x6r_fixes.json', {});
const st = readJSON(STATE, null) || { sel: NEXT.map(e => e.id), rejected: {}, replaced: [], src: {} };
const save = () => writeJSON(STATE, st, 1);
const first = Object.fromEntries(NEXT.map(e => [e.id, e.game]));

const run = (cmd, args, quiet) => new Promise(res => { const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] }); let o = ''; p.stdout.on('data', d => { o += d; if (!quiet) process.stdout.write(d); }); p.stderr.on('data', d => { o += d; }); p.on('close', code => res({ code, o })); });

function sources(id) {
  const f = FIX[id] || {};
  let list = [...new Set([f.game, first[id], ...(DB[id].ok || [])].filter(Boolean))];
  if (f.only) list = [f.only];
  return list.filter(g => !(f.skip || []).includes(g));
}
const rawName = (id, g) => g === 'sword-shield' ? `swsh/${FIX[id]?.slug || DB[id].swsh}` : g === 'pokemon-3d-api' ? `3dapi.${DB[id].dex}.glb` : `${g === 'scarlet-violet' ? 'violet' : g}.${FIX[id]?.slug || DB[id].src}.glb`;
const findRaw = (id, g) => ['work/x2/raw', 'work/x3/evo/raw', `${W}/raw`].map(d => `${d}/${rawName(id, g)}`).find(p => fs.existsSync(g === 'sword-shield' ? `${p}/done` : p));

async function convert(pairs) { // [[id, game]]
  const need = pairs.filter(([id, g]) => !findRaw(id, g)).map(([id, g]) => `${id}@${g}${FIX[id]?.slug ? ':' + FIX[id].slug : ''}`);
  if (need.length) { console.log(`downloading ${need.length}`); await run('python3', ['tools/x6r_fetch.py', 'models', ...need], true); }
  const jobs = [];
  for (const [id, g] of pairs) {
    const key = `${id}@${g}`, meta = `${CAND}/${key}.build.json`; const src = findRaw(id, g);
    if (!src) { writeJSON(meta, { id, game: g, err: 'download failed' }); continue; }
    jobs.push({ id, game: g, src, out: `${CAND}/${key}.glb`, meta });
  }
  const N = Math.min(jobs.length, +(process.env.JOBS || Math.max(2, Math.min(14, os.cpus().length - 4))));
  await Promise.all(Array.from({ length: N }, async (_, k) => {
    const mine = jobs.filter((_, i) => i % N === k); const f = `${W}/tmp/jobs${k}.json`; writeJSON(f, mine);
    for (const j of mine) fs.rmSync(j.meta, { force: true });
    const r = await run('node', ['--max-old-space-size=6000', 'tools/x6r_build.mjs', f], true); fs.appendFileSync(`${W}/build.log`, r.o);
    for (const j of mine) if (!fs.existsSync(j.meta)) { await run('node', ['tools/x6r_build.mjs', (writeJSON(f, [j]), f)], true); if (!fs.existsSync(j.meta)) writeJSON(j.meta, { id: j.id, game: j.game, err: 'converter crashed' }); }
  }));
  const qa = [];
  for (const j of jobs) { const m = readJSON(j.meta); if (m.err) { console.log('ERR', j.id, j.game, m.err); continue; } qa.push({ id: j.id, glb: j.out, dir: `${CAND}/${j.game}` }); }
  if (qa.length) await check(qa, 6);
}
function verdict(id, g) {
  const m = readJSON(`${CAND}/${id}@${g}.build.json`, { err: 'not built' }); if (m.err) return { ok: false, why: m.err, score: 1e9 };
  const q = readJSON(`${CAND}/${g}/${id}.json`, { fail: ['not checked'], warn: [] });
  const acc = FIX[id]?.accept; const fail = q.fail.filter(f => !(acc && new RegExp(acc).test(f)));
  return { ok: !fail.length, why: fail.join('; '), score: fail.length * 100 + q.warn.length + (q.colorDist || 0), m, q };
}
function adopt(id, g) {
  fs.copyFileSync(`${CAND}/${id}@${g}.glb`, `${OUT}/${id}.glb`); fs.copyFileSync(`${CAND}/${id}@${g}.build.json`, `${META}/${id}.json`);
  for (const f of fs.readdirSync(`${CAND}/${g}`)) if (f === `${id}.json` || (f.startsWith(id + '_') && /^\d+\.png$/.test(f.slice(id.length + 1)))) fs.copyFileSync(`${CAND}/${g}/${f}`, `${QA}/${f}`);
  st.src[id] = g; delete st.rejected[id];
}
function drop(id, why) { st.rejected[id] = why; delete st.src[id]; for (const f of [`${OUT}/${id}.glb`, `${META}/${id}.json`, `${QA}/${id}.json`]) fs.rmSync(f, { force: true }); }

async function process_(ids) {
  for (const id of ids) if (!DB[id]) throw new Error('unknown species ' + id);
  const missing = ids.filter(id => !fs.existsSync(`${W}/dex/${id}.json`));
  if (missing.length) await run('python3', ['tools/x6r_fetch.py', 'dex', ...missing]);
  const todo = [];
  for (const id of ids) {
    if (FIX[id]?.reject) { drop(id, FIX[id].reject); continue; }
    if (!fs.existsSync(`${W}/dex/${id}.json`)) { drop(id, 'no Pokédex data or artwork'); continue; }
    todo.push(id);
  }
  const tried = Object.fromEntries(todo.map(id => [id, []]));
  let open = todo;
  for (let round = 0; open.length; round++) {
    const pairs = []; for (const id of open) { const g = sources(id)[round]; if (g) { pairs.push([id, g]); tried[id].push(g); } }
    if (!pairs.length) break;
    for (let i = 0; i < pairs.length; i += 40) {
      console.log(`round ${round}: ${i}/${pairs.length}`); const part = pairs.slice(i, i + 40); await convert(part);
      // Raw downloads go as soon as their batch is converted.
      if (!process.env.KEEP) for (const [id, g] of part) fs.rmSync(`${W}/raw/${rawName(id, g)}`, { recursive: true, force: true });
    }
    open = [];
    for (const [id, g] of pairs) { const v = verdict(id, g); if (v.ok) adopt(id, g); else open.push(id); }
    save();
  }
  for (const id of todo) if (!tried[id].some(g => verdict(id, g).ok)) drop(id, tried[id].map(g => `${g}: ${verdict(id, g).why}`).join(' | ') || 'no usable source');
  save();
}

// ---------- replacements ----------
// A family with a rejected member is dropped whole, then whole families fill the gap in rank order.
function candidates() {
  const used = new Set([...st.sel, ...Object.keys(st.rejected), ...NEXT.map(e => e.id)]);
  return readJSON(`${W}/fams.json`).filter(f => !f.avoid && !f.new.some(m => used.has(m)) && !f.miss.some(m => !DB[m].baby))
    .map(f => ({ ...f, mem: f.new, rank: f.s + (f.new.length > 1 || f.old.length ? 3 : 0) })).sort((a, b) => b.rank - a.rank);
}
async function fill() {
  const TARGET = 200;
  const live = () => st.sel.filter(id => st.src[id]);
  const badChains = new Set(st.sel.filter(id => st.rejected[id]).map(id => DB[id].chain));
  for (const id of live()) if (badChains.has(DB[id].chain)) drop(id, 'family member unusable');
  for (let guard = 0; guard < 30 && live().length < TARGET; guard++) {
    const gap = TARGET - live().length; const C = candidates();
    const wantLeg = live().filter(isLegend).length < 18 && Object.keys(st.rejected).some(isLegend);
    const pick = (wantLeg && C.find(f => f.leg && f.mem.length <= gap)) || C.find(f => !f.leg && f.mem.length <= gap);
    if (!pick) break;
    console.log('trying replacement family', pick.mem.join(' '));
    await process_(pick.mem);
    if (pick.mem.every(m => st.src[m])) {
      st.sel.push(...pick.mem);
      const outs = st.sel.filter(id => st.rejected[id] && !st.replaced.some(r => r.out === id));
      pick.mem.forEach((m, i) => st.replaced.push({ out: outs[i] ?? null, in: m }));
    } else for (const m of pick.mem) drop(m, st.rejected[m] || 'family member unusable');
    save();
  }
  save();
}

const [cmd, ...ids] = process.argv.slice(2);
if (cmd === 'run') { await process_(ids.length ? ids : st.sel.filter(id => !st.src[id] && !st.rejected[id])); }
else if (cmd === 'redo') await process_(ids);
else if (cmd === 'alt') { // alt id@game ... : convert and render another source without adopting it
  const pairs = ids.map(x => x.split('@')); await convert(pairs);
  for (const g of new Set(pairs.map(p => p[1]))) console.log(await sheet(`${CAND}/${g}`, `${W}/tmp/alt_${g}`, pairs.filter(p => p[1] === g).map(p => p[0]), { cols: [0, 1, 2, 3, 4, 5], across: 1, per: 8, cell: 200 }));
}
else if (cmd === 'fill') await fill();
else if (cmd === 'sync') { // adopt an edited selection, keeping finished models
  const sel = NEXT.map(e => e.id); for (const id of Object.keys(st.src)) if (!sel.includes(id)) { drop(id, ''); delete st.rejected[id]; }
  st.sel = sel; st.replaced = []; st.rejected = {}; save(); await process_(st.sel.filter(id => !st.src[id]));
}
else if (cmd === 'sheets') {
  for (const f of fs.existsSync(`${W}/sheets`) ? fs.readdirSync(`${W}/sheets`) : []) if (/^models\d+/.test(f)) fs.rmSync(`${W}/sheets/${f}`);
  const list = ids.length ? ids : st.sel.filter(id => st.src[id]);
  const ab = { 'scarlet-violet': 'SV', 'legends-za': 'ZA', 'lets-go-eevee': 'LG', 'pokemon-3d-api': '3D', 'sword-shield': 'SS' };
  console.log((await sheet(QA, `${W}/sheets/${process.env.TAG || 'models'}`, list, { label: id => ab[st.src[id]] || '', ...(process.env.FULL ? { cols: [0, 1, 2, 3, 4, 5], across: 1, per: 8, cell: 200 } : {}) })).join('\n'));
} else if (cmd === 'clean') { for (const f of fs.readdirSync(`${W}/raw`)) fs.rmSync(`${W}/raw/${f}`, { recursive: true, force: true }); fs.rmSync(CAND, { recursive: true, force: true }); }
const live = st.sel.filter(id => st.src[id]); const bytes = live.map(id => fs.statSync(`${OUT}/${id}.glb`).size); const tot = bytes.reduce((a, b) => a + b, 0);
console.log(`${live.length} ok, ${(tot / 1e6).toFixed(1)} MB, avg ${(tot / (live.length || 1) / 1000).toFixed(0)} KB, max ${(Math.max(0, ...bytes) / 1000).toFixed(0)} KB`);
for (const [id, why] of Object.entries(st.rejected)) console.log('REJECTED', id, why);
