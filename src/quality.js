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
