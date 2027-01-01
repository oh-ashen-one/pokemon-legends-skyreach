// Has the playtest bot attempt every set piece and new boss for real.
import fs from 'node:fs';
import { withBrowser, waitReady } from './harness.mjs';
const src = fs.readFileSync('tools/bot.js', 'utf8');
const only = process.argv.slice(2);
await withBrowser(async ({ page, url, errors }) => {
  await page.goto(url + '/?play=1&story=1&x4=1&quality=low'); await waitReady(page, errors, 'window.ready && game.mode === "play"', 180000);
  await page.addScriptTag({ content: src });
  const keys = await page.evaluate(() => { game.x.w4.sweep = () => {}; bot.init({ skill: 0.4, side: true }); const S = dbg.STORY4; return [...S.INTERLUDES, ...S.POST, ...S.TALES, ...S.HUNTS].flatMap(q => q.steps).filter(t => t.k === 'piece' || t.k === 'boss4' || (t.k === 'raid') || t.duo).map(t => t.key + ' ' + (t.kind || t.id || t.k)); });
  let bad = 0;
  for (const k of keys) { if (only.length && !only.some(o => k.includes(o))) continue;
    const r = await page.evaluate(async key => { const g = game, A = g.adv, S = A.saga, Q = dbg.STORY4; const all = [...Q.INTERLUDES, ...Q.POST, ...Q.TALES, ...Q.HUNTS].flatMap(q => q.steps); const t = all.find(t => t.key === key);
      const lv = (t.lv || t.cmd?.lv || t.q.lv || dbg.STORY.CHAPTERS[t.q.ch].lv + 3) + 1; dbg.SAGA.JUMPS4._t = t.x4 === 'main' ? { ch: t.q.ch, st: t.q.st, inter: t.q.id, i: t.i, t: 12, lv } : t.x4 === 'post' ? { done: true, post: [Q.POST.indexOf(t.q), t.i], t: 12, lv, summit: t.at === 'summit' } : { ch: Math.min(t.q.ch, 8), done: t.q.ch > 8, tale: t.q.id, i: t.i, t: 12, lv };
      await g.x.jump('_t'); S.fails = []; g.inv.hyper = 6; g.inv.potion = 0; g.inv.revive = 2; bot.log.fights = []; bot.fb = null; bot.errand = null; bot.shopped = A.s.ch; bot.shoppedB = t; bot.cur = null; bot.extra = -20; bot.finished = () => !S.active().includes(t) && !A.busy;
      const t0 = g.playTime; for (let i = 0; i < 16 && !bot.finished(); i++) { await bot.run(30); if (S.fails.length > 3) break; }
      return { ok: bot.finished(), secs: Math.round(g.playTime - t0), fails: S.fails.length, losses: A.s.losses, fights: bot.log.fights.map(f => `${f.t}s/${f.pots || 0}p/${f.faints || 0}f${f.mech ? '/' + f.mechDone + 'm' : ''}${f.lost ? '!' : ''}`).join(' ') }; }, k.split(' ')[0]);
    if (!r.ok) bad++; console.log(r.ok ? 'PASS' : 'FAIL', k, JSON.stringify(r)); }
  if (errors.length) console.log(errors.slice(0, 5)); console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); if (bad) process.exitCode = 1;
}, { width: 640, height: 360 });
