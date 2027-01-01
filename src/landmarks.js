// Villages, ruins, caves, waterfalls, bridges and other points of interest.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, rng, canvasTex, patch, smooth, lerp, clamp, noise, fbm, CLOUD_SHADOW } from './util.js';
import { getHeight, getNormal, SITES, POIS, CLIFFS, bridges, trails, nearPath, biomeAt, frontier, nearSite, lavaAt, BOUNDS, TLIGHT_GLSL, L, lakeDist } from './terrain.js';
import { VOLCANO, shoreZ, riverDist } from './biomes.js';
import { addCollider, clearings, extraTrees, nearCollider } from './foliage.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const GLB = ['lighthouse', 'chalet', 'cottages', 'townhouse', 'gate', 'bench', 'stand', 'crate', 'stall', 'house1', 'house2', 'house3'];

// Small roadside and wilderness set pieces, chosen before vegetation grows.
export const NOOKS = [];
export function reserveLandmarks() {
  const g = SITES.grove; extraTrees.push(['oak', g.x, g.z, 3.4, [0.25, 0.45, 0.1]]);
  const m = SITES.mireHeart; extraTrees.push(['willow', m.x - 36, m.z - 18, 1.9, [0.2, 0.3, 0.12]]);
  { const c = CLIFFS.find(c => c.id === 'oasisFalls'); const dx = -Math.cos(c.a), dz = -Math.sin(c.a); [[22, 12], [-22, 14], [19, 26], [-20, 28], [24, 36], [-14, 40]].forEach(([s, f], i) => extraTrees.push([i % 2 ? 'palm' : 'palm2', c.x + dx * f - dz * s, c.z + dz * f + dx * s, 1.0 + (i % 3) * 0.15, [0.2, 0.42, 0.08], 0.15])); }
  const r = rng(909); const kinds = ['camp', 'ruin', 'stones', 'cart', 'shrine', 'tower', 'well', 'bones'];
  for (let i = 0; i < 6000 && NOOKS.length < 46; i++) {
    const x = lerp(BOUNDS.x0 + 40, BOUNDS.x1 - 40, r()), z = lerp(-480, 560, r()); const h = getHeight(x, z);
    if (h < 1.5 || h > 130 || nearSite(x, z, 45) || nearPath(x, z, 14) || lavaAt(x, z) > 0 || lakeDist(x, z) < 25) continue;
    if (Math.hypot(x - 10, z - 150) < 130 || Math.hypot(x - L.camp.x, z - L.camp.z) < 80 || Math.hypot(x - L.ruins.x, z - L.ruins.z) < 60 || Math.hypot(x - L.summit.x, z - L.summit.z) < 200 || Math.hypot(x - L.snorlax.x, z - L.snorlax.z) < 40) continue;
    if (NOOKS.some(n => Math.hypot(n.x - x, n.z - z) < 95)) continue;
    let ok = true; for (let a = 0; a < 8; a++) if (Math.abs(getHeight(x + Math.cos(a) * 8, z + Math.sin(a) * 8) - h) > 2.2) { ok = false; break; } if (!ok) continue;
    const b = biomeAt(x, z) || 'meadow'; let kind = kinds[NOOKS.length % kinds.length];
    if (kind === 'bones' && b !== 'canyon' && b !== 'volcano') kind = 'ruin'; if (kind === 'well' && (b === 'volcano' || b === 'swamp')) kind = 'stones';
    NOOKS.push({ x, z, y: h, b, kind, seed: i }); clearings.push({ x, z, r: 11 });
  }
}

// ---------- textures ----------
function tex(draw, S = 256) { const t = canvasTex(S, S, (g, w, h) => draw(g, w, h, rng(S + draw.length))); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
const speckle = (g, w, h, r, n = 1500, a = 0.1) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * a})`; g.fillRect(r() * w, r() * h, 2 + r() * 5, 2 + r() * 5); } };
function makeMats() {
  const std = (map, o = {}) => patch(new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.88, ...o }), 'lm' + (map ? 'm' : '') + (o.flatShading ? 'f' : '') + (o.side ? 's' : ''), { fHead: CLOUD_SHADOW + TLIGHT_GLSL, fLight: 'reflectedLight.directDiffuse *= cloudShadow(vWPos) * farShadow(vWPos, tLight(vWPos.xz).b); reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmbCol * 0.25;' });
  const stone = tex((g, w, h, r) => { g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, w, h); for (let y = 0; y < 6; y++) for (let x = -1; x < 4; x++) { const v = 170 + r() * 70; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.roundRect(x * 86 + (y % 2) * 43 + 2, y * 43 + 2, 82, 39, 6); g.fill(); } speckle(g, w, h, r); });
  const wood = tex((g, w, h, r) => { for (let i = 0; i < 6; i++) { const v = 170 + r() * 70; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(i * 43, 0, 43, h); for (let k = 0; k < 20; k++) { g.fillStyle = `rgba(0,0,0,${r() * 0.15})`; g.fillRect(i * 43 + r() * 40, r() * h, 2, 30 + r() * 90); } g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(i * 43, 0, 3, h); } });
  const roof = tex((g, w, h, r) => { g.fillStyle = '#555'; g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = -1; x < 9; x++) { const v = 160 + r() * 90; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.roundRect(x * 32 + (y % 2) * 16 + 1, y * 32, 30, 31, [0, 0, 12, 12]); g.fill(); } speckle(g, w, h, r, 600); });
  const plaster = tex((g, w, h, r) => { g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(120,110,100,${r() * 0.06})`; g.beginPath(); g.arc(r() * w, r() * h, 10 + r() * 30, 0, 7); g.fill(); } speckle(g, w, h, r, 1200, 0.06); });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  const win = patch(new THREE.MeshBasicMaterial({ vertexColors: true }), 'lmwin', { fEnd: 'outgoingLight = mix(vec3(0.08, 0.1, 0.14) + uAmbCol * 0.2, diffuseColor.rgb * 3.0, smoothstep(0.1, 0.7, uNight));' });
  const magic = patch(new THREE.MeshBasicMaterial({ vertexColors: true }), 'lmmagic', { fEnd: 'outgoingLight = diffuseColor.rgb * (1.6 + uNight * 2.2) * (0.8 + 0.2 * sin(uTime * 2.5 + vWPos.x * 0.5 + vWPos.y));' });
  const ice = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, flatShading: true, metalness: 0.1 }), 'lmice', { fEmit: 'totalEmissiveRadiance += diffuseColor.rgb * (0.25 + uNight * 0.7);' });
  const flame = patch(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'lmflame', { vHead: 'varying float vH;',
    vBegin: 'vH = uv.y; float ph = position.x * 1.7 + position.z * 1.3; transformed.x += sin(uTime * 9.0 + ph + uv.y * 3.0) * 0.16 * uv.y * uv.y; transformed.z += cos(uTime * 7.3 + ph) * 0.14 * uv.y * uv.y; transformed.y += sin(uTime * 13.0 + ph * 3.0) * 0.12 * uv.y;',
    fHead: 'varying float vH;', fEnd: 'float fn = texture2D(uNoise, vec2(vWPos.x * 0.7 + vWPos.z * 0.5, vWPos.y * 0.6 - uTime * 1.4)).r; if (fn * 0.9 + 0.25 < vH) discard; outgoingLight = mix(mix(diffuseColor.rgb, vec3(1.0, 0.95, 0.8), 0.55) * 3.0, diffuseColor.rgb * 1.8, smoothstep(0.1, 0.8, vH)) * (0.8 + fn * 0.5);' });
  return { flame, stone: std(stone), wood: std(wood), roof: std(roof), plaster: std(plaster), plain: std(null), flat: std(null, { flatShading: true }), cloth: std(null, { side: THREE.DoubleSide }), metal: std(null, { metalness: 0.6, roughness: 0.4 }), glow, win, magic, ice };
}

// ---------- geometry kit ----------
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = V(), _p = V();
class Kit {
  constructor(x, y, z, ry = 0) { this.parts = {}; this.base = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); this.stack = [this.base]; this.o = V(x, y, z); this.ry = ry; }
  get M() { return this.stack[this.stack.length - 1]; }
  at(x, y, z, ry, fn) { this.stack.push(this.M.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z))); fn(); this.stack.pop(); }
  w(x, y, z) { return V(x, y, z).applyMatrix4(this.M); }
  gy(x, z) { const p = this.w(x, 0, z); return getHeight(p.x, p.z) - p.y; }
  col(x, z, r) { const p = this.w(x, 0, z); addCollider(p.x, p.z, r); }
  add(mat, g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx, uvs = 0) {
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    const n = g.attributes.position.count; if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (uvs) { const uv = g.attributes.uv; for (let i = 0; i < n; i++) uv.setXY(i, uv.getX(i) * uvs, uv.getY(i) * uvs); }
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)).premultiply(this.M); g.applyMatrix4(_m);
    if (Array.isArray(color)) _c.setRGB(...color); else _c.set(color);
    const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    (this.parts[mat] ||= []).push(g); return this;
  }
  box(mat, c, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv, nr = g.attributes.normal, p = g.attributes.position;
    for (let i = 0; i < uv.count; i++) { const ax = Math.abs(nr.getX(i)), ay = Math.abs(nr.getY(i)); const u = ax > 0.5 ? p.getZ(i) : p.getX(i), v = ay > 0.5 ? p.getZ(i) : p.getY(i); uv.setXY(i, u / 3 + x * 0.1, v / 3); }
    return this.add(mat, g, c, x, y, z, rx, ry, rz);
  }
  cyl(mat, c, r0, r1, h, x, y, z, s = 12, rx = 0, rz = 0, ry = 0) { const g = new THREE.CylinderGeometry(r0, r1, h, s); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(r1 * 2)), uv.getY(i) * h / 3); return this.add(mat, g, c, x, y + (rx || rz ? 0 : h / 2), z, rx, ry, rz); }
  cone(mat, c, r, h, x, y, z, s = 12, ry = 0) { return this.cyl(mat, c, 0.01, r, h, x, y, z, s, 0, 0, ry); }
  ball(mat, c, r, x, y, z, sy = 1, d = 1) { return this.add(mat, new THREE.IcosahedronGeometry(r, d), c, x, y, z, 0, 0, 0, 1, sy, 1); }
  beam(mat, c, a, b, t = 0.2, round = false) { const A = V(...a), B = V(...b), d = B.clone().sub(A), l = d.length(); const g = round ? new THREE.CylinderGeometry(t, t, l, 6) : new THREE.BoxGeometry(t, l, t); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); const m = A.add(B).multiplyScalar(0.5); return this.add(mat, g, c, m.x, m.y, m.z); }
  // gable roof prism along x
  gable(mat, c, w, h, d, x, y, z, ry = 0, wall, wc) {
    const o = 0.5, sl = Math.hypot(d / 2 + o, h), an = Math.atan2(h, d / 2 + o);
    this.at(x, y, z, ry, () => {
      for (const s of [-1, 1]) this.box(mat, c, w + o * 2, 0.25, sl + 0.3, 0, h / 2, s * (d / 4 + o / 2), 0, s * an);
      if (wall) { const sh = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]); const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2); this.add(wall, g, wc, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0.33); }
    });
  }
  rock(c, r, x, y, z, sy = 1, seed = 1, mat = 'flat') { return this.add(mat, mat === 'rock' ? rockCache['r' + Math.abs(Math.floor(seed)) % 5].clone() : rockG(seed), c, x, y, z, 0, seed * 1.7, 0, r, r * sy, r); }
  crystal(c, h, x, y, z, tilt = 0, ry = 0, mat = 'ice') { const g = mergeGeometries([new THREE.CylinderGeometry(h * 0.14, h * 0.11, h * 0.7, 6).translate(0, h * 0.35, 0), new THREE.CylinderGeometry(0.01, h * 0.14, h * 0.3, 6).translate(0, h * 0.85, 0)]); return this.add(mat, g, c, x, y, z, tilt, ry, 0); }
  build(mats, parent) {
    const grp = new THREE.Group();
    for (const k in this.parts) { const m = new THREE.Mesh(mergeGeometries(this.parts[k]), mats[k]); const lit = !['glow', 'win', 'magic', 'flame'].includes(k); m.castShadow = lit; m.receiveShadow = lit; m.matrixAutoUpdate = false; grp.add(m); }
    grp.matrixAutoUpdate = false; parent.add(grp); return grp;
  }
}
const rockCache = {};
function rockG(seed) {
  const k = Math.floor(seed) % 5; if (rockCache[k]) return rockCache[k].clone();
  let g = new THREE.IcosahedronGeometry(1, 1); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g); const p = g.attributes.position, v = V();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + noise(v.x * 1.5 + k * 9, v.y * 1.5 + v.z) * 0.3); p.setXYZ(i, v.x, v.y * 0.8, v.z); }
  g = g.toNonIndexed(); g.computeVertexNormals(); rockCache[k] = g; return g.clone();
}

const WOOD = 0x8a5a36, DWOOD = 0x4e3424, STONE = 0xa8a296, DSTONE = 0x5e5a66, WHITE = 0xf2ece0, IRON = 0x2a2a30, GOLD = 0xd8a840, BONE = 0xcfc2a4, SNOW = 0xf4f8ff, RED = 0xb8322a;

// ---------- reusable structures ----------
function house(K, { w = 7, d = 6, h = 3.6, wall = WHITE, roof = 0xb84a32, wm = 'plaster', rh = 3, snow = false, lift = 0, chimney = true }) {
  K.at(0, lift, 0, 0, () => {
    if (lift) { for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) K.cyl('wood', DWOOD, 0.18, 0.2, lift + 3, sx * w / 2, -lift - 3, sz * d / 2, 6); K.box('wood', WOOD, w + 2, 0.3, d + 3, 0, -0.15, 0.8); for (let i = 0; i < 6; i++) K.box('wood', WOOD, 1.6, 0.15, 0.5, 0, -0.4 - i * (lift / 6), d / 2 + 2.5 + i * 0.45); }
    else K.box('stone', STONE, w + 0.3, 2.6, d + 0.3, 0, -0.8, 0);
    K.box(wm, wall, w, h, d, 0, h / 2 + 0.3, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.box('wood', DWOOD, 0.3, h, 0.3, sx * w / 2, h / 2 + 0.3, sz * d / 2);
    K.box('wood', DWOOD, w + 0.1, 0.25, d + 0.1, 0, h + 0.25, 0);
    K.gable('roof', roof, w, rh, d, 0, h + 0.3, 0, 0, wm, wall);
    if (snow) K.gable('plain', SNOW, w + 0.1, rh, d + 0.1, 0, h + 0.52, 0);
    K.box('wood', DWOOD, 1.3, 2.2, 0.2, 0, 1.4, d / 2 + 0.02);
    for (const sx of [-1, 1]) { K.box('wood', DWOOD, 1.3, 1.3, 0.15, sx * w * 0.3, 2.1, d / 2 + 0.02); K.box('win', 0xffb860, 1.0, 1.0, 0.2, sx * w * 0.3, 2.1, d / 2 + 0.03); K.box('win', 0xffb860, 1.0, 1.0, 0.2, sx * w * 0.3, 2.1, -d / 2 - 0.03); K.box('win', 0xffb860, 0.2, 1.0, 1.0, sx * (w / 2 + 0.03), 2.1, 0); }
    if (chimney) K.box('stone', STONE, 0.9, rh + 1.5, 0.9, w * 0.28, h + rh / 2 + 0.6, -d * 0.15);
  });
  K.col(0, 0, Math.min(w, d) * 0.55); if (w > d * 1.2) { K.col(-w / 4, 0, d * 0.5); K.col(w / 4, 0, d * 0.5); }
}
function lamp(K, x, z, c = 0xffb050, y = K.gy(x, z), post = DWOOD) { K.cyl('wood', post, 0.08, 0.12, 3.4, x, y - 0.2, z, 6); K.box('wood', post, 0.8, 0.1, 0.1, x + 0.3, y + 3.1, z); K.box('win', c, 0.3, 0.4, 0.3, x + 0.6, y + 2.8, z); }
function fire(K, c, r, h, x, y, z) { const prof = [[0.55, 0], [1, 0.18], [0.85, 0.42], [0.45, 0.7], [0.02, 1]].map(([a, b]) => new THREE.Vector2(a, b));
  for (let i = 0; i < 4; i++) { const g = new THREE.LatheGeometry(prof, 7); const k = i ? 0.55 + (i % 2) * 0.2 : 1, a = i * 2.1; K.add('flame', g, c, x + (i ? Math.cos(a) * r * 0.6 : 0), y, z + (i ? Math.sin(a) * r * 0.6 : 0), 0, a, 0, r * k, h * k, r * k); } }
function clutter(K, r, kind, tint) {
  const crate = (x, y, z, s = 1) => { K.box('wood', WOOD, s, s, s, x, y + s / 2, z, r() * 0.6); K.box('wood', DWOOD, s + 0.04, 0.1, s + 0.04, x, y + s * 0.9, z, 0.3); };
  const barrel = (x, z) => { K.cyl('wood', 0x7a4e30, 0.42, 0.42, 1.15, x, 0, z, 10); for (const y of [0.25, 0.85]) K.cyl('metal', IRON, 0.44, 0.44, 0.07, x, y, z, 10); };
  if (kind === 0) { crate(0, 0, 0); crate(1.2, 0, 0.2, 0.9); crate(0.5, 1, 0.1, 0.8); barrel(-1.1, 0.4); K.col(0.2, 0, 1.5); }
  else if (kind === 1) { K.box('wood', WOOD, 2.4, 0.12, 1.1, 0, 0.9, 0); for (const s of [-1, 1]) { K.box('wood', DWOOD, 0.15, 0.9, 0.9, s, 0.45, 0); K.box('wood', WOOD, 2.4, 0.1, 0.4, 0, 0.5, s * 0.95); for (const q of [-1, 1]) K.box('wood', DWOOD, 0.12, 0.5, 0.3, q, 0.25, s * 0.95); } K.cyl('plain', 0xd8d0c0, 0.1, 0.08, 0.2, 0.4, 0.96, 0.1, 8); K.ball('plain', tint, 0.18, -0.5, 1.1, 0); K.col(0, 0, 1.4); }
  else if (kind === 2) { for (let i = 0; i < 3; i++) for (let j = 0; j < 4 - i; j++) K.cyl('wood', j % 2 ? WOOD : 0x6a4630, 0.2, 0.2, 2, (j - (3 - i) / 2) * 0.42, 0.2 + i * 0.36, 0, 7, Math.PI / 2); K.col(0, 0, 1.2); }
  else if (kind === 3) { for (const s of [-1, 1]) K.cyl('wood', DWOOD, 0.08, 0.1, 2.6, s * 1.5, 0, 0, 6); K.beam('wood', DWOOD, [-1.7, 2.5, 0], [1.7, 2.5, 0], 0.12); for (let i = 0; i < 4; i++) K.box('cloth', i % 2 ? tint : 0xd8ccb0, 0.55, 0.9 + (i % 2) * 0.4, 0.04, -1.05 + i * 0.7, 1.9 - (i % 2) * 0.2, 0, 0.1 * i); K.col(-1.5, 0, 0.3); K.col(1.5, 0, 0.3); }
  else { barrel(0, 0); barrel(0.95, 0.1); barrel(0.4, 0.9); for (let i = 0; i < 3; i++) K.ball('plain', 0xb09a70, 0.45, -1 - (i % 2) * 0.5, 0.3 + (i > 1 ? 0.5 : 0), i * 0.3, 0.8); K.col(0.3, 0.3, 1.3); }
}
// Strings of pennants or lanterns between posts around a square.
function bunting(K, R, n, cols, glow) {
  const pts = []; for (let i = 0; i < n; i++) { const a = K.entry + (i + 0.5) / n * 6.283, x = Math.sin(a) * R, z = Math.cos(a) * R, p = K.w(x, 0, z); if (nearPath(p.x, p.z, 5) || nearCollider(p.x, p.z, 1)) { pts.push(null); continue; } K.cyl('wood', DWOOD, 0.1, 0.14, 6.5, x, -0.3, z, 6); K.ball('metal', GOLD, 0.2, x, 6.3, z); K.col(x, z, 0.3); pts.push([x, z]); }
  for (let i = 0; i < n; i++) { const A = pts[i], B = pts[(i + 1) % n]; if (!A || !B) continue; const at = t => [lerp(A[0], B[0], t), 6 - Math.sin(t * Math.PI) * 1.3, lerp(A[1], B[1], t)]; const ry = Math.atan2(B[0] - A[0], B[1] - A[1]) + Math.PI / 2;
    for (let k = 0; k < 10; k++) { K.beam('plain', 0x3a2a20, at(k / 10), at((k + 1) / 10), 0.04); if (k) { const p = at(k / 10), c = cols[(k + i) % cols.length]; if (glow) { if (k % 2) K.ball('magic', c, 0.24, p[0], p[1] - 0.3, p[2], 1.25, 1); } else K.add('cloth', new THREE.CircleGeometry(0.4, 3).rotateZ(-Math.PI / 2), c, p[0], p[1] - 0.2, p[2], 0, ry); } } }
}
function torch(K, x, z, c = [1, 0.5, 0.15], y = K.gy(x, z), s = 1) { K.cyl('stone', DSTONE, 0.3 * s, 0.45 * s, 1.6 * s, x, y - 0.2, z, 8); K.cyl('metal', IRON, 0.7 * s, 0.3 * s, 0.5 * s, x, y + 1.4 * s, z, 8); K.cyl('magic', c, 0.6 * s, 0.6 * s, 0.05, x, y + 1.88 * s, z, 8); fire(K, c, 0.36 * s, 1.2 * s, x, y + 1.85 * s, z); K.col(x, z, 0.5 * s); }
function fence(K, pts, c = WOOD, h = 1.1, mat = 'wood') {
  for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1]; const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 3));
    for (let k = 0; k <= n; k++) { const x = lerp(ax, bx, k / n), z = lerp(az, bz, k / n), y = K.gy(x, z); K.box(mat, c, 0.16, h + 0.4, 0.16, x, y + h / 2 - 0.2, z);
      if (k < n) { const x2 = lerp(ax, bx, (k + 1) / n), z2 = lerp(az, bz, (k + 1) / n), y2 = K.gy(x2, z2); for (const f of [0.45, 0.85]) K.beam(mat, c, [x, y + h * f, z], [x2, y2 + h * f, z2], 0.1); } } }
}
function pillar(K, x, z, h, c = STONE, r = 0.8, broken = false, y = 0) {
  K.box('stone', c, r * 2.6, 0.8, r * 2.6, x, y + 0.2, z); K.cyl('stone', c, r * 0.85, r, h, x, y + 0.5, z, 12);
  if (!broken) K.box('stone', c, r * 2.5, 0.7, r * 2.5, x, y + h + 0.8, z); else K.rock(c, r * 0.8, x + r * 2, y + 0.3, z + 0.5, 0.7, x * 3 + 7, 'flat');
  K.col(x, z, r * 1.2);
}
function tent(K, c, s = 1) {
  const sh = new THREE.Shape(); sh.moveTo(-1.6, 0); sh.quadraticCurveTo(-0.6, 1, 0, 2.3); sh.quadraticCurveTo(0.6, 1, 1.6, 0); sh.lineTo(-1.6, 0);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 3.4, bevelEnabled: false, curveSegments: 5 }); g.translate(0, 0, -1.7); K.add('cloth', g, c, 0, -0.05, 0, 0, 0, 0, s);
  K.add('plain', new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.8, 0), new THREE.Vector2(0.8, 0), new THREE.Vector2(0, 1.7)])), 0x2a1c14, 0, 0, 1.72 * s, 0, 0, 0, s);
  K.beam('wood', DWOOD, [0, 2.32 * s, -2 * s], [0, 2.32 * s, 2 * s], 0.08); K.col(0, 0, 1.8 * s);
}
function campfire(K, x, z, y = 0) { for (let i = 0; i < 9; i++) K.rock(0x777068, 0.25, x + Math.cos(i * 0.7) * 0.8, y + 0.1, z + Math.sin(i * 0.7) * 0.8, 0.8, i); for (let i = 0; i < 3; i++) K.beam('wood', DWOOD, [x + Math.cos(i * 2.1) * 0.5, y, z + Math.sin(i * 2.1) * 0.5], [x, y + 0.7, z], 0.14); fire(K, [1, 0.45, 0.1], 0.4, 1.4, x, y + 0.1, z); K.col(x, z, 0.9); }
function well(K) { K.cyl('stone', STONE, 1.3, 1.4, 1.4, 0, -0.4, 0, 12); K.cyl('plain', 0x1a3040, 1.05, 1.05, 0.05, 0, 0.98, 0, 12); for (const s of [-1, 1]) K.box('wood', DWOOD, 0.2, 2.6, 0.2, s * 1.2, 1.6, 0); K.gable('roof', 0x8a4a32, 3, 1, 2.2, 0, 2.8, 0); K.beam('wood', WOOD, [-1.2, 2.2, 0], [1.2, 2.2, 0], 0.15); K.col(0, 0, 1.5); }
function cart(K) { K.box('wood', WOOD, 2, 0.2, 3.2, 0, 1, 0); for (const s of [-1, 1]) { K.box('wood', WOOD, 0.12, 0.6, 3.2, s, 1.4, 0); K.cyl('wood', DWOOD, 0.7, 0.7, 0.15, s * 1.15, 0.7, 0.3, 12, 0, Math.PI / 2); K.beam('wood', DWOOD, [s * 0.6, 1, 1.6], [s * 0.5, 0.2, 3.4], 0.12); } K.box('plain', 0xc8b080, 1.2, 0.8, 1.2, 0, 1.5, -0.5, 0.3); K.ball('plain', 0xa08860, 0.5, 0.3, 1.5, 0.8); K.col(0, 0, 1.6); }
function torii(K, s = 1, c = RED) { for (const d of [-1, 1]) { K.cyl('plain', c, 0.3 * s, 0.38 * s, 6 * s, d * 2.8 * s, -0.5, 0, 10); K.cyl('plain', IRON, 0.45 * s, 0.5 * s, 1 * s, d * 2.8 * s, -0.3, 0, 10); K.col(d * 2.8 * s, 0, 0.5 * s); } K.box('plain', c, 7.4 * s, 0.4 * s, 0.4 * s, 0, 4.4 * s, 0); K.box('plain', c, 8.4 * s, 0.5 * s, 0.7 * s, 0, 5.6 * s, 0); K.box('plain', IRON, 9.2 * s, 0.3 * s, 0.9 * s, 0, 6 * s, 0); K.box('plain', c, 0.4 * s, 1 * s, 0.3 * s, 0, 5 * s, 0); }
function tower(K, h, c = STONE, roof = 0x3a5a9a, r = 3, broken = false) {
  K.cyl('stone', c, r, r * 1.2, h + 2, 0, -2, 0, 12); K.col(0, 0, r * 1.15);
  if (broken) { for (let i = 0; i < 7; i++) { const a = i * 0.9; K.box('stone', c, 1.6, 1 + (i * 7 % 3), 0.8, Math.sin(a) * r * 0.9, h + 0.5, Math.cos(a) * r * 0.9, a); } for (let i = 0; i < 5; i++) K.rock(c, 0.8 + (i % 3) * 0.4, Math.cos(i * 1.3) * (r + 2), 0.2, Math.sin(i * 1.3) * (r + 2), 0.8, i); return; }
  K.cyl('stone', c, r * 1.3, r, 1.2, 0, h, 0, 12); for (let i = 0; i < 6; i++) K.cyl('wood', DWOOD, 0.15, 0.15, 3, Math.sin(i * 1.047) * r, h + 1.2, Math.cos(i * 1.047) * r, 6);
  K.cone('roof', roof, r * 1.5, r * 2, 0, h + 4.2, 0, 12); K.ball('magic', [1, 0.7, 0.3], 0.6, 0, h + 2.6, 0);
  for (let i = 0; i < 3; i++) K.box('win', 0xffb860, 0.6, 1.2, 0.3, Math.sin(i * 2.1) * r * 1.05, h * (0.4 + i * 0.18), Math.cos(i * 2.1) * r * 1.05, i * 2.1);
}
function grave(K, x, z, r, c = 0x8a8690) {
  const y = K.gy(x, z), t = r(), ry = (r() - 0.5) * 0.5, tilt = (r() - 0.5) * 0.3;
  if (t < 0.5) { K.box('stone', c, 0.9, 1.3, 0.25, x, y + 0.5, z, ry, tilt); K.cyl('stone', c, 0.45, 0.45, 0.25, x, y + 1.15, z + tilt * 0.6, 10, Math.PI / 2, 0, ry); }
  else if (t < 0.8) { K.box('stone', c, 0.25, 1.8, 0.25, x, y + 0.8, z, ry, 0, tilt); K.box('stone', c, 1.0, 0.25, 0.25, x - tilt * 0.4, y + 1.25, z, ry, 0, tilt); }
  else { K.box('stone', c, 0.9, 0.6, 0.9, x, y + 0.2, z, ry); K.cyl('stone', c, 0.2, 0.35, 2.2, x, y + 0.5, z, 4, 0, 0, 0.78); }
  K.box('plain', 0x3a3030, 1.0, 0.2, 1.8, x, y, z + 1.2, ry);
}
function ribs(K, s = 1) {
  const n = 8; for (let i = 0; i < n; i++) { const z = (i - n / 2) * 2.2 * s, R = (3 + Math.sin((i + 1) / (n + 1) * 3.14) * 2.5) * s; K.ball('plain', BONE, 0.6 * s, 0, R * 1.5, z, 0.8);
    for (const d of [-1, 1]) { const pts = [0, 0.25, 0.5, 0.75, 1].map(u => V(d * Math.sin(u * 2.6) * R * 0.85, R * 1.5 - (1 - Math.cos(u * 2.6)) * R * 0.85, z + u * 0.6 * s)); K.add('plain', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.26 * s, 5), BONE); } }
  const hz = (n / 2) * 2.2 * s + 2 * s; K.add('flat', new THREE.DodecahedronGeometry(2 * s, 1), BONE, 0, 2.2 * s, hz + 1.5 * s, 0.15, 0, 0, 1.05, 0.75, 1.1); K.add('flat', new THREE.CylinderGeometry(0.7 * s, 1.5 * s, 4.5 * s, 6), BONE, 0, 1.9 * s, hz + 4.6 * s, Math.PI / 2 + 0.12, 0, 0, 1, 1, 0.6);
  for (const d of [-1, 1]) { K.beam('plain', BONE, [d * 1.5 * s, 0.9 * s, hz + 1 * s], [d * 0.5 * s, 0.5 * s, hz + 6.3 * s], 0.45 * s); K.add('flat', new THREE.DodecahedronGeometry(0.6 * s, 0), 0x2a2018, d * 1.75 * s, 2.6 * s, hz + 2.2 * s, 0, 0, 0, 0.6, 1, 1.3);
    for (let i = 0; i < 5; i++) K.add('plain', new THREE.ConeGeometry(0.16 * s, 0.8 * s, 5), 0xfff8e8, d * (1.3 - i * 0.15) * s, 1.2 * s, hz + (3 + i * 0.75) * s, Math.PI);
    K.add('plain', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(d * 1.2 * s, 3.2 * s, hz + s), V(d * 2.6 * s, 4.6 * s, hz), V(d * 3 * s, 6.2 * s, hz - 1.8 * s)]), 6, 0.35 * s, 6), BONE); }
  for (let i = 0; i < 8; i++) K.ball('plain', BONE, (0.6 - i * 0.05) * s, Math.sin(i * 0.6) * s, lerp(4.5, 0.6, Math.min(1, i / 4)) * s, -(n / 2) * 2.2 * s - (i + 1) * 1.5 * s);
  K.ball('plain', BONE, 0.8 * s, 0, 4 * s, hz - 0.5 * s); K.ball('plain', BONE, 0.8 * s, 0, 3 * s, hz + 0.5 * s);
}
function boat(K, c = 0x8a5a36, sail) {
  const g = new THREE.SphereGeometry(1, 12, 6, 0, 6.283, Math.PI / 2, Math.PI / 2); K.add('cloth', g, c, 0, 0.8, 0, 0, 0, 0, 1.3, 1.1, 3.4); K.box('wood', WOOD, 2.2, 0.1, 0.4, 0, 0.6, 0.5); K.box('wood', WOOD, 2.2, 0.1, 0.4, 0, 0.6, -1);
  if (sail) { K.cyl('wood', DWOOD, 0.08, 0.1, 6, 0, 0, 0.3, 6); const sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(2.6, 0), new THREE.Vector2(0, 4.6)]); K.add('cloth', new THREE.ShapeGeometry(sh), sail, 0, 1.4, 0.2, 0, Math.PI / 2, 0); }
}
function umbrella(K, x, z, c) { const y = K.gy(x, z); K.cyl('wood', WHITE, 0.05, 0.05, 2.6, x, y, z, 5); K.cone('cloth', c, 1.7, 0.7, x, y + 2.3, z, 8); K.box('cloth', 0xf0f0f0, 0.9, 0.05, 1.8, x + 1, K.gy(x + 1, z) + 0.05, z, 0.3); }
function waystone(K, c) { K.cyl('stone', STONE, 1.6, 1.9, 0.8, 0, -0.4, 0, 8); K.cyl('stone', 0x8a8a96, 0.35, 0.6, 2.6, 0, 0.4, 0, 6); K.add('magic', new THREE.OctahedronGeometry(0.55, 0), c, 0, 3.9, 0, 0, 0, 0, 1, 1.6, 1); K.col(0, 0, 1.2); }
function dais(K, r, c, glow, n = 8, skip = 0) {
  K.cyl('stone', c, r, r + 1, 3, 0, -2.9, 0, 40); K.cyl('stone', c, r * 0.6, r * 0.62, 0.2, 0, 0.05, 0, 32);
  for (const rr of [r * 0.92, r * 0.55, r * 0.25]) K.add('magic', new THREE.RingGeometry(rr, rr + 0.35, 48).rotateX(-Math.PI / 2), glow, 0, rr > r * 0.6 ? 0.13 : 0.28, 0);
  for (let i = 0; i < n; i++) { const a = skip + (i + 0.5) / n * 6.283; K.box('magic', glow, 0.3, 0.05, r * 0.3, Math.sin(a) * r * 0.4, 0.27, Math.cos(a) * r * 0.4, a); }
}

function fallsMat(kind) {
  const lava = kind === 'lava';
  return new THREE.ShaderMaterial({ transparent: !lava, depthWrite: lava, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uNoise: U.uNoise, uSunCol: U.uSunCol, uAmbCol: U.uAmbCol },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: lava ? `uniform float uTime; uniform sampler2D uNoise; varying vec2 vUv; void main(){ float a=texture2D(uNoise,vec2(vUv.x*1.5,vUv.y*0.8+uTime*0.12)).r, b=texture2D(uNoise,vec2(vUv.x*4.,vUv.y*1.6+uTime*0.2)).g; float e=smoothstep(0.,0.15,vUv.x)*smoothstep(1.,0.85,vUv.x); if(e+ (b-0.5)*0.6<0.4) discard; float h=a*0.6+b*0.5; gl_FragColor=vec4(mix(vec3(2.2,0.25,0.02),vec3(4.5,1.5,0.15),smoothstep(0.4,0.8,h))*mix(0.15,1.,smoothstep(0.3,0.45,h)),1.); }`
      : `uniform float uTime; uniform sampler2D uNoise; uniform vec3 uSunCol,uAmbCol; varying vec2 vUv; void main(){ float sp=${kind === 'ice' ? '0.0' : '1.0'}; float a=texture2D(uNoise,vec2(vUv.x*2.,vUv.y*0.35+uTime*0.5*sp)).r, b=texture2D(uNoise,vec2(vUv.x*6.,vUv.y*0.8+uTime*0.8*sp)).g, c=texture2D(uNoise,vec2(vUv.x*12.,vUv.y*2.+uTime*1.1*sp)).a;
      float s=a*0.45+b*0.4+c*0.3; float e=smoothstep(0.,0.18,vUv.x+(a-0.5)*0.2)*smoothstep(1.,0.82,vUv.x+(a-0.5)*0.2); float foam=smoothstep(0.5,0.85,s)*0.9+smoothstep(0.25,0.,vUv.y)*0.8;
      vec3 L=uAmbCol*1.3+uSunCol*0.9; vec3 col=mix(vec3(0.18,0.38,0.48),vec3(0.85,0.92,0.95),clamp(foam,0.,1.))*L; gl_FragColor=vec4(col, clamp(e*(0.35+s*0.75),0.,0.92)*smoothstep(1.,0.93,vUv.y)); }` });
}
function poolMat(ice) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uNoise: U.uNoise, uSunCol: U.uSunCol, uAmbCol: U.uAmbCol, uSky: U.uSkyHor },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform float uTime; uniform sampler2D uNoise; uniform vec3 uSunCol,uAmbCol,uSky; varying vec2 vUv; varying vec3 vW; void main(){ vec2 q=vUv-0.5; float r=length(q)*2.; vec3 L=uAmbCol*1.6+uSunCol*1.0;
      float n=texture2D(uNoise,vW.xz*0.08+uTime*${ice ? '0.0' : '0.03'}).r; vec3 V=normalize(cameraPosition-vW); float f=0.1+0.6*pow(1.-max(V.y,0.),4.);
      vec3 c=mix(vec3(0.08,0.35,0.4)*L,uSky,f); ${ice ? 'c=mix(vec3(0.4,0.65,0.85)*L,uSky,f*0.6)*(0.85+n*0.3);' : 'float ring=smoothstep(0.6,1.,sin(r*30.-uTime*3.+n*5.))*smoothstep(1.,0.2,r); c=mix(c,L*1.2,clamp(ring*0.25+smoothstep(0.55,0.1,r+(n-0.5)*0.4)*0.7,0.,1.));'}
      gl_FragColor=vec4(c,0.88*smoothstep(1.,0.85,r)); }` });
}
function plumeMat() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uNoise: U.uNoise, uAmbCol: U.uAmbCol, uSunCol: U.uSunCol },
    vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec3 p=position; p.x+=uv.y*uv.y*160.; p.z+=uv.y*uv.y*80.; vec4 mv=modelViewMatrix*vec4(p,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform float uTime; uniform sampler2D uNoise; uniform vec3 uAmbCol,uSunCol; varying vec2 vUv; varying float vF; void main(){ float n=texture2D(uNoise,vec2(vUv.x*2.,vUv.y*1.2-uTime*0.03)).r*0.6+texture2D(uNoise,vec2(vUv.x*5.,vUv.y*3.-uTime*0.05)).g*0.4; float a=smoothstep(0.25,0.7,n+0.25*(1.-vUv.y))*pow(vF,1.5)*smoothstep(1.,0.4,vUv.y)*smoothstep(0.,0.05,vUv.y); vec3 c=vec3(0.12,0.1,0.1)*(uAmbCol*2.+uSunCol*1.5+0.2)+vec3(2.5,0.6,0.1)*smoothstep(0.25,0.,vUv.y)*n; gl_FragColor=vec4(c,a*0.8); }' });
}

export class Landmarks {
  constructor(world, props) { this.world = world; this.props = props; this.group = new THREE.Group(); world.scene.add(this.group); this.chunks = []; this.decks = []; this.camps = []; this.emitters = []; this.anim = []; this.lights = []; this.caches = []; }

  async build() {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); this.src = {};
    await Promise.all(GLB.map(async n => { const g = await loader.loadAsync(`assets/props/${n}.glb`); g.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.material.roughness = 0.85; o.material.metalness = 0; } }); this.src[n] = g.scene; }));
    for (const n of ['kitakami-pokemon-center-tent', 'paldea-orange-roof-cottage', 'paldea-ruined-stone-column', 'paldea-ruins-broken-arch', 'paldea-ruins-ivy-covered-arch', 'kitakami-shrine-lantern', 'paldea-barrel']) this.src[n] = this.props.src[n];
    this.mats = makeMats(); this.mats.rock = this.world.veg.userData.rockM; for (let i = 0; i < 5; i++) rockCache['r' + i] = this.world.veg.userData.rockGeo(i + 40, 2, 1.2).toNonIndexed();
    const r = this.r = rng(1234);
    for (const p of POIS) if (this['b_' + p.id]) {
      const S = SITES[p.id]; const K = new Kit(S.x, S.y, S.z); this.cur = new THREE.Group(); this.group.add(this.cur); this.K = K;
      // approach direction: where the trail enters
      K.entry = this.entryAngle(S);
      this['b_' + p.id](K, S, r, p);
      if (p.kind === 'camp') { const D = { harbor: [0x3a7ac8, [0xe84a3a, 0xf0c030, 0x3a8ad8, 0xffffff]], stilt: [0x6a8a4a, [[0.5, 1, 0.4], [1, 0.8, 0.3]], 1], lodge: [0xb83a3a, [0xc83a3a, 0xffffff, 0x3a6ab8]], outpost: [0xc8783a, [0xc8502a, 0xe8c080, 0x3a8a8a]], forge: [0x8a3a2a, [[1, 0.45, 0.1], [1, 0.7, 0.2]], 1], hamlet: [0x5a9a4a, [0xe86a8a, 0xf0d040, 0x6ab85a, 0xffffff]] }[p.id];
        const dr = rng(p.x | 0); this.wetOk = p.id === 'stilt'; this.ring(Math.min(S.r * 0.5, 15), 7, 2, (x, z, ry, i) => K.at(x, K.gy(x, z), z, ry, () => clutter(K, dr, (i + (p.id === 'forge' ? 2 : 0)) % 5, D[0])), 0.7); this.ring(S.r * 0.85, 5, 2, (x, z, ry, i) => K.at(x, K.gy(x, z), z, ry, () => clutter(K, dr, [0, 2, 4, 3, 2][i], D[0])), 2.1); this.wetOk = false;
        bunting(K, p.id === 'harbor' ? 17 : 12.5, 7, D[1], D[2]); }
      K.build(this.mats, this.cur); this.chunks.push({ g: this.cur, c: V(S.x, S.y, S.z), far: p.kind === 'boss' || p.id === 'lighthouse' || p.id === 'belfry' ? 1400 : 650 });
    }
    for (const c of CLIFFS) this.cliff(c);
    for (const b of bridges) this.bridge(b);
    this.nooks(); this.roadside(); this.scatterWorld();
    // volcano plume
    const vy = getHeight(VOLCANO.x, VOLCANO.z); const pl = new THREE.Mesh(new THREE.CylinderGeometry(150, 35, 600, 20, 12, true).translate(0, 300, 0), plumeMat()); pl.position.set(VOLCANO.x, vy - 10, VOLCANO.z); pl.frustumCulled = false; pl.renderOrder = 6; this.world.fxScene.add(pl);
    this.light = new THREE.PointLight(0xff9040, 0, 40, 1.4); this.world.scene.add(this.light);
  }
  entryAngle(S) { let best = 0, bd = 1e9; for (const t of trails) for (const p of t.pts) { const d = Math.hypot(p[0] - S.x, p[1] - S.z); const e = Math.abs(d - S.r); if (e < bd) { bd = e; best = Math.atan2(p[0] - S.x, p[1] - S.z); } } return best; }
  glb(n, x, z, ry = 0, s = 1, col = 0, dy = 0, parent = this.cur) { const o = this.src[n].clone(); o.position.set(x, getHeight(x, z) + dy, z); o.rotation.y = ry; o.scale.setScalar(s); parent.add(o); o.updateMatrixWorld(true); if (col) addCollider(x, z, col); return o; }
  // place in kit-local coords
  put(n, x, z, ry = 0, s = 1, col = 0, dy = 0) { const p = this.K.w(x, 0, z); return this.glb(n, p.x, p.z, ry, s, col, dy); }
  face(x, z) { return Math.atan2(-x, -z); }
  // find a free local spot on a ring, away from trails
  ring(R, n, pad, fn, off = 0) { let placed = 0; for (let i = 0; i < n * 6 + 12 && placed < n; i++) { const a = off + this.K.entry + 0.6 + i * 2.39996; const rr = R + (i % 2) * 5 + (i / (n * 6 + 12)) * 8; const x = Math.sin(a) * rr, z = Math.cos(a) * rr; const p = this.K.w(x, 0, z); if (nearPath(p.x, p.z, pad + 4) || nearCollider(p.x, p.z, pad) || getHeight(p.x, p.z) < 0.8 && !this.wetOk) continue; fn(x, z, this.face(x, z), placed++); } }
  camp(K, x, z, c = [0.3, 0.8, 1]) {
    const p = K.w(x, 0, z); const ry = this.face(x, z);
    this.put('kitakami-pokemon-center-tent', x, z, ry, 1.5, 2.6);
    const f = V(Math.sin(ry), 0, Math.cos(ry)); const spot = V(p.x + f.x * 3.2, 0, p.z + f.z * 3.2); spot.y = getHeight(spot.x, spot.z); this.camps.push(spot);
    const wx = x + f.z * 6, wz = z - f.x * 6; K.at(wx, K.gy(wx, wz), wz, 0, () => waystone(K, c));
    this.lights.push({ p: V(spot.x, spot.y + 4, spot.z), c: 0xffa050, i: 30 });
  }
  campAt(K, R, c) { const n = this.camps.length; this.ring(R, 1, 3, (x, z) => this.camp(K, x, z, c), 1.3); if (this.camps.length === n) { const a = K.entry + 1.57; this.camp(K, Math.sin(a) * R, Math.cos(a) * R, c); } }

  // ---------- coast ----------
  b_harbor(K, S, r) {
    K.cyl('stone', 0xd8c8a8, 13, 13.5, 1, 0, -0.92, 0, 32);
    // fountain
    K.cyl('stone', 0xe0d8c8, 3.6, 3.8, 0.9, 0, 0, 0, 20); K.cyl('plain', 0x3a90c0, 3.2, 3.2, 0.1, 0, 0.85, 0, 20); K.cyl('stone', 0xe0d8c8, 0.5, 0.8, 3, 0, 0.8, 0, 10); K.cyl('stone', 0xe0d8c8, 1.8, 0.6, 0.6, 0, 3.4, 0, 14); K.ball('magic', [0.3, 0.8, 1], 0.6, 0, 4.8, 0); K.col(0, 0, 3.8);
    this.campAt(K, 20);
    const H = [['cottages', 1, 6], ['paldea-orange-roof-cottage', 1.1, 6], ['townhouse', 0.9, 6], ['cottages', 1, 6], ['paldea-orange-roof-cottage', 1.2, 6.5]];
    this.ring(30, 5, 8, (x, z, ry, i) => { const [n, s, c] = H[i]; this.put(n, x, z, ry, s, c, -0.2); if (n !== 'paldea-orange-roof-cottage') for (const d of [-6, 6]) addCollider(S.x + x + Math.cos(ry) * d, S.z + z - Math.sin(ry) * d, 4); });
    this.ring(16, 3, 2.5, (x, z, ry, i) => this.put(i ? 'stand' : 'stall', x, z, ry, i ? 1.5 : 1.3, 1.5), 2);
    this.ring(11, 4, 1, (x, z, ry) => this.put('bench', x, z, ry, 1.3), 0.5);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + 0.3; const x = Math.sin(a) * 14, z = Math.cos(a) * 14; if (!nearPath(S.x + x, S.z + z, 4)) lamp(K, x, z); }
    for (let i = 0; i < 6; i++) { const a = r() * 6.28, x = Math.sin(a) * 22, z = Math.cos(a) * 22; if (!nearPath(S.x + x, S.z + z, 5) && !nearCollider(S.x + x, S.z + z, 1)) this.put(i % 2 ? 'crate' : 'paldea-barrel', x, z, a, i % 2 ? 2 : 0.8); }
    // pier
    let pz = 0; while (getHeight(S.x + 10, S.z + pz) > 0.6 && pz < 150) pz += 1; this.pier(K, 10, pz - 8, 0, 46);
    for (let i = 0; i < 4; i++) K.at(10 + (i % 2 ? 9 : -10) - i * 3, -S.y - 0.3, pz + 18 + i * 9, 0.4 * i, () => boat(K, [0x8a5a36, 0x3a6aa0, 0xb84a32, 0xe8e0d0][i], i % 2 ? 0xfff6e0 : 0));
    for (let i = 0; i < 9; i++) { const x = -70 + i * 16 + r() * 6; if (Math.abs(x - 10) < 10) continue; const z = shoreZ(S.x + x) - S.z - 12 - r() * 8; if (getHeight(S.x + x, S.z + z) > 0.3) umbrella(K, x, z, [0xe84a3a, 0x3a8ad8, 0xf0c030, 0x40b080][i % 4]); }
  }
  pier(K, x, z, ry, len, y = 1.2) {
    const ly = y - K.o.y; K.at(x, ly, z, ry, () => { for (let i = 0; i < len; i += 1) K.box('wood', i % 3 ? WOOD : 0x7a4e30, 4, 0.15, 0.92, 0, 0, i); for (let i = 0; i <= len; i += 5) for (const s of [-1, 1]) K.cyl('wood', DWOOD, 0.18, 0.2, 9, s * 2, -8, i, 6); for (const s of [-1, 1]) { K.box('wood', DWOOD, 0.12, 0.12, len, s * 2, 1, len / 2); } for (let i = 10; i <= len; i += 15) lamp(K, 1.9, i, 0xffc070, 0); });
    const a = K.w(x, 0, z); this.decks.push({ ax: a.x, az: a.z, bx: a.x + Math.sin(ry) * len, bz: a.z + Math.cos(ry) * len, y0: y + 0.08, y1: y + 0.08, w: 2.1 });
  }
  b_lighthouse(K, S) { this.put('lighthouse', 0, 0, 2.6, 0.8, 8, -0.5);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 14, 160, 16, 1, true).translate(0, -80, 0).rotateZ(Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uNight: U.uNight }, vertexShader: 'varying vec2 vUv; varying float vF; void main(){vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv;}', fragmentShader: 'uniform float uNight; varying vec2 vUv; varying float vF; void main(){ gl_FragColor=vec4(vec3(1.,0.85,0.5)*vUv.y*vUv.y*vF*vF*uNight*0.5,1.); }' }));
    beam.position.set(S.x, S.y + 35, S.z); beam.frustumCulled = false; this.world.fxScene.add(beam); this.anim.push(dt => { beam.rotation.y += dt * 0.5; beam.visible = U.uNight.value > 0.05; });
    K.ball('magic', [1, 0.85, 0.5], 1.6, 0, 35, 0); }
  b_isle(K, S, r) {
    dais(K, 11, 0xc8d0d0, [0.2, 0.6, 1], 6);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; const x = Math.sin(a) * 12, z = Math.cos(a) * 12; pillar(K, x, z, i % 2 ? 5 : 9, 0xc8d0d0, 0.9, i % 2 === 1); if (!(i % 2)) K.crystal([0.3, 0.7, 1], 4, x, 10.5, z); }
    K.crystal([0.2, 0.5, 1], 9, 0, 0, 0); for (let i = 0; i < 5; i++) K.crystal([0.3, 0.7, 1], 4, Math.sin(i * 1.26), 0, Math.cos(i * 1.26), 0.5, i * 1.26); K.col(0, 0, 2);
    this.lights.push({ p: V(S.x, S.y + 6, S.z), c: 0x40a0ff, i: 40 });
  }
  b_tidepool(K, S, r) {
    // natural sea arch and a wreck
    for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI; const x = 30 + Math.cos(a) * 16, y = Math.sin(a) * 20 - 3; K.rock(0xffffff, 5 + (1 - Math.sin(a)) * 3, x, y, 60, 1, i, 'rock'); }
    K.col(14, 60, 6); K.col(46, 60, 6);
    K.at(-14, -0.5, 22, 0.7, () => { const g = new THREE.SphereGeometry(1, 12, 6, 0, 5, Math.PI / 2, Math.PI / 2); K.add('cloth', g, 0x5a3a24, 0, 3, 0, 0, 0, 0.35, 3.5, 3.5, 10); K.beam('wood', DWOOD, [0, 1, 0], [4, 13, 1], 0.5); K.beam('wood', DWOOD, [1, 9, -3], [5, 10, 5], 0.3); K.add('cloth', new THREE.PlaneGeometry(6, 4), 0xcfc4a8, 3, 7.5, 1, 0, 1.1, 0.2); K.col(0, 0, 4); K.col(0, 5, 3); K.col(0, -5, 3); });
    for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = 6 + r() * 22, x = Math.sin(a) * d, z = Math.cos(a) * d + 10; const c = [0xe8707a, 0xe89a58, 0xa878c8, 0x58b0b0][i % 4]; const y = K.gy(x, z); if (y > 1.6 && i % 3) continue; K.rock(0xffffff, 0.9, x, y - 0.3, z, 0.6, i, 'rock');
      if (i % 3 === 0) { for (let k = 0; k < 3; k++) K.ball('plain', c, 0.45 - k * 0.1, x + (k - 1) * 0.5, y + 0.25, z + (k % 2) * 0.4, 0.75, 1); continue; }
      for (let k = 0; k < 6; k++) { const b = k * 1.05 + r(), l = 0.5 + r() * 0.6, h = 0.7 + r() * 0.8; const m = [x + Math.cos(b) * l * 0.6, y + h * 0.55, z + Math.sin(b) * l * 0.6], e = [x + Math.cos(b) * l, y + h, z + Math.sin(b) * l], e2 = [x + Math.cos(b + 0.6) * l * 1.2, y + h * 0.85, z + Math.sin(b + 0.6) * l * 1.2];
        K.beam('plain', c, [x, y, z], m, 0.09, true); K.beam('plain', c, m, e, 0.07, true); K.beam('plain', c, m, e2, 0.06, true); K.ball('plain', c, 0.11, ...e, 1, 0); K.ball('plain', c, 0.09, ...e2, 1, 0); } }
    this.caches.push(K.w(-8, 0, 18));
  }
  // ---------- swamp ----------
  b_stilt(K, S, r) {
    this.wetOk = true; this.campAt(K, 12, [0.4, 1, 0.6]);
    this.ring(24, 5, 6, (x, z, ry, i) => K.at(x, 0, z, ry, () => house(K, { w: 6, d: 5, h: 3, wall: 0x7a6a50, wm: 'wood', roof: [0x5a6a3a, 0x6a5a3a, 0x4a5a4a][i % 3], lift: 1.8, chimney: i % 2 === 0 })));
    this.wetOk = false; campfire(K, 0, 0);
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; const x = Math.sin(a) * 15, z = Math.cos(a) * 15; if (!nearPath(S.x + x, S.z + z, 4) && !nearCollider(S.x + x, S.z + z, 1)) lamp(K, x, z, 0xa0ff90); }
    for (let i = 0; i < 3; i++) K.at(-6 + i * 5, 0, 8 + (i % 2) * 2, i, () => { K.box('wood', WOOD, 1, 1, 1, 0, 0.5, 0); });
  }
  b_witchhut(K, S, r) {
    K.at(-4, 0, 3, 1.2, () => { house(K, { w: 6, d: 6, h: 4, wall: 0x5a4a50, wm: 'wood', roof: 0x3a2a4a, rh: 6, lift: 1.2 }); K.cone('roof', 0x3a2a4a, 2, 7, 1.5, 7, 0, 8); });
    K.ball('metal', IRON, 1.2, 6, 1, -3, 0.85, 2); K.cyl('magic', [0.4, 1, 0.3], 0.9, 0.9, 0.1, 6, 1.85, -3, 12); K.cone('magic', [1, 0.4, 0.1], 0.6, 0.6, 6, 0, -3, 6); K.col(6, -3, 1.3);
    for (let i = 0; i < 7; i++) { const a = i * 0.9; const x = Math.sin(a) * 13, z = Math.cos(a) * 13; K.cyl('wood', DWOOD, 0.1, 0.15, 3, x, 0, z, 5); K.ball('plain', BONE, 0.35, x, 3.1, z); K.ball('magic', [0.5, 1, 0.4], 0.15, x, 3.6, z); }
    this.lights.push({ p: K.w(6, 3, -3), c: 0x60ff60, i: 25 }); this.emitters.push({ p: K.w(6, 2, -3), kind: 'brew' });
  }
  b_mireHeart(K, S, r) {
    dais(K, 20, 0x6a7060, [0.5, 1, 0.3], 7);
    for (let i = 0; i < 9; i++) { const a = K.entry + (i + 0.5) / 9 * 6.283; const x = Math.sin(a) * 24, z = Math.cos(a) * 24; K.add('stone', rockG(i), 0x7a8070, x, 2.5, z, 0.1, a, 0, 1.6, 5 + (i % 3), 1.2); K.box('magic', [0.5, 1, 0.3], 0.4, 2, 0.2, x * 0.93, 3.5, z * 0.93, a); K.col(x, z, 1.6); }
    for (let i = 0; i < 14; i++) { const a = r() * 6.28, d = 27 + r() * 10, x = Math.sin(a) * d, z = Math.cos(a) * d, h = 2 + r() * 4, y = K.gy(x, z); if (nearPath(S.x + x, S.z + z, 6)) continue; K.cyl('plain', 0xd8d0b8, h * 0.1, h * 0.14, h, x, y - 0.3, z, 8); K.add('magic', new THREE.SphereGeometry(h * 0.45, 10, 5, 0, 6.283, 0, 1.6), i % 2 ? [0.2, 0.7, 0.6] : [0.5, 0.3, 0.8], x, y + h - 0.4, z, 0, 0, 0, 1, 0.6, 1); K.col(x, z, h * 0.15); }
    this.lights.push({ p: V(S.x, S.y + 8, S.z), c: 0x80ff60, i: 40 });
  }
  // ---------- graveyard ----------
  b_crypt(K, S, r) {
    dais(K, 20, DSTONE, [0.7, 0.3, 1], 8);
    const back = K.entry + Math.PI;
    K.at(Math.sin(back) * 34, 0, Math.cos(back) * 34, back + Math.PI, () => {
      K.box('stone', DSTONE, 18, 6, 14, 0, 0, 0); K.box('stone', 0x6e6a78, 14, 9, 10, 0, 7.5, -1);
      for (let i = 0; i < 6; i++) K.cyl('stone', 0x8a8690, 0.6, 0.7, 9, -6.5 + i * 2.6, 3, 5.5, 10);
      K.gable('stone', DSTONE, 11, 4, 15, 0, 12, 0.5, Math.PI / 2, 'stone', 0x6e6a78); K.box('stone', DSTONE, 16, 1, 13, 0, 12, 0.5);
      K.box('magic', [0.6, 0.25, 1], 3.5, 6, 0.3, 0, 6, 4.05); K.cone('stone', DSTONE, 3, 14, 0, 14, -2, 6); K.crystal([0.7, 0.3, 1], 6, 0, 27, -2, 0, 0, 'magic');
      for (const s of [-1, 1]) { K.cyl('stone', DSTONE, 1.6, 2, 16, s * 9, 0, -3, 8); K.cone('roof', 0x2a2434, 2.4, 7, s * 9, 16, -3, 8); torch(K, s * 5, 9, [0.6, 0.3, 1], 0, 1.5); }
      for (let i = 0; i < 6; i++) K.box('stone', DSTONE, 8, 0.5, 1, 0, 2.75 - i * 0.5, 7.5 + i); K.col(0, 0, 9); K.col(-6, 0, 6); K.col(6, 0, 6);
    });
    for (let i = 0; i < 10; i++) { const a = K.entry + (i + 0.5) / 10 * 6.283; if (Math.abs(Math.sin((a - back) / 2)) < 0.3) continue; torch(K, Math.sin(a) * 22, Math.cos(a) * 22, [0.6, 0.3, 1], 0, 1.3); }
    // gate and graves
    const gx = Math.sin(K.entry) * 62, gz = Math.cos(K.entry) * 62; this.put('gate', gx, gz, K.entry, 1.3, 0, -0.5);
    for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 10; i++) { const a = K.entry + s * (0.12 + i * 0.2); pts.push([Math.sin(a) * 62, Math.cos(a) * 62]); } fence(K, pts, IRON, 2, 'metal'); }
    for (let i = 0; i < 260; i++) { const a = r() * 6.283, d = 30 + r() * 75, x = Math.round(Math.sin(a) * d / 3) * 3, z = Math.round(Math.cos(a) * d / 4) * 4; if (nearPath(S.x + x, S.z + z, 6) || nearCollider(S.x + x, S.z + z, 2)) continue; grave(K, x, z, r); }
    for (let i = 0; i < 5; i++) { const a = K.entry + 1 + i * 0.5 + (i > 2 ? 1.8 : 0); const x = Math.sin(a) * 48, z = Math.cos(a) * 48; if (nearPath(S.x + x, S.z + z, 8)) continue; K.at(x, K.gy(x, z), z, a + Math.PI, () => { K.box('stone', DSTONE, 4, 5, 5, 0, 1.5, 0); K.gable('stone', 0x4a4654, 5, 1.6, 4, 0, 4, 0, Math.PI / 2, 'stone', DSTONE); K.box('plain', 0x0a0a10, 1.6, 2.6, 0.2, 0, 1.3, 2.5); K.col(0, 0, 2.8); }); }
    this.lights.push({ p: V(S.x, S.y + 8, S.z), c: 0x9a50ff, i: 50 });
  }
  b_belfry(K, S, r) {
    K.box('stone', DSTONE, 8, 26, 8, 0, 11, 0); K.col(0, 0, 5);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.box('stone', 0x6e6a78, 1.4, 7, 1.4, sx * 3.3, 27.5, sz * 3.3);
    K.box('stone', DSTONE, 9, 1, 9, 0, 24, 0); K.box('stone', DSTONE, 9, 1, 9, 0, 31.5, 0); K.cone('roof', 0x2a2434, 6.8, 14, 0, 32, 0, 4, Math.PI / 4);
    K.add('metal', new THREE.CylinderGeometry(0.8, 2, 3, 12), 0xa08040, 0, 27.5, 0); K.ball('magic', [0.6, 0.3, 1], 0.6, 0, 25.8, 0);
    for (let i = 0; i < 4; i++) K.at(0, 0, 0, i * 1.5708, () => { K.box('magic', [0.5, 0.25, 0.9], 1.2, 4, 0.2, 0, 16, 4.02); K.box('plain', 0x0a0a10, 2.4, 4, 0.2, 0, 2, 4.02); });
    for (let i = 0; i < 6; i++) { const h = 3 + r() * 6; K.box('stone', DSTONE, 1, h + 2, 3.5, -5, h / 2 - 1, 6 + i * 4); if (i % 2) K.box('stone', DSTONE, 1, h, 3.5, 5, h / 2 - 1, 6 + i * 4); K.col(-5, 6 + i * 4, 1.5); }
    for (let i = 0; i < 60; i++) { const a = r() * 6.283, d = 14 + r() * 40, x = Math.sin(a) * d, z = Math.cos(a) * d; if (!nearPath(S.x + x, S.z + z, 6) && !nearCollider(S.x + x, S.z + z, 2)) grave(K, x, z, r); }
  }
  // ---------- snow ----------
  b_lodge(K, S, r) {
    this.campAt(K, 14, [0.5, 0.8, 1]); campfire(K, 0, 0);
    this.ring(24, 5, 7, (x, z, ry, i) => { if (i < 2) { this.put('chalet', x, z, ry, 0.9, 5.5, -0.3); } else K.at(x, 0, z, ry, () => house(K, { w: 8, d: 6, wall: 0x7a5034, wm: 'wood', roof: 0x4a3a34, rh: 3.6, snow: true })); });
    for (let i = 0; i < 3; i++) { const a = K.entry + 2 + i * 1.7, x = Math.sin(a) * 9, z = Math.cos(a) * 9; if (nearPath(S.x + x, S.z + z, 4) || nearCollider(S.x + x, S.z + z, 1)) continue; K.ball('plain', SNOW, 0.8, x, 0.6, z, 1, 2); K.ball('plain', SNOW, 0.55, x, 1.6, z, 1, 2); K.ball('plain', SNOW, 0.38, x, 2.3, z, 1, 2); K.add('plain', new THREE.ConeGeometry(0.07, 0.4, 6), 0xff7020, x, 2.3, z + 0.5, Math.PI / 2); K.cyl('plain', IRON, 0.25, 0.25, 0.4, x, 2.6, z, 8); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; const x = Math.sin(a) * 12, z = Math.cos(a) * 12; if (!nearPath(S.x + x, S.z + z, 4) && !nearCollider(S.x + x, S.z + z, 1)) lamp(K, x, z); }
    // igloos
    this.ring(40, 3, 4, (x, z, ry) => K.at(x, K.gy(x, z), z, ry, () => { K.add('plain', new THREE.SphereGeometry(3.2, 14, 8, 0, 6.283, 0, 1.7), SNOW, 0, 0, 0); K.cyl('plain', SNOW, 1.3, 1.3, 2.5, 0, 0.6, 3.2, 10, Math.PI / 2); K.add('plain', new THREE.CircleGeometry(0.9, 10), 0x1a2a40, 0, 0.7, 4.47); K.col(0, 0, 3); }), 3);
  }
  b_frostTop(K, S, r) {
    dais(K, 20, 0xb8c8e0, [0.3, 0.75, 1], 6);
    for (let i = 0; i < 12; i++) { const a = K.entry + (i + 0.5) / 12 * 6.283; const x = Math.sin(a) * 24, z = Math.cos(a) * 24; const h = 8 + (i % 3) * 5; K.crystal([0.45, 0.75, 1], h, x * 1.08, -1, z * 1.08, 0.18, a); K.crystal([0.6, 0.85, 1], h * 0.5, x * 1.05 + 1.5, -1, z * 1.05, 0.5, a + 1); K.col(x, z, 1.8); }
    const back = K.entry + Math.PI; K.at(Math.sin(back) * 30, -2, Math.cos(back) * 30, back, () => { K.crystal([0.4, 0.7, 1], 34, 0, 0, 0); for (let i = 0; i < 7; i++) K.crystal([0.5, 0.8, 1], 12 + (i % 3) * 6, Math.sin(i) * 4, 0, Math.cos(i) * 4, 0.45, i); K.col(0, 0, 6); });
    this.lights.push({ p: V(S.x, S.y + 8, S.z), c: 0x60c0ff, i: 50 });
  }
  // ---------- canyon ----------
  b_outpost(K, S, r) {
    this.campAt(K, 12, [1, 0.6, 0.3]); campfire(K, 0, 0);
    this.ring(19, 4, 5, (x, z, ry, i) => K.at(x, 0, z, ry, () => { if (i < 2) { K.box('plaster', 0xd8a878, 7, 5, 6, 0, 1.5, 0); K.box('plaster', 0xc89868, 7.4, 0.6, 6.4, 0, 4.2, 0); K.box('wood', DWOOD, 1.4, 2.4, 0.2, 0, 1.2, 3.02); for (const s of [-1, 1]) K.box('win', 0xffb860, 1, 1, 0.2, s * 2.2, 2.2, 3.03); for (let k = 0; k < 6; k++) K.box('wood', DWOOD, 0.25, 0.25, 7.4, -3 + k * 1.2, 3.6, 0); K.box('cloth', i ? 0x3a7a8a : 0xb84a32, 6, 0.08, 2.5, 0, 3, 4.2, 0, 0.2); K.col(0, 0, 3.6); } else tent(K, i === 2 ? 0xc8a070 : 0xa85a3a, 1.3); }));
    this.ring(16, 1, 3, (x, z) => K.at(x, 0, z, 0, () => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.beam('wood', DWOOD, [sx * 2, 0, sz * 2], [sx * 1.5, 6, sz * 1.5], 0.3); K.cyl('wood', WOOD, 2.4, 2.4, 3.5, 0, 6, 0, 14); K.cone('roof', 0x6a4a3a, 2.7, 1.6, 0, 9.5, 0, 14); K.col(0, 0, 2.2); }), 4);
    this.ring(9, 2, 2, (x, z, ry) => K.at(x, 0, z, ry + 1, () => cart(K)), 2.2);
  }
  b_mesaTop(K, S, r) {
    const SS = 0xd8a070; dais(K, 19, SS, [1, 0.65, 0.2], 8);
    for (let i = 0; i < 10; i++) { const a = K.entry + (i + 0.5) / 10 * 6.283; const x = Math.sin(a) * 22, z = Math.cos(a) * 22; K.box('stone', SS, 2.6, 1.5, 2.6, x, 0.5, z, a); K.cyl('stone', SS, 0.7, 1.1, 9 + (i % 2) * 4, x, 1, z, 4, 0, 0, a + 0.78); K.cone('metal', GOLD, 1.0, 2, x, 10 + (i % 2) * 4, z, 4, a + 0.78); K.col(x, z, 1.4); }
    const back = K.entry + Math.PI; K.at(Math.sin(back) * 31, -6, Math.cos(back) * 31, back + Math.PI, () => { K.box('stone', 0xa87850, 24, 60, 18, 0, -28, 0); for (let i = 0; i < 5; i++) K.box('stone', i % 2 ? 0xc89060 : SS, 22 - i * 4, 4 + (i ? 0 : 10), 16 - i * 2.5, 0, i ? 6 + i * 4 : 1, 0); K.box('stone', SS, 6, 5, 5, 0, 26.5, 0); K.add('magic', new THREE.TorusGeometry(4, 0.5, 8, 32), [1, 0.6, 0.15], 0, 35, 0); K.ball('magic', [1, 0.7, 0.2], 2, 0, 35, 0, 1, 2); for (let i = 0; i < 12; i++) K.box('magic', [1, 0.6, 0.15], 0.4, 2, 0.4, Math.cos(i * 0.5236) * 6, 35 + Math.sin(i * 0.5236) * 6, 0, 0, 0, i * 0.5236 - 1.57); K.col(0, 0, 9); });
    this.lights.push({ p: V(S.x, S.y + 8, S.z), c: 0xffa040, i: 40 });
  }
  b_fossil(K, S, r) { K.at(-Math.sin(K.entry) * 8, -1.5, -Math.cos(K.entry) * 8, K.entry + 1.57, () => { ribs(K, 1.7); K.col(0, 20, 4); }); for (let i = 0; i < 8; i++) { const a = r() * 6.28, d = 14 + r() * 10; K.beam('plain', BONE, [Math.sin(a) * d, 0.2, Math.cos(a) * d], [Math.sin(a) * d + 3, 0.4, Math.cos(a) * d + 1], 0.3, true); } }
  // ---------- volcano ----------
  b_forge(K, S, r) {
    this.campAt(K, 12, [1, 0.4, 0.15]);
    this.ring(19, 4, 6, (x, z, ry, i) => K.at(x, 0, z, ry, () => { if (i === 0) { K.cyl('stone', 0x4a4040, 3, 5, 9, 0, -1, 0, 10); K.cyl('stone', 0x3a3232, 1.5, 2.2, 12, 0, 8, 0, 10); K.box('magic', [1, 0.4, 0.05], 3, 3, 0.5, 0, 1.8, 4.4); K.cyl('magic', [1, 0.4, 0.05], 1.3, 1.3, 0.2, 0, 20, 0, 10); K.col(0, 0, 5); this.emitters.push({ p: K.w(0, 20, 0), kind: 'smoke' }); this.lights.push({ p: K.w(0, 3, 7), c: 0xff6020, i: 50 }); }
      else house(K, { w: 7, d: 6, wall: 0x5a5050, wm: 'stone', roof: 0x2e2a2e, rh: 2.4 }); }));
    K.box('stone', 0x4a4040, 1.4, 0.8, 1, 0, 0.4, 0); K.box('metal', IRON, 1.8, 0.5, 0.7, 0, 1.3, 0); K.box('metal', IRON, 0.7, 0.5, 0.5, 0, 1, 0); K.col(0, 0, 1);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; const x = Math.sin(a) * 10, z = Math.cos(a) * 10; if (!nearPath(S.x + x, S.z + z, 4) && !nearCollider(S.x + x, S.z + z, 1)) torch(K, x, z); }
  }
  b_caldera(K, S, r) {
    dais(K, 22, 0x3a3234, [1, 0.35, 0.05], 8);
    for (let i = 0; i < 12; i++) { const a = K.entry + (i + 0.5) / 12 * 6.283; const x = Math.sin(a) * 27, z = Math.cos(a) * 27; const h = 10 + (i % 3) * 6; K.add('flat', new THREE.CylinderGeometry(0.2, 2.6, h, 5), 0x1c1820, x, h / 2 - 2, z, 0.2, a, 0); K.crystal([1, 0.35, 0.05], 5, x * 0.9, -0.5, z * 0.9, -0.3, a, 'magic'); K.col(x, z, 2.4); }
    this.lights.push({ p: V(S.x, S.y + 8, S.z), c: 0xff5010, i: 60 }); this.emitters.push({ p: V(S.x, S.y + 1, S.z), kind: 'embers' });
  }
  // ---------- old valley ----------
  b_hamlet(K, S, r) {
    this.campAt(K, 14, [0.6, 1, 0.5]); K.at(6, 0, 6, 0, () => well(K));
    const H = ['house1', 'house2', 'house3', 'house1', 'house2'];
    this.ring(27, 5, 8, (x, z, ry, i) => this.put(H[i], x, z, ry, 0.85, 5.5, 0));
    this.ring(15, 2, 2, (x, z, ry) => { this.put('stand', x, z, ry, 1.5, 1.2); this.put('crate', x + 2, z, ry, 2); }, 2.5);
    // crop fields
    this.ring(58, 3, 12, (x, z, ry, i) => K.at(x, 0, z, ry, () => { for (let a = -6; a <= 6; a++) for (let b = -4; b <= 4; b++) { const px = a * 1.6, pz = b * 2; const y = K.gy(px, pz); if (i === 0) K.cone('plain', 0xd8b040, 0.5, 1.3, px, y - 0.1, pz, 5); else if (i === 1) K.ball('plain', 0x5a9a3a, 0.5, px, y + 0.2, pz, 0.8, 0); else if ((a + b) % 2) K.ball('plain', 0xe87a20, 0.5, px, y + 0.3, pz, 0.8, 1); else K.ball('plain', 0x4a7a2a, 0.45, px, y + 0.1, pz, 0.5, 0); }
      fence(K, [[-11, -10], [11, -10], [11, 10], [-11, 10], [-11, -4]]); const y = K.gy(0, 0); K.box('wood', DWOOD, 0.15, 3, 0.15, 0, y + 1.5, 0); K.box('wood', DWOOD, 2, 0.12, 0.12, 0, y + 2.2, 0); K.box('cloth', 0xa03a3a, 0.8, 1, 0.4, 0, y + 1.9, 0); K.ball('plain', 0xd8c090, 0.3, 0, y + 2.8, 0); K.cone('plain', 0xc8a040, 0.6, 0.4, 0, y + 3, 0, 8); }), 1);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + 0.2; const x = Math.sin(a) * 18, z = Math.cos(a) * 18; if (!nearPath(S.x + x, S.z + z, 4) && !nearCollider(S.x + x, S.z + z, 1)) lamp(K, x, z); }
    this.ring(20, 6, 1.5, (x, z) => K.cyl('plain', 0xd8b860, 0.9, 0.9, 1.4, x, 0.85, z, 10, 0, Math.PI / 2, x), 3.3);
  }
  b_circle(K, S, r) {
    for (let i = 0; i < 10; i++) { const a = K.entry + (i + 0.5) / 10 * 6.283; const x = Math.sin(a) * 13, z = Math.cos(a) * 13; K.box('stone', 0x8a8a90, 2, 6.5, 1.2, x, 2.8, z, a, 0.04 * (i % 3 - 1)); K.box('magic', [0.5, 0.6, 1], 0.3, 2.2, 0.1, x * 0.95, 3, z * 0.95, a); K.col(x, z, 1.2);
      if (i % 2 === 0) { const b = a + 0.314; K.box('stone', 0x8a8a90, 9.5, 1, 1.3, Math.sin(b) * 12.4, 6.5, Math.cos(b) * 12.4, b); } }
    K.cyl('stone', 0x8a8a90, 2.5, 3, 1, 0, -0.2, 0, 10); K.add('magic', new THREE.TorusGeometry(1.6, 0.35, 8, 24, 4.2), [0.6, 0.7, 1], 0, 4, 0, 0, 0, 0.8); K.col(0, 0, 2.6);
    this.lights.push({ p: V(S.x, S.y + 5, S.z), c: 0x8090ff, i: 40 });
  }
  b_grove(K, S, r) {
    for (let i = 0; i < 8; i++) { const a = K.entry + (i + 0.5) / 8 * 6.283; this.put('kitakami-shrine-lantern', Math.sin(a) * 12, Math.cos(a) * 12, a, 1.1, 0.6); }
    K.add('plain', new THREE.TorusGeometry(3.3, 0.35, 6, 20).rotateX(Math.PI / 2), 0xd8c890, 0, 4, 0); for (let i = 0; i < 8; i++) K.box('plain', WHITE, 0.4, 1, 0.05, Math.sin(i * 0.785) * 3.6, 3.3, Math.cos(i * 0.785) * 3.6, i * 0.785);
    for (let i = 0; i < 30; i++) { const a = r() * 6.28, d = 5 + r() * 12; K.ball('magic', i % 2 ? [0.4, 1, 0.6] : [1, 0.9, 0.4], 0.12 + r() * 0.1, Math.sin(a) * d, 0.5 + r() * 5, Math.cos(a) * d, 1, 0); }
    this.lights.push({ p: V(S.x + 5, S.y + 4, S.z), c: 0x80ffa0, i: 30 });
  }
  b_shrine(K, S, r) {
    K.at(0, 0, 0, K.entry, () => {
      K.at(0, 0, -6, 0, () => { K.box('stone', STONE, 10, 3, 8, 0, 0, 0); K.box('wood', 0x8a4a2a, 7, 4, 5, 0, 3.5, 0); for (let i = 0; i < 4; i++) K.cyl('plain', RED, 0.25, 0.25, 4.5, -4.5 + i * 3, 1.5, 3.5, 8); K.gable('roof', 0x2e4a4a, 10, 3.5, 8, 0, 6, 0, 0, 'wood', 0x8a4a2a); K.box('metal', GOLD, 11, 0.3, 0.4, 0, 9.6, 0); K.box('win', 0xffc070, 3, 2.5, 0.2, 0, 3.2, 2.55); K.col(0, 0, 5); });
      K.at(0, 0, 8, 0, () => torii(K, 1.1)); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const p = K.w(s * 4, 0, 2 + i * 10); this.glb('kitakami-shrine-lantern', p.x, p.z, 0, 1.1, 0.6); }
    });
  }

  // ---------- cliffs ----------
  cliff(c) {
    const r = this.r; const dx = Math.cos(c.a), dz = Math.sin(c.a); const ry = Math.atan2(-dx, -dz); // local +z points out of the cliff
    const grp = new THREE.Group(); this.group.add(grp); this.cur = grp; const K = this.K = new Kit(c.x, c.y, c.z, ry);
    const b = biomeAt(c.x, c.z);
    if (c.kind === 'falls') {
      // ribbon following the cliff profile
      const pos = [], uv = [], idx = []; const N = 24, Wd = 6; let lip = 0; for (let s = 0; s < 30; s++) if (K.gy(0, -s) > c.H - 4) { lip = s; break; } if (!lip) lip = 8;
      const topY = Math.min(c.H + 1, Math.max(c.H - 4, K.gy(0, -lip - 3))) + 0.4; const prof = []; for (let i = 0; i <= N; i++) { const t = i / N; let al, y; if (t < 0.25) { al = lerp(lip + 14, lip, t / 0.25); y = topY; } else { const u = (t - 0.25) / 0.75; y = lerp(topY, -1.2, u); al = lip - 1 - Math.sqrt(u) * (lip + 3); while (K.gy(0, -al) > y - 0.8 && al > -8) al -= 0.5; } prof.push([al, y]); }
      for (let i = 1; i <= N; i++) prof[i][0] = Math.min(prof[i][0], prof[i - 1][0]);
      prof.forEach(([al, y], i) => { for (let j = 0; j <= Wd; j++) { const u = j / Wd; const w = c.w * (0.8 + (i / N) * 0.4); pos.push((u - 0.5) * w, y, -al + Math.sin(u * 3.14) * 0.8); uv.push(u, 1 - i / N); } });
      for (let i = 0; i < N; i++) for (let j = 0; j < Wd; j++) { const a = i * (Wd + 1) + j, d = a + Wd + 1; idx.push(a, d, a + 1, a + 1, d, d + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.applyMatrix4(K.base);
      const kind = c.lava ? 'lava' : c.ice ? 'ice' : 'water'; const m = new THREE.Mesh(g, fallsMat(kind)); m.renderOrder = 7; grp.add(m);
      const foot = -prof[N][0];
      if (!c.lava) { const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), poolMat(c.ice)); pool.scale.set(17, 1, 13.5); pool.rotation.y = ry; pool.position.copy(K.w(0, -0.25, 9)); pool.renderOrder = 6; grp.add(pool); }
      for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; const x = Math.cos(a) * 17, z = 9 + Math.sin(a) * 13.5; if (z < 2 || Math.abs(x) < 5 && z > 15) continue; K.rock(0xffffff, 1.2 + r() * 1.8, x, K.gy(x, z), z, 0.8, i, 'rock'); }
      for (const s of [-1, 1]) { K.rock(0xffffff, 5, s * (c.w * 0.6 + 4), 1, 1, 1.4, s + 3, 'rock'); K.rock(0xffffff, 4, s * (c.w * 0.55 + 3), topY - 1, -lip - 3, 1, s + 5, 'rock'); } K.rock(0xffffff, c.w * 0.9, 0, topY, -lip - 18, 0.8, 2, 'rock');
      if (c.ice) for (let i = 0; i < 14; i++) K.crystal([0.5, 0.8, 1], 3 + r() * 6, (r() - 0.5) * 30, -1, 2 + r() * 14, (r() - 0.5) * 0.8, r() * 6);
      this.emitters.push({ p: K.w(0, 0, foot + 2), kind: c.lava ? 'embers' : c.ice ? 'none' : 'mist', w: c.w });
      if (c.lava) this.lights.push({ p: K.w(0, 6, 10), c: 0xff5010, i: 80 });
    } else {
      // walk-in cave mouth built against the rock
      const glowC = { canyon: [1, 0.6, 0.2], snow: [0.3, 0.7, 1], grave: [0.7, 0.3, 1], volcano: [1, 0.3, 0.05] }[b] || [0.3, 1, 0.6];
      const inner = new THREE.CylinderGeometry(5.5, 6, 14, 14, 4, true, -Math.PI / 2, Math.PI); inner.rotateX(-Math.PI / 2); { const p = inner.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + noise(p.getX(i) * 0.4, p.getZ(i) * 0.4 + p.getY(i) * 0.3) * 0.12; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 1.05, p.getZ(i)); } inner.scale(-1, 1, 1); }
      const ig = inner.toNonIndexed(); ig.computeVertexNormals(); K.add('cloth', ig, 0x2a2624, 0, -0.3, 4);
      K.add('plain', new THREE.CircleGeometry(6.5, 14), 0x050505, 0, 0, -2); K.add('plain', new THREE.CircleGeometry(6, 14).rotateX(-Math.PI / 2), 0x1a1816, 0, 0.12, 4, 0, 0, 0, 1, 1, 1.3);
      for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI; K.rock(0xffffff, 3.2 + r() * 0.8, Math.cos(a) * 9.2, Math.sin(a) * 9 - 0.5, 10 - (i % 2), 1, i, 'rock'); K.rock(0xffffff, 5, Math.cos(a) * 11, Math.sin(a) * 10.5, 3, 1.1, i + 2, 'rock'); }
      for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) K.col(s * 8, i * 3 - 1, 2.4); K.rock(0xffffff, 6, s * 15, 2, 4, 1.3, s + 4, 'rock'); K.col(s * 15, 4, 5); }
      K.col(0, -5, 5);
      for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1; K.crystal(glowC, 1 + r() * 2.5, s * (3 + r() * 1.5), -0.3, -2 + r() * 9, -s * 0.0 + 0.4, s > 0 ? -1.57 : 1.57, 'magic'); }
      if (c.id === 'mine') { for (let i = 0; i < 3; i++) { const z = 11 - i * 4.5; for (const s of [-1, 1]) K.box('wood', WOOD, 0.5, 5, 0.5, s * 3.6, 2.5, z); K.box('wood', WOOD, 8.4, 0.6, 0.6, 0, 5, z); } for (const s of [-1, 1]) K.box('metal', 0x555555, 0.12, 0.12, 22, s * 0.8, 0.15, 8); for (let i = 0; i < 14; i++) K.box('wood', DWOOD, 2.4, 0.1, 0.4, 0, 0.06, -2 + i * 1.5); K.at(4, 0, 17, 0.5, () => { K.box('metal', 0x6a4a3a, 1.8, 1.2, 2.6, 0, 1, 0); for (let i = 0; i < 5; i++) K.rock(0xd8a840, 0.4, (r() - 0.5), 1.7, -0.8 + r() * 1.6, 1, i); K.col(0, 0, 1.4); }); }
      else for (const s of [-1, 1]) torch(K, s * 6, 15, glowC, K.gy(s * 6, 15));
      this.lights.push({ p: K.w(0, 3, 5), c: new THREE.Color(...glowC).getHex(), i: 40 });
      this.caches.push(K.w(0, 0, 4));
    }
    K.build(this.mats, grp); this.chunks.push({ g: grp, c: V(c.x, c.y, c.z), far: 900 });
  }
  bridge(b) {
    const len = Math.hypot(b.bx - b.ax, b.bz - b.az), ry = Math.atan2(b.bx - b.ax, b.bz - b.az); const K = new Kit(b.ax, b.y, b.az, ry); const arch = 1.6; const yAt = t => Math.sin(t * Math.PI) * arch;
    const n = Math.round(len / 2);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, z = t * len, y = yAt(t), sl = -Math.atan(Math.cos(t * Math.PI) * Math.PI * arch / len);
      K.box('wood', i % 2 ? WOOD : 0x7a4e30, 6, 0.3, len / n + 0.1, 0, y - 0.15, z, 0, sl);
      for (const s of [-1, 1]) { K.box('wood', DWOOD, 0.3, 0.5, len / n + 0.1, s * 3, y - 0.4, z, 0, sl); K.box('wood', DWOOD, 0.15, 0.15, len / n + 0.15, s * 3, y + 1.1, z, 0, sl); if (i % 2 === 0) K.box('wood', DWOOD, 0.22, 1.3, 0.22, s * 3, y + 0.55, z); } }
    for (const t of [0.3, 0.7]) { K.box('stone', STONE, 7, 10, 2, 0, yAt(t) - 5.4, t * len); }
    for (const t of [0, 1]) for (const s of [-1, 1]) { K.box('stone', STONE, 1.2, 4, 1.2, s * 3.6, 0, t * len); K.ball('win', 0xffc070, 0.4, s * 3.6, 2.4, t * len); }
    this.decks.push({ ax: b.ax, az: b.az, bx: b.bx, bz: b.bz, y0: b.y, y1: b.y, w: 3, arch });
    this.chunks.push({ g: K.build(this.mats, this.group), c: V((b.ax + b.bx) / 2, b.y, (b.az + b.bz) / 2), far: 700 });
  }
  nooks() {
    const tint = { meadow: STONE, snow: 0x9aa4b4, volcano: 0x4a4044, swamp: 0x70785e, canyon: 0xd09a68, coast: 0xd8ccb0, grave: DSTONE };
    const glow = { meadow: [0.4, 0.9, 0.6], snow: [0.4, 0.8, 1], volcano: [1, 0.4, 0.1], swamp: [0.5, 1, 0.3], canyon: [1, 0.65, 0.2], coast: [0.3, 0.8, 1], grave: [0.7, 0.3, 1] };
    NOOKS.forEach((n, i) => {
      const r = rng(n.seed + 1); const grp = new THREE.Group(); this.group.add(grp); this.cur = grp; const K = this.K = new Kit(n.x, n.y, n.z, r() * 6.28); const st = tint[n.b], gl = glow[n.b];
      switch (n.kind) {
        case 'camp': campfire(K, 0, 0); K.at(4, K.gy(4, 0), 0, -1.57, () => tent(K, [0xc8452f, 0x2f7fc8, 0xd8a030, 0x4a8a4a][i % 4])); K.at(-3, K.gy(-3, 3), 3, 2.3, () => tent(K, 0x8a7a60, 0.9)); for (let k = 0; k < 2; k++) K.cyl('wood', WOOD, 0.25, 0.25, 2, -1.5 + k * 3, 0.2, -2.6, 7, 0, Math.PI / 2); K.box('wood', WOOD, 1, 1, 1, 2, 0.5, 4, 0.4); break;
        case 'ruin': for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283, x = Math.sin(a) * 7, z = Math.cos(a) * 7; pillar(K, x, z, 2 + r() * 5, st, 0.7, r() < 0.6, K.gy(x, z) - 0.3); } K.box('stone', st, 8, 1, 1.2, 0, 6.6, 0); for (const s of [-1, 1]) pillar(K, s * 3.4, 0, 5.2, st, 0.7); for (let k = 0; k < 6; k++) { const x = (r() - 0.5) * 14, z = (r() - 0.5) * 14; K.box('stone', st, 1.5, 1, 1, x, K.gy(x, z) + 0.2, z, r() * 3, 0.2); } break;
        case 'stones': for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283, x = Math.sin(a) * 6, z = Math.cos(a) * 6; K.add('flat', rockG(k), st, x, K.gy(x, z) + 1.2, z, 0, a, 0.1, 1, 3, 0.8); K.col(x, z, 1); } for (let k = 0; k < 5; k++) K.crystal(gl, k ? 2 : 4.5, Math.sin(k * 1.5) * (k ? 0.8 : 0), -0.3, Math.cos(k * 1.5) * (k ? 0.8 : 0), k ? 0.5 : 0, k * 1.5, 'magic'); K.col(0, 0, 1.3); break;
        case 'cart': cart(K); K.at(4, K.gy(4, 2), 2, 1, () => { for (let k = 0; k < 4; k++) K.box('wood', WOOD, 1.1, 1.1, 1.1, (k % 2) * 1.2, 0.5 + (k > 2 ? 1.1 : 0), k === 2 ? 1.2 : 0, k); K.col(0.5, 0.5, 1.5); }); for (let k = 0; k < 3; k++) K.cyl('wood', 0x6a4a2a, 0.45, 0.45, 1.2, -3 - k * 0.9, K.gy(-3 - k, -1) - 0.1, -1 + (k % 2), 10); lamp(K, -2, 3); break;
        case 'shrine': if (n.b === 'meadow' || n.b === 'snow' || n.b === 'swamp') { K.at(0, 0, 4, 0, () => torii(K, 0.8)); K.box('stone', st, 3, 1.6, 3, 0, 0.4, -2); K.box('wood', WOOD, 1.8, 1.6, 1.6, 0, 2, -2); K.gable('roof', 0x2e4a4a, 2.4, 1, 2.2, 0, 2.8, -2, 0, 'wood', WOOD); K.col(0, -2, 1.6); } else { K.cyl('stone', st, 3, 3.5, 1.5, 0, -0.7, 0, 8); K.cyl('stone', st, 0.5, 1, 7, 0, 0.8, 0, 4); K.ball('magic', gl, 0.7, 0, 8.8, 0); K.col(0, 0, 2); for (let k = 0; k < 4; k++) torch(K, Math.sin(k * 1.57 + 0.7) * 5, Math.cos(k * 1.57 + 0.7) * 5, gl); } break;
        case 'tower': tower(K, 8 + r() * 8, st, [0x3a5a9a, 0x8a3a2a, 0x3a6a4a][i % 3], 2.8, r() < 0.5); break;
        case 'well': well(K); fence(K, [[-6, -5], [6, -5], [6, 5]]); K.at(-4, K.gy(-4, 2), 2, 0.5, () => { K.box('wood', WOOD, 2, 0.1, 0.6, 0, 0.5, 0); for (const s of [-1, 1]) K.box('wood', DWOOD, 0.1, 0.5, 0.5, s * 0.8, 0.25, 0); }); for (let k = 0; k < 3; k++) K.cyl('plain', 0xd8b860, 0.8, 0.8, 1.3, 3 + k * 0.3, K.gy(3, -3 + k * 2) + 0.75, -3 + k * 2.2, 10, 0, Math.PI / 2); break;
        case 'bones': K.at(0, -0.8, 0, 0, () => ribs(K, 0.9)); break;
      }
      if (i % 2 === 0) this.caches.push(K.w(1.5, 0, 5.5));
      K.build(this.mats, grp); this.chunks.push({ g: grp, c: V(n.x, n.y, n.z), far: 450 });
    });
  }
  roadside() {
    // lanterns and signposts along the trails, batched per 300 m cell
    const cells = new Map(); const kitAt = (x, z) => { const k = Math.floor(x / 300) + ',' + Math.floor(z / 300); if (!cells.has(k)) cells.set(k, new Kit(0, 0, 0)); return cells.get(k); };
    for (const t of trails) for (let i = 6; i < t.pts.length - 4; i += 11) {
      const [ax, az] = t.pts[i], [bx, bz] = t.pts[i + 1]; const l = Math.hypot(bx - ax, bz - az) || 1; const s = (i / 11 | 0) % 2 ? 1 : -1; const x = ax - (bz - az) / l * 5.5 * s, z = az + (bx - ax) / l * 5.5 * s; const y = getHeight(x, z);
      if (y < 0.2 || nearSite(x, z, 5) || Math.abs(y - getHeight(ax, az)) > 2.5 || nearCollider(x, z, 1)) continue; const b = biomeAt(x, z); const K = kitAt(x, z);
      if (b === 'grave') torch(K, x, z, [0.6, 0.3, 1], y, 0.8); else if (b === 'volcano') torch(K, x, z, [1, 0.4, 0.1], y, 0.8); else if (b === 'canyon') { for (let k = 0; k < 3; k++) K.rock(0xb07a50, 0.8 - k * 0.2, x, y + 0.3 + k * 0.7, z, 0.7, k + i); K.ball('win', 0xffb050, 0.2, x, y + 2.2, z); }
      else lamp(K, x, z, b === 'swamp' ? 0xa0ff90 : b === 'snow' ? 0xffd090 : 0xffb050, y);
      if (i === 6) { K.box('wood', DWOOD, 0.2, 3, 0.2, x + 1.5, y + 1.3, z); K.box('wood', WOOD, 1.8, 0.4, 0.1, x + 1.5, y + 2.4, z, Math.atan2(bx - ax, bz - az)); K.box('wood', WOOD, 1.5, 0.4, 0.1, x + 1.5, y + 1.9, z, Math.atan2(bx - ax, bz - az) + 1.2); }
    }
    for (const [k, K] of cells) { const [i, j] = k.split(',').map(Number); this.chunks.push({ g: K.build(this.mats, this.group), c: V(i * 300 + 150, 40, j * 300 + 150), far: 600 }); }
  }
  scatterWorld() {
    const r = this.r; const K = new Kit(0, 0, 0);
    // sailboats offshore and sea stacks
    for (let i = 0; i < 7; i++) { const x = -200 + i * 130 + r() * 60, z = 720 + r() * 250; K.at(x, -0.5, z, r() * 6, () => { K.stack.push(K.M.clone().multiply(new THREE.Matrix4().makeScale(2.5, 2.5, 2.5))); boat(K, 0x6a4a30, 0xfff8ec); K.stack.pop(); }); }
    for (let i = 0; i < 14; i++) { const x = -250 + r() * 950, z = shoreZ(x) + 50 + r() * 120; if (Math.hypot(x - SITES.isle.x, z - SITES.isle.z) < 70 || Math.abs(x - 50) < 40) continue; const s = 5 + r() * 8; K.add('rock', rockCache['r' + i % 5].clone(), 0xffffff, x, s * 0.4, z, 0, i, 0, s, s * (1.5 + r() * 1.5), s); K.rock(0xffffff, s * 0.6, x + s, 0, z + 3, 1.2, i + 1, 'rock'); if (z < 700) addCollider(x, z, s * 0.8); }
    // canyon arches spanning the gorges
    for (const [x, z, ry] of [[538, 160, 0.15], [548, -100, -0.3], [440, 300, 1.2], [588, 400, 0.2]]) K.at(x, getHeight(x, z), z, ry, () => { for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI; K.add('rock', rockCache['r' + i % 5].clone(), 0xffffff, Math.cos(a) * 24, Math.sin(a) * 24 - 2, 0, 0, i, 0, 6 + (1 - Math.sin(a)) * 4, 6, 7); } K.col(-24, 0, 8); K.col(24, 0, 8); });
    // scattered graves and frozen lake
    for (let i = 0; i < 500; i++) { const x = -700 + r() * 260, z = -150 + r() * 400; if (biomeAt(x, z) !== 'grave' || noise(x * 0.02, z * 0.02) < 0.3 || nearPath(x, z, 6) || nearSite(x, z, 10) || nearCollider(x, z, 2) || getNormal(x, z).y < 0.9) continue; grave(K, x, z, r); }
    // giant ice spires in the heights
    for (let i = 0; i < 40; i++) { const x = -720 + r() * 300, z = -540 + r() * 360; if (biomeAt(x, z) !== 'snow' || nearPath(x, z, 25) || nearSite(x, z, 20)) continue; const y = getHeight(x, z); for (let k = 0; k < 4; k++) K.crystal([0.5, 0.78, 1], k ? 6 + r() * 8 : 16 + r() * 12, x + (r() - 0.5) * 5, y - 2, z + (r() - 0.5) * 5, k ? 0.5 : 0.1, r() * 6); addCollider(x, z, 3); }
    // obsidian shards in the wastes
    for (let i = 0; i < 40; i++) { const x = 360 + r() * 350, z = -540 + r() * 420; if (biomeAt(x, z) !== 'volcano' || nearPath(x, z, 25) || nearSite(x, z, 20) || lavaAt(x, z) > 0) continue; const y = getHeight(x, z); for (let k = 0; k < 4; k++) K.crystal(k === 3 ? [1, 0.35, 0.05] : 0x1a1620, k ? 6 + r() * 8 : 14 + r() * 14, x + (r() - 0.5) * 5, y - 2, z + (r() - 0.5) * 5, k ? 0.5 : 0.15, r() * 6, k === 3 ? 'magic' : 'flat'); addCollider(x, z, 3); }
    this.chunks.push({ g: K.build(this.mats, this.group), c: V(), far: 1e9 });
  }

  groundAt(x, z, h) {
    for (const d of this.decks) { const ex = d.bx - d.ax, ez = d.bz - d.az, L2 = ex * ex + ez * ez; const t = ((x - d.ax) * ex + (z - d.az) * ez) / L2; if (t < -0.02 || t > 1.02) continue; const px = d.ax + ex * t - x, pz = d.az + ez * t - z; if (px * px + pz * pz < d.w * d.w) h = Math.max(h, lerp(d.y0, d.y1, t) + (d.arch ? Math.sin(clamp(t) * Math.PI) * d.arch : 0)); }
    return h;
  }
  cull(cam) {
    const D = this.world.detail; this.culledFor = D; this.world.onDetail = () => this.cull(this.world.camera.position);
    for (const c of this.chunks) {
      const d = c.c.distanceTo(cam);
      if (!D) { c.g.visible = d < c.far; if (c.casters) for (const m of c.casters) m.castShadow = true; continue; }
      if (!c.casters) { c.casters = []; c.g.traverse(o => { if (o.isMesh && o.castShadow) c.casters.push(o); }); const b = new THREE.Box3().setFromObject(c.g); c.box = b; c.rad = b.isEmpty() ? 0 : Math.min(250, Math.hypot(b.max.x - b.min.x, b.max.z - b.min.z) / 2); }
      c.g.visible = d < Math.min(c.far, Math.max(c.far * D.landmark, D.landmarkMin + c.rad));
      const sh = c.g.visible && !c.box.isEmpty() && c.box.distanceToPoint(cam) < D.landmarkShadow; for (const m of c.casters) m.castShadow = sh;
    }
  }
  update(dt, cam) {
    for (const f of this.anim) f(dt);
    this.t = (this.t || 0) - dt;
    if (this.t <= 0 || !this.lastC || this.lastC.distanceToSquared(cam) > 400 || this.culledFor !== this.world.detail) {
      this.t = 0.5; (this.lastC ||= V()).copy(cam);
      this.cull(cam);
      let best = null, bd = 120; for (const l of this.lights) { const d = l.p.distanceTo(cam); if (d < bd) { bd = d; best = l; } } this.cur_l = best; if (best) { this.light.position.copy(best.p); this.light.color.set(best.c); }
    }
    const l = this.cur_l; this.light.intensity = l ? l.i * (0.3 + U.uNight.value * 1.2) * smooth(120, 60, l.p.distanceTo(cam)) : 0;
  }
}
export const KIT = { Kit, house, lamp, fire, clutter, bunting, torch, fence, pillar, tent, campfire, cart, torii, tower, grave, waystone, dais };
