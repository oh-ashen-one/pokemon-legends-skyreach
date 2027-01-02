// Grass blades: clumped, curved geometry with species variation, rolling gusts and translucent lighting.
import * as THREE from 'three';
import { rng, patch, CLOUD_SHADOW } from './util.js';
import { TERRAIN_GLSL, TLIGHT_GLSL } from './terrain.js';
import { COVER_GLSL, PALETTE_GLSL, coverU } from './env5_shared.js';
import { paved, PAVED_GLSL, updatePaved } from './paved4.js';

// Custom direct lighting shared by blades and ground-cover cards.
// gN: shading normal (world), gT: 0 root .. 1 tip, gTrans: translucency, gOcc: self shadowing, gSheen: specular sheen.
export const FOLIAGE_LIGHT = `
vec3 gN = vec3(0.0, 1.0, 0.0); vec3 gV = vec3(0.0, 0.0, 1.0); vec3 gFace = vec3(0.0, 1.0, 0.0);
float gT = 1.0, gTrans = 1.0, gOcc = 1.0, gSheen = 0.0, gSunK = 1.0, gAmb = 1.0, gFill = 0.0;
void RE_Direct_Foliage(const in IncidentLight L, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in LambertMaterial m, inout ReflectedLight rl){
  vec3 l = transformDirectionByInverseViewMatrix(L.direction, viewMatrix);
  vec3 lc = L.color;
  #if NUM_DIR_LIGHTS > 0
  if (dot(L.direction, directionalLights[0].direction) > 0.9999) lc = mix(lc, directionalLights[0].color, gFill);
  #endif
  lc *= gSunK;
  float nl = dot(gN, l);
  float diff = clamp(nl * 0.85 + 0.15 + 0.1 * (1.0 - smoothstep(0.2, 0.7, l.y)), 0.0, 1.0) * 1.08;
  vec3 alb = m.diffuseColor * RECIPROCAL_PI;
  rl.directDiffuse += lc * alb * diff * gOcc;
  // light passing through the blade
  float back = max(dot(-gV, l), 0.0);
  float lowSun = 1.0 - smoothstep(0.2, 0.7, l.y);
  float thru = (0.05 + 0.06 * lowSun + (1.0 + 0.5 * lowSun) * back * back * back) * gTrans * gT;
  vec3 tc = alb * mix(vec3(1.0), vec3(1.35, 1.25, 0.55), 0.8);
  rl.directDiffuse += lc * tc * thru * gOcc;
  vec3 h = normalize(l + gV + vec3(0.0, 1e-4, 0.0));
  float sp = max(dot(gFace, h), 0.0); sp *= sp; sp *= sp; sp *= sp; sp *= sp; sp *= sp;
  rl.directDiffuse += lc * (sp * gSheen * gT * gOcc) * (alb * 4.0 + 0.02);
}
void RE_Indirect_Foliage(const in vec3 irr, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in LambertMaterial m, inout ReflectedLight rl){
  rl.indirectDiffuse += irr * m.diffuseColor * RECIPROCAL_PI * gAmb;
}
#undef RE_Direct
#undef RE_IndirectDiffuse
#define RE_Direct RE_Direct_Foliage
#define RE_IndirectDiffuse RE_Indirect_Foliage
`;
export function foliagePatch(mat, key, o) {
  patch(mat, key, o);
  const ob = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    ob(sh, r);
    sh.vertexShader = sh.vertexShader.replace('vWPos = (modelMatrix * wp_).xyz; }', 'vWPos = wp; }')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n#ifdef USE_SHADOWMAP\nworldPosition = vec4(wp + vec3(0.0, 0.08, 0.0), 1.0);\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_lambert_pars_fragment>', '#include <lights_lambert_pars_fragment>\n' + FOLIAGE_LIGHT);
  };
  return mat;
}

// position: x side (-1..1), y along blade, z height scale. aOff: offset xz, rotation, random.
function bladeGeo(segs, blades, spread, seed) {
  const r = rng(seed); const pos = [], off = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * spread * 0.5;
    const ox = Math.cos(a) * d, oz = Math.sin(a) * d, rot = a - 1.5708 + (r() - 0.5) * 1.6, hs = (0.62 + r() * 0.55) * (1.1 - 0.3 * d / (spread * 0.5)), rnd = r(); const base = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = segs > 2 ? Math.pow(s / segs, 0.9) : s / segs;
      if (s < segs) { pos.push(-1, t, hs, 1, t, hs); off.push(ox, oz, rot, rnd, ox, oz, rot, rnd); } else { pos.push(0, 1, hs); off.push(ox, oz, rot, rnd); }
    }
    for (let s = 0; s < segs - 1; s++) { const q = base + s * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    const q = base + (segs - 1) * 2; idx.push(q, q + 1, q + 2);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aOff', new THREE.Float32BufferAttribute(off, 4));
  const n = new Float32Array(pos.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setIndex(idx); return g;
}

const VARY = 'varying vec3 vRoot; varying vec3 vTip; varying vec4 vB; varying vec3 vN; varying vec3 vF; varying vec4 vL;';

function grassMaterial(key, { tile, height, width, tall = false, fade = [170, 110], inner = 0, lod = 0, lite = false }) {
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const f = v => v.toFixed(3);
  return foliagePatch(mat, key, {
    uniforms: { ...coverU(), uPaved: paved.u, uTile: { value: tile }, uCenter: { value: new THREE.Vector2() } },
    vHead: `${PAVED_GLSL}${TERRAIN_GLSL}${TLIGHT_GLSL}${COVER_GLSL}${PALETTE_GLSL}
      uniform vec3 uSunDir; uniform float uCloud, uNight, uWet;
      ${CLOUD_SHADOW.replace('texture2D(uNoise, q * 0.0011 + uTime * vec2(0.004, 0.002))', 'textureLod(uNoise, q * 0.0011 + uTime * vec2(0.004, 0.002), 0.0)')}
      attribute vec4 aOff; attribute vec4 aInst; uniform float uTile; uniform vec2 uCenter; ${VARY}
      float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`,
    vProject: `
      vec3 camF = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
      ${tall ? 'vec2 cell = aInst.xy; float R = ' + f(fade[0]) + ';' : `
      // shift the wrapped tile ahead of the camera so fewer blades land behind it
      vec2 ctr = cameraPosition.xz + camF.xz * uTile * 0.2;
      vec2 cell = aInst.xy * uTile; cell = ctr + mod(cell - ctr + uTile*0.5, uTile) - uTile*0.5; float R = uTile * 0.68;`}
      float crot = aInst.w; mat2 cm = mat2(cos(crot), sin(crot), -sin(crot), cos(crot));
      vec2 off = cm * aOff.xy; vec2 root = cell + off;
      float camD = distance(root, cameraPosition.xz);
      float t = position.y; float rnd = fract(aOff.w + aInst.w * 0.37); float rnd2 = fract(aOff.w * 7.31 + aInst.z * 3.1);
      vec2 cuv = tUv(cell);
      vec4 sp = textureLod(uSplat, tUv(root), 0.0);
      float y0 = textureLod(uHeight, tUv(root), 0.0).r - 0.04;
      vec3 toC = vec3(cell.x, y0, cell.y) - cameraPosition;
      float d3 = length(toC);
      ${tall ? `float fadeK = smoothstep(${f(fade[0])}, ${f(fade[1])}, camD - aInst.w * 4.0); float sc = aInst.z * fadeK;` : `
      vec2 ed = abs(cell - ctr) / (uTile * 0.5);
      float ld = mix(camD, d3, 0.6);
      float fd = ld / R + aInst.z * 0.3;
      float fadeK = smoothstep(1.0, 0.6, fd) * smoothstep(1.0, 0.86, max(ed.x, ed.y));
      ${inner ? `fadeK *= smoothstep(${f(inner * 0.3)}, ${f(inner)}, ld - aInst.z * ${f(inner * 0.4)});` : ''}
      float sc = smoothstep(0.12, 0.55, sp.a - aInst.z*0.28) * smoothstep(0.62, 0.42, sp.r - aInst.z*0.1) * (1.0 - sp.b*0.5);`}
      sc *= pavedK(root);
      vec3 wp = vec3(root.x, y0, root.y);
      vRoot = vTip = vec3(0.0); vB = vL = vec4(0.0); vN = vF = vec3(0.0, 1.0, 0.0);
      vec4 mvPosition = vec4(0.0, 0.0, -1.0, 1.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      if (sc * fadeK > 0.01 && dot(toC, camF) > -2.5) {
      vec4 cv = textureLod(uCover, cuv, 0.0), cv2 = textureLod(uCover2, cuv, 0.0);
      vec4 tl = tLight(cell);
      vec4 bA = textureLod(uBiomeA, cuv, 0.0), bB = textureLod(uBiomeB, cuv, 0.0);
      float br = textureLod(uNoise, cell * 0.027, 0.0).g, br2 = textureLod(uNoise, cell * 0.061 + 0.4, 0.0).r;
      float tuft = textureLod(uNoise, cell * 0.19, 0.0).r;
      float dryW, clovW, tallW;
      vec3 gc = turfColor(cv, cv2, sp.g, tl.a, br, br2, dryW, clovW, tallW);
      gc = biomeTurf(gc, bA, bB, cv, br);
      float macro = textureLod(uNoise, cell * 0.0021 + 0.37, 0.0).g;
      gc *= mix(vec3(0.90, 0.96, 1.04), vec3(1.10, 1.03, 0.90), macro);
      float wild = 1.0 - bB.a;
      float ch = h21(floor(cell * 8.0));
      float H, W, lean;
      ${tall ? `
      H = ${f(height)} * position.z * sc * fadeK * (0.8 + 0.4*textureLod(uNoise, root*0.05, 0.0).g);
      W = ${f(width)} * (0.8 + rnd * 0.4); lean = 0.35 + rnd2 * 0.35;
      
      gc = mix(gc, vec3(0.058, 0.165, 0.058), 0.7 * (1.0 - bB.a * 0.8));
      ` : `
      float bare = smoothstep(0.25, 0.7, cv.b + (tuft - 0.5) * 0.5 + (rnd - 0.5) * 0.3);
      float wood = max(sp.g, tl.a * 0.4) * wild;
      bare *= 1.0 - bA.b;
      float keep = (1.0 - bare * 0.95) * (1.0 - clovW * 0.15 * wild) * (1.0 - wood * smoothstep(0.45, 0.8, br2) * 0.4);
      keep *= mix(1.0, smoothstep(0.25, 0.6, tuft + (ch - 0.5) * 0.4), max(bA.a * 0.8, dryW * 0.15));
      float kth = mix(ch, rnd, 0.35) * 0.8; sc *= smoothstep(kth, kth + 0.2, keep * 1.2);
      tallW *= 1.0 - bB.a * 0.6; clovW *= wild;
      float grow = (mix(mix(0.72, 0.9, bB.a), 1.05, smoothstep(0.15, 0.5, cv.g)) + tallW * 0.55) * (1.0 - cv.a * 0.2 * wild);
      grow *= 0.72 + tuft * 0.6 + (ch - 0.5) * 0.3;
      grow = mix(grow, 0.85 + tuft * 0.6, bA.b * 0.7); grow *= 1.0 + bB.r * 0.2 + bA.a * 0.3; grow *= mix(0.6, 1.0, smoothstep(0.6, 0.2, sp.r));
      H = ${f(height)} * position.z * grow * sc * fadeK;
      W = ${f(width)} * (0.75 + rnd * 0.5) * mix(1.0, 0.72, max(tallW, dryW)) * mix(1.0, 1.5, clovW);
      lean = 0.25 + rnd2 * 0.45 + tallW * 0.15 + bB.r * 0.1;
      `}
      W *= min(sc * 1.5, 1.0) * mix(0.5, 1.0, fadeK) * (1.0 + camD * ${tall ? '0.022' : '0.014'});
      float prof = t < 0.01 ? 0.75 : (1.0 - t * t * 0.85) * (1.0 + 0.25 * sin(t * 3.14159));

      float rot = aOff.z + crot;
      vec2 side = vec2(cos(rot), sin(rot)); vec2 fwd = vec2(-side.y, side.x);
      float gust = gustAt(root);
      float ws = min(uWind.z, 2.2);
      float ph = dot(root, uWind.xy) * 0.9 + ch * 3.0;
      float flut = sin(uTime * 3.1 + ph + rnd * 6.0) * 0.06 + sin(uTime * 5.3 + rnd2 * 20.0) * 0.03 * (0.5 + gust);
      vec2 wd = uWind.xy * (0.10 + gust * 0.75 + 0.08 * sin(uTime * 1.3 + ph * 0.3)) * ws + vec2(-uWind.y, uWind.x) * flut * ws;
      float squash = 0.0; vec2 bend = fwd * lean + wd * ${tall ? '0.6' : '0.85'};
      if (camD < 60.0) for (int i=0;i<8;i++){ vec4 pu = uPush[i]; if (pu.w > 0.0) { vec2 dv = root - pu.xz; float d = length(dv); float jit = (rnd - 0.5) * 0.5; float k = smoothstep(pu.w, pu.w*0.25, d + jit) * step(abs(pu.y - y0), 3.0); bend += dv / max(d, 0.05) * k * ${tall ? '0.8' : '0.6'}; squash = max(squash, k * (pu.w > 2.5 ? ${tall ? '1.5' : '0.7'} : ${tall ? '0.8' : '1.1'})); } }
      ${tall ? 'squash = max(squash, smoothstep(3.5, 1.0, camD) * smoothstep(3.2, 1.8, cameraPosition.y - y0));' : ''}
      float bl = length(bend); bend /= max(1.0, bl / 1.25); bl = min(bl, 1.25);
      float Hs = H * (1.0 - min(squash, 1.5) * ${tall ? '0.45' : '0.4'});
      // turn edge-on blades partly toward the viewer
      vec2 vd2 = normalize(toC.xz + vec2(1e-4, 0.0)); vec2 cr = vec2(-vd2.y, vd2.x);
      if (dot(cr, side) < 0.0) cr = -cr;
      vec2 sd = normalize(mix(side, cr, 0.35 + 0.3 * smoothstep(5.0, 30.0, camD)) + side * 0.01);
      float curve = t * (0.35 + 0.65 * t);
      wp.xz += sd * position.x * W * prof + bend * curve * Hs * 0.8;
      wp.y += Hs * t * (1.0 - 0.38 * bl * bl * t * 0.8 - 0.1 * bl);

      // colour: root -> tip
      vec3 body = gc * (0.84 + 0.32 * rnd2) * (0.86 + 0.28 * ch) * (0.9 + 0.2 * tuft);
      body *= mix(vec3(0.92, 1.0, 1.1), vec3(1.1, 1.0, 0.86), fract(ch + rnd * 0.5));
      ${tall ? `
      vec3 rootC = body * vec3(0.55, 0.60, 0.58); vec3 tipC = body * vec3(1.8, 1.85, 1.15) + vec3(0.06, 0.07, 0.015);
      
      ` : `
      vec3 rootC = body * vec3(0.48, 0.56, 0.50);
      vec3 tipC = body * vec3(1.48, 1.42, 0.95) + vec3(0.02, 0.022, 0.0);
      float strawK = clamp(dryW * 0.4 + tallW * 0.25 + step(0.94, rnd2) * 0.45 + bA.a * 0.3, 0.0, 0.85) * (1.0 - bB.g * 0.7) * (1.0 - bA.b * 0.8);
      tipC = mix(tipC, vec3(0.40, 0.32, 0.16) * (0.8 + rnd * 0.4), strawK * (0.4 + 0.6 * rnd));
      tipC = mix(tipC, body * vec3(1.4, 1.35, 0.95) + vec3(0.02, 0.02, 0.0), bA.b); rootC = mix(rootC, body * 0.62, max(sp.g, tl.a * 0.6));
      `}
      // converge on the terrain colour with distance
      float far = ${tall ? 'smoothstep(60.0, 160.0, camD) * 0.6' : `max(smoothstep(${f(lod === 0 ? 6 : 14)}, 55.0, d3) * 0.75, (1.0 - fadeK) * 0.8)`};
      vec3 ground = gc * mix(1.0, 0.86, tl.a * 0.8) * ${tall ? '1.25' : '1.08'};
      vRoot = mix(rootC, ground * 0.85, far) * mix(1.0, 0.75, uWet); vTip = mix(tipC, ground * 1.12, far) * mix(1.0, 0.8, uWet);

      vec2 nxz = cv2.rg * 2.0 - 1.0; vec3 tn = normalize(vec3(nxz.x, sqrt(max(1.0 - dot(nxz, nxz), 0.05)), nxz.y));
      vec2 fc = vec2(-sd.y, sd.x); if (dot(fc, vd2) > 0.0) fc = -fc;
      vec3 face = normalize(vec3(fc.x, 0.35 + bl * 0.6, fc.y) + vec3(sd.x, 0.0, sd.y) * position.x * 0.7 - vec3(bend.x, 0.0, bend.y) * 0.3 * t);
      vF = face;
      vN = normalize(mix(tn, normalize(tn + face * 0.55 + vec3(off.x, 0.0, off.y) * 0.8), (1.0 - far) * 0.8));
      vB = vec4(t, position.x, gust * min(ws, 1.5), far);
      float sunK = cloudShadow(wp) * farShadow(wp, tl.b);
      vL = vec4(sunK, mix(0.5, 1.0, tl.r) * (1.0 - tl.a * 0.12) * (1.0 + 0.25 * max(sp.g, bA.b)), 0.12 + 0.2 * max(max(sp.g, tl.a), bA.b), 1.0 - dryW * 0.6);
      mvPosition = viewMatrix * vec4(wp, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      if (Hs < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fHead: VARY,
    fColor: `
      float t = vB.x; float far = vB.w;
      float g = smoothstep(0.0, 0.95, t);
      vec3 c = mix(vRoot, vTip, g * g * (1.6 - 0.6 * g));
      ${lod === 0 && !lite ? 'c *= 0.9 + 0.16 * (1.0 - abs(vB.y));' : ''}
      c *= 1.0 + vB.z * 0.22 * t;
      diffuseColor.rgb = c;`,
    fNormal: `normal = normalize((viewMatrix * vec4(normalize(vN), 0.0)).xyz);
      gN = normalize(vN); gFace = normalize(vF); gV = normalize(cameraPosition - vWPos); gT = t;
      gTrans = ${tall ? '1.0' : '0.85'} * vL.w * (1.0 - far * 0.6) * (1.0 - uNight * 0.7);
      gOcc = mix(mix(${tall ? '0.72' : '0.7'}, 1.0, smoothstep(0.0, 0.7, t)), 1.0, far);
      gAmb = vL.y * mix(mix(0.7, 1.05, t), 1.0, far);
      gSheen = ${lite ? '0.0' : `(0.12 + vB.z * 0.3 + uWet * 0.4) * (1.0 - far)`};
      gSunK = vL.x; gFill = vL.z;`.replace('gFace = normalize(vF);', 'gFace = normalize(vF);'),
  });
}

function instances(g, count, r) {
  const a = new Float32Array(count * 4); const n = Math.ceil(Math.sqrt(count));
  for (let i = 0; i < count; i++) { a[i * 4] = ((i % n) + r()) / n; a[i * 4 + 1] = (Math.floor(i / n) + r()) / n; a[i * 4 + 2] = r(); a[i * 4 + 3] = r() * 6.28; }
  g.setAttribute('aInst', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = count; return g;
}

// Same structure and public surface as the original buildGrass.
export function buildGrass5(quality, { tallGrass, tallAt, splatAt, getHeight }) {
  const grp = new THREE.Group(); const r = rng(11);
  const specs = [
    { key: 'g5a', tile: 16, count: 5600, segs: 4, blades: 5, spread: 0.42, height: 0.33, width: 0.016, lod: 0 },
    { key: 'g5b', tile: 36, count: 14000, segs: 3, blades: 4, spread: 0.6, height: 0.37, width: 0.025, lod: 1, inner: 8 },
    { key: 'g5c', tile: 90, count: 16000, segs: 2, blades: 4, spread: 1.2, height: 0.42, width: 0.05, lod: 2, inner: 20 },
  ];
  const layers = specs.map(S => {
    const g = instances(bladeGeo(S.segs, S.blades, S.spread, S.count), Math.floor(S.count * quality), r);
    const m = new THREE.Mesh(g, grassMaterial(S.key, S)); m.frustumCulled = false; m.receiveShadow = true;
    m.userData.full = { g, m: m.material }; grp.add(m); return m;
  });
  const tspec = { tile: 1, height: 1.3, width: 0.048, tall: true };
  const tmat = grassMaterial('g5tall', tspec);
  const proto = bladeGeo(5, 10, 1.0, 7);
  const share = (p, attr, n, bs) => { const g = new THREE.InstancedBufferGeometry(); g.index = p.index; for (const k in p.attributes) g.setAttribute(k, p.attributes[k]); g.setAttribute('aInst', attr); g.instanceCount = n; g.boundingSphere = bs; return g; };
  const chunks = [];
  for (const tg of tallGrass) {
    const a = []; const cnt = Math.floor(tg.r * tg.r * 9 * quality);
    for (let i = 0; i < cnt; i++) {
      const x = tg.x + (r() * 2 - 1) * tg.r * tg.sx * 1.3, z = tg.z + (r() * 2 - 1) * tg.r * 1.3; const v = tallAt(tg, x, z);
      if (v < 0.15 || splatAt(x, z, 0) > 0.4 || getHeight(x, z) < (tg.b === 'swamp' ? 0.2 : 1.5)) continue;
      a.push(x, z, 0.45 + v * 0.6, r() * 6.28);
    }
    const g = share(proto, new THREE.InstancedBufferAttribute(new Float32Array(a), 4), a.length / 4, new THREE.Sphere(new THREE.Vector3(tg.x, getHeight(tg.x, tg.z), tg.z), tg.r * 2));
    const m = new THREE.Mesh(g, tmat); m.receiveShadow = true; grp.add(m); chunks.push(m);
    m.userData.full = { g, n: g.instanceCount };
  }
  let range = 200, lite = null;
  // Shuffled copies let any fraction of the blades be drawn evenly. Built only for custom settings.
  const shuffled = (attr, n, extra = 0) => {
    const src = attr.array, tot = n + extra, a = new Float32Array(tot * 4), r = rng(31 + n); a.set(src.subarray(0, n * 4));
    for (let i = n; i < tot; i++) { a[i * 4] = r(); a[i * 4 + 1] = r(); a[i * 4 + 2] = r(); a[i * 4 + 3] = r() * 6.28; }
    for (let i = tot - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); for (let k = 0; k < 4; k++) { const t = a[i * 4 + k]; a[i * 4 + k] = a[j * 4 + k]; a[j * 4 + k] = t; } }
    return new THREE.InstancedBufferAttribute(a, 4);
  };
  // The lite materials are always built for the Low preset; custom reach only rescales their tiles.
  const liteMats = D => {
    specs.forEach((S, i) => { lite[i].m ||= grassMaterial(S.key + 'L', { ...S, tile: S.tile * 0.8, inner: (S.inner || 0) * 0.8, height: S.height * 1.05, width: S.width * 1.5, lite: true, lod: Math.max(1, i) });
      lite[i].m.userData.u.uTile.value = S.tile * D.grassRange; });
    lite.tmat ||= grassMaterial('g5tallL', { ...tspec, width: 0.065, fade: [170 * 0.65, 110 * 0.65], lite: true, lod: 1 });
  };
  grp.userData.setDetail = D => {
    if (D && !lite) {
      const lr = rng(12);
      lite = specs.map((S, i) => {
        const count = Math.floor(S.count * quality * 0.6);
        const g = instances(bladeGeo(i < 2 ? 2 : 1, i < 2 ? 4 : 3, S.spread, S.count), count, lr);
        return { g, count, m: null };
      });
      const lp = bladeGeo(2, 7, 0.9, 7);
      for (const c of chunks) { const F = c.userData.full; c.userData.lite = share(lp, F.g.attributes.aInst, Math.ceil(F.n * 0.6), F.g.boundingSphere); }
    }
    if (D) {
      liteMats(D);
      lite.forEach((L_, i) => { if (D.custom && D.grass !== 0.6) { L_.alt ||= share(L_.g, shuffled(L_.g.attributes.aInst, L_.count, Math.floor(specs[i].count * quality * 0.6)), 0, null); L_.alt.instanceCount = Math.min(L_.alt.attributes.aInst.count, Math.floor(specs[i].count * quality * D.grass)); L_.use = L_.alt; } else L_.use = L_.g; });
      for (const c of chunks) c.userData.lite.instanceCount = Math.ceil(c.userData.full.n * D.tallGrass);
    }
    range = D ? 170 * 0.65 + 30 : 200;
    layers.forEach((l, i) => { l.geometry = D ? lite[i].use : l.userData.full.g; l.material = D ? lite[i].m : l.userData.full.m; });
    for (const c of chunks) { c.geometry = D ? c.userData.lite : c.userData.full.g; c.material = D ? lite.tmat : tmat; }
  };
  // Custom density and reach on the full-detail grass. T = { foliage, view } or null.
  grp.userData.setTune = T => {
    const f = T ? T.foliage : 1, k = T ? Math.max(0.6, Math.min(1.25, T.view)) : 1;
    layers.forEach((l, i) => { const F = l.userData.full, S = specs[i], n = F.g.instanceCount; F.m.userData.u.uTile.value = S.tile * k;
      if (f === 1) { l.geometry = F.g; return; }
      F.alt ||= share(F.g, shuffled(F.g.attributes.aInst, n, Math.floor(n * 0.2)), 0, null);
      F.alt.instanceCount = Math.min(F.alt.attributes.aInst.count, Math.floor(n * f)); l.geometry = F.alt; });
    for (const c of chunks) c.userData.full.g.instanceCount = Math.ceil(c.userData.full.n * Math.min(1, f));
  };
  grp.userData.update = (cam) => {
    updatePaved(cam);
    const high = cam.y - getHeight(cam.x, cam.z);
    layers.forEach((l, i) => { l.material.userData.u.uCenter.value.set(cam.x, cam.z); l.visible = high < specs[i].tile * 0.75 + 10; });
    for (const c of chunks) c.visible = c.geometry.boundingSphere.center.distanceTo(cam) < range;
  };
  return grp;
}
