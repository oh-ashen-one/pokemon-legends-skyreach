// Moves sites that sit on a set piece route, so chases and races stay open. node tools/x4s_clear.mjs id:clearance ...
import fs from 'node:fs';
import { withBrowser, waitReady } from './harness.mjs';
const S = JSON.parse(fs.readFileSync('src/sites4.json'));
await withBrowser(async ({ page, url, errors }) => {
  await page.goto(url + '/?play=1&story=1&x4=1&quality=low'); await waitReady(page, errors, 'window.ready && game.mode==="play"');
  const res = await page.evaluate(([S, list]) => {
    const g = game, T = dbg.TER, H = T.getHeight, reg = (x, z) => T.biomeAt(x, z, 0.5) || 'valley'; g.manual = true; g.adv.saga.clear();
    const route = dbg.SAGA.routePts(), spots = Object.values(dbg.SPOTS).map(s => s.p), paths = [...T.trails.map(t => t.pts), T.ascentPath].flat(), log = [];
    for (const [id, c] of list) {
      const [x0, z0] = S[id], R = reg(x0, z0), rad = id[0] === 'w' ? 18 : 12; let best = null, bs = 1e9;
      const others = Object.entries(S).filter(([k]) => k !== id).flatMap(([k, v]) => k[0] === 'q' ? v.map(p => [p[0], p[1], rad + 10]) : [[v[0], v[1], rad + (k[0] === 'w' ? 45 : 35)]]);
      for (let r = 6; r <= 240; r += 6) { const n = Math.ceil(r / 4); for (let i = 0; i < n; i++) { const a = i / n * 6.283, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
        if (reg(x, z) !== R || !T.inBounds(x, z, 40) || !g.x.reach(x, z) || T.nearSite(x, z, rad + 10) || Math.hypot(x - T.L.summit.x, z - T.L.summit.z) < 160) continue;
        if (route.some(p => Math.hypot(p[0] - x, p[1] - z) < c) || others.some(o => Math.hypot(o[0] - x, o[1] - z) < o[2])) continue;
        const h = H(x, z); if (h < 1.2) continue; let dev = 0, bad = 0;
        for (let k = 0; k < 24; k++) { const q = k * 0.5236, d = k < 12 ? rad : rad / 2, px = x + Math.cos(q) * d, pz = z + Math.sin(q) * d, ph = H(px, pz); dev = Math.max(dev, Math.abs(ph - h)); if (reg(px, pz) !== R || ph < 0.5 || T.lavaAt(px, pz) > 0.02) bad++; }
        if (bad > 1) continue; let pd = 1e9, p; for (const q of paths) { const d = Math.hypot(q[0] - x, q[1] - z); if (d < pd) { pd = d; p = q; } }
        const sc = r * 0.2 + dev * 6 + bad * 20 + Math.max(0, pd - 60) * 0.5 + spots.filter(o => Math.hypot(o[0] - x, o[1] - z) < rad + 8).length * 12;
        if (sc < bs) { bs = sc; best = [Math.round(x), Math.round(z), +Math.atan2(p[0] - x, p[1] - z).toFixed(2), +dev.toFixed(1), r]; } } }
      if (best) { S[id] = best.slice(0, 3); log.push(id + ' ' + best.join(' ')); } else log.push('NONE ' + id);
    }
    return { S, log };
  }, [S, process.argv.slice(2).map(a => [a.split(':')[0], +a.split(':')[1]])]);
  console.log(res.log.join('\n')); fs.writeFileSync('src/sites4.json', JSON.stringify(res.S).replace(/\],"/g, '],\n"'));
});
