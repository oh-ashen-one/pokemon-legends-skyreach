// Bakes clear standing spots for villagers, trainers and story objects into src/spots.json.
// Every spot is checked against the actual building and prop geometry so nobody stands inside a wall.
import fs from 'node:fs';
import { build } from 'esbuild';
import { withBrowser, waitReady } from './harness.mjs';
const out = await build({ entryPoints: ['src/story.js'], bundle: true, format: 'iife', globalName: 'STORY', write: false });
const lib = out.outputFiles[0].text;

await withBrowser(async ({ page, url, errors }) => {
  await page.goto(url + '/?play=1'); await waitReady(page, errors, 'window.ready && game.mode==="play"');
  await page.addScriptTag({ content: lib + ';window.STORY=STORY;' });
  const res = await page.evaluate(() => {
    const g = game, T = dbg.TER, X = dbg.X, S = window.STORY; g.manual = true;
    // gather world-space triangles of all static props
    const meshes = []; const V3 = g.player.pos.constructor;
    for (const root of [g.props.group, g.props.lm.group]) { root.updateMatrixWorld(true); root.traverse(o => { if (o.isMesh && o.geometry.attributes.position && !o.isInstancedMesh) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const s = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld); meshes.push({ o, s }); } }); }
    const grid = (cx, cz, R) => {
      const C = 0.5, N = Math.ceil(R * 2 / C), occ = new Uint8Array(N * N), x0 = cx - R, z0 = cz - R; const a = new V3(), b = new V3(), c = new V3(), p = new V3();
      const mark = (x, y, z) => { const i = Math.floor((x - x0) / C), j = Math.floor((z - z0) / C); if (i < 0 || j < 0 || i >= N || j >= N) return; const h = y - g.groundAt(x, z); if (h > 0.3 && h < 3.2) occ[j * N + i] = 1; };
      for (const { o, s } of meshes) { if (Math.hypot(s.center.x - cx, s.center.z - cz) > s.radius + R * 1.5) continue; const P = o.geometry.attributes.position, I = o.geometry.index; const n = I ? I.count : P.count;
        for (let t = 0; t < n; t += 3) { a.fromBufferAttribute(P, I ? I.getX(t) : t).applyMatrix4(o.matrixWorld); if (Math.abs(a.x - cx) > R + 30 || Math.abs(a.z - cz) > R + 30) continue;
          b.fromBufferAttribute(P, I ? I.getX(t + 1) : t + 1).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P, I ? I.getX(t + 2) : t + 2).applyMatrix4(o.matrixWorld);
          if (Math.max(a.x, b.x, c.x) < x0 || Math.min(a.x, b.x, c.x) > x0 + 2 * R || Math.max(a.z, b.z, c.z) < z0 || Math.min(a.z, b.z, c.z) > z0 + 2 * R) continue;
          const L = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)); const k = Math.min(60, Math.max(1, Math.ceil(L / 0.4)));
          for (let u = 0; u <= k; u++) for (let v = 0; v <= k - u; v++) { p.copy(a).multiplyScalar(u / k).addScaledVector(b, v / k).addScaledVector(c, (k - u - v) / k); mark(p.x, p.y, p.z); } } }
      return (x, z, r) => { for (let dx = -r; dx <= r; dx += C) for (let dz = -r; dz <= r; dz += C) { if (dx * dx + dz * dz > r * r) continue; const i = Math.floor((x + dx - x0) / C), j = Math.floor((z + dz - z0) / C); if (i < 0 || j < 0 || i >= N || j >= N || occ[j * N + i]) return false; } return true; };
    };
    const r1 = v => Math.round(v * 10) / 10;
    const ok = (x, z, pad = 1.2) => X.standable(x, z, pad) && T.getHeight(x, z) > 0.25 && Math.abs(g.groundAt(x, z) - T.getHeight(x, z)) < 0.05;
    const spots = {}; const log = [];
    for (const [pid, P] of Object.entries(S.PLACES)) {
      const site = P.site ? T.SITES[P.site] : P; const cx = site.x, cz = site.z, R = Math.min(site.r, 26);
      const free = grid(cx, cz, R + 22); const clear = (x, z, r = 1.3) => ok(x, z, r) && free(x, z, r);
      const camp = pid === 'base' ? g.props.healSpot : g.x.camps.find(c => c.id === pid)?.pos || { x: cx, z: cz };
      const taken = []; const cast = S.CAST.filter(c => c.at === pid);
      const near = (tx, tz, gap, test = clear) => { for (let r = 0; r < 30; r += 0.75) for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; const x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r; if (Math.hypot(x - cx, z - cz) > R + 16) continue; if (taken.some(t => Math.hypot(t[0] - x, t[1] - z) < gap)) continue; if (test(x, z)) return [x, z]; if (r === 0) break; } return null; };
      const seg = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s <= d; s += 0.5) { const x = a[0] + (b[0] - a[0]) * s / d, z = a[1] + (b[1] - a[1]) * s / d; if (!clear(x, z, 0.9)) return false; } return Math.abs(T.getHeight(...a) - T.getHeight(...b)) < 2.5; };
      if (pid === 'base') taken.push([-8, 242], [-8, 238], [-8, 234]);
      cast.forEach((c, i) => {
        let tx, tz; const ang = (P.site ? g.props.lm.entryAngle(site) : 0) + i * 2.4 + 0.8;
        if (c.role === 'nurse') { tx = camp.x + (cx - camp.x) * 0.15 + 2; tz = camp.z + (cz - camp.z) * 0.15; }
        else if (pid === 'base' && c.role === 'prof') { tx = -3.5; tz = 236; }
        else { const rr = pid === 'harbor' ? 8 + (i % 2) * 3 : 6 + (i % 3) * 3.5; tx = cx + Math.sin(ang) * rr; tz = cz + Math.cos(ang) * rr; }
        const s = near(tx, tz, c.role === 'nurse' ? 2.5 : 5) || near(tx, tz, 2); if (!s) { log.push('nospot ' + c.id); return; }
        taken.push(s); const e = { p: [r1(s[0]), r1(s[1]), +(Math.atan2((c.role === 'nurse' ? camp.x : cx) - s[0], (c.role === 'nurse' ? camp.z : cz) - s[1])).toFixed(2)] };
        if (pid === 'base' && c.role === 'prof') e.p[2] = +Math.atan2(-8 - s[0], 242 - s[1]).toFixed(2);
        if (c.walk) { e.w = []; for (let k = 0; k < 40 && e.w.length < 3; k++) { const a = k * 2.4, d = 5 + (k % 5) * 1.5; const q = [s[0] + Math.cos(a) * d, s[1] + Math.sin(a) * d]; if (clear(q[0], q[1]) && seg(s, q) && !e.w.some(w => Math.hypot(w[0] - q[0], w[1] - q[1]) < 4)) e.w.push(q.map(r1)); } if (!e.w.length) log.push('nowalk ' + c.id); }
        else if (c.role === 'folk' || c.role === 'warden') { for (let k = 0; k < 24; k++) { const a = k * 2.4, d = 3 + (k % 3); const q = [s[0] + Math.cos(a) * d, s[1] + Math.sin(a) * d]; if (clear(q[0], q[1]) && seg(s, q) && !taken.some(t => Math.hypot(t[0] - q[0], t[1] - q[1]) < 2.5)) { e.n = q.map(r1); taken.push(q); break; } } }
        spots[c.id] = e;
      });
    }
    const path = id => id === 'asc' ? T.ascentPath : id[0] === 'p' && id.length === 2 ? (() => { const P = T.PATHS[+id[1]], o = []; for (let i = 0; i < P.length - 1; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 4); for (let k = 0; k < n; k++) o.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); } return o; })() : T.trails.find(t => t.id === id).pts;
    const regOf = (x, z) => T.biomeAt(x, z, 0.5) || 'valley';
    const deep = (x, z, reg) => [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]].every(([a, b]) => regOf(x + a, z + b) === reg);
    for (const t of S.TRAINERS) {
      const pts = path(t.at[0]); const i0 = Math.floor(t.at[1] * (pts.length - 1)); let found = null;
      for (let k = 0; k < 60 && !found; k++) { const i = Math.max(1, Math.min(pts.length - 2, i0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2))); const [x, z] = pts[i], [nx, nz] = pts[i + 1]; const d = Math.hypot(nx - x, nz - z) || 1; const sx = -(nz - z) / d, sz = (nx - x) / d;
        if (!deep(x, z, t.reg) || T.nearSite(x, z, 12)) continue;
        for (const off of [4.5, -4.5, 3.5, -3.5, 6, -6]) { const px = x + sx * off, pz = z + sz * off; if (ok(px, pz, 1.5) && Math.abs(T.getHeight(px, pz) - T.getHeight(x, z)) < 1.5 && grid(px, pz, 4)(px, pz, 1.5)) { found = [r1(px), r1(pz), +Math.atan2(x - px - (nx - x) / d * 3, z - pz - (nz - z) / d * 3).toFixed(2)]; break; } } }
      if (!found) log.push('notrainer ' + t.id); else spots[t.id] = { p: found };
    }
    const open = (x, z, reg, pad = 3) => { for (let r = 0; r < 160; r += 3) for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if ((!reg || deep(px, pz, reg)) && g.x.reach(px, pz) && ok(px, pz, pad) && !T.nearSite(px, pz, 4) && [0, 1, 2, 3].every(q => Math.abs(T.getHeight(px + Math.cos(q * 1.57) * 5, pz + Math.sin(q * 1.57) * 5) - T.getHeight(px, pz)) < 2.2) && grid(px, pz, 5)(px, pz, 2.5)) return [r1(px), r1(pz)]; if (!r) break; } return null; };
    for (const [id, R] of Object.entries(S.RIVAL_FIGHTS)) { const reg = { r1: 'valley', r2: 'coast', r3: 'grave', r4: 'valley' }[id]; let best = null, bd = 1e9; for (const pts of [...T.trails.map(t => t.pts), T.ascentPath]) for (const p of pts) { const d = Math.hypot(p[0] - R.at[0], p[1] - R.at[1]); if (d < bd && deep(p[0], p[1], reg) && ok(p[0], p[1], 1) && !T.nearSite(p[0], p[1], 2)) { bd = d; best = p; } } spots[id] = { p: [r1(best[0]), r1(best[1]), 0] }; }
    for (const c of S.CHAPTERS) for (const s of c.steps) if (s.k === 'cores') s.spots.forEach((p, i) => { const id = c.id + (s.tag || '') + '_' + i; const q = open(p[0], p[1], c.reg); if (!q) log.push('nocore ' + id); else spots[id] = { p: q }; });
    return { spots, log };
  });
  console.log(res.log.join('\n') || 'all placed', Object.keys(res.spots).length);
  fs.writeFileSync('src/spots.json', JSON.stringify(res.spots).replace(/\},"/g, '},\n"'));
});
