// Interleaved dbg.bench comparison of the before and after bundles at 1920x1080, to cancel machine-load drift.
import fs from 'node:fs';
import { withBrowser, waitReady } from './harness.mjs';
import { W } from './x5e_lib.mjs';
const SPOTS = { meadow: [10, 150, 0.35], forest: [-215, 112, 1.0], foothills: [90, -70, -0.5], lake: [108, 190, -2.22], swamp: [-470, 452, 1.0], canyon: [570, 196, -2.17], coast: [-128, 505, -2.05] };
const q = process.env.Q || 'high';
await withBrowser(async ({ page, url, errors, ctx }) => {
  const pages = { before: page, after: await ctx.newPage() };
  for (const [k, p] of Object.entries(pages)) {
    const body = fs.readFileSync(`${W}/${k === 'before' ? 'before' : 'game'}.js`);
    await p.route(/\/assets\/game\.js(\?.*)?$/, r => r.fulfill({ body, contentType: 'text/javascript' }));
    await p.goto(url + `/?play=1&fixedres=1&quality=${q}`); await waitReady(p, errors, 'window.ready && game.mode === "play"', 180000);
    await p.evaluate(() => { dbg.freeze(); game.manual = true; game.timers = []; game.godMode = true; game.startBattle = () => {}; dbg.weather('clear'); dbg.time(11); });
  }
  const out = {};
  for (const [id, at] of Object.entries(SPOTS)) {
    const s = { before: [], after: [] };
    for (const p of Object.values(pages)) await p.evaluate(async at => { await game.x.warp(...at); game.timers = []; dbg.advance(1, 30, false); dbg.clearNear(150); dbg.advance(0.2, 30, false); dbg.bench(20); }, at);
    for (let i = 0; i < 8; i++) for (const k of i % 2 ? ['after', 'before'] : ['before', 'after']) s[k].push(await pages[k].evaluate(() => dbg.bench(15)));
    const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
    out[id] = { before: med(s.before), after: med(s.after) }; console.log(id, out[id].before, '->', out[id].after, 'ms');
  }
  fs.writeFileSync(`${W}/perf_${q}.json`, JSON.stringify(out, null, 1));
}, { width: 1920, height: 1080 });
