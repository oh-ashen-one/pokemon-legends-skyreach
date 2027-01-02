// Shared helpers for the sixth roster expansion. Everything is written under work/x6r.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
export const W = 'work/x6r';
export const STAGE = `${W}/stage`, SA = `${STAGE}/assets`, SD = `${STAGE}/data`;
export const BASE = fs.existsSync('backup/v4-2027-01-01/src/data.js') ? 'backup/v4-2027-01-01/src' : 'src';
export const readJSON = (p, d) => (d !== undefined && !fs.existsSync(p)) ? d : JSON.parse(fs.readFileSync(p, 'utf8'));
export const writeJSON = (p, o, sp) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p + '.tmp', JSON.stringify(o, null, sp)); fs.renameSync(p + '.tmp', p); };
export const writeLines = (p, o) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, '{\n' + Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n') + '\n}\n'); };
export const kebab = s => s.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; };

export async function loadGame() {
  const out = `${W}/tmp/data.${process.pid}.mjs`;
  await build({ entryPoints: [`${BASE}/data.js`], bundle: true, format: 'esm', outfile: out, logLevel: 'error' });
  const g = await import(path.resolve(out)); fs.rmSync(out, { force: true }); return g;
}
export const WEATHERS = [...fs.readFileSync(`${BASE}/sky.js`, 'utf8').match(/export const WEATHER = \{([\s\S]*?)\n\};/)[1].matchAll(/^\s*(\w+):/gm)].map(m => m[1]);
export const SIG = new Set([...fs.readFileSync('tools/gen_roster.mjs', 'utf8').match(/const SIG = new Set\('([^']+)'/)[1].split(' '), 'dragonAscent']);
export const STONES = 'fire water thunder leaf ice shiny dusk dawn moon sun'.split(' ');
export const REQUIRED = ['idle', 'walk', 'attack', 'hit', 'faint'];
export const BAD_BEHAVIORS = new Set(['splash', 'cruise', 'soar', 'boss', 'sleep']);
export const BAD_KEYS = ['lair', 'roam', 'boss', 'final', 'water', 'weather'];
// Evolutions that only exist through a regional form (same list as work/x6r/score2.py).
export const REGIONAL = new Set('perrserker sirfetchd mr-rime cursola obstagoon runerigus clodsire overqwil sneasler kleavor basculegion'.split(' '));
export const DB = readJSON(`${W}/db.json`);
export const NEXT = readJSON(`${W}/next-200.json`, []);
export const isLegend = id => !!DB[id]?.leg || id === 'meltan' || id === 'kubfu';
const STARTERS = [1, 4, 7, 152, 155, 158, 252, 255, 258, 387, 390, 393, 495, 498, 501, 650, 653, 656, 722, 725, 728, 810, 813, 816, 906, 909, 912];
export const isStarter = id => STARTERS.some(s => DB[id].dex >= s && DB[id].dex <= s + 2);
export const FAVORITES = 'blaziken sceptile swampert infernape empoleon torterra incineroar primarina serperior flygon milotic crobat golisopod gliscor kommo-o ho-oh darkrai jirachi suicune entei raikou reshiram zekrom kyurem latias latios deoxys zeraora solgaleo lunala ogerpon celebi togekiss'.split(' ');
export const isPriority = id => FAVORITES.includes(id) || isStarter(id);
export const mergeEvos = (...srcs) => { const o = {}; for (const s of srcs) for (const f in s) o[f] = [...(o[f] || []), ...s[f]]; return o; };
export const OLD_EVOS = mergeEvos(readJSON(`${BASE}/evos.json`), readJSON(`${BASE}/evos4.json`));
export const OLD_LEARN = { ...readJSON(`${BASE}/learnsets.json`), ...readJSON(`${BASE}/learnsets4.json`) };
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const DEN_REGIONS = ['valley', 'coast', 'swamp', 'canyon', 'grave', 'snow', 'volcano'];
export const learnPath = id => [`${W}/learn/${id}.json`, `work/x4/learn/${id}.json`].find(p => fs.existsSync(p)) || `work/x3/evo/learn/${id}.json`;
export const chainPath = ch => [`${W}/chain/${ch}.json`, `work/x4/chain/${ch}.json`].find(p => fs.existsSync(p)) || `work/x3/evo/chain/${ch}.json`;

export function csv(name) {
  const [h, ...rows] = fs.readFileSync(`work/x4/${name}.csv`, 'utf8').trim().split(/\r?\n/); const ks = h.split(',');
  return rows.map(r => { const v = r.split(','); return Object.fromEntries(ks.map((k, i) => [k, v[i]])); });
}
export function glbJSON(p) {
  const fd = fs.openSync(p, 'r'); const h = Buffer.alloc(20); fs.readSync(fd, h, 0, 20, 0);
  if (h.toString('latin1', 0, 4) !== 'glTF') { fs.closeSync(fd); throw new Error('not a glb: ' + p); }
  const n = h.readUInt32LE(12), b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, 20); fs.closeSync(fd); return JSON.parse(b);
}
