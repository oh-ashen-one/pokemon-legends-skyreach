import * as THREE from 'three';
import { noise, fbm, ridged, smooth, lerp, clamp, rng, patch, CLOUD_SHADOW, U } from './util.js';
import { erode, blur, TerrainLight } from './relief.js';
import { buildBackdrop } from './backdrop.js';
import { BOUNDS, BIOMES, BIOME_IDS, SITES, TRAILS, POIS, biomeWeights, shape, lavaDist, riverDist, shoreZ, seaSpan, VOLCANO, CLIFFS } from './biomes.js';
export { CLIFFS };
export { BOUNDS, BIOMES, BIOME_IDS, SITES, POIS, inBounds } from './biomes.js';

export const SIZE = 1750, HALF = SIZE / 2, N = 640, CELL = SIZE / N;
export const WATER_Y = 0;
export const L = {
  camp: new THREE.Vector3(-10, 0, 250),
  plains: new THREE.Vector3(10, 0, 130),
  forest: new THREE.Vector3(-270, 0, 60),
  ruins: new THREE.Vector3(-300, 0, -20),
  lake: new THREE.Vector3(250, 0, 90),
  island: new THREE.Vector3(285, 0, 60),
  foothills: new THREE.Vector3(110, 0, -110),
  summit: new THREE.Vector3(20, 150, -360),
  peak: new THREE.Vector3(-120, 0, -590),
  snorlax: new THREE.Vector3(-140, 0, 166),
  dock: new THREE.Vector3(128, 0, 120),
};
export const ARENA_R = 46;
export const LAKE_R = 125;

// Path network (x,z). The ascent carries explicit heights.
export const PATHS = [
  [[-10, 250], [0, 190], [-15, 120], [15, 40], [20, -60]],
  [[0, 190], [60, 160], [128, 120]],
  [[-15, 120], [-90, 140], [-150, 150], [-220, 110], [-260, 40], [-300, -20]],
  [[20, -60], [-80, -90], [-200, -80], [-300, -20]],
];
export const ASCENT = [[20, -60], [80, -110], [140, -150], [190, -200], [205, -270], [180, -330], [130, -300], [110, -250], [80, -270], [85, -320], [60, -345]];

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az; const t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz));
  return [Math.hypot(px - ax - dx * t, pz - az - dz * t), t];
}
function smoothPath(pts, n = 8) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])));
  return c.getSpacedPoints(pts.length * n).map(v => [v.x, v.z]);
}
const flatPaths = PATHS.map(p => smoothPath(p, 10));
export const ascentPath = smoothPath(ASCENT, 14);

export function lakeDist(x, z) {
  const dx = (x - L.lake.x) / 1.0, dz = (z - L.lake.z) / 1.25;
  const a = Math.atan2(dz, dx);
  const r = LAKE_R * (1 + 0.13 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 5 + 2) + 0.08 * noise(x * 0.012, z * 0.012));
  return Math.hypot(dx, dz) - r; // <0 inside
}
export function forestMask(x, z) {
  const d = Math.hypot((x - L.forest.x) / 150, (z - L.forest.z) / 230) + fbm(x * 0.01, z * 0.01, 2) * 0.35;
  return smooth(1.1, 0.75, d);
}
export function foothillMask(x, z) {
  return smooth(170, 80, Math.hypot((x - L.foothills.x) / 1.4, (z + 130) / 0.8) + fbm(x * 0.01 + 9, z * 0.01, 2) * 40);
}

export const KNOLLS = [[-95, 40, 26, 14], [75, 10, 22, 12], [-60, 330, 40, 16], [150, -40, 30, 18], [-150, -150, 40, 22], [60, 320, 30, 10], [-380, 250, 50, 25], [420, 250, 50, 25], [-30, -150, 30, 16], [300, -130, 40, 24]];
function baseHeight(x, z) {
  // rolling plains
  let h = 4 + fbm(x * 0.004 + 3, z * 0.004, 3) * 14 + fbm(x * 0.02, z * 0.02, 2) * 1.2;
  // scattered knolls and rocky outcrops
  for (const [kx, kz, kr, kh] of KNOLLS) { const d = Math.hypot(x - kx, z - kz) / kr + noise(x * 0.03, z * 0.03) * 0.15; if (d < 1.6) h += kh * (smooth(1.0, 0.7, d) * 0.55 + smooth(1.6, 0.2, d) * 0.45); }
  // gentle rise toward north
  h += smooth(100, -250, z) * 22;
  // southern overlook hill behind camp
  h += 16 * smooth(160, 0, Math.hypot(x + 20, z - 360));
  // forest hills
  h += forestMask(x, z) * (6 + fbm(x * 0.008 + 40, z * 0.008, 3) * 14);
  // foothill mesas / terraces
  const fm = foothillMask(x, z);
  if (fm > 0) {
    const m = fbm(x * 0.012 + 70, z * 0.012, 3);
    const terr = smooth(0.12, 0.3, m) * 9;
    h += fm * terr;
  }
  // main mountain massif
  const sx = x - L.summit.x, sz = z - L.summit.z;
  const sd = Math.hypot(sx * 0.85, sz);
  const warp = fbm(x * 0.004, z * 0.004, 3) * 60;
  const mass = smooth(300, 40, sd + warp);
  const rg = ridged(x * 0.0045 + 11, z * 0.0045, 4);
  let mh = Math.pow(mass, 1.3) * 125 + rg * 40 * smooth(0.05, 0.6, mass) * smooth(70, 160, sd);
  const peak = (px, pz, R, H, k = 1.5) => { const d = Math.hypot(x - px, z - pz) + warp * 0.5; const t = smooth(R, 0, d); const ang = Math.atan2(z - pz, x - px);
    const spur = 0.5 + 0.5 * Math.sin(ang * 5 + px + noise(x * 0.01, z * 0.01) * 1.5);
    const tt = clamp(1 - d / R); return Math.pow(tt, k) * H * (0.88 + 0.3 * spur * (1 - tt * 0.7)) * (1 - 0.1 * smooth(0.85, 1, tt)) + rg * H * 0.24 * Math.sin(tt * 3.05) ; };
  mh += peak(L.peak.x, L.peak.z, 300, 420, 1.45);
  mh += peak(230, -560, 240, 270, 1.5);
  mh += peak(-360, -420, 250, 220, 1.5);
  mh += peak(400, -330, 200, 120, 1.4);
  h += mh;
  // boundary ridges (only the northern rim of the old valley remains)
  const e = Math.max(Math.abs(x) * 0.8, -z) + warp * 0.8;
  const edge = smooth(480, 720, e) * smooth(-300, -450, z);
  h += 8 + edge * edge * 110 + ridged(x * 0.004 + 3, z * 0.004 + 8, 3) * 75 * edge;
  // summit plateau: a raised table with open sky around it
  const ad = Math.hypot(sx, sz);
  { const cap = L.summit.y - 8 - Math.max(0, ad - ARENA_R) * 0.8 + Math.pow(Math.max(0, ad - 120), 1.25) * 1.3 + rg * 45 * smooth(100, 200, ad) + (ridged(x * 0.015, z * 0.015, 3) - 0.35) * 22 * smooth(70, 130, ad); if (h > cap) h = cap; }
  h = Math.max(h, lerp(h, L.summit.y - 0.3, smooth(ARENA_R + 34, ARENA_R + 2, ad + noise(x * 0.05, z * 0.05) * 5)));
  h = shape(x, z, h, biomeWeights(x, z));
  // lake basin
  const ld = lakeDist(x, z);
  if (ld < 90) {
    const shore = ld > 0 ? lerp(0.0, h, smooth(0, 70, ld)) + Math.min(ld, 6) * 0.12 * smooth(70, 20, ld) : -14 * (1 - Math.exp(ld / 40));
    h = ld > 0 ? Math.max(shore, Math.min(h, ld * 0.2)) : shore;
    if (ld > 0) { const rd = riverDist(x, z); const hh = lerp(ld * 0.16 + Math.max(0, ld - 8) * 0.2, h, smooth(6, 60, ld)); h = rd < 30 ? lerp(Math.min(h, hh), hh, smooth(10, 30, rd)) : hh; }
    const id = Math.hypot(x - L.island.x, z - L.island.z) + noise(x * 0.05, z * 0.05) * 5;
    h = Math.max(h, lerp(-14, 5, smooth(48, 14, id)));
  }
  return h;
}

export const heights = new Float32Array((N + 1) * (N + 1));
export const splat = new Uint8Array((N + 1) * (N + 1) * 4); // r path, g forest, b tall grass, a grass density
export const tallGrass = []; // {x,z,r}

function flatten(cx, cz, r, fall, target) {
  const t = target ?? sampleRaw(cx, cz);
  forRegion(cx, cz, r + fall, (i, x, z) => { const d = Math.hypot(x - cx, z - cz); heights[i] = lerp(heights[i], t, smooth(r + fall, r, d)); });
  return t;
}
function forRegion(cx, cz, r, fn) {
  const x0 = Math.max(0, Math.floor((cx - r + HALF) / CELL)), x1 = Math.min(N, Math.ceil((cx + r + HALF) / CELL));
  const z0 = Math.max(0, Math.floor((cz - r + HALF) / CELL)), z1 = Math.min(N, Math.ceil((cz + r + HALF) / CELL));
  for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) fn(j * (N + 1) + i, i * CELL - HALF, j * CELL - HALF);
}
const sampleRaw = (x, z) => getHeight(x, z);

export function getHeight(x, z) {
  const fx = clamp((x + HALF) / CELL, 0, N - 0.001), fz = clamp((z + HALF) / CELL, 0, N - 0.001);
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * (N + 1) + i;
  const a = heights[k], b = heights[k + 1], c = heights[k + N + 1], d = heights[k + N + 2];
  // match triangle split
  return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
export function getNormal(x, z, out = new THREE.Vector3()) {
  const e = 1.5; return out.set(getHeight(x - e, z) - getHeight(x + e, z), 2 * e, getHeight(x, z - e) - getHeight(x, z + e)).normalize();
}
export function splatAt(x, z, ch) {
  const i = clamp(Math.round((x + HALF) / CELL), 0, N), j = clamp(Math.round((z + HALF) / CELL), 0, N);
  return splat[(j * (N + 1) + i) * 4 + ch] / 255;
}
export function inTallGrass(x, z) {
  for (const g of tallGrass) { const dx = x - g.x, dz = z - g.z; if (dx * dx + dz * dz < g.r * g.r * 4 && tallAt(g, x, z) > 0.2) return true; }
  return false;
}
export function tallAt(g, x, z) {
  const d = Math.hypot((x - g.x) / g.sx, (z - g.z)) / g.r + noise(x * 0.12, z * 0.12) * 0.25;
  return smooth(1.05, 0.7, d);
}

export let heightTex, splatTex;
const pathDist = new Float32Array((N + 1) * (N + 1)).fill(999);

// Erosion gullies on the high peaks and outer ridges, kept clear of the playable ascent.
function carveGullies() {
  const W = N + 1, sm = blur(heights, W, 6), out = new Float32Array(heights.length);
  for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) {
    const k = j * W + i, x = i * CELL - HALF, z = j * CELL - HALF, h = heights[k];
    const ad = Math.hypot(x - L.summit.x, z - L.summit.z);
    const edge = smooth(-60, 80, Math.max(BOUNDS.x0 - x, x - BOUNDS.x1, BOUNDS.z0 - z, z - BOUNDS.z1));
    const m = Math.max(smooth(110, 200, h) * smooth(110, 190, ad) * smooth(-250, -380, z), edge * smooth(60, 130, h) * 0.6);
    if (m <= 0.01) continue;
    const sx = (sm[k + 1] - sm[k - 1]) / (2 * CELL), sz = (sm[k + W] - sm[k - W]) / (2 * CELL);
    const sl = Math.hypot(sx, sz); const q = Math.min(sl, 0.8) / Math.max(sl, 1e-3);
    out[k] = erode(x * 0.009, z * 0.009, sx * q, sz * q, 3) * 15 * m * smooth(0.15, 0.7, sl);
  }
  const soft = blur(out, W, 1); for (let k = 0; k < out.length; k++) heights[k] += soft[k];
}

export const nearPath = (x, z, r) => pathDist[clamp(Math.round((z + HALF) / CELL), 0, N) * (N + 1) + clamp(Math.round((x + HALF) / CELL), 0, N)] < r;
export let tlight;
const bw = new Uint8Array((N + 1) * (N + 1) * 6);
export const biomeA = new Uint8Array((N + 1) * (N + 1) * 4), biomeB = new Uint8Array((N + 1) * (N + 1) * 4);
const cellOf = (x, z) => clamp(Math.round((z + HALF) / CELL), 0, N) * (N + 1) + clamp(Math.round((x + HALF) / CELL), 0, N);
export const biomeW = (x, z, i) => bw[cellOf(x, z) * 6 + i] / 255;
export const frontier = (x, z) => biomeB[cellOf(x, z) * 4 + 3] / 255;
export const lavaAt = (x, z) => biomeB[cellOf(x, z) * 4 + 2] / 255;
export function biomeAt(x, z, min = 0.5) { const o = cellOf(x, z) * 6; let b = -1, m = min * 255; for (let i = 0; i < 6; i++) if (bw[o + i] > m) { m = bw[o + i]; b = i; } return b < 0 ? null : BIOME_IDS[b]; }
const siteList = Object.entries(SITES).filter(([, s]) => s.r).map(([id, s]) => Object.assign(s, { id, kind: POIS.find(p => p.id === id)?.kind }));
export const nearSite = (x, z, pad = 0) => siteList.some(s => Math.abs(x - s.x) < s.r + pad && Math.hypot(x - s.x, z - s.z) < s.r + pad) || CLIFFS.some(c => Math.abs(x - c.x) < 40 && Math.abs(z - c.z) < 40 && Math.hypot(x - c.x + Math.cos(c.a) * 12, z - c.z + Math.sin(c.a) * 12) < 26 + pad);
export const LAVA_POOLS = [[420, -270, 12], [640, -120, 9], [590, -215, 0.1], [400, -150, 8], [520, -420, 14], [660, -300, 10]];

// Trails: smoothed, graded into the terrain, with explicit ramps for the climbs.
export const trails = [];
export const bridges = [];
function buildTrails() {
  const W1 = N + 1;
  for (const T of TRAILS) {
    const c = new THREE.CatmullRomCurve3(T.pts.map(p => new THREE.Vector3(p[0], p[2] ?? 0, p[1])), false, 'centripetal');
    const n = Math.max(8, Math.round(c.getLength() / 4)); const pts = c.getSpacedPoints(n).map(v => [v.x, v.z, v.y]);
    let hs = pts.map(p => T.ramp ? p[2] : getHeight(p[0], p[1]));
    if (!T.ramp) {
      const raw = hs.slice();
      for (let it = 0; it < 40; it++) { const nx = hs.slice(); for (let i = 1; i < hs.length - 1; i++) nx[i] = (hs[i - 1] + hs[i] * 2 + hs[i + 1]) / 4; hs = nx; }
      // limit grade in both directions
      const g = 0.36 * 4; for (let it = 0; it < 6; it++) { for (let i = 1; i < hs.length; i++) hs[i] = clamp(hs[i], hs[i - 1] - g, hs[i - 1] + g); for (let i = hs.length - 2; i >= 0; i--) hs[i] = clamp(hs[i], hs[i + 1] - g, hs[i + 1] + g); }
      hs = hs.map((h, i) => { const e = Math.min(i, hs.length - 1 - i); return lerp(raw[i], h, smooth(0, 3, e)); });
    }
    pts.forEach((p, i) => p[2] = hs[i]);
    // water crossings become bridges; marsh stretches become causeways
    const wet = pts.map(p => riverDist(p[0], p[1]) < 17);
    for (let i = 0; i < pts.length; i++) if (wet[i]) { let j = i; while (j < pts.length - 1 && wet[j + 1]) j++; const a = Math.max(0, i - 1), b = Math.min(pts.length - 1, j + 1); const y = Math.max(3, hs[a], hs[b]); bridges.push({ ax: pts[a][0], az: pts[a][1], bx: pts[b][0], bz: pts[b][1], y, w: 3 }); for (let q = 0; q < pts.length; q++) { const d = q < a ? a - q : q > b ? q - b : 0; if (d < 12) pts[q][2] = lerp(y, pts[q][2], smooth(0, 12, d)); } i = j; }
    for (const p of pts) if (biomeW(p[0], p[1], 2) > 0.2) p[2] = Math.max(p[2], 0.35);
    const R = T.ramp ? 26 : 30; const best = new Map();
    for (let s = 0; s < pts.length - 1; s++) {
      if (wet[s] && wet[s + 1]) continue;
      const [ax, az, ah] = pts[s], [bx, bz, bh] = pts[s + 1];
      forRegion((ax + bx) / 2, (az + bz) / 2, R, (k, x, z) => { const [d, t] = segDist(x, z, ax, az, bx, bz); if (d > R) return; let e = best.get(k); if (!e) best.set(k, e = { d: 1e9, h: 0, w: 0, s: 0 }); const hh = lerp(ah, bh, t); if (d < e.d) { e.d = d; e.h = hh; } const w = 1 / Math.pow(d + 3, 4); e.w += w; e.s += w * hh; });
    }
    for (const [k, e] of best) {
      const x = (k % W1) * CELL - HALF, z = Math.floor(k / W1) * CELL - HALF; const fr = frontierRaw(k);
      const tgt = lerp(e.h, e.s / e.w, smooth(4, 10, e.d)); const cur = heights[k];
      let amt = T.ramp ? smooth(R, 5, e.d) : smooth(R - 4, 4, e.d) * lerp(Math.abs(tgt - cur) > 2 ? 1 : 0.6, 1, fr);
      if (!T.ramp && cur < 0.5 && tgt > cur) amt = Math.max(amt, smooth(8, 3, e.d) * (biomeW(x, z, 2) > 0.2 ? 1 : 0));
      if (T.ramp && cur > tgt) amt = smooth(R * 0.7, 5, e.d);
      heights[k] = lerp(cur, tgt, amt); if (e.d < pathDist[k]) pathDist[k] = e.d;
    }
    trails.push({ id: T.id, pts, ramp: !!T.ramp });
  }
  for (const k of ['frostTop', 'mesaTop', 'caldera']) { const S = SITES[k]; flatten(S.x, S.z, S.r - 6, 6, S.y); }
}
const frontierRaw = k => { let s = 0; for (let i = 0; i < 6; i++) s += bw[k * 6 + i]; return Math.min(1, s / 255); };

export function buildTerrainData() {
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const k = j * (N + 1) + i, x = i * CELL - HALF, z = j * CELL - HALF; heights[k] = baseHeight(x, z);
    const w = biomeWeights(x, z); for (let b = 0; b < 6; b++) bw[k * 6 + b] = w[BIOME_IDS[b]] * 255;
  }
  carveGullies();
  for (const k in SITES) { const S = SITES[k]; if (!S.r) continue; const ramp = k === 'frostTop' || k === 'mesaTop' || k === 'caldera'; S.y = flatten(S.x, S.z, S.r, ramp ? 14 : k === 'isle' || k === 'lighthouse' ? 10 : 30, S.y); }
  for (const c of CLIFFS) {
    const dx = Math.cos(c.a), dz = Math.sin(c.a); const y0 = c.y = Math.max(2, getHeight(c.x - dx * 14, c.z - dz * 14)); c.top = y0 + c.H;
    forRegion(c.x, c.z, 90, (k, x, z) => {
      const rx = x - c.x, rz = z - c.z; let al = rx * dx + rz * dz; const ac = -rx * dz + rz * dx; al -= ac * ac * 0.012; al += noise(x * 0.08, z * 0.08) * 2.5;
      const side = c.kind === 'cave' ? smooth(50, 14, Math.abs(ac) + noise(x * 0.05, z * 0.05) * 10) : smooth(48, 26, Math.abs(ac)); if (side <= 0) return;
      const foot = smooth(-45, -22, al) * side; let h = lerp(heights[k], y0, foot * (al < 4 ? 1 : 0));
      if (c.kind === 'falls') { const pd = Math.hypot(al + 9, ac * 0.8); h -= smooth(13, 6, pd) * 1.6; }
      const up = smooth(0, c.kind === 'cave' ? 12 : 7, al) * smooth(85, 45, al) * side; const topH = c.top + Math.max(0, al - 10) * 0.15 + (c.kind === 'falls' ? -smooth(c.w * 0.7, c.w * 0.3, Math.abs(ac)) * 2 : 0);
      h = Math.max(h, lerp(h, topH, up)); heights[k] = h;
    });
  }
  L.camp.y = flatten(L.camp.x, L.camp.z, 14, 25);
  L.ruins.y = flatten(L.ruins.x, L.ruins.z, 22, 25);
  L.snorlax.y = flatten(L.snorlax.x, L.snorlax.z, 8, 14);

  // carve ascent ramp
  const n = ascentPath.length; const h0 = getHeight(...ascentPath[0]);
  const cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(ascentPath[i][0] - ascentPath[i - 1][0], ascentPath[i][1] - ascentPath[i - 1][1]));
  const total = cum[n - 1];
  const ah = cum.map(c => lerp(h0, L.summit.y, Math.pow(c / total, 1.15)));
  ascentPath.forEach((p, i) => (p[2] = ah[i]));
  const best = new Float32Array((N + 1) * (N + 1)).fill(1e9), bh = new Float32Array((N + 1) * (N + 1));
  const wsum = new Float32Array((N + 1) * (N + 1)), hsum = new Float32Array((N + 1) * (N + 1));
  for (let s = 0; s < n - 1; s++) {
    const [ax, az] = ascentPath[s], [bx, bz] = ascentPath[s + 1];
    forRegion((ax + bx) / 2, (az + bz) / 2, 60, (k, x, z) => {
      const [d, t] = segDist(x, z, ax, az, bx, bz); const hh = lerp(ah[s], ah[s + 1], t);
      if (d < best[k]) { best[k] = d; bh[k] = hh; }
      const w = 1 / Math.pow(d + 4, 4); wsum[k] += w; hsum[k] += w * hh;
    });
  }
  for (let k = 0; k < best.length; k++) if (best[k] < 60) {
    const d = best[k]; const target = lerp(bh[k], hsum[k] / wsum[k], smooth(5, 14, d));
    heights[k] = lerp(heights[k], target, smooth(55, 7, d));
    pathDist[k] = d;
  }
  // re-flatten arena
  forRegion(L.summit.x, L.summit.z, ARENA_R + 10, (k, x, z) => { const d = Math.hypot(x - L.summit.x, z - L.summit.z); heights[k] = lerp(heights[k], L.summit.y - 0.3, smooth(ARENA_R + 8, ARENA_R, d)); });

  buildTrails();
  for (const p of flatPaths) for (let s = 0; s < p.length - 1; s++) {
    const [ax, az] = p[s], [bx, bz] = p[s + 1];
    forRegion((ax + bx) / 2, (az + bz) / 2, 12, (k, x, z) => { const d = segDist(x, z, ax, az, bx, bz)[0]; if (d < pathDist[k]) pathDist[k] = d; });
  }

  // tall grass patches
  const fixed = [[-28, 205, 11], [30, 200, 12], [-40, 160, 13], [40, 120, 14], [-5, 85, 12], [60, 60, 13], [-70, 100, 12], [95, 150, 10], [-110, 175, 11], [100, 60, 11], [-60, 20, 13], [50, -20, 12], [-190, 150, 10], [-240, 70, 11], [-200, -40, 12], [120, -90, 11], [60, -110, 10], [-120, 240, 12], [80, 230, 12], [-330, 80, 11], [160, -150, 9]];
  for (const [x, z, r] of fixed) tallGrass.push({ x, z, r, sx: 1.25 });
  const R = rng(5);
  for (let i = 0, tries = 0; i < 26 && tries < 600; tries++) {
    const x = (R() - 0.5) * 800, z = (R() - 0.5) * 700 + 60; const h = getHeight(x, z);
    if (h < 3 || h > 70 || lakeDist(x, z) < 25 || getNormal(x, z).y < 0.93 || Math.hypot(x - L.camp.x, z - L.camp.z) < 40) continue;
    if (tallGrass.some(g => Math.hypot(g.x - x, g.z - z) < 45)) continue;
    tallGrass.push({ x, z, r: 8 + R() * 6, sx: 1 + R() * 0.5 }); i++;
  }
  const R2 = rng(55); const per = {};
  for (let tries = 0; tries < 4000; tries++) {
    const x = lerp(BOUNDS.x0 + 30, BOUNDS.x1 - 30, R2()), z = lerp(-500, 600, R2()); const b = biomeAt(x, z); if (!b || b === 'snow' || b === 'volcano') continue;
    if ((per[b] || 0) >= 7) continue; const h = getHeight(x, z);
    if (h < (b === 'swamp' ? 0.5 : 2.5) || getNormal(x, z).y < 0.95 || nearSite(x, z, 15) || nearPath(x, z, 8)) continue;
    if (tallGrass.some(g => Math.hypot(g.x - x, g.z - z) < 60)) continue;
    tallGrass.push({ x, z, r: 7 + R2() * 4, sx: 1 + R2() * 0.5, b }); per[b] = (per[b] || 0) + 1;
  }
  const tg = new Float32Array((N + 1) * (N + 1));
  for (const g of tallGrass) forRegion(g.x, g.z, g.r * 2, (k, x, z) => { tg[k] = Math.max(tg[k], tallAt(g, x, z)); });

  const nrm = new THREE.Vector3();
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const k = j * (N + 1) + i, x = i * CELL - HALF, z = j * CELL - HALF, h = heights[k];
    const pd = pathDist[k] + noise(x * 0.08, z * 0.08) * 0.7;
    let path = smooth(5.0, 1.0, pd);
    path = Math.max(path, smooth(9, 4, Math.hypot(x - L.camp.x, z - L.camp.z) + noise(x * 0.2, z * 0.2) * 3) * 0.85);
    const o = k * 6, sn = bw[o] / 255, vo = bw[o + 1] / 255, sw = bw[o + 2] / 255, ca = bw[o + 3] / 255, co = bw[o + 4] / 255, gr = bw[o + 5] / 255, tot = Math.min(1, sn + vo + sw + ca + co + gr);
    const f = forestMask(x, z) * (1 - tot);
    getNormal(x, z, nrm);
    const ad = Math.hypot(x - L.summit.x, z - L.summit.z);
    let dens = smooth(0.7, 0.85, nrm.y) * smooth(0.8, 2.2, h) * smooth(150, 100, h + noise(x * 0.02, z * 0.02) * 15) * (1 - smooth(0.3, 0.8, path)) * smooth(ARENA_R, ARENA_R + 15, ad);
    dens *= 1 - f * 0.25;
    dens *= smooth(16, 26, Math.hypot(x - L.ruins.x, z - L.ruins.z)) * 0.7 + 0.3;
    let t = tg[k] * (1 - smooth(0.2, 0.6, path)) * smooth(0.8, 0.9, nrm.y) * smooth(1, 2.5, h);
    if (tot > 0) {
      const patchy = smooth(-0.25, 0.3, noise(x * 0.03 + 7, z * 0.03));
      const flat = smooth(0.75, 0.9, nrm.y) * (1 - smooth(0.3, 0.8, path));
      const bd = (sw * smooth(0.1, 0.8, h) * 0.95 + ca * 0.4 * patchy + co * smooth(3.5, 8, h) * 0.9 + gr * 0.75 * (0.4 + 0.6 * patchy)) * flat;
      dens = dens * (1 - tot) + bd;
      if (sw > 0.3) t = tg[k] * (1 - smooth(0.2, 0.6, path)) * smooth(0.0, 0.5, h);
    }
    for (const S of siteList) { const dx = x - S.x, dz = z - S.z; if (Math.abs(dx) < S.r + 10 && Math.abs(dz) < S.r + 10) { const q = smooth(S.r * 0.5, S.r + 6, Math.hypot(dx, dz)); dens *= S.kind === 'boss' ? q : 0.35 + 0.65 * q; } }
    biomeA[k * 4] = sn * 255; biomeA[k * 4 + 1] = vo * 255; biomeA[k * 4 + 2] = sw * 255; biomeA[k * 4 + 3] = ca * 255;
    biomeB[k * 4] = co * 255; biomeB[k * 4 + 1] = gr * 255;
    let lv = 0; if (vo > 0.3) { lv = smooth(7, 2.5, lavaDist(x, z)) * smooth(0.4, 0.8, vo) * smooth(5, 12, pathDist[k]); const vd = Math.hypot(x - VOLCANO.x, z - VOLCANO.z); lv = Math.max(lv, smooth(58, 44, vd)); for (const c of CLIFFS) if (c.lava) lv = Math.max(lv, smooth(11, 7, Math.hypot(x - c.x + Math.cos(c.a) * 9, z - c.z + Math.sin(c.a) * 9)));
    for (const [px, pz, pr] of LAVA_POOLS) lv = Math.max(lv, smooth(pr, pr * 0.6, Math.hypot(x - px, z - pz) + noise(x * 0.1, z * 0.1) * 3)); }
    biomeB[k * 4 + 2] = lv * 255; biomeB[k * 4 + 3] = tot * 255;
    splat[k * 4] = path * 255; splat[k * 4 + 1] = f * 255; splat[k * 4 + 2] = t * 255; splat[k * 4 + 3] = dens * 255;
  }
  for (const k in L) if (!L[k].y) L[k].y = getHeight(L[k].x, L[k].z);

  const hd = new Uint16Array(heights.length); for (let i = 0; i < hd.length; i++) hd[i] = THREE.DataUtils.toHalfFloat(heights[i]);
  heightTex = new THREE.DataTexture(hd, N + 1, N + 1, THREE.RedFormat, THREE.HalfFloatType);
  heightTex.magFilter = heightTex.minFilter = THREE.LinearFilter; heightTex.needsUpdate = true;
  splatTex = new THREE.DataTexture(splat, N + 1, N + 1, THREE.RGBAFormat);
  splatTex.magFilter = splatTex.minFilter = THREE.LinearFilter; splatTex.needsUpdate = true;
  U.uHeight = { value: heightTex }; U.uSplat = { value: splatTex };
  const mk = d => { const t = new THREE.DataTexture(d, N + 1, N + 1, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  U.uBiomeA = { value: mk(biomeA) }; U.uBiomeB = { value: mk(biomeB) };
  for (const p of POIS) p.y = getHeight(p.x, p.z);
  tlight = new TerrainLight(heights, N, CELL);
}

export const TERRAIN_GLSL = `
uniform sampler2D uHeight; uniform sampler2D uSplat; uniform sampler2D uBiomeA; uniform sampler2D uBiomeB;
vec2 tUv(vec2 p){ return ((p + ${HALF.toFixed(1)}) / ${SIZE.toFixed(1)} * ${N.toFixed(1)} + 0.5) / ${(N + 1).toFixed(1)}; }
`;
export const GRASS_COL_GLSL = `
vec3 grassColor(vec2 p, float forest){
  float a = texture2D(uNoise, p * 0.004).r; float b = texture2D(uNoise, p * 0.021).g;
  vec3 c1 = vec3(0.07, 0.19, 0.035), c2 = vec3(0.19, 0.30, 0.045), c3 = vec3(0.34, 0.31, 0.08);
  vec3 c = mix(c1, c2, smoothstep(0.3, 0.7, a));
  c = mix(c, c3, smoothstep(0.55, 0.85, b) * 0.55);
  float dry = smoothstep(-20.0, -140.0, p.y) * smoothstep(-150.0, 50.0, p.x);
  c = mix(c, vec3(0.30, 0.27, 0.08), dry * 0.4);
  c = mix(c, vec3(0.075, 0.17, 0.045), forest * 0.8);
  vec2 bu = ((p + ${HALF.toFixed(1)}) / ${SIZE.toFixed(1)});
  vec4 bA = textureLod(uBiomeA, bu, 0.0), bB = textureLod(uBiomeB, bu, 0.0);
  if (bB.a > 0.01) {
    c = mix(c, mix(vec3(0.08, 0.13, 0.04), vec3(0.17, 0.18, 0.06), b), bA.b);
    c = mix(c, mix(vec3(0.36, 0.27, 0.10), vec3(0.30, 0.30, 0.12), a), bA.a);
    c = mix(c, mix(vec3(0.16, 0.30, 0.06), vec3(0.34, 0.36, 0.10), b), bB.r);
    c = mix(c, mix(vec3(0.07, 0.09, 0.08), vec3(0.14, 0.11, 0.15), b), bB.g);
    c = mix(c, vec3(0.30, 0.36, 0.36), bA.r); c = mix(c, vec3(0.16, 0.10, 0.07), bA.g);
  }
  return c;
}`;

export const TLIGHT_GLSL = `
uniform sampler2D uTLight; uniform vec4 uShadowC;
vec4 tLight(vec2 p){ return textureLod(uTLight, ((p + ${HALF.toFixed(1)}) / ${SIZE.toFixed(1)} * ${(N / 2).toFixed(1)} + 0.5) / ${(N / 2 + 1).toFixed(1)}, 0.0); }
// Long-range terrain shadow, faded in beyond the real-time shadow map.
float farShadow(vec3 p, float v){ float d = length(p - uShadowC.xyz); return mix(1.0, v, smoothstep(uShadowC.w * 0.55, uShadowC.w * 0.95, d)); }
`;

export function buildTerrainMesh(tex) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  const P0 = {
    uniforms: { tGrass: { value: tex.grass }, tDirt: { value: tex.dirt }, tCrag: { value: tex.crag }, tCrag2: { value: tex.crag2 }, tSand: { value: tex.sand }, tDirtN: { value: tex.dirt_n }, tGrassN: { value: tex.grass_n } },
    vHead: 'varying vec3 vWN;', vBegin: 'vWN = normal;',
    fHead: `${TERRAIN_GLSL}${GRASS_COL_GLSL}${CLOUD_SHADOW}${TLIGHT_GLSL}
      uniform sampler2D tGrass, tDirt, tCrag, tCrag2, tSand, tDirtN, tGrassN; varying vec3 vWN;
      vec3 gN; float gRough; float gSnow; float gAO; float gSun; vec3 gEmit;
      float lum(vec3 c){ return dot(c, vec3(0.3,0.59,0.11)); }
      // Triplanar sample of a packed crag map -> (world normal offset, luminance)
      vec4 crag(sampler2D t, vec3 p, vec3 bw, float s){
        vec3 a = texture2D(t, p.zy * s).rgb, b = texture2D(t, p.xz * s).rgb, c = texture2D(t, p.xy * s).rgb;
        vec2 na = a.xy * 2.0 - 1.0, nb = b.xy * 2.0 - 1.0, nc = c.xy * 2.0 - 1.0;
        return vec4(vec3(0.0, na.y, na.x) * bw.x + vec3(nb.x, 0.0, nb.y) * bw.y + vec3(nc.x, nc.y, 0.0) * bw.z, a.z * bw.x + b.z * bw.y + c.z * bw.z - 0.5);
      }`,
    fColor: `
      vec3 P = vWPos; vec3 Nw = normalize(vWN);
      float dist = length(P - cameraPosition);
      vec4 sp = texture2D(uSplat, tUv(P.xz));
      vec4 tl = tLight(P.xz); float curv = tl.g - 0.5;
      vec4 nz = texture2D(uNoise, P.xz * 0.013); vec4 nz2 = texture2D(uNoise, P.xz * 0.09);
      float nearF = smoothstep(160.0, 20.0, dist);
      vec3 g1 = texture2D(tGrass, P.xz * 0.23).rgb; vec3 g2 = texture2D(tGrass, mat2(0.8, 0.6, -0.6, 0.8) * P.xz * 0.037).rgb;
      float gl = lum(mix(g2, g1, 0.35 + nearF * 0.4)) / 0.25;
      vec3 grass = grassColor(P.xz, sp.g) * mix(1.0, clamp(gl, 0.55, 1.5), 0.8);
      // broad painterly variation so meadows read from afar
      float macro = texture2D(uNoise, P.xz * 0.0021 + 0.37).g; float clump = texture2D(uNoise, P.xz * 0.045).b;
      grass *= mix(vec3(0.86, 0.95, 1.05), vec3(1.12, 1.04, 0.85), macro) * (0.9 + clump * 0.18);
      grass = mix(grass, grass * vec3(0.55, 0.75, 0.6), sp.b * 0.8);
      grass *= mix(1.0, 0.75, tl.a * 0.8);
      vec3 d1 = texture2D(tDirt, P.xz * 0.3).rgb;
      vec3 d2 = texture2D(tDirt, P.xz * 0.071).rgb; float dl = lum(mix(d1, d2, 0.4));
      vec3 dirt = vec3(0.50, 0.37, 0.23) * clamp(0.45 + dl * 3.4, 0.6, 1.35) * (0.88 + nz.g * 0.24); dirt = mix(dirt, dirt * vec3(0.8, 0.78, 0.75), sp.g * 0.7);
      dirt = mix(dirt * vec3(0.78, 0.74, 0.7), dirt * 1.08, smoothstep(0.4, 1.0, sp.r));
      vec3 forestFloor = mix(grass, d1 * vec3(0.75, 0.8, 0.6), smoothstep(0.35, 0.75, nz.g*0.6+nz2.r*0.4) * 0.55);
      vec3 col = mix(grass, forestFloor, sp.g);
      float edgeN = (texture2D(uNoise, P.xz * 0.21).g - 0.5) * 0.22 + (nz2.g - 0.5) * 0.2 + (lum(d1) - 0.12) * 0.8;
      float pathM = smoothstep(0.5, 0.68, sp.r + edgeN);
      vec4 bA = texture2D(uBiomeA, tUv(P.xz)), bB = texture2D(uBiomeB, tUv(P.xz));
      float bn = (nz.g - 0.5) * 0.5 + (nz2.r - 0.5) * 0.3 + (dl - 0.12) * 0.6;
      vec4 wA = smoothstep(0.25, 0.75, bA + bn * step(0.02, bA) * step(bA, vec4(0.98)));
      vec2 wB = smoothstep(0.25, 0.75, bB.rg + bn * step(0.02, bB.rg) * step(bB.rg, vec2(0.98)));
      float bSnow = wA.r, bVol = wA.g, bSwamp = wA.b, bCan = wA.a, bCoast = wB.r, bGrave = wB.g;
      // triplanar rock
      vec3 bw = pow(abs(Nw) + 1e-4, vec3(5.0)); bw /= bw.x + bw.y + bw.z;
      vec4 cA = crag(tCrag2, P, bw, 0.0085);
      vec4 cB = crag(tCrag, P + 31.0, bw, 0.045);
      float rl = cA.w * 0.8 + cB.w * mix(0.3, 0.9, smoothstep(400.0, 60.0, dist));
      float dtex = clamp(0.45 + dl * 3.4, 0.6, 1.35);
      vec3 sandT = texture2D(tSand, P.xz * 0.2).rgb; float sl = clamp(lum(sandT) * 3.0, 0.6, 1.4);
      float wetG = 0.0; gEmit = vec3(0.0);
      if (bB.a > 0.01) {
        // swamp: moss and wet mud
        float mud = smoothstep(0.42, 0.6, nz.r * 0.6 + nz2.g * 0.4 + (1.0 - smoothstep(0.0, 1.6, P.y)) * 0.6);
        vec3 swc = mix(grass * vec3(0.85, 0.9, 0.8), vec3(0.13, 0.10, 0.065) * dtex, mud);
        col = mix(col, swc, bSwamp); wetG = max(wetG, mud * bSwamp);
        // canyon: rippled red sand with scrub patches
        float rip = sin(P.x * 2.2 + P.z * 1.1 + nz2.r * 9.0) * 0.5 + 0.5;
        vec3 cc = mix(vec3(0.50, 0.25, 0.12), vec3(0.62, 0.38, 0.20), nz.r) * sl * (0.94 + rip * 0.1 * nearF);
        cc = mix(cc, grass, smoothstep(0.3, 0.7, sp.a + (nz2.g - 0.5) * 0.6) * 0.7);
        cc = mix(cc, vec3(0.36, 0.17, 0.10) * (1.0 + rl), smoothstep(0.6, 0.75, macro + (clump - 0.5) * 0.3) * 0.6);
        col = mix(col, cc, bCan);
        // volcano: ash and basalt
        vec3 vc = mix(vec3(0.05, 0.045, 0.045), vec3(0.12, 0.10, 0.095), clamp(nz.g * 0.8 + cA.w, 0.0, 1.0)) * clamp(1.0 + rl * 1.3, 0.5, 1.6) * mix(0.85, 1.15, clump);
        vc = mix(vc, vec3(0.26, 0.12, 0.06) * dtex, smoothstep(0.62, 0.8, nz.r) * 0.5);
        col = mix(col, vc, bVol);
        // graveyard: withered turf and bare soil
        vec3 gc = mix(grass, vec3(0.11, 0.09, 0.10) * dtex, smoothstep(0.45, 0.65, nz.g * 0.6 + nz2.r * 0.4) * 0.8);
        col = mix(col, gc, bGrave);
        // snowfields
        col = mix(col, vec3(0.80, 0.86, 0.98) * (0.93 + cB.w * 0.25 + (nz2.g - 0.5) * 0.08), bSnow);
        dirt = mix(dirt, vec3(0.20, 0.15, 0.10) * dtex, bSwamp); dirt = mix(dirt, vec3(0.56, 0.40, 0.27) * dtex, bCan);
        dirt = mix(dirt, vec3(0.20, 0.17, 0.16) * dtex, bVol); dirt = mix(dirt, vec3(0.22, 0.20, 0.22) * dtex, bGrave);
        dirt = mix(dirt, vec3(0.50, 0.52, 0.58) * dtex, bSnow); dirt = mix(dirt, vec3(0.72, 0.62, 0.45) * dtex, bCoast);
      }
      col = mix(col, dirt * 0.7, 0.45 * smoothstep(0.25, 0.55, sp.r + edgeN) * (1.0 - pathM));
      col = mix(col, dirt, pathM);
      // sand
      vec3 sand = sandT * vec3(1.7, 1.55, 1.25);
      float sandM = smoothstep(1.5, 0.7, P.y + (nz.g - 0.5) * 1.6);
      sand = mix(sand, vec3(0.95, 0.78, 0.52) * sl * (0.95 + 0.08 * sin(P.z * 3.0 + nz2.r * 8.0) * nearF), bCoast * 0.8);
      sandM = max(sandM, bCoast * smoothstep(6.5, 4.0, P.y + (nz.g - 0.5) * 4.0) * (1.0 - pathM * 0.5));
      sand *= mix(0.55, 1.0, smoothstep(0.0, 0.7, P.y));
      sand = mix(sand, vec3(0.10, 0.085, 0.055) * dtex, bSwamp); sand = mix(sand, vec3(0.45, 0.24, 0.13) * sl, bCan);
      col = mix(col, sand, sandM);
      float strata = sin(P.y * 0.16 + nz.r * 7.0 + cA.w * 3.0) * 0.5 + 0.5;
      vec3 rock = mix(vec3(0.12, 0.12, 0.14), vec3(0.36, 0.32, 0.29), clamp(0.42 + strata * 0.22 + (nz.g - 0.5) * 0.5 + curv * 0.9, 0.0, 1.0));
      rock *= clamp(1.0 + rl * 1.2, 0.55, 1.5);
      float warm = smoothstep(60.0, -100.0, P.z) * smoothstep(110.0, 40.0, P.y);
      rock = mix(rock, rock * vec3(1.18, 0.97, 0.85), warm * 0.6);
      rock = mix(rock, rock * vec3(0.85, 0.92, 1.08), smoothstep(120.0, 260.0, P.y));
      if (bB.a > 0.01) {
        float band = texture2D(uNoise, vec2(P.y * 0.006 + nz.r * 0.05 + cA.w * 0.02, 0.31)).r; float band2 = texture2D(uNoise, vec2(P.y * 0.03 + cA.w * 0.05, 0.71)).g;
        vec3 cr = mix(vec3(0.34, 0.15, 0.08), vec3(0.60, 0.36, 0.21), smoothstep(0.3, 0.7, band)); cr = mix(cr, vec3(0.68, 0.52, 0.38), smoothstep(0.6, 0.8, band2) * 0.35);
        rock = mix(rock, cr * clamp(1.0 + rl * 1.1, 0.55, 1.5), bCan);
        rock = mix(rock, mix(vec3(0.035, 0.033, 0.036), vec3(0.13, 0.11, 0.11), clamp(0.4 + strata * 0.3 + curv, 0.0, 1.0)) * clamp(1.0 + rl * 1.4, 0.5, 1.7), bVol);
        rock = mix(rock, rock * vec3(0.75, 0.85, 1.1), bSnow); rock = mix(rock, rock * vec3(0.7, 0.68, 0.85), bGrave);
        rock = mix(rock, rock * vec3(1.5, 1.3, 1.05), bCoast); rock = mix(rock, rock * vec3(0.7, 0.8, 0.6), bSwamp);
      }
      float slope = 1.0 - Nw.y;
      float rockM = smoothstep(0.27, 0.35, slope + (nz2.r - 0.5) * 0.1 + (nz.g - 0.5) * 0.08 + rl * 0.2 + curv * 0.12 - bSnow * 0.08 - bCan * 0.04);
      rockM = max(rockM, smoothstep(118.0, 150.0, P.y + (nz.r - 0.5) * 40.0 + rl * 40.0) * (1.0 - pathM * 0.6) * (1.0 - bSnow * 0.85));
      // scree in gullies
      rock = mix(rock, vec3(0.30, 0.28, 0.26) * (1.0 + cB.w), smoothstep(-0.05, -0.3, curv) * smoothstep(0.5, 0.25, slope) * 0.6);
      col = mix(col, rock, rockM);
      // snow collects in gullies and on ledges
      vec3 dN = normalize(Nw + cA.xyz * 0.9 + cB.xyz * 0.7 * smoothstep(500.0, 80.0, dist));
      float snowH = P.y + (nz.r - 0.5) * 60.0 - curv * 120.0 + rl * 40.0;
      gSnow = smoothstep(240.0, 270.0, snowH) * smoothstep(0.4, 0.58, mix(Nw.y, dN.y, 0.4) - curv * 0.4 + smoothstep(270.0, 360.0, P.y) * 0.2);
      gSnow *= 1.0 - bVol;
      gSnow = max(gSnow, bSnow * smoothstep(0.45, 0.62, mix(Nw.y, dN.y, 0.4) - curv * 0.4) * (1.0 - pathM * 0.7));
      col = mix(col, vec3(0.88, 0.92, 1.0) * (0.92 + cB.w * 0.3), gSnow);
      if (bB.b > 0.01 || bVol > 0.5) {
        float flow = texture2D(uNoise, P.xz * 0.06 + vec2(uTime * 0.012, uTime * 0.02)).r; float flow2 = texture2D(uNoise, P.xz * 0.17 - vec2(uTime * 0.01, -uTime * 0.03)).b;
        float lv = bB.b + (nz2.g - 0.5) * 0.35;
        float core = smoothstep(0.35, 0.6, lv);
        float crust = smoothstep(0.45, 0.62, flow * 0.7 + flow2 * 0.45 - (lv - 0.6) * 0.5);
        vec3 hot = mix(vec3(2.6, 0.35, 0.02), vec3(4.5, 1.4, 0.12), smoothstep(0.3, 0.7, flow2 + (1.0 - flow) * 0.4));
        gEmit = hot * core * (1.0 - crust * 0.85) * (0.85 + 0.15 * sin(uTime * 1.7 + flow * 9.0));
        // glowing fissures in the surrounding basalt
        float fis = 0.5 * smoothstep(0.012, 0.0, abs(texture2D(uNoise, P.xz * 0.021).g - 0.5)) * smoothstep(0.62, 0.75, macro) * smoothstep(0.9, 0.97, Nw.y) * bVol * (1.0 - pathM) * nearF;
        gEmit += vec3(3.0, 0.6, 0.05) * (fis * 0.6 + smoothstep(0.05, 0.4, lv) * (1.0 - core) * 0.12);
        col = mix(col, vec3(0.03, 0.02, 0.02), core);
      }
      col *= mix(1.0, 0.7, uWet);
      diffuseColor.rgb = col;
      vec3 dn = mix(texture2D(tGrassN, P.xz * 0.23).xyz, texture2D(tDirtN, P.xz * 0.3).xyz, pathM) * 2.0 - 1.0;
      vec3 gnd = normalize(Nw + vec3(dn.x, 0.0, dn.y) * 0.7 * nearF);
      gN = normalize(mix(mix(gnd, dN, rockM), normalize(Nw + cA.xyz * 0.5), gSnow * 0.7));
      gRough = mix(0.95, 0.82, rockM); gRough = mix(gRough, 0.6, gSnow); gRough = mix(gRough, 0.55, wetG * 0.8); gRough = mix(gRough, 0.35, uWet * 0.8);
      if (P.y < 0.6) gRough = 0.4;
      gAO = mix(0.5, 1.0, tl.r) * mix(1.0, clamp(1.0 + rl * 0.8, 0.65, 1.15), rockM * (1.0 - gSnow)) * (1.0 - tl.a * 0.15);
      gSun = farShadow(P, tl.b);
    `,
    fRough: 'roughnessFactor = gRough;',
    fEmit: 'totalEmissiveRadiance += gEmit;',
    fNormal: 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);',
    fLight: `reflectedLight.directDiffuse *= cloudShadow(vWPos) * gSun * mix(0.7, 1.0, gAO);
      reflectedLight.directSpecular *= gSun;
      reflectedLight.indirectDiffuse *= gAO * (1.0 + rockM * 0.25); reflectedLight.indirectSpecular *= gAO;
      if (vWPos.y < 0.0) { float c = texture2D(uNoise, vWPos.xz*0.15 + uTime*0.03).b * texture2D(uNoise, vWPos.xz*0.11 - uTime*0.025).b; reflectedLight.directDiffuse += uSunCol * c * 0.3 * smoothstep(-8.0, -0.5, vWPos.y); }`,
  };
  patch(mat, 'terrain', P0);
  // Low preset: same look with fewer texture fetches (two-plane crag, no ground normal maps).
  let liteMat = null;
  const getLite = () => liteMat ||= patch(new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), 'terrainL', { ...P0,
    fHead: P0.fHead.replace(/vec4 crag\([\s\S]*?\n      \}/, `vec4 crag(sampler2D t, vec3 p, vec3 bw, float s){
        bool sx = bw.x > bw.z; float ws = max(bw.x, bw.z), k = bw.y / (bw.y + ws);
        vec3 a = texture2D(t, (sx ? p.zy : p.xy) * s).rgb, b = texture2D(t, p.xz * s).rgb;
        vec2 na = a.xy * 2.0 - 1.0, nb = b.xy * 2.0 - 1.0;
        return vec4((sx ? vec3(0.0, na.y, na.x) : vec3(na.x, na.y, 0.0)) * (1.0 - k) + vec3(nb.x, 0.0, nb.y) * k, mix(a.z, b.z, k) - 0.5);
      }`),
    fColor: P0.fColor.replace('vec3 dn = mix(texture2D(tGrassN, P.xz * 0.23).xyz, texture2D(tDirtN, P.xz * 0.3).xyz, pathM) * 2.0 - 1.0;', 'vec3 dn = vec3(0.0);')
      .replace('vec3 d2 = texture2D(tDirt, P.xz * 0.071).rgb;', 'vec3 d2 = d1;')
      .replace('gSun = farShadow(P, tl.b);', 'gSun = tl.b;') });

  const CH = 10, per = N / CH;
  const nrmAt = (i, j) => {
    const g = (a, b) => heights[clamp(b, 0, N) * (N + 1) + clamp(a, 0, N)];
    return new THREE.Vector3(g(i - 1, j) - g(i + 1, j), 2 * CELL, g(i, j - 1) - g(i, j + 1)).normalize();
  };
  const normals = new Float32Array(heights.length * 3);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) nrmAt(i, j).toArray(normals, (j * (N + 1) + i) * 3);
  const build = (ci, cj, step) => {
    const m = per / step, pos = [], nor = [], idx = [];
    for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) {
      const gi = ci * per + i * step, gj = cj * per + j * step, k = gj * (N + 1) + gi;
      pos.push(gi * CELL - HALF, heights[k], gj * CELL - HALF); nor.push(normals[k * 3], normals[k * 3 + 1], normals[k * 3 + 2]);
    }
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const a = j * (m + 1) + i, b = a + 1, c = a + m + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    if (step > 1) { // skirts
      const edge = []; for (let i = 0; i < m; i++) edge.push(i); for (let j = 0; j < m; j++) edge.push(j * (m + 1) + m); for (let i = m; i > 0; i--) edge.push(m * (m + 1) + i); for (let j = m; j > 0; j--) edge.push(j * (m + 1));
      const base = pos.length / 3;
      edge.forEach(e => { pos.push(pos[e * 3], pos[e * 3 + 1] - 8, pos[e * 3 + 2]); nor.push(nor[e * 3], nor[e * 3 + 1], nor[e * 3 + 2]); });
      for (let q = 0; q < edge.length; q++) { const a = edge[q], b = edge[(q + 1) % edge.length], c = base + q, d = base + (q + 1) % edge.length; idx.push(a, b, c, b, d, c, a, c, b, b, c, d); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  };
  const chunks = [];
  for (let cj = 0; cj < CH; cj++) for (let ci = 0; ci < CH; ci++) {
    const hi = build(ci, cj, 1), lo = build(ci, cj, 4);
    const mesh = new THREE.Mesh(hi, mat); mesh.receiveShadow = true; mesh.castShadow = true; mesh.matrixAutoUpdate = false;
    group.add(mesh); chunks.push({ mesh, hi, lo, ci, cj, c: new THREE.Vector3((ci + 0.5) * per * CELL - HALF, 0, (cj + 0.5) * per * CELL - HALF) });
  }
  // distant mountain ring
  const backdrop = buildBackdrop(tex, getHeight, HALF); group.add(backdrop);
  let D = null; const half = per * CELL / 2;
  group.userData.setDetail = d => { D = d; const m = D ? getLite() : mat; for (const c of chunks) c.mesh.material = m; backdrop.userData.setDetail(D); };
  group.userData.update = (cam) => {
    if (D) { // measured from the chunk edge: full detail underfoot, half detail nearby, quarter beyond
      for (const c of chunks) {
        const d = Math.hypot(Math.max(0, Math.abs(c.c.x - cam.x) - half), Math.max(0, Math.abs(c.c.z - cam.z) - half));
        c.mesh.geometry = d < D.terrainNear ? c.hi : d < D.terrainMid ? (c.mid ||= build(c.ci, c.cj, 2)) : c.lo; c.mesh.castShadow = D.terrainShadow && d < 60;
      }
      return;
    }
    for (const c of chunks) { const d = Math.hypot(c.c.x - cam.x, c.c.z - cam.z); c.mesh.geometry = d < 520 ? c.hi : c.lo; c.mesh.castShadow = d < 300; } };
  return group;
}

export function zoneAt(x, z) {
  const b = biomeAt(x, z, 0.55); if (b) return [BIOMES[b].name, BIOMES[b].sub];
  if (Math.hypot(x - L.summit.x, z - L.summit.z) < 75) return ['Skyreach Summit', 'Throne of the Sky High Pokémon'];
  if (z < -190 && getHeight(x, z) > 60) return ['Skyreach Ascent', 'The long climb'];
  if (lakeDist(x, z) < 30) return ['Mirror Lake', 'Still waters beneath the peak'];
  if (Math.hypot(x - L.ruins.x, z - L.ruins.z) < 45) return ['Whisperwood Ruins', 'Something trains among the stones'];
  if (forestMask(x, z) > 0.5) return ['Whisperwood', 'Shadows stir here after dusk'];
  if (foothillMask(x, z) > 0.4) return ['Ember Foothills', 'Where fire Pokémon roam'];
  if (Math.hypot(x - L.camp.x, z - L.camp.z) < 30) return ['Base Camp', 'Rest and heal your team'];
  return ['Sunmeadow Plains', 'Tall grass sways in the wind'];
}

export function makeMapCanvas(S = 512) {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); const img = g.createImageData(S, S); const n = new THREE.Vector3();
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = (i / S - 0.5) * MAP_SIZE + MAP_C.x, z = (j / S - 0.5) * MAP_SIZE + MAP_C.z, h = getHeight(x, z); getNormal(x, z, n);
    let col;
    if (h < 0) { col = [70 - h * -2, 150 + h * 4, 210 + h * 2]; const sw = biomeW(x, z, 2); if (sw > 0) col = col.map((v, k) => lerp(v, [78, 104, 92][k], sw)); }
    else {
      const f = splatAt(x, z, 1), p = splatAt(x, z, 0), t = splatAt(x, z, 2);
      col = h < 2 ? [225, 210, 160] : [lerp(130, 60, f), lerp(185, 125, f), lerp(85, 70, f)];
      if (t > 0.4) col = [80, 150, 60];
      const r = Math.max(smooth(0.85, 0.7, n.y), smooth(120, 160, h)); col = col.map((v, k) => lerp(v, [150, 135, 120][k], r));
      const s = smooth(250, 290, h) * (1 - biomeW(x, z, 1)); col = col.map(v => lerp(v, 245, s));
      for (let b = 0; b < 6; b++) { const w = biomeW(x, z, b); if (w > 0) { let mc = BIOMES[BIOME_IDS[b]].map; if (b === 4) mc = mc.map((v, k) => lerp(v, [140, 185, 90][k], smooth(4, 9, h))); if (b === 3) mc = mc.map(v => v * (1 - r * 0.3)); if (b === 0) mc = mc.map(v => v * (1 - smooth(0.8, 0.6, n.y) * 0.3)); col = col.map((v, k) => lerp(v, mc[k], w)); } }
      const lv = lavaAt(x, z); if (lv > 0) col = col.map((v, k) => lerp(v, [255, 110, 30][k], lv));
      col = col.map((v, k) => lerp(v, [235, 215, 170][k], p * 0.9));
      const sh = clamp(0.75 + (-n.x - n.z) * 0.9 + 0.2); col = col.map(v => v * (0.55 + sh * 0.5));
    }
    if (x < BOUNDS.x0 || x > BOUNDS.x1 || z < BOUNDS.z0 || z > BOUNDS.z1) col = col.map(v => v * 0.55);
    img.data.set([col[0], col[1], col[2], 255], (j * S + i) * 4);
  }
  g.putImageData(img, 0, 0); return c;
}
export const MAP_SIZE = 1440; export const MAP_C = { x: -5, z: 65 };
