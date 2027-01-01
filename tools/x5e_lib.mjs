// Helpers for the x5 environment pass: private bundle, served in place of /assets/game.js.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { withBrowser, waitReady } from './harness.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
export const W = 'work/x5/env';

// Bundle src/main.js. `orig` swaps in the saved pre-change environment modules, so before/after share all other code.
// `probe` appends a hash hook for the collider list.
export async function bundle({ out = `${W}/game.js`, orig = false, probe = false } = {}) {
  const owned = new Set(fs.existsSync(`${W}/orig`) ? fs.readdirSync(`${W}/orig`) : []);
  const plugins = [{ name: 'x5e', setup(b) {
    b.onLoad({ filter: /src[\\/][^\\/]+\.js$/ }, a => {
      const n = path.basename(a.path);
      let src = fs.readFileSync(orig && owned.has(n) ? `${W}/orig/${n}` : a.path, 'utf8');
      if (probe && n === 'foliage.js') src += '\nwindow.__x5e = { colliders, clearings, extraTrees };\n';
      return { contents: src, loader: 'js' };
    });
  } }];
  for (let i = 0; ; i++) {
    try { await build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', outfile: out, target: 'es2020', logLevel: 'error', plugins }); return out; }
    catch (e) {
      const mine = (e.errors || []).some(x => /src\/(foliage|terrain|world|sky|post|water|ambient|backdrop|relief|quality|env5\w*)\.js/.test(x.location?.file || ''));
      if (mine || i >= 5) throw e;
      console.log('build failed in another file, retrying in 60s'); await new Promise(r => setTimeout(r, 60000));
    }
  }
}

export async function open(fn, { file = `${W}/game.js`, width = 1600, height = 900, q = 'high' } = {}) {
  const body = fs.readFileSync(file);
  return withBrowser(async ctx => {
    const { page, url, errors } = ctx;
    await page.route(/\/assets\/game\.js(\?.*)?$/, r => r.fulfill({ body, contentType: 'text/javascript' }));
    await page.goto(url + `/?play=1&fixedres=1&quality=${q}`);
    await waitReady(page, errors, '(window.ready && game.mode === "play") || !!window.failed', 180000);
    const f = await page.evaluate('window.failed'); if (f) throw new Error(f);
    await page.waitForTimeout(600);
    await page.evaluate(() => {
      dbg.freeze(); game.manual = true; game.timers = []; game.godMode = true; game.startBattle = () => {}; game.hideSee = true;
      document.getElementById('ui').style.display = 'none'; dbg.weather('clear');
    });
    return fn(ctx);
  }, { width, height });
}
