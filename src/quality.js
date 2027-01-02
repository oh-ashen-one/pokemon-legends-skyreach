// Graphics presets and automatic preset selection.

// High and Medium keep the original geometry (detail: null). Only Low swaps in lighter geometry.
export const PRESETS = {
  high: { lodScale: 1, rays: true, reflect: true, shadowMap: 4096, pixels: 2.6e6, maxRatio: 1.5, minRatio: 0.5, msaa: 4, bloom: 6, detail: null },
  medium: { lodScale: 0.8, rays: false, reflect: false, shadowMap: 2048, pixels: 1.2e6, maxRatio: 1, minRatio: 0.5, msaa: 4, bloom: 6, detail: null },
  low: {
    lodScale: 0.6, rays: false, reflect: false, shadowMap: 1024, pixels: 0.75e6, maxRatio: 0.75, minRatio: 0.4, msaa: 0, bloom: 4, lite: true,
    detail: {
      shadowRange: 0.6, shadowBias: -0.0006, shadowNormalBias: 0.1, shadowRadius: 1.5, envEvery: 12,
      grass: 0.6, grassRange: 0.8, tallGrass: 0.6, tallRange: 0.65, flowers: 0.6,
      treeNear: 50, treeMid: 170, treeFar: 900, treeThin: 0.7, treeThinFrom: 300,
      smallNear: 0.55, smallKeep: 0.65, rockNear: 50, rockFar: 380,
      terrainNear: 1, terrainMid: 160, terrainShadow: false,
      landmark: 0.6, landmarkMin: 300, landmarkShadow: 90,
      particles: 0.5,
    },
  },
};
export const QUALITIES = ['high', 'medium', 'low'];
// Unknown names keep the historical behaviour and fall back to Medium.
export const presetFor = q => (Object.prototype.hasOwnProperty.call(PRESETS, q) ? PRESETS[q] : PRESETS.medium);

// ---------------------------------------------------------------- granular settings
// Each preset is also described as a set of individual options. While every option matches one of the
// three original presets, the original preset object is used untouched.
// scale: null follows the preset's pixel budget; a number is a percentage of the screen's native resolution.
// mons: 12 and npcs: 0 ('All') leave spawning and culling as they were.
export const MONS_STD = 12;
const COMMON = { scale: null, dynres: true, target: 60, cap: 0 };
export const GFX_PRESETS = {
  low: { name: 'Low', legacy: 'low', lite: true, desc: 'Lighter scenery and a lower resolution for the smoothest play on modest hardware.',
    budget: { pixels: 0.75e6, maxRatio: 0.75, minRatio: 0.4 },
    o: { ...COMMON, shadows: 'low', aa: 'off', foliage: 60, view: 60, reflect: 'off', rays: 'lite', ao: false, bloom: 'low', particles: 50, mons: 12, npcs: 0 } },
  lowplus: { name: 'Low+', legacy: 'low', lite: true, desc: 'Light scenery with denser grass, softer edges and a longer view.',
    budget: { pixels: 0.95e6, maxRatio: 0.9, minRatio: 0.45 },
    o: { ...COMMON, shadows: 'medium', aa: 'fxaa', foliage: 80, view: 70, reflect: 'off', rays: 'lite', ao: false, bloom: 'low', particles: 75, mons: 12, npcs: 0 } },
  medium: { name: 'Medium', legacy: 'medium', lite: false, desc: 'Full scenery detail without the costliest lighting and reflection effects.',
    budget: { pixels: 1.2e6, maxRatio: 1, minRatio: 0.5 },
    o: { ...COMMON, shadows: 'medium', aa: 'msaa4', foliage: 100, view: 80, reflect: 'off', rays: 'off', ao: false, bloom: 'high', particles: 100, mons: 12, npcs: 0 } },
  mediumplus: { name: 'Medium+', legacy: 'medium', lite: false, desc: 'Sharper image with light rays and lighter water reflections.',
    budget: { pixels: 1.8e6, maxRatio: 1.25, minRatio: 0.5 },
    o: { ...COMMON, shadows: 'medium', aa: 'msaa4', foliage: 100, view: 90, reflect: 'half', rays: 'full', ao: false, bloom: 'high', particles: 100, mons: 12, npcs: 0 } },
  high: { name: 'High', legacy: 'high', lite: false, desc: 'Every effect at full quality: crisp shadows, light rays and mirror-like water.',
    budget: { pixels: 2.6e6, maxRatio: 1.5, minRatio: 0.5 },
    o: { ...COMMON, shadows: 'high', aa: 'msaa4', foliage: 100, view: 100, reflect: 'full', rays: 'full', ao: true, bloom: 'high', particles: 100, mons: 12, npcs: 0 } },
};
export const GFX_ORDER = ['low', 'lowplus', 'medium', 'mediumplus', 'high'];
const steps = (a, b, s) => Array.from({ length: Math.round((b - a) / s) + 1 }, (_, i) => a + i * s);
const pct = v => v + '%';
const onOff = [[false, 'Off'], [true, 'On']];
const list = (vals, f = String) => vals.map(v => [v, f(v)]);
// cost: 0..3, shown as a performance hint.
export const GFX_OPTIONS = [
  { k: 'scale', g: 'Display', t: 'Render scale', kind: 'range', vals: list([...steps(30, 100, 5), 125, 150], pct), cost: 3, d: 'How many pixels the world is drawn with, compared with your screen. Lowering it is the quickest way to gain speed.' },
  { k: 'dynres', g: 'Display', t: 'Dynamic resolution', kind: 'toggle', vals: onOff, cost: 0, d: 'Gently lowers the resolution in busy scenes to hold your target frame rate, then raises it again when there is room.' },
  { k: 'target', g: 'Display', t: 'Target FPS', kind: 'range', vals: list([30, 40, 45, 50, 60, 75, 90, 120], v => v + ' FPS'), cost: 0, need: 'dynres', d: 'The frame rate dynamic resolution tries to hold. It never aims higher than your frame cap.' },
  { k: 'cap', g: 'Display', t: 'Frame cap', kind: 'choice', vals: [[30, '30 FPS'], [40, '40 FPS'], [60, '60 FPS'], [0, 'Uncapped']], cost: 0, d: 'Limits how many frames are drawn each second. A cap saves battery and keeps laptops cooler.' },
  { k: 'aa', g: 'Display', t: 'Anti-aliasing', kind: 'choice', vals: [['off', 'Off'], ['fxaa', 'FXAA'], ['msaa2', 'MSAA 2×'], ['msaa4', 'MSAA 4×']], cost: 2, d: 'Smooths jagged edges. FXAA is cheap and slightly soft; MSAA is cleaner and costs more.' },
  { k: 'shadows', g: 'Lighting', t: 'Shadows', kind: 'choice', vals: [['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], cost: 3, d: 'Sharpness and reach of the shadows cast by trees, buildings and Pokémon.' },
  { k: 'rays', g: 'Lighting', t: 'Light rays', kind: 'choice', vals: [['off', 'Off'], ['lite', 'Simple'], ['full', 'Volumetric']], cost: 2, d: 'Sunlight glowing through the air. Volumetric rays break into shafts between trees.' },
  { k: 'ao', g: 'Lighting', t: 'Ambient occlusion', kind: 'toggle', vals: onOff, cost: 2, d: 'Soft contact shading in corners and under objects.' },
  { k: 'bloom', g: 'Lighting', t: 'Bloom', kind: 'choice', vals: [['off', 'Off'], ['low', 'Low'], ['high', 'High']], cost: 1, d: 'The glow around bright lights, fire and attacks.' },
  { k: 'reflect', g: 'Lighting', t: 'Water reflections', kind: 'choice', vals: [['off', 'Off'], ['half', 'Reduced'], ['full', 'Full']], cost: 3, d: 'Mirrors the landscape in lakes and the sea. Reduced updates reflections less often.' },
  { k: 'foliage', g: 'World', t: 'Grass & foliage', kind: 'range', vals: list(steps(20, 120, 10), pct), cost: 3, d: 'Density of grass, flowers, ferns and bushes.' },
  { k: 'view', g: 'World', t: 'View distance', kind: 'range', vals: list(steps(50, 130, 10), pct), cost: 2, d: 'How far away trees, landmarks, Pokémon and people stay visible and detailed.' },
  { k: 'particles', g: 'World', t: 'Particles', kind: 'range', vals: list([25, 50, 75, 100], pct), cost: 1, d: 'Amount of sparks, smoke, rain, snow and drifting leaves.' },
  { k: 'mons', g: 'World', t: 'Visible Pokémon', kind: 'range', vals: list([4, 6, 8, 10, 12, 16, 20]), cost: 2, d: 'How many wild Pokémon roam around you at once. Your partner and opponents are always shown.' },
  { k: 'npcs', g: 'World', t: 'Visible people', kind: 'range', vals: list([4, 6, 8, 12, 16, 0], v => v ? String(v) : 'All'), cost: 1, d: 'How many townspeople and trainers are drawn at once. Anyone nearby or important to your journey stays visible.' },
];

const SHADOWS = {
  off: { map: 256, range: 0.6, bias: -0.0006, nbias: 0.1, radius: 1.5 },
  low: { map: 1024, range: 0.6, bias: -0.0006, nbias: 0.1, radius: 1.5 },
  medium: { map: 2048, range: 1, bias: -0.0004, nbias: 0.06, radius: 2.5 },
  high: { map: 4096, range: 1, bias: -0.0004, nbias: 0.06, radius: 2.5 },
};
const mix = (a, b, t) => a + (b - a) * t, lim = (v, a, b) => Math.max(a, Math.min(b, v));

// Turns a base preset plus individual options into the object World applies.
export function resolveGfx(base, o) {
  const B = GFX_PRESETS[base] || GFX_PRESETS.medium, D0 = B.o;
  const same = Object.keys(D0).every(k => k in COMMON && k !== 'scale' || o[k] === D0[k]);
  if (same && PRESETS[base]) return PRESETS[base];
  const S = SHADOWS[o.shadows] || SHADOWS.medium, f = o.foliage / 100, v = o.view / 100;
  const Q = {
    lodScale: v, rays: o.rays === 'full', ao: !!o.ao, reflect: o.reflect !== 'off', reflectHalf: o.reflect === 'half',
    shadowMap: S.map, shadowOff: o.shadows === 'off', shadow: S, ...B.budget, scale: o.scale ? o.scale / 100 : 0,
    msaa: o.aa === 'msaa4' ? 4 : o.aa === 'msaa2' ? 2 : 0, fxaa: o.aa === 'fxaa',
    bloom: o.bloom === 'off' ? 0 : o.bloom === 'low' ? 4 : 6, bloomLite: o.bloom === 'low', lite: o.rays === 'lite',
    // Low has always thinned only the ambient particles, so effects follow relative to that.
    particles: o.particles / 100, fxParticles: B.lite ? Math.min(1, o.particles / 50) : o.particles / 100, mons: o.mons, npcs: o.npcs, detail: null, tune: null, custom: true,
  };
  if (B.lite) {
    const L = PRESETS.low.detail;
    if (o.foliage === 60 && o.view === 60) Q.detail = L;
    else {
      const k = v / 0.6, t = lim((f - 0.6) / 0.4, -1, 1.5), u = lim((v - 0.6) / 0.4, -0.5, 1.5);
      Q.detail = { ...L, custom: true, shadowRange: S.range, shadowBias: S.bias, shadowNormalBias: S.nbias, shadowRadius: S.radius, particles: Q.particles,
        grass: f, grassRange: lim(0.8 * k, 0.6, 1.25), tallGrass: Math.min(1, f), tallRange: lim(0.65 * k, 0.5, 1), flowers: f,
        scatterKeep: lim(f / 1.2, 0.15, 1), scatterScale: lim(0.65 * k, 0.5, 1),
        treeNear: Math.round(50 * k), treeMid: Math.round(170 * k), treeFar: Math.round(Math.min(1400, 900 * k)), treeThin: lim(mix(0.7, 1, t), 0.4, 1), treeThinFrom: Math.round(300 * k),
        smallNear: lim(0.55 * k, 0.4, 1), smallKeep: lim(mix(0.65, 1, t), 0.3, 1), rockNear: Math.round(50 * k), rockFar: Math.round(380 * k),
        terrainMid: Math.round(160 * k), landmark: lim(v, 0.5, 1), landmarkMin: Math.round(300 * Math.min(1.5, k)), landmarkShadow: Math.round(mix(90, 130, lim(u, 0, 1))) };
    }
  } else if (o.foliage !== D0.foliage || o.view !== D0.view) {
    // Medium and High share the same scenery distances, so custom distances move relative to the preset they started from.
    Q.tune = { foliage: f, view: lim(o.view / D0.view, 0.5, 1.5) };
  }
  return Q;
}

const TIERS = ['low', 'medium', 'high'];

function gpuString(renderer) {
  let gl = null, temp = false, maxTex = 0, gpu = '';
  try {
    gl = renderer?.getContext ? renderer.getContext() : renderer?.getParameter ? renderer : null;
    if (!gl && typeof document !== 'undefined') { gl = document.createElement('canvas').getContext('webgl2'); temp = !!gl; if (!gl) return { gpu: '', none: true, maxTex: 0 }; }
    if (gl) {
      gpu = String(gl.getParameter(gl.RENDERER) || '');
      // Firefox puts the real name in RENDERER and warns when the extension is requested.
      const e = !gpu || /^(webkit webgl|mozilla|webgl)$/i.test(gpu) ? gl.getExtension('WEBGL_debug_renderer_info') : null;
      if (e) gpu = String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL) || gpu);
      maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0;
      if (temp) gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {}
  return { gpu, maxTex, none: false };
}

// Returns a tier 0..2 for a GPU name, or -1 when the name says nothing useful.
export function gpuTier(name) {
  const g = String(name || '').toLowerCase().replace(/\((r|tm)\)/g, '').replace(/\s+/g, ' ');
  let m;
  if (!g) return -1;
  if (/swiftshader|llvmpipe|softpipe|lavapipe|software|basic render|warp|mesa offscreen|virgl|svga3d|vmware/.test(g)) return 0;

  // Apple silicon
  if ((m = g.match(/apple m(\d+)( pro| max| ultra)?/))) return m[2] ? 2 : +m[1] >= 3 ? 2 : 1;
  if (/apple a\d+/.test(g)) return 0;
  if (/apple gpu/.test(g)) return -1; // Safari masks the model

  // NVIDIA
  if (/rtx|titan|quadro rtx|nvidia (a|l|h)\d{2,3}\b|tesla/.test(g)) {
    if (/rtx a(200|400|500|1000)\b|rtx (200|500|1000) ada/.test(g)) return 1;
    if (/rtx 2050|rtx 3050/.test(g) && /laptop|mobile|max-q|2050/.test(g)) return 1;
    return 2;
  }
  if ((m = g.match(/gtx ?(\d{3,4})/))) { const n = +m[1]; if (n >= 1660 || n >= 1070 && n < 1100) return n === 1660 && /laptop|max-q/.test(g) ? 1 : 2; if (n >= 1050 || n >= 970 && n < 1000) return 1; return 0; }
  if (/geforce (mx|gt)\b|geforce mx|geforce \d{3}m|nvs|quadro [kmp]\d{3}\b/.test(g)) return 0;
  if (/quadro/.test(g)) return 1;
  if (/nvidia|geforce/.test(g)) return 1;

  // AMD
  if ((m = g.match(/rx ?(\d{3,4})/))) {
    const n = +m[1];
    if (n >= 9000) return 2;
    if (n >= 7000) return n >= 7600 ? 2 : 1;
    if (n >= 6000) return n >= 6600 ? 2 : 1;
    if (n >= 5000) return n >= 5700 ? 2 : n >= 5500 ? 1 : 0;
    return n >= 470 ? 1 : 0;
  }
  if (/radeon pro w[67]|radeon pro vii|radeon vii/.test(g)) return 2;
  if (/radeon pro/.test(g)) return /pro 5[5-9]00|pro 6|pro w5|pro vega/.test(g) ? 1 : 0;
  if ((m = g.match(/radeon (\d{3,4})([ms])\b/))) { const n = +m[1]; return m[2] === 's' ? 2 : n >= 680 ? 1 : 0; }
  if (/vega (56|64)|radeon rx vega/.test(g)) return 1;
  if (/radeon|amd/.test(g)) return /vega|graphics|radeon r[2-7]|radeon hd|renoir|cezanne|lucienne|barcelo|picasso|raven|mendocino|vangogh|custom gpu/.test(g) ? (/vangogh|custom gpu/.test(g) ? 1 : 0) : 1;

  // Intel
  if (/arc/.test(g) && /intel|arc [ab]\d|arc pro/.test(g)) return /arc (pro )?[ab][5-9]\d\d/.test(g) ? 2 : 1;
  if (/intel|iris|uhd graphics|hd graphics/.test(g)) return 0;

  // Mobile and ARM
  if ((m = g.match(/adreno[^\d]*(\d{3})/))) return +m[1] >= 730 ? 1 : 0;
  if (/adreno x1|snapdragon|qualcomm/.test(g)) return 1;
  if (/immortalis|xclipse/.test(g)) return 1;
  if (/mali|adreno|powervr|videocore|tegra|vivante|apple/.test(g)) return 0;
  return -1;
}

// Safari hides the GPU model and caps the core count, so time a short shader workload instead.
// Returns milliseconds per 1024x1024 pass (about 0.3 on an M3 Ultra), or -1 if unavailable.
let probed;
export function probeGpu() {
  if (probed !== undefined) return probed;
  probed = -1; let gl = null;
  try {
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    gl = c.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'high-performance' }); if (!gl) return probed;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0); }'));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; uniform float u; out vec4 o; void main(){ vec4 a = vec4(gl_FragCoord.xy * 0.001, u, 1.0); for (int i = 0; i < 128; i++) { a = a.yzwx * vec4(0.99, 1.01, 0.98, 1.02) + a.wzyx * 0.013; a.xy = sin(a.xy + a.zw); } o = a * 0.1; }'));
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return probed;
    gl.useProgram(p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    const u = gl.getUniformLocation(p, 'u'), px = new Uint8Array(4);
    const run = n => { const t = performance.now(); for (let i = 0; i < n; i++) { gl.uniform1f(u, i * 0.1); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    run(1);
    let n = 2, t = run(n);
    while (t < 12 && n < 128) { n *= 2; t = run(n); }
    if (t < 40) t = Math.min(t, run(n));
    probed = t / n;
  } catch {} finally { try { gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch {} }
  return probed;
}

// Picks 'high' | 'medium' | 'low' for this device. `env` overrides the detected values (for tests).
export function detectQuality(renderer, env = {}) {
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const scr = typeof screen !== 'undefined' ? screen : {};
  const info = env.gpu !== undefined ? { gpu: env.gpu, maxTex: env.maxTex || 0 } : gpuString(renderer);
  if (info.none) return 'low';
  const cores = env.cores ?? nav.hardwareConcurrency ?? 0;
  const mem = env.memory ?? nav.deviceMemory ?? 0; // GB, Chromium only (capped)
  const ua = env.ua ?? nav.userAgent ?? '';
  const dpr = env.dpr ?? (typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1) ?? 1;
  const sw = env.width ?? scr.width ?? 1920, sh = env.height ?? scr.height ?? 1080;
  const touch = env.touch ?? nav.maxTouchPoints ?? 0;
  const mobile = /android|iphone|ipad|ipod|mobile/i.test(ua) || (/macintosh/i.test(ua) && touch > 1);
  const g = String(info.gpu || '').toLowerCase();

  let tier = gpuTier(g);
  // Firefox reports a sanitised family name ("Apple M1, or similar", "GeForce GTX 980, or similar").
  const bucketed = /, or similar/.test(g);
  if (bucketed && tier >= 0 && !/swiftshader|llvmpipe|software|basic render/.test(g)) {
    if (/apple m/.test(g)) tier = cores >= 12 ? 2 : 1;
    else if (tier === 0 && /gtx|radeon r9|radeon hd 8|intel.*(iris|arc)/.test(g) && cores >= 8) tier = 1;
  }
  const known = tier >= 0;
  if (known && tier === 0) return 'low';
  if (info.maxTex && info.maxTex < 8192) return 'low';

  if (!known) {
    if (mobile) return /ipad|macintosh/i.test(ua) && cores >= 8 && Math.min(sw, sh) >= 800 ? 'medium' : 'low';
    // Masked GPU (Safari, privacy modes): infer from the rest of the machine.
    const masked = /apple gpu/.test(g) || /macintosh/i.test(ua);
    tier = cores >= 12 ? 2 : cores >= 6 || (masked && cores >= 4) ? 1 : cores ? 0 : 1;
    if (masked && cores >= 10) tier = 2;
    else if (masked && cores >= 8) { const ms = env.probe ?? (env.gpu === undefined ? probeGpu() : -1); if (ms >= 0 && ms < 1.0) tier = 2; }
    if (mem && mem <= 4) tier = Math.min(tier, cores >= 8 ? 1 : 0);
  } else {
    if (mobile) tier = Math.min(tier, 1);
    // A strong GPU carries weak-ish CPUs; only clearly starved machines drop a tier.
    const strong = /ultra|max|rtx ?[2-9]0[789]0|rx ?[6-9][89]\d0/.test(g);
    if (!strong) {
      if ((cores && cores <= 2) || (mem && mem <= 2)) tier = 0;
      else if ((cores && cores <= 4) || (mem && mem <= 4)) tier -= 1;
    }
  }
  // Very large desktop canvases cost fill rate; internal resolution is capped, so this only nudges borderline GPUs.
  const px = sw * sh * Math.min(dpr, 2) ** 2;
  if (!known && tier === 2 && px > 12e6 && cores < 16) tier = 1;
  if (tier === 1 && px > 8e6 && cores && cores < 8 && !mobile) tier = 0;
  if (Math.max(sw, sh) < 700 && !known) tier = Math.min(tier, 0);
  return TIERS[Math.max(0, Math.min(2, tier))];
}
