// Checks that the game loads through the Perl launcher used when Node and Python are missing.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { withBrowser, waitReady } from './harness.mjs';
import { suite } from './x3lib.mjs';
const { check, done } = suite();
if (spawnSync('perl', ['-v']).status !== 0) { console.log('perl not found, skipping'); process.exit(0); }
const port = 18000 + Math.floor(Math.random() * 2000), srv = spawn('perl', ['tools/serve.pl', String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
try {
  await new Promise((res, rej) => { srv.stdout.once('data', res); srv.once('exit', c => rej(new Error('server exited ' + c))); });
  const base = `http://localhost:${port}`;
  check('launcher serves only game files', (await fetch(base + '/package.json')).status === 404 && (await fetch(base + '/assets/..%2fpackage.json')).status === 404);
  check('capture scripts can still swap in their bundle', fs.readFileSync('index.html', 'utf8').replace('assets/game.js', '/rec.js').includes('src="/rec.js"'));
  await withBrowser(async ({ page, errors }) => {
    let hits = 0; await page.route('**/assets/game.js', r => hits++ ? r.continue() : r.abort());
    await page.goto(base + '/?jump=raid&quality=low'); await waitReady(page, errors, 'window.jumped', 120000);
    check('the game loads through the Perl launcher after a dropped download', hits === 1 && await page.evaluate(() => game.mode === 'play' && game.x4on), errors.slice(0, 2));
  }, { width: 960, height: 540 });
} finally { srv.kill(); }
done();
