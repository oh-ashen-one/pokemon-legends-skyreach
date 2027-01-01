import * as THREE from 'three';
import { U, makeNoiseTexture, smooth, lerp, clamp } from './util.js';
import { buildTerrainData, buildTerrainMesh, getHeight, forestMask, L, tlight, biomeW, BIOME_IDS } from './terrain.js';
import { Sky } from './sky.js';
import { Post } from './post.js';
import { Water } from './water.js';
import { buildGrass, buildVegetation } from './foliage.js';
import { presetFor } from './quality.js';

export async function loadTextures() {
  const tl = new THREE.TextureLoader(); const out = {};
  const names = ['grass', 'dirt', 'rock', 'cliff', 'sand', 'bark', 'snow'];
  await Promise.all(names.flatMap(n => [n, n + '_n']).map(async n => {
    const t = await tl.loadAsync(`assets/tex/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (!n.endsWith('_n')) t.colorSpace = THREE.SRGBColorSpace; out[n] = t;
  }));
  await Promise.all(['crag', 'crag2'].map(async n => { const t = await tl.loadAsync(`assets/tex/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; out[n] = t; }));
  return out;
}

const C = (r, g, b) => new THREE.Color(r, g, b);
// fog/hor/top hues, light multipliers, fog density, mist, cloud cover
const ATMO = {
  snow: { fog: C(0.6, 0.68, 0.8), hor: C(0.6, 0.7, 0.85), top: C(0.4, 0.6, 1), amb: C(1.05, 1.1, 1.25), sun: C(0.95, 0.98, 1.05), si: 0.95, amt: 0.5, dens: 1.6, mist: 0.1, cover: 0.45 },
  volcano: { fog: C(0.62, 0.36, 0.28), hor: C(0.85, 0.45, 0.3), top: C(0.6, 0.45, 0.5), amb: C(1.05, 0.9, 0.9), sun: C(1.05, 0.85, 0.7), si: 0.75, amt: 0.65, dens: 1.8, mist: 0.2, cover: 0.6 },
  swamp: { fog: C(0.55, 0.65, 0.45), hor: C(0.6, 0.68, 0.5), top: C(0.5, 0.65, 0.6), amb: C(0.95, 1.05, 0.85), sun: C(1.0, 0.98, 0.8), si: 0.9, amt: 0.5, dens: 2.0, mist: 0.25, cover: 0.5 },
  canyon: { fog: C(0.95, 0.65, 0.45), hor: C(0.95, 0.7, 0.5), top: C(0.4, 0.6, 1), amb: C(1.15, 1.0, 0.9), sun: C(1.08, 0.97, 0.85), si: 1.1, amt: 0.4, dens: 1.3, mist: 0, cover: 0.2 },
  coast: { fog: C(0.6, 0.75, 0.85), hor: C(0.6, 0.78, 0.9), top: C(0.3, 0.6, 1.1), amb: C(1, 1.05, 1.1), sun: C(1.03, 1, 0.95), si: 1.1, amt: 0.25, dens: 0.7, mist: 0, cover: 0.3 },
  grave: { fog: C(0.5, 0.46, 0.68), hor: C(0.58, 0.5, 0.72), top: C(0.5, 0.4, 0.8), amb: C(0.95, 0.85, 1.2), sun: C(0.85, 0.85, 1.1), si: 0.7, amt: 0.6, dens: 2.2, mist: 0.3, cover: 0.6 },
};

export class World {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    r.toneMapping = THREE.NoToneMapping;
    this.scene = new THREE.Scene(); this.fxScene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.25, 7000);
    this.post = new Post(r); this.quality = 'high'; this.dynScale = 1;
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
    this.bw = Object.fromEntries(BIOME_IDS.map(b => [b, 0]));
    this.sky.atmo = { w: 0, fog: C(), hor: C(), top: C(), amb: C(1, 1, 1), sun: C(1, 1, 1), si: 1, amt: 0, dens: 1, mist: 0, cover: 0 };
    this.terrain = buildTerrainMesh(this.tex); this.scene.add(this.terrain);
    await tick(0.35, 'Growing forests');
    this.beforeVegetation?.();
    this.veg = buildVegetation(this.tex); this.scene.add(this.veg);
    this.grass = buildGrass(1); this.scene.add(this.grass);
    this.water = new Water(this.scene, this.sky); this.water.hideInReflection.push(this.grass);
    this.sky.update(0, this.focus);
    if (this.pendingQ) { const q = this.pendingQ; this.pendingQ = null; this.setQuality(q); }
  }
  setQuality(q) {
    const Q = presetFor(q);
    this.quality = q; this.lodScale = Q.lodScale;
    this.dynScale = 1;
    if (!this.water) { this.pendingQ = q; this.resize(); return; } // applied once build() finishes
    this.post.rays = Q.rays; this.water.reflect = Q.reflect; this.post.setQuality(Q);
    const s = Q.shadowMap; if (this.sky.sun.shadow.mapSize.x !== s) { this.sky.sun.shadow.mapSize.set(s, s); this.sky.sun.shadow.map?.dispose(); this.sky.sun.shadow.map = null; }
    this.resize();
    if (Q.detail !== this.detail) {
      const D = this.detail = Q.detail, cam = this.camera;
      if (!D) this.scene.updateMatrixWorld(true);
      this.sky.setDetail(D); this.water.setDetail(D);
      this.terrain.userData.setDetail(D); this.veg.userData.setDetail(D, cam); this.grass.userData.setDetail(D);
      // The settings menu pauses update(), so refresh culling right away.
      cam.updateMatrixWorld();
      this.terrain.userData.update(cam.position); this.veg.userData.update(cam.position, true); this.grass.userData.update(cam.position);
      this.onDetail?.();
      U.uShadowC.value.set(this.focus.x, this.focus.y, this.focus.z, this.sky.shadowR);
    }
  }
  resize() {
    const w = innerWidth, h = innerHeight; const Q = presetFor(this.quality);
    // Cap the internal resolution near 1080p-1440p so high-DPI screens stay smooth.
    const cap = Math.sqrt(Q.pixels / Math.max(1, w * h));
    this.pixelRatio = Math.max(Q.minRatio, Math.min(devicePixelRatio, Q.maxRatio, cap) * this.dynScale); this.renderer.setPixelRatio(this.pixelRatio); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const v = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.post.setSize(v.x, v.y);
    if (this.water) this.water.rt.setSize(v.x >> 1, v.y >> 1);
  }
  // Dynamic resolution: step down when frames run long, creep back up when there is headroom.
  adapt(rdt) {
    this.aT = (this.aT || 0) + rdt; this.aN = (this.aN || 0) + 1; if (this.aT < 2.5) return;
    const fps = this.aN / this.aT; this.aT = this.aN = 0; this.aHold = (this.aHold || 0) - 1;
    if (fps < 42 && this.dynScale > 0.65) { this.dynScale = Math.max(0.65, this.dynScale - 0.1); this.aHold = 12; this.resize(); }
    else if (fps > 57 && this.dynScale < 1 && this.aHold <= 0) { this.dynScale = Math.min(1, this.dynScale + 0.05); this.aHold = 6; this.resize(); }
  }
  update(dt) {
    U.uTime.value += dt;
    const cam = this.camera; cam.updateMatrixWorld();
    // blend regional atmosphere
    { const A = this.sky.atmo, k = this.forestAmt === undefined ? 1 : 1 - Math.exp(-dt * 1.5); let tot = 0, dom = null, dm = 0;
      BIOME_IDS.forEach((b, i) => { const t = biomeW(cam.position.x, cam.position.z, i) * (1 - smooth(150, 400, cam.position.y - getHeight(cam.position.x, cam.position.z)) * 0.7); this.bw[b] = lerp(this.bw[b], t, k); tot += this.bw[b]; if (this.bw[b] > dm) { dm = this.bw[b]; dom = b; } });
      A.w = Math.min(1, tot); this.biome = dm > 0.5 ? dom : null;
      if (dom) { for (const c of ['fog', 'hor', 'top', 'amb', 'sun']) A[c].setRGB(0, 0, 0); for (const c of ['si', 'amt', 'dens', 'mist', 'cover']) A[c] = 0;
        for (const b of BIOME_IDS) { const w = this.bw[b] / tot; if (w < 0.001) continue; const S = ATMO[b]; for (const c of ['fog', 'hor', 'top', 'amb', 'sun']) { A[c].r += S[c].r * w; A[c].g += S[c].g * w; A[c].b += S[c].b * w; } for (const c of ['si', 'amt', 'dens', 'mist', 'cover']) A[c] += S[c] * w; } }
      this.sky.u.uAurora.value = 0.25 + this.bw.snow * 1.2; this.sky.dry = this.bw.snow + this.bw.volcano > 0.5; if (this.sky.dry) U.uWet.value = 0; }
    this.sky.update(dt, this.focus);
    this.terrain.userData.update(cam.position); this.veg.userData.update(cam.position); this.grass.userData.update(cam.position);
    const s = this.sky, cu = this.post.comp.uniforms;
    this.tlT = (this.tlT || 0) - dt; if (this.tlT <= 0 || tlight.dir.dot(s.lightDir) < 0.998) { this.tlT = 2; tlight.update(s.lightDir); }
    U.uShadowC.value.set(this.focus.x, this.focus.y, this.focus.z, s.shadowR);
    const forest = forestMask(cam.position.x, cam.position.z);
    this.forestAmt = lerp(this.forestAmt ?? forest, forest, 1 - Math.exp(-dt * 2));
    const low = 1 - smooth(0.15, 0.6, s.sunDir.y);
    const morning = Math.exp(-Math.pow((s.time - 7) / 1.3, 2));
    cu.uFogCol.value.copy(s.fogCol); cu.uGlow.value.copy(s.glow).multiplyScalar(s.lightAmt);
    const A = s.atmo; cu.uDensity.value = 0.0007 * s.w.fog * (1 + this.forestAmt * 0.8) * (this.fogMul ?? 1) * lerp(1, A.dens, A.w);
    cu.uFalloff.value = lerp(0.011, 0.02, clamp((s.w.fog - 1) / 4));
    cu.uBase.value = Math.max(0, lerp(0, cam.position.y - 30, 0.5));
    cu.uMist.value = 0.12 + morning * 0.5 + this.forestAmt * 0.15 + (s.w.fog - 1) * 0.08 + A.mist * A.w;
    cu.uRayCol.value.copy(s.sun.color);
    const fa = this.forestAmt; const murk = this.bw.swamp + this.bw.grave; this.post.vol.uniforms.uShaft.value = 0.25 + fa * 0.6 + murk * 0.4; cu.uIso.value = 0.03 + fa * 0.3 + murk * 0.12;
    cu.uRay.value = s.lightAmt * (0.15 + low * 0.6 + fa * 1.5 + (s.w.fog - 1) * 0.15) * (U.uNight.value > 0.5 ? 0.25 : 1) * (this.rayMul ?? 1) * (1 - 0.7 * smooth(15, 80, cam.position.y - getHeight(cam.position.x, cam.position.z)));
  }
  render() {
    this.water.update(this.renderer, this.scene, this.camera);
    if (this.detail) {
      // Low: hidden creatures hold thousands of bones; skip their matrices. getWorldPosition() still resolves them on demand.
      const ch = this.scene.children;
      for (let i = 0; i < ch.length; i++) { const o = ch[i]; if (o.visible) { o.updateMatrixWorld(o._stale || undefined); o._stale = false; } else o._stale = true; }
      this.scene.matrixWorldAutoUpdate = false; this.post.render(this.scene, this.fxScene, this.camera, this.sky); this.scene.matrixWorldAutoUpdate = true;
      return;
    }
    this.post.render(this.scene, this.fxScene, this.camera, this.sky);
  }
}
