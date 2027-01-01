// Per-region art direction: atmosphere for the home valley and a shared colour grade for every region.
import * as THREE from 'three';
import { lerp, smooth, clamp } from './util.js';

const C = (r, g, b) => new THREE.Color(r, g, b);
// Same shape as the frontier ATMO table in world.js.
export const VALLEY_ATMO = {
  meadow: { fog: C(0.64, 0.72, 0.74), hor: C(0.70, 0.76, 0.78), top: C(0.34, 0.56, 1.0), amb: C(1.03, 1.02, 0.98), sun: C(1.03, 1.0, 0.94), si: 1.0, amt: 0.2, dens: 1.12, mist: 0.02, cover: 0.32 },
  forest: { fog: C(0.56, 0.68, 0.60), hor: C(0.62, 0.72, 0.66), top: C(0.42, 0.6, 0.8), amb: C(1.12, 1.16, 1.08), sun: C(1.04, 1.0, 0.86), si: 1.08, amt: 0.35, dens: 1.1, mist: 0.08, cover: 0.36 },
  foothills: { fog: C(0.80, 0.68, 0.56), hor: C(0.86, 0.74, 0.62), top: C(0.42, 0.56, 0.9), amb: C(1.08, 1.0, 0.94), sun: C(1.06, 0.97, 0.86), si: 1.0, amt: 0.25, dens: 1.2, mist: 0.03, cover: 0.32 },
  lake: { fog: C(0.62, 0.74, 0.76), hor: C(0.68, 0.78, 0.80), top: C(0.36, 0.58, 0.95), amb: C(1.0, 1.04, 1.02), sun: C(1.02, 1.0, 0.95), si: 1.0, amt: 0.2, dens: 1.15, mist: 0.06, cover: 0.33 },
  peak: { fog: C(0.64, 0.70, 0.80), hor: C(0.68, 0.74, 0.84), top: C(0.34, 0.54, 1.0), amb: C(1.0, 1.02, 1.06), sun: C(1.02, 1.0, 0.96), si: 1.0, amt: 0.2, dens: 1.1, mist: 0, cover: 0.32 },
};

// sat, green tame, contrast, lift | shadow tint | highlight tint | haze
const G = (sat, tame, con, lift, sh, hi, haze) => ({ k: [sat, tame, con, lift], sh, hi, haze });
export const GRADES = {
  meadow: G(0.97, 0.10, 0.40, 0.003, [0.96, 1.0, 1.06], [1.03, 1.01, 0.96], 0.08),
  forest: G(0.97, 0.10, 0.36, 0.006, [0.95, 1.03, 1.06], [1.05, 1.02, 0.94], 0.13),
  foothills: G(0.97, 0.10, 0.40, 0.003, [0.98, 0.98, 1.05], [1.04, 1.0, 0.95], 0.09),
  lake: G(0.97, 0.10, 0.40, 0.003, [0.95, 1.01, 1.06], [1.02, 1.01, 0.97], 0.09),
  peak: G(0.98, 0.08, 0.40, 0.002, [0.97, 1.0, 1.05], [1.02, 1.0, 0.98], 0.05),
  swamp: G(1.0, 0.0, 0.40, 0.0, [1, 1, 1], [1, 1, 1], 0.0),
  snow: G(0.98, 0.06, 0.40, 0.003, [0.95, 1.0, 1.08], [1.02, 1.0, 0.98], 0.08),
  volcano: G(0.98, 0.06, 0.40, 0.004, [1.0, 0.98, 1.04], [1.04, 1.0, 0.95], 0.08),
  canyon: G(0.97, 0.10, 0.40, 0.003, [0.98, 0.98, 1.06], [1.03, 1.0, 0.96], 0.10),
  coast: G(0.97, 0.10, 0.40, 0.003, [0.95, 1.01, 1.06], [1.03, 1.01, 0.96], 0.08),
  grave: G(0.99, 0.05, 0.40, 0.003, [0.98, 0.99, 1.05], [1.01, 1.0, 1.0], 0.05),
};

export class Look {
  constructor() { this.v = { meadow: 1, forest: 0, foothills: 0, lake: 0, peak: 0 }; this.groundY = 0; }
  // k: smoothing factor (1 snaps)
  valley(k, { forest, foot, lake, alt, ground }) {
    const peak = smooth(70, 130, alt), rest = 1 - peak;
    const f = clamp(forest) * rest, h = clamp(foot * 1.3) * (rest - f), l = clamp(lake) * Math.max(0, rest - f - h), m = Math.max(0, rest - f - h - l);
    const t = { meadow: m, forest: f, foothills: h, lake: l, peak };
    for (const n in t) this.v[n] = lerp(this.v[n], t[n], k);
    this.groundY = lerp(this.groundY, ground, k);
  }
  apply(post, bw, night, air) {
    const g = post.grade; let tot = 0; for (const b in bw) tot += bw[b]; const vw = 1 - Math.min(1, tot), bs = tot > 1 ? 1 / tot : 1;
    const acc = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const add = (G_, w) => { if (w < 1e-3) return; for (let i = 0; i < 4; i++) acc[i] += G_.k[i] * w; for (let i = 0; i < 3; i++) { acc[4 + i] += G_.sh[i] * w; acc[7 + i] += G_.hi[i] * w; } acc[10] += G_.haze * w; };
    for (const n in this.v) add(GRADES[n], this.v[n] * vw);
    for (const b in bw) add(GRADES[b], bw[b] * bs);
    const d = 1 - night * 0.7;
    g.k.set(lerp(1, acc[0], d), acc[1] * d, acc[2], acc[3] * d);
    g.shadow.setRGB(lerp(1, acc[4], d), lerp(1, acc[5], d), lerp(1, acc[6], d)); g.high.setRGB(lerp(1, acc[7], d), lerp(1, acc[8], d), lerp(1, acc[9], d));
    return { haze: acc[10] * (1 - air * 0.8), vw };
  }
}

// Pulls oversaturated foliage tints toward the marsh's grounded olive range. Returns a new [r,g,b].
export function gradeLeaf(c, x = 0, z = 0, k = 1) {
  let [r, g, b] = c; const l = r * 0.3 + g * 0.59 + b * 0.11;
  const v = Math.sin(x * 0.021 + z * 0.013) * 0.5 + Math.sin(x * 0.047 - z * 0.039 + 2) * 0.5; // regional drift
  let o;
  if (g > r * 1.15 && g > b) { // greens -> olive / sage
    const s = 0.74; o = [lerp(l, r, s) + l * 0.12, lerp(l, g, s), lerp(l, b, s) + l * 0.03];
    o = [o[0] * (1 + v * 0.12), o[1] * (1 + v * 0.03), o[2] * (1 - v * 0.1)];
    const m = 1.0 / Math.max(1e-3, (o[0] * 0.3 + o[1] * 0.59 + o[2] * 0.11) / Math.max(l, 1e-3)); o = o.map(q => q * m);
  } else if (r > g * 1.2 && b < g) { // autumn -> ochre / russet
    o = [lerp(l, r, 0.82) * 0.95, lerp(l, g, 0.82) * 0.95, lerp(l, b, 0.82) * 0.95 + 0.005];
  } else if (r > g && b > g * 0.9 && r > 0.6) { // blossom -> softer
    o = [lerp(l, r, 0.85) * 0.96, lerp(l, g, 0.85) * 0.96, lerp(l, b, 0.85) * 0.95];
  } else o = [lerp(l, r, 0.85), lerp(l, g, 0.85), lerp(l, b, 0.85)];
  return [lerp(r, o[0], k), lerp(g, o[1], k), lerp(b, o[2], k)];
}
