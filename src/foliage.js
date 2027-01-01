import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, rng, noise, fbm, smooth, clamp, lerp, patch, canvasTex, CLOUD_SHADOW } from './util.js';
import { nearPath, TERRAIN_GLSL, TLIGHT_GLSL, tlight, GRASS_COL_GLSL, getHeight, getNormal, splatAt, forestMask, foothillMask, lakeDist, tallGrass, tallAt, L, ARENA_R, biomeAt, frontier, nearSite, lavaAt, BOUNDS, inBounds } from './terrain.js';
import { shoreZ, riverDist } from './biomes.js';

const WIND_GLSL = `
vec2 windAt(vec2 p){
  float g = texture2D(uNoise, p * 0.012 - uWind.xy * uTime * 0.06).r;
  float gust = smoothstep(0.35, 0.8, g);
  float f = sin(uTime * 2.3 + p.x * 0.7 + p.y * 0.5) * 0.25 + sin(uTime * 3.7 + p.y * 1.3) * 0.12;
  return uWind.xy * (0.15 + gust * 0.9 + f) * uWind.z;
}`;

// ---------------- Grass ----------------
function bladeGeo(segs, blades, spread, seed) {
  const r = rng(seed); const pos = [], off = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const ox = (r() - 0.5) * spread, oz = (r() - 0.5) * spread, rot = r() * 6.283, hs = 0.6 + r() * 0.6; const base = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      if (s < segs) { pos.push(-1, t, hs, 1, t, hs); off.push(ox, oz, rot, ox, oz, rot); } else { pos.push(0, t, hs); off.push(ox, oz, rot); }
    }
    for (let s = 0; s < segs - 1; s++) { const a = base + s * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const a = base + (segs - 1) * 2; idx.push(a, a + 1, a + 2);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aOff', new THREE.Float32BufferAttribute(off, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx); return g;
}

function grassMaterial(key, { tile, height, width, tall = false, world = false }) {
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  return patch(mat, key, {
    uniforms: { uTile: { value: tile }, uCenter: { value: new THREE.Vector2() } },
    vHead: `${TERRAIN_GLSL}${GRASS_COL_GLSL}${WIND_GLSL} attribute vec3 aOff; attribute vec4 aInst; uniform float uTile; uniform vec2 uCenter; varying vec3 vGC; varying float vT; varying float vGust;`,
    vProject: `
      ${world ? 'vec2 cell = aInst.xy;' : 'vec2 cell = aInst.xy * uTile; cell = uCenter + mod(cell - uCenter + uTile*0.5, uTile) - uTile*0.5;'}
      vec2 root = cell + aOff.xy;
      vec4 sp = texture2D(uSplat, tUv(root));
      float camD = distance(root, cameraPosition.xz);
      float t = position.y; vT = t;
      ${world ? 'float sc = aInst.z * smoothstep(170.0, 110.0, camD);' : `float sc = smoothstep(0.15, 0.6, sp.a - aInst.z*0.3) * smoothstep(0.62, 0.4, sp.r - aInst.z*0.1) * smoothstep(uTile*0.5, uTile*0.32, camD) * (1.0 - sp.b*0.5);`}
      float H = ${height.toFixed(2)} * position.z * sc * ${tall ? '(0.8 + 0.4*texture2D(uNoise, root*0.05).g)' : '(0.45 + 1.0*texture2D(uNoise, root*0.02).g)'};
      float W = ${width.toFixed(3)} * (1.0 - t*t*0.9) * sc * (1.0 + camD*${tall ? '0.03' : '0.012'});
      float y0 = texture2D(uHeight, tUv(root)).r - 0.05;
      float rot = aOff.z + aInst.w;
      vec2 side = vec2(cos(rot), sin(rot)); vec2 fwd = vec2(-side.y, side.x);
      vec2 wd = windAt(root); vGust = length(wd);
      float squash = 0.0; vec2 bend = (${tall ? 'normalize(aOff.xy + 0.01) * 0.32 + fwd * 0.2' : 'fwd * 0.35'}) + wd * ${tall ? '0.45' : '0.6'};
      for (int i=0;i<8;i++){ vec4 pu = uPush[i]; if (pu.w > 0.0) { vec2 dv = root - pu.xz; float d = length(dv); float jit = (fract(aOff.z*3.7 + aInst.w) - 0.5) * 0.5; float k = smoothstep(pu.w, pu.w*0.25, d + jit) * step(abs(pu.y - y0), 3.0); bend += dv / max(d, 0.05) * k * ${tall ? '0.8' : '0.5'}; squash = max(squash, k * (pu.w > 2.5 ? ${tall ? '1.5' : '0.7'} : ${tall ? '0.8' : '1.1'})); } }
      ${tall ? 'squash = max(squash, smoothstep(3.5, 1.0, camD) * smoothstep(3.2, 1.8, cameraPosition.y - y0));' : ''}
      float bl = length(bend); bend /= max(1.0, bl / 1.3); float Hs = H * (1.0 - squash * ${tall ? '0.45' : '0.4'});
      vec3 wp = vec3(root.x, y0, root.y);
      wp.xz += side * position.x * W + bend * t * t * Hs;
      wp.y += t * Hs * (1.0 - 0.3 * min(bl, 1.3) * t);
      vec3 gc = grassColor(root, sp.g);
      ${tall ? 'gc = mix(gc, vec3(0.05, 0.17, 0.06), 0.7 * (1.0 - textureLod(uBiomeB, tUv(root), 0.0).a * 0.8));' : ''}
      vGC = gc * (0.8 + 0.4 * fract(aOff.z * 7.13 + aInst.w));
      vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
      gl_Position = projectionMatrix * mvPosition;`,
    fHead: `${CLOUD_SHADOW}${TLIGHT_GLSL} varying vec3 vGC; varying float vT; varying float vGust;`,
    fColor: `vec3 tip = vGC * ${tall ? 'vec3(1.7, 1.8, 1.1) + vec3(0.06,0.07,0.015)' : 'vec3(1.35, 1.3, 0.95) + vec3(0.02,0.02,0.0)'};
      diffuseColor.rgb = mix(vGC * ${tall ? '0.55' : '0.45'}, tip, smoothstep(0.0, 1.0, vT)) * (0.9 + vGust * 0.25);`,
    fNormal: 'normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);',
    fLight: `vec4 tl = tLight(vWPos.xz); reflectedLight.directDiffuse *= cloudShadow(vWPos) * farShadow(vWPos, tl.b); reflectedLight.indirectDiffuse *= mix(0.5, 1.0, tl.r) * (1.0 - tl.a * 0.12);
      vec3 vd = normalize(vWPos - cameraPosition); float tr = pow(max(dot(vd, uSunDir), 1e-4), 4.0);
      reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * tr * vT * 1.6 * clamp(reflectedLight.directDiffuse.g*6.0, 0.0, 1.0);`,
  });
}
// vWPos fix for custom projection
function fixWPos(mat) {
  const ob = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { ob(sh, r); sh.vertexShader = sh.vertexShader.replace('vWPos = (modelMatrix * wp_).xyz; }', 'vWPos = wp; }'); };
  return mat;
}

export function buildGrass(quality = 1) {
  const grp = new THREE.Group(); const r = rng(11);
  const layer = (key, tile, count, segs, blades, spread, height, width) => {
    const g = bladeGeo(segs, blades, spread, count);
    const a = new Float32Array(count * 4); const n = Math.ceil(Math.sqrt(count));
    for (let i = 0; i < count; i++) { a[i * 4] = ((i % n) + r()) / n; a[i * 4 + 1] = (Math.floor(i / n) + r()) / n; a[i * 4 + 2] = r(); a[i * 4 + 3] = r() * 6.28; }
    g.setAttribute('aInst', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = count;
    const m = new THREE.Mesh(g, fixWPos(grassMaterial(key, { tile, height, width }))); m.frustumCulled = false; m.receiveShadow = true;
    grp.add(m); return m;
  };
  const layers = [layer('grass0', 18, Math.floor(7000 * quality), 3, 4, 0.5, 0.3, 0.022), layer('grass1', 40, Math.floor(20000 * quality), 3, 3, 0.6, 0.42, 0.03), layer('grass2', 100, Math.floor(13000 * quality), 2, 3, 1.3, 0.5, 0.065)];

  // tall grass in chunks
  const tmat = fixWPos(grassMaterial('tallgrass', { tile: 1, height: 1.3, width: 0.05, tall: true, world: true }));
  const proto = bladeGeo(4, 10, 0.9, 7);
  const chunks = [];
  for (const tg of tallGrass) {
    const a = []; const cnt = Math.floor(tg.r * tg.r * 9 * quality);
    for (let i = 0; i < cnt; i++) {
      const x = tg.x + (r() * 2 - 1) * tg.r * tg.sx * 1.3, z = tg.z + (r() * 2 - 1) * tg.r * 1.3; const v = tallAt(tg, x, z);
      if (v < 0.15 || splatAt(x, z, 0) > 0.4 || getHeight(x, z) < (tg.b === 'swamp' ? 0.2 : 1.5)) continue;
      a.push(x, z, 0.45 + v * 0.6, r() * 6.28);
    }
    const g = new THREE.InstancedBufferGeometry(); g.index = proto.index; for (const k in proto.attributes) g.setAttribute(k, proto.attributes[k]);
    g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.instanceCount = a.length / 4;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(tg.x, getHeight(tg.x, tg.z), tg.z), tg.r * 2);
    const m = new THREE.Mesh(g, tmat); m.receiveShadow = true; grp.add(m); chunks.push(m);
  }
  grp.userData.update = (cam, fwd) => {
    for (const l of layers) l.material.userData.u.uCenter.value.set(cam.x, cam.z);
    for (const c of chunks) c.visible = c.geometry.boundingSphere.center.distanceTo(cam) < 200;
  };
  return grp;
}

// ---------------- Textures ----------------
function leafTexture(kind) {
  const r = rng(kind.length * 31 + 7);
  return canvasTex(512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    if (kind === 'pine') {
      g.strokeStyle = '#4a3a2a'; g.lineWidth = 8; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 20); g.stroke();
      for (let i = 0; i < 26; i++) {
        const t = i / 26, y = h - 30 - t * (h - 60), len = (1 - t * 0.8) * w * 0.45;
        for (const s of [-1, 1]) for (let k = 0; k < 14; k++) {
          const q = k / 14, x = w / 2 + s * q * len, yy = y - q * len * 0.45; const v = 150 + r() * 105;
          g.strokeStyle = `rgb(${v * 0.85},${v},${v * 0.8})`; g.lineWidth = 7;
          g.beginPath(); g.moveTo(x, yy); g.lineTo(x + s * 22 + (r() - 0.5) * 10, yy - 26 - r() * 14); g.stroke();
          g.beginPath(); g.moveTo(x, yy); g.lineTo(x + s * 26, yy + 14 + r() * 8); g.stroke();
        }
      }
      return;
    }
    const n = kind === 'blossom' ? 260 : 150;
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * w * 0.4; const x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d;
      const v = 140 + (i / n) * 90 + r() * 25;
      g.save(); g.translate(x, y); g.rotate(a + (r() - 0.5) * 1.5);
      if (kind === 'blossom') {
        g.fillStyle = `rgb(${v},${v * 0.97},${v})`;
        for (let p = 0; p < 5; p++) { g.rotate(1.2566); g.beginPath(); g.ellipse(11, 0, 11, 8, 0, 0, 6.3); g.fill(); }
        g.fillStyle = 'rgb(200,120,150)'; g.beginPath(); g.arc(0, 0, 4, 0, 6.3); g.fill();
      } else {
        const L_ = 46 + r() * 26;
        const grd = g.createLinearGradient(0, 0, L_, 0); grd.addColorStop(0, `rgb(${v * 0.7},${v * 0.75},${v * 0.65})`); grd.addColorStop(1, `rgb(${v},${v},${v * 0.9})`);
        g.fillStyle = grd; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L_ * 0.5, -L_ * 0.42, L_, 0); g.quadraticCurveTo(L_ * 0.5, L_ * 0.42, 0, 0); g.fill();
        g.strokeStyle = 'rgba(80,90,60,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(4, 0); g.lineTo(L_ * 0.85, 0); g.stroke();
      }
      g.restore();
    }
  });
}

// ---------------- Tree geometry ----------------
class GB {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.w = []; }
  v(p, n, u, v, c, w = 0) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.uv.push(u, v); this.c.push(c.r, c.g, c.b); this.w.push(w); return this.p.length / 3 - 1; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(this.w, 1));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function tube(gb, pts, r0, r1, sides = 7, flare = 0) {
  const curve = new THREE.CatmullRomCurve3(pts); const segs = Math.max(3, pts.length * 3); const fr = curve.computeFrenetFrames(segs, false); const len = curve.getLength();
  const base = gb.p.length / 3; const col = new THREE.Color();
  for (let s = 0; s <= segs; s++) {
    const t = s / segs, c = curve.getPointAt(t); const rad = lerp(r0, r1, t) + flare * Math.pow(1 - Math.min(1, t * 5), 2);
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2; const n = fr.normals[s].clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[s], Math.sin(a));
      const rr_ = rad * (1 + (flare ? 0.25 * Math.sin(a * 5) * (1 - Math.min(1, t * 4)) : 0));
      const p = c.clone().addScaledVector(n, rr_); const ao = lerp(0.55, 1, smooth(0, 2.5, p.y)) * lerp(1, 0.6, smooth(4, 8, p.y));
      gb.v(p, n, k / sides * 2, (t * len) / 2.5, col.setScalar(ao), 0);
    }
  }
  for (let s = 0; s < segs; s++) for (let k = 0; k < sides; k++) { const a = base + s * (sides + 1) + k, b = a + sides + 1; gb.i.push(a, a + 1, b, a + 1, b + 1, b); }
}
function card(gb, c, size, r, center, radii, tint, clumpC, flat = 0) {
  const n = V3(r() - 0.5, r() - 0.3 + flat, r() - 0.5).normalize();
  const t1 = V3().crossVectors(n, Math.abs(n.y) > 0.9 ? V3(1, 0, 0) : V3(0, 1, 0)).normalize(); const t2 = V3().crossVectors(n, t1);
  const base = gb.p.length / 3; const w = r();
  for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const p = c.clone().addScaledVector(t1, (u - 0.5) * size).addScaledVector(t2, (v - 0.5) * size);
    const g1 = p.clone().sub(center).divide(radii); const g2 = p.clone().sub(clumpC).normalize();
    const nn = g1.clone().normalize().multiplyScalar(0.65).addScaledVector(g2, 0.45).add(V3(0, 0.25, 0)).normalize();
    const ao = clamp(0.4 + 0.45 * (g1.y * 0.5 + 0.5) + 0.3 * clamp(g1.length() - 0.4) + g2.y * 0.18, 0.28, 1.2);
    const sunK = clamp(ao - 0.6); gb.v(p, nn, u, v, new THREE.Color(tint.r * ao * (0.9 + sunK * 0.35), tint.g * ao, tint.b * ao * (1.15 - sunK * 0.5)), 0.5 + w);
  }
  gb.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
}
function blob(gb, c, rad, center, radii, tint, r, detail = 1, bright = false) {
  const g = new THREE.IcosahedronGeometry(1, detail); const pa = g.attributes.position; const base = gb.p.length / 3;
  for (let i = 0; i < pa.count; i++) {
    const d = V3().fromBufferAttribute(pa, i); const k = 1 + noise(d.x * 2 + c.x, d.y * 2 + d.z + c.z) * 0.25;
    const p = c.clone().addScaledVector(d, rad * k); const g1 = p.clone().sub(center).divide(radii);
    const nn = g1.clone().normalize().lerp(d, 0.4).normalize();
    gb.v(p, nn, 0.5 + d.x * 0.15, 0.5 + d.z * 0.15 + d.y * 0.1, tint.clone().multiplyScalar(clamp((rad > 0 && bright ? 0.6 : 0.35) + 0.4 * (g1.y * 0.5 + 0.5) + d.y * 0.12, 0.25, 1.1)), 0.3);
  }
  for (let i = 0; i < pa.count; i++) gb.i.push(base + i);
}

function broadleaf(seed, o = {}) {
  const r = rng(seed); const { H = 9, crown = 4.2, trunk = 0.38, clumps = 9, cards = 18, lod = 0, squash = 0.75 } = o;
  const bark = new GB(), leaf = new GB();
  const lean = V3((r() - 0.5) * 1.2, 0, (r() - 0.5) * 1.2);
  const top = V3(lean.x, H * 0.45, lean.z);
  tube(bark, [V3(0, -0.6, 0), V3(lean.x * 0.2, H * 0.2, lean.z * 0.2), V3(lean.x * 0.7 + 0.2, H * 0.38, lean.z * 0.6), top], trunk, trunk * 0.55, lod ? 5 : 9, trunk * 0.7);
  const center = V3(lean.x, H * 0.66, lean.z), radii = V3(crown, crown * squash, crown);
  for (let i = 0; i < clumps; i++) {
    const a = (i / clumps) * 6.283 * 2.618 + r(); const el = i === 0 ? 1.4 : lerp(-0.25, 0.9, r());
    const dir = V3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    const cc = center.clone().add(dir.clone().multiply(radii).multiplyScalar(i === 0 ? 0.6 : 0.62 + r() * 0.2));
    const cr = crown * (0.42 + r() * 0.16);
    if (!lod) { const mid = top.clone().lerp(cc, 0.5).add(V3(0, 0.4, 0)); tube(bark, [top.clone().add(V3(0, -0.8 - r(), 0)), mid, cc], trunk * 0.45, 0.06, 5); }
    const tint = new THREE.Color(0.9 + r() * 0.2, 0.92 + r() * 0.16, 0.85 + r() * 0.2);
    if (lod) { if (i % 3 === 0) blob(leaf, cc.clone().lerp(center, 0.4), cr * 1.0, center, radii, tint, r, 1, true); } else blob(leaf, cc, cr * 0.65, center, radii, tint, r, 0);
    const n = lod ? 7 : cards;
    for (let k = 0; k < n; k++) {
      const d = V3(r() * 2 - 1, r() * 2 - 0.8, r() * 2 - 1).normalize();
      card(leaf, cc.clone().addScaledVector(d, cr * (0.55 + r() * 0.5)), cr * (lod ? 2.3 : 1.15 + r() * 0.5), r, center, radii, tint, cc, 0.3);
    }
  }
  return { bark: bark.build(), leaf: leaf.build() };
}
function pine(seed, o = {}) {
  const r = rng(seed); const { H = 14, R = 3.4, lod = 0 } = o; const bark = new GB(), leaf = new GB();
  tube(bark, [V3(0, -0.5, 0), V3(0.1, H * 0.5, 0), V3(0, H, 0)], 0.4, 0.05, lod ? 4 : 8, 0.25);
  const tiers = lod ? 5 : 10; const col = new THREE.Color();
  for (let t = 0; t < tiers; t++) {
    const f = t / tiers, y = lerp(H * 0.2, H * 0.97, f), rad = R * Math.pow(1 - f, 0.9) + 0.5;
    const n = lod ? 5 : Math.floor(lerp(12, 6, f));
    // inner cone
    const cs = lod ? 7 : 8, b0 = leaf.p.length / 3;
    for (let k = 0; k <= cs; k++) { const a = (k / cs) * 6.283; const d = V3(Math.cos(a), 0, Math.sin(a)); const ir = rad * (lod ? 0.75 : 0.5); leaf.v(V3(d.x * ir, y - 0.5, d.z * ir), V3(d.x, 0.5, d.z).normalize(), 0.5, 0.5, col.setScalar(0.4 + f * 0.3), 0.2); }
    const tipI = leaf.v(V3(0, y + H / tiers * 1.6, 0), V3(0, 1, 0), 0.5, 0.6, col.setScalar(0.6 + f * 0.3), 0.2);
    for (let k = 0; k < cs; k++) leaf.i.push(b0 + k, tipI, b0 + k + 1);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + r() * 0.6 + t; const d = V3(Math.cos(a), 0, Math.sin(a)), s = V3(-d.z, 0, d.x);
      const len = rad * (0.9 + r() * 0.3), wdt = Math.max(1.1, len * 0.75) * (lod ? 1.4 : 1); const droop = len * 0.35;
      const base = leaf.p.length / 3; const w = 0.5 + r();
      const segs = lod ? 1 : 3; const roll = (r() - 0.5) * 1.2;
      const across = s.clone().multiplyScalar(Math.cos(roll)).add(V3(0, Math.sin(roll), 0));
      for (let q = 0; q <= segs; q++) {
        const u = q / segs; const c = d.clone().multiplyScalar(u * len); c.y = y + 0.6 - droop * 1.6 * u * u + Math.sin(u * 3.14) * 0.25;
        for (const sd of [-1, 1]) {
          const p = c.clone().addScaledVector(across, sd * wdt * 0.55);
          leaf.v(p, V3(d.x * 0.8 + s.x * sd * 0.4, 0.6, d.z * 0.8 + s.z * sd * 0.4).normalize(), sd * 0.5 + 0.5, u, col.setScalar(lerp(0.45, 1.15, u) * (0.75 + f * 0.35)), w * u);
        }
      }
      for (let q = 0; q < segs; q++) { const a0 = base + q * 2; leaf.i.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
    }
  }
  return { bark: bark.build(), leaf: leaf.build() };
}
function bush(seed) {
  const r = rng(seed); const leaf = new GB(); const center = V3(0, 0.5, 0), radii = V3(1.3, 0.9, 1.3);
  for (let i = 0; i < 4; i++) {
    const cc = V3((r() - 0.5) * 1.4, 0.5 + r() * 0.4, (r() - 0.5) * 1.4); const tint = new THREE.Color(1, 1, 1);
    blob(leaf, cc, 0.55, center, radii, tint, r, 1);
    for (let k = 0; k < 12; k++) card(leaf, cc.clone().add(V3(r() - 0.5, r() - 0.3, r() - 0.5).normalize().multiplyScalar(0.6)), 0.95, r, center, radii, tint, cc, 0.4);
  }
  return leaf.build();
}

function fernTexture() {
  return canvasTex(128, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = '#9a9a80'; g.lineWidth = 4; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 6); g.stroke();
    for (let i = 0; i < 16; i++) { const t = i / 16, y = h - 20 - t * (h - 30), len = Math.sin(Math.min(1, t * 1.3 + 0.25) * 3.0) * 56 + 6; const v = 170 + t * 80;
      g.fillStyle = `rgb(${v},${v},${v * 0.9})`; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w / 2, y + 6); g.quadraticCurveTo(w / 2 + s * len * 0.6, y + 4, w / 2 + s * len, y - 16); g.quadraticCurveTo(w / 2 + s * len * 0.4, y - 12, w / 2, y - 6); g.fill(); } }
  });
}
function fern(seed) {
  const r = rng(seed), gb = new GB(), col = new THREE.Color();
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * 6.283 + r() * 0.5, d = V3(Math.cos(a), 0, Math.sin(a)), s = V3(-d.z, 0, d.x), len = 0.8 + r() * 0.5, up = 0.5 + r() * 0.5, base = gb.p.length / 3;
    for (let q = 0; q <= 3; q++) { const u = q / 3; const c = d.clone().multiplyScalar(u * len); c.y = Math.sin(u * 2.2) * up * len * 0.8;
      for (const sd of [-1, 1]) gb.v(c.clone().addScaledVector(s, sd * 0.28 * len), V3(d.x * 0.4, 1, d.z * 0.4).normalize(), sd * 0.5 + 0.5, u, col.setScalar(0.5 + u * 0.6), u); }
    for (let q = 0; q < 3; q++) { const a0 = base + q * 2; gb.i.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
  }
  return gb.build();
}

function palmTexture() {
  return canvasTex(128, 512, (g, w, h) => {
    const r = rng(8); g.clearRect(0, 0, w, h); g.strokeStyle = '#b0a070'; g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 4); g.stroke();
    for (let i = 0; i < 46; i++) { const t = i / 46, y = h - 30 - t * (h - 40), len = Math.sin(Math.min(1, t * 1.15 + 0.12) * 3.0) * 60 + 8; const v = 170 + r() * 85;
      g.strokeStyle = `rgb(${v},${v},${v * 0.85})`; g.lineWidth = 9; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + s * len * 0.6, y - 14, w / 2 + s * len, y - 44); g.stroke(); } }
  });
}
function palm(seed, lod) {
  const r = rng(seed), bark = new GB(), leaf = new GB(), col = new THREE.Color(); const H = 9, bend = 2.2 + r();
  const top = V3(bend, H, 0); tube(bark, [V3(0, -0.5, 0), V3(0.3, H * 0.3, 0), V3(bend * 0.6, H * 0.7, 0), top], 0.3, 0.18, lod ? 4 : 7, 0.2);
  const n = lod ? 7 : 12;
  for (let k = 0; k < n; k++) {
    const a = k / n * 6.283 * (lod ? 1 : 1.618) + r() * 0.3, d = V3(Math.cos(a), 0, Math.sin(a)), s = V3(-d.z, 0, d.x); const up = k % 2 ? 0.9 : 0.35; const len = 3.6 + r() * 1.2; const base = leaf.p.length / 3; const segs = lod ? 2 : 5; const w = 0.6 + r();
    for (let q = 0; q <= segs; q++) { const u = q / segs; const c = top.clone().addScaledVector(d, u * len); c.y += (up * 2.2 * u - 2.6 * u * u) * len * 0.35;
      for (const sd of [-1, 0, 1]) leaf.v(c.clone().addScaledVector(s, sd * 0.95).add(V3(0, -Math.abs(sd) * 0.35, 0)), V3(d.x * 0.5 + s.x * sd * 0.4, 1, d.z * 0.5 + s.z * sd * 0.4).normalize(), sd * 0.5 + 0.5, u, col.setScalar(0.6 + u * 0.5), w * u * 1.5); }
    for (let q = 0; q < segs; q++) for (let e = 0; e < 2; e++) { const a0 = base + q * 3 + e; leaf.i.push(a0, a0 + 1, a0 + 3, a0 + 1, a0 + 4, a0 + 3); }
  }
  if (!lod) for (let k = 0; k < 3; k++) { const c = top.clone().add(V3(Math.cos(k * 2) * 0.3, -0.4, Math.sin(k * 2) * 0.3)); tube(bark, [c, c.clone().add(V3(0, -0.2, 0)), c.clone().add(V3(0, -0.4, 0))], 0.2, 0.12, 5); }
  return { bark: bark.build(), leaf: leaf.build() };
}
function deadTree(seed, lod, H = 8) {
  const r = rng(seed), bark = new GB(); const sides = lod ? 3 : 6;
  const branch = (p, dir, len, rad, depth) => {
    const pts = [p.clone()]; const d = dir.clone(); let c = p.clone();
    for (let i = 0; i < 3; i++) { d.add(V3((r() - 0.5) * 0.9, (r() - 0.4) * 0.5, (r() - 0.5) * 0.9)).normalize(); c = c.clone().addScaledVector(d, len / 3); pts.push(c); }
    tube(bark, pts, rad, rad * 0.35, Math.max(3, sides - depth), depth ? 0 : rad * 0.8);
    if (depth < (lod ? 1 : 2)) { const n = depth ? 2 : 4; for (let i = 0; i < n; i++) { const at = pts[1 + (i % 3)]; const a = r() * 6.283; branch(at, V3(Math.cos(a), 0.5 + r() * 0.6, Math.sin(a)).normalize(), len * 0.6, rad * 0.5, depth + 1); } }
  };
  branch(V3(0, -0.5, 0), V3(0.1, 1, 0).normalize(), H * 0.7, 0.42, 0);
  const g = bark.build(); return { bark: g, leaf: null };
}
function mossTexture() {
  return canvasTex(256, 512, (g, w, h) => { const r = rng(4); g.clearRect(0, 0, w, h);
    for (let i = 0; i < 34; i++) { const x = 24 + r() * (w - 48), edge = 1 - Math.abs(x / w - 0.5) * 1.6, len = h * (0.35 + r() * 0.65) * edge; const v = 150 + r() * 100; g.strokeStyle = `rgb(${v},${v},${v * 0.9})`; g.lineWidth = 3 + r() * 4; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y < len; y += 30) g.lineTo(x + Math.sin(y * 0.03 + i) * 6, y); g.stroke();
      for (let y = 10; y < len; y += 13) { g.fillStyle = g.strokeStyle; const sd = (y / 13 | 0) % 2 ? 1 : -1; g.beginPath(); g.ellipse(x + Math.sin(y * 0.03 + i) * 6 + sd * 6, y, 4.5, 13, -sd * 0.45, 0, 6.3); g.fill(); } } });
}
function willow(seed, lod) {
  const r = rng(seed), bark = new GB(), leaf = new GB(), col = new THREE.Color(); const H = 9;
  const top = V3(0.6, H * 0.55, 0.2); tube(bark, [V3(0, -1.5, 0), V3(-0.3, H * 0.2, 0.2), V3(0.5, H * 0.4, 0), top], 0.75, 0.4, lod ? 5 : 9, 0.9);
  if (!lod) for (let i = 0; i < 7; i++) { const a = i * 0.9 + r() * 0.6, l = 1.5 + r() * 1.1, y = 0.9 + r() * 0.9; tube(bark, [V3(0, y + 0.4, 0), V3(Math.cos(a) * l * 0.55, y * 0.6, Math.sin(a) * l * 0.55), V3(Math.cos(a + 0.2) * l, -1.2, Math.sin(a + 0.2) * l)], 0.24, 0.1, 6); }
  const center = V3(0.6, H * 0.8, 0.2);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * 6.283 + r() * 0.5, R = 3.5 + r() * 1.5; const end = V3(top.x + Math.cos(a) * R, H * (0.78 + r() * 0.15), top.z + Math.sin(a) * R);
    if (!lod) tube(bark, [top.clone().add(V3(0, -0.5, 0)), top.clone().lerp(end, 0.5).add(V3(0, 1.4, 0)), end], 0.3, 0.08, 5);
    const n = lod ? 2 : 6;
    for (let k = 0; k < n; k++) {
      const b = a + (r() - 0.5) * 1.3, rr_ = R * (0.35 + r() * 0.8); const c = V3(center.x + Math.cos(b) * rr_, end.y + 1.2 - (rr_ / R) * 1.6 + r() * 0.6, center.z + Math.sin(b) * rr_);
      const rot = b + (r() - 0.5) * 2; const s = V3(-Math.sin(rot), 0, Math.cos(rot)); const wd = lod ? 1.8 : 1.2, len = 3 + r() * 3.2; const base = leaf.p.length / 3; const w = 0.5 + r(); const nn = V3(Math.cos(b), 0.7, Math.sin(b)).normalize();
      for (const [u, v] of [[0, 1], [1, 1], [1, 0], [0, 0]]) leaf.v(c.clone().addScaledVector(s, (u - 0.5) * 2 * wd).add(V3(0, -(1 - v) * len, 0)), nn, u, v, col.setScalar(v ? 1.1 : 0.6), (1 - v) * w * 2);
      leaf.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  // domed crown of arching strands
  const cap = lod ? 7 : 16; for (let k = 0; k < cap; k++) { const a = k * 2.4 + r(), d = V3(Math.cos(a), 0, Math.sin(a)), s = V3(-d.z, 0, d.x); const R = 3.2 + r() * 2.2, wd = lod ? 1.5 : 0.9, drop = 1 + r() * 3; const base = leaf.p.length / 3; const y0 = H * (1.02 + r() * 0.08);
    const prof = [[0, 0], [0.55, -0.3], [0.95, -1.6], [1.05, -1.6 - drop]];
    prof.forEach(([pr, py], q) => { for (const sd of [-1, 1]) leaf.v(V3(center.x + d.x * pr * R + s.x * sd * wd, y0 + py, center.z + d.z * pr * R + s.z * sd * wd), V3(d.x * pr, 1.1 - q * 0.3, d.z * pr).normalize(), sd * 0.5 + 0.5, 1 - q / 3, col.setScalar(1.2 - q * 0.2), q * 0.6); });
    for (let q = 0; q < 3; q++) { const a0 = base + q * 2; leaf.i.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); } }
  const crown = new GB(); const radii = V3(5, 2.5, 5); const cc0 = V3(center.x, H * 0.9, center.z);
  for (let i = 0; i < 7; i++) { const a = i * 2.4, d = i ? 2.8 : 0; const cc = V3(cc0.x + Math.cos(a) * d, cc0.y + (i ? 0 : 0.8) + r() * 0.5, cc0.z + Math.sin(a) * d); const tint = new THREE.Color(1, 1, 1); if (!lod || i % 2 === 0) blob(crown, cc, lod ? 2.4 : 1.5, cc0, radii, tint, r, lod ? 1 : 0, !!lod); for (let k = 0; k < (lod ? 4 : 12); k++) card(crown, cc.clone().addScaledVector(V3(r() * 2 - 1, r() * 1.4 - 0.4, r() * 2 - 1).normalize(), 1.6), lod ? 4.5 : 2.6, r, cc0, radii, tint, cc, 0.4); }
  return { bark: bark.build(), leaf: leaf.build(), crown: crown.build() };
}
// Solid vertex-coloured props built from primitives.
function solid(parts) {
  const gs = parts.map(([g, c]) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3); const col = new THREE.Color(...c); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; });
  return mergeGeometries(gs);
}
const cap_ = (r, h, x, y, z, rz = 0, s = 8) => new THREE.CapsuleGeometry(r, h, 3, s).rotateZ(rz).translate(x, y, z);
function cactus(v) {
  const G = [0.16, 0.3, 0.1], F = [0.9, 0.3, 0.4];
  if (v === 0) return solid([[cap_(0.38, 4, 0, 2, 0), G], [cap_(0.26, 1.0, 0.7, 2.2, 0, Math.PI / 2), G], [cap_(0.26, 1.4, 1.2, 3.0, 0), G], [cap_(0.24, 0.8, -0.6, 1.6, 0, Math.PI / 2), G], [cap_(0.24, 1.0, -1.05, 2.2, 0), G], [new THREE.IcosahedronGeometry(0.2, 0).translate(0, 4.4, 0), F]]);
  return solid([[new THREE.SphereGeometry(0.6, 10, 6).scale(1, 0.85, 1).translate(0, 0.35, 0), G], [new THREE.SphereGeometry(0.38, 8, 6).translate(0.75, 0.25, 0.2), G], [new THREE.SphereGeometry(0.3, 8, 6).translate(-0.3, 0.2, 0.7), G], [new THREE.IcosahedronGeometry(0.16, 0).translate(0, 0.88, 0), [1, 0.7, 0.1]]]);
}
function crystals(seed, n = 6, h = 3) {
  const r = rng(seed), parts = [];
  for (let i = 0; i < n; i++) { const L_ = h * (i ? 0.35 + r() * 0.5 : 1), R = L_ * 0.16; const g = new THREE.CylinderGeometry(0.01, R, L_ * 0.3, 6).translate(0, L_ * 0.85, 0), b = new THREE.CylinderGeometry(R, R * 0.8, L_ * 0.7, 6).translate(0, L_ * 0.35, 0);
    const m = mergeGeometries([g, b]); m.rotateZ(i ? 0.3 + r() * 0.5 : 0.08); m.rotateY(r() * 6.28); m.translate(0, -0.2, 0); parts.push([m, [1, 1, 1]]); }
  const g = solid(parts); g.computeVertexNormals(); return g;
}
function mushrooms(seed) {
  const r = rng(seed), parts = [];
  for (let i = 0; i < 5; i++) { const a = r() * 6.28, d = i ? 0.3 + r() * 0.5 : 0, h = i ? 0.2 + r() * 0.35 : 0.7, x = Math.cos(a) * d, z = Math.sin(a) * d;
    parts.push([new THREE.CylinderGeometry(h * 0.1, h * 0.14, h, 6).translate(x, h / 2, z), [0.5, 0.48, 0.4]], [new THREE.SphereGeometry(h * 0.45, 8, 4, 0, 6.283, 0, 1.6).scale(1, 0.7, 1).translate(x, h * 0.95, z), [1.6, 1.6, 1.6]]); }
  return solid(parts);
}
function reeds() {
  const r = rng(21), parts = [];
  for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = r() * 0.6, h = 1.4 + r() * 1.1, x = Math.cos(a) * d, z = Math.sin(a) * d; const t = (r() - 0.5) * 0.3;
    parts.push([new THREE.ConeGeometry(0.04, h + 0.6, 3, 1, true).translate(0, h / 2, 0).rotateZ(t).translate(x, -0.3, z), [0.16, 0.24, 0.06]]);
    if (i % 3 === 0) parts.push([new THREE.CylinderGeometry(0.06, 0.06, 0.35, 5).translate(0, h * 0.85, 0).rotateZ(t).translate(x, -0.3, z), [0.2, 0.1, 0.04]]); }
  return solid(parts);
}
function lilies() {
  const r = rng(5), parts = [];
  for (let i = 0; i < 7; i++) { const a = r() * 6.28, d = r() * 2.2, s = 0.3 + r() * 0.35; const X = Math.cos(a) * d, Z = Math.sin(a) * d, Y = 0.04 + i * 0.004, rot = r() * 6, v = 0.7 + r() * 0.5; parts.push([new THREE.CircleGeometry(s, 16, 0.3, 5.8).rotateX(-Math.PI / 2).rotateY(rot).translate(X, Y, Z), [0.07 * v, 0.17 * v, 0.04]], [new THREE.CircleGeometry(s * 0.7, 12, 0.3, 5.8).rotateX(-Math.PI / 2).rotateY(rot).translate(X, Y + 0.002, Z), [0.1 * v, 0.22 * v, 0.05]]);
    if (i % 3 === 0) { for (let k = 0; k < 8; k++) parts.push([new THREE.OctahedronGeometry(0.1, 0).scale(0.5, 0.2, 1.1).translate(0, 0, 0.1).rotateX(-0.5 - (k % 2) * 0.4).rotateY(k * 0.785).translate(X, Y + 0.05, Z), k % 2 ? [0.9, 0.55, 0.7] : [0.95, 0.75, 0.85]]); parts.push([new THREE.IcosahedronGeometry(0.05, 0).translate(X, Y + 0.1, Z), [1, 0.75, 0.2]]); } }
  return solid(parts);
}
function logGeo() { return solid([[new THREE.CylinderGeometry(0.35, 0.42, 5, 8).rotateZ(Math.PI / 2).translate(0, 0.3, 0), [0.2, 0.13, 0.08]], [new THREE.CylinderGeometry(0.1, 0.14, 1, 5).rotateX(0.8).translate(1, 0.7, 0.3), [0.2, 0.13, 0.08]]]); }
function stumpGeo() { return solid([[new THREE.CylinderGeometry(0.4, 0.6, 0.9, 9).translate(0, 0.35, 0), [0.2, 0.13, 0.08]], [new THREE.CircleGeometry(0.4, 9).rotateX(-Math.PI / 2).translate(0, 0.81, 0), [0.5, 0.38, 0.22]]]); }
function spire(seed, detail) {
  const g = new THREE.CylinderGeometry(0.35, 1, 4, detail ? 9 : 6, detail ? 8 : 3).translate(0, 1.6, 0); const p = g.attributes.position; const v = V3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + noise(v.x * 1.3 + seed, v.y * 0.9 + v.z * 1.3) * 0.35 + Math.sin(v.y * 5 + seed) * 0.08; p.setXYZ(i, v.x * k, v.y, v.z * k); }
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); const m = mergeVertices(g, 1e-3); m.computeVertexNormals(); return m;
}
function basalt(seed) {
  const r = rng(seed), gs = [];
  for (let i = 0; i < 9; i++) { const a = i * 2.4, d = i ? 0.8 + (i / 9) * 1.4 : 0, h = 4.5 - d * 1.4 + r(); gs.push(new THREE.CylinderGeometry(0.55, 0.55, h + 1, 6).translate(Math.cos(a) * d, h / 2 - 0.5, Math.sin(a) * d).toNonIndexed()); }
  const g = mergeGeometries(gs); g.deleteAttribute('uv'); g.computeVertexNormals(); return g;
}

const SWAY = `
  #ifdef USE_INSTANCING
  vec3 ip = instanceMatrix[3].xyz;
  #else
  vec3 ip = vec3(0.0);
  #endif
  float ph = ip.x * 0.13 + ip.z * 0.17;
  float hh = max(position.y, 0.0);
  transformed.x += sin(uTime * 1.1 + ph) * 0.012 * hh * uWind.z;
  transformed.z += cos(uTime * 0.9 + ph * 1.3) * 0.008 * hh * uWind.z;`;
const FLUTTER = `${SWAY}
  transformed += vec3(sin(uTime*3.1 + aW*40.0 + position.x), sin(uTime*2.7 + aW*31.0 + position.y), cos(uTime*3.3 + aW*17.0)) * 0.05 * aW * uWind.z;`;

function leafMaterial(map, key) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide });
  patch(m, 'leaf' + (key || ''), {
    vHead: 'attribute float aW;', vBegin: FLUTTER,
    fHead: CLOUD_SHADOW + TLIGHT_GLSL,
    fColor: `
      // preserve alpha coverage in mips
      vec2 tsz = vMapUv * 512.0; vec2 ddx = dFdx(tsz), ddy = dFdy(tsz); float mip = max(0.0, 0.5*log2(max(dot(ddx,ddx), dot(ddy,ddy))));
      diffuseColor.a *= 1.0 + mip * 0.28;
      float cd = length(vWPos - cameraPosition);
      float dith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (cd < 4.0 && dith > (cd - 1.0) / 3.0) discard;
      ${key === 'snow' ? 'float sn = smoothstep(0.35, 0.75, vMapUv.y + (texture2D(uNoise, vWPos.xz * 0.4).r - 0.5) * 0.8); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.9, 1.0) * (0.6 + vMapUv.y * 0.5), sn * 0.85);' : ''}`,
    fNormal: 'normal = normalize(vNormal);',
    fLight: `float fsun = farShadow(vWPos, tLight(vWPos.xz).b); reflectedLight.directDiffuse *= cloudShadow(vWPos) * fsun;
      vec3 vd = normalize(vWPos - cameraPosition); float tr = pow(max(dot(vd, uSunDir), 1e-4), 3.0);
      reflectedLight.directDiffuse = reflectedLight.directDiffuse * 1.1 + diffuseColor.rgb * uSunCol * (0.08 + tr * 0.45) * min(vColor.g * 2.5, 1.0) * fsun;`,
  });
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.45, side: THREE.DoubleSide });
  d.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); sh.vertexShader = 'uniform float uTime; uniform vec3 uWind; attribute float aW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + FLUTTER); };
  d.customProgramCacheKey = () => 'leafdepth';
  return { m, d };
}

// Instanced set with distance-based LOD swap
class Scatter {
  constructor(group) { this.group = group; this.sets = []; this.last = V3(1e9, 0, 0); }
  add(parts, items, { near = 160, far = 1200, shadow = true } = {}) {
    // parts: [{geo, mat, depth, lodGeo}]
    const mk = (lod) => parts.map(p => {
      const geo = lod ? p.lodGeo : p.geo; if (!geo) return null;
      const im = new THREE.InstancedMesh(geo, p.mat, items.length); im.castShadow = shadow && !lod; im.receiveShadow = true;
      if (p.depth) im.customDepthMaterial = p.depth;
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 3), 3);
      im.frustumCulled = false; im.count = 0; this.group.add(im); return im;
    }).filter(Boolean);
    this.sets.push({ items, hi: mk(false), lo: mk(true), near, far });
  }
  update(cam, force) {
    if (!force && cam.distanceToSquared(this.last) < 100) return; this.last.copy(cam);
    for (const s of this.sets) {
      let a = 0, b = 0;
      for (const it of s.items) {
        const d = Math.hypot(it.x - cam.x, it.z - cam.z, (it.y - cam.y) * 0.5);
        if (d < s.near) { for (const m of s.hi) { m.setMatrixAt(a, it.m); m.instanceColor.setXYZ(a, ...(m.userData.noTint || !m.material.alphaTest && !it.tintAll ? [1, 1, 1] : it.c)); } a++; }
        else if (d < s.far && s.lo.length) { for (const m of s.lo) { m.setMatrixAt(b, it.m); m.instanceColor.setXYZ(b, ...(!m.material.alphaTest && !it.tintAll ? [1, 1, 1] : it.c)); } b++; }
      }
      for (const [arr, n] of [[s.hi, a], [s.lo, b]]) for (const m of arr) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.visible = n > 0; }
    }
  }
}

export const colliders = [];
const colGrid = new Map();
export function addCollider(x, z, r) { const c = { x, z, r }; colliders.push(c); const k = `${Math.floor(x / 16)},${Math.floor(z / 16)}`; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const kk = `${Math.floor(x / 16) + i},${Math.floor(z / 16) + j}`; if (!colGrid.has(kk)) colGrid.set(kk, []); colGrid.get(kk).push(c); } }
export function nearCollider(x, z, r) { const l = colGrid.get(`${Math.floor(x / 16)},${Math.floor(z / 16)}`); return !!l && l.some(c => Math.hypot(c.x - x, c.z - z) < c.r + r); }
export function collide(p, rad) {
  const list = colGrid.get(`${Math.floor(p.x / 16)},${Math.floor(p.z / 16)}`); if (!list) return;
  for (const c of list) { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + rad; if (d < m && d > 1e-4) { p.x = c.x + (dx / d) * m; p.z = c.z + (dz / d) * m; } }
}

function rockGeo(seed, detail, stretch = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail); const p = g.attributes.position; const r = rng(seed);
  const planes = Array.from({ length: 9 }, () => ({ n: V3(r() - 0.5, r() - 0.3, r() - 0.5).normalize(), d: 0.62 + r() * 0.25 }));
  const v = V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const pl of planes) { const k = v.dot(pl.n) - pl.d; if (k > 0) v.addScaledVector(pl.n, -k * 0.92); }
    v.multiplyScalar(1 + fbm(v.x * 1.8 + seed, v.y * 1.8 + v.z, 3) * 0.18);
    v.y *= 0.75 * stretch; p.setXYZ(i, v.x, v.y, v.z);
  }
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  const m = mergeVerts(g); m.computeVertexNormals(); return m;
}
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
const mergeVerts = g => mergeVertices(g, 1e-3);

export function rockMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  return patch(m, 'rock', {
    uniforms: { tRock: { value: tex.crag } },
    vHead: 'varying vec3 vWN; varying vec3 vOP;', vBegin: `vOP = position;
      #ifdef USE_INSTANCING
      vWN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
      #else
      vWN = normalize(mat3(modelMatrix) * normal);
      #endif`,
    fHead: `${CLOUD_SHADOW}${TLIGHT_GLSL}${TERRAIN_GLSL} uniform sampler2D tRock; varying vec3 vWN; varying vec3 vOP; vec3 gN;`,
    fColor: `vec3 Nw = normalize(vWN); vec3 bw = pow(abs(Nw)+1e-4, vec3(4.0)); bw /= bw.x+bw.y+bw.z; vec3 P = vWPos*0.35;
      P *= 0.6; vec3 ta = texture2D(tRock,P.zy).rgb, tb = texture2D(tRock,P.xz).rgb, tc = texture2D(tRock,P.xy).rgb;
      float l = (ta.z*bw.x + tb.z*bw.y + tc.z*bw.z - 0.5) * 0.5 + 0.31;
      vec3 c = vec3(0.34,0.31,0.29) * clamp(l*3.2, 0.45, 1.5);
      float nz = texture2D(uNoise, vWPos.xz*0.2).r;
      float moss = smoothstep(0.55, 0.85, Nw.y + (nz-0.5)*0.6) * smoothstep(110.0, 70.0, vWPos.y);
      vec4 bA = texture2D(uBiomeA, tUv(vWPos.xz)), bB = texture2D(uBiomeB, tUv(vWPos.xz));
      float band = texture2D(uNoise, vec2(vWPos.y * 0.012, 0.31)).r;
      c = mix(c, mix(vec3(0.34,0.15,0.08), vec3(0.58,0.35,0.21), band) * clamp(l*3.2, 0.55, 1.4), bA.a);
      c = mix(c, vec3(0.07,0.065,0.07) * clamp(l*3.4, 0.4, 1.8), bA.g);
      c = mix(c, c * vec3(1.5,1.3,1.05), bB.r); c = mix(c, c * vec3(0.7,0.68,0.85), bB.g);
      moss *= 1.0 - saturate(bA.r + bA.g + bA.a + bB.r * 0.8 + bB.g * 0.6);
      c = mix(c, vec3(0.13,0.22,0.05)*(0.6+l*2.5), moss*0.85);
      c = mix(c, vec3(0.9,0.93,1.0), smoothstep(0.5,0.8,Nw.y+(nz-0.5)*0.4)*max(smoothstep(170.0,200.0,vWPos.y)*(1.0-bA.g), bA.r));
      c *= mix(0.55, 1.0, smoothstep(-0.5, 0.4, vOP.y));
      diffuseColor.rgb *= c * mix(1.0, 0.7, uWet);
      vec3 rn = vec3(0.0, ta.y*2.0-1.0, ta.x*2.0-1.0)*bw.x + vec3(tb.x*2.0-1.0, 0.0, tb.y*2.0-1.0)*bw.y + vec3(tc.x*2.0-1.0, tc.y*2.0-1.0, 0.0)*bw.z;
      gN = normalize(Nw + rn*1.0);`,
    fNormal: 'normal = normalize((viewMatrix*vec4(gN,0.0)).xyz);',
    fLight: 'reflectedLight.directDiffuse *= cloudShadow(vWPos) * farShadow(vWPos, tLight(vWPos.xz).b);',
  });
}

export const extraTrees = [];
export const clearings = []; // {x,z,r} kept free of trees
export function buildVegetation(tex) {
  const group = new THREE.Group(); const sc = new Scatter(group); const r = rng(2024);
  tex.bark.wrapS = tex.bark.wrapT = THREE.RepeatWrapping;
  const barkM = patch(new THREE.MeshStandardMaterial({ map: tex.bark, vertexColors: true, roughness: 0.95, color: new THREE.Color(1.5, 1.3, 1.15) }), 'bark', { vBegin: SWAY });
  const leafM = leafMaterial(leafTexture('leaf')), pineM = leafMaterial(leafTexture('pine')), blosM = leafMaterial(leafTexture('blossom'));

  const kinds = {
    oak: { hi: broadleaf(1, { H: 11, crown: 5.6 }), lo: broadleaf(1, { H: 11, crown: 5.6, lod: 1 }), m: leafM, items: [], rad: 0.6 },
    oak2: { hi: broadleaf(2, { H: 13, crown: 4.6, clumps: 8, squash: 0.95 }), lo: broadleaf(2, { H: 13, crown: 4.6, clumps: 8, squash: 0.95, lod: 1 }), m: leafM, items: [], rad: 0.6 },
    small: { hi: broadleaf(3, { H: 7, crown: 3.2, trunk: 0.25, clumps: 5, cards: 20 }), lo: broadleaf(3, { H: 7, crown: 3.2, trunk: 0.25, clumps: 5, lod: 1 }), m: leafM, items: [], rad: 0.4 },
    blossom: { hi: broadleaf(4, { H: 8, crown: 4.4, clumps: 7, squash: 0.65 }), lo: broadleaf(4, { H: 8, crown: 4.4, clumps: 7, squash: 0.65, lod: 1 }), m: blosM, items: [], rad: 0.5 },
    pine: { hi: pine(5, { H: 16, R: 3.6 }), lo: pine(5, { H: 16, R: 3.6, lod: 1 }), m: pineM, items: [], rad: 0.5 },
    pine2: { hi: pine(6, { H: 11, R: 3.2 }), lo: pine(6, { H: 11, R: 3.2, lod: 1 }), m: pineM, items: [], rad: 0.45 },
  };
  const nrm = V3(), q = new THREE.Quaternion(), up = V3(0, 1, 0);
  const item = (x, y, z, s, c, sy = s, tilt = 0) => {
    q.setFromEuler(new THREE.Euler((r() - 0.5) * tilt, r() * 6.283, (r() - 0.5) * tilt));
    return { x, y, z, c, m: new THREE.Matrix4().compose(V3(x, y, z), q, V3(s, sy, s)) };
  };
  const blocked = (x, z, pad = 0) => {
    if (splatAt(x, z, 0) > 0.02 || splatAt(x + 3.5, z, 0) > 0.1 || splatAt(x - 3.5, z, 0) > 0.1 || splatAt(x, z + 3.5, 0) > 0.1 || splatAt(x, z - 3.5, 0) > 0.1) return true;
    if (Math.hypot(x - L.camp.x, z - L.camp.z) < 24 + pad || Math.hypot(x - L.ruins.x, z - L.ruins.z) < 30 + pad || Math.hypot(x - L.summit.x, z - L.summit.z) < ARENA_R + 20) return true;
    if (Math.hypot(x - L.snorlax.x, z - L.snorlax.z) < 14) return true;
    if (nearSite(x, z, 4 + pad)) return true;
    for (const c of clearings) if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return true;
    return false;
  };
  const greens = [[0.16, 0.36, 0.06], [0.22, 0.4, 0.06], [0.12, 0.3, 0.08], [0.3, 0.42, 0.07]];
  const autumn = [[0.75, 0.3, 0.05], [0.8, 0.5, 0.06], [0.65, 0.16, 0.05]];
  const addTree = (k, x, z, s, c) => { const y = getHeight(x, z) - 0.2; kinds[k].items.push(item(x, y, z, s, c, s * (0.9 + r() * 0.25), 0.06)); addCollider(x, z, kinds[k].rad * s); tlight.addCanopy(x, z, 4.5 * s); };
  const jit = c => c.map(v => v * (0.85 + r() * 0.3));

  // hero trees
  addTree('blossom', L.island.x, L.island.z, 1.9, [1.0, 0.55, 0.68]);
  addTree('oak', L.snorlax.x - 9, L.snorlax.z - 8, 1.9, [0.2, 0.4, 0.07]);
  for (const [x, z] of [[-45, 262], [28, 270], [-60, 225], [70, 190], [118, 175], [125, 60], [-100, 60], [150, 250]]) if (!blocked(x, z) && getHeight(x, z) > 2) addTree('blossom', x, z, 1.1 + r() * 0.4, jit([1.0, 0.55, 0.7]));

  const placed = [];
  for (let i = 0; i < 16000; i++) {
    const x = (r() - 0.5) * 1300, z = (r() - 0.5) * 1300; const h = getHeight(x, z);
    if (h < 2.5 || h > 175 || frontier(x, z) > 0.35) continue;
    getNormal(x, z, nrm); if (nrm.y < 0.72) continue;
    const f = forestMask(x, z), fh = foothillMask(x, z);
    const grove = smooth(0.08, 0.35, fbm(x * 0.008 + 100, z * 0.008, 3));
    const edge = smooth(380, 520, Math.max(Math.abs(x), Math.abs(z))) * 0.6;
    let p = 0.03 + f * 0.5 + grove * 0.6 + edge * 0.3 + smooth(50, 90, h) * 0.2 * smooth(170, 120, h);
    p *= 1 - fh * 0.6;
    if (Math.hypot(x - L.plains.x, z - L.plains.z) < 110) p *= 0.3;
    if (r() > p) continue;
    if (blocked(x, z) || splatAt(x, z, 2) > 0.1) continue;
    if (lakeDist(x, z) < 8) continue;
    const s = 0.8 + r() * 0.6;
    if (h > 55 || (f > 0.5 && noise(x * 0.01, z * 0.01 + 50) > 0.25) || (edge > 0.5 && r() < 0.6)) addTree(r() < 0.6 ? 'pine' : 'pine2', x, z, s * (h > 120 ? 0.8 : 1.1), jit([0.08, 0.17, 0.09]));
    else if (fh > 0.2 || (z < -40 && r() < 0.5)) addTree(r() < 0.5 ? 'oak' : 'small', x, z, s, jit(autumn[Math.floor(r() * 3)]));
    else if (r() < 0.04) addTree('blossom', x, z, s, jit([1.0, 0.58, 0.7]));
    else { const k = r(); addTree(k < 0.45 ? 'oak' : k < 0.8 ? 'oak2' : 'small', x, z, s * (f > 0.5 ? 1.25 : 1), jit(greens[Math.floor(r() * 4)]).map(v => v * (f > 0.5 ? 0.85 : 1))); }
  }
  // dense canopy lining the forest trails
  for (let i = 0; i < 5000; i++) {
    const x = L.forest.x + (r() - 0.5) * 300, z = L.forest.z + (r() - 0.5) * 440; if (forestMask(x, z) < 0.6 || frontier(x, z) > 0.3 || blocked(x, z) || splatAt(x, z, 2) > 0.1) continue;
    if (colliders.some(c => Math.abs(c.x - x) < 9 && Math.abs(c.z - z) < 9)) continue;
    const k = r(); if (k < 0.3) addTree('pine', x, z, 1 + r() * 0.4, jit([0.08, 0.17, 0.09])); else addTree(k < 0.65 ? 'oak2' : 'oak', x, z, 1.1 + r() * 0.5, jit(greens[i % 4]).map(v => v * 0.85));
  }
  // ---- frontier vegetation ----
  const R = rng(4242); const J = c => c.map(v => v * (0.85 + R() * 0.3));
  const palmM = leafMaterial(palmTexture()), mossM = leafMaterial(mossTexture()), snowM = leafMaterial(pineM.m.map, 'snow');
  const mkBark = (c, key) => patch(new THREE.MeshStandardMaterial({ map: tex.bark, vertexColors: true, roughness: 0.95, color: new THREE.Color(...c) }), 'bark', { vBegin: SWAY });
  const darkBark = mkBark([0.55, 0.5, 0.55]), charBark = mkBark([0.22, 0.2, 0.2]), palmBark = mkBark([2.2, 1.9, 1.5]), greyBark = mkBark([1.0, 1.0, 0.9]);
  Object.assign(kinds, {
    spine: { hi: kinds.pine.hi, lo: kinds.pine.lo, m: snowM, items: [], rad: 0.5 }, spine2: { hi: kinds.pine2.hi, lo: kinds.pine2.lo, m: snowM, items: [], rad: 0.45 },
    palm: { hi: palm(1, 0), lo: palm(1, 1), m: palmM, items: [], rad: 0.4, bark: palmBark }, palm2: { hi: palm(7, 0), lo: palm(7, 1), m: palmM, items: [], rad: 0.4, bark: palmBark },
    dead: { hi: deadTree(3, 0), lo: deadTree(3, 1), items: [], rad: 0.5, bark: darkBark }, dead2: { hi: deadTree(11, 0, 10), lo: deadTree(11, 1, 10), items: [], rad: 0.5, bark: darkBark },
    char: { hi: deadTree(5, 0, 6), lo: deadTree(5, 1, 6), items: [], rad: 0.4, bark: charBark },
    willow: { hi: willow(2, 0), lo: willow(2, 1), m: mossM, items: [], rad: 0.9, bark: greyBark }, willow2: { hi: willow(9, 0), lo: willow(9, 1), m: mossM, items: [], rad: 0.9, bark: greyBark },
    acacia: { hi: broadleaf(12, { H: 7, crown: 5, trunk: 0.3, clumps: 6, squash: 0.3, cards: 16 }), lo: broadleaf(12, { H: 7, crown: 5, trunk: 0.3, clumps: 6, squash: 0.3, lod: 1 }), m: leafM, items: [], rad: 0.4 },
    birch: { hi: broadleaf(14, { H: 12, crown: 2.8, trunk: 0.22, clumps: 7, squash: 1.7, cards: 14 }), lo: broadleaf(14, { H: 12, crown: 2.8, trunk: 0.22, clumps: 7, squash: 1.7, lod: 1 }), m: leafM, items: [], rad: 0.35, bark: mkBark([3.2, 3.1, 3.0]) },
    poplar: { hi: broadleaf(15, { H: 15, crown: 2.6, trunk: 0.3, clumps: 8, squash: 2.4, cards: 14 }), lo: broadleaf(15, { H: 15, crown: 2.6, trunk: 0.3, clumps: 8, squash: 2.4, lod: 1 }), m: leafM, items: [], rad: 0.4 },
  });
  const tree = (k, x, z, s, c, tilt = 0.06) => { const y = getHeight(x, z) - 0.2; kinds[k].items.push(item(x, y, z, s, c, s * (0.9 + R() * 0.25), tilt)); addCollider(x, z, kinds[k].rad * s); if (kinds[k].m) tlight.addCanopy(x, z, 4 * s); };
  group.userData.addTree = tree;
  const occ = new Set(); const free = (x, z, s = 7) => { const k = Math.floor(x / s) + ',' + Math.floor(z / s); if (occ.has(k)) return false; occ.add(k); return true; };
  const rx = () => lerp(BOUNDS.x0 - 80, BOUNDS.x1 + 80, R()), rz = () => lerp(BOUNDS.z0 - 60, BOUNDS.z1 + 60, R());
  for (const t of extraTrees) tree(...t);
  for (let i = 0; i < 40000; i++) {
    const x = rx(), z = rz(); const b = biomeAt(x, z, 0.4); const h = getHeight(x, z); const q = R(), s = 0.8 + R() * 0.6;
    const grove = smooth(-0.1, 0.35, fbm(x * 0.012 + 300, z * 0.012, 2));
    if (!b) { // extra variety in the old valley
      if (i % 3 || h < 3 || h > 60 || frontier(x, z) > 0.2 || Math.hypot(x - L.plains.x, z - L.plains.z) < 120 || lakeDist(x, z) < 10 || foothillMask(x, z) > 0.3) continue;
      if (q > 0.12 + grove * 0.3 || getNormal(x, z, nrm).y < 0.85 || blocked(x, z, 2) || splatAt(x, z, 2) > 0.1 || nearCollider(x, z, 6)) continue;
      if (q < 0.05) tree('poplar', x, z, s, J([0.14, 0.3, 0.07])); else tree('birch', x, z, s, J(R() < 0.5 ? [0.45, 0.5, 0.08] : [0.3, 0.45, 0.08]));
      continue;
    }
    getNormal(x, z, nrm);
    if (b === 'snow') { if (h > 190 || nrm.y < 0.7 || q > 0.1 + grove * 0.5 || blocked(x, z, 1) || !free(x, z)) continue; tree(R() < 0.6 ? 'spine' : 'spine2', x, z, s * (h > 140 ? 0.8 : 1.1), J([0.07, 0.16, 0.12])); }
    else if (b === 'coast') { const sd = shoreZ(x) - z; if (h < 1.2 || nrm.y < 0.8 || q > (sd < 70 ? 0.1 : 0.04) + grove * 0.2 || blocked(x, z, 6) || splatAt(x, z, 2) > 0.1 || !free(x, z, 11)) continue; tree(R() < 0.5 ? 'palm' : 'palm2', x, z, s * 1.1, J([0.2, 0.42, 0.08]), 0.15); }
    else if (b === 'swamp') { if (q > 0.1 + grove * 0.35 || blocked(x, z, 10) || splatAt(x, z, 2) > 0.1 || !free(x, z, 11)) continue; if (R() < 0.75) tree(R() < 0.5 ? 'willow' : 'willow2', x, z, s * 1.15, J(R() < 0.3 ? [0.24, 0.28, 0.09] : [0.13, 0.24, 0.08])); else tree('dead', x, z, s, [1, 1, 1], 0.2); }
    else if (b === 'grave') { if (nrm.y < 0.75 || q > 0.12 + grove * 0.4 || blocked(x, z, 8) || !free(x, z, 9)) continue; if (R() < 0.7) tree(R() < 0.5 ? 'dead' : 'dead2', x, z, s * 1.2, [1, 1, 1], 0.2); else tree('pine2', x, z, s, J([0.07, 0.09, 0.11])); }
    else if (b === 'volcano') { if (nrm.y < 0.8 || q > 0.05 || lavaAt(x, z) > 0 || h > 120 || blocked(x, z, 2) || !free(x, z, 12)) continue; tree('char', x, z, s, [1, 1, 1], 0.3); }
    else if (b === 'canyon') { if (nrm.y < 0.9 || q > 0.035 + grove * 0.05 || blocked(x, z, 3) || !free(x, z, 14)) continue; tree('acacia', x, z, s, J([0.3, 0.36, 0.1])); }
  }
  tlight.finishCanopy();
  let total = 0;
  for (const k in kinds) { const K = kinds[k]; total += K.items.length; if (!K.items.length) continue; const parts = [{ geo: K.hi.bark, lodGeo: K.lo.bark, mat: K.bark || barkM }]; if (K.m) parts.push({ geo: K.hi.leaf, lodGeo: K.lo.leaf, mat: K.m.m, depth: K.m.d }); if (K.hi.crown) parts.push({ geo: K.hi.crown, lodGeo: K.lo.crown, mat: leafM.m, depth: leafM.d }); sc.add(parts, K.items, { near: 120, far: 1100 }); }

  // bushes
  const bushes = [];
  for (let i = 0; i < 9000 && bushes.length < 1400; i++) {
    const x = (r() - 0.5) * 1000, z = (r() - 0.5) * 1000; const h = getHeight(x, z);
    if (frontier(x, z) > 0.4 || nearSite(x, z, 2)) continue;
    if (h < 2 || h > 110 || splatAt(x, z, 3) < 0.4 || splatAt(x, z, 2) > 0.05) continue;
    if (noise(x * 0.03, z * 0.03) < 0.1 && forestMask(x, z) < 0.5) continue;
    if (clearings.some(c => Math.hypot(x - c.x, z - c.z) < c.r)) continue;
    const fh = foothillMask(x, z);
    bushes.push(item(x, h - 0.15, z, 0.7 + r() * 1.1, jit(fh > 0.4 ? [0.4, 0.33, 0.08] : greens[i % 4])));
  }
  const BC = { swamp: [0.2, 0.26, 0.07], canyon: [0.36, 0.36, 0.16], coast: [0.2, 0.42, 0.1], grave: [0.12, 0.13, 0.14] };
  for (let i = 0; i < 20000; i++) { const x = rx(), z = rz(); const b = biomeAt(x, z); if (!BC[b]) continue; const h = getHeight(x, z);
    if (h < (b === 'swamp' ? 0.3 : 2) || getNormal(x, z, nrm).y < 0.85 || nearPath(x, z, 5) || nearSite(x, z, 2) || splatAt(x, z, 2) > 0.05 || noise(x * 0.03, z * 0.03) < 0.15 || R() < 0.5) continue;
    bushes.push(item(x, h - 0.15, z, 0.6 + R() * 1.0, J(BC[b]))); }
  sc.add([{ geo: bush(9), mat: leafM.m, depth: leafM.d }], bushes, { near: 130, far: 130 });

  // ferns on the forest floor and under groves
  const ferns = []; const fr = rng(777);
  for (let i = 0; i < 40000 && ferns.length < 5000; i++) {
    const x = (fr() - 0.5) * 900, z = (fr() - 0.5) * 900; const f = forestMask(x, z); const grove = smooth(0.1, 0.35, fbm(x * 0.008 + 100, z * 0.008, 3));
    if (fr() > f * 0.9 + grove * 0.35) continue; const h = getHeight(x, z);
    if (frontier(x, z) > 0.4 || nearSite(x, z)) continue;
    if (h < 2 || h > 120 || splatAt(x, z, 3) < 0.5 || splatAt(x, z, 2) > 0.05 || nearPath(x, z, 4.5)) continue;
    if (clearings.some(c => Math.hypot(x - c.x, z - c.z) < c.r) || Math.hypot(x - L.camp.x, z - L.camp.z) < 25) continue;
    const v = 0.8 + fr() * 0.4; ferns.push(item(x, h - 0.05, z, 0.9 + fr() * 1.0, [0.16 * v, 0.34 * v, 0.07 * v]));
  }
  for (let i = 0; i < 16000; i++) { const x = rx(), z = rz(); const b = biomeAt(x, z); if (b !== 'swamp' && b !== 'coast' && b !== 'grave') continue; const h = getHeight(x, z);
    if (h < (b === 'swamp' ? 0.2 : 3) || nearPath(x, z, 4.5) || nearSite(x, z) || splatAt(x, z, 2) > 0.05 || getNormal(x, z, nrm).y < 0.85) continue;
    ferns.push(item(x, h - 0.05, z, 0.9 + R() * 1.2, J(BC[b]))); }
  const fernM = leafMaterial(fernTexture());
  sc.add([{ geo: fern(3), mat: fernM.m, depth: fernM.d }], ferns, { near: 75, far: 75, shadow: false });

  // rocks
  const rockM = rockMaterial(tex);
  const rocks = [[], [], []];
  for (let i = 0; i < 12000; i++) {
    const x = (r() - 0.5) * 1100, z = (r() - 0.5) * 1100; const h = getHeight(x, z); if (h < -1.5 || frontier(x, z) > 0.4) continue;
    getNormal(x, z, nrm); const ld = lakeDist(x, z);
    let p = 0.02 + foothillMask(x, z) * 0.25 + smooth(40, 100, h) * 0.12 + (Math.abs(ld) < 8 ? 0.25 : 0) + (nrm.y < 0.85 ? 0.03 : 0);
    if (r() > p || nrm.y < 0.7 || blocked(x, z, 2) || splatAt(x, z, 2) > 0.1) continue;
    const big = r() < 0.15; const s = big ? 3 + r() * 5 : 0.5 + r() * 1.8;
    const it = item(x, h - s * 0.15, z, s, jit([1, 1, 1]), s * (0.7 + r() * 0.7), 0.5); it.tintAll = true; rocks[i % 3].push(it);
    if (s > 0.9) addCollider(x, z, s * 0.8);
  }
  const spires = [[], []], basalts = [], cact = [[], []], ice = [], ember = [], shroom = [], reed = [], lily = [], logs = [], stumps = [];
  const put = (list, x, z, s, c = [1, 1, 1], o = {}) => { const y = o.y ?? getHeight(x, z) - (o.sink ?? 0.1) * s; const it = item(x, y, z, s, c, s * (o.sy ?? 1), o.tilt ?? 0.1); it.tintAll = true; list.push(it); if (o.col) addCollider(x, z, o.col * s); return it; };
  const RP = { snow: 0.1, volcano: 0.16, canyon: 0.16, coast: 0.04, grave: 0.04, swamp: 0.04 };
  for (let i = 0; i < 30000; i++) {
    const x = rx(), z = rz(); const b = biomeAt(x, z); if (!b) continue; const h = getHeight(x, z); getNormal(x, z, nrm); const q = R();
    if (b === 'swamp') {
      if (nearPath(x, z, 5) || nearSite(x, z)) continue;
      if (h < -0.25 && q < 0.5) put(lily, x, z, 0.8 + R() * 0.8, J([1, 1, 1]), { y: 0, tilt: 0 });
      else if (Math.abs(h) < 0.5 && q < 0.75) put(reed, x, z, 0.8 + R() * 0.7, J([1, 1, 1]));
      else if (h > 0.3 && q < 0.12) put(shroom, x, z, 1 + R() * 1.8, R() < 0.5 ? [0.3, 1.0, 0.8] : [0.7, 0.4, 1.0]);
      else if (h > 0 && q > 0.95) put(logs, x, z, 0.8 + R() * 0.8, [0.7, 0.8, 0.6], { col: 0.8 });
      continue;
    }
    if (h < -1 || nrm.y < 0.72 || blocked(x, z, 2) || splatAt(x, z, 2) > 0.1 || lavaAt(x, z) > 0.05) continue;
    if (q < RP[b]) { const big = R() < 0.14; const s = big ? 3 + R() * 4 : 0.5 + R() * 1.8; if (big && nearPath(x, z, 12)) continue; put(rocks[i % 3], x, z, s, J([1, 1, 1]), { sink: 0.15, sy: 0.7 + R() * 0.7, tilt: 0.5, col: s > 0.9 ? 0.8 : 0 }); continue; }
    const w = R();
    if (b === 'volcano') { if (w < 0.035 && !nearPath(x, z, 16)) put(spires[i % 2], x, z, 1.5 + R() * 3.5, [1, 1, 1], { sy: 0.8 + R() * 0.8, tilt: 0.3, col: 0.9 }); else if (w < 0.09 && !nearPath(x, z, 10)) put(basalts, x, z, 0.8 + R() * 1.2, [1, 1, 1], { col: 1.8, tilt: 0.15 }); else if (w < 0.12) put(ember, x, z, 0.5 + R() * 1.1, [1, 0.35, 0.08], { col: 0.6 }); }
    else if (b === 'canyon') { if (w < 0.02 && !nearPath(x, z, 18)) put(spires[i % 2], x, z, 2 + R() * 3.5, [1, 1, 1], { sy: 1 + R() * 1.2, tilt: 0.1, col: 0.9 }); else if (w < 0.2) put(cact[0], x, z, 0.7 + R() * 0.7, J([1, 1, 1]), { col: 0.45 }); else if (w < 0.35) put(cact[1], x, z, 0.6 + R() * 0.8, J([1, 1, 1])); }
    else if (b === 'snow') { if (w < 0.07) put(ice, x, z, 0.6 + R() * 1.6, [0.5, 0.8, 1.0], { col: 0.7 }); else if (w < 0.09 && !nearPath(x, z, 14)) put(spires[i % 2], x, z, 2 + R() * 3, [0.9, 1, 1.2], { sy: 1.3, tilt: 0.2, col: 0.9 }); }
    else if (b === 'grave') { if (w < 0.06) put(shroom, x, z, 1 + R() * 1.5, [0.6, 0.35, 1.0]); else if (w < 0.09) put(stumps, x, z, 1 + R(), [0.6, 0.6, 0.7], { col: 0.5 }); else if (w < 0.11) put(logs, x, z, 1, [0.6, 0.6, 0.7], { col: 0.8 }); }
    else if (b === 'coast') { if (w < 0.04 && h < 5) put(logs, x, z, 0.7 + R() * 0.5, [2.2, 2.4, 2.6]); }
  }
  // old valley floor detail: logs, stumps, mushrooms, shore reeds and lilies
  for (let i = 0; i < 26000; i++) {
    const x = (R() - 0.5) * 900, z = (R() - 0.5) * 900 + 80; if (frontier(x, z) > 0.3) continue; const h = getHeight(x, z); const f = forestMask(x, z), q = R();
    const wet = lakeDist(x, z) < 30 || riverDist(x, z) < 25;
    if (wet) { if (Math.hypot(x - L.dock.x, z - L.dock.z) < 30 || nearPath(x, z, 8) || (x > 180 && x < 240 && z > 100 && z < 170)) continue;
      if (h > -0.8 && h < 0.6 && q < 0.5 && noise(x * 0.05, z * 0.05) > -0.1) put(reed, x, z, 0.8 + R() * 0.6, J([1.1, 1.1, 1])); else if (h < -0.8 && h > -3 && q < 0.12) put(lily, x, z, 1, [1, 1, 1], { y: 0, tilt: 0 }); continue; }
    if (h < 3 || h > 80 || q > f * 0.25 + 0.012 || getNormal(x, z, nrm).y < 0.9 || blocked(x, z, 3) || splatAt(x, z, 2) > 0.05 || nearCollider(x, z, 3) || Math.hypot(x - 10, z - 150) < 90) continue;
    const w = R(); if (w < 0.3) put(logs, x, z, 0.8 + R() * 0.7, J([1, 1, 1]), { col: 0.9 }); else if (w < 0.55) put(stumps, x, z, 0.8 + R() * 0.8, J([1, 1, 1]), { col: 0.5 }); else if (f > 0.3) put(shroom, x, z, 0.7 + R() * 0.8, R() < 0.5 ? [1, 0.25, 0.15] : [0.9, 0.7, 0.4]);
  }
  const solidM = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), 'solidveg', { fHead: CLOUD_SHADOW + TLIGHT_GLSL, fLight: 'reflectedLight.directDiffuse *= cloudShadow(vWPos) * farShadow(vWPos, tLight(vWPos.xz).b);' });
  const reedM = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'reed', { vBegin: 'float ph = instanceMatrix[3].x * 0.3 + instanceMatrix[3].z * 0.2; transformed.x += sin(uTime * 1.8 + ph) * 0.08 * max(position.y, 0.0) * uWind.z; transformed.z += cos(uTime * 1.4 + ph) * 0.05 * max(position.y, 0.0) * uWind.z;' });
  const glowM = (key, k) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, flatShading: true }), key, { fEmit: `totalEmissiveRadiance += diffuseColor.rgb * ${k} * (0.8 + 0.2 * sin(uTime * 2.0 + vWPos.x * 0.3));` });
  const addS = (geo, mat, list, near, shadow = true, lodGeo, far) => { if (list.length) sc.add([{ geo, mat, lodGeo }], list, { near, far: far || near, shadow }); };
  spires.forEach((l, i) => addS(spire(i * 7 + 1, 1), rockM, l, 200, true, spire(i * 7 + 1, 0), 900));
  addS(basalt(3), rockM, basalts, 350); addS(cactus(0), solidM, cact[0], 220); addS(cactus(1), solidM, cact[1], 120, false);
  addS(crystals(4, 6, 3.5), glowM('iceX', '(0.25 + uNight * 0.8)'), ice, 260); addS(crystals(8, 5, 2.5), glowM('emberX', '2.2'), ember, 260, false);
  addS(mushrooms(2), glowM('shroomX', 'step(0.9, max(vColor.r, max(vColor.g, vColor.b))) * (0.25 + uNight * 2.0)'), shroom, 90, false);
  addS(reeds(), reedM, reed, 110, false); addS(lilies(), solidM, lily, 130, false); addS(logGeo(), solidM, logs, 140); addS(stumpGeo(), solidM, stumps, 110);
  rocks.forEach((list, i) => sc.add([{ geo: rockGeo(i + 3, 3, i === 2 ? 1.6 : 1), lodGeo: rockGeo(i + 3, 1, i === 2 ? 1.6 : 1), mat: rockM }], list, { near: 120, far: 700 }));

  // flowers
  const flowers = buildFlowers(r); group.add(flowers);
  group.userData.update = (cam, force) => { sc.update(cam, force); flowers.userData.update(cam); };
  group.userData.treeCount = total; group.userData.rockM = rockM; group.userData.rockGeo = rockGeo;
  return group;
}

function buildFlowers(r) {
  // crossed quads with a flower atlas, 4 variants in one texture via per-instance offset is complex; use vertex-colored heads
  const grp = new THREE.Group();
  const tex = canvasTex(256, 256, (g, w, h) => {
    const rr_ = rng(3);
    for (let i = 0; i < 5; i++) {
      const x = 30 + rr_() * 196, y = 40 + rr_() * 110;
      g.strokeStyle = '#3d6b1e'; g.lineWidth = 5; g.beginPath(); g.moveTo(128 + (x - 128) * 0.4, 256); g.quadraticCurveTo(x, 180, x, y); g.stroke();
      g.fillStyle = '#4f8a26'; g.beginPath(); g.ellipse(128 + (x - 128) * 0.6, 200, 8, 26, (x - 128) / 150, 0, 6.3); g.fill();
    }
  });
  const head = canvasTex(256, 256, (g) => {
    const rr_ = rng(3);
    for (let i = 0; i < 5; i++) {
      const x = 30 + rr_() * 196, y = 40 + rr_() * 110; g.save(); g.translate(x, y);
      g.fillStyle = '#fff'; for (let p = 0; p < 6; p++) { g.rotate(1.047); g.beginPath(); g.ellipse(13, 0, 13, 8, 0, 0, 6.3); g.fill(); }
      g.fillStyle = '#ffb020'; g.beginPath(); g.arc(0, 0, 8, 0, 6.3); g.fill(); g.restore();
    }
  });
  const mk = () => { const gs = [0, 1, 2].map(i => { const p = new THREE.PlaneGeometry(1.1, 0.9); p.translate(0, 0.42, 0); p.rotateY(i * 1.047); const n = p.attributes.normal; for (let k = 0; k < n.count; k++) n.setXYZ(k, 0, 1, 0); return p; }); return mergeGeometries(gs); };
  const geo = mk();
  const sway = 'transformed.x += sin(uTime*2.0 + instanceMatrix[3].x*0.8 + instanceMatrix[3].z)*0.08*position.y*uWind.z; transformed.z += cos(uTime*1.7 + instanceMatrix[3].z)*0.06*position.y*uWind.z;';
  const m1 = patch(new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide }), 'flw', { vBegin: sway, fNormal: 'normal = normalize(vNormal);' });
  const m2 = patch(new THREE.MeshLambertMaterial({ map: head, alphaTest: 0.5, side: THREE.DoubleSide }), 'flw2', { vBegin: sway, fNormal: 'normal = normalize(vNormal);', fLight: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmbCol * 0.5;' });
  const pal = [[1, 1, 1], [1, 0.8, 0.15], [1, 0.35, 0.5], [0.6, 0.45, 1], [1, 0.5, 0.2], [0.4, 0.65, 1]];
  const cells = new Map(); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < 640; i++) {
    const cx = (r() - 0.5) * 800, cz = (r() - 0.3) * 600; if (splatAt(cx, cz, 3) < 0.7 || frontier(cx, cz) > 0.3 || nearSite(cx, cz)) continue;
    const c = pal[Math.floor(r() * pal.length)]; const n = 8 + r() * 18;
    for (let k = 0; k < n; k++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * 9, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (splatAt(x, z, 3) < 0.6 || splatAt(x, z, 2) > 0.1) continue;
      const key = `${Math.floor(x / 80)},${Math.floor(z / 80)}`; if (!cells.has(key)) cells.set(key, []);
      const s = 0.45 + r() * 0.4; q.setFromAxisAngle(V3(0, 1, 0), r() * 3);
      cells.get(key).push([m4.clone().compose(V3(x, getHeight(x, z) - 0.05, z), q, V3(s, s, s)), c]);
    }
  }
  for (const [key, list] of cells) {
    const a = new THREE.InstancedMesh(geo, m1, list.length), b = new THREE.InstancedMesh(geo, m2, list.length); const col = new THREE.Color();
    list.forEach(([m, c], i) => { a.setMatrixAt(i, m); b.setMatrixAt(i, m); b.setColorAt(i, col.setRGB(...c)); });
    a.computeBoundingSphere(); b.computeBoundingSphere(); a.receiveShadow = b.receiveShadow = true; grp.add(a, b);
  }
  grp.userData.update = cam => { for (const m of grp.children) m.visible = m.boundingSphere.center.distanceTo(cam) < 190; };
  return grp;
}
