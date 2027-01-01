// Shared loaders for the evolution expansion scripts.
import fs from 'node:fs'; import { build } from 'esbuild';
export const W = 'work/x3/evo';
export const readJSON = p => JSON.parse(fs.readFileSync(p, 'utf8'));
export const kebab = s => s.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
// src/data.js imports the files these scripts write, so stand in an empty object for any that do not exist yet.
const stub = { name: 'stub', setup(b) { b.onResolve({ filter: /^\.\/(roster3|evos|learnsets)\.json$/ }, a => fs.existsSync(`src/${a.path}`) ? null : { path: a.path, namespace: 'stub' }); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: '{}', loader: 'json' })); } };
export async function loadGame() {
  await build({ entryPoints: ['src/data.js'], bundle: true, format: 'esm', outfile: `${W}/data.mjs`, logLevel: 'error', plugins: [stub] });
  return import(`../${W}/data.mjs`);
}
// Signature moves, read from the original roster generator so the lists cannot drift apart.
export const SIG = new Set(fs.readFileSync('tools/gen_roster.mjs', 'utf8').match(/const SIG = new Set\('([^']+)'/)[1].split(' '));
export const SIG_EXTRA = new Set(['dragonAscent']);
