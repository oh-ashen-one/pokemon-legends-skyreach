// Structures and markers for the second expansion: cult hideouts, gym arenas, the league coliseum and quest props.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KIT } from './landmarks.js';
import { colliders, removeCollider, nearCollider } from './foliage.js';
import { getHeight, nearPath, lavaAt } from './terrain.js';
import { U, rng, canvasTex } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const CRIMSON = 0x8e1428, DARK = 0x2c2632, OBS = 0x3a3442, GOLD = 0xd8a840, GLOW = [0.7, 0.06, 0.12];

function starGeo(r, inner = 0.42, n = 5, depth = 0.2) {
  const s = new THREE.Shape(); for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * 6.2832 + Math.PI / 2, q = i % 2 ? r * inner : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
}
function bannerGeo(w, h) { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, -h); s.lineTo(0, -h * 0.82); s.lineTo(-w / 2, -h); return new THREE.ShapeGeometry(s); }
function banner(K, x, z, c, emblem, h = 6, ry = 0) {
  const y = K.gy(x, z); K.at(x, y, z, ry, () => { K.cyl('wood', 0x3a2a22, 0.1, 0.14, h + 0.5, 0, -0.5, 0, 6); K.box('wood', 0x3a2a22, 1.9, 0.12, 0.12, 0, h - 0.3, 0); K.ball('metal', GOLD, 0.2, 0, h + 0.1, 0);
    K.add('cloth', bannerGeo(1.5, 3.2), c, 0, h - 0.35, 0.16); K.add('magic', starGeo(0.45, 0.42, 5, 0.08), emblem, 0, h - 1.6, 0.16); }); K.col(x, z, 0.3);
}
// A ring or disc that follows the ground.
function drape(K, mat, c, r0, r1, seg = 48, lift = 0.12) {
  const g = new THREE.RingGeometry(Math.max(0.01, r0), r1, seg, r1 - r0 > 3 ? 8 : 1).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.max(K.gy(p.getX(i), p.getZ(i)), 0.05 - K.o.y) + lift);
  g.computeVertexNormals(); const uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 4, p.getZ(i) / 4);
  return K.add(mat, g, c);
}
// A rim that reaches down into the ground so raised floors never float.
function skirt(K, r, c) { const g = new THREE.CylinderGeometry(r, r + 0.3, 1, 48, 1, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = Math.max(K.gy(p.getX(i), p.getZ(i)), 0.05 - K.o.y); p.setY(i, p.getY(i) > 0 ? y + 0.13 : y - 2); } g.computeVertexNormals(); K.add('stone', g, c, 0, 0, 0, 0, 0, 0, 1, 1, 1, 6); }
function stripe(K, mat, c, ax, az, bx, bz, w = 0.3) { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5)); for (let i = 0; i < n; i++) { const x = ax + (bx - ax) * (i + 0.5) / n, z = az + (bz - az) * (i + 0.5) / n; K.box(mat, c, w, 0.3, Math.hypot(bx - ax, bz - az) / n + 0.05, x, K.gy(x, z) + 0.05, z, Math.atan2(bx - ax, bz - az)); } }
let LANES = []; export const keepClear = l => { LANES = l; };
const onLane = (p, r) => LANES.some(q => Math.hypot(q[0] - p.x, q[1] - p.z) < r + 4);
const free = (K, x, z, r) => { const p = K.w(x, 0, z); return !onLane(p, r) && !nearCollider(p.x, p.z, r) && lavaAt(p.x, p.z) < 0.05 && Math.abs(K.gy(x, z)) < 6; };

function build(g, x, z, ry, fn) {
  const y = Math.max(getHeight(x, z), 0), K = new KIT.Kit(x, y, z, ry); K.entry = 0; const c0 = colliders.length; const grp = new THREE.Group();
  const out = { x, y, z, ry, grp, anim: [], at: (lx, lz) => { const p = K.w(lx, 0, lz); return [p.x, p.z]; } };
  fn(K, out); KIT.Kit.prototype.build.call(K, g.props.lm.mats, grp); out.cols = colliders.slice(c0); g.world.scene.add(grp);
  out.remove = () => { grp.removeFromParent(); grp.traverse(o => { if (o.isMesh && !o.userData.shared) o.geometry.dispose(); }); for (const c of out.cols) removeCollider(c); };
  return out;
}
const glowMat = (c, k = 2.5) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
const addMat = (c, o = 0.5) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });

// Cult hideout. Local +z faces the approach. The middle stays open for battles.
export function hideout(g, [x, z, ry], seed = 1) {
  return build(g, x, z, ry, (K, o) => {
    const r = rng(seed * 77 + 3);
    drape(K, 'stone', OBS, 0, 8.5, 40, 0.1); skirt(K, 8.5, OBS); drape(K, 'magic', GLOW, 7.6, 8, 48, 0.16); drape(K, 'magic', GLOW, 3, 3.25, 40, 0.16);
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832, b = (i + 2) / 5 * 6.2832; stripe(K, 'magic', GLOW, Math.sin(a) * 7.6, Math.cos(a) * 7.6, Math.sin(b) * 7.6, Math.cos(b) * 7.6, 0.18); }
    // altar at the back
    const ay = K.gy(0, -11); K.at(0, ay, -11, 0, () => {
      K.cyl('stone', OBS, 4.2, 4.8, 3, 0, -2.4, 0, 8); K.cyl('stone', DARK, 3, 3.4, 0.7, 0, 0.6, 0, 8); K.cyl('stone', OBS, 1.1, 1.6, 2.2, 0, 1.3, 0, 6); K.col(0, 0, 3.2);
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832 + 0.5; K.crystal(i % 2 ? [0.55, 0.05, 0.1] : [0.4, 0.04, 0.12], 2.5 + r() * 2.5, Math.sin(a) * 2.4, 1.1, Math.cos(a) * 2.4, 0.35, a, 'ice'); }
      for (const s of [-1, 1]) { K.cyl('stone', DARK, 0.5, 0.9, 9, s * 5.2, -1, 0, 4); K.cone('stone', DARK, 0.6, 2.5, s * 5.2, 8, 0, 4); K.box('magic', GLOW, 0.2, 5, 0.2, s * 5.2, 4, s * 0 + 0.72); K.col(s * 5.2, 0, 1); }
    });
    const star = new THREE.Group(); const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.3, 0).scale(1, 1.5, 1), glowMat(0xc01030, 1.3)); star.add(core); star.add(new THREE.Mesh(new THREE.OctahedronGeometry(1.45, 0).scale(1, 1.5, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff5060).multiplyScalar(1.6), wireframe: true })));
    for (let i = 0; i < 2; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(2.3 + i * 0.6, 0.07, 6, 48), glowMat(0xff4060, 2)); t.rotation.set(1.2 + i, i, 0); star.add(t); }
    star.position.copy(K.w(0, ay + 6.5, -11)); o.grp.add(star); o.star = star; o.anim.push(t => { star.rotation.y = t * 0.8; star.children[2].rotation.z = t; star.position.y = o.y + ay + 6.5 + Math.sin(t * 1.5) * 0.3; });
    // tents and supplies around the rim
    const spots = [[-11, -5], [11, -5], [-12, 4], [12, 4]];
    spots.forEach(([tx, tz], i) => { if (!free(K, tx, tz, 2)) return; K.at(tx, K.gy(tx, tz) - 0.1, tz, Math.atan2(-tx, -tz), () => { KIT.tent(K, i % 2 ? 0x3a1a2a : CRIMSON, 1.35); K.add('magic', starGeo(0.35), [1, 0.6, 0.2], 0, 2.6, 2.35); }); });
    for (const [cx, cz, k] of [[-8, -9, 0], [8, -9, 4], [-9, 9, 0], [9.5, 8.5, 4]]) if (free(K, cx, cz, 1.2)) K.at(cx, K.gy(cx, cz), cz, r() * 3, () => KIT.clutter(K, r, k, CRIMSON));
    for (const s of [-1, 1]) { KIT.torch(K, s * 4.5, 10.5, [1, 0.15, 0.2], K.gy(s * 4.5, 10.5), 1.2); banner(K, s * 7, 11.5, CRIMSON, [1, 0.55, 0.15], 6.5); KIT.torch(K, s * 9.5, -0.5, [1, 0.15, 0.2]); }
    // palisade behind
    for (let i = 0; i < 26; i++) { const a = Math.PI * 0.55 + i / 25 * Math.PI * 0.9, px = Math.sin(a) * 17, pz = Math.cos(a) * 17, p = K.w(px, 0, pz); if (nearPath(p.x, p.z, 5) || !free(K, px, pz, 0.5)) continue; const h = 3.5 + r() * 1.5, y = K.gy(px, pz); K.cyl('wood', 0x3e2c28, 0.4, 0.45, h + 1, px, y - 1, pz, 6); K.cone('wood', 0x3e2c28, 0.42, 1, px, y + h, pz, 6); if (i % 2) K.col(px, pz, 0.9); }
  });
}
export const PYLONS = [[-6.5, 3], [6.5, 3], [0, -6]];

// Each gym's rim posts and floor follow its type. Posts are built facing the arena (+z).
const THEMES = {
  grass: { floor: ['wood', 0xb08a5c], rim: 0x6a4a30, post(K, i) { K.cyl('wood', 0x6a4a30, 0.28, 0.45, 6, 0, -1, 0, 7); for (let k = 0; k < 7; k++) { const a = k * 2.4; K.ball('flat', k % 2 ? 0x4f8a3a : 0x3f7434, 1.1 - (k % 3) * 0.15, Math.sin(a) * 0.9, 4.6 + (k % 3) * 0.6, Math.cos(a) * 0.9, 0.8); }
    for (let k = 0; k < 10; k++) { const a = k * 1.7; K.ball('flat', [0xff8aa8, 0xffe070, 0xffffff][k % 3], 0.2, Math.sin(a) * 1.9, 4.3 + (k % 4) * 0.5, Math.cos(a) * 1.9, 1, 0); } K.ball('flat', 0x4a7a34, 1.1, 0, 0.3, 0, 0.7); } },
  water: { floor: ['stone', 0xb8c8d4], rim: 0x6a8aa0, post(K, i) { K.cyl('stone', 0xe8eef2, 1.3, 1.4, 2, 0, -1.2, 0, 14); K.cyl('ice', [0.15, 0.45, 0.8], 1.1, 1.1, 0.1, 0, 0.75, 0, 14); K.cyl('stone', 0xe8eef2, 0.3, 0.45, 3.6, 0, 0.8, 0, 10); K.cyl('stone', 0x4a7ab0, 0.9, 0.35, 0.5, 0, 4.3, 0, 12); K.ball('ice', [0.2, 0.55, 1], 0.55, 0, 5.5, 0, 1.3, 2); K.cone('ice', [0.2, 0.55, 1], 0.4, 0.9, 0, 5.9, 0, 10); } },
  fairy: { floor: ['wood', 0xc8a8b0], rim: 0x7a5a60, post(K, i) { const h = 3.5 + (i % 3) * 1.2; K.cyl('plain', 0xf0e4d8, 0.35, 0.6, h + 1, 0, -1, 0, 10); K.ball('plain', [0xe878a8, 0xa878e0, 0x78c8e0][i % 3], 1.9, 0, h, 0, 0.6, 2); K.cyl('magic', [0.5, 0.25, 0.4], 1.5, 0.5, 0.4, 0, h - 0.75, 0, 12);
    for (let k = 0; k < 6; k++) { const a = k * 1.05; K.ball('magic', [0.9, 0.8, 0.85], 0.22, Math.sin(a) * 1.2, h + 0.85, Math.cos(a) * 1.2, 0.6, 0); } } },
  rock: { floor: ['stone', 0xb89a78], rim: 0x7a6048, post(K, i) { const h = 4 + (i % 3) * 1.5; K.rock(0x8a745e, 1.5, 0, 0.5, 0, 1, i); K.add('flat', new THREE.CylinderGeometry(0.7, 1.3, h, 6), 0x9a8268, 0, h / 2, 0, 0.06, i, 0.05); K.add('flat', new THREE.CylinderGeometry(1.2, 0.8, 1, 6), 0x7a6652, 0.1, h + 0.3, 0, 0, i * 2, 0.1); K.rock(0x7a6652, 0.8, 1.4, 0.2, 0.4, 0.8, i + 2); } },
  electric: { floor: ['stone', 0x8a8c94], rim: 0x4a4c54, post(K, i) { K.cyl('metal', 0x3a3c44, 0.9, 1.1, 2, 0, -1.2, 0, 8); K.cyl('metal', 0x6a6e78, 0.22, 0.4, 5, 0, 0.8, 0, 8); for (let k = 0; k < 5; k++) K.cyl('metal', 0xc87a3a, 0.6 - k * 0.04, 0.6 - k * 0.04, 0.22, 0, 1.6 + k * 0.6, 0, 10);
    K.add('metal', new THREE.TorusGeometry(0.8, 0.25, 8, 20).rotateX(Math.PI / 2), 0xa8acb8, 0, 5.9, 0); K.ball('magic', [1, 0.8, 0.15], 0.5, 0, 6.5, 0, 1, 1); } },
  ice: { floor: ['stone', 0xb0c8e0], rim: 0x7a94b0, post(K, i) { K.crystal([0.45, 0.75, 1], 6 + (i % 3) * 1.5, 0, -0.8, 0, -0.1, 0); K.crystal([0.6, 0.85, 1], 3.5, 0.9, -0.6, 0.3, 0.45, 1.4); K.crystal([0.4, 0.65, 1], 2.8, -0.9, -0.6, 0.2, 0.5, -1.3); K.ball('plain', 0xf4f8ff, 1.5, 0, 0, 0, 0.4); } },
  fire: { floor: ['stone', 0x6a5a54], rim: 0x3a302e, post(K, i) { K.cyl('stone', 0x3a3034, 0.7, 1.1, 4.5, 0, -1.2, 0, 6); K.cyl('magic', [0.9, 0.3, 0.05], 0.86, 0.9, 0.25, 0, 1.6, 0, 6); K.cyl('metal', 0x2a2a30, 1.3, 0.6, 0.8, 0, 3.3, 0, 10); K.cyl('magic', [1, 0.4, 0.08], 1.15, 1.15, 0.06, 0, 4.08, 0, 10); KIT.fire(K, [1, 0.45, 0.1], 0.8, 2.6, 0, 4.05, 0); } },
};

// Outdoor gym arena.
export function gym(g, [x, z, ry], color, big = false, type) {
  return build(g, x, z, ry, (K, o) => {
    const R = big ? 13 : 10.5, C = new THREE.Color(color), gl = [C.r, C.g, C.b];
    const TH = THEMES[type]; drape(K, TH ? TH.floor[0] : 'stone', TH ? TH.floor[1] : big ? 0xd8d0c0 : 0xc8bca8, 0, R, 48, 0.12); skirt(K, R, TH ? TH.rim : 0x9a9284); drape(K, 'plain', color, R - 0.9, R - 0.3, 48, 0.18); drape(K, 'plain', 0xffffff, 2.4, 2.8, 40, 0.18); drape(K, 'plain', color, 0, 1.1, 24, 0.18);
    stripe(K, 'plain', 0xffffff, -R + 1, 0, -2.6, 0); stripe(K, 'plain', 0xffffff, 2.6, 0, R - 1, 0);
    const n = big ? 12 : 8;
    for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 6.2832, px = Math.sin(a) * (R + 2), pz = Math.cos(a) * (R + 2); if (!free(K, px, pz, 0.8)) continue; const y = K.gy(px, pz), h = big ? 8 : 5;
      if (TH) { K.at(px, y, pz, a + Math.PI, () => TH.post(K, i)); K.col(px, pz, 1); continue; }
      K.cyl('stone', 0xe8e2d6, 0.9, 1.1, 2, px, y - 1.5, pz, 8); KIT.pillar(K, px, pz, h, 0xe8e2d6, 0.6, false, y); K.add('magic', new THREE.OctahedronGeometry(0.6, 0), gl, px, y + h + 2, pz, 0, 0, 0, 1, 1.5, 1);
      if (big) { const b = (i + 1.5) / n * 6.2832, qx = Math.sin(b) * (R + 2), qz = Math.cos(b) * (R + 2); if (i !== n - 1 && free(K, qx, qz, 0.8)) { const y2 = K.gy(qx, qz); K.beam('stone', 0xe8e2d6, [px, y + h + 0.9, pz], [qx, y2 + h + 0.9, qz], 0.9); const mx = (px + qx) / 2, mz = (pz + qz) / 2; K.add('cloth', bannerGeo(2.4, 4), i % 2 ? color : 0xb8322a, mx, (y + y2) / 2 + h + 0.4, mz, 0, Math.atan2(mx, mz)); } } }
    for (const s of [-1, 1]) if (!onLane(K.w(s * 4, 0, R + 3.5), 0)) banner(K, s * 4, R + 3.5, color, [1, 0.9, 0.5], 6);
    // stands at the back
    for (let i = -2; i <= 2; i++) { const a = Math.PI + i * 0.42, px = Math.sin(a) * (R + 5), pz = Math.cos(a) * (R + 5); if (!free(K, px, pz, 2)) continue; K.at(px, K.gy(px, pz), pz, a + Math.PI, () => { for (let k = 0; k < 3; k++) K.box('wood', k % 2 ? 0x8a5a36 : color, 5, 2.5, 1.1, 0, -0.8 + k * 0.6, -k * 1.1); K.col(-1.5, -1, 1.5); K.col(1.5, -1, 1.5); }); }
  });
}

// A ring of standing stones for legendary encounters.
export function sanctum(g, [x, z, ry], color) {
  return build(g, x, z, ry, K => { const C = new THREE.Color(color), gl = [C.r, C.g, C.b]; drape(K, 'magic', gl, 15, 15.4, 64, 0.2); drape(K, 'magic', gl, 5, 5.3, 40, 0.2);
    for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * 6.2832, px = Math.sin(a) * 19, pz = Math.cos(a) * 19; if (!free(K, px, pz, 1)) continue; const y = K.gy(px, pz); K.cyl('stone', 0x8a8690, 0.7, 1.2, 6 + (i % 2) * 2, px, y - 1.5, pz, 5); K.add('magic', new THREE.OctahedronGeometry(0.7, 0), gl, px, y + 6 + (i % 2) * 2, pz, 0, 0, 0, 1, 1.6, 1); K.col(px, pz, 1.1); } });
}

// ---------------------------------------------------------------- small props
const cache = {};
const geo = (k, f) => cache[k] ||= f();
const std = (c, o = {}) => cache['m' + c + JSON.stringify(o)] ||= new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, flatShading: true, ...o });
const mesh = (p, g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = !m.isMeshBasicMaterial; o.receiveShadow = true; p.add(o); return o; };
const beamMat = c => cache['b' + c] ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(c) } }, vertexShader: 'varying float v; void main(){v=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v; uniform vec3 c; void main(){ gl_FragColor=vec4(c*(1.-v)*(1.-v)*.7,1.); }' });
export function beacon(c, h = 40) { const m = new THREE.Mesh(geo('beam' + h, () => new THREE.CylinderGeometry(0.4, 0.8, h, 10, 1, true).translate(0, h / 2, 0)), beamMat(c)); m.renderOrder = 12; return m; }
export function gem(c, s = 1) { const m = new THREE.Mesh(geo('gem', () => new THREE.OctahedronGeometry(0.45, 0).scale(0.8, 1.4, 0.8)), cache['g' + c] ||= glowMat(c)); m.scale.setScalar(s); return m; }
export function groundRing(c, r, o = 0.6) { const m = new THREE.Mesh(geo('ring', () => new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2)), addMat(c, o)); m.scale.setScalar(r); m.renderOrder = 12; return m; }

// A leafy thicket of crossed cards, used as cover in stealth sections.
function thicket() {
  const R = rng(31);
  const map = canvasTex(256, 256, (c, w, h) => { for (let i = 0; i < 260; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * 100, x = 128 + Math.cos(a) * d, y = 140 + Math.sin(a) * d * 0.85, l = 16 + (1 - y / h) * 18 + R() * 8;
    c.save(); c.translate(x, y); c.rotate(a + (R() - 0.5)); c.fillStyle = `hsl(${70 + R() * 30},${28 + R() * 14}%,${l}%)`; c.beginPath(); c.ellipse(0, 0, 15, 6, 0, 0, 6.283); c.fill(); c.strokeStyle = 'rgba(220,230,160,.25)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-13, 0); c.lineTo(13, 0); c.stroke(); c.restore(); } });
  const parts = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < 40; i++) { const a = i * 2.4, r = 0.9 + Math.sqrt(i / 40) * 1.7, s = 1.5 + R() * 0.4, g = new THREE.PlaneGeometry(s, s);
    g.applyMatrix4(m4.compose(V(Math.sin(a) * r, s * 0.36, Math.cos(a) * r), q.setFromEuler(e.set((R() - 0.5) * 0.5, R() * 6.283, 0, 'YXZ')), V(1, 1, 1)));
    const n = g.attributes.normal; for (let k = 0; k < n.count; k++) n.setXYZ(k, Math.sin(a) * 0.4, 0.9, Math.cos(a) * 0.4); parts.push(g); }
  return { g: mergeGeometries(parts), m: new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }) };
}
export function prop(kind, c = 0xffc040) {
  const g = new THREE.Group(); let spin = null;
  const top = (y, s = 1) => { spin = gem(c, s); spin.position.y = y; g.add(spin); };
  switch (kind) {
    case 'pylon': mesh(g, geo('pyb', () => new THREE.CylinderGeometry(0.9, 1.3, 0.8, 6)), std(OBS), 0, 0.2); mesh(g, geo('pys', () => new THREE.CylinderGeometry(0.25, 0.6, 3, 6)), std(DARK), 0, 2);
      for (let i = 0; i < 3; i++) { const a = i * 2.09; const k = mesh(g, geo('pyk', () => new THREE.ConeGeometry(0.18, 2.2, 4)), std(0x555060, { metalness: 0.5, roughness: 0.4 }), Math.sin(a) * 0.7, 3.6, Math.cos(a) * 0.7); k.rotation.set(Math.cos(a) * -0.3, 0, Math.sin(a) * 0.3); } top(4.4, 1.3); break;
    case 'cage': { const bar = geo('bar', () => new THREE.CylinderGeometry(0.06, 0.06, 2.6, 5)), iron = std(0x3a3a44, { metalness: 0.6, roughness: 0.4 }); for (let i = 0; i < 12; i++) mesh(g, bar, iron, Math.sin(i * 0.5236) * 1.4, 1.3, Math.cos(i * 0.5236) * 1.4);
      for (const y of [0.1, 2.6]) mesh(g, geo('cager', () => new THREE.CylinderGeometry(1.5, 1.5, 0.15, 16)), iron, 0, y); top(3.5, 0.7); break; }
    case 'brazier': mesh(g, geo('brb', () => new THREE.CylinderGeometry(0.4, 0.7, 1.6, 8)), std(0x6a6670), 0, 0.7); mesh(g, geo('brt', () => new THREE.CylinderGeometry(1, 0.4, 0.7, 8)), std(0x2a2a30, { metalness: 0.5 }), 0, 1.8);
      spin = mesh(g, geo('brf', () => new THREE.ConeGeometry(0.7, 1.8, 7)), cache['g' + c] ||= glowMat(c), 0, 3); break;
    case 'chest': mesh(g, geo('chb', () => new THREE.BoxGeometry(1.3, 0.8, 0.9)), std(0x7a4a28), 0, 0.4); mesh(g, geo('chl', () => new THREE.CylinderGeometry(0.45, 0.45, 1.3, 10).rotateZ(Math.PI / 2)), std(0x8a5a30), 0, 0.8); mesh(g, geo('chk', () => new THREE.BoxGeometry(0.25, 0.9, 0.96)), std(GOLD, { metalness: 0.6, roughness: 0.3 }), 0, 0.5); top(2.2, 0.6); break;
    case 'tablet': mesh(g, geo('tab', () => new THREE.BoxGeometry(1.6, 2.6, 0.5)), std(0x8a8690), 0, 1.1); mesh(g, geo('tabr', () => starGeo(0.5, 0.45, 6, 0.56)), cache['g' + c] ||= glowMat(c), 0, 1.5); top(3.3, 0.6); break;
    case 'vent': mesh(g, geo('vent', () => new THREE.CylinderGeometry(0.8, 2, 1.2, 9)), std(0x3a302c), 0, 0.4); mesh(g, geo('ventc', () => new THREE.CylinderGeometry(0.7, 0.7, 0.1, 9)), cache['g' + c] ||= glowMat(c), 0, 1.02); top(2.6, 0.8); break;
    case 'bush': { const B = cache.thicket ||= thicket(); mesh(g, B.g, B.m); break; }
    case 'rock': { const b = mesh(g, geo('rock', () => new THREE.DodecahedronGeometry(1.6, 1)), std(0x7a6a5c), 0, 1.1); b.scale.set(1.1, 1.2, 1); mesh(g, geo('rock2', () => new THREE.DodecahedronGeometry(1, 0)), std(0x6a5c50), 1.3, 0.6, 0.4); break; }
    case 'ward': mesh(g, geo('wardb', () => new THREE.CylinderGeometry(1.6, 2, 0.8, 8)), std(0xa8a296), 0, 0.3); mesh(g, geo('wards', () => new THREE.CylinderGeometry(0.4, 0.7, 2.4, 6)), std(0xc8c0b0), 0, 1.8); top(4.2, 1.8); break;
    case 'bell': for (const s of [-1, 1]) mesh(g, geo('bellp', () => new THREE.BoxGeometry(0.3, 4, 0.3)), std(0x6a4630), s * 1.3, 2); mesh(g, geo('bellt', () => new THREE.BoxGeometry(3.4, 0.35, 0.5)), std(0x8a2a2a), 0, 4);
      spin = mesh(g, geo('bell', () => new THREE.CylinderGeometry(0.35, 0.9, 1.5, 12)), std(GOLD, { metalness: 0.7, roughness: 0.3, emissive: 0x553300 }), 0, 2.9); break;
    default: top(1.5, 1.1);
  }
  g.userData.spin = spin; return g;
}
export function gate(c = 0xffc040, r = 5) {
  const g = new THREE.Group(); const t = new THREE.Mesh(geo('gate' + r, () => new THREE.TorusGeometry(r, 0.28, 8, 48)), cache['g' + c] ||= glowMat(c)); t.position.y = r * 0.75; g.add(t);
  const d = new THREE.Mesh(geo('gated' + r, () => new THREE.CircleGeometry(r, 40)), cache['gd' + c] ||= addMat(c, 0.12)); d.position.y = r * 0.75; d.renderOrder = 12; g.add(d); return g;
}
// Vision cone lying on the ground.
export function cone(r, half) {
  const g = geo('cone' + r + half, () => new THREE.CircleGeometry(r, 20, -Math.PI / 2 - half, half * 2).rotateX(-Math.PI / 2));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffc040, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 11; return m;
}
// A rolling front of snow billows and tumbling ice, facing +z.
export function avalanche(w = 90) {
  const grp = new THREE.Group(), R = rng(7), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = V(), s = V(), col = new THREE.Color();
  const N = 110, M = 0, B = [];
  for (let i = 0; i < N; i++) { const row = i % 5, x = (R() - 0.5) * w, edge = 1 - Math.pow(Math.abs(x) / (w / 2), 3) * 0.75;
    B.push([x, (5 + row * 7 + R() * 3) * edge, 5 - row * 4.5 - R() * 5 - Math.pow(x / (w / 2), 2) * 14, (8 + row * 3 + R() * 4) * (0.5 + edge * 0.5), R() * 6.3, 0.5 + R() * 0.7, row / 4]); }
  B.sort((a, b) => a[2] - b[2]);
  const g = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(2, 2); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
  g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(B.flatMap(b => b.slice(0, 4))), 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(B.flatMap(b => b.slice(4))), 3)); g.instanceCount = N;
  const cloud = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uNoise: U.uNoise },
    vertexShader: `attribute vec4 aB; attribute vec3 aC; uniform float uTime; varying vec2 vUv; varying vec3 vI; void main(){ float a=uTime*aC.y+aC.x; vUv=uv; vec3 c=aB.xyz+vec3(sin(a*.7)*2.,sin(a*1.3)*1.6,cos(a)*3.);
      vec4 mv=modelViewMatrix*vec4(c,1.); float r=aB.w*(1.+sin(a*2.)*.1); float t=a*.5; vI=vec3(t,aC.z,smoothstep(6.,24.,-mv.z)); mv.xy+=position.xy*r; mv.z+=r*.6; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vI; uniform sampler2D uNoise; uniform float uTime; void main(){ vec2 q=vUv*2.-1.; float cs=cos(vI.x), sn=sin(vI.x); vec2 r=mat2(cs,-sn,sn,cs)*q;
      float n=texture2D(uNoise,r*.35+vI.x*.05).r, n2=texture2D(uNoise,r*.9+vI.x*.1).g; float d=length(q)+(n-.5)*.7+(n2-.5)*.3; float al=smoothstep(.95,.7,d)*vI.z; if(al<.01) discard;
      float l=clamp(.42+q.y*.6+(n-.5)*1.5+(n2-.5)*.7+vI.y*.35-.15,0.,1.); gl_FragColor=vec4(mix(vec3(.2,.26,.4),vec3(1.8,1.85,1.95),l*l),al); }` }));
  cloud.renderOrder = 11;
  const ig = new THREE.IcosahedronGeometry(1, 0), ia = ig.attributes.position; for (let i = 0; i < ia.count; i++) { p.fromBufferAttribute(ia, i); const n = 1 + 0.3 * Math.sin(p.x * 3.1 + p.y * 1.7) * Math.sin(p.y * 2.9 + p.z * 2.3); ia.setXYZ(i, p.x * n, p.y * n, p.z * n); } ig.computeVertexNormals();
  const ice = new THREE.InstancedMesh(ig, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, flatShading: true, emissive: 0x60708a }), M), C = [];
  for (let i = 0; i < M; i++) { C.push({ x: (R() - 0.5) * w * 0.7, r: 0.5 + R() * 1.1, ph: R(), sp: 0.35 + R() * 0.4, h: 4 + R() * 6 }); ice.setColorAt(i, col.setHSL(0.58, 0.35, 0.8 + R() * 0.15)); }
  for (const m of [cloud, ice]) { m.frustumCulled = false; grp.add(m); }
  grp.userData.tick = t => {
    C.forEach((c, i) => { const u = (t * c.sp + c.ph) % 1; p.set(c.x, c.h * (1 - u) * (1 - u) + Math.abs(Math.sin(u * 9)) * 2 * (1 - u) - 0.5, 4 + u * 14); q.setFromEuler(e.set(u * 12, c.ph * 6, u * 5)); s.setScalar(c.r * Math.min(1, (1 - u) * 6, u * 8)); ice.setMatrixAt(i, m4.compose(p, q, s)); });
    ice.instanceMatrix.needsUpdate = true; };
  grp.userData.tick(0); return grp;
}
export function wall(c, w, h) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 1, 1).translate(0, h / 2 - 2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uNoise: U.uNoise, c: { value: new THREE.Color(c) } },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 vUv; uniform float uTime; uniform sampler2D uNoise; uniform vec3 c; void main(){ float n=texture2D(uNoise,vec2(vUv.x*3.,vUv.y*.8-uTime*.5)).r; float n2=texture2D(uNoise,vec2(vUv.x*7.+uTime*.2,vUv.y*2.-uTime*.8)).g; float top=1.-smoothstep(.6,.9,vUv.y+(n-.5)*.6); float side=smoothstep(0.,.15,vUv.x)*smoothstep(1.,.85,vUv.x); gl_FragColor=vec4(mix(c*.55,c*1.05,smoothstep(.25,.75,n2*.6+n*.5+vUv.y*.3)), top*side*.97); }' }));
  m.renderOrder = 12; return m;
}

// ---------------------------------------------------------------- towns
const STYLES = {
  lake: { floor: 0xc8b898, wall: 0xf0e6d0, wm: 'plaster', roofs: [0x3a6aa8, 0x4a8a9a, 0xb85a3a], flags: [0x3a8ad8, 0xffffff, 0xf0c030], glb: ['house1', 'house2'], lamp: 0xffc070, glow: [0.3, 0.8, 1] },
  wood: { floor: 0x8a7a60, wall: 0x8a6040, wm: 'wood', roofs: [0x4a6a3a, 0x6a5a3a, 0x3e5a48], flags: [[0.6, 1, 0.5], [1, 0.8, 0.3]], lit: 1, lamp: 0xc0ff90, glow: [0.5, 1, 0.5] },
  ember: { floor: 0xb89a80, wall: 0xd8b898, wm: 'plaster', roofs: [0xa83a2a, 0x7a4a3a, 0xc86a2a], flags: [0xc8402a, 0xf0b040, 0xffffff], glb: ['house3', 'townhouse'], lamp: 0xffa050, glow: [1, 0.5, 0.2] },
  coast: { floor: 0xe0d0b0, wall: 0xfff6e8, wm: 'plaster', roofs: [0xe07a40, 0x3a90c0, 0x40a890], flags: [0xe84a3a, 0xf0c030, 0x3a8ad8, 0xffffff], glb: ['paldea-orange-roof-cottage'], lamp: 0xffd080, glow: [0.3, 0.9, 1] },
  fen: { floor: 0x6a5a44, wall: 0x6e6048, wm: 'wood', roofs: [0x4a5a3a, 0x5a4a5a, 0x3e5048], flags: [[0.5, 1, 0.4], [0.7, 0.5, 1]], lit: 1, lift: 1.6, lamp: 0xa0ff90, glow: [0.5, 1, 0.4] },
  oasis: { floor: 0xd8b080, wall: 0xe0b888, wm: 'plaster', roofs: [0xc8783a, 0x3a8a8a, 0xb85a3a], flags: [0xc8502a, 0xe8c080, 0x3a8a8a], flat: 1, lamp: 0xffb060, glow: [0.3, 1, 0.9] },
};
function adobe(K, S, i, r) {
  const w = 7, d = 6, h = 3.6 + (i % 2) * 1.2; K.box('stone', 0xb08860, w + 0.3, 3, d + 0.3, 0, -1.2, 0); K.box('plaster', S.wall, w, h, d, 0, h / 2 + 0.2, 0); K.box('plaster', 0xc89868, w + 0.4, 0.5, d + 0.4, 0, h + 0.3, 0);
  if (i % 2) K.add('plaster', new THREE.SphereGeometry(2.2, 14, 8, 0, 6.283, 0, 1.6), S.roofs[i % 3], 0, h + 0.4, 0); else K.box('plaster', S.wall, 3.4, 2.4, 3, -1.2, h + 1.6, -0.8);
  K.box('wood', 0x4e3424, 1.4, 2.3, 0.2, 0, 1.4, d / 2 + 0.02); for (const s of [-1, 1]) K.box('win', 0xffb860, 0.8, 1.1, 0.2, s * 2.3, 2.2, d / 2 + 0.03);
  K.box('cloth', S.roofs[(i + 1) % 3], 3.4, 0.1, 1.8, 0, 3, d / 2 + 0.9, 0, 0.25); K.col(0, 0, 3.4);
}
// A small town around a plaza. Returns spots for its residents in `o.spots`.
export function town(g, [x, z, ry], style, seed = 1) {
  const S = STYLES[style], lm = g.props.lm;
  return build(g, x, z, ry, (K, o) => {
    const r = rng(seed * 131 + 7); o.spots = [];
    const put = (n, lx, lz, a, s, c) => { const p = K.w(lx, 0, lz), m = lm.glb(n, p.x, p.z, ry + a, s, c, -0.15, o.grp); m.traverse(q => q.userData.shared = true); return m; };
    const ok = (lx, lz, pad) => { const p = K.w(lx, 0, lz); return !onLane(p, pad) && !nearCollider(p.x, p.z, pad) && !nearPath(p.x, p.z, pad + 2) && lavaAt(p.x, p.z) < 0.05 && Math.abs(K.gy(lx, lz)) < 7 && (S.lift || getHeight(p.x, p.z) > 0.6); };
    drape(K, S.lift ? 'wood' : 'stone', S.floor, 0, 10, 40, 0.14); skirt(K, 10, S.floor);
    // centerpiece
    if (style === 'wood' || style === 'fen') KIT.campfire(K, 0, 0, 0.1);
    else { K.cyl('stone', 0xd8d0c0, 3, 3.2, 1.4, 0, -0.5, 0, 20); K.cyl('plain', 0x3a90c0, 2.6, 2.6, 0.1, 0, 0.85, 0, 20); K.cyl('stone', 0xd8d0c0, 0.4, 0.7, 2.6, 0, 0.9, 0, 10); K.cyl('stone', 0xd8d0c0, 1.5, 0.5, 0.5, 0, 3.2, 0, 14); K.ball('magic', S.glow, 0.5, 0, 4.4, 0); K.col(0, 0, 3.2); }
    // healing tent and market stall flank the plaza
    const side = (a0, R, pad) => { for (let k = 0; k < 24; k++) { const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.22, lx = Math.sin(a) * R, lz = Math.cos(a) * R; if (ok(lx, lz, pad)) return [lx, lz, a]; } return [Math.sin(a0) * R, Math.cos(a0) * R, a0]; };
    const front = (a, R) => { const [px, pz] = o.at(Math.sin(a) * R, Math.cos(a) * R); return [px, pz, ry + a + Math.PI]; };
    { const [lx, lz, a] = side(1.5, 13, 3); put('kitakami-pokemon-center-tent', lx, lz, a + Math.PI, 1.5, 2.6); o.nurse = front(a, 9.4); }
    { const [lx, lz, a] = side(-1.5, 12.5, 2.5); put('stall', lx, lz, a + Math.PI, 1.3, 1.8); o.shop = front(a, 9.6); }
    let n = 0;
    for (let k = 0; k < 70 && n < 7; k++) { const a = Math.PI + k * 2.39996, R = 19 + (k % 3) * 3 + Math.floor(k / 20) * 4; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.45) continue; const lx = Math.sin(a) * R, lz = Math.cos(a) * R; if (!ok(lx, lz, 6)) continue;
      const f = a + Math.PI;
      if (S.glb && n % 2 === 0) { const m = S.glb[(n >> 1) % S.glb.length]; put(m, lx, lz, f, m === 'paldea-orange-roof-cottage' ? 1.05 : 0.8, 5.2); }
      else K.at(lx, K.gy(lx, lz), lz, f, () => S.flat ? adobe(K, S, n, r) : KIT.house(K, { w: 7 + (n % 2), d: 6, h: 3.4 + (n % 3) * 0.5, wall: S.wall, wm: S.wm, roof: S.roofs[n % 3], rh: 3 + (n % 2) * 0.6, lift: S.lift || 0, chimney: n % 2 === 0 }));
      if (o.spots.length < 3) o.spots.push(front(a + 0.35, 7.5)); n++; }
    while (o.spots.length < 3) o.spots.push(front(2.4 + o.spots.length * 0.8, 7));
    if (!S.lift) { const [lx, lz] = side(Math.PI, 30, 4); if (ok(lx, lz, 4)) K.at(lx, K.gy(lx, lz), lz, 0, () => KIT.tower(K, 11, 0xb8b0a0, S.roofs[0], 2.6)); }
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * 6.283, lx = Math.sin(a) * 10.5, lz = Math.cos(a) * 10.5; if (ok(lx, lz, 0.6)) KIT.lamp(K, lx, lz, S.lamp); }
    for (let i = 0, m = 0; i < 30 && m < 6; i++) { const a = i * 2.4 + 1, R = 15 + (i % 4) * 2, lx = Math.sin(a) * R, lz = Math.cos(a) * R; if (!ok(lx, lz, 2)) continue; K.at(lx, K.gy(lx, lz), lz, a + Math.PI, () => KIT.clutter(K, r, (m + seed) % 5, S.roofs[0])); m++; }
    if (style === 'fen') for (let i = 0; i < 10; i++) { const a = r() * 6.28, R = 14 + r() * 16, lx = Math.sin(a) * R, lz = Math.cos(a) * R, h = 1.5 + r() * 3, y = K.gy(lx, lz); if (!ok(lx, lz, 1)) continue; K.cyl('plain', 0xd8d0b8, h * 0.1, h * 0.14, h, lx, y - 0.3, lz, 8); K.add('magic', new THREE.SphereGeometry(h * 0.45, 10, 5, 0, 6.283, 0, 1.6), i % 2 ? [0.2, 0.7, 0.6] : [0.5, 0.3, 0.8], lx, y + h - 0.4, lz, 0, 0, 0, 1, 0.6, 1); }
    // entrance arch
    for (const s of [-1, 1]) { const y = K.gy(s * 4, 16); if (!free(K, s * 4, 16, 0.5)) continue; K.cyl('wood', 0x4e3424, 0.25, 0.3, 6, s * 4, y - 0.5, 16, 8); K.col(s * 4, 16, 0.4); K.ball('magic', S.glow, 0.35, s * 4, y + 5.8, 16); }
    if (Math.abs(K.gy(0, 16)) < 3) { const y = Math.max(K.gy(0, 11), -1); K.at(0, y, 0, 0, () => KIT.bunting(K, 10.5, 6, S.flags, S.lit)); }
    o.arrive = front(0, 6.5); o.houses = n;
  });
}
// Raid den: a crater of glowing crystal.
export function den(g, [x, z, ry]) {
  return build(g, x, z, ry, (K, o) => { const r = rng(x * 3 + z);
    drape(K, 'stone', 0x4a3a50, 0, 7, 32, 0.12); drape(K, 'magic', [1, 0.15, 0.6], 5.6, 6, 40, 0.2); drape(K, 'magic', [0.6, 0.1, 0.4], 1.4, 1.8, 20, 0.2);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, px = Math.sin(a) * 8, pz = Math.cos(a) * 8; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.5) continue; const y = K.gy(px, pz); K.rock(0x4a4050, 1.3 + r(), px, y, pz, 0.9, i); K.crystal(i % 3 ? [0.7, 0.12, 0.45] : [0.45, 0.15, 0.8], 1.6 + r() * 2.4, px * 0.95, y, pz * 0.95, 0.4, a, 'ice'); } });
}
