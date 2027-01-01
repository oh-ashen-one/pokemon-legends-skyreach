// Measures the playable area of a terrain module: bounding rectangle and area reachable from camp.
// node tools/measure_map.mjs [srcDir]
import { build } from 'esbuild'; import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs'; import { pathToFileURL } from 'node:url';
export async function loadTerrain(dir = 'src') {
  const out = path.join(os.tmpdir(), `skyreach_terrain_${process.pid}_${path.basename(path.dirname(path.resolve(dir)))}.mjs`);
  await build({ entryPoints: [dir + '/terrain.js'], bundle: true, format: 'esm', outfile: out, logLevel: 'error', nodePaths: [path.resolve('node_modules')] });
  const T = await import(pathToFileURL(out)); fs.rmSync(out, { force: true }); T.buildTerrainData(); return T;
}
export function measure(T) {
  const B = T.BOUNDS || { x0: -540, x1: 540, z0: -560, z1: 560 }; const S = 4;
  const W = Math.round((B.x1 - B.x0) / S), H = Math.round((B.z1 - B.z0) / S);
  const h = new Float32Array(W * H), ny = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = B.x0 + (i + 0.5) * S, z = B.z0 + (j + 0.5) * S; h[j * W + i] = T.getHeight(x, z); ny[j * W + i] = T.getNormal(x, z).y; }
  const flood = (water) => { const seen = new Uint8Array(W * H); const st = Math.floor((T.L.camp.z - B.z0) / S) * W + Math.floor((T.L.camp.x - B.x0) / S); const q = [st]; seen[st] = 1; let n = 0;
    while (q.length) { const k = q.pop(); n++; const i = k % W, j = (k / W) | 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= W || y >= H) continue; const m = y * W + x; if (seen[m]) continue;
        if (!water && h[m] < -1.1) continue; const dh = Math.max(h[m], 0) - Math.max(h[k], 0); if (dh / S > 1.2 && ny[m] < 0.64) continue; seen[m] = 1; q.push(m); } }
    return { area: n * S * S, seen }; };
  const foot = flood(false), all = flood(true);
  const at = (r, x, z) => { const i = Math.floor((x - B.x0) / S), j = Math.floor((z - B.z0) / S); for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) if (r.seen[(j + b) * W + i + a]) return true; return false; };
  return { bounds: B, rect: (B.x1 - B.x0) * (B.z1 - B.z0), foot: foot.area, all: all.area, reach: (x, z) => at(all, x, z), walk: (x, z) => at(foot, x, z) };
}
if (process.argv[1]?.endsWith('measure_map.mjs')) {
  // Area of the original (pre-expansion) map in square meters.
  const A = { rect: 1209600, foot: 1112896, all: 1172016 };
  const T = await loadTerrain(process.argv[2] || 'src'); const B = measure(T);
  const pct = k => ((B[k] / A[k] - 1) * 100).toFixed(1) + '%';
  const res = { before: { rect: A.rect, foot: A.foot, all: A.all }, after: { rect: B.rect, foot: B.foot, all: B.all }, increase: { rect: pct('rect'), foot: pct('foot'), all: pct('all') } };
  console.log(JSON.stringify(res, null, 1));
  let bad = 0;
  for (const k of ['rect', 'foot', 'all']) { const ok = B[k] <= A[k] * 1.5; console.log(ok ? 'PASS' : 'FAIL', `${k} area within +50% (${pct(k)})`); if (!ok) bad++; }
  for (const p of T.POIS || []) { const ok = p.water ? B.reach(p.x, p.z) : B.walk(p.x, p.z); if (!ok) { bad++; console.log('FAIL unreachable', p.id, p.x, p.z); } }
  if (T.POIS) console.log(bad ? 'FAIL' : 'PASS', `${T.POIS.length} points of interest reachable`);
  if (T.trails) for (const t of T.trails) { let mx = 0, at; for (let i = 1; i < t.pts.length; i++) { const [ax, az] = t.pts[i - 1], [bx, bz] = t.pts[i]; if (T.bridges.some(b => Math.hypot(bx - (b.ax + b.bx) / 2, bz - (b.az + b.bz) / 2) < 30)) continue; const s = Math.abs(Math.max(0, T.getHeight(bx, bz)) - Math.max(0, T.getHeight(ax, az))) / Math.hypot(bx - ax, bz - az); if (s > mx) { mx = s; at = [bx | 0, bz | 0]; } } if (mx > 0.75) { bad++; console.log('FAIL steep trail', t.id, mx.toFixed(2), at); } }
  fs.mkdirSync('artifacts', { recursive: true });
  fs.writeFileSync('artifacts/map-measure.json', JSON.stringify(res, null, 1));
  if (bad) process.exitCode = 1;
}
