// Purely visual ground cover streamed in around the camera: wildflowers, clover, tussocks, ferns, stones, litter.
// Nothing here has collision or touches gameplay data.
import * as THREE from 'three';
import { paved, isPaved } from './paved4.js';
import { rng, noise, smooth, lerp, clamp, patch, CLOUD_SHADOW } from './util.js';
import { TERRAIN_GLSL, TLIGHT_GLSL, getHeight, getNormal, splatAt, biomeA, biomeB, tlight, N, CELL, HALF, L, lakeDist } from './terrain.js';
import { riverDist } from './biomes.js';
import { COVER_GLSL, coverU, cover, coverAt } from './env5_shared.js';
import { foliagePatch } from './env5_grass.js';
import { buildAtlas, CELLS, GRID, CELL_UV } from './env5_atlas.js';

// ---------- templates: position, uv (0..1, v up), aS = sway weight ----------
class T {
  constructor() { this.p = []; this.uv = []; this.n = []; this.s = []; this.i = []; }
  v(p, u, v, n, s) { this.p.push(...p); this.uv.push(u, v); const l = Math.hypot(...n) || 1; this.n.push(n[0] / l, n[1] / l, n[2] / l); this.s.push(s); return this.p.length / 3 - 1; }
  strip(rows, cols, fn) { const b = this.p.length / 3; for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) fn(i / cols, j / rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = b + j * (cols + 1) + i, c = a + cols + 1; this.i.push(a, a + 1, c, a + 1, c + 1, c); } }
  geo() { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(this.s, 1)); g.setIndex(this.i); return g; }
}
function crossT(n = 3, rows = 2) {
  const t = new T();
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI + 0.3, c = Math.cos(a), s = Math.sin(a), o = (k - 1) * 0.06, lean = k % 2 ? 0.12 : -0.12;
    t.strip(rows, 1, (u, v) => { const x = (u - 0.5) * (k === 1 ? 1.05 : 0.95), h = v * (k === 2 ? 0.9 : 1), z = o + lean * v; t.v([c * x - s * z, h - 0.03, s * x + c * z], k % 2 ? 1 - u : u, v, [c * x * 1.2 - s * 0.3, 1, s * x * 1.2 + c * 0.3], v * v); }); }
  return t.geo();
}
function rosetteT(n = 7, rows = 3, up = 0.75, wid = 0.42, seed = 3) {
  const t = new T(), r = rng(seed);
  for (let k = 0; k < n; k++) { const a = k / n * 6.283 + r() * 0.6, c = Math.cos(a), s = Math.sin(a), len = 0.75 + r() * 0.4, lift = up * (0.7 + r() * 0.6);
    t.strip(rows, 1, (u, v) => { const d = v * len * 0.8, y = Math.sin(v * 2.3) * lift * len * 0.6 + 0.02, x = (u - 0.5) * wid * len * 1.3; t.v([c * d - s * x, y, s * d + c * x], u, v, [c * 0.5, 1, s * 0.5], v * 0.6); }); }
  return t.geo();
}
function matT() { // low cushion of overlapping tilted cards
  const t = new T(), r = rng(8);
  for (let k = 0; k < 7; k++) { const a = k * 2.4, d = k ? 0.3 + r() * 0.2 : 0, cx = Math.cos(a) * d, cz = Math.sin(a) * d, y = k ? 0.08 + r() * 0.08 : 0.16, sz = 0.26 + r() * 0.1, c = Math.cos(a), s = Math.sin(a);
    t.strip(1, 1, (u, v) => { const x = (u - 0.5) * 2 * sz, z = (v - 0.5) * 2 * sz; t.v([cx + c * x - s * z, y - x * (k ? 0.6 : 0.2), cz + s * x + c * z], u, v, [cx, 1, cz], 0.1); }); }
  return t.geo();
}
function flatT() { const t = new T(); t.strip(2, 2, (u, v) => t.v([(u - 0.5) * 2, 0.05, (v - 0.5) * 2], u, v, [0, 1, 0], 0)); return t.geo(); }

// solid templates carry vertex colours in `color`
function solidGeo(parts) {
  const p = [], n = [], c = [];
  for (const [g0, col] of parts) { const g = g0.index ? g0.toNonIndexed() : g0; const P = g.attributes.position, Nn = g.attributes.normal;
    for (let i = 0; i < P.count; i++) { p.push(P.getX(i), P.getY(i), P.getZ(i)); n.push(Nn.getX(i), Nn.getY(i), Nn.getZ(i)); const k = typeof col === 'function' ? col(P.getX(i), P.getY(i), P.getZ(i)) : col; c.push(...k); } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
}
function stoneGeo() {
  const r = rng(5), parts = [];
  for (const [x, z, s] of [[0, 0, 1], [1.3, 0.5, 0.5], [-0.9, 0.9, 0.38], [0.3, -1.3, 0.3]]) {
    const g = new THREE.IcosahedronGeometry(1, s > 0.6 ? 1 : 0), P = g.attributes.position, o = r() * 9;
    for (let i = 0; i < P.count; i++) { const vx = P.getX(i), vy = P.getY(i), vz = P.getZ(i), k = 1 + noise(vx * 1.3 + o, vz * 1.3 + vy) * 0.3; P.setXYZ(i, vx * k * 1.2, vy * k * 0.7, vz * k); }
    g.computeVertexNormals(); g.scale(s, s, s).translate(x, s * 0.15, z); const k = 0.8 + r() * 0.4;
    parts.push([g, (a, y) => { const q = k * lerp(0.55, 1.1, smooth(-0.2, 0.6, y / s)); return [q, q, q]; }]);
  }
  return solidGeo(parts);
}
function shroomGeo() {
  const r = rng(6), parts = [];
  for (let i = 0; i < 5; i++) { const a = r() * 6.28, d = i ? 0.5 + r() * 0.8 : 0, h = i ? 0.4 + r() * 0.5 : 1, x = Math.cos(a) * d, z = Math.sin(a) * d;
    parts.push([new THREE.CylinderGeometry(h * 0.09, h * 0.13, h, 5, 1, true).translate(x, h / 2, z), [-1, 0.8, 0.7]]);
    parts.push([new THREE.SphereGeometry(h * 0.42, 8, 3, 0, 6.283, 0, 1.7).scale(1, 0.65, 1).translate(x, h * 0.95, z), (px, py) => { const k = 0.7 + (py - h * 0.9) / h * 1.5; return [k, k, k]; }]); }
  return solidGeo(parts);
}
function stickGeo() {
  const r = rng(7), parts = [];
  for (let i = 0; i < 4; i++) { const l = 1 + r() * 1.2, g = new THREE.CylinderGeometry(0.025, 0.045, l, 4, 1, true).rotateZ(Math.PI / 2).rotateY(r() * 3).translate(r() - 0.5, 0.04 + i * 0.02, r() - 0.5); const k = 0.7 + r() * 0.5; parts.push([g, [k, k, k]]); }
  return solidGeo(parts);
}

const VHEAD = `${TERRAIN_GLSL}${TLIGHT_GLSL}${COVER_GLSL}
uniform vec3 uSunDir; uniform float uCloud, uNight, uWet, uRange;
${CLOUD_SHADOW.replace('texture2D(uNoise, q * 0.0011 + uTime * vec2(0.004, 0.002))', 'textureLod(uNoise, q * 0.0011 + uTime * vec2(0.004, 0.002), 0.0)')}
attribute vec4 a0; attribute vec4 a1; attribute vec4 a2;`;
const XFORM = (align) => `
  vec3 ip = a0.xyz; float cd = distance(ip, cameraPosition);
  float fk = smoothstep(uRange, uRange * 0.72, cd + a1.w * uRange * 0.12);
  float cr = cos(a1.x), sr = sin(a1.x);
  vec3 lp = position * a0.w * fk; lp.y *= a1.z;
  lp.xz = mat2(cr, sr, -sr, cr) * lp.xz;
  vec3 ln = normal; ln.xz = mat2(cr, sr, -sr, cr) * ln.xz;
  vec2 tuv = tUv(ip.xz); vec2 nxz = textureLod(uCover2, tuv, 0.0).rg * 2.0 - 1.0;
  vec3 tn = normalize(vec3(nxz.x, sqrt(max(1.0 - dot(nxz, nxz), 0.05)), nxz.y));
  ${align ? 'lp.y -= dot(tn.xz, lp.xz) / tn.y;' : ''}
  vec3 wp = ip + lp; vec4 tl = tLight(ip.xz);`;

function cardMaterial(atlas, kind, range) {
  const flat = kind === 'flat' || kind === 'mat';
  const m = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.42, side: THREE.DoubleSide });
  return foliagePatch(m, 'sc5' + kind, {
    uniforms: { ...coverU(), uRange: { value: range } },
    vHead: `${VHEAD} attribute float aS; varying vec3 vC; varying vec3 vN; varying vec4 vL;`,
    vProject: `${XFORM(flat || kind === 'rosette')}
      float gust = 0.0;
      ${flat ? '' : `gust = gustAt(ip.xz) * min(uWind.z, 2.0);
      float sw = aS * a0.w * a2.w * fk;
      wp.xz += (uWind.xy * (0.05 + gust * 0.28) + vec2(sin(uTime * 2.3 + a1.w * 40.0), cos(uTime * 1.9 + a1.w * 30.0)) * 0.025) * sw;
      if (cd < 40.0) for (int i = 0; i < 4; i++) { vec4 pu = uPush[i]; if (pu.w > 0.0) { vec2 dv = ip.xz - pu.xz; float d = length(dv); float k = smoothstep(pu.w + 0.3, 0.1, d) * step(abs(pu.y - ip.y), 2.5); wp.xz += dv / max(d, 0.05) * k * sw * 0.5; wp.y -= k * sw * 0.25; } }`}
      float cell = a1.y; vec2 cc = vec2(mod(cell, ${GRID}.0), floor(cell / ${GRID}.0 + 0.01));
      vMapUv = (cc + vec2(uv.x, 1.0 - uv.y)) * ${CELL_UV.toFixed(6)};
      vC = a2.rgb * mix(1.0, 0.78, uWet);
      vN = normalize(mix(tn, ln, ${flat ? '0.3' : '0.6'}));
      vL = vec4(cloudShadow(wp) * farShadow(wp, tl.b), mix(0.5, 1.0, tl.r) * (1.0 - tl.a * 0.12), ${flat ? '0.6' : 'uv.y'}, cd);
      vec4 mvPosition = viewMatrix * vec4(wp, 1.0); gl_Position = projectionMatrix * mvPosition;`,
    fHead: 'varying vec3 vC; varying vec3 vN; varying vec4 vL;',
    fColor: `
      vec2 tsz = vMapUv * 2048.0; vec2 ddx = dFdx(tsz), ddy = dFdy(tsz); float mip = max(0.0, 0.5 * log2(max(max(dot(ddx, ddx), dot(ddy, ddy)), 1e-6)));
      diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + mip * 0.22));
      ${flat ? '' : 'if (vL.w < 1.6 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > (vL.w - 0.6)) discard;'}
      diffuseColor.rgb *= vC * ${flat ? '1.0' : 'mix(0.8, 1.1, smoothstep(0.0, 0.8, vL.z))'};`,
    fNormal: `gN = normalize(vN); gFace = gN; normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz); gV = normalize(cameraPosition - vWPos); gT = vL.z;
      gTrans = ${flat ? '0.1' : '0.4'} * (1.0 - uNight * 0.7); gOcc = ${flat ? '1.0' : 'mix(0.85, 1.05, smoothstep(0.0, 0.6, vL.z))'}; gAmb = vL.y * ${flat ? '1.1' : 'mix(0.95, 1.25, vL.z)'}; gSunK = vL.x; gSheen = 0.0; gFill = 0.15;`,
  });
}
function solidMaterial(range) {
  const m = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), 'sc5solid', {
    uniforms: { ...coverU(), uRange: { value: range } },
    vHead: `${VHEAD} varying vec2 vL;`,
    vProject: `${XFORM(true)}
      vColor.rgb = color.r < 0.0 ? vec3(0.55, 0.5, 0.42) : color.rgb * a2.rgb;
      vColor.rgb *= mix(1.0, 0.75, uWet);
      transformedNormal = normalize((viewMatrix * vec4(ln, 0.0)).xyz); vNormal = transformedNormal;
      vL = vec2(cloudShadow(wp) * farShadow(wp, tl.b), mix(0.5, 1.0, tl.r));
      vec4 mvPosition = viewMatrix * vec4(wp, 1.0); gl_Position = projectionMatrix * mvPosition;`,
    fHead: 'varying vec2 vL;',
    fLight: 'reflectedLight.directDiffuse *= vL.x; reflectedLight.indirectDiffuse *= vL.y;',
  });
  const ob = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => { ob(sh, r); sh.vertexShader = sh.vertexShader.replace('vWPos = (modelMatrix * wp_).xyz; }', 'vWPos = wp; }').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n#ifdef USE_SHADOWMAP\nworldPosition = vec4(wp, 1.0);\n#endif'); };
  return m;
}

// ---------- CPU mirror of the turf palette, used to tint foliage cards ----------
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const GREYK = 1 / 0.6; // atlas grey is ~0.6 linear
function turf(m, g, foot, forest) {
  let c = mix3([0.32, 0.265, 0.1], [0.21, 0.245, 0.055], smooth(0.04, 0.24, m)); c = mix3(c, [0.12, 0.215, 0.042], smooth(0.22, 0.48, m)); c = mix3(c, [0.058, 0.15, 0.036], smooth(0.55, 0.85, m));
  c = mix3(c, mix3([0.26, 0.19, 0.06], [0.12, 0.165, 0.052], smooth(0.3, 0.65, m) * 0.85), foot * 0.7);
  return mix3(c, mix3([0.075, 0.16, 0.046], [0.135, 0.195, 0.055], g), forest * 0.85);
}

const KINDS = ['cross', 'rosette', 'star', 'mat', 'flat', 'stone', 'shroom', 'stick'];
const KI = Object.fromEntries(KINDS.map((k, i) => [k, i]));
const CS = 12, STRIDE = 12;

export function buildScatter({ nearCollider }) {
  const grp = new THREE.Group(); const atlas = buildAtlas();
  const defs = {
    cross: [crossT(3, 2), 62, 6000], rosette: [rosetteT(7, 3, 0.8, 0.5), 46, 3000], star: [rosetteT(9, 2, 1.5, 0.2, 9), 55, 1200],
    mat: [matT(), 36, 2500], flat: [flatT(), 40, 1500], stone: [stoneGeo(), 48, 2000], shroom: [shroomGeo(), 36, 500], stick: [stickGeo(), 36, 600],
  };
  const solidM = solidMaterial(48);
  const L5 = KINDS.map(k => {
    const [g, range, cap] = defs[k]; const solid = !g.attributes.uv;
    const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * STRIDE), STRIDE); buf.setUsage(THREE.DynamicDrawUsage);
    ['a0', 'a1', 'a2'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
    g.instanceCount = 0;
    const mat = solid ? solidM : cardMaterial(atlas, k === 'star' ? 'rosette' : k, range);
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.visible = false; grp.add(mesh);
    return { k, g, buf, mesh, mat, range: solid ? 48 : range, cap, n: 0 };
  });

  const nrm = new THREE.Vector3();
  const canopyAt = (x, z) => { const W = tlight.W, i = clamp(Math.round((x + HALF) / tlight.cell), 0, W - 1), j = clamp(Math.round((z + HALF) / tlight.cell), 0, W - 1); return tlight.data[(j * W + i) * 4 + 3] / 255; };

  function genCell(ci, cj) {
    const out = KINDS.map(() => []); const r = rng((ci * 73856093) ^ (cj * 19349663) ^ 0x5bd1e995);
    const R = (a, b) => a + (b - a) * r(), pick = a => a[Math.floor(r() * a.length)];
    const put = (kind, cell, x, y, z, s, col, hs = 1, sway = 1) => out[KI[kind]].push(x, y, z, s, r() * 6.283, cell === null ? 0 : CELLS[cell], hs, r(), col[0], col[1], col[2], sway);
    const tint = (c, k = 1.15) => mul3(c, GREYK * k * R(0.85, 1.15));
    const white = (k = 0.8) => { const v = k * R(0.9, 1.08); return [v, v, v]; };
    const x0 = ci * CS, z0 = cj * CS;
    // dominant flower for this neighbourhood, with a companion
    const zone = (ox) => { const v = noise(x0 * 0.012 + ox, z0 * 0.012 - ox) * 0.5 + 0.5 + noise(x0 * 0.05 + ox, z0 * 0.05) * 0.15; return clamp(v, 0, 0.999); };
    const FL = ['poppy', 'buttercup', 'daisy', 'cornflower', 'daisy', 'lupine', 'buttercup', 'parsley', 'daisy', 'lupinr', 'yarrow'];
    const f1 = FL[Math.floor(zone(11) * FL.length)], f2 = FL[Math.floor(zone(57) * FL.length)];
    const tries = 150;
    for (let n = 0; n < tries; n++) {
      const x = x0 + r() * CS, z = z0 + r() * CS, q = r(), q2 = r();
      if (Math.abs(x) > HALF - 20 || Math.abs(z) > HALF - 20) continue;
      const h = getHeight(x, z); if (h < -0.7 || h > 190) continue;
      const k4 = (clamp(Math.round((z + HALF) / CELL), 0, N) * (N + 1) + clamp(Math.round((x + HALF) / CELL), 0, N)) * 4;
      const tot = biomeB[k4 + 3] / 255; let b = null;
      if (tot > 0.5) { const w = [biomeA[k4], biomeA[k4 + 1], biomeA[k4 + 2], biomeA[k4 + 3], biomeB[k4], biomeB[k4 + 1]]; b = ['snow', 'volcano', 'swamp', 'canyon', 'coast', 'grave'][w.indexOf(Math.max(...w))]; }
      const path = splatAt(x, z, 0), forest = splatAt(x, z, 1), tall = splatAt(x, z, 2), dens = splatAt(x, z, 3);
      if (tall > 0.15) continue;
      const m = coverAt(x, z, 0), g = coverAt(x, z, 1), bare = coverAt(x, z, 2), fl = coverAt(x, z, 3), foot = coverAt(x, z, 2, cover.b), settle = coverAt(x, z, 3, cover.b);
      if (settle > 0.3) continue;
      if (paved.list.length && isPaved(x, z)) continue;
      if (b === 'volcano' && (biomeB[k4 + 2] > 5)) continue;
      getNormal(x, z, nrm); if (nrm.y < 0.8) continue;
      const y = h - 0.03, clumpN = noise(x * 0.11 + 7, z * 0.11) * 0.5 + 0.5, clump2 = noise(x * 0.23, z * 0.23 + 31) * 0.5 + 0.5;
      const can = canopyAt(x, z);
      const stoneC = { snow: [0.3, 0.32, 0.36], volcano: [0.07, 0.065, 0.065], canyon: [0.36, 0.2, 0.12], coast: [0.42, 0.38, 0.32], grave: [0.17, 0.16, 0.18], swamp: [0.14, 0.14, 0.11] }[b] || [0.27, 0.25, 0.22];
      const stone = (s = 1) => put('stone', null, x, h, z, R(0.07, 0.2) * s * (q2 > 0.93 ? 1.8 : 1), mul3(stoneC, R(0.75, 1.2)), R(0.7, 1.2));

      if (path > 0.45) { if (q < 0.02 && path < 0.8) stone(0.5); continue; }
      if (path > 0.12) { // verges
        if (q < 0.035) stone(0.7);
        else if (q < 0.2 && !b && h > 2) put('cross', pick(['tuft', 'tuft', 'oats']), x, y, z, R(0.35, 0.55), tint(turf(m, g, foot, forest)));
        else if (q < 0.25 && !b && h > 2 && forest < 0.5) put('cross', pick(['daisy', 'yarrow', 'buttercup']), x, y, z, R(0.35, 0.5), white());
        continue;
      }
      if (nearCollider(x, z, 0.2)) continue;

      if (!b) {
        const tc = turf(m, g, foot, Math.max(forest, can * 0.5));
        if (h < 1.6) { // shoreline
          const wet = lakeDist(x, z) < 40 || riverDist(x, z) < 30; if (!wet || Math.hypot(x - L.dock.x, z - L.dock.z) < 22) continue;
          if (h < 0.5) { if (clumpN > 0.62 && q < 0.4) put('cross', q2 < 0.45 ? 'cattail' : 'sedge', x, h - 0.1, z, R(1.1, 1.7), q2 < 0.45 ? white(0.75) : tint([0.13, 0.17, 0.06]), 1.25, 0.7); else if (q > 0.9 && h > -0.2) stone(1.3); }
          else if (q < 0.12) stone(1.2); else if (q < 0.26 && clumpN > 0.5) put('cross', q2 < 0.2 ? 'iris' : 'tuft', x, y, z, R(0.5, 0.9), q2 < 0.2 ? white() : tint([0.15, 0.19, 0.07]));
          continue;
        }
        if (dens < 0.3) { if (q < 0.05) stone(1.3); continue; }
        if (bare > 0.4) { if (q < 0.16) stone(); else if (q < 0.24) put('cross', 'tuft', x, y, z, R(0.3, 0.5), tint(tc)); continue; }
        const wood = Math.max(forest, can * 0.6);
        if (wood > 0.45 && foot < 0.5) {
          if (clumpN > 0.52 && q < 0.3) put('rosette', 'fern', x, y, z, R(0.5, 0.95), tint(mix3(tc, [0.10, 0.19, 0.055], 0.6), 1.4), 1, 0.5);
          else if (clump2 > 0.62 && q < 0.36) put('rosette', q2 < 0.5 ? 'leaf' : 'fern', x, y, z, R(0.3, 0.5), tint([0.09, 0.17, 0.06], 1.3), 1.1, 0.5);
          else if (q < 0.10) put('flat', 'litterB', x, h, z, R(0.6, 1.1), white(0.75));
          else if (q < 0.13) put('stick', null, x, h, z, R(0.6, 1.2), mul3([0.13, 0.09, 0.06], R(0.8, 1.3)));
          else if (q < 0.155) put('shroom', null, x, y, z, R(0.14, 0.26), pick([[0.45, 0.25, 0.12], [0.6, 0.12, 0.06], [0.6, 0.5, 0.38]]));
          else if (q < 0.19) stone(1.2);
          else if (q < 0.19 + 0.25 * smooth(0.55, 0.75, clump2) * (1 - smooth(0.5, 0.6, clumpN))) put('cross', zone(3) < 0.5 ? 'bluebell' : 'anemone', x, y, z, R(0.4, 0.6), white(0.85));
          else if (q > 0.85) put('cross', 'tuft', x, y, z, R(0.4, 0.7), tint(tc));
          continue;
        }
        if (foot > 0.45) {
          if (can > 0.3 && q < 0.18) put('flat', 'litterA', x, h, z, R(0.6, 1.1), white(0.6));
          else if (q < 0.04) stone(1.3);
          else if (q < 0.07 + 0.3 * smooth(0.55, 0.75, clumpN)) put('cross', q2 < 0.8 ? 'heather' : 'yarrow', x, y, z, R(0.5, 0.8), white(0.7), 0.75, 0.5);
          else if (q2 > 0.86) put('cross', pick(['oats', 'oats', 'plume', 'tuft']), x, y, z, R(0.6, 1.0), tint(mix3(tc, [0.34, 0.25, 0.12], 0.35)));
          else if (q2 > 0.82) put('rosette', 'fern', x, y, z, R(0.5, 0.8), tint(mix3(tc, [0.24, 0.15, 0.06], 0.6), 1.1), 1, 0.5);
          else if (q2 > 0.80) put('cross', 'sprig', x, y, z, R(0.7, 1.1), tint(pick([[0.28, 0.12, 0.05], [0.2, 0.17, 0.06], [0.13, 0.15, 0.06]]), 1.1), 0.8, 0.3);
          continue;
        }
        // open meadow
        const dry = smooth(0.32, 0.1, m), clov = smooth(0.36, 0.2, g) * (1 - dry), high = smooth(0.6, 0.8, g);
        if (h > 70) { if (q < 0.08) stone(1.3); else if (q < 0.2) put('cross', 'tuft', x, y, z, R(0.35, 0.6), tint(tc)); else if (q < 0.26 && clumpN > 0.5) put('cross', pick(['daisy', 'cornflower', 'lupine']), x, y, z, R(0.3, 0.45), white()); continue; }
        if (q < fl * 0.55 * smooth(0.3, 0.65, clump2) + 0.02) { let f = q2 < 0.65 ? f1 : q2 < 0.9 ? f2 : 'daisy'; const lup = f === 'lupine' || f === 'lupinr'; if (lup && r() < 0.55) f = 'daisy'; else if (f === 'parsley' && r() < 0.5) f = 'buttercup'; const big = f === 'lupine' || f === 'lupinr' || f === 'parsley'; put('cross', f, x, y, z, R(0.55, 0.85) * (f === 'parsley' ? 0.95 : big ? 1.15 : 1) * (1 + high * 0.3), white(0.8), 1.15); continue; }
        const q3 = r();
        if (q3 < clov * 0.4) { if (q2 < 0.4) put('mat', 'clover', x, h, z, R(0.4, 0.65), tint(mix3(tc, [0.08, 0.18, 0.065], 0.6), 1.1), 1.3); else put('cross', 'cloverfl', x, y, z, R(0.55, 0.8), white(0.85), 0.9, 0.4); continue; }
        if (q3 < 0.04 + high * 0.28 + dry * 0.06) { const c = pick(high > 0.3 ? ['oats', 'oats', 'oats', 'plume', 'tuft'] : ['tuft', 'oats', 'tuft']); put('cross', c, x, y, z, R(0.5, 0.8) * (1 + high * 0.2), tint(mix3(tc, [0.30, 0.26, 0.11], c === 'tuft' ? 0.0 : 0.2), 1.0), 1.1); continue; }
        if (q3 > 0.93 && clumpN > 0.5) { if (m > 0.45) put('rosette', 'leaf', x, y, z, R(0.3, 0.45), tint(mix3(tc, [0.08, 0.17, 0.05], 0.5), 1.15), 0.9, 0.4); else put('cross', 'yarrow', x, y, z, R(0.5, 0.7), white(0.8)); continue; }
        if (q3 > 0.918 && q3 < 0.925) put('rosette', 'fern', x, y, z, R(0.45, 0.7), tint(mix3(tc, [0.08, 0.16, 0.05], 0.5), 1.2), 1, 0.5);
        else if (q3 > 0.90 && q3 < 0.906) stone();
        continue;
      }

      switch (b) {
        case 'swamp': {
          const tc = mix3([0.165, 0.175, 0.058], [0.085, 0.132, 0.04], m);
          if (h < 0.45) { if (clumpN > 0.5 && q < 0.4) put('cross', q2 < 0.4 ? 'cattail' : 'sedge', x, h - 0.1, z, R(1.0, 1.6), q2 < 0.4 ? white(0.7) : tint(tc), 1.2, 0.7); else if (q > 0.95 && h > 0) put('cross', 'iris', x, y, z, R(0.7, 1.0), white(0.75)); break; }
          if (q < 0.12 * smooth(0.4, 0.7, clumpN) + 0.02) put('cross', pick(['sedge', 'tuft', 'sedge']), x, y, z, R(0.6, 1.1), tint(tc));
          else if (q < 0.17 && clump2 > 0.6) put('cross', zone(5) < 0.6 ? 'cotton' : 'iris', x, y, z, R(0.55, 0.85), white(0.75));
          else if (q > 0.9 && clump2 < 0.45) put('rosette', q2 < 0.5 ? 'fern' : 'leaf', x, y, z, R(0.45, 0.8), tint([0.08, 0.14, 0.045], 1.2), 1, 0.5);
          else if (q > 0.86 && q < 0.88) put('shroom', null, x, y, z, R(0.15, 0.28), [0.4, 0.3, 0.2]);
          break; }
        case 'canyon': {
          const tc = mix3([0.33, 0.25, 0.12], [0.21, 0.215, 0.11], m);
          if (q < 0.07) stone(1.3);
          else if (q < 0.07 + 0.05 + dens * 0.5 * smooth(0.3, 0.7, clumpN)) put('cross', pick(['tuft', 'oats', 'tuft']), x, y, z, R(0.45, 0.85), tint(tc, 1.1));
          else if (q2 > 0.965) put('cross', 'scrub', x, y, z, R(0.7, 1.3), tint(pick([[0.2, 0.2, 0.12], [0.24, 0.19, 0.11], [0.16, 0.18, 0.11]]), 1.2), 0.85, 0.25);
          else if (q2 > 0.95) put('star', 'spike', x, y, z, R(0.4, 0.75), tint([0.13, 0.19, 0.14], 1.2), 0.9, 0.05);
          else if (q2 > 0.90 && clump2 > 0.6) put('cross', zone(9) < 0.5 ? 'marigold' : 'yarrow', x, y, z, R(0.35, 0.5), white(0.8));
          else if (q2 > 0.89) put('cross', 'twigs', x, y, z, R(0.5, 0.9), tint([0.2, 0.14, 0.1]), 0.8, 0.1);
          break; }
        case 'coast': {
          if (h < 1.0) break;
          const tc = mix3([0.30, 0.285, 0.135], [0.13, 0.2, 0.08], smooth(0.15, 0.7, m));
          if (h < 5.5) { // dunes
            if (q < 0.3 * smooth(0.5, 0.75, clumpN) * smooth(1.5, 3.5, h)) put('cross', pick(['tuft', 'oats', 'plume']), x, y, z, R(0.6, 1.1), tint([0.30, 0.30, 0.16], 1.3), 1.15);
            else if (q > 0.97) stone(0.9); else if (q > 0.955) put('stick', null, x, h, z, R(0.6, 1.3), [0.4, 0.36, 0.3]);
            else if (q > 0.93 && h > 3 && clump2 > 0.55) put('cross', 'thrift', x, y, z, R(0.4, 0.55), white(0.8));
            break; }
          if (q < 0.08 + 0.25 * smooth(0.55, 0.8, g)) put('cross', pick(['tuft', 'oats', 'plume']), x, y, z, R(0.6, 1.0), tint(mix3(tc, [0.32, 0.29, 0.16], 0.3), 1.2), 1.1);
          else if (q < 0.45 && q > 0.45 - (0.03 + fl * 0.5) * smooth(0.35, 0.6, clump2) - 0.01) put('cross', q2 < 0.7 ? ['thrift', 'daisy', 'yarrow', 'thrift'][Math.floor(zone(21) * 4)] : 'daisy', x, y, z, R(0.4, 0.6), white(0.82));
          else if (q > 0.95) put('rosette', 'fern', x, y, z, R(0.5, 0.9), tint([0.09, 0.17, 0.07], 1.2), 1.1, 0.5);
          else if (q > 0.935) put('star', 'spike', x, y, z, R(0.4, 0.7), tint([0.12, 0.2, 0.1], 1.2), 1, 0.2);
          else if (q > 0.92) put('cross', 'sprig', x, y, z, R(0.6, 1.0), tint([0.1, 0.16, 0.07], 1.15), 0.8, 0.3);
          break; }
        case 'grave': {
          const tc = mix3([0.135, 0.115, 0.125], [0.07, 0.09, 0.085], m);
          if (q < 0.1) put('cross', pick(['tuft', 'oats', 'sedge']), x, y, z, R(0.5, 0.9), tint(tc, 1.3));
          else if (q < 0.13) put('cross', 'twigs', x, y, z, R(0.6, 1.1), tint([0.12, 0.1, 0.11]), 0.9, 0.1);
          else if (q < 0.17) stone(1.2);
          else if (q < 0.24) put('flat', 'litterB', x, h, z, R(0.6, 1.1), [0.4, 0.38, 0.45]);
          else if (q < 0.26) put('stick', null, x, h, z, R(0.7, 1.3), [0.1, 0.09, 0.1]);
          else if (q < 0.28) put('shroom', null, x, y, z, R(0.15, 0.3), [0.35, 0.3, 0.42]);
          else if (q > 0.8 && clump2 > 0.62) put('cross', 'ghost', x, y, z, R(0.45, 0.7), white(0.9));
          break; }
        case 'snow': {
          if (q < 0.035) stone(1.5);
          else if (q < 0.035 + 0.16 * smooth(0.55, 0.8, clumpN) + can * 0.06) put('cross', 'frost', x, y - 0.05, z, R(0.4, 0.75), white(0.8), 0.9, 0.6);
          else if (q > 0.985) put('cross', 'twigs', x, y - 0.05, z, R(0.6, 1.1), tint([0.16, 0.12, 0.1]), 0.9, 0.1);
          else if (q > 0.975) put('cross', 'sprig', x, y - 0.12, z, R(0.6, 1.0), tint([0.07, 0.12, 0.09], 1.2), 0.7, 0.2);
          break; }
        case 'volcano': {
          if (q < 0.09) stone(1.5);
          else if (q < 0.115) put('cross', 'twigs', x, y, z, R(0.5, 1.0), tint([0.06, 0.05, 0.05]), 0.9, 0.1);
          else if (q < 0.2 && clumpN > 0.62) put('cross', 'tuft', x, y, z, R(0.35, 0.6), tint([0.16, 0.12, 0.08], 1.1));
          else if (q > 0.985) put('stick', null, x, h, z, R(0.7, 1.2), [0.04, 0.035, 0.035]);
          break; }
      }
    }
    return out.map(a => new Float32Array(a));
  }

  const cache = new Map(); const last = new THREE.Vector3(1e9, 0, 0); let scale = 1, keep = 1, pending = false, pv = 0;
  function fill(cam, budget) {
    const R = 62 * scale, c0 = Math.floor((cam.x - R) / CS), c1 = Math.floor((cam.x + R) / CS), d0 = Math.floor((cam.z - R) / CS), d1 = Math.floor((cam.z + R) / CS);
    const list = [];
    for (let j = d0; j <= d1; j++) for (let i = c0; i <= c1; i++) { const d = Math.hypot((i + 0.5) * CS - cam.x, (j + 0.5) * CS - cam.z) - CS * 0.7; if (d < R) list.push([d, i, j]); }
    list.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    for (const l of L5) l.n = 0; pending = false; const t0 = performance.now();
    for (const [d, i, j] of list) {
      const key = i * 4096 + j; let cell = cache.get(key);
      if (!cell) { if (performance.now() - t0 > budget) { pending = true; continue; } cache.set(key, cell = genCell(i, j)); }
      for (let k = 0; k < L5.length; k++) {
        const l = L5[k], a = cell[k]; if (!a.length || d > l.range * scale + 6) continue;
        let n = a.length / STRIDE; if (keep < 1) n = Math.ceil(n * keep); n = Math.min(n, l.cap - l.n); if (n <= 0) continue;
        l.buf.array.set(n * STRIDE === a.length ? a : a.subarray(0, n * STRIDE), l.n * STRIDE); l.n += n;
      }
    }
    for (const l of L5) { l.g.instanceCount = l.n; l.mesh.visible = l.n > 0; if (l.n) { l.buf.clearUpdateRanges(); l.buf.addUpdateRange(0, l.n * STRIDE); l.buf.needsUpdate = true; } }
    if (cache.size > 900) for (const key of cache.keys()) { if (cache.size < 600) break; cache.delete(key); }
  }
  grp.userData.update = (cam, force) => {
    const high = cam.y - Math.max(0, getHeight(cam.x, cam.z)) > 70;
    grp.visible = !high; if (high) return;
    if (pv !== paved.v) { pv = paved.v; cache.clear(); force = true; }
    const d = Math.hypot(cam.x - last.x, cam.z - last.z);
    if (!force && !pending && d < 5) return;
    last.copy(cam); fill(cam, force || d > 40 ? 1e9 : 4);
  };
  grp.userData.setTune = T => {
    scale = T ? clamp(T.view, 0.6, 1.2) : 1; keep = T ? Math.min(1, T.foliage) : 1;
    for (const l of L5) l.mat.userData.u.uRange.value = l.range * scale;
    last.set(1e9, 0, 0);
  };
  grp.userData.setDetail = D => {
    scale = D ? D.scatterScale ?? 0.65 : 1; keep = D ? D.scatterKeep ?? 0.5 : 1;
    for (const l of L5) l.mat.userData.u.uRange.value = l.range * scale;
    last.set(1e9, 0, 0);
  };
  return grp;
}
