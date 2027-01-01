// Builds the terrain texture-array layers in assets/tex5 from CC0 sources fetched by tools/x5e_fetch.sh.
// <name>.webp   albedo, flattened and normalised to a neutral mean (linear 0.25) so the shader tints it.
// <name>_d.webp RG normal (x right, y along +v), B height.
import sharp from 'sharp'; import fs from 'node:fs';
const RAW = 'work/x5/env/raw', OUT = 'assets/tex5'; fs.mkdirSync(OUT, { recursive: true });
const S = 1024, D = 640;
// name: [source, contrast (std of log lum), chroma kept, flatten, normal gain, ao]
const L = {
  turf: ['Grass004', 0.30, 0.3, 0.7, 1.3, 0.5],
  worn: ['Ground037', 0.30, 1.0, 0.6, 1.3, 0.5],
  dry: ['withered_grass', 0.30, 0.8, 0.7, 1.2, 0.5],
  litter: ['forest_leaves_04', 0.40, 0.8, 0.7, 1.2, 0.5],
  moss: ['Moss002', 0.28, 0.4, 0.6, 1.3, 0.5],
  path: ['Ground103', 0.32, 0.8, 0.8, 1.5, 0.7],
  soil: ['Ground048', 0.34, 0.7, 0.7, 1.3, 0.5],
  pebble: ['ganges_river_pebbles', 0.36, 0.6, 0.7, 1.1, 0.6],
  sand: ['Ground097', 0.10, 0.6, 0.7, 1.6, 0.4],
  mud: ['brown_mud_02', 0.32, 0.6, 0.6, 1.2, 0.5],
  ash: ['burned_ground_01', 0.42, 0.6, 0.6, 1.2, 0.5],
  desert: ['dry_ground_rocks', 0.24, 0.7, 0.85, 1.1, 0.5],
  crack: ['Ground054', 0.24, 0.6, 0.7, 2.0, 0.8],
  snow: ['Snow006', 0.06, 0.5, 0.7, 1.8, 0.4],
};
const raw = (f, s) => sharp(f).resize(s, s, { fit: 'fill', kernel: 'lanczos3' }).removeAlpha().toColourspace('srgb').raw().toBuffer();
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const srgb = v => { v = Math.max(0, Math.min(1, v)); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); };
const LUT = Float32Array.from({ length: 256 }, (_, i) => lin(i));
// wrapped box blur, 3 passes
function blur(src, n, r) {
  let a = Float32Array.from(src), b = new Float32Array(n * n);
  for (let p = 0; p < 3; p++) {
    for (let y = 0; y < n; y++) { let s = 0; for (let i = -r; i <= r; i++) s += a[y * n + ((i + n) % n)]; for (let x = 0; x < n; x++) { b[y * n + x] = s / (2 * r + 1); s += a[y * n + ((x + r + 1) % n)] - a[y * n + ((x - r + n) % n)]; } }
    for (let x = 0; x < n; x++) { let s = 0; for (let i = -r; i <= r; i++) s += b[((i + n) % n) * n + x]; for (let y = 0; y < n; y++) { a[y * n + x] = s / (2 * r + 1); s += b[((y + r + 1) % n) * n + x] - b[((y - r + n) % n) * n + x]; } }
  }
  return a;
}
const stats = a => { let m = 0; for (const v of a) m += v; m /= a.length; let s = 0; for (const v of a) s += (v - m) ** 2; return [m, Math.sqrt(s / a.length) || 1]; };

await Promise.all(Object.entries(L).map(async ([name, [src, con, chroma, flat, ng, aoK]]) => {
  const [c, ao, n, h] = await Promise.all([raw(`${RAW}/${src}_diff.jpg`, S), raw(`${RAW}/${src}_ao.jpg`, S), raw(`${RAW}/${src}_nor.jpg`, D), raw(`${RAW}/${src}_disp.jpg`, D)]);
  const N = S * S, ch = [0, 1, 2].map(() => new Float32Array(N)), lum = new Float32Array(N);
  for (let i = 0; i < N; i++) { const o = 1 - aoK + aoK * (ao[i * 3] / 255); for (let k = 0; k < 3; k++) ch[k][i] = LUT[c[i * 3 + k]] * o + 1e-4; lum[i] = Math.log(ch[0][i] * 0.3 + ch[1][i] * 0.59 + ch[2][i] * 0.11); }
  const low = blur(lum, S, 48), mid = blur(lum, S, 3);
  const [m0] = stats(lum); const det = new Float32Array(N);
  for (let i = 0; i < N; i++) det[i] = lum[i] - m0 - (low[i] - m0) * flat + (lum[i] - mid[i]) * 0.25;
  const [m1, sd] = stats(det); const means = ch.map(a => stats(a)[0]); const ml = means[0] * 0.3 + means[1] * 0.59 + means[2] * 0.11;
  const out = Buffer.alloc(N * 3), f = [0, 1, 2].map(() => new Float32Array(N));
  for (let i = 0; i < N; i++) {
    let d = (det[i] - m1) / sd * con; d = Math.tanh(d / 1.2) * 1.2; const g = Math.exp(d), l0 = Math.exp(lum[i]);
    for (let k = 0; k < 3; k++) { const cr = (ch[k][i] / l0) / (means[k] / ml); f[k][i] = g * Math.pow(Math.min(1.8, Math.max(0.55, cr)), chroma * 0.7); }
  }
  for (let k = 0; k < 3; k++) { const [m] = stats(f[k]); for (let i = 0; i < N; i++) out[i * 3 + k] = srgb(f[k][i] / m * 0.25); }
  await sharp(out, { raw: { width: S, height: S, channels: 3 } }).webp({ quality: 74, effort: 5 }).toFile(`${OUT}/${name}.webp`);
  const M = D * D, hh = new Float32Array(M); for (let i = 0; i < M; i++) hh[i] = h[i * 3];
  const hl = blur(hh, D, 40); for (let i = 0; i < M; i++) hh[i] -= hl[i] * 0.7;
  const [hm, hs] = stats(hh); const o2 = Buffer.alloc(M * 3); const cl = v => Math.max(0, Math.min(255, Math.round(v)));
  for (let i = 0; i < M; i++) { o2[i * 3] = cl(128 + (n[i * 3] - 128) * ng); o2[i * 3 + 1] = cl(128 - (n[i * 3 + 1] - 128) * ng); o2[i * 3 + 2] = cl(128 + (hh[i] - hm) / hs * 52); }
  await sharp(o2, { raw: { width: D, height: D, channels: 3 } }).webp({ quality: 72, effort: 5, smartSubsample: true }).toFile(`${OUT}/${name}_d.webp`);
}));
fs.writeFileSync(`${OUT}/SOURCES.md`, '# Ground textures (CC0)\n\nProcessed by tools/x5e_tex.mjs from CC0 sources.\n\n' + Object.entries(L).map(([k, [s]]) => `- ${k}: ` + (/^[A-Z]/.test(s) ? `[${s}](https://ambientcg.com/view?id=${s}) (ambientCG)` : `[${s}](https://polyhaven.com/a/${s}) (Poly Haven)`)).join('\n') + '\n');
let tot = 0; for (const f of fs.readdirSync(OUT)) tot += fs.statSync(`${OUT}/${f}`).size; console.log('total MB', (tot / 1e6).toFixed(2));
