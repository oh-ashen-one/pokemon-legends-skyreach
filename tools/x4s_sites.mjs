// Bakes open, reachable ground for the second expansion's hideouts, arenas and quest spots into src/sites4.json.
import fs from 'node:fs';
import { withBrowser, waitReady } from './harness.mjs';
// id: [x, z, reg, radius]
const SITES = {
  // cult hideouts
  h_coast: [-120, 470, 'coast', 14], h_swamp: [-520, 600, 'swamp', 14], h_canyon: [590, 400, 'canyon', 12], h_grave: [-600, 120, 'grave', 14], h_snow: [-470, -250, 'snow', 12], h_volcano: [400, -290, 'volcano', 12], h_valley: [-60, -110, 'valley', 14],
  // set pieces
  s_swamp: [-470, 380, 'swamp', 10], s_canyon: [440, 300, 'canyon', 10], s_grave: [-560, 200, 'grave', 16], s_snow: [-600, -230, 'snow', 8], s_volcano: [560, -150, 'volcano', 14], s_valley: [60, -60, 'valley', 16],
  // gyms
  g_valley: [70, 270, 'valley', 13], g_coast: [160, 480, 'coast', 13], g_swamp: [-360, 540, 'swamp', 13], g_canyon: [640, -40, 'canyon', 11], g_grave: [-500, -60, 'grave', 13], g_snow: [-500, -200, 'snow', 11], g_volcano: [420, -260, 'volcano', 10],
  league: [-70, 200, 'valley', 14],
  // postgame arenas
  a_lugia: [470, 520, 'coast', 18], a_zama: [-250, 250, 'valley', 18], a_thund: [100, -120, 'valley', 18], a_heatran: [600, -110, 'volcano', 16], a_cress: [-640, 60, 'grave', 16], a_calyrex: [-150, -60, 'valley', 18],
  // hunts
  u1: [-380, 120, 'valley', 10], u2: [300, 400, 'valley', 10], u3: [-650, 450, 'swamp', 10], u4: [380, 330, 'canyon', 10], u5: [-660, -60, 'grave', 10], u6: [350, -300, 'volcano', 10], u7: [-200, 500, 'coast', 10], u8: [-440, -300, 'snow', 10],
};
// quest giver spots beside each settlement
const TOWNS = { base: 3, hamlet: 2, harbor: 2, stilt: 2, outpost: 2, hollow: 2, lodge: 2, forge: 2 };
await withBrowser(async ({ page, url, errors }) => {
  await page.goto(url + '/?play=1'); await waitReady(page, errors, 'window.ready && game.mode==="play"');
  const res = await page.evaluate(([SITES, TOWNS]) => {
    const g = game, T = dbg.TER, X = dbg.X; g.manual = true; const H = T.getHeight, reg = (x, z) => T.biomeAt(x, z, 0.5) || 'valley';
    const paths = [...T.trails.map(t => t.pts), T.ascentPath, ...T.PATHS.map(P => { const o = []; for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < 20; k++) o.push([P[i][0] + (P[i + 1][0] - P[i][0]) * k / 20, P[i][1] + (P[i + 1][1] - P[i][1]) * k / 20]); return o; })].flat();
    const near = (x, z) => { let b = null, bd = 1e9; for (const p of paths) { const d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; b = p; } } return [b, bd]; };
    const old = Object.values(dbg.SPOTS).map(s => s.p); const out = {}, log = [], taken = [];
    for (const [id, [x0, z0, R, rad]] of Object.entries(SITES)) {
      let best = null, bs = 1e9;
      for (let r = 0; r <= 220; r += 6) { const n = r ? Math.ceil(r / 5) : 1; for (let i = 0; i < n; i++) { const a = i / n * 6.283, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
        if (reg(x, z) !== R || !T.inBounds(x, z, 40) || !g.x.reach(x, z) || T.nearSite(x, z, rad + 8) || Math.hypot(x - T.L.camp.x, z - T.L.camp.z) < 45 || Math.hypot(x - T.L.summit.x, z - T.L.summit.z) < 130 || Math.hypot(x - T.L.ruins.x, z - T.L.ruins.z) < 60) continue;
        if (taken.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2] + rad + 30)) continue;
        const h = H(x, z); if (h < (R === 'swamp' ? -0.2 : 1)) continue; let dev = 0, bad = 0, cols = 0;
        for (let k = 0; k < 16; k++) { const q = k / 8 * 6.283, d = k < 8 ? rad : rad * 0.55, px = x + Math.cos(q) * d, pz = z + Math.sin(q) * d, ph = H(px, pz); dev = Math.max(dev, Math.abs(ph - h)); if (reg(px, pz) !== R || ph < (R === 'swamp' ? -0.7 : 0.4) || T.lavaAt(px, pz) > 0.02) bad++; if (dbg.nearCollider(px, pz, 3)) cols++; }
        if (bad > 1) continue; if (dbg.nearCollider(x, z, 4)) cols += 2;
        const [p, pd] = near(x, z); let climb = 0; for (let s = 0; s < 1; s += 0.1) { const ax = x + (p[0] - x) * s, az = z + (p[1] - z) * s, bx = x + (p[0] - x) * (s + 0.1), bz = z + (p[1] - z) * (s + 0.1); climb = Math.max(climb, Math.abs(H(ax, az) - H(bx, bz)) / Math.max(1, pd * 0.1)); }
        let sc = r * 0.25 + dev * 6 + cols * 5 + bad * 20 + Math.max(0, pd - 50) * 0.6 + (pd < rad * 0.6 ? 8 : 0) + Math.max(0, climb - 0.5) * 60 + old.filter(o => Math.hypot(o[0] - x, o[1] - z) < rad + 6).length * 10;
        if (sc < bs) { bs = sc; best = [Math.round(x), Math.round(z), +Math.atan2(p[0] - x, p[1] - z).toFixed(2), +dev.toFixed(1), cols, Math.round(pd)]; } }
        if (best && r > 60 && bs < r * 0.25) break; }
      if (!best) { log.push('NONE ' + id); continue; } taken.push([best[0], best[1], rad]); out[id] = best.slice(0, 3); log.push(`${id} ${best.join(' ')} moved ${Math.round(Math.hypot(best[0] - x0, best[1] - z0))}`);
    }
    // small quest spots: three per region near trails
    let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (const R of ['valley', 'coast', 'swamp', 'canyon', 'grave', 'snow', 'volcano']) { const c = [];
      for (let i = 0; i < 30000 && c.length < 8; i++) { const p = paths[Math.floor(rnd() * paths.length)]; if (reg(p[0], p[1]) !== R) continue; const a = rnd() * 6.28, d = 10 + rnd() * 25, x = p[0] + Math.cos(a) * d, z = p[1] + Math.sin(a) * d;
        if ([[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]].some(([u, v]) => reg(x + u, z + v) !== R) || !g.x.reach(x, z) || !X.standable(x, z, i > 10000 ? 1.5 : 3) || H(x, z) < 0.3 || T.nearSite(x, z, 10) || Math.abs(H(x, z) - H(p[0], p[1])) > (i > 10000 ? 9 : 5) || Math.hypot(x - T.L.summit.x, z - T.L.summit.z) < 200 && R === 'valley' && z < -150) continue;
        if (Math.abs(g.groundAt(x, z) - H(x, z)) > 0.05 || taken.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2] + 15) || c.some(q => Math.hypot(q[0] - x, q[1] - z) < (i > 10000 ? 40 : 70))) continue; c.push([Math.round(x), Math.round(z)]); }
      out['q_' + R] = c; if (c.length < 6) log.push('few ' + R + c.length); }
    return { out, log };
  }, [SITES, TOWNS]);
  console.log(res.log.join('\n')); fs.writeFileSync('src/sites4.json', JSON.stringify(res.out).replace(/\],"/g, '],\n"'));
});
