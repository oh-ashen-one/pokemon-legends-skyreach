import * as THREE from 'three';
import { U, clamp, lerp, smooth, damp } from './util.js';

const C = (r, g, b) => new THREE.Color(r, g, b);
// keyframes by sun elevation
const KEYS = [
  { e: -0.35, top: C(0.015, 0.03, 0.09), hor: C(0.07, 0.11, 0.22), sun: C(0.45, 0.6, 1.0), si: 1.3, amb: C(0.24, 0.32, 0.58), gnd: C(0.08, 0.1, 0.16), ai: 1.3, fog: C(0.07, 0.11, 0.21), glow: C(0.1, 0.15, 0.3), exp: 1.7 },
  { e: -0.1, top: C(0.04, 0.06, 0.18), hor: C(0.32, 0.2, 0.3), sun: C(0.4, 0.45, 0.9), si: 0.5, amb: C(0.25, 0.25, 0.45), gnd: C(0.08, 0.07, 0.1), ai: 1.0, fog: C(0.22, 0.18, 0.3), glow: C(0.8, 0.35, 0.25), exp: 1.3 },
  { e: 0.03, top: C(0.1, 0.17, 0.42), hor: C(1.05, 0.52, 0.28), sun: C(1.0, 0.45, 0.18), si: 2.2, amb: C(0.42, 0.4, 0.6), gnd: C(0.2, 0.13, 0.1), ai: 1.0, fog: C(0.75, 0.48, 0.4), glow: C(1.6, 0.7, 0.3), exp: 1.15 },
  { e: 0.2, top: C(0.08, 0.22, 0.58), hor: C(1.15, 0.66, 0.32), sun: C(1.0, 0.6, 0.28), si: 5.0, amb: C(0.42, 0.5, 0.78), gnd: C(0.32, 0.22, 0.12), ai: 1.0, fog: C(0.72, 0.58, 0.52), glow: C(1.6, 0.78, 0.28), exp: 1.12 },
  { e: 0.45, top: C(0.10, 0.26, 0.66), hor: C(0.62, 0.76, 0.94), sun: C(1.0, 0.91, 0.78), si: 3.4, amb: C(0.54, 0.66, 0.90), gnd: C(0.27, 0.25, 0.17), ai: 1.15, fog: C(0.62, 0.74, 0.90), glow: C(1.0, 0.88, 0.72), exp: 1.02 },
  { e: 1.0, top: C(0.09, 0.24, 0.64), hor: C(0.58, 0.74, 0.94), sun: C(1.0, 0.95, 0.87), si: 3.4, amb: C(0.54, 0.66, 0.90), gnd: C(0.27, 0.25, 0.17), ai: 1.15, fog: C(0.62, 0.74, 0.90), glow: C(1.0, 0.93, 0.82), exp: 1.02 },
];

export const SKY_GLSL = `
uniform vec3 uTop, uHor, uGlow, uSunD, uMoonD, uCloudLit, uCloudDark;
uniform float uCover, uStars, uT, uFlash, uAurora;
uniform sampler2D tNoise;
float h31(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
vec3 skyBase(vec3 d){
  float y = max(d.y, 0.0);
  vec3 c = mix(uHor, uTop, pow(max(y, 1e-4), 0.45));
  float s = max(dot(d, uSunD), 0.0);
  c += uGlow * (pow(max(s,1e-4), 6.0) * 0.35 + pow(max(s,1e-4), 48.0) * 0.6) ;
  c += uGlow * 0.25 * exp(-y * 8.0) * (0.3 + 0.7 * s);
  // warm anti-solar band at dusk and a deeper zenith
  float dusk = smoothstep(0.35, 0.05, uSunD.y) * smoothstep(-0.2, 0.0, uSunD.y);
  c += vec3(0.35, 0.12, 0.22) * dusk * exp(-abs(y - 0.08) * 10.0) * (1.0 - s) * 0.6;
  return c;
}
float cn(vec2 p){
  vec2 w = vec2(uT * 0.002, uT * 0.0007);
  float a = textureLod(tNoise, p * 0.045 + w, 0.0).r;
  float b = textureLod(tNoise, p * 0.12 + w * 1.5, 0.0).g;
  float e = textureLod(tNoise, p * 0.09 + w, 0.0).b;
  float e2 = textureLod(tNoise, p * 0.23 - w, 0.0).b;
  float c = textureLod(tNoise, p * 0.4 + w * 2.0, 0.0).a;
  return a * 0.6 + b * 0.22 + e * 0.2 + e2 * 0.1 + (c - 0.5) * 0.1;
}
float cth(){ return mix(0.70, 0.30, uCover); }
vec3 skyFull(vec3 d, bool detail){
  vec3 c = skyBase(d);
  float s = dot(d, uSunD);
  if (detail) {
    c += uGlow * smoothstep(0.9993, 0.9997, s) * 30.0 * (1.0 - uCover * 0.8);
    float m = dot(d, uMoonD);
    c += vec3(0.8, 0.9, 1.2) * smoothstep(0.9990, 0.9993, m) * 4.0 * uStars * (0.8 + 0.4 * texture2D(tNoise, d.xz * 8.0).r);
    c += vec3(0.2, 0.3, 0.6) * pow(max(m, 1e-4), 60.0) * 0.5 * uStars;
    if (uStars > 0.01 && d.y > 0.0) {
      vec3 q = d * 220.0; vec3 id = floor(q); float r = h31(id);
      float st = smoothstep(0.35, 0.0, length(fract(q) - 0.5)) * step(0.985, r);
      c += vec3(0.9, 0.95, 1.2) * st * uStars * (1.5 + sin(uT * 2.0 + r * 900.0)) * 2.0;
      float mw = texture2D(tNoise, d.xz * 0.8 + d.y).r * exp(-abs(d.x * 0.8 + d.z * 0.4 - 0.1) * 5.0);
      c += vec3(0.08, 0.08, 0.16) * mw * uStars;
      float mw2 = texture2D(tNoise, d.xz * 2.3 + d.y * 1.7).g * exp(-abs(d.x * 0.8 + d.z * 0.4 - 0.1) * 9.0);
      c += vec3(0.10, 0.07, 0.12) * mw2 * mw2 * uStars * 1.5;
      if (uAurora > 0.01) {
        vec3 au = vec3(0.0);
        for (int i = 0; i < 10; i++) { float fi = float(i) / 10.0; vec2 q = d.xz / (d.y + 0.15) * (1.0 + fi * 0.35);
          float w = sin(q.x * 1.3 + uT * 0.05 + textureLod(tNoise, q * 0.05 + uT * 0.002, 0.0).r * 5.0) * 0.8 + q.y + 1.2;
          float band = exp(-abs(w) * 2.2) * (0.4 + textureLod(tNoise, vec2(q.x * 0.6 + uT * 0.01, 0.3), 0.0).g);
          au += mix(vec3(0.1, 1.0, 0.5), vec3(0.6, 0.2, 1.0), fi) * band * (1.0 - fi); }
        c += au * 0.09 * uAurora * uStars * smoothstep(0.02, 0.25, d.y);
      }
    }
  }
  if (d.y > 0.0) {
    float fade = smoothstep(0.01, 0.2, d.y);
    // high cirrus
    vec2 cp = d.xz / (d.y + 0.1);
    float ci = texture2D(tNoise, vec2(cp.x * 0.05 + cp.y * 0.03, cp.y * 0.25) + uT * 0.001).g;
    c = mix(c, uCloudLit, smoothstep(0.55, 0.9, ci) * 0.25 * fade);
    vec2 p = d.xz / (d.y + 0.12) * 1.3;
    float th = cth();
    float n0 = cn(p);
    float cov = smoothstep(th, th + 0.10, n0);
    if (cov > 0.001) {
      vec2 ld = normalize(uSunD.xz + vec2(1e-3)) ;
      float thick = clamp((n0 - th) * 4.0, 0.0, 1.0);
      float occ = 0.0;
      if (detail) { for (int i = 1; i <= 4; i++) { float fi = float(i); occ += clamp((cn(p + ld * fi * 0.09 - p * 0.012 * fi) - th) * 5.0, 0.0, 1.0); } occ *= 0.25; }
      else occ = thick * 0.6;
      float lit = clamp(1.05 - occ * 0.95 - thick * 0.25, 0.0, 1.0);
      lit = smoothstep(0.0, 1.0, lit);
      vec3 cc = mix(uCloudDark, uCloudLit, lit);
      cc += uGlow * pow(max(s, 1e-4), 10.0) * (1.0 - thick * 0.8) * 1.4;
      cc += uFlash * vec3(0.7, 0.8, 1.2);
      c = mix(c, mix(uHor + uGlow * 0.08, cc, 0.35 + 0.65 * fade), cov * fade * 0.97);
    }
  } else {
    c = mix(uHor, uHor * 0.6, smoothstep(0.0, -0.3, d.y));
  }
  return c + uFlash * 0.3;
}`;

export const WEATHER = {
  clear: { cover: 0.3, fog: 1, rain: 0, wind: 1, dark: 0 },
  cloudy: { cover: 0.65, fog: 1.4, rain: 0, wind: 1.4, dark: 0.3 },
  rain: { cover: 0.95, fog: 3.2, rain: 0.7, wind: 1.6, dark: 0.75 },
  storm: { cover: 1.0, fog: 3.8, rain: 1, wind: 2.4, dark: 0.95 },
  fog: { cover: 0.55, fog: 6, rain: 0, wind: 0.5, dark: 0.25 },
};

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer;
    this.time = 9.5; this.speed = 24 / (14 * 60); // 14 min day
    this.weather = 'clear'; this.auto = true; this.wTimer = 150;
    this.w = { ...WEATHER.clear };
    this.flash = 0; this.boltT = 5; this.override = null; this.mood = 0; // boss mood
    const u = this.u = {
      uTop: U.uSkyTop, uHor: U.uSkyHor, uGlow: { value: C(1, 1, 1) }, uSunD: { value: new THREE.Vector3() }, uMoonD: { value: new THREE.Vector3() },
      uCloudLit: { value: C(1, 1, 1) }, uCloudDark: { value: C(0.5, 0.5, 0.5) }, uCover: U.uCloud, uStars: { value: 0 }, uT: U.uTime, uFlash: { value: 0 }, uAurora: { value: 0.3 }, tNoise: U.uNoise,
    };
    const mk = (detail) => new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: u, fog: false,
      vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }`,
      fragmentShader: `varying vec3 vD; ${SKY_GLSL} void main(){ gl_FragColor = vec4(skyFull(normalize(vD), ${detail}), 1.0); }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mk(true));
    this.dome.frustumCulled = false; this.dome.renderOrder = 1000; scene.add(this.dome);

    this.envScene = new THREE.Scene();
    const envDome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mk(false)); envDome.frustumCulled = false; this.envScene.add(envDome);
    this.pmrem = new THREE.PMREMGenerator(renderer); this.envRT = null; this.envT = -99;

    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096);
    this.shadowR = 70;
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -this.shadowR; sc.right = sc.top = this.shadowR; sc.near = 1; sc.far = 600;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.06; this.sun.shadow.radius = 2.5;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); scene.add(this.hemi);
    this.fogCol = C(1, 1, 1); this.glow = C(1, 1, 1); this.exposure = 1; this.sunDir = new THREE.Vector3(); this.lightDir = new THREE.Vector3();
    this.k = { top: C(), hor: C(), sun: C(), amb: C(), gnd: C(), fog: C(), glow: C() };
    this.onThunder = null;
  }
  get isNight() { return this.time < 5.6 || this.time > 19.4; }
  setWeather(w, instant = false) { this.weather = w; if (instant) { Object.assign(this.w, WEATHER[w]); U.uWet.value = this.w.rain > 0.2 ? 1 : 0; } this.envT = -99; }
  setDetail(D) {
    const sh = this.sun.shadow; this.rangeK = D ? D.shadowRange : 1; this.particles = D ? D.particles : 1; this.envEvery = D ? D.envEvery : 4;
    sh.bias = D ? D.shadowBias : -0.0004; sh.normalBias = D ? D.shadowNormalBias : 0.06; sh.radius = D ? D.shadowRadius : 2.5;
    this.setShadowRange(this.rangeReq ?? this.shadowR);
    // cheaper cloud self-shadowing and aurora
    this.fullDome ||= this.dome.material;
    if (D && !this.liteDome) {
      this.liteDome = this.fullDome.clone(); this.liteDome.uniforms = this.u;
      this.liteDome.fragmentShader = this.fullDome.fragmentShader.replace('for (int i = 1; i <= 4; i++) { float fi = float(i);', 'for (int i = 1; i <= 2; i++) { float fi = float(i) * 1.7;').replace('occ *= 0.25;', 'occ *= 0.5;')
        .replace('for (int i = 0; i < 10; i++) { float fi = float(i) / 10.0;', 'for (int i = 0; i < 5; i++) { float fi = float(i) / 5.0;').replace('c += au * 0.09', 'c += au * 0.18');
    }
    this.dome.material = D ? this.liteDome : this.fullDome;
  }
  // Per-option overrides from the advanced graphics menu.
  setShadow(S, off) {
    const sh = this.sun.shadow; this.rangeK = S.range; sh.bias = S.bias; sh.normalBias = S.nbias; sh.radius = S.radius;
    this.setShadowRange(this.rangeReq ?? this.shadowR);
    // 'Off' keeps a tiny, never-updated map bound so no shader has to be rebuilt.
    sh.intensity = off ? 0 : 1; sh.autoUpdate = !off; sh.needsUpdate = !!off; this.shadowOff = !!off;
  }
  // Live play refreshes the sky lighting a slice per frame into a spare target, then swaps it in.
  envJob() {
    const P = this.pmrem, G = P._cubeMapGenerator; if (!G || !P._ggxMaterial || !P._sourceTarget || typeof P._allocateTarget !== 'function') return null;
    const r = this.renderer, dst = this.envBack ||= P._allocateTarget(), src = P._getSourceTarget(true), jobs = [];
    jobs.push(() => { const fl = this.u.uFlash.value, ac = r.autoClear; this.u.uFlash.value = 0; r.autoClear = true; this.envScene.background = r.getClearColor(new THREE.Color());
      (this.envCam ||= new THREE.CubeCamera(0.1, 100, src)).update(r, this.envScene); this.envScene.background = null; r.autoClear = ac; this.u.uFlash.value = fl; });
    const own = G.render; G.render = (t, lod, m) => { const vals = Object.entries(m.uniforms).map(([k, u]) => [k, u.value]); jobs.push(() => { for (const [k, v] of vals) m.uniforms[k].value = v; own.call(G, t, lod, m); }); };
    try { P._applyPMREM(dst); } finally { delete G.render; }
    jobs.push(() => { this.envBack = this.envRT; this.envRT = dst; this.scene.environment = dst.texture; });
    return jobs;
  }
  setShadowRange(r) { this.rangeReq = r; r *= this.rangeK ?? 1; if (r === this.shadowR) return; this.shadowR = r; const sc = this.sun.shadow.camera; sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.updateProjectionMatrix(); }

  update(dt, focus) {
    this.time = (this.time + dt * this.speed) % 24;
    if (this.auto) {
      this.wTimer -= dt;
      if (this.wTimer <= 0) {
        const r = Math.random();
        this.setWeather(this.weather !== 'clear' ? 'clear' : r < 0.35 ? 'rain' : r < 0.55 ? 'storm' : r < 0.8 ? 'fog' : 'cloudy');
        this.wTimer = this.weather === 'clear' ? 160 + Math.random() * 100 : 70 + Math.random() * 40;
      }
    }
    const tw = WEATHER[this.weather];
    for (const k in tw) this.w[k] = damp(this.w[k], tw[k], 0.35, dt);

    // sun path: rises in east (+x), sets in west-northwest
    const a = ((this.time - 6) / 13.5) * Math.PI; // 6:00 rise, 19:30 set
    const ang = this.time >= 6 && this.time <= 19.5 ? a : Math.PI + (((this.time - 19.5 + 24) % 24) / 10.5) * Math.PI;
    const sy = Math.sin(ang); this.sunDir.set(Math.cos(ang), Math.sign(sy) * Math.pow(Math.abs(sy), 1.5) * 1.05, 0.45 + 0.1 * Math.sin(ang)).normalize();
    if (this.sunOverride) this.sunDir.copy(this.sunOverride);
    const e = this.sunDir.y;
    let i = 0; while (i < KEYS.length - 2 && e > KEYS[i + 1].e) i++;
    const A = KEYS[i], B = KEYS[i + 1], t = clamp((e - A.e) / (B.e - A.e));
    for (const k in this.k) this.k[k].copy(A[k]).lerp(B[k], t);
    let si = lerp(A.si, B.si, t), ai = lerp(A.ai, B.ai, t); this.exposure = lerp(A.exp, B.exp, t);
    const night = smooth(0.02, -0.15, e);
    const dark = Math.max(this.w.dark, this.mood * 0.2);
    const K = this.k;
    const grey = (c, amt, mul) => { const l = (c.r * 0.3 + c.g * 0.5 + c.b * 0.2) * mul; c.r = lerp(c.r, l * 0.95, amt); c.g = lerp(c.g, l, amt); c.b = lerp(c.b, l * 1.1, amt); };
    grey(K.top, dark, 0.8); grey(K.hor, dark, 0.6); grey(K.fog, dark, 0.62); grey(K.amb, dark * 0.7, 0.95); K.glow.multiplyScalar(1 - dark * 0.85);
    if (this.mood > 0) { const ml = 1 - night * 0.8; K.top.lerp(C(0.05, 0.06, 0.2).multiplyScalar(ml), this.mood * 0.7); K.hor.lerp(C(0.85, 0.5, 0.42).multiplyScalar(ml), this.mood * 0.45); K.fog.lerp(C(0.55, 0.42, 0.45).multiplyScalar(ml), this.mood * 0.4); }
    si *= 1 - dark * 0.75;
    // regional atmosphere
    const at = this.atmo;
    if (at && at.w > 0.01) { const l = (K.fog.r + K.fog.g + K.fog.b) / 3; const w = at.w;
      _tc.copy(at.fog).multiplyScalar(l * 1.6); K.fog.lerp(_tc, w * at.amt); _tc.copy(at.hor).multiplyScalar((K.hor.r + K.hor.g + K.hor.b) / 3 * 1.5); K.hor.lerp(_tc, w * at.amt * 0.8);
      _tc.copy(at.top).multiplyScalar((K.top.r + K.top.g + K.top.b) / 3 * 1.6); K.top.lerp(_tc, w * at.amt * 0.6);
      K.amb.lerp(_tc.copy(K.amb).multiply(at.amb), w); K.sun.lerp(_tc.copy(K.sun).multiply(at.sun), w); si *= lerp(1, at.si, w); }

    // lightning
    this.flash = damp(this.flash, 0, 8, dt);
    if (this.w.rain > 0.85 || this.mood > 0.5) {
      this.boltT -= dt;
      if (this.boltT < 0) { this.boltT = 4 + Math.random() * 8; this.flash = 1.5; this.onThunder?.(); }
    }

    U.uSkyTop.value.copy(K.top); U.uSkyHor.value.copy(K.hor);
    this.u.uGlow.value.copy(K.glow); this.u.uSunD.value.copy(this.sunDir);
    this.u.uMoonD.value.set(-this.sunDir.x * 0.6 + 0.3, Math.abs(this.sunDir.y) * 0.7 + 0.25, -0.6).normalize();
    this.u.uStars.value = night; this.u.uFlash.value = this.flash;
    U.uCloud.value = Math.max(this.w.cover, this.mood * 0.6, at ? at.cover * at.w : 0);
    U.uNight.value = night; U.uWet.value = damp(U.uWet.value, this.w.rain > 0.2 && !this.dry ? 1 : 0, 0.5, dt);
    U.uWind.value.z = this.w.wind;
    this.u.uCloudLit.value.copy(K.sun).multiplyScalar(lerp(1.5, 0.22, night) * (1 - dark * 0.5)).lerp(K.hor, 0.25);
    this.u.uCloudDark.value.copy(K.amb).multiplyScalar(lerp(0.85, 0.3, night) * (1 - dark * 0.45)).lerp(K.hor, 0.3);

    // light direction swap with fade at horizon
    const useMoon = e < -0.06;
    this.lightDir.copy(useMoon ? this.u.uMoonD.value : this.sunDir);
    const fadeL = useMoon ? smooth(-0.06, -0.16, e) : smooth(-0.06, 0.06, e);
    if (this.lightDir.y < 0.2) { this.lightDir.y = 0.2; this.lightDir.normalize(); }
    this.sun.color.copy(K.sun); this.sun.intensity = si * fadeL;
    this.hemi.color.copy(K.amb); this.hemi.groundColor.copy(K.gnd); this.hemi.intensity = ai * 0.8 + this.flash * 2;
    U.uSunDir.value.copy(this.lightDir); U.uSunCol.value.copy(K.sun).multiplyScalar(si * fadeL * 0.35);
    U.uAmbCol.value.copy(K.amb).multiplyScalar(ai * 0.5);
    this.fogCol.copy(K.fog); this.glow.copy(K.glow);
    this.lightAmt = fadeL * (1 - dark * 0.7);

    // shadow camera snapped to texels
    const R = this.shadowR, texel = (2 * R) / this.sun.shadow.mapSize.x;
    const m = _m.lookAt(_zero, _v.copy(this.lightDir).negate(), _up); const inv = _mi.copy(m).invert();
    _f.copy(focus).applyMatrix4(inv); _f.x = Math.round(_f.x / texel) * texel; _f.y = Math.round(_f.y / texel) * texel; _f.applyMatrix4(m);
    this.sun.target.position.copy(_f); this.sun.position.copy(_f).addScaledVector(this.lightDir, 300);
    this.sun.target.updateMatrixWorld(); this.sun.updateMatrixWorld();

    this.envT -= dt;
    if (this.envQ) { if (this.envT < -50 || !this.sliced) { this.envQ = null; this.envSig = null; } else { this.envQ.shift()(); if (!this.envQ.length) this.envQ = null; } }
    if (this.envT <= 0 && this.sliced && this.envRT && this.envT > -50) {
      this.envT = this.envEvery ?? 4;
      // Nothing to redo while the sky holds still.
      const sig = [this.k.top.r, this.k.top.g, this.k.top.b, this.k.hor.r, this.k.hor.g, this.k.hor.b, this.sunDir.x, this.sunDir.y, U.uCloud.value, this.u.uStars.value, this.u.uAurora.value, this.u.uGlow.value.r, this.u.uCloudLit.value.g];
      if (this.envSig && sig.every((v, i) => Math.abs(v - this.envSig[i]) < 0.002)) return;
      this.envSig = sig; this.envQ = this.envJob(); if (this.envQ) return; this.envT = 0;
    }
    if (this.envT <= 0) {
      this.envT = this.envEvery ?? 4; this.envSig = null;
      const old = this.envRT; const fl = this.u.uFlash.value; this.u.uFlash.value = 0;
      this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.1, 100); this.u.uFlash.value = fl;
      this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = 0.4;
      old?.dispose();
    }
  }
}
const _tc = new THREE.Color();
const _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _zero = new THREE.Vector3(), _v = new THREE.Vector3(), _f = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
