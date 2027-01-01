// Real-time frame-rate benchmark at 1920x1080 with dynamic resolution off.
// node tools/bench.mjs [seconds per scene]
import fs from 'node:fs';
import { withBrowser, waitReady } from './harness.mjs';
const SECS = +(process.argv[2] || 15);
const only = process.env.ONLY?.split(',');
const scenes = [
  ['Dense forest (Whisperwood)', 'forest'], ['Crowded spawns (30+ Pokémon)', 'crowd'], ['Mirror Lake', 'lake'], ['Thunderstorm', 'storm'],
  ['Boss fight (Rayquaza)', 'boss'], ['Alpha boss fight (Groudon)', 'groudon'], ['Mirefen Marsh', 'swamp'], ['Frostfang Heights', 'snow'], ['Sunspire Harbor', 'coast'], ['Flying over the region', 'fly'],
];
fs.mkdirSync('artifacts/x2/bench', { recursive: true });
await withBrowser(async ({ page, url, errors }) => {
  await page.goto(url + '/?play=1&fixedres=1'); await waitReady(page, errors, 'window.ready && game.mode === "play"');
  const info = await page.evaluate(() => { const gl = game.world.renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return { gpu: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '', w: game.canvas.width, h: game.canvas.height, dyn: game.world.dynScale, q: game.world.quality }; });
  console.log(JSON.stringify(info));
  await page.evaluate(() => {
    dbg.freeze(); game.godMode = true; game.timers = [];
    window.drive = { on: false };
    const P = game.player, orig = P.update.bind(P);
    P.update = (dt, y) => { const D = window.drive; if (D.on && !game.battle && !game.cine) { D.t += dt; game.cam.yaw = D.yaw + Math.sin(D.t * 0.35) * 0.9; P.input = { x: 0, y: D.still ? 0 : 1, world: false, sprint: false }; } orig(dt, y); };
    window.bot = setInterval(() => { const b = game.battle; if (!b || !game.ally) return; for (const i of [3, 1, 0, 2]) if (game.ally.cds[i] <= 0) { b.command(i); break; } if (b.enemy.mon.hp < b.enemy.mon.maxHp * 0.3) b.enemy.mon.hp = b.enemy.mon.maxHp * 0.6; }, 400);
  });
  const out = [];
  for (const [name, id] of scenes) {
    if (only && !only.includes(id)) continue;
    const setup = await page.evaluate(async id => {
      const g = game, X = g.x, P = g.player, D = window.drive; D.on = false; D.t = 0; D.still = false; g.damageHook = null;
      dbg.weather('clear'); g.world.sky.time = 11; g.world.sky.envT = -99; g.ui.clearTransient();
      for (const c of [...g.creatures]) if (c.extra) g.removeCreature(c);
      const go = async (x, z, yaw) => { await X.warp(x, z, yaw); D.yaw = yaw; D.on = true; };
      const team = async ids => { await dbg.loadAll(ids); g.recall(true); g.party = ids.map(i => dbg.DATA.makeMon(i, 40)); g.lead = 0; };
      await team(['greninja', 'volcarona', 'tyranitar']);
      if (id === 'forest') await go(-215, 112, 1.0);
      if (id === 'crowd') { // densest cluster of spawn slots, topped up to 30 live Pokémon
        let best, bn = 0; const all = [...g.slots, ...X.slots]; for (const s of all) { const n = all.filter(o => Math.hypot(o.x - s.x, o.z - s.z) < 80).length; if (n > bn && dbg.TER.getHeight(s.x, s.z) > 1) { bn = n; best = s; } }
        await go(best.x, best.z, 0); const ids = ['raichu', 'luxray', 'venusaur', 'scizor', 'gardevoir', 'ninetales', 'typhlosion', 'machamp', 'absol', 'blastoise', 'tyranitar', 'aggron', 'ursaluna', 'zoroark', 'sylveon', 'lucario']; await dbg.loadAll(ids);
        let live = g.creatures.filter(c => c.distTo(P.pos) < 100).length; for (let i = 0; live < 30; i++, live++) { const a = i * 2.4, r = 12 + (i % 7) * 6; const c = X.make(ids[i % ids.length], best.x + Math.cos(a) * r, best.z + Math.sin(a) * r, { shiny: i % 8 === 0 }); c.extra = true; }
        D.still = true; }
      if (id === 'lake') { await go(150, 120, -1.57); P.toggleMount('lapras'); }
      if (id === 'storm') { await X.jump('storm'); dbg.weather('storm'); D.yaw = g.cam.yaw; D.on = true; g.cam.pitch = 0.1; }
      if (id === 'boss') { await team(['pikachu', 'lapras']); await go(dbg.L.summit.x + 20, dbg.L.summit.z + 25, 0.6); g.startBoss(); }
      if (id === 'groudon') { await X.jump('groudon'); X.startAlpha(X.alphas.find(a => a.id === 'groudon')); }
      if (id === 'swamp') await go(-470, 452, 1.0);
      if (id === 'snow') await go(-480, -207, 0.95);
      if (id === 'coast') await go(30, 430, Math.PI);
      if (id === 'fly') { await X.jump('fly'); await dbg.load('salamence'); P.clearMount(); dbg.tp(-250, 250, -2.2); P.toggleMount('salamence'); P.takeoff = 0; P.pos.y += 40; D.yaw = -2.2; D.on = true; }
      for (const c of g.creatures) c.graceT = 999;
      return { near: g.creatures.filter(c => c.distTo(P.pos) < 170).length };
    }, id);
    if (id === 'boss' || id === 'groudon') { await page.waitForFunction('!!game.battle', null, { timeout: 15000 }); await page.evaluate(() => { const e = game.battle.enemy; e.mon.hp = e.mon.maxHp * 0.6; }); }
    await page.waitForTimeout(2500);
    const r = await page.evaluate(secs => new Promise(res => {
      const ts = []; let last = performance.now(); const t0 = last; const iv = setInterval(() => { for (const c of game.creatures) c.graceT = 999; }, 500);
      const f = now => { ts.push(now - last); last = now; if (now - t0 < secs * 1000) requestAnimationFrame(f); else { clearInterval(iv); ts.shift(); const tot = ts.reduce((a, b) => a + b, 0); const s = ts.slice().sort((a, b) => b - a); const k = Math.max(1, Math.round(s.length / 100)); const low = s.slice(0, k).reduce((a, b) => a + b, 0) / k;
        res({ avg: +(1000 * ts.length / tot).toFixed(1), low1: +(1000 / low).toFixed(1), worstMs: +s[0].toFixed(1), frames: ts.length, calls: game.world.post.stats?.calls, tris: game.world.post.stats?.tris ?? game.world.post.stats?.triangles, res: game.canvas.width + 'x' + game.canvas.height }); } };
      requestAnimationFrame(f);
    }), SECS);
    await page.screenshot({ path: `artifacts/x2/bench/${id}.jpg`, quality: 80 });
    const row = { name, id, ...setup, ...r }; out.push(row); console.log(`${r.avg >= 30 ? 'PASS' : 'FAIL'}  ${name}: avg ${r.avg} fps, 1% low ${r.low1} fps`, JSON.stringify(row));
    if (r.avg < 30) process.exitCode = 1;
  }
  if (!only) fs.writeFileSync('artifacts/x2/fps.json', JSON.stringify({ ...info, secs: SECS, date: new Date().toISOString(), scenes: out }, null, 1));
  if (errors.length) console.log('errors', errors.length);
}, { width: 1920, height: 1080 });
