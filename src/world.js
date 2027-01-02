import * as THREE from 'three';
import { U, makeNoiseTexture, smooth, lerp, clamp } from './util.js';
import { buildTerrainData, buildTerrainMesh, getHeight, forestMask, foothillMask, lakeDist, L, tlight, biomeW, BIOME_IDS } from './terrain.js';
import { Sky } from './sky.js';
import { Post } from './post.js';
import { Water } from './water.js';
import { buildGrass, buildVegetation } from './foliage.js';
import { presetFor } from './quality.js';
import { loadGroundArrays } from './env5_shared.js';
import { Look, VALLEY_ATMO } from './env5_look.js';
import { DynRes, LightSlicer } from './gfx6_adapt.js';

export async function loadTextures() {
  const tl = new THREE.TextureLoader(); const out = {};
  const names = ['bark']; const ground = loadGroundArrays();
  await Promise.all(names.flatMap(n => [n, n + '_n']).map(async n => {
    const t = await tl.loadAsync(`assets/tex/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (!n.endsWith('_n')) t.colorSpace = THREE.SRGBColorSpace; out[n] = t;
  }));
  await Promise.all(['crag', 'crag2'].map(async n => { const t = await tl.loadAsync(`assets/tex/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; out[n] = t; }));
  // Legacy ground maps are no longer used by the terrain; they load on first access.
  for (const n of ['grass', 'dirt', 'rock', 'cliff', 'sand', 'snow'].flatMap(n => [n, n + '_n'])) {
    let t = null;
    Object.defineProperty(out, n, { enumerable: true, configurable: true, get() { if (!t) { t = tl.load(`assets/tex/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (!n.endsWith('_n')) t.colorSpace = THREE.SRGBColorSpace; } return t; } });
  }
  await ground;
  return out;
}

const C = (r, g, b) => new THREE.Color(r, g, b);
// fog/hor/top hues, light multipliers, fog density, mist, cloud cover
const ATMO = {
  snow: { fog: C(0.62, 0.69, 0.79), hor: C(0.64, 0.71, 0.82), top: C(0.42, 0.6, 0.95), amb: C(1.04, 1.08, 1.2), sun: C(1.0, 0.99, 1.0), si: 0.95, amt: 0.5, dens: 1.7, mist: 0.16, cover: 0.45 },
  volcano: { fog: C(0.60, 0.40, 0.33), hor: C(0.80, 0.50, 0.38), top: C(0.58, 0.48, 0.52), amb: C(1.06, 0.95, 0.95), sun: C(1.05, 0.88, 0.75), si: 0.8, amt: 0.6, dens: 1.9, mist: 0.2, cover: 0.58 },
  swamp: { fog: C(0.55, 0.65, 0.45), hor: C(0.6, 0.68, 0.5), top: C(0.5, 0.65, 0.6), amb: C(0.95, 1.05, 0.85), sun: C(1.0, 0.98, 0.8), si: 0.9, amt: 0.5, dens: 2.0, mist: 0.25, cover: 0.5 },
  canyon: { fog: C(0.88, 0.66, 0.52), hor: C(0.9, 0.72, 0.58), top: C(0.42, 0.58, 0.95), amb: C(1.1, 1.0, 0.95), sun: C(1.06, 0.97, 0.87), si: 1.05, amt: 0.4, dens: 1.45, mist: 0.03, cover: 0.24 },
  coast: { fog: C(0.66, 0.76, 0.80), hor: C(0.70, 0.79, 0.82), top: C(0.36, 0.6, 1.0), amb: C(1.02, 1.04, 1.04), sun: C(1.04, 1, 0.93), si: 1.05, amt: 0.28, dens: 1.0, mist: 0.03, cover: 0.32 },
  grave: { fog: C(0.51, 0.48, 0.67), hor: C(0.58, 0.52, 0.71), top: C(0.5, 0.42, 0.78), amb: C(0.95, 0.88, 1.18), sun: C(0.88, 0.86, 1.1), si: 0.72, amt: 0.6, dens: 2.2, mist: 0.3, cover: 0.6 },
};

export class World {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    r.toneMapping = THREE.NoToneMapping;
    this.scene = new THREE.Scene(); this.fxScene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.25, 7000);
    this.post = new Post(r); this.quality = 'high'; this.dynScale = 1; this.cfg = presetFor('high'); this.dyn = new DynRes(this); this.tune = null;
    this.lodScale = 1; this.detail = null; // lodScale: multiplier for draw distances (1 high, 0.8 medium, 0.6 low)
    this.focus = new THREE.Vector3();
    U.uNoise.value = makeNoiseTexture(256);
    this.resize(); addEventListener('resize', () => this.resize());
  }
  async build(progress = () => {}) {
    const tick = async (f, t) => { progress(f, t); await new Promise(r => setTimeout(r, 0)); };
    await tick(0.05, 'Loading textures'); this.tex = await loadTextures();
    await tick(0.15, 'Shaping the land'); buildTerrainData();
    this.sky = new Sky(this.scene, this.renderer);
    this.bw = Object.fromEntries(BIOME_IDS.map(b => [b, 0])); this.look = new Look();
    this.sky.atmo = { w: 0, fog: C(), hor: C(), top: C(), amb: C(1, 1, 1), sun: C(1, 1, 1), si: 1, amt: 0, dens: 1, mist: 0, cover: 0 };
    this.terrain = buildTerrainMesh(this.tex); this.scene.add(this.terrain);
    await tick(0.35, 'Growing forests');
    this.beforeVegetation?.();
    this.veg = buildVegetation(this.tex); this.scene.add(this.veg);
    this.grass = buildGrass(1); this.scene.add(this.grass);
    this.water = new Water(this.scene, this.sky); this.water.hideInReflection.push(this.grass);
    this.sky.update(0, this.focus);
    if (this.pendingQ) { const q = this.pendingQ; this.pendingQ = null; this.applyGfx(this.pendingCfg, q, true); }
  }
  setQuality(q) {
    this.applyGfx(presetFor(q), q, true);
    this.onQuality?.(q);
  }
  // Applies a preset or a resolved custom configuration. `q` stays one of the original preset names.
  applyGfx(Q, q = this.quality, reset = false) {
    const prev = this.cfg; this.cfg = Q;
    this.quality = q; this.lodScale = Q.lodScale;
    if (reset || prev.pixels !== Q.pixels || prev.maxRatio !== Q.maxRatio || prev.scale !== Q.scale) { this.dynScale = 1; this.dyn.reset(); }
    if (!this.water) { this.pendingQ = q; this.pendingCfg = Q; this.resize(); return; } // applied once build() finishes
    this.post.rays = Q.rays; this.water.reflect = Q.reflect; this.water.reduced = !!Q.reflectHalf; this.post.setQuality(Q);
    const s = Q.shadowMap; if (this.sky.sun.shadow.mapSize.x !== s) { this.sky.sun.shadow.mapSize.set(s, s); this.sky.sun.shadow.map?.dispose(); this.sky.sun.shadow.map = null; }
    this.resize();
    const T = Q.tune || null, retune = (T || this.tune) && (!T || !this.tune || T.foliage !== this.tune.foliage || T.view !== this.tune.view);
    if (Q.detail !== this.detail || retune) {
      const D = this.detail = Q.detail, cam = this.camera; this.tune = T;
      if (!D) this.scene.updateMatrixWorld(true);
      this.sky.setDetail(D); this.water.setDetail(D);
      this.terrain.userData.setDetail(D); this.veg.userData.setDetail(D, cam); this.grass.userData.setDetail(D);
      if (retune) { this.veg.userData.setTune(T); if (!D) this.grass.userData.setTune(T); }
      // The settings menu pauses update(), so refresh culling right away.
      cam.updateMatrixWorld();
      this.terrain.userData.update(cam.position); this.veg.userData.update(cam.position, true); this.grass.userData.update(cam.position);
      this.onDetail?.();
      U.uShadowC.value.set(this.focus.x, this.focus.y, this.focus.z, this.sky.shadowR);
    }
    if (Q.shadow) { this.sky.setShadow(Q.shadow, Q.shadowOff); this.sky.particles = Q.particles; }
    else if (prev.shadow) { const sh = this.sky.sun.shadow; sh.intensity = 1; sh.autoUpdate = true; sh.needsUpdate = false; this.sky.shadowOff = false; this.sky.setDetail(Q.detail); }
    if (Q.shadow || prev.shadow) U.uShadowC.value.set(this.focus.x, this.focus.y, this.focus.z, this.sky.shadowOff ? 0.01 : this.sky.shadowR);
    this.viewK = T ? T.view : 1;
  }
  // Pixel ratio for a configuration before dynamic resolution.
  baseRatio(Q = this.cfg) {
    const w = innerWidth, h = innerHeight;
    if (Q.scale) return Math.max(0.25, Math.min(Q.scale * Math.min(devicePixelRatio, 2), Math.sqrt(8.3e6 / Math.max(1, w * h))));
    // Cap the internal resolution near 1080p-1440p so high-DPI screens stay smooth.
    return Math.min(devicePixelRatio, Q.maxRatio, Math.sqrt(Q.pixels / Math.max(1, w * h)));
  }
  resize() {
    const w = innerWidth, h = innerHeight; const Q = this.cfg, base = this.baseRatio(Q);
    this.pixelRatio = Math.max(Q.scale ? Math.min(Q.minRatio, base * 0.65) : Q.minRatio, base * this.dynScale); this.renderer.setPixelRatio(this.pixelRatio); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const v = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.post.setSize(v.x, v.y);
    if (this.water) { const k = Q.reflectHalf ? 2 : 1; this.water.rt.setSize(v.x >> k, v.y >> k); }
  }
  // Dynamic resolution: see gfx6_adapt.js. The live loop supplies the unclamped interval and GPU time.
  adapt(rdt) {
    const L_ = this.live; if (L_) this.dyn.update(L_.dt || rdt, L_.gpu, L_.cpu); else this.dyn.update(rdt);
  }
  update(dt) {
    U.uTime.value += dt;
    const cam = this.camera; cam.updateMatrixWorld();
    // blend regional atmosphere
    { const A = this.sky.atmo, k = this.forestAmt === undefined ? 1 : 1 - Math.exp(-dt * 1.5); let tot = 0, dom = null, dm = 0;
      BIOME_IDS.forEach((b, i) => { const t = biomeW(cam.position.x, cam.position.z, i) * (1 - smooth(150, 400, cam.position.y - getHeight(cam.position.x, cam.position.z)) * 0.7); this.bw[b] = lerp(this.bw[b], t, k); tot += this.bw[b]; if (this.bw[b] > dm) { dm = this.bw[b]; dom = b; } });
      this.biome = dm > 0.5 ? dom : null; this.bwTot = Math.min(1, tot);
      const cx = cam.position.x, cz = cam.position.z, gy = Math.max(0, getHeight(cx, cz));
      this.look.valley(k, { forest: forestMask(cx, cz), foot: foothillMask(cx, cz), lake: smooth(90, 10, lakeDist(cx, cz)), alt: gy, ground: gy });
      { for (const c of ['fog', 'hor', 'top', 'amb', 'sun']) A[c].setRGB(0, 0, 0); for (const c of ['si', 'amt', 'dens', 'mist', 'cover']) A[c] = 0;
        const add = (S, w) => { if (w < 0.001) return; for (const c of ['fog', 'hor', 'top', 'amb', 'sun']) { A[c].r += S[c].r * w; A[c].g += S[c].g * w; A[c].b += S[c].b * w; } for (const c of ['si', 'amt', 'dens', 'mist', 'cover']) A[c] += S[c] * w; };
        const bs = tot > 1 ? 1 / tot : 1; if (dom) for (const b of BIOME_IDS) add(ATMO[b], this.bw[b] * bs);
        for (const v in this.look.v) add(VALLEY_ATMO[v], this.look.v[v] * (1 - this.bwTot));
        A.w = 1; }
      this.sky.u.uAurora.value = 0.25 + this.bw.snow * 1.2; this.sky.dry = this.bw.snow + this.bw.volcano > 0.5; if (this.sky.dry) U.uWet.value = 0; }
    this.sky.sliced = !!this.live;
    this.sky.update(dt, this.focus);
    this.terrain.userData.update(cam.position); this.veg.userData.update(cam.position); this.grass.userData.update(cam.position);
    const s = this.sky, cu = this.post.comp.uniforms;
    this.tlT = (this.tlT || 0) - dt;
    if (this.live && tlight.dir.dot(s.lightDir) > 0.99) { // gradual sun movement is re-baked over several frames
      const S = this.slicer ||= new LightSlicer(tlight); if (this.tlT <= 0) { this.tlT = 2; S.start(s.lightDir); } S.step();
    } else if (this.tlT <= 0 || tlight.dir.dot(s.lightDir) < 0.998) { this.tlT = 2; if (this.slicer) this.slicer.job = null; tlight.update(s.lightDir); }
    U.uShadowC.value.set(this.focus.x, this.focus.y, this.focus.z, s.shadowOff ? 0.01 : s.shadowR);
    const forest = forestMask(cam.position.x, cam.position.z);
    this.forestAmt = lerp(this.forestAmt ?? forest, forest, 1 - Math.exp(-dt * 2));
    const low = 1 - smooth(0.15, 0.6, s.sunDir.y);
    const morning = Math.exp(-Math.pow((s.time - 7) / 1.3, 2));
    cu.uFogCol.value.copy(s.fogCol); cu.uGlow.value.copy(s.glow).multiplyScalar(s.lightAmt);
    const A = s.atmo; const air = smooth(15, 80, cam.position.y - getHeight(cam.position.x, cam.position.z));
    const lk = this.look.apply(this.post, this.bw, U.uNight.value, air);
    // extra regional haze eases off in heavy weather, which brings its own fog
    const calm = 1 - clamp((s.w.fog - 1) / 3) * 0.7;
    cu.uDensity.value = 0.0007 * s.w.fog * (1 + this.forestAmt * 0.8) * (this.fogMul ?? 1) * lerp(1, A.dens, A.w * lerp(calm * (1 - air * 0.7), 1, this.bwTot));
    cu.uHaze.value = lk.haze * calm * (this.fogMul ?? 1) * (1 - U.uNight.value * 0.5);
    cu.uMistY.value = lerp(2, Math.max(2, Math.min(this.look.groundY, 60) - 8), lk.vw * (1 - this.look.v.lake) * (1 - air));
    cu.uFalloff.value = lerp(0.011, 0.02, clamp((s.w.fog - 1) / 4));
    cu.uBase.value = Math.max(0, lerp(0, cam.position.y - 30, 0.5));
    cu.uMist.value = 0.12 + morning * 0.5 + this.forestAmt * 0.15 + (s.w.fog - 1) * 0.08 + A.mist * A.w;
    cu.uRayCol.value.copy(s.sun.color);
    const fa = this.forestAmt; const murk = this.bw.swamp + this.bw.grave; this.post.vol.uniforms.uShaft.value = 0.25 + fa * 0.6 + murk * 0.4 + lk.vw * 0.1; cu.uIso.value = 0.03 + fa * 0.3 + murk * 0.12 + lk.vw * 0.02 * (1 - air) + (this.bw.canyon + this.bw.coast + this.bw.snow) * 0.02;
    cu.uRay.value = s.lightAmt * (0.15 + low * 0.6 + fa * 1.5 + (s.w.fog - 1) * 0.15) * (U.uNight.value > 0.5 ? 0.25 : 1) * (this.rayMul ?? 1) * (1 - 0.7 * smooth(15, 80, cam.position.y - getHeight(cam.position.x, cam.position.z)));
  }
  render() {
    if (this.preRender) { this.preRender(); try { this.draw(); } finally { this.postRender?.(); } return; }
    this.draw();
  }
  draw() {
    this.water.update(this.renderer, this.scene, this.camera);
    if (this.detail || this.live) {
      // Low: hidden creatures hold thousands of bones; skip their matrices. getWorldPosition() still resolves them on demand.
      const ch = this.scene.children;
      for (let i = 0; i < ch.length; i++) { const o = ch[i]; if (o.visible) { o.updateMatrixWorld(o._stale || undefined); o._stale = false; } else o._stale = true; }
      this.scene.matrixWorldAutoUpdate = false; this.post.render(this.scene, this.fxScene, this.camera, this.sky); this.scene.matrixWorldAutoUpdate = true;
      return;
    }
    this.post.render(this.scene, this.fxScene, this.camera, this.sky);
  }
}
