// Stage the files for a patch.gg release in out/patch/dist. Then: pch publish out/patch
import fs from 'node:fs'; import path from 'node:path'; import { build } from 'esbuild';

const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'out/patch/dist');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const skip = new Set(['.DS_Store', 'sources.json', 'SOURCES.md', 'game.js']);
fs.cpSync(path.join(root, 'assets'), path.join(out, 'assets'), { recursive: true, filter: f => !skip.has(path.basename(f)) });
fs.writeFileSync(path.join(out, 'index.html'), fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace('Check your connection, or make sure the launcher window is still open, then reload.', 'Check your connection, then reload.'));
fs.copyFileSync(path.join(root, 'THIRD_PARTY_LICENSES.md'), path.join(out, 'THIRD_PARTY_LICENSES.txt'));
// Source links for the soundtrack are bookkeeping; the game never reads them.
await build({ absWorkingDir: root, entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', outfile: path.join(out, 'assets/game.js'), target: 'es2020', logLevel: 'warning',
  plugins: [{ name: 'strip-sources', setup(b) { b.onLoad({ filter: /music[34]\.json$/ }, a => { const j = JSON.parse(fs.readFileSync(a.path, 'utf8')); delete j.sources; return { contents: JSON.stringify(j), loader: 'json' }; }); } }] });
console.log('staged', out);
