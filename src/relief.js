import * as THREE from 'three';
import { clamp, smooth, U } from './util.js';

// Procedural erosion gullies (after Clay John's / Fewes' erosion filter).
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const HX = new Float32Array(4096), HY = new Float32Array(4096);
for (let i = 0; i < 4096; i++) { HX[i] = hash(i & 63, i >> 6) - 0.5; HY[i] = hash((i & 63) + 71, (i >> 6) + 13) - 0.5; }
const g3 = [0, 0, 0];
function gully(px, py, dx, dy) {
  const ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy; let v = 0, gx = 0, gy = 0, wt = 0;
  for (let i = -1; i <= 2; i++) for (let j = -1; j <= 2; j++) {
    const k = ((ix + i) & 63) + (((iy + j) & 63) << 6);
    const ox = fx - i - HX[k], oy = fy - j - HY[k]; const d = ox * ox + oy * oy; const w = Math.max(0, Math.exp(-d * 2) - 0.01111);
    if (w <= 0) continue; wt += w; const ph = (ox * dx + oy * dy) * 6.283; const c = Math.cos(ph), s = -Math.sin(ph);
    v += c * w; gx += s * dx * w; gy += s * dy * w;
  }
  g3[0] = v / wt; g3[1] = gx / wt; g3[2] = gy / wt; return g3;
}
// Returns an offset in roughly [-1, 1]; (sx, sy) is the slope of the underlying surface.
export function erode(x, y, sx, sy, oct = 3, freq = 1) {
  let h = 0, a = 0.5, f = freq, dx = sx, dy = sy;
  for (let i = 0; i < oct; i++) {
    const e = gully(x * f, y * f, dy, -dx);
    h += e[0] * a; dx += e[1] * a * 1.6; dy += e[2] * a * 1.6; a *= 0.5; f *= 2.1;
  }
  return h;
}

export function blur(src, W, r) {
  const tmp = new Float32Array(W * W), out = new Float32Array(W * W), n = 2 * r + 1;
  for (let j = 0; j < W; j++) { let s = 0; for (let i = -r; i <= r; i++) s += src[j * W + clamp(i, 0, W - 1)]; for (let i = 0; i < W; i++) { tmp[j * W + i] = s / n; s += src[j * W + Math.min(W - 1, i + r + 1)] - src[j * W + Math.max(0, i - r)]; } }
  for (let i = 0; i < W; i++) { let s = 0; for (let j = -r; j <= r; j++) s += tmp[clamp(j, 0, W - 1) * W + i]; for (let j = 0; j < W; j++) { out[j * W + i] = s / n; s += tmp[Math.min(W - 1, j + r + 1) * W + i] - tmp[Math.max(0, j - r) * W + i]; } }
  return out;
}

// Baked terrain lighting: R = sky visibility, G = curvature (0.5 flat, >0.5 ridge), B = long-range sun visibility, A = canopy cover.
export class TerrainLight {
  constructor(heights, N, cell) {
    this.W = N / 2 + 1; this.cell = cell * 2; const W = this.W;
    this.h = new Float32Array(W * W);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) this.h[j * W + i] = heights[(j * 2) * (N + 1) + i * 2];
    this.data = new Uint8Array(W * W * 4); this.canopy = new Float32Array(W * W);
    const b1 = blur(this.h, W, 2), b2 = blur(this.h, W, 8);
    const dirs = Array.from({ length: 8 }, (_, k) => [Math.cos(k * 0.7854 + 0.3), Math.sin(k * 0.7854 + 0.3)]);
    const steps = [1.5, 3, 5, 8, 13, 20, 30];
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i, h0 = this.h[k]; let occ = 0;
      for (const [dx, dz] of dirs) { let m = 0; for (const s of steps) { const a = Math.round(i + dx * s), b = Math.round(j + dz * s); if (a < 0 || b < 0 || a >= W || b >= W) break; const t = (this.h[b * W + a] - h0) / (s * this.cell); if (t > m) m = t; } occ += m / Math.sqrt(1 + m * m); }
      this.data[k * 4] = clamp(1 - occ / 8 * 1.25) * 255;
      const cv = (h0 - b1[k]) * 0.08 + (h0 - b2[k]) * 0.02;
      this.data[k * 4 + 1] = clamp(0.5 + cv) * 255; this.data[k * 4 + 2] = 255; this.data[k * 4 + 3] = 0;
    }
    this.tex = new THREE.DataTexture(this.data, W, W, THREE.RGBAFormat); this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.needsUpdate = true;
    this.dir = new THREE.Vector3(0, -1, 0); this.half = N * cell / 2;
    U.uTLight.value = this.tex;
  }
  addCanopy(x, z, r) {
    const W = this.W, ci = (x + this.half) / this.cell, cj = (z + this.half) / this.cell, R = Math.ceil(r / this.cell) + 1;
    for (let j = Math.max(0, Math.floor(cj - R)); j <= Math.min(W - 1, cj + R); j++) for (let i = Math.max(0, Math.floor(ci - R)); i <= Math.min(W - 1, ci + R); i++) this.canopy[j * W + i] += smooth(r * 1.5, r * 0.3, Math.hypot(i - ci, j - cj) * this.cell) * 0.8;
  }
  finishCanopy() { for (let k = 0; k < this.canopy.length; k++) this.data[k * 4 + 3] = clamp(this.canopy[k]) * 255; this.tex.needsUpdate = true; }
  update(dir, force) {
    if (!force && this.dir.dot(dir) > 0.9997) return; this.dir.copy(dir);
    const W = this.W, hl = Math.hypot(dir.x, dir.z) || 1, dx = dir.x / hl, dz = dir.z / hl, rise = dir.y / hl * this.cell;
    const sh = this.sh ||= new Float32Array(W * W);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i, h0 = this.h[k] + 1.5; let vis = 1;
      for (let s = 1.5; s < 160; s += 1 + s * 0.08) {
        const a = (i + dx * s + 0.5) | 0, b = (j + dz * s + 0.5) | 0; if (a < 0 || b < 0 || a >= W || b >= W || i + dx * s < 0 || j + dz * s < 0) break;
        const y = h0 + rise * s; if (y > 480) break;
        const c = (y - this.h[b * W + a]) / (s * this.cell); const v = c * 14 + 0.5; if (v < vis) { vis = v; if (vis <= 0) { vis = 0; break; } }
      }
      sh[k] = vis;
    }
    const bl = blur(sh, W, 1); for (let k = 0; k < bl.length; k++) this.data[k * 4 + 2] = bl[k] * 255;
    this.tex.needsUpdate = true;
  }
}
