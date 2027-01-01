import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { patch, U, canvasTex } from './util.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export const MODELS = {};
const LOOPS = new Set(['idle', 'battle', 'walk', 'run', 'sleep', 'eat', 'beam', 'down', 'fly', 'flyFast', 'hover', 'hoverBattle', 'flyBeam', 'swim', 'swimIdle', 'rideIdle', 'rideMove', 'crouch', 'sit', 'sit2', 'sit3', 'aim', 'look', 'sad', 'happy', 'flop', 'leap', 'talk', 'wave', 'think', 'angry', 'surprised', 'lose', 'laugh', 'idle2']);

const pending = {};
export let modelBase = 'assets/models/';
export const setModelBase = b => { modelBase = b; };
export const modelReady = n => !!MODELS[n];
// Lazy loader: each model is fetched once and shared.
export function loadModel(n) {
  if (MODELS[n]) { MODELS[n].used = performance.now() / 1000; return Promise.resolve(MODELS[n]); }
  const again = ms => () => new Promise(r => setTimeout(r, ms)).then(() => loadOne(n));
  return pending[n] ||= loadOne(n).catch(again(400)).catch(again(1500)).catch(e => { delete pending[n]; throw e; });
}
export async function loadModels(names, onEach) {
  await Promise.all(names.map(async n => { await loadModel(n); onEach?.(n); }));
}
async function loadOne(n) {
    const g = await loader.loadAsync(`${modelBase}${n}.glb`);
    let alias = {}, meta = {}; g.scene.traverse(o => { if (o.userData.alias) { alias = o.userData.alias; meta = o.userData; } });
    const clips = {}; for (const c of g.animations) clips[c.name] = c;
    for (const k in alias) clips[k] = clips[alias[k]];
    // measure in idle pose
    const mixer = new THREE.AnimationMixer(g.scene); mixer.clipAction(clips.idle).play(); mixer.update(0.01);
    g.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g.scene, true);
    mixer.stopAllAction(); mixer.uncacheRoot(g.scene);
    if (meta.v2) for (const k in FALLBACK) if (!clips[k]) clips[k] = clips[FALLBACK[k]] || clips.idle;
    return MODELS[n] = { scene: g.scene, clips, box, size: box.getSize(new THREE.Vector3()), air: !!meta.air, v2: !!meta.v2, users: 0, used: performance.now() / 1000 };
}
// Release a model's GPU and CPU memory. The next loadModel() fetches it again.
export function unloadModel(n) {
  const M = MODELS[n]; if (!M || M.users > 0) return false;
  M.scene.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of [].concat(o.material)) { for (const k in m) if (m[k]?.isTexture) { m[k].dispose(); m[k].image?.close?.(); } m.dispose(); } o.skeleton?.dispose(); });
  delete MODELS[n]; delete pending[n]; return true;
}
const FALLBACK = { battle: 'idle', run: 'walk', attack2: 'attack', ranged: 'attack', hit2: 'hit', roar: 'ranged', notice: 'roar', cheer: 'roar', fidget: 'notice', sleep: 'idle', wake: 'notice', eat: 'idle', beamStart: 'ranged', beam: 'battle' };
// Per-species flame colours [outer, inner].
const FIRE = { ceruledge: [[0.35, 0.08, 1.8], [0.6, 0.45, 3.0]], chandelure: [[0.45, 0.1, 1.6], [1.1, 0.6, 2.6]], 'hisuian-typhlosion': [[1.6, 0.2, 1.6], [3.5, 1.0, 2.6]] };

let blobTex;
function getBlob() {
  return blobTex ||= canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,0.55)'); r.addColorStop(0.6, 'rgba(0,0,0,0.25)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
}
const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

function charMaterial(src, u, M, name) {
  const isEye = /eye/i.test(src.name) && !/brow|lash|lens/i.test(src.name);
  const isFire = /fire/i.test(src.name);
  const m = new THREE.MeshStandardMaterial({ map: src.map, roughness: isEye ? 0.25 : 0.62, metalness: 0, transparent: src.transparent, alphaTest: src.alphaTest, side: src.side, name: src.name });
  if (src.transparent) m.depthWrite = false;
  if (M?.v2) {
    m.color.copy(src.color); m.opacity = src.opacity; if (src.metalness > 0) { m.metalness = src.metalness; m.roughness = src.roughness; }
    if (src.emissiveMap) { m.emissiveMap = src.emissiveMap; m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = 1.3; }
    if (/^eff/.test(src.name) && src.map) { m.emissiveMap = src.emissiveMap || src.map; m.emissive.copy(src.color); m.emissiveIntensity = 0.9; }
  }
  const uv = src.map ? 'vMapUv' : 'vWPos.xy';
  if (isFire && M?.v2) {
    const [a, b] = FIRE[name] || [[1.8, 0.18, 0.01], [3.2, 1.1, 0.12]]; const v3 = c => `vec3(${c.map(x => x.toFixed(2)).join(',')})`;
    m.transparent = false; m.depthWrite = true; m.opacity = 1; m.side = THREE.DoubleSide;
    return patch(m, 'charfire2' + (FIRE[name] ? name : '') + (src.map ? 'm' : ''), { uniforms: u, fHead: 'uniform float uFade;', vBegin: 'transformed += sin(vec3(uTime*13.0, uTime*17.0, uTime*11.0) + position*30.0) * 0.008;',
      fEnd: `if (uFade < 0.5) discard; float fl = texture2D(uNoise, ${uv}*1.5 + vec2(0.0, uTime*1.2)).r; fl = smoothstep(0.3, 0.8, fl); outgoingLight = mix(${v3(a)}, ${v3(b)}, fl);` });
  }
  if (isFire) {
    return patch(m, 'charfire', { uniforms: u, vBegin: 'transformed += sin(vec3(uTime*13.0, uTime*17.0, uTime*11.0) + position*30.0) * 0.012;',
      fEnd: 'float fl = texture2D(uNoise, vMapUv*1.5 + vec2(0.0, uTime*1.5)).r; outgoingLight = mix(vec3(3.0,0.5,0.05), vec3(4.0,2.4,0.5), fl) * (0.8+fl);' });
  }
  return patch(m, (src.map ? 'char' : 'charnomap') + (M?.v2 ? '2' : ''), {
    uniforms: u,
    fHead: 'uniform vec3 uFlashC; uniform float uFlashA; uniform vec3 uGlowC; uniform float uGlowA; uniform float uFade; uniform float uGlowPulse; uniform float uHue;',
    fColor: `if (uFade < 0.999) { float dth = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (dth > uFade) discard; }
      diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.333))), diffuseColor.rgb, 1.12);
      if (uHue != 0.0) { vec3 kk = vec3(0.57735); float ca = cos(uHue); vec3 cc = diffuseColor.rgb; diffuseColor.rgb = max(cc * ca + cross(kk, cc) * sin(uHue) + kk * dot(kk, cc) * (1.0 - ca), 0.0); }`,
    fLight: `
      vec3 V = normalize(vViewPosition);
      float fr = 1.0 - saturate(dot(normal, V));
      vec3 Lv = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
      float rim = smoothstep(0.55, 0.95, fr) * (0.35 + 0.65 * saturate(dot(normal, Lv) * 0.5 + 0.6));
      reflectedLight.indirectDiffuse += uAmbCol * diffuseColor.rgb * (0.55 + uNight * 0.9);
      reflectedLight.directSpecular += (uSunCol * 0.9 + uAmbCol * 0.6) * rim * 0.55;
      if (uGlowA > 0.0) {
        float pulse = 0.75 + 0.25 * sin(uTime * 4.0 + vWPos.y * 0.8);
        float veins = smoothstep(0.55, 0.75, texture2D(uNoise, ${uv} * 2.0 + vec2(0.0, -uTime * 0.15)).r);
        float yel = smoothstep(0.25, 0.5, diffuseColor.r - diffuseColor.b) ; reflectedLight.directSpecular += uGlowC * uGlowA * (pow(max(fr, 1e-4), 3.0) * 3.2 + veins * 0.12 * uGlowPulse) * pulse + vec3(1.6, 1.1, 0.3) * yel * uGlowA * ${M?.v2 ? '0.0' : '1.5'} * pulse;
      }`,
    fEnd: 'outgoingLight = mix(outgoingLight, uFlashC, uFlashA);',
  });
}

export class Actor {
  constructor(name, scale = 1) {
    const M = MODELS[name]; this.name = name; this.M = M; M.users++; M.used = performance.now() / 1000;
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.model = SkeletonUtils.clone(M.scene); this.model.scale.setScalar(scale); this.body.add(this.model);
    this.scale = scale; this.height = M.size.y * scale; this.size = M.size.clone().multiplyScalar(scale);
    this.u = { uFlashC: { value: new THREE.Color(1, 1, 1) }, uFlashA: { value: 0 }, uGlowC: { value: new THREE.Color(1, 0.2, 0.1) }, uGlowA: { value: 0 }, uFade: { value: 1 }, uGlowPulse: { value: 1 }, uHue: { value: 0 } };
    this.meshes = []; this.bones = {};
    const cache = new Map();
    this.model.traverse(o => {
      if (o.isBone || o.type === 'Object3D' || o.type === 'Group') { if (!this.bones[o.name]) this.bones[o.name] = o; }
      if (o.isMesh) {
        if (!cache.has(o.material)) cache.set(o.material, charMaterial(o.material, this.u, M, name));
        o.material = cache.get(o.material); o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false; this.meshes.push(o);
      }
    });
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {}; this.cur = null; this.curName = ''; this.base = 'idle'; this.oneShot = null;
    this.mixer.addEventListener('finished', e => { if (this.oneShot && e.action === this.oneShot.action) { const cb = this.oneShot.cb, hold = this.oneShot.hold; this.oneShot = null; if (!hold) this.play(this.base, 0.2, 1, true); cb?.(); } });
    this.blob = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: getBlob(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const br = Math.max(this.size.x, Math.min(this.size.z, this.size.x * 1.6)) * 1.1; this.blob.scale.set(br, 1, br); this.blob.position.y = 0.06; this.blob.renderOrder = 2;
    this.root.add(this.blob);
    this.play('idle', 0); this.mixer.update(Math.random());
    this.flashT = 0;
  }
  has(n) { return !!this.M.clips[n]; }
  bone(...names) { for (const n of names) if (this.bones[n]) return this.bones[n]; return null; }
  action(n) {
    const clip = this.M.clips[n] || this.M.clips.idle;
    let a = this.actions[clip.uuid]; if (!a) a = this.actions[clip.uuid] = this.mixer.clipAction(clip);
    return a;
  }
  dur(n) { return (this.M.clips[n] || this.M.clips.idle).duration; }
  _to(n, fade, ts, loop) {
    const a = this.action(n); if (this.dead) return a;
    if (a === this.cur && loop) { a.timeScale = ts; this.curName = n; return a; }
    a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = true; a.timeScale = ts; a.enabled = true; a.setEffectiveWeight(1);
    if (this.cur && this.cur !== a && fade > 0) { a.crossFadeFrom(this.cur, fade, false); } else if (this.cur && this.cur !== a) this.cur.stop();
    a.play(); this.cur = a; this.curName = n; return a;
  }
  play(n, fade = 0.25, ts = 1, force = false) {
    this.base = n; this.baseTs = ts;
    if (this.oneShot && !force) return;
    if (force) this.oneShot = null;
    if (this.curName === n && !force && this.cur?.isRunning()) { this.cur.timeScale = ts; return; }
    this._to(n, fade, ts, true);
  }
  once(n, { fade = 0.12, ts = 1, dur = 0, hold = false, cb = null, start = 0 } = {}) {
    if (!this.has(n)) { cb?.(); return 0; }
    const d = this.dur(n); if (dur) ts = d / dur;
    const a = this._to(n, fade, ts, false); if (start) a.time = start * d;
    this.oneShot = { action: a, cb, hold, name: n }; return d / ts;
  }
  stopOnce() { if (this.oneShot) { this.oneShot = null; this._to(this.base, 0.2, this.baseTs || 1, true); } }
  flash(color = 0xffffff, amt = 0.8, t = 0.15) { this.u.uFlashC.value.set(color); this.flashA = amt; this.flashT = this.flashD = t; }
  setShiny(h) { this.u.uHue.value = h; }
  setGlow(color, a) { this.u.uGlowC.value.set(color); this.u.uGlowA.value = a; }
  bonePos(names, out) { const b = this.bone(...names); if (b) return b.getWorldPosition(out); return out.copy(this.root.position).setY(this.root.position.y + this.height * 0.6); }
  update(dt) {
    this.mixer.update(dt);
    if (this.flashT > 0) { this.flashT -= dt; this.u.uFlashA.value = Math.max(0, this.flashT / this.flashD) * this.flashA; }
    else if (!this.holdFlash) this.u.uFlashA.value = 0;
  }
  setShadow(on) { for (const m of this.meshes) m.castShadow = on; }
  dispose() { if (!this.dead) { this.M.users--; this.M.used = performance.now() / 1000; } this.dead = true; this.root.removeFromParent(); this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.model); for (const m of this.meshes) { m.material.dispose(); m.skeleton?.dispose(); } }
}

// Rotate a bone by a world-space axis angle, applied after the mixer.
const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _wq = new THREE.Quaternion();
export function rotateBoneWorld(bone, axis, angle) {
  if (!bone || !angle) return;
  bone.parent.getWorldQuaternion(_pq); bone.getWorldQuaternion(_wq);
  _q.setFromAxisAngle(axis, angle); _wq.premultiply(_q);
  bone.quaternion.copy(_pq.invert().multiply(_wq)); bone.updateMatrixWorld(true);
}

// Swing a bone so that the segment toward its child points along a world direction.
const _p0 = new THREE.Vector3(), _p1 = new THREE.Vector3();
export function aimBone(bone, child, dir, w = 1) {
  if (!bone || !child || w <= 0.001) return;
  bone.getWorldPosition(_p0); child.getWorldPosition(_p1); _p1.sub(_p0).normalize();
  _q.setFromUnitVectors(_p0.copy(_p1), dir); if (w < 1) _q.slerp(_id, 1 - w);
  bone.parent.getWorldQuaternion(_pq); bone.getWorldQuaternion(_wq);
  _wq.premultiply(_q); bone.quaternion.copy(_pq.invert().multiply(_wq)); bone.updateMatrixWorld(true);
}
const _id = new THREE.Quaternion();
