// Real-time frame rate in the expanded world at 1920x1080, High, dynamic resolution off.
// node tools/x4_bench.mjs [seconds per scene]
import fs from 'node:fs';
import { withBrowser, waitReady } from './harness.mjs';
import { setup4, driver, scenes } from './x4lib.mjs';
const SECS = +(process.argv[2] || 10), only = process.env.ONLY?.split(',');
const LIST = [['Town (Mirrorvale)', 'town'], ['Forest town (Thornwick)', 'thornwick'], ['Wild spawns in Whisperwood', 'wild'], ['Cult hideout', 'hideout'], ['Double battle with Kai', 'doubles'],
  ['Legendary raid', 'raid'], ['Avalanche', 'avalanche'], ['Lugia boss fight', 'lugia'], ['Zamazenta boss fight', 'zamazenta'], ['Arceus boss fight', 'arceus']];
fs.mkdirSync('artifacts/x4/bench', { recursive: true });
await withBrowser(async ({ page, url, errors }) => {
  await page.goto(url + '/?play=1&story=1&x4=1&fixedres=1&quality=' + (process.env.Q || 'high')); await waitReady(page, errors, 'window.ready && game.mode === "play"');
  const ev = (fn, arg) => page.evaluate(fn, arg); await setup4({ page, ev }); await driver(ev); await scenes(ev);
  await ev(() => { dbg.freeze(); window.D = { on: false }; const P = game.player, orig = P.update.bind(P);
    P.update = (dt, y) => { if (D.on && !game.battle && !game.cine) { D.t += dt; game.cam.yaw = D.yaw + Math.sin(D.t * 0.35) * 0.8; P.input = { x: 0, y: D.walk ? 1 : 0, world: false, sprint: !!D.run }; } orig(dt, y); };
    setInterval(() => { for (const c of game.creatures) c.graceT = 999; const b = game.battle; if (!b || !game.ally) return; for (const i of [3, 1, 0, 2]) if (game.ally.cds[i] <= 0) { b.command(i); break; } if (b.enemy.mon.hp < b.enemy.mon.maxHp * 0.3) b.enemy.mon.hp = b.enemy.mon.maxHp * 0.6; if (game.bond >= 1) b.cx?.teamUp(); }, 400); });
  const out = [];
  for (const [name, id] of LIST) { if (only && !only.includes(id)) continue;
    const ok = await ev(async id => { game.manual = true; D.on = false; D.walk = D.run = false; D.t = 0; game.godMode = false;
      if (id === 'wild') { await game.x.jump('town'); await game.x.warp(-215, 112, 1.0); await T.run(2); D.walk = true; }
      else if (['town', 'thornwick', 'hideout'].includes(id)) { await game.x.jump(id); await T.run(1); }
      else { const s = await T.scene(id); if (!s) return false; await T.run(1.5); if (s.cx?.mech) s.cx.mech.cd = 1; if (id === 'avalanche') { s.w = -400; D.walk = D.run = true; } }
      D.yaw = game.cam.yaw; D.on = !game.battle; game.godMode = true; dbg.resume(); return true; }, id);
    if (!ok) { console.log('FAIL  ' + name + ' did not start'); process.exitCode = 1; continue; }
    await page.waitForTimeout(3500);
    const r = await ev(secs => new Promise(res => { const ts = []; let last = performance.now(); const t0 = last;
      const f = now => { ts.push(now - last); last = now; if (now - t0 < secs * 1000) requestAnimationFrame(f); else { ts.shift(); const tot = ts.reduce((a, b) => a + b, 0), s = ts.slice().sort((a, b) => b - a), k = Math.max(1, Math.round(s.length / 100));
        res({ avg: +(1000 * ts.length / tot).toFixed(1), low1: +(1000 / (s.slice(0, k).reduce((a, b) => a + b, 0) / k)).toFixed(1), calls: game.world.post.stats?.calls, res: game.canvas.width + 'x' + game.canvas.height, models: Object.keys(dbg.MODELS).length }); } }; requestAnimationFrame(f); }), SECS);
    await page.screenshot({ path: `artifacts/x4/bench/${id}.jpg`, quality: 80 });
    out.push({ name, id, ...r }); console.log(`${r.avg >= 30 ? 'PASS' : 'FAIL'}  ${name}: avg ${r.avg} fps, 1% low ${r.low1} fps`, JSON.stringify(r)); if (r.avg < 30) process.exitCode = 1; }
  if (!only) fs.writeFileSync('artifacts/x4/fps.json', JSON.stringify({ secs: SECS, date: new Date().toISOString(), scenes: out }, null, 1));
  if (errors.length) console.log('errors', errors.length);
}, { width: 1920, height: 1080 });
