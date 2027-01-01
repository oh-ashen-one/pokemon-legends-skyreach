// Shared ground-cover data for the terrain, grass and scatter: texture array, baked cover maps and common GLSL.
import * as THREE from 'three';
import { U, noise, fbm, smooth, lerp, clamp } from './util.js';

export const LAYERS = ['turf', 'worn', 'dry', 'litter', 'moss', 'path', 'soil', 'pebble', 'sand', 'mud', 'ash', 'desert', 'crack', 'snow'];
export const EU = { uCover: { value: null }, uCover2: { value: null }, tAlb: { value: null }, tDat: { value: null } };
Object.assign(U, { uCover: EU.uCover, uCover2: EU.uCover2 }); // so GRASS_COL_GLSL works in any patched material

function loadImg(url) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; }); }
async function loadArray(suffix, srgb, fill) {
  let imgs = null; try { imgs = await Promise.all(LAYERS.map(n => loadImg(`assets/tex5/${n}${suffix}.webp`))); } catch (e) { console.warn('ground textures unavailable', e); }
  const S = imgs ? imgs[0].width : 4, data = new Uint8Array(S * S * 4 * LAYERS.length);
  if (imgs) {
    const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true });
    imgs.forEach((im, i) => { g.drawImage(im, 0, 0, S, S); data.set(g.getImageData(0, 0, S, S).data, i * S * S * 4); });
  } else for (let i = 0; i < data.length; i += 4) data.set(fill, i);
  const t = new THREE.DataArrayTexture(data, S, S, LAYERS.length);
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}
export async function loadGroundArrays() {
  const [a, d] = await Promise.all([loadArray('', true, [137, 137, 137, 255]), loadArray('_d', false, [128, 128, 128, 255])]);
  EU.tAlb.value = a; EU.tDat.value = d;
}

// ---------------- baked cover maps ----------------
// uCover:  R moisture (0 parched, 1 lush), G growth (0 clover lawn, 0.5 meadow, 1 tall seeding grass), B bare earth, A wildflowers
// uCover2: R,G terrain normal xz, B autumn (foothills), A settled ground (camps, sites, clearings)
export const cover = { W: 0, cell: 1, half: 0, a: null, b: null };
const mkTex = (d, W) => { const t = new THREE.DataTexture(d, W, W, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

function blurF(src, W, r) {
  const tmp = new Float32Array(W * W), out = new Float32Array(W * W), n = 2 * r + 1, cl = i => (i < 0 ? 0 : i >= W ? W - 1 : i);
  for (let j = 0; j < W; j++) { let s = 0; for (let i = -r; i <= r; i++) s += src[j * W + cl(i)]; for (let i = 0; i < W; i++) { tmp[j * W + i] = s / n; s += src[j * W + cl(i + r + 1)] - src[j * W + cl(i - r)]; } }
  for (let i = 0; i < W; i++) { let s = 0; for (let j = -r; j <= r; j++) s += tmp[cl(j) * W + i]; for (let j = 0; j < W; j++) { out[j * W + i] = s / n; s += tmp[cl(j + r + 1) * W + i] - tmp[cl(j - r) * W + i]; } }
  return out;
}
// Remap a field to its rank so thresholds cover a predictable share of the map.
function equalize(f) {
  const s = Float32Array.from({ length: 4096 }, (_, i) => f[(i * 7919 * 13) % f.length]).sort();
  const lut = new Float32Array(257); for (let i = 0; i <= 256; i++) lut[i] = s[Math.min(4095, i * 16)];
  for (let k = 0; k < f.length; k++) { let lo = 0, hi = 256; const v = f[k]; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (lut[m] < v) lo = m; else hi = m; } f[k] = (lo + clamp((v - lut[lo]) / Math.max(1e-6, lut[hi] - lut[lo]))) / 256; }
  return f;
}

export function buildCover({ N, CELL, HALF, heights, splat, pathDist, foothillMask, sites, L, ARENA_R }) {
  const W = N + 1, n = W * W; Object.assign(cover, { W, cell: CELL, half: HALF });
  const A = cover.a = new Uint8Array(n * 4), B = cover.b = new Uint8Array(n * 4);
  const b1 = blurF(heights, W, 3), b2 = blurF(heights, W, 10);
  const wet = new Float32Array(n); for (let k = 0; k < n; k++) wet[k] = heights[k] < 0.3 ? 1 : 0;
  const wetB = blurF(wet, W, 8);
  const fM = new Float32Array(n), fG = new Float32Array(n), fE = new Float32Array(n), fF = new Float32Array(n);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, x = i * CELL - HALF, z = j * CELL - HALF;
    const wx = x + noise(x * 0.011 + 3, z * 0.011) * 22, wz = z + noise(x * 0.011, z * 0.011 + 40) * 22;
    fM[k] = fbm(wx * 0.0075 + 11, wz * 0.0075, 3) + noise(wx * 0.035, wz * 0.035 + 5) * 0.16;
    fG[k] = fbm(wx * 0.016 + 71, wz * 0.016 - 20, 3);
    fE[k] = fbm(wx * 0.055 - 50, wz * 0.055 + 9, 2);
    fF[k] = fbm(wx * 0.02 + 130, wz * 0.02 + 77, 2) + noise(x * 0.07, z * 0.07) * 0.12;
  }
  [fM, fG, fE, fF].forEach(equalize);
  // foothill mask on a coarse grid
  const C = 4, CW = Math.ceil(W / C) + 1, fh = new Float32Array(CW * CW);
  for (let j = 0; j < CW; j++) for (let i = 0; i < CW; i++) fh[j * CW + i] = foothillMask(i * C * CELL - HALF, j * C * CELL - HALF);
  const settle = new Float32Array(n);
  const stamp = (cx, cz, r0, r1, v = 1) => stampF(settle, cx, cz, r0, r1, v);
  for (const s of sites) stamp(s.x, s.z, s.r * 0.7, s.r + 8);
  stamp(L.camp.x, L.camp.z, 14, 26); stamp(L.ruins.x, L.ruins.z, 20, 30); stamp(L.summit.x, L.summit.z, ARENA_R, ARENA_R + 14); stamp(L.snorlax.x, L.snorlax.z, 8, 14);
  cover.settle = settle;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, h = heights[k];
    const ci = i / C, cj = j / C, i0 = ci | 0, j0 = cj | 0, u = ci - i0, v = cj - j0, q = j0 * CW + i0;
    const foot = lerp(lerp(fh[q], fh[q + 1], u), lerp(fh[q + CW], fh[q + CW + 1], u), v);
    const nx = heights[i > 0 ? k - 1 : k] - heights[i < N ? k + 1 : k], nz = heights[j > 0 ? k - W : k] - heights[j < N ? k + W : k], ny = 2 * CELL, nl = Math.hypot(nx, ny, nz);
    const slope = 1 - ny / nl, hollow = clamp((b1[k] - h) * 0.5 + (b2[k] - h) * 0.12, -1, 1);
    const forest = splat[k * 4 + 1] / 255, tall = splat[k * 4 + 2] / 255, pd = pathDist[k];
    let m = 0.5 + (fM[k] - 0.5) * 0.95 + hollow * 0.25 + Math.min(0.35, wetB[k] * 2.5) + 0.04 + forest * 0.25 - foot * 0.16 - smooth(45, 110, h) * 0.2 - smooth(0.08, 0.25, slope) * 0.1;
    m = clamp(m);
    let g = clamp(0.5 + (fG[k] - 0.5) * 1.0 + (m - 0.5) * 0.15);
    g *= lerp(0.55, 1, smooth(3, 9, pd)); g = lerp(g, 0.3, settle[k] * 0.8);
    // bare earth: scattered worn patches, shoulders of paths, steep banks, trampled ground in camps
    let e = smooth(0.965, 0.995, fE[k] + (0.5 - m) * 0.04 + foot * 0.02) * 0.85;
    e = Math.max(e, smooth(6, 3.5, pd) * smooth(0.8, 0.97, fE[k]) * 0.6 * (1 - forest), smooth(0.12, 0.24, slope) * smooth(0.6, 0.85, fE[k]) * 0.6, settle[k] * smooth(0.6, 0.9, fE[k]) * 0.5);
    e *= (1 - smooth(0.05, 0.4, tall)) * (1 - forest * 0.6);
    const fl = smooth(0.6, 0.9, fF[k]) * (1 - forest * 0.6) * (1 - settle[k]) * smooth(0.1, 0.3, m) * (1 - e);
    A[k * 4] = m * 255; A[k * 4 + 1] = g * 255; A[k * 4 + 2] = e * 255; A[k * 4 + 3] = fl * 255;
    B[k * 4] = clamp(nx / nl * 0.5 + 0.5) * 255; B[k * 4 + 1] = clamp(nz / nl * 0.5 + 0.5) * 255; B[k * 4 + 2] = foot * 255; B[k * 4 + 3] = settle[k] * 255;
  }
  EU.uCover.value = mkTex(A, W); EU.uCover2.value = mkTex(B, W);
}
function stampF(f, cx, cz, r0, r1, v) {
  const { W, cell, half } = cover; const i0 = Math.max(0, Math.floor((cx - r1 + half) / cell)), i1 = Math.min(W - 1, Math.ceil((cx + r1 + half) / cell));
  const j0 = Math.max(0, Math.floor((cz - r1 + half) / cell)), j1 = Math.min(W - 1, Math.ceil((cz + r1 + half) / cell));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const s = smooth(r1, r0, Math.hypot(i * cell - half - cx, j * cell - half - cz)) * v; if (s > f[j * W + i]) f[j * W + i] = s; }
}
// Clearings are reserved after the terrain is built.
export function settleCover(list) {
  if (!cover.b) return;
  for (const c of list) stampF(cover.settle, c.x, c.z, c.r * 0.5, c.r + 3, 1);
  for (let k = 0; k < cover.settle.length; k++) cover.b[k * 4 + 3] = cover.settle[k] * 255;
  EU.uCover2.value.needsUpdate = true;
}
export function coverAt(x, z, ch, map = cover.a) {
  const { W, cell, half } = cover; const fx = clamp((x + half) / cell, 0, W - 1.001), fz = clamp((z + half) / cell, 0, W - 1.001);
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = (j * W + i) * 4 + ch, k2 = k + W * 4;
  return lerp(lerp(map[k], map[k + 4], u), lerp(map[k2], map[k2 + 4], u), v) / 255;
}

// ---------------- shared GLSL ----------------
// Needs uNoise, uTime, uWind, TERRAIN_GLSL.
export const COVER_GLSL = `
uniform sampler2D uCover; uniform sampler2D uCover2;
// Rolling gusts: broad fronts travelling downwind, broken up by slower noise. Returns 0..1.
float gustAt(vec2 p){
  vec2 wd = uWind.xy; float al = dot(p, wd), ac = dot(p, vec2(-wd.y, wd.x));
  float n = textureLod(uNoise, vec2(al * 0.011 - uTime * 0.075, ac * 0.006), 0.0).r;
  float n2 = textureLod(uNoise, p * 0.004 - wd * uTime * 0.012, 0.0).g;
  float wave = sin(al * 0.42 - uTime * 2.6 + n * 9.0 + ac * 0.05) * 0.5 + 0.5;
  return clamp(smoothstep(0.42, 0.78, n) * (0.45 + 0.75 * wave) * (0.5 + n2), 0.0, 1.0);
}
`;

export const PALETTE_GLSL = `
// cv = cover sample, br = fine breakup noise (0..1). Returns the base turf colour; dry and clover weights come out too.
vec3 turfColor(vec4 cv, vec4 cv2, float forest, float canopy, float br, float br2, out float dryW, out float clovW, out float tallW){
  float m = clamp(cv.r + (br - 0.5) * 0.22, 0.0, 1.0);
  float g = clamp(cv.g + (br2 - 0.5) * 0.3, 0.0, 1.0);
  vec3 lush = vec3(0.058, 0.150, 0.036), fresh = vec3(0.120, 0.215, 0.042), warm = vec3(0.210, 0.245, 0.055), straw = vec3(0.320, 0.265, 0.100);
  vec3 c = mix(straw, warm, 0.25 + 0.75 * smoothstep(0.02, 0.22, m));
  c = mix(c, fresh, smoothstep(0.22, 0.48, m));
  c = mix(c, lush, smoothstep(0.55, 0.85, m));
  dryW = smoothstep(0.30, 0.08, m);
  clovW = smoothstep(0.34, 0.18, g) * (1.0 - dryW);
  tallW = smoothstep(0.62, 0.82, g);
  c = mix(c, vec3(0.070, 0.150, 0.062), clovW * 0.75);
  c = mix(c, c * vec3(1.22, 1.08, 0.82) + vec3(0.012, 0.008, 0.0), tallW * 0.6);
  // hue drift inside each band
  c *= mix(vec3(0.90, 1.0, 1.12), vec3(1.10, 1.0, 0.88), br2);
  // autumn foothills: ochre and russet
  vec3 au = mix(vec3(0.29, 0.175, 0.060), vec3(0.21, 0.205, 0.062), smoothstep(0.3, 0.7, br2));
  au = mix(au, vec3(0.12, 0.165, 0.052), smoothstep(0.3, 0.65, m) * 0.85);
  c = mix(c, au, cv2.b * 0.7);
  // woodland floor
  vec3 fo = mix(vec3(0.075, 0.160, 0.046), vec3(0.135, 0.195, 0.055), smoothstep(0.3, 0.75, br * 0.6 + cv.g * 0.4));
  c = mix(c, fo, max(forest * 0.85, canopy * 0.3 * (1.0 - cv2.b)));
  return c;
}
vec3 biomeTurf(vec3 c, vec4 bA, vec4 bB, vec4 cv, float br){
  if (bB.a < 0.01) return c;
  float v = clamp(cv.r * 0.7 + br * 0.3, 0.0, 1.0);
  c = mix(c, mix(vec3(0.165, 0.175, 0.058), vec3(0.085, 0.132, 0.040), smoothstep(0.3, 0.8, v)), bA.b);
  c = mix(c, mix(vec3(0.33, 0.25, 0.12), vec3(0.21, 0.215, 0.11), smoothstep(0.3, 0.8, v)), bA.a);
  vec3 co = mix(vec3(0.29, 0.30, 0.12), vec3(0.20, 0.265, 0.08), smoothstep(0.05, 0.4, v));
  co = mix(co, vec3(0.125, 0.225, 0.075), smoothstep(0.5, 0.9, v));
  c = mix(c, co, bB.r);
  c = mix(c, mix(vec3(0.14, 0.112, 0.145), vec3(0.072, 0.09, 0.082), smoothstep(0.25, 0.75, v)), bB.g);
  c = mix(c, vec3(0.36, 0.33, 0.27), bA.r); c = mix(c, vec3(0.14, 0.10, 0.075), bA.g);
  return c;
}
// Wildflower hue for a region, shared by the scatter and the distant terrain speckle.
vec3 bloomColor(float s){
  s = fract(s);
  if (s < 0.25) return vec3(0.85, 0.82, 0.72);
  if (s < 0.50) return vec3(0.90, 0.62, 0.10);
  if (s < 0.68) return vec3(0.42, 0.30, 0.75);
  if (s < 0.84) return vec3(0.80, 0.16, 0.08);
  return vec3(0.75, 0.42, 0.58);
}
`;
export const coverU = () => ({ uCover: EU.uCover, uCover2: EU.uCover2 });
