import * as THREE from 'three';
import { U, rng, clamp, lerp, smooth, easeOut, canvasTex } from './util.js';
import { DEPTH_U, SOFT_GLSL } from './post.js';
import { getHeight as rawH, L as LM } from './terrain.js';
const getHeight = (x, z) => (Math.abs(z - LM.summit.z) < 47 && Math.hypot(x - LM.summit.x, z - LM.summit.z) < 47) ? LM.summit.y + 0.06 : rawH(x, z);

const R = rng(4242); const rnd = (a = 0, b = 1) => a + (b - a) * R();
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V(), _b = V(), _c = V(), _d = V(), _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V(), _e = new THREE.Euler();
const UP = V(0, 1, 0), ZA = V(0, 0, 1);
const rdir = (o = V()) => { const u = rnd(-1, 1), t = rnd(0, 6.283), s = Math.sqrt(1 - u * u); return o.set(s * Math.cos(t), u, s * Math.sin(t)); };

// palette: [dark, mid, hot]
export const PAL = {
  electric: [0xff8a00, 0xffc800, 0xfff6b0], fire: [0xc81e00, 0xff6a10, 0xffe08a], water: [0x0a4fc0, 0x2fa8ff, 0xd8f6ff], grass: [0x1c7a1c, 0x6ee03a, 0xeaffb0],
  ice: [0x2a8ad0, 0x8ae8ff, 0xffffff], psychic: [0x9a1a8a, 0xff4fb0, 0xffd8f4], ghost: [0x2a0a50, 0x8a3cff, 0xe0b8ff], fighting: [0x0a3aa8, 0x3a9cff, 0xe0f4ff],
  dragon: [0x3a10b0, 0x7a5cff, 0x9ff8ff], rock: [0x3a2c22, 0x8a7058, 0xffd8a0], ground: [0x5a3a18, 0xc08a40, 0xffd890], flying: [0x4a78c8, 0xa8d0ff, 0xffffff],
  dark: [0x10040c, 0x8a1838, 0xff6080], normal: [0x8a8070, 0xfff0d0, 0xffffff], steel: [0x50607a, 0xb8c8e0, 0xffffff], poison: [0x4a0a60, 0xb040e0, 0xf0b0ff], fairy: [0xd04a90, 0xff9ad0, 0xffffff],
  bug: [0x4a6a08, 0xb8e030, 0xf4ffc0], mystic: [0x3a10a0, 0x8a50ff, 0x90e8ff], azure: [0x0a2aa0, 0x30c0ff, 0xe0ffff], bloom: [0xc03a70, 0xff90b8, 0xfff0c0], aurora: [0x10a070, 0x50e0d0, 0xe0a0ff], magma: [0x801000, 0xff4a10, 0xffd060], gem: [0xc02060, 0xff70b0, 0xffe0f4],
  ascent: [0x0a8a40, 0x40ff90, 0xf0ffb0], gold: [0xc08000, 0xffc830, 0xffffe0], red: [0xa00010, 0xff3030, 0xffc0c0],
};
const palC = {}; for (const k in PAL) palC[k] = PAL[k].map(c => new THREE.Color(c));
export const pal = k => palC[k] || palC.normal;

// ---------- sprite atlas: 4x4 ----------
export const SPR = { glow: 0, smoke: 1, star: 2, spark: 3, leaf: 4, ring: 5, shard: 6, flame: 7, star5: 8, drop: 9, z: 10, heart: 11, flake: 12, burst: 13, bubble: 14, wisp: 15 };
function makeAtlas() {
  const S = 128;
  const t = canvasTex(S * 4, S * 4, (g) => {
    const cell = (i, fn) => { g.save(); g.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2); g.beginPath(); g.rect(-S / 2 + 1, -S / 2 + 1, S - 2, S - 2); g.clip(); fn(); g.restore(); };
    const rad = (r, stops, x = 0, y = 0) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([o, a]) => gr.addColorStop(o, `rgba(255,255,255,${a})`)); g.fillStyle = gr; g.fillRect(-64, -64, 128, 128); };
    const r = rng(8);
    cell(0, () => rad(62, [[0, 1], [0.15, 0.7], [0.4, 0.22], [1, 0]]));
    cell(1, () => { for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = r() * 26; rad(14 + r() * 18, [[0, 0.35], [0.6, 0.18], [1, 0]], Math.cos(a) * d, Math.sin(a) * d); } });
    cell(2, () => { rad(30, [[0, 1], [0.3, 0.4], [1, 0]]); g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(-6, 0); g.quadraticCurveTo(0, -10, 0, -60); g.quadraticCurveTo(0, -10, 6, 0); g.fill(); } });
    cell(3, () => { g.scale(0.18, 1); rad(62, [[0, 1], [0.4, 0.8], [1, 0]]); });
    cell(4, () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -56); g.quadraticCurveTo(44, 0, 0, 56); g.quadraticCurveTo(-44, 0, 0, -56); g.fill(); g.strokeStyle = 'rgba(120,120,120,1)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -44); g.lineTo(0, 50); g.stroke(); });
    cell(5, () => rad(62, [[0, 0], [0.6, 0], [0.82, 1], [0.9, 0.5], [1, 0]]));
    cell(6, () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -60); g.lineTo(16, -10); g.lineTo(8, 50); g.lineTo(-12, 30); g.lineTo(-14, -20); g.fill(); g.fillStyle = '#aaa'; g.beginPath(); g.moveTo(0, -60); g.lineTo(16, -10); g.lineTo(8, 50); g.lineTo(0, 0); g.fill(); });
    cell(7, () => { for (let i = 0; i < 14; i++) { const y = 30 - i * 6; rad(30 - i * 1.8, [[0, 0.5], [1, 0]], (r() - 0.5) * 14, y); } });
    cell(8, () => { rad(50, [[0, 0.5], [1, 0]]); g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, d = i % 2 ? 16 : 40; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.fill(); });
    cell(9, () => { g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(0, 0, 34, 0, 6.3); g.fill(); });
    cell(10, () => { g.font = 'bold 96px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 12; g.strokeStyle = '#334'; g.strokeText('Z', 0, 4); g.fillStyle = '#fff'; g.fillText('Z', 0, 4); });
    cell(11, () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, 44); g.bezierCurveTo(-70, -6, -30, -60, 0, -22); g.bezierCurveTo(30, -60, 70, -6, 0, 44); g.fill(); });
    cell(12, () => { g.strokeStyle = '#fff'; g.lineWidth = 7; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -52); g.moveTo(0, -28); g.lineTo(14, -42); g.moveTo(0, -28); g.lineTo(-14, -42); g.stroke(); } });
    cell(13, () => { g.fillStyle = '#fff'; g.beginPath(); const n = 22; for (let i = 0; i < n; i++) { const a = i / n * 6.283, d = i % 2 ? 14 + r() * 8 : 40 + r() * 22; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.fill(); });
    cell(14, () => { rad(50, [[0, 0.05], [0.75, 0.15], [0.92, 0.9], [1, 0]]); rad(12, [[0, 1], [1, 0]], -18, -18); });
    cell(15, () => { g.strokeStyle = '#fff'; g.lineCap = 'round'; for (let i = 0; i < 20; i++) { g.globalAlpha = i / 20; g.lineWidth = 2 + i * 0.6; g.beginPath(); g.arc(0, 30, 60, -2.4 + i * 0.08, -2.4 + i * 0.08 + 0.1); g.stroke(); } });
  }, false);
  t.flipY = false; t.generateMipmaps = true; return t;
}

class Particles {
  constructor(scene, atlas, max, additive) {
    this.max = max; this.n = 0; this.gain = additive ? 0.6 : 1; this.keep = 1; this.acc = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aPos = new Float32Array(max * 4); this.aCol = new Float32Array(max * 4); this.aVel = new Float32Array(max * 4); this.aMisc = new Float32Array(max * 4);
    const mk = (a, n) => { const b = new THREE.InstancedBufferAttribute(a, 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; };
    this.bufs = [mk(this.aPos, 'iPos'), mk(this.aCol, 'iCol'), mk(this.aVel, 'iVel'), mk(this.aMisc, 'iMisc')];
    this.geo = g; g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { tA: { value: atlas }, ...DEPTH_U, uLit: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `attribute vec4 iPos, iCol, iVel, iMisc; varying vec2 vUv; varying vec4 vC; varying float vSoft;
        void main(){ vec4 mv = viewMatrix * vec4(iPos.xyz, 1.0); vec2 c = position.xy; float s = iPos.w;
          if (iMisc.z > 0.0) { vec3 vv = (viewMatrix * vec4(iVel.xyz, 0.0)).xyz; vec2 d = vv.xy; float l = length(d); d = l > 1e-4 ? d / l : vec2(0,1); vec2 n = vec2(-d.y, d.x);
            mv.xy += n * c.x * s + d * c.y * (s + l * iMisc.z); }
          else if (iMisc.w > 0.5) { float cs = cos(iVel.w), sn = sin(iVel.w); vec2 r = vec2(c.x*cs - c.y*sn, c.x*sn + c.y*cs) * s; mv = viewMatrix * vec4(iPos.xyz + vec3(r.x, 0.0, r.y), 1.0); }
          else { float cs = cos(iVel.w), sn = sin(iVel.w); mv.xy += vec2(c.x*cs - c.y*sn, c.x*sn + c.y*cs) * s; }
          float id = iMisc.x; vUv = (vec2(mod(id, 4.0), floor(id / 4.0)) + vec2(c.x + 0.5, 0.5 - c.y)) / 4.0;
          vC = iCol; vSoft = iMisc.y; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D tA; uniform vec3 uLit; varying vec2 vUv; varying vec4 vC; varying float vSoft; ${SOFT_GLSL}
        void main(){ vec4 t = texture2D(tA, vUv); float a = t.a * vC.a * softFade(vSoft); if (a < 0.003) discard;
          ${additive ? 'gl_FragColor = vec4(vC.rgb * t.rgb * a, 1.0);' : 'gl_FragColor = vec4(vC.rgb * t.rgb * uLit, a);'} }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 20 : 10; scene.add(this.mesh);
    // sim state
    this.p = Array.from({ length: max }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, s0: 1, s1: 1, r0: 1, g0: 1, b0: 1, r1: 1, g1: 1, b1: 1, a: 1, drag: 0, grav: 0, rot: 0, vr: 0, spr: 0, stretch: 0, flat: 0, fin: 0.1, soft: 0.5 }));
  }
  emit(o) {
    if (this.n >= this.max) return null;
    if (this.keep < 1) { this.acc += this.keep; if (this.acc < 1) return null; this.acc -= 1; }
    const p = this.p[this.n++];
    p.x = o.x; p.y = o.y; p.z = o.z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0; p.max = p.life = o.life || 1;
    p.s0 = o.s0 ?? 1; p.s1 = o.s1 ?? p.s0; const k = (o.k ?? 1) * (this.gain); const c0 = o.c0, c1 = o.c1 || o.c0;
    p.r0 = c0.r * k; p.g0 = c0.g * k; p.b0 = c0.b * k; const k1 = o.k1 !== undefined ? o.k1 * this.gain : k; p.r1 = c1.r * k1; p.g1 = c1.g * k1; p.b1 = c1.b * k1;
    p.a = o.a ?? 1; p.drag = o.drag || 0; p.grav = o.grav || 0; p.rot = o.rot ?? rnd(0, 6.28); p.vr = o.vr || 0; p.spr = o.spr || 0; p.stretch = o.stretch || 0; p.flat = o.flat ? 1 : 0; p.fin = o.fin ?? 0.08; p.soft = o.soft ?? Math.max(0.15, p.s0 * 0.4);
    return p;
  }
  update(dt) {
    let i = 0;
    while (i < this.n) {
      const p = this.p[i]; p.life -= dt;
      if (p.life <= 0) { this.n--; this.p[i] = this.p[this.n]; this.p[this.n] = p; continue; }
      const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vy = p.vy * dr - p.grav * dt; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      const t = 1 - p.life / p.max, j = i * 4;
      const a = p.a * Math.min(1, t / Math.max(p.fin, 1e-3)) * (1 - smooth(0.55, 1, t));
      this.aPos[j] = p.x; this.aPos[j + 1] = p.y; this.aPos[j + 2] = p.z; this.aPos[j + 3] = lerp(p.s0, p.s1, 1 - (1 - t) * (1 - t));
      this.aCol[j] = lerp(p.r0, p.r1, t); this.aCol[j + 1] = lerp(p.g0, p.g1, t); this.aCol[j + 2] = lerp(p.b0, p.b1, t); this.aCol[j + 3] = a;
      this.aVel[j] = p.vx; this.aVel[j + 1] = p.vy; this.aVel[j + 2] = p.vz; this.aVel[j + 3] = p.rot;
      this.aMisc[j] = p.spr; this.aMisc[j + 1] = p.soft; this.aMisc[j + 2] = p.stretch; this.aMisc[j + 3] = p.flat;
      i++;
    }
    this.geo.instanceCount = this.n;
    for (const b of this.bufs) { b.clearUpdateRanges(); b.addUpdateRange(0, this.n * 4); b.needsUpdate = true; }
  }
}

// ---------- shader materials ----------
const NOISE_F = `uniform sampler2D uNoise; uniform float uTime; uniform vec3 cA, cB, cC; uniform float uA, uT, uSeed, uK;`;
function fxMat(vs, fs, { add = true, side = THREE.DoubleSide, extra = {} } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uNoise: U.uNoise, uTime: U.uTime, ...DEPTH_U, cA: { value: new THREE.Color() }, cB: { value: new THREE.Color() }, cC: { value: new THREE.Color() }, uA: { value: 1 }, uT: { value: 0 }, uSeed: { value: R() * 10 }, uK: { value: 1 }, uP: { value: new THREE.Vector4() }, ...extra },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vL; uniform float uTime, uT, uSeed, uA; uniform vec4 uP; uniform sampler2D uNoise;
      void main(){ vUv = uv; vL = position; vec3 p = position; ${vs}
      vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal + 1e-6); vV = normalize(-mv.xyz + 1e-6); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vL; uniform vec4 uP; ${NOISE_F} ${SOFT_GLSL}
      vec3 ramp(float t){ return mix(mix(cA, cB, smoothstep(0.0, 0.45, t)), cC, smoothstep(0.72, 1.0, t)); }
      void main(){ ${fs} }`,
  });
}
const setPal = (m, k, mul = 1) => { const p = pal(k); m.uniforms.cA.value.copy(p[0]); m.uniforms.cB.value.copy(p[1]); m.uniforms.cC.value.copy(p[2]); m.uniforms.uK.value = mul * (m.blending === THREE.AdditiveBlending ? 0.6 : 1); return m; };

// Beam tube along +Z from 0..1
function tubeGeo(rs = 16, ls = 24, r0 = 1, r1 = 1) { const g = new THREE.CylinderGeometry(r1, r0, 1, rs, ls, true); g.translate(0, 0.5, 0); g.rotateX(Math.PI / 2); return g; }
const GEO = {};
function geos() {
  if (GEO.tube) return GEO;
  GEO.tube = tubeGeo(20, 32); GEO.cone = tubeGeo(24, 32, 0.2, 1.3);
  GEO.sphere = new THREE.SphereGeometry(1, 32, 20);
  GEO.disc = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  GEO.quad = new THREE.PlaneGeometry(1, 1);
  GEO.lane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
  GEO.wall = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0);
  GEO.funnel = (() => { const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(0.25 + Math.pow(t, 1.6) * 1.0, t)); } return new THREE.LatheGeometry(pts, 32); })();
  GEO.arc = (() => { // crescent slash in XZ plane
    const g = new THREE.RingGeometry(0.55, 1, 40, 1, -1.9, 3.8); const uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); uv.setXY(i, (Math.atan2(y, x) + 1.9) / 3.8, (Math.hypot(x, y) - 0.55) / 0.45); }
    g.rotateX(-Math.PI / 2); g.rotateY(-Math.PI / 2); return g; })();
  GEO.spike = (() => { const g = new THREE.CylinderGeometry(0.08, 0.32, 1, 6, 3); g.translate(0, 0.5, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const a = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 + 0.25 * Math.sin(a * 3 + Math.round(y * 3) * 1.7); p.setXYZ(i, p.getX(i) * k + y * y * 0.12, y, p.getZ(i) * k); } return g.toNonIndexed(); })(); GEO.spike.computeVertexNormals();
  GEO.rock = new THREE.DodecahedronGeometry(1, 0);
  GEO.helix = (() => { const pos = [], nor = [], uv = [], idx = []; const N = 160;
    for (let s = 0; s < 2; s++) for (let i = 0; i <= N; i++) { const t = i / N, a = t * 18 + s * Math.PI; const b = pos.length / 3;
      for (const w of [-1, 1]) { const aa = a + w * 0.35; pos.push(Math.cos(aa), Math.sin(aa), t); nor.push(Math.cos(aa), Math.sin(aa), 0); uv.push(w * 0.5 + 0.5, t); }
      if (i < N) idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; })();
  GEO.wave = (() => { const g = new THREE.CylinderGeometry(1, 1.15, 1, 64, 8, true); g.translate(0, 0.5, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = 1 + Math.pow(y, 3) * 0.25 - (1 - y) * 0.1; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); return g; })();
  return GEO;
}

const SH = {
  beam: () => fxMat(`float w = 1.0 + 0.12*sin(uv.y*30.0 - uTime*40.0); p.xy *= w * mix(0.5, 1.0, smoothstep(0.0, 0.08, uv.y));`,
    `float f = abs(dot(normalize(vN), normalize(vV)));
     float n = texture2D(uNoise, vec2(vUv.x*2.0 + uSeed, vUv.y*uP.x*0.08 - uTime*3.0)).r; float n2 = texture2D(uNoise, vec2(vUv.x*3.0 - uTime*0.5, vUv.y*uP.x*0.15 - uTime*5.0)).g;
     float core = pow(max(f,1e-4), 1.2); float v = core*(0.6+0.6*n) + (n2-0.5)*0.6*f;
     float ends = smoothstep(0.0,0.03,vUv.y)*smoothstep(1.0,0.95,vUv.y);
     float band = smoothstep(0.15,0.3,v)*0.45 + smoothstep(0.5,0.6,v)*0.35 + smoothstep(0.85,0.95,v)*0.4;
     vec3 c = ramp(clamp(v*0.9,0.0,1.0)) * (0.7 + band*1.7) * uK;
     gl_FragColor = vec4(c * smoothstep(0.1,0.35,v) * ends * uA * softFade(0.4), 1.0);`),
  stream: (add) => fxMat(`p.xy *= 1.0 + 0.25*sin(uv.y*12.0 - uTime*18.0 + uSeed); p.x += sin(uv.y*6.0-uTime*9.0)*0.15*uv.y; p.y += cos(uv.y*5.0-uTime*7.0)*0.12*uv.y;`,
    `float f = abs(dot(normalize(vN), normalize(vV)));
     vec2 q = vec2(vUv.x*1.5+uSeed, vUv.y*1.6 - uTime*2.6);
     float n = texture2D(uNoise, q).r*0.6 + texture2D(uNoise, q*2.3+0.3).g*0.4;
     float body = f*1.1 - (1.0-n)*0.9 + 0.25 - smoothstep(0.6,1.0,vUv.y)*0.6;
     body *= smoothstep(uP.y, uP.y-0.15, vUv.y);
     float a = smoothstep(0.1, 0.3, body) * uA * softFade(0.5);
     vec3 c = ramp(clamp(body*1.3 - vUv.y*0.35, 0.0, 1.0));
     ${add ? 'gl_FragColor = vec4(c*(1.0+body*2.2)*uK*a, 1.0);' : 'gl_FragColor = vec4(c*(0.8+body*1.2)*uK, a*0.92);'}`, { add }),
  helix: () => fxMat(``, `float w = 1.0 - abs(vUv.x*2.0-1.0); float n = texture2D(uNoise, vec2(vUv.y*3.0 - uTime*2.0, uSeed)).r; float e = smoothstep(0.0,0.1,vUv.y)*smoothstep(1.0,0.85,vUv.y);
     gl_FragColor = vec4(mix(cB,cC,w*w*0.6)*w*(0.6+n*2.0)*e*uA*uK, 1.0);`),
  fire: (add) => fxMat(`float n = texture2D(uNoise, vec2(uv.x*2.0+uSeed, uv.y*1.5-uTime*2.5)).r; p.xy *= 0.75 + n*0.7*(0.4+uv.y); p.x += sin(uv.y*7.0-uTime*11.0)*0.18*uv.y; p.y += cos(uv.y*6.0-uTime*9.0)*0.15*uv.y + uv.y*uv.y*0.2;`,
    `float f = abs(dot(normalize(vN), normalize(vV)));
     vec2 q = vec2(vUv.x*2.0+uSeed, vUv.y*2.2 - uTime*3.2);
     float n = texture2D(uNoise, q).r*0.55 + texture2D(uNoise, q*vec2(2.0,2.5)+0.37).g*0.3 + texture2D(uNoise, q*vec2(3.0,4.0)).b*0.25;
     float body = f*0.95 + (n-0.55)*1.9 - smoothstep(0.55,1.0,vUv.y)*0.9;
     float a = smoothstep(0.18, 0.32, body) * uA * softFade(0.5) * smoothstep(0.0,0.04,vUv.y);
     float heat = clamp(body*0.85 - vUv.y*0.4 + 0.1, 0.0, 1.0);
     heat = floor(heat*5.0)/5.0*0.5 + heat*0.5;
     vec3 c = mix(mix(vec3(0.75,0.08,0.01), vec3(1.0,0.38,0.03), smoothstep(0.1,0.45,heat)), vec3(1.0,0.85,0.4), smoothstep(0.6,0.95,heat));
     ${add ? 'gl_FragColor = vec4(c*(0.5+heat*1.6)*uK*a, 1.0);' : 'gl_FragColor = vec4(c*(1.0+heat*1.1)*uK, a*0.95);'}`, { add }),
  orb: (add = true) => fxMat(`p *= 1.0 + 0.08*sin(position.y*9.0+uTime*20.0+position.x*7.0);`,
    `float f = max(dot(normalize(vN), normalize(vV)), 0.0);
     float n = texture2D(uNoise, vUv*vec2(2.0,1.0) + vec2(uTime*0.8+uSeed, -uTime*1.3)).r; float n2 = texture2D(uNoise, vUv*3.0 - vec2(uTime*1.1, uTime*0.4)).g;
     float v = clamp(f*0.9 + (n-0.5)*0.9 + (n2-0.5)*0.5, 0.0, 1.0);
     ${add ? 'gl_FragColor = vec4(ramp(v)*(0.8+v*3.0)*uK*smoothstep(0.0,0.35,f+ (n-0.5)*0.4)*uA, 1.0);' : 'float rim = pow(max(1.0-f,1e-4),2.0); gl_FragColor = vec4(mix(cA*(0.4+n), cB*2.5, clamp(rim*1.4 + smoothstep(0.6,0.8,n2)*0.6,0.0,1.0))*uK, smoothstep(0.0,0.2,f)*uA);'}`, { add, side: THREE.FrontSide }),
  shell: () => fxMat(``,
    `float f = abs(dot(normalize(vN), normalize(vV))); float rim = pow(max(1.0-f,1e-4), 2.5);
     float n = texture2D(uNoise, vUv*vec2(3.0,2.0)+vec2(uSeed, -uTime*0.6)).r;
     float er = smoothstep(uT, uT+0.25, n+0.25);
     float sf = softFade(1.0);
     gl_FragColor = vec4(ramp(rim)*(rim*2.5 + (1.0-sf)*0.8 + 0.04)*er*uA*uK, 1.0);`),
  ring: () => fxMat(``, // ground shockwave
    `vec2 q = vUv*2.0-1.0; float r = length(q); float a = atan(q.y,q.x);
     float n = texture2D(uNoise, vec2(a*0.6+uSeed, r*0.5-uT)).r;
     float R0 = 0.15+0.8*uT; float w = mix(0.25,0.05,uT);
     float ring = smoothstep(R0-w, R0, r + (n-0.5)*0.08) * smoothstep(R0+0.03, R0, r);
     float inner = smoothstep(R0, 0.0, r)*0.25*(1.0-uT);
     gl_FragColor = vec4(ramp(ring)*(ring*3.0+inner)*(1.0-uT)*uA*uK, 1.0);`),
  tele: () => fxMat(``, // telegraph circle
    `vec2 q = vUv*2.0-1.0; float r = length(q); if (r>1.0) discard; float a = atan(q.y,q.x);
     float edge = smoothstep(0.93,0.96,r)*smoothstep(1.0,0.98,r);
     float fill = step(r, uT)*0.35 + smoothstep(uT-0.08,uT,r)*step(r,uT)*0.5;
     float ticks = step(0.5, fract(a*3.8197 + uTime*0.5))*smoothstep(0.84,0.86,r)*smoothstep(0.9,0.88,r)*0.6;
     float al = clamp(0.10 + fill*0.6 + edge*0.9 + ticks*0.6, 0.0, 0.9)*uA;
     gl_FragColor = vec4(mix(cB, cC, edge*0.4)*1.1, al);`, { add: false }),
  lane: () => fxMat(``,
    `float x = abs(vUv.x-0.5)*2.0; float y = 1.0-vUv.y;
     float edge = smoothstep(0.85,0.95,x); float fill = step(y,uT)*0.35;
     float chev = step(0.6, fract(y*uP.x*0.4 - x*0.6 - uTime*2.5))*0.25;
     gl_FragColor = vec4(mix(cB,cC,edge*0.4)*1.1, clamp(0.1+fill*0.6+edge*0.8+chev*0.6,0.0,0.85)*uA*smoothstep(1.0,0.95,y));`, { add: false }),
  pillar: () => fxMat(``,
    `float f = abs(dot(normalize(vN), normalize(vV)));
     float n = texture2D(uNoise, vec2(vUv.x*4.0+uSeed, vUv.y*0.5 - uTime*1.5)).r;
     float st = texture2D(uNoise, vec2(vUv.x*8.0+uSeed, 0.3+uTime*0.05)).g;
     float v = (1.0-vUv.y); v = v*v*(0.4+n*0.8+st*0.6);
     gl_FragColor = vec4(ramp(clamp(v,0.0,1.0))*v*2.5*(0.3+f)*uA*uK*softFade(0.5), 1.0);`),
  slash: () => fxMat(``,
    `float head = uT*1.6; float d = head - vUv.x; float tail = smoothstep(0.7, 0.0, d)*step(0.0,d);
     float prof = sin(vUv.x*3.14159); float w = vUv.y; float m = smoothstep(1.0-prof*tail, 1.0-prof*tail*0.5+0.01, w)*smoothstep(1.0,0.93,w);
     float n = texture2D(uNoise, vec2(vUv.x*1.5-uT, vUv.y*0.3+uSeed)).g;
     gl_FragColor = vec4(ramp(m*(0.5+w*0.6))*m*(1.5+n*2.5)*uA*uK, 1.0);`),
  funnel: () => fxMat(`float a = uv.y*8.0 - uTime*6.0; p.x += sin(a*0.5)*0.12*uv.y; p.z += cos(a*0.4)*0.12*uv.y;`,
    `vec2 q = vec2(vUv.x*2.0 + vUv.y*1.5 - uTime*1.8 + uSeed, vUv.y*1.2 - uTime*0.8);
     float n = texture2D(uNoise, q).r; float n2 = texture2D(uNoise, q*vec2(2.0,3.0)).g;
     float f = abs(dot(normalize(vN), normalize(vV)));
     float v = smoothstep(0.35,0.75,n*0.7+n2*0.5) * smoothstep(0.0,0.1,vUv.y)*smoothstep(1.0,0.7,vUv.y);
     gl_FragColor = vec4(ramp(v*0.8)*(0.35+v*0.7)*uK, v*0.6*uA*(0.4+0.6*f)*softFade(1.0));`, { add: false }),
  wave: () => fxMat(`p.y *= 0.8+0.3*sin(uv.x*60.0+uTime*5.0);`,
    `float n = texture2D(uNoise, vec2(vUv.x*8.0, vUv.y*0.8-uTime*1.5)).r; float n2 = texture2D(uNoise, vec2(vUv.x*16.0+uSeed, vUv.y*2.0-uTime*2.0)).g;
     float foam = smoothstep(0.55,0.9,vUv.y+(n-0.5)*0.5);
     vec3 c = mix(mix(cA,cB,vUv.y+n*0.4), cC*1.5, foam) + cB*smoothstep(0.6,0.8,n2)*0.6;
     float a = (0.55+0.4*n)*smoothstep(1.0,0.85,vUv.y+(n2-0.5)*0.3)*uA*softFade(0.6);
     gl_FragColor = vec4(c*uK, a);`, { add: false }),
  crack: () => fxMat(``,
    `vec2 q = vUv*2.0-1.0; float r = length(q); float a = atan(q.y,q.x);
     float n = texture2D(uNoise, q*0.8+uSeed).r;
     float spokes = abs(fract(a*1.2732 + n*0.8)-0.5); float cr = smoothstep(0.06*(1.0-r)+0.01, 0.0, spokes)*step(r, uP.x);
     float cell = texture2D(uNoise, q*0.6+uSeed).b; float cr2 = smoothstep(0.08,0.0,abs(cell-0.45))*smoothstep(uP.x,0.2,r);
     float scorch = smoothstep(1.0,0.2,r+(n-0.5)*0.5)*0.55;
     float glow = max(cr,cr2)*(1.0-uT);
     gl_FragColor = vec4(mix(vec3(0.02), ramp(glow)*4.0*uK, clamp(glow*1.5,0.0,1.0)), max(scorch*uP.y, glow)*uA);`, { add: false }),
  solid: () => new THREE.ShaderMaterial({
    uniforms: { cA: { value: new THREE.Color() }, cB: { value: new THREE.Color() }, cC: { value: new THREE.Color() }, uK: { value: 1 }, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uAmbCol: U.uAmbCol, uA: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vW; varying float vY; void main(){ vY = position.y; vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 cA,cB,cC,uSunDir,uSunCol,uAmbCol; uniform float uK,uA; varying vec3 vN; varying vec3 vW; varying float vY;
      void main(){ vec3 n = normalize(vN); vec3 v = normalize(cameraPosition-vW); float d = max(dot(n,uSunDir),0.0); float fr = pow(max(1.0-max(dot(n,v),0.0),1e-4),2.0);
      vec3 c = mix(cA,cB,clamp(vY,0.0,1.0))*(uAmbCol*1.1+uSunCol*1.8*d+0.08) + cC*fr*uK + cB*uK*0.25*(1.0-clamp(vY,0.0,1.0)); gl_FragColor = vec4(c,1.0); }`,
  }),
};

// ---------- ribbons (lightning & trails) ----------
class Ribbon {
  constructor(scene, n = 32, add = true) {
    this.n = n; this.pts = Array.from({ length: n }, () => V()); this.w = new Float32Array(n).fill(0.2);
    const g = this.geo = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 6); const uv = []; const idx = [];
    for (let i = 0; i < n; i++) { uv.push(i / (n - 1), 0, i / (n - 1), 1); if (i < n - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { cB: { value: new THREE.Color() }, cC: { value: new THREE.Color() }, uA: { value: 1 }, uK: { value: 3 }, uTrail: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0);}`,
      fragmentShader: `uniform vec3 cB,cC; uniform float uA,uK,uTrail; varying vec2 vUv; void main(){ float d = abs(vUv.y-0.5)*2.0; float core = smoothstep(0.35,0.0,d); float glow = (1.0-d)*(1.0-d);
        float t = mix(1.0, (1.0-vUv.x)*(1.0-vUv.x), uTrail); gl_FragColor = vec4((cB*glow*1.3 + cC*core*1.1)*uK*uA*t, 1.0);} `,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 25; scene.add(this.mesh);
  }
  set(k, inten = 3, trail = 0) { const p = pal(k); this.mat.uniforms.cB.value.copy(p[1]); this.mat.uniforms.cC.value.copy(p[2]); this.mat.uniforms.uK.value = inten * 0.6; this.mat.uniforms.uTrail.value = trail; this.mat.uniforms.uA.value = 1; this.mesh.visible = true; return this; }
  build(cam) {
    for (let i = 0; i < this.n; i++) {
      const p = this.pts[i]; _a.subVectors(this.pts[Math.min(i + 1, this.n - 1)], this.pts[Math.max(i - 1, 0)]); _b.subVectors(cam, p); _c.crossVectors(_a, _b).normalize().multiplyScalar(this.w[i]);
      this.pos.set([p.x - _c.x, p.y - _c.y, p.z - _c.z, p.x + _c.x, p.y + _c.y, p.z + _c.z], i * 6);
    }
    this.geo.attributes.position.needsUpdate = true;
  }
  bolt(a, b, jag, width) {
    const len = a.distanceTo(b); _d.subVectors(b, a).normalize();
    const s1 = V().crossVectors(_d, Math.abs(_d.y) > 0.9 ? ZA : UP).normalize(), s2 = V().crossVectors(_d, s1);
    let o1 = 0, o2 = 0;
    for (let i = 0; i < this.n; i++) {
      const t = i / (this.n - 1), env = Math.sin(t * Math.PI);
      const amp = Math.min(len * 0.03, 0.45) * jag; o1 = o1 * 0.55 + rnd(-1, 1) * amp; o2 = o2 * 0.55 + rnd(-1, 1) * amp;
      this.pts[i].lerpVectors(a, b, t).addScaledVector(s1, o1 * env).addScaledVector(s2, o2 * env); this.w[i] = width * (0.6 + 0.4 * env) * rnd(0.7, 1.3);
    }
  }
}

export class VFX {
  constructor(world) {
    this.world = world; this.scene = world.fxScene; geos();
    const atlas = makeAtlas();
    this.add = new Particles(this.scene, atlas, 6000, true); this.alpha = new Particles(this.scene, atlas, 2500, false);
    this.list = []; this.pools = {}; this.ribbons = []; this.cam = world.camera;
    this.lights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffffff, 0, 30, 1.6); world.scene.add(l); return { l, t: 0, d: 1, i: 0 }; });
    this.shake = 0; this.onShake = null; this.white = new THREE.Color(1, 1, 1); this.grey = new THREE.Color(0.5, 0.5, 0.5);
    this.shockT = 9; this.time = 0;
  }
  // pooled mesh
  mesh(kind, geo, pk, k = 1) {
    const key = kind + geo; const pool = this.pools[key] ||= [];
    let m = pool.pop();
    if (!m) { const [base, arg] = kind.split(':'); m = new THREE.Mesh(GEO[geo], SH[base](arg === undefined ? undefined : arg === '1')); m.userData.key = key; m.frustumCulled = false; m.renderOrder = 15; }
    setPal(m.material, pk, k); const u = m.material.uniforms; u.uA.value = 1; if (u.uT) { u.uT.value = 0; u.uSeed.value = R() * 10; u.uP.value.set(1, 1.2, 0, 0); }
    m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1); m.visible = true; this.scene.add(m); return m;
  }
  // Fraction of emitted particles to keep (1 = all).
  setDensity(k) { this.add.keep = this.alpha.keep = this.density = k; }
  // Compile every effect shader up front so the first big attack doesn't hitch.
  warm(render) {
    const L = 'beam:cone beam:tube crack:disc fire:0:cone fire:1:cone funnel:funnel helix:helix lane:lane orb:sphere orb:0:sphere pillar:wall ring:disc shell:sphere slash:arc solid:rock solid:spike stream:0:tube stream:1:tube tele:disc wave:wave'.split(' ');
    const at = this.cam.getWorldDirection(new THREE.Vector3()).multiplyScalar(5).add(this.cam.position);
    const ms = L.map(s => { const i = s.lastIndexOf(':'); const m = this.mesh(s.slice(0, i), s.slice(i + 1), 'fire'); m.position.copy(at); m.scale.setScalar(0.01); return m; });
    this.lightning(at, at.clone().addScalar(0.1)); this.burst(at, 'fire', 2); this.smoke(at, 1); this.update(0.016); render(); ms.forEach(m => this.free(m)); this.clear();
  }
  free(m) { m.removeFromParent(); this.pools[m.userData.key].push(m); }
  ribbon(k, i, trail) { const r = this.ribbons.pop() || new Ribbon(this.scene, 28); return r.set(k, i, trail); }
  freeRibbon(r) { r.mesh.visible = false; this.ribbons.push(r); }
  // generic timed effect
  fx(dur, update, { meshes = [], ribbons = [], delay = 0, end, start } = {}) {
    const e = { t: -delay, dur, update, meshes, ribbons, end, start, started: false, dead: false };
    for (const m of meshes) m.visible = false; for (const r of ribbons) r.mesh.visible = false;
    this.list.push(e); return e;
  }
  after(t, fn) { return this.fx(0.0001, null, { delay: t, end: fn }); }
  light(pos, color, i = 30, d = 0.4, range = 30) {
    let s = this.lights[0]; for (const l of this.lights) if (l.t <= 0 || l.i * (l.t / l.d) < s.i * (s.t / s.d)) s = l;
    s.l.position.copy(pos); s.l.color.set(color); s.l.distance = range; s.t = s.d = d; s.i = i * 0.35; return s;
  }
  shockwave(pos, str = 1) { _a.copy(pos).project(this.cam); if (_a.z > 1) return; this.world.post.fx.shockC.set(_a.x * 0.5 + 0.5, _a.y * 0.5 + 0.5); this.shockT = 0; this.shockS = str; }
  kick(a) { this.onShake?.(a); }

  update(dt) {
    this.time += dt;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i]; e.t += dt; if (e.t < 0 && !e.dead) continue;
      if (!e.started && !e.dead) { e.started = true; for (const m of e.meshes) m.visible = true; for (const r of e.ribbons) r.mesh.visible = true; e.start?.(e); }
      if (!e.dead) e.update?.(Math.min(1, e.t / e.dur), dt, e);
      if (e.t >= e.dur || e.dead) { for (const m of e.meshes) this.free(m); for (const r of e.ribbons) this.freeRibbon(r); this.list.splice(i, 1); if (!e.dead) e.end?.(); }
    }
    this.add.update(dt); this.alpha.update(dt);
    this.alpha.mat.uniforms.uLit.value.copy(U.uAmbCol.value).multiplyScalar(1.6).add(_col.copy(U.uSunCol.value).multiplyScalar(1.6));
    for (const s of this.lights) { s.t -= dt; s.l.intensity = s.t > 0 ? s.i * (s.t / s.d) : 0; }
    const f = this.world.post.fx; this.shockT += dt;
    f.shock = this.shockT < 0.6 ? this.shockS * (1 - this.shockT / 0.6) : 0; f.shockR = this.shockT * 1.6;
  }
  clear() { for (const e of this.list) e.dead = true; this.update(0); this.add.n = this.alpha.n = 0; }

  // ---------- emitters ----------
  P(sys, pos, o) { o.x = pos.x + (o.ox || 0); o.y = pos.y + (o.oy || 0); o.z = pos.z + (o.oz || 0); return sys.emit(o); }
  // Single, meaningful sprites ignore the density setting.
  one(sys, pos, o) { const k = sys.keep; sys.keep = 1; const p = this.P(sys, pos, o); sys.keep = k; return p; }
  glow(pos, pk, size, life = 0.3, k = 3) { const p = pal(pk); this.one(this.add, pos, { c0: p[1], c1: p[0], k, s0: size, s1: size * 1.3, life, spr: SPR.glow, fin: 0.05 }); }
  burst(pos, pk, n = 20, { speed = 10, size = 0.3, life = 0.5, spr = SPR.spark, grav = 0, drag = 2, k = 3, stretch = 0.05, up = 0, sys } = {}) {
    const p = pal(pk);
    for (let i = 0; i < n; i++) { rdir(_b).multiplyScalar(speed * rnd(0.3, 1)); _b.y += up; this.P(sys || this.add, pos, { vx: _b.x, vy: _b.y, vz: _b.z, c0: p[1], c1: p[0], k: k * 1.2, k1: k * 0.6, s0: size * rnd(0.6, 1.3), s1: size * 0.2, life: life * rnd(0.5, 1.2), spr, grav, drag, stretch, vr: stretch ? 0 : rnd(-8, 8) }); }
  }
  smoke(pos, n = 6, { color = 0x8a8078, size = 1.5, speed = 3, life = 1.2, up = 1, a = 0.5, spread = 0.5, ring = false } = {}) {
    _col.set(color); const c = _col.clone();
    for (let i = 0; i < n; i++) {
      const t = rnd(0, 6.283), s = speed * rnd(0.5, 1);
      this.P(this.alpha, pos, { ox: Math.cos(t) * spread, oz: Math.sin(t) * spread, oy: rnd(0, spread), vx: Math.cos(t) * s, vz: Math.sin(t) * s, vy: ring ? rnd(0.2, 1) * up : rnd(0.3, 1.5) * up, c0: c, s0: size * 0.5, s1: size * rnd(1.2, 2), life: life * rnd(0.7, 1.3), spr: SPR.smoke, drag: 2.5, a, vr: rnd(-1, 1), fin: 0.15 });
    }
  }
  ringFx(pos, pk, radius, dur = 0.5, k = 1.5, delay = 0) {
    const m = this.mesh('ring', 'disc', pk, k); m.position.copy(pos); m.position.y += 0.15; m.scale.setScalar(radius);
    return this.fx(dur, t => { m.material.uniforms.uT.value = easeOut(t) * 0.98; }, { meshes: [m], delay });
  }
  shellFx(pos, pk, r0, r1, dur = 0.4, k = 1.5) {
    const m = this.mesh('shell', 'sphere', pk, k); m.position.copy(pos);
    return this.fx(dur, t => { m.scale.setScalar(lerp(r0, r1, easeOut(t))); m.material.uniforms.uT.value = t; m.material.uniforms.uA.value = 1 - t * t; }, { meshes: [m] });
  }
  pillar(pos, pk, r, h, dur = 0.8, k = 1.5) {
    const m = this.mesh('pillar', 'wall', pk, k); m.position.copy(pos);
    return this.fx(dur, t => { const s = r * (1 - t * 0.6) * easeOut(t * 5); m.scale.set(s, h * easeOut(t * 3), s); m.material.uniforms.uA.value = 1 - smooth(0.5, 1, t); }, { meshes: [m] });
  }
  decal(pos, pk, r, dur = 2.5, scorch = 1) {
    const m = this.mesh('crack', 'disc', pk, 1); m.position.copy(pos); m.position.y = Math.max(getHeight(pos.x, pos.z), 0) + 0.12; m.scale.setScalar(r); m.rotation.y = rnd(0, 6); m.material.uniforms.uP.value.y = scorch; m.renderOrder = 5;
    return this.fx(dur, t => { const u = m.material.uniforms; u.uP.value.x = easeOut(t * 8); u.uT.value = Math.min(1, t * 1.6); u.uA.value = 1 - smooth(0.7, 1, t); }, { meshes: [m] });
  }
  telegraph(pos, r, dur, pk = 'red') {
    const m = this.mesh('tele', 'disc', pk); m.position.copy(pos); m.position.y += 0.2; m.scale.setScalar(r);
    return this.fx(dur, t => { m.material.uniforms.uT.value = t; m.material.uniforms.uA.value = Math.min(1, t * 6) * (0.8 + 0.2 * Math.sin(t * 40)); }, { meshes: [m] });
  }
  teleLane(a, b, w, dur, pk = 'red') {
    const m = this.mesh('lane', 'lane', pk); m.position.copy(a); m.position.y += 0.25; _a.set(b.x, a.y + 0.25, b.z); m.lookAt(_a); const len = Math.hypot(b.x - a.x, b.z - a.z); m.scale.set(w, 1, len); m.material.uniforms.uP.value.x = len;
    return this.fx(dur, t => { m.material.uniforms.uT.value = t; m.material.uniforms.uA.value = Math.min(1, t * 6); }, { meshes: [m] });
  }
  impact(pos, pk, s = 1, ground) {
    const p = pal(pk);
    this.one(this.add, pos, { c0: p[2], c1: p[1], k: 4, s0: 2.2 * s, s1: 3.6 * s, life: 0.16, spr: SPR.burst, fin: 0.01 });
    this.glow(pos, pk, 4 * s, 0.3, 2.5);
    this.one(this.add, pos, { c0: p[2], c1: p[1], k: 2.5, s0: 0.5 * s, s1: 4.5 * s, life: 0.28, spr: SPR.ring, fin: 0.01 });
    this.burst(pos, pk, Math.floor(14 + 10 * s), { speed: 14 * s, size: 0.35 * s, life: 0.45, grav: 6 });
    this.light(pos, p[1], 25 * s, 0.3);
    if (ground) this.ringFx(ground, pk, 3.5 * s, 0.45);
  }
  charge(getPos, pk, dur = 0.4, s = 1) {
    const p = pal(pk); const m = this.mesh('orb', 'sphere', pk, 1.2); let acc = 0;
    return this.fx(dur, (t, dt) => {
      const c = getPos(_c); m.position.copy(c); m.scale.setScalar(Math.max(0.01, 0.45 * s * easeOut(t) * (t > 0.85 ? 1 - (t - 0.85) * 3 : 1)));
      acc += dt * 70; while (acc > 1) { acc--; rdir(_b); const d = 2.2 * s; this.P(this.add, c, { ox: _b.x * d, oy: _b.y * d, oz: _b.z * d, vx: -_b.x * d * 4, vy: -_b.y * d * 4, vz: -_b.z * d * 4, c0: p[1], c1: p[2], k: 3, s0: 0.25 * s, s1: 0.1, life: 0.25, spr: SPR.spark, stretch: 0.06 }); }
    }, { meshes: [m] });
  }
  lightning(a, b, { pk = 'electric', width = 0.35, dur = 0.25, n = 2, jag = 1, k = 4 } = {}) {
    const rs = Array.from({ length: n }, () => this.ribbon(pk, k)); const A = a.clone(), B = b.clone(); let tick = 0;
    const regen = () => rs.forEach((r, i) => { r.bolt(A, i && n > 2 ? _s.copy(B).add(rdir(_a).multiplyScalar(A.distanceTo(B) * 0.15)) : B, jag, width * (i ? 0.6 : 1)); r.build(this.cam.position); });
    return this.fx(dur, (t, dt) => { tick -= dt; if (tick <= 0) { tick = 0.05; regen(); } for (const r of rs) r.mat.uniforms.uA.value = (1 - t) * rnd(0.6, 1.2); }, { ribbons: rs, start: regen });
  }
  trail(getPos, pk, dur, width = 0.4, k = 2.5) {
    const r = this.ribbon(pk, k, 1); let init = false;
    return this.fx(dur, (t) => {
      const c = getPos(_c); if (!init) { r.pts.forEach(p => p.copy(c)); init = true; }
      const last = r.pts.pop(); last.copy(c); r.pts.unshift(last);
      for (let i = 0; i < r.n; i++) r.w[i] = width * (1 - i / r.n);
      r.mat.uniforms.uA.value = 1 - smooth(0.7, 1, t); r.build(this.cam.position);
    }, { ribbons: [r] });
  }
  slash(pos, dir, pk, s = 1.5, roll = 0, delay = 0) {
    const m = this.mesh('slash', 'arc', pk, 1.5); m.position.copy(pos); m.lookAt(_a.copy(pos).add(dir)); m.rotateZ(roll); m.scale.setScalar(s);
    return this.fx(0.28, t => { m.material.uniforms.uT.value = t; m.scale.setScalar(s * (0.9 + t * 0.3)); }, { meshes: [m], delay });
  }
  spikes(center, pk, n, radius, h, { dur = 1.4, k = 0.6, delay = 0, glowK } = {}) {
    const ms = [], info = [];
    for (let i = 0; i < n; i++) {
      const m = this.mesh('solid', 'spike', pk, glowK ?? k); const a = (i / n) * 6.283 + rnd(-0.3, 0.3), d = radius * rnd(0.3, 1);
      m.position.set(center.x + Math.cos(a) * d, 0, center.z + Math.sin(a) * d); m.position.y = Math.max(getHeight(m.position.x, m.position.z), center.y - 1) - 0.3;
      m.rotation.set(Math.sin(a) * 0.5 * (d / radius), rnd(0, 3), -Math.cos(a) * 0.5 * (d / radius), 'YXZ'); m.rotation.order = 'ZXY';
      const hh = h * rnd(0.6, 1.3); info.push({ hh, w: hh * rnd(0.5, 0.8), d: (d / radius) * 0.12 }); ms.push(m);
    }
    return this.fx(dur, (t, dt, e) => ms.forEach((m, i) => { const I = info[i]; const q = clamp((e.t - I.d) / 0.12); const out = 1 - smooth(0.75, 1, t); const s = Math.max(0.001, (q < 1 ? easeOut(q) * 1.1 : 1) * out); m.scale.set(I.w * s, I.hh * s, I.w * s); }), { meshes: ms, delay });
  }
}
const _col = new THREE.Color();
