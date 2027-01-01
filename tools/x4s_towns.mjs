// Bakes sites for the new towns and raid dens, keeping every earlier site in src/sites4.json.
import fs from 'node:fs';
import { withBrowser, waitReady } from './harness.mjs';
const NEW = {
  w_lake: [300, 300, 'valley', 24], w_wood: [-330, 240, 'valley', 22], w_ember: [300, -110, 'valley', 20], w_east: [420, 470, 'coast', 18], w_fen: [-620, 340, 'swamp', 18], w_oasis: [640, 20, 'canyon', 16],
  r_valley: [-120, 40, 'valley', 14], r_coast: [300, 500, 'coast', 12], r_swamp: [-440, 400, 'swamp', 12], r_canyon: [520, 200, 'canyon', 12], r_grave: [-600, 200, 'grave', 12], r_snow: [-560, -290, 'snow', 10], r_volcano: [450, -280, 'volcano', 10],
};
const old = JSON.parse(fs.readFileSync('src/sites4.json')); for (const k in NEW) delete old[k];
await withBrowser(async ({ page, url, errors }) => {
  await page.goto(url + '/?play=1'); await waitReady(page, errors, 'window.ready && game.mode==="play"');
  const res = await page.evaluate(([SITES, old]) => {
    const g = game, T = dbg.TER; g.manual = true; const H = T.getHeight, reg = (x, z) => T.biomeAt(x, z, 0.5) || 'valley';
    const paths = [...T.trails.map(t => t.pts), T.ascentPath, ...T.PATHS].flat();
    const near = (x, z) => { let b = null, bd = 1e9; for (const p of paths) { const d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; b = p; } } return [b, bd]; };
    const spots = Object.values(dbg.SPOTS).map(s => s.p); const out = {}, log = [], taken = [];
    for (const k in old) if (k.startsWith('q_')) for (const p of old[k]) taken.push([p[0], p[1], -8]); else taken.push([old[k][0], old[k][1], 16]);
    for (const [id, [x0, z0, R, rad]] of Object.entries(SITES)) {
      let best = null, bs = 1e9;
      for (let r = 0; r <= 260; r += 8) { const n = r ? Math.ceil(r / 6) : 1; for (let i = 0; i < n; i++) { const a = i / n * 6.283, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
        if (reg(x, z) !== R || !T.inBounds(x, z, 40) || !g.x.reach(x, z) || T.nearSite(x, z, rad + 10) || Math.hypot(x - T.L.camp.x, z - T.L.camp.z) < 70 || Math.hypot(x - T.L.summit.x, z - T.L.summit.z) < 160 || Math.hypot(x - T.L.ruins.x, z - T.L.ruins.z) < 70) continue;
        if (taken.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2] + rad + 22)) continue;
        const h = H(x, z); if (h < (R === 'swamp' ? -0.2 : 1.2)) continue; let dev = 0, bad = 0, cols = 0;
        for (let k = 0; k < 24; k++) { const q = k / 12 * 6.283, d = k < 12 ? rad : rad * 0.55, px = x + Math.cos(q) * d, pz = z + Math.sin(q) * d, ph = H(px, pz); dev = Math.max(dev, Math.abs(ph - h)); if (reg(px, pz) !== R || ph < (R === 'swamp' ? -0.7 : 0.5) || T.lavaAt(px, pz) > 0.02 || T.nearSite(px, pz, 4)) bad++; if (dbg.nearCollider(px, pz, 3)) cols++; }
        if (bad > 2) continue;
        const [p, pd] = near(x, z); let climb = 0; for (let s = 0; s < 1; s += 0.1) { const ax = x + (p[0] - x) * s, az = z + (p[1] - z) * s, bx = x + (p[0] - x) * (s + 0.1), bz = z + (p[1] - z) * (s + 0.1); climb = Math.max(climb, Math.abs(H(ax, az) - H(bx, bz)) / Math.max(1, pd * 0.1)); }
        const sc = r * 0.2 + dev * 6 + cols * 4 + bad * 20 + Math.max(0, pd - 70) * 0.5 + (pd < rad * 0.7 ? 12 : 0) + Math.max(0, climb - 0.5) * 60 + spots.filter(o => Math.hypot(o[0] - x, o[1] - z) < rad + 8).length * 12;
        if (sc < bs) { bs = sc; best = [Math.round(x), Math.round(z), +Math.atan2(p[0] - x, p[1] - z).toFixed(2), +dev.toFixed(1), cols, Math.round(pd)]; } }
        if (best && r > 80 && bs < r * 0.2) break; }
      if (!best) { log.push('NONE ' + id); continue; } taken.push([best[0], best[1], rad]); out[id] = best.slice(0, 3); log.push(`${id} ${best.join(' ')} moved ${Math.round(Math.hypot(best[0] - x0, best[1] - z0))}`);
    }
    return { out, log };
  }, [NEW, old]);
  console.log(res.log.join('\n')); fs.writeFileSync('src/sites4.json', JSON.stringify({ ...old, ...res.out }).replace(/\],"/g, '],\n"'));
});
