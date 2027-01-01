// Usage: node tools/shoot.mjs scenario.mjs [outdir]
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
import { withBrowser, waitReady } from './harness.mjs';
const mod = await import(pathToFileURL(path.resolve(process.argv[2])));
const out = process.argv[3] || 'artifacts/shots'; fs.mkdirSync(out, { recursive: true });
const [w, h] = (process.env.SIZE || '1280x720').split('x').map(Number);
await withBrowser(async ({ page, url, errors }) => {
  await page.goto(url + '/' + (mod.query ?? '?play=1'));
  await waitReady(page, errors, 'window.ready || !!window.failed');
  const f = await page.evaluate('window.failed'); if (f) { console.log('FAILED', f); process.exitCode = 1; return; }
  const ev = (fn, arg) => typeof fn === 'string' ? page.evaluate(fn) : page.evaluate(fn, arg);
  const shot = async (name, wait = 0) => { if (wait) await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${name}.jpg`, quality: 88 }); console.log('shot', name); };
  const adv = (s, r = true) => ev(([s, r]) => dbg.advance(s, 30, r), [s, r]);
  try { await mod.default({ page, ev, shot, adv, log: async (x) => console.log(JSON.stringify(await ev(x))) }); }
  catch (e) { console.log('SCENARIO ERROR', e); process.exitCode = 1; }
  if (errors.length) console.log('errors:', errors.length);
}, { width: w, height: h });
