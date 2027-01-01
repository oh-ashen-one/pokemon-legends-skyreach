// Procedurally painted atlas of ground-cover plants. Greyscale cells are tinted per instance.
import * as THREE from 'three';
import { rng } from './util.js';

export const GRID = 6; const S = 2048, C = Math.floor(S / GRID);
const TAU = Math.PI * 2;
const rgb = (c, k = 1, a = 1) => `rgba(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0},${a})`;
const GREY = [205, 205, 200], STEM = [100, 128, 60], STEM2 = [84, 114, 56];

export const CELLS = {};
const painters = [];
const def = (name, fn, bleed = STEM) => { CELLS[name] = painters.length; painters.push({ fn, bleed }); };

// ---- primitives (cell space 0..1 mapped by caller through K) ----
function kit(g, r) {
  const K = {
    r, g,
    R: (a, b) => a + (b - a) * r(),
    // curved tapered blade from (x,y) heading angle `a` (0 = up), bending by `bend`
    blade(x, y, len, a, bend, w, c0, c1, n = 8) {
      let px = x, py = y; const L = [], Rr = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, an = a + bend * t * t, ww = w * (1 - t * 0.95) * (t < 0.15 ? 0.8 + t * 1.3 : 1);
        const nx = Math.cos(an), ny = Math.sin(an);
        L.push([px - nx * ww, py - ny * ww]); Rr.push([px + nx * ww, py + ny * ww]);
        px += Math.sin(an) * len / n; py -= Math.cos(an) * len / n;
      }
      const gr = g.createLinearGradient(x, y, px, py); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr;
      g.beginPath(); g.moveTo(...L[0]); for (const p of L) g.lineTo(...p); for (let i = n; i >= 0; i--) g.lineTo(...Rr[i]); g.fill();
      return [px, py, a + bend];
    },
    stem(x, y, tx, ty, w, c) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (tx - x) * 0.3, (y + ty) / 2, tx, ty); g.stroke(); },
    ell(x, y, rx, ry, rot, c) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), rot, 0, TAU); g.fill(); },
    leaf(x, y, len, a, w, c0, c1, vein) {
      g.save(); g.translate(x, y); g.rotate(a);
      const gr = g.createLinearGradient(0, 0, 0, -len); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(w * 1.3, -len * 0.25, w, -len * 0.75, 0, -len); g.bezierCurveTo(-w, -len * 0.75, -w * 1.3, -len * 0.25, 0, 0); g.fill();
      if (vein) { g.strokeStyle = vein; g.lineWidth = Math.max(1, len * 0.025); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.9); g.stroke(); }
      g.restore();
    },
    // flower head seen at an angle
    head(x, y, rad, n, col, mid, { tilt = 0.7, pw = 0.35, rot = 0, mr = 0.3 } = {}) {
      g.save(); g.translate(x, y); g.rotate(rot); g.scale(1, tilt);
      const o = r() * TAU;
      for (let i = 0; i < n; i++) {
        const a = o + i / n * TAU; g.save(); g.rotate(a);
        const gr = g.createLinearGradient(0, 0, rad, 0); gr.addColorStop(0, rgb(col, 0.72)); gr.addColorStop(0.6, rgb(col, 1)); gr.addColorStop(1, rgb(col, 1.08));
        g.fillStyle = gr; g.beginPath(); g.ellipse(rad * 0.55, 0, rad * 0.5, rad * pw, 0, 0, TAU); g.fill(); g.restore();
      }
      if (mid) { K.ell(0, 0, rad * mr, rad * mr, 0, rgb(mid, 0.8)); K.ell(-rad * 0.05, -rad * 0.06, rad * mr * 0.7, rad * mr * 0.7, 0, rgb(mid, 1.1)); }
      g.restore();
    },
    base(n, h, spread, c = STEM, w = 5) {
      for (let i = 0; i < n; i++) { const u = r() * 2 - 1, k = K.R(0.75, 1.15); K.blade(C / 2 + u * spread * 0.5, C - 2, h * K.R(0.5, 1), u * 0.5, u * 0.7 + K.R(-0.2, 0.2), w * K.R(0.7, 1.3), rgb(c, 0.8 * k), rgb(c, 1.2 * k)); }
    },
    leafy(n, h, spread, c = STEM2) {
      for (let i = 0; i < n; i++) { const u = r() * 2 - 1, k = K.R(0.75, 1.2); K.leaf(C / 2 + u * spread * 0.4, C - K.R(0, h * 0.4), h * K.R(0.5, 0.9), u * 1.1, h * 0.16, rgb(c, 0.8 * k), rgb(c, 1.25 * k)); }
    },
    // a clump of flowering stems; draw(x,y,s) paints each head
    clump(n, h0, h1, spread, draw, { stem = STEM, sw = 5, leaves = 14 } = {}) {
      K.base(leaves, C * 0.45, spread, stem, 5); K.leafy(leaves >> 1, C * 0.22, spread, stem);
      const hs = []; for (let i = 0; i < n; i++) { const u = (i + r()) / n * 2 - 1; hs.push([C / 2 + u * spread, C - K.R(h0, h1) * (1 - Math.abs(u) * 0.25), K.R(0.8, 1.15)]); }
      hs.sort((a, b) => a[1] - b[1]);
      for (const [x, y, s] of hs) { const bx = C / 2 + (x - C / 2) * 0.35; K.stem(bx, C - 2, x, y, sw, rgb(stem, K.R(0.8, 1.05))); if (r() < 0.7) K.leaf(bx + (x - bx) * 0.5, C - (C - y) * 0.45, 34, (r() < 0.5 ? -1 : 1) * 0.8, 7, rgb(stem, 0.7), rgb(stem, 1.1)); draw(x, y, s); }
    },
  };
  return K;
}
const gy = k => rgb(GREY, k);
const limb = (K, x, y, ex, ey, w, c) => { K.g.strokeStyle = c; K.g.lineWidth = w; K.g.lineCap = 'round'; K.g.beginPath(); K.g.moveTo(x, y); K.g.lineTo(ex, ey); K.g.stroke(); };

// ---------- tintable ----------
def('tuft', K => { for (let i = 0; i < 46; i++) { const u = K.R(-1, 1), k = K.R(0.7, 1.2); K.blade(C / 2 + u * 30, C - 2, C * K.R(0.45, 0.92) * (1 - Math.abs(u) * 0.3), u * 0.35, u * 0.9 + K.R(-0.2, 0.2), K.R(4, 7), gy(0.72 * k), gy(1.12 * k)); } }, GREY);
def('oats', K => {
  for (let i = 0; i < 22; i++) { const u = K.R(-1, 1), k = K.R(0.7, 1.1); K.blade(C / 2 + u * 26, C - 2, C * K.R(0.3, 0.6), u * 0.4, u * 0.9, 5, gy(0.72 * k), gy(1.0 * k)); }
  for (let i = 0; i < 9; i++) {
    const u = K.R(-1, 1), k = K.R(0.85, 1.05); const [x, y, a] = K.blade(C / 2 + u * 20, C - 2, C * K.R(0.6, 0.82), u * 0.3, u * 0.5, 3.6, gy(0.75), gy(1.1));
    for (let j = 0; j < 8; j++) { const d = j * 7, sx = x - Math.sin(a) * d, sy = y + Math.cos(a) * d, s = j % 2 ? 1 : -1; K.ell(sx + s * 4, sy + 3, 3.4, 7, a + s * 0.5, gy(1.15 * k)); }
  }
}, GREY);
def('plume', K => {
  for (let i = 0; i < 18; i++) { const u = K.R(-1, 1), k = K.R(0.7, 1.1); K.blade(C / 2 + u * 24, C - 2, C * K.R(0.35, 0.65), u * 0.4, u * 1.0, 5, gy(0.7 * k), gy(0.95 * k)); }
  for (let i = 0; i < 6; i++) {
    const u = K.R(-1, 1); const [x, y, a] = K.blade(C / 2 + u * 16, C - 2, C * K.R(0.62, 0.8), u * 0.25, u * 0.35, 3.8, gy(0.75), gy(1));
    for (let j = 0; j < 40; j++) { const d = K.R(-20, 60), s = K.R(-1, 1); const sx = x - Math.sin(a) * d, sy = y + Math.cos(a) * d; K.blade(sx, sy, K.R(14, 26), a + s * 0.7, s * 0.3, 3, gy(1.0), gy(1.2), 3); }
  }
}, GREY);
def('fern', K => {
  K.stem(C / 2, C - 2, C / 2, 10, 5, gy(0.7));
  for (let i = 0; i < 15; i++) { const t = i / 15, y = C - 30 - t * (C - 50), len = Math.sin(Math.min(1, t * 1.1 + 0.18) * 3.05) * C * 0.4 + 10;
    for (const s of [-1, 1]) { const k = 0.7 + t * 0.45; K.leaf(C / 2, y, len, s * (1.2 - t * 0.5), 9 + len * 0.05, gy(k * 0.8), gy(k * 1.1), gy(k * 0.7)); } }
}, GREY);
def('leaf', K => {
  const g = K.g; K.stem(C / 2, C, C / 2, C * 0.8, 10, gy(0.6));
  g.save(); g.translate(C / 2, C * 0.86);
  for (const s of [-1, 1]) { const gr = g.createLinearGradient(0, 0, s * 110, 0); gr.addColorStop(0, gy(s < 0 ? 0.95 : 0.75)); gr.addColorStop(1, gy(s < 0 ? 1.15 : 0.95)); g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * 150, -30, s * 130, -200, 0, -C * 0.83); g.closePath(); g.fill(); }
  g.strokeStyle = gy(1.25); g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -C * 0.78); g.stroke(); g.lineWidth = 2.5; g.strokeStyle = gy(1.15);
  for (let i = 1; i < 8; i++) for (const s of [-1, 1]) { const y = -i * 32, w = 85 * Math.sin(i / 8.5 * 3.14); g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(s * w * 0.5, y - 10, s * w, y - 40); g.stroke(); }
  g.restore();
}, GREY);
def('spike', K => { // stiff sword leaf
  const g = K.g; for (const s of [-1, 1]) { g.fillStyle = gy(s < 0 ? 1.1 : 0.8); g.beginPath(); g.moveTo(C / 2, C); g.lineTo(C / 2 + s * 60, C); g.quadraticCurveTo(C / 2 + s * 70, C * 0.45, C / 2, 6); g.closePath(); g.fill(); }
  g.strokeStyle = gy(1.25); g.lineWidth = 6; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(C / 2 + s * 56, C); g.quadraticCurveTo(C / 2 + s * 66, C * 0.45, C / 2, 10); g.stroke(); }
}, GREY);
def('clover', K => {
  for (let i = 0; i < 60; i++) {
    const a = K.R(0, TAU), d = Math.sqrt(K.r()) * C * 0.38, x = C / 2 + Math.cos(a) * d, y = C / 2 + Math.sin(a) * d, s = K.R(14, 22), k = 0.65 + i / 60 * 0.55, o = K.R(0, TAU);
    for (let j = 0; j < 3; j++) { const b = o + j * 2.094; K.ell(x + Math.cos(b) * s * 0.8, y + Math.sin(b) * s * 0.8, s * 0.85, s * 0.75, b, gy(k)); K.ell(x + Math.cos(b) * s * 0.8, y + Math.sin(b) * s * 0.8, s * 0.35, s * 0.3, b, gy(k * 1.18)); }
  }
}, GREY);
def('weeds', K => { for (let i = 0; i < 34; i++) { const u = K.R(-1, 1), k = K.R(0.7, 1.2); K.leaf(C / 2 + u * 70, C - K.R(0, 60), K.R(90, 190) * (1 - Math.abs(u) * 0.3), u * 1.0 + K.R(-0.2, 0.2), K.R(16, 28), gy(0.7 * k), gy(1.1 * k), gy(0.8 * k)); } }, GREY);
def('scrub', K => {
  const tips = []; const br = (x, y, a, len, w, d) => { const ex = x + Math.sin(a) * len, ey = y - Math.cos(a) * len; limb(K, x, y, ex, ey, w, gy(0.6));
    if (d > 0) for (let i = 0; i < 3; i++) { const f = 1 - i * 0.25; br(x + (ex - x) * f, y + (ey - y) * f, a + K.R(-0.7, 0.7), len * 0.65, w * 0.65, d - 1); } else tips.push([ex, ey]); };
  for (let i = 0; i < 7; i++) br(C / 2 + K.R(-15, 15), C - 2, (i / 6 - 0.5) * 1.6, C * 0.27, 9, 2);
  tips.sort((a, b) => b[1] - a[1]); for (const [ex, ey] of tips) for (let i = 0; i < 12; i++) K.ell(ex + K.R(-16, 16), ey + K.R(-12, 16), 7, 5, K.R(0, 3), gy(0.7 + (1 - ey / C) * 0.5 + K.R(-0.1, 0.15)));
}, GREY);
def('sprig', K => { // rounded leafy shrublet
  for (let i = 0; i < 9; i++) K.stem(C / 2, C, C / 2 + (i - 4) * 28, C * 0.4, 5, gy(0.5));
  for (let i = 0; i < 230; i++) { const a = K.R(Math.PI * 1.05, Math.PI * 1.95), d = Math.sqrt(K.r()); const x = C / 2 + Math.cos(a) * d * C * 0.4, y = C * 0.86 + Math.sin(a) * d * C * 0.62 - K.R(0, 20); const k = 0.55 + (1 - y / C) * 0.7 + K.R(-0.1, 0.15) + (i / 230) * 0.15;
    K.leaf(x, y, K.R(26, 40), a + Math.PI / 2 + K.R(-0.8, 0.8), 10, gy(k * 0.8), gy(k * 1.1)); }
}, GREY);
def('twigs', K => {
  const br = (x, y, a, len, w, d) => { const ex = x + Math.sin(a) * len, ey = y - Math.cos(a) * len; limb(K, x, y, ex, ey, w, gy(1.1 - d * 0.15)); if (d > 0) for (let i = 0; i < 3; i++) { const f = 1 - i * 0.3; br(x + (ex - x) * f, y + (ey - y) * f, a + K.R(-0.65, 0.65), len * 0.68, w * 0.68, d - 1); } };
  for (let i = 0; i < 5; i++) br(C / 2 + K.R(-20, 20), C - 2, (i / 4 - 0.5) * 1.1, C * 0.27, 11, 3);
}, GREY);
def('sedge', K => { for (let i = 0; i < 30; i++) { const u = K.R(-1, 1), k = K.R(0.7, 1.2); K.blade(C / 2 + u * 40, C - 2, C * K.R(0.6, 0.97), u * 0.18, u * 0.45 + K.R(-0.1, 0.1), K.R(4, 7), gy(0.68 * k), gy(1.12 * k)); } }, GREY);

// ---------- full colour ----------
const jit = (K, c, a = 0.1) => { const k = K.R(1 - a, 1 + a); return c.map(v => v * k); };
def('daisy', K => K.clump(14, C * 0.4, C * 0.85, C * 0.38, (x, y, s) => K.head(x, y, 21 * s, 13, jit(K, [245, 242, 232], 0.05), [235, 175, 30], { pw: 0.13, tilt: K.R(0.55, 0.9), rot: K.R(-0.4, 0.4) })));
def('buttercup', K => K.clump(16, C * 0.35, C * 0.82, C * 0.38, (x, y, s) => K.head(x, y, 15 * s, 5, jit(K, [240, 195, 50]), [200, 140, 20], { pw: 0.45, tilt: K.R(0.6, 0.95), rot: K.R(-0.4, 0.4) })));
def('poppy', K => K.clump(8, C * 0.45, C * 0.85, C * 0.36, (x, y, s) => K.head(x, y, 25 * s, 5, jit(K, [215, 50, 30]), [40, 30, 35], { pw: 0.6, tilt: K.R(0.55, 0.8), rot: K.R(-0.4, 0.4), mr: 0.22 })));
const lupine = (col, col2) => K => {
  K.leafy(16, C * 0.3, C * 0.4);
  const xs = [-0.7, 0.6, -0.25, 0.2, 0.9, -0.95, 0];
  xs.forEach((u, i) => { const x = C / 2 + u * C * 0.36, top = C * (0.08 + Math.abs(u) * 0.3 + K.R(0, 0.12)); K.stem(C / 2 + u * 30, C, x, top + 20, 5, rgb(STEM));
    const len = C * 0.42; for (let j = 0; j < 46; j++) { const t = j / 46, w = 17 * (1 - t * 0.75), y = top + len * (1 - t), o = K.R(-1, 1) * w; const c = t > 0.75 ? col2 : col; K.ell(x + o - u * 8 * (1 - t), y, 7 * (1 - t * 0.4), 6 * (1 - t * 0.4), 0, rgb(c, 0.7 + (o / w * 0.5 + 0.5) * 0.2 + K.R(0, 0.25))); } });
};
def('lupine', lupine([125, 105, 190], [170, 155, 210]));
def('lupinr', lupine([215, 120, 165], [240, 190, 205]));
def('parsley', K => K.clump(7, C * 0.55, C * 0.88, C * 0.36, (x, y, s) => {
  for (let i = 0; i < 9; i++) { const u = i / 8 * 2 - 1, ex = x + u * 30 * s, ey = y - 22 * s + Math.abs(u) * 10; K.stem(x, y + 6, ex, ey, 1.8, rgb(STEM)); for (let j = 0; j < 7; j++) K.ell(ex + K.R(-8, 8), ey + K.R(-4, 4), 4, 3.4, 0, rgb([242, 240, 225], K.R(0.82, 1.05))); }
}, { sw: 4 }));
def('cornflower', K => K.clump(14, C * 0.4, C * 0.85, C * 0.38, (x, y, s) => K.head(x, y, 17 * s, 9, jit(K, [85, 115, 220]), [70, 50, 130], { pw: 0.25, tilt: K.R(0.6, 0.9), rot: K.R(-0.4, 0.4) })));
def('cloverfl', K => {
  for (let i = 0; i < 60; i++) { const u = K.R(-1, 1), x = C / 2 + u * C * 0.42, y = C - K.R(8, 110) * (1 - Math.abs(u) * 0.5), k = 0.6 + (C - y) / 200; K.stem(x, C, x, y, 3, rgb(STEM2)); for (let j = -1; j <= 1; j++) K.ell(x + j * 11, y - (j ? 0 : 5), 10, 7, j * 0.4, rgb([70, 120, 60], k * K.R(0.85, 1.15))); }
  for (let i = 0; i < 12; i++) { const u = K.R(-1, 1), x = C / 2 + u * C * 0.38, y = C - K.R(110, 190) * (1 - Math.abs(u) * 0.4), c = i % 3 ? [240, 232, 225] : [215, 120, 160]; K.stem(x, C, x, y, 3, rgb(STEM)); for (let j = 0; j < 14; j++) K.ell(x + K.R(-9, 9), y + K.R(-9, 8), 5, 5, 0, rgb(c, K.R(0.75, 1.05))); }
});
def('bluebell', K => { K.base(18, C * 0.5, C * 0.3, STEM, 6);
  for (let i = 0; i < 8; i++) { const u = K.R(-1, 1), s = u < 0 ? -1 : 1; const [x, y, a] = K.blade(C / 2 + u * 50, C - 2, C * K.R(0.55, 0.8), u * 0.3, s * 1.3, 3, rgb(STEM, 0.7), rgb(STEM));
    for (let j = 0; j < 6; j++) { const bx = x - Math.sin(a) * j * 11 - s * j * 3, by = y + Math.cos(a) * j * 11 + j * j * 1.5 + 8; const c = jit(K, [105, 110, 215], 0.15); K.ell(bx, by, 6.5, 10, 0, rgb(c, 0.9)); K.ell(bx, by + 8, 8, 3.5, 0, rgb(c, 1.15)); } } });
def('heather', K => { const st = [85, 90, 55];
  for (let i = 0; i < 60; i++) { const u = K.R(-1, 1); const h = C * K.R(0.4, 0.8) * (1 - Math.abs(u) * 0.45); const x0 = C / 2 + u * 60; const [x, y, a] = K.blade(x0, C - 2, h, u * 0.6, u * 0.2, 4, rgb(st, 0.6), rgb(st, 1.1), 5);
    for (let j = 0; j < 9; j++) { const d = j * 8; K.ell(x - Math.sin(a) * d + K.R(-6, 6), y + Math.cos(a) * d, 4.5, 5, 0, rgb(jit(K, [150, 105, 140], 0.2), 1.05 - j * 0.03)); } } }, [110, 95, 90]);
def('cattail', K => { const st = [105, 120, 62];
  for (let i = 0; i < 20; i++) { const u = K.R(-1, 1), k = K.R(0.75, 1.15); K.blade(C / 2 + u * 50, C - 2, C * K.R(0.5, 0.9), u * 0.2, u * 0.6, 6, rgb(st, 0.75 * k), rgb([140, 140, 75], k)); }
  for (let i = 0; i < 6; i++) { const u = K.R(-1, 1), x = C / 2 + u * 90, y = C * K.R(0.06, 0.25); K.stem(C / 2 + u * 40, C, x, y, 4, rgb(st)); K.g.lineCap = 'round'; K.g.strokeStyle = rgb([85, 55, 35]); K.g.lineWidth = 15; K.g.beginPath(); K.g.moveTo(x - u * 2, y + 70); K.g.lineTo(x, y + 28); K.g.stroke(); K.g.strokeStyle = rgb([120, 82, 52]); K.g.lineWidth = 5; K.g.beginPath(); K.g.moveTo(x - 3, y + 66); K.g.lineTo(x - 3, y + 30); K.g.stroke(); } }, [105, 120, 62]);
def('iris', K => { for (let i = 0; i < 16; i++) { const u = K.R(-1, 1), k = K.R(0.75, 1.15); K.blade(C / 2 + u * 40, C - 2, C * K.R(0.5, 0.85), u * 0.3, u * 0.3, 9, rgb(STEM2, 0.7 * k), rgb([100, 130, 75], k)); }
  for (let i = 0; i < 5; i++) { const x = C / 2 + K.R(-100, 100), y = C * K.R(0.12, 0.35); K.stem(C / 2 + (x - C / 2) * 0.4, C, x, y, 5, rgb(STEM)); const c = jit(K, [240, 195, 50]); for (const s of [-1, 0, 1]) K.leaf(x, y, 26, s * 2.3, 11, rgb(c, 0.8), rgb(c, 1.05)); for (const s of [-0.5, 0.5]) K.leaf(x, y, 22, s, 8, rgb(c, 0.85), rgb(c, 1.1)); } });
def('marigold', K => K.clump(11, C * 0.3, C * 0.7, C * 0.38, (x, y, s) => K.head(x, y, 18 * s, 11, jit(K, [240, 140, 35]), [150, 80, 20], { pw: 0.2, tilt: K.R(0.6, 0.9), rot: K.R(-0.4, 0.4) })));
def('yarrow', K => K.clump(9, C * 0.4, C * 0.8, C * 0.38, (x, y, s) => { for (let j = 0; j < 26; j++) { const a = K.R(0, TAU), d = Math.sqrt(K.r()); K.ell(x + Math.cos(a) * d * 24 * s, y + Math.sin(a) * d * 9 * s, 5, 4, 0, rgb([235, 200, 80], K.R(0.8, 1.1))); } }, { stem: [110, 120, 75] }));
def('thrift', K => { K.base(40, C * 0.35, C * 0.4, [95, 120, 90], 4); for (let i = 0; i < 12; i++) { const u = K.R(-1, 1), x = C / 2 + u * C * 0.38, y = C - K.R(0.4, 0.7) * C * (1 - Math.abs(u) * 0.3); K.stem(C / 2 + u * 50, C, x, y, 3, rgb([110, 125, 90])); for (let j = 0; j < 16; j++) K.ell(x + K.R(-11, 11), y + K.R(-10, 8), 6, 6, 0, rgb([230, 140, 175], K.R(0.8, 1.1))); } });
def('cotton', K => { K.base(24, C * 0.5, C * 0.3, [110, 115, 65], 4); for (let i = 0; i < 11; i++) { const u = K.R(-1, 1); const [x, y] = K.blade(C / 2 + u * 40, C - 2, C * K.R(0.55, 0.88), u * 0.3, u * 0.4, 4, rgb(STEM, 0.7), rgb([120, 125, 70])); for (let j = 0; j < 10; j++) K.ell(x + K.R(-7, 7), y + K.R(-4, 10), 7, 8, 0, rgb([240, 238, 228], K.R(0.85, 1.05))); } });
def('ghost', K => K.clump(9, C * 0.35, C * 0.8, C * 0.36, (x, y, s) => { const c = jit(K, [175, 160, 215], 0.12); K.ell(x, y + 8, 10 * s, 14 * s, 0, rgb(c, 0.85)); K.ell(x, y + 18, 13 * s, 5, 0, rgb(c, 1.1)); }, { stem: [85, 90, 90] }), [85, 90, 90]);
def('anemone', K => { K.leafy(26, C * 0.35, C * 0.42, [70, 110, 55]); for (let i = 0; i < 12; i++) { const u = K.R(-1, 1), x = C / 2 + u * C * 0.4, y = C - K.R(0.3, 0.55) * C; K.stem(x, C, x, y, 3, rgb(STEM2)); K.head(x, y, 15, 6, [245, 245, 240], [230, 200, 60], { pw: 0.4, tilt: 0.7 }); } });
const litter = cols => K => { for (let i = 0; i < 70; i++) { const a = K.R(0, TAU), d = Math.pow(K.r(), 0.7) * C * 0.4, c = jit(K, cols[i % cols.length], 0.2); K.leaf(C / 2 + Math.cos(a) * d, C / 2 + Math.sin(a) * d, K.R(26, 44), K.R(0, TAU), K.R(9, 14), rgb(c, 0.8), rgb(c, 1.1), rgb(c, 0.65)); } };
def('litterA', litter([[175, 110, 50], [190, 150, 65], [150, 85, 45], [140, 110, 65]]), [160, 110, 55]);
def('litterB', litter([[125, 95, 60], [105, 85, 55], [140, 115, 70], [95, 100, 55]]), [120, 95, 60]);
def('frost', K => { for (let i = 0; i < 36; i++) { const u = K.R(-1, 1), k = K.R(0.8, 1.15); K.blade(C / 2 + u * 30, C - 2, C * K.R(0.4, 0.9) * (1 - Math.abs(u) * 0.3), u * 0.35, u * 0.8, K.R(4, 6.5), rgb([120, 105, 85], k), rgb([235, 240, 250])); } }, [190, 190, 195]);

export function buildAtlas() {
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d', { willReadFrequently: true });
  painters.forEach((p, i) => {
    const x = (i % GRID) * C, y = Math.floor(i / GRID) * C;
    g.save(); g.beginPath(); g.rect(x + 6, y + 6, C - 12, C - 8); g.clip(); g.translate(x + 8, y + 8); g.scale((C - 16) / C, (C - 12) / C);
    p.fn(kit(g, rng(100 + i * 17))); g.restore();
  });
  // bleed colour into empty texels so mips have no dark fringes
  const img = g.getImageData(0, 0, S, S).data; const out = new Uint8Array(img.length);
  const sm = document.createElement('canvas'); sm.width = sm.height = 128; const sg = sm.getContext('2d', { willReadFrequently: true });
  for (let i = 0; i < 6; i++) sg.drawImage(cv, 0, 0, 128, 128);
  const lo = sg.getImageData(0, 0, 128, 128).data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, a = img[i + 3];
    if (a > 200) { out[i] = img[i]; out[i + 1] = img[i + 1]; out[i + 2] = img[i + 2]; out[i + 3] = a; continue; }
    const l = ((y >> 4) * 128 + (x >> 4)) * 4; const p = painters[Math.floor(y / C) * GRID + Math.min(GRID - 1, Math.floor(x / C))];
    const b = lo[l + 3] > 20 ? [lo[l], lo[l + 1], lo[l + 2]] : p ? p.bleed : GREY; const k = a / 255;
    out[i] = b[0] + (img[i] - b[0]) * k; out[i + 1] = b[1] + (img[i + 1] - b[1]) * k; out[i + 2] = b[2] + (img[i + 2] - b[2]) * k; out[i + 3] = a;
  }
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
export const CELL_UV = C / S;
