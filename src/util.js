import * as THREE from 'three';

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrapAngle = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
export const dampAngle = (a, b, k, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-k * dt));
export const easeOut = t => 1 - Math.pow(1 - clamp(t), 3);
export const easeInOut = t => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const easeBack = t => { t = clamp(t); const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export let rand = rng(1234);
export const reseed = s => { rand = rng(s); };
export const rr = (a, b) => a + (b - a) * rand();
export const pick = arr => arr[Math.floor(rand() * arr.length)];

// 2D simplex noise
const perm = new Uint8Array(512);
{
  const r = rng(77); const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}
const G = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
export function noise(x, y) {
  const s = (x + y) * F2; const i = Math.floor(x + s), j = Math.floor(y + s);
  const t = (i + j) * G2; const x0 = x - (i - t), y0 = y - (j - t);
  const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
  const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
  const ii = i & 255, jj = j & 255; let n = 0, q, g;
  q = 0.5 - x0 * x0 - y0 * y0; if (q > 0) { g = G[perm[ii + perm[jj]] & 7]; q *= q; n += q * q * (g[0] * x0 + g[1] * y0); }
  q = 0.5 - x1 * x1 - y1 * y1; if (q > 0) { g = G[perm[ii + i1 + perm[jj + j1]] & 7]; q *= q; n += q * q * (g[0] * x1 + g[1] * y1); }
  q = 0.5 - x2 * x2 - y2 * y2; if (q > 0) { g = G[perm[ii + 1 + perm[jj + 1]] & 7]; q *= q; n += q * q * (g[0] * x2 + g[1] * y2); }
  return 70 * n;
}
export function fbm(x, y, o = 4) { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= 0.5; } return s; }
export function ridged(x, y, o = 4) { let a = 0.5, s = 0, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(noise(x, y)); n *= n; n *= w; w = clamp(n * 1.6); s += a * n; x = x * 2.07 + 5.3; y = y * 2.07 + 1.9; a *= 0.5; } return s; }

// Tileable value noise texture: R fbm, G fbm2, B cellular, A fine
export function makeNoiseTexture(size = 256) {
  const r = rng(99);
  const lat = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r(); return { n, a }; };
  const samp = (L, u, v) => {
    const x = u * L.n, y = v * L.n; const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const x0 = xi % L.n, y0 = yi % L.n, x1 = (x0 + 1) % L.n, y1 = (y0 + 1) % L.n;
    return lerp(lerp(L.a[y0 * L.n + x0], L.a[y0 * L.n + x1], fx), lerp(L.a[y1 * L.n + x0], L.a[y1 * L.n + x1], fx), fy);
  };
  const A = [4, 8, 16, 32, 64].map(lat), B = [4, 8, 16, 32, 64].map(lat), C = [32, 64, 128].map(lat);
  const f = (Ls, u, v) => { let s = 0, a = 0.5, t = 0; for (const L of Ls) { s += a * samp(L, u, v); t += a; a *= 0.55; } return s / t; };
  const cn = 8, pts = []; for (let i = 0; i < cn * cn; i++) pts.push([r(), r()]);
  const data = new Uint8Array(size * size * 4);
  const norm = v => clamp((v - 0.5) * 1.9 + 0.5);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, i = (y * size + x) * 4;
    data[i] = norm(f(A, u, v)) * 255; data[i + 1] = norm(f(B, u, v)) * 255;
    const cx = u * cn, cy = v * cn; let d = 9;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const gx = Math.floor(cx) + ox, gy = Math.floor(cy) + oy; const p = pts[((gy + cn) % cn) * cn + ((gx + cn) % cn)];
      d = Math.min(d, Math.hypot(gx + p[0] - cx, gy + p[1] - cy));
    }
    data[i + 2] = clamp(1 - d) * 255; data[i + 3] = norm(f(C, u, v)) * 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// Shared global uniforms
export const U = {
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector3(0.8, 0.6, 1.0) }, // dir.xy, strength
  uNoise: { value: null },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uAmbCol: { value: new THREE.Color(0.5, 0.6, 0.8) },
  uSkyTop: { value: new THREE.Color() },
  uSkyHor: { value: new THREE.Color() },
  uNight: { value: 0 },
  uWet: { value: 0 },
  uCloud: { value: 0.4 },
  uPlayer: { value: new THREE.Vector3() },
  uTLight: { value: null },
  uShadowC: { value: new THREE.Vector4(0, 0, 0, 60) },
  uPush: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
};

export function patch(mat, key, { uniforms = {}, vHead = '', vBegin = '', vProject = '', vNormal = '', fHead = '', fColor = '', fNormal = '', fRough = '', fEmit = '', fEnd = '', fLight = '' }) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, uniforms);
    sh.vertexShader = `uniform float uTime; uniform vec3 uWind; uniform vec3 uPlayer; uniform vec4 uPush[8]; uniform sampler2D uNoise; varying vec3 vWPos;\n${vHead}\n` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${vNormal}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vBegin}`)
      .replace('#include <project_vertex>', `${vProject || '#include <project_vertex>'}
        { vec4 wp_ = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
          wp_ = instanceMatrix * wp_;
          #endif
          vWPos = (modelMatrix * wp_).xyz; }`);
    sh.fragmentShader = `uniform float uTime; uniform vec3 uWind; uniform sampler2D uNoise; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmbCol; uniform vec3 uSkyTop; uniform vec3 uSkyHor; uniform float uNight; uniform float uWet; uniform float uCloud; uniform vec3 uPlayer; varying vec3 vWPos;\n${fHead}\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n${fColor}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${fRough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${fNormal}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${fEmit}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${fLight}`)
      .replace('#include <opaque_fragment>', `${fEnd}\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => key;
  mat.userData.u = uniforms;
  return mat;
}

export const CLOUD_SHADOW = `
float cloudShadow(vec3 p){
  vec2 q = p.xz + uSunDir.xz / max(uSunDir.y, 0.25) * 300.0;
  float n = texture2D(uNoise, q * 0.0011 + uTime * vec2(0.004, 0.002)).r;
  return mix(1.0, 0.55, smoothstep(0.62 - uCloud*0.3, 0.8 - uCloud*0.3, n) * (1.0 - uNight));
}`;
