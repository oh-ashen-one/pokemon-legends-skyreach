// Spreads loading work across frames and prepares shaders, textures and buffers before they are first seen.
// Only active while the game runs in real time; scripted and capture sessions load exactly as before.
import * as THREE from 'three';
import { MODELS, setModelPacer, warmProxy, charVariants, loadModel, modelReady } from './models.js';
import { makeBall } from './ball.js';
import * as P4 from './props4.js';

const TEX = ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'alphaMap', 'aoMap', 'bumpMap', 'lightMap'];
const matsOf = o => Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
function texturesOf(m, out) {
  for (const k of TEX) { const t = m[k]; if (t?.isTexture) out.add(t); }
  const U = m.uniforms || m.userData?.u; if (U) for (const k in U) { const t = U[k]?.value; if (t?.isTexture) out.add(t); }
  return out;
}
const uploadable = t => !t.isRenderTargetTexture && !t.isDepthTexture && !t.isVideoTexture && !t.isFramebufferTexture && t.image && t.version > 0 && (t.image.complete !== false);

export class Warmer {
  constructor(g) {
    this.g = g; this.w = g.world; this.r = this.w.renderer;
    this.jobs = []; this.bg = []; this.parsing = 0; this.parseQ = []; this.pinned = new WeakSet(); this.nPinned = 0;
    this.stats = { models: 0, textures: 0, drawn: 0, pinned: 0, prefetched: 0, slices: 0 };
    this.enabled = g.params.get('warm') !== '0' && g.params.get('autoplay') !== '1';
    this.lastPump = 0; this.depth = new Set(); this.seen = new WeakSet(); this.done = new WeakSet(); this.cam = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    this.cam.position.set(0, 1, 6); this.cam.lookAt(0, 1, 0); this.cam.updateMatrixWorld();
    setModelPacer(this);
    this.dog = setInterval(() => this.watch(), 250);
  }
  active() { const g = this.g; return this.enabled && !g.manual && !g.demo && !g.lost && !this.external && g.mode !== 'loading' && !document.hidden; }
  // Behind a black screen there is nothing to stutter, so work can run in bigger slices.
  get hidden() { const g = this.g; return g.ui.fadeEl.style.opacity === '1' || !!g.x?.traveling; }

  // ---------------------------------------------------------------- scheduling
  // At most one model is decoded per frame.
  parse(fn) {
    if (!this.active()) return fn();
    return new Promise((res, rej) => { this.parseQ.push({ fn, res, rej, t: performance.now() }); });
  }
  runParse() { const p = this.parseQ.shift(); if (!p) return; this.parsing++; Promise.resolve().then(p.fn).then(p.res, p.rej).finally(() => { this.parsing--; }); }
  // Resolves inside a later frame's loading budget.
  slot() { return this.active() ? this.add((function* () {})()) : Promise.resolve(); }
  add(gen, bg = false) { return new Promise(res => (bg ? this.bg : this.jobs).push({ gen, res, t: performance.now(), wait: null })); }
  warm(name, M) { return this.add(this.model(name, M)); }
  // Runs one step. Returns false when the job is finished.
  step(J) {
    if (J.wait) { if (!J.wait() && performance.now() - J.wt < 1500) return true; J.wait = null; }
    let r; try { r = J.gen.next(); } catch (e) { console.warn('warm-up step failed', e); r = { done: true }; }
    if (r.done) { J.res(); return false; }
    if (typeof r.value === 'function') { J.wait = r.value; J.wt = performance.now(); }
    return true;
  }
  pump() {
    const t0 = performance.now(); this.lastPump = t0; this.pin();
    const hidden = this.hidden, backlog = this.jobs.length + this.parseQ.length;
    if (this.parseQ.length && (this.parsing < (hidden ? 4 : 1))) { this.runParse(); if (hidden) this.runParse(); }
    const budget = hidden ? 24 : backlog > 8 ? 5 : backlog > 3 ? 3.5 : 2.5;
    let n = 0;
    for (const Q of [this.jobs, this.bg]) {
      let i = 0;
      while (i < Q.length && (n === 0 || performance.now() - t0 < budget)) {
        const J = Q[i]; if (J.wait && !J.wait() && performance.now() - J.wt < 1500) { i++; continue; }
        n++; if (!this.step(J)) Q.splice(i, 1);
        if (Q === this.bg && performance.now() - t0 > budget * 0.6) break;
      }
      if (this.jobs.length && Q === this.jobs) break; // foreground work goes first
    }
    if (n) this.stats.slices++;
  }
  // Never strand a load when frames stop arriving.
  watch() {
    if (!this.jobs.length && !this.parseQ.length) return;
    const now = performance.now();
    if (!this.active() || now - this.lastPump > 600) { while (this.parseQ.length) this.runParse(); for (const J of this.jobs.splice(0)) { try { J.gen.return(); } catch {} J.res(); } return; }
    // A model someone has waited on for too long is released as it is.
    for (let i = this.jobs.length - 1; i >= 0; i--) if (now - this.jobs[i].t > 2500) { const J = this.jobs.splice(i, 1)[0]; try { J.gen.return(); } catch {} J.res(); }
  }

  // Keeps compiled programs alive after their last user is disposed, so they are never rebuilt mid-game.
  pin() {
    const L = this.r.info.programs; if (!L || this.nPinned > 600) return;
    for (let i = 0; i < L.length; i++) { const p = L[i]; if (!this.pinned.has(p)) { this.pinned.add(p); p.usedTimes++; this.stats.pinned = ++this.nPinned; } }
  }

  // ---------------------------------------------------------------- GPU preparation
  target(fx) {
    const P = this.w.post, src = fx ? P.compRT : P.sceneRT, k = fx ? 'rtF' : 'rtS';
    if (this[k] && this[k].samples !== src.samples) { this[k].dispose(); this[k] = null; }
    return this[k] ||= new THREE.WebGLRenderTarget(8, 8, { type: src.texture.type, samples: src.samples, depthBuffer: true });
  }
  lights() { const out = []; for (const o of this.w.scene.children) if (o.isLight && o.visible) out.push(o); return out; }
  // Swaps in a short child list so only the given objects are visited, under the scene's real lighting.
  within(fx, objs, fn) {
    const S = fx ? this.w.fxScene : this.w.scene, r = this.r, kids = S.children, prev = r.getRenderTarget(), ac = r.autoClear, mu = S.matrixWorldAutoUpdate, su = r.shadowMap.autoUpdate;
    S.children = fx ? objs : [...this.lights(), ...objs]; S.matrixWorldAutoUpdate = false;
    try { r.setRenderTarget(this.target(fx)); return fn(S); }
    finally { S.children = kids; S.matrixWorldAutoUpdate = mu; r.autoClear = ac; r.shadowMap.autoUpdate = su; r.setRenderTarget(prev); }
  }
  compile(objs, fx = false) {
    const r = this.r, progs = [];
    this.within(fx, objs, S => { for (const m of r.compile(S, this.cam)) { const P = r.properties.get(m).programs; if (P) for (const p of P.values()) progs.push(p); } });
    this.pin(); return () => progs.every(p => p.isReady());
  }
  // Draws a single triangle of each object: uploads buffers and builds the GPU pipeline state.
  draw(objs, fx = false, shadow = false) {
    const r = this.r, saved = [];
    for (const o of objs) {
      const G = o.geometry; saved.push([o, o.visible, o.frustumCulled, G.drawRange.start, G.drawRange.count, o.count, G.instanceCount]);
      o.visible = true; o.frustumCulled = false; G.setDrawRange(G.drawRange.start, Math.min(G.drawRange.count, 3));
      if (o.isInstancedMesh && !o.count) o.count = 1; if (G.isInstancedBufferGeometry && !G.instanceCount) G.instanceCount = 1;
    }
    const sh = this.w.sky.sun.shadow, cast = shadow && !fx && !this.w.sky.shadowOff && sh.autoUpdate, map = sh.map, size = sh.mapSize.x;
    // Shadow programs are built against a scratch map so the live one stays intact.
    if (cast) { sh.map = this.smap || null; sh.mapSize.set(64, 64); }
    try { this.within(fx, objs, S => { r.autoClear = false; r.shadowMap.autoUpdate = cast; r.render(S, this.cam); }); }
    finally { if (cast) { this.smap = sh.map; sh.map = map; sh.mapSize.set(size, size); } for (let i = saved.length - 1; i >= 0; i--) { const [o, v, f, s, c, n, ic] = saved[i], G = o.geometry; o.visible = v; o.frustumCulled = f; G.setDrawRange(s, c); if (o.isInstancedMesh) o.count = n; if (G.isInstancedBufferGeometry) G.instanceCount = ic; } }
    this.stats.drawn += objs.length; this.pin();
  }
  // One shadow draw per distinct depth-shader variant.
  drawDepth(objs) {
    if (this.w.sky.shadowOff) return;
    for (const o of objs) { const m = o.material, k = [m.side, !!m.map, m.alphaTest > 0, !!o.geometry.attributes.uv].join(); if (this.depth.has(k)) continue; this.depth.add(k); this.draw([o], false, true); }
  }
  upload(t) { if (!uploadable(t) || this.r.properties.get(t).__webglTexture) return false; this.r.initTexture(t); this.stats.textures++; return true; }

  *model(name, M, bg = false) {
    if (M.warm) return;
    const X = warmProxy(M, name); let ok = false;
    try {
      yield;
      const tex = new Set(); for (const m of X.mats) texturesOf(m, tex);
      const ready = this.compile(X.meshes); if (!ready()) yield ready;
      const gone = () => bg && MODELS[name] !== M; // unloaded meanwhile
      for (const t of tex) { if (gone()) return; if (this.upload(t)) yield; }
      if (gone()) return;
      X.root.updateMatrixWorld(true);
      // one shadow draw per distinct depth variant
      this.draw(X.meshes); this.drawDepth(X.meshes);
      M.warm = ok = true; M.spare = X; this.stats.models++;
    } finally { if (!ok) X.drop(); }
  }

  // Everything already in the world, including what is hidden or out of view.
  *objects(list, fx, shadow = true) {
    const fresh = list.filter(o => !this.done.has(o)); if (!fresh.length) return;
    for (let i = 0; i < fresh.length; i += 12) {
      const part = fresh.slice(i, i + 12).filter(o => o.geometry && o.material);
      const tex = new Set(); for (const o of part) for (const m of matsOf(o)) texturesOf(m, tex);
      const ready = this.compile(part, fx); if (!ready()) yield ready; else yield;
      for (const t of tex) if (this.upload(t)) yield;
      this.draw(part, fx, shadow && part.some(o => o.castShadow)); for (const o of part) this.done.add(o); yield;
    }
  }
  collect(root, out = []) { root.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material && o.geometry && !o.isSkinnedMesh) out.push(o); }); return out; }

  *world() {
    const g = this.g, w = this.w, P = w.post;
    // character shader variants on a borrowed rig
    const M = Object.values(MODELS).find(m => m.v2) || Object.values(MODELS)[0];
    if (M) {
      const X = warmProxy(M, 'warm'), one = X.meshes.find(o => o.isSkinnedMesh && o.geometry.attributes.uv);
      if (one) {
        const keep = this.keep = charVariants();
        for (const m of keep) { one.material = m; const ready = this.compile([one]); yield ready; this.draw([one]); this.drawDepth([one]); yield; }
      }
      X.drop();
    }
    // post-processing variants that normally compile mid-fight
    { const q = P.quad, prev = this.r.getRenderTarget(); q.material = P.distortMat(); this.r.setRenderTarget(null); this.r.compile(q._mesh, this.cam); this.r.setRenderTarget(prev); this.pin(); yield; }
    yield* this.objects(this.collect(w.fxScene), true, false);
    // props and markers created on demand
    const extra = new THREE.Group(), fx = new THREE.Group();
    const tryAdd = (grp, f) => { try { grp.add(f()); } catch {} };
    tryAdd(extra, () => { const b = makeBall('great'); b.userData.open(0.5); return b; });
    for (const k of ['chest', 'bush', 'bell', 'ward']) tryAdd(extra, () => P4.prop(k));
    tryAdd(extra, () => P4.gate()); tryAdd(extra, () => P4.beacon(0xffc040)); tryAdd(extra, () => P4.groundRing(0xffc040, 2));
    tryAdd(fx, () => P4.cone(4, 0.5)); tryAdd(fx, () => P4.wall(0xffc040, 4, 4)); tryAdd(fx, () => P4.beacon(0xffc040)); tryAdd(fx, () => P4.groundRing(0xffc040, 2)); tryAdd(fx, () => P4.gem(0xffc040));
    tryAdd(extra, () => { const grp = new THREE.Group(); // berry bushes and glow pickups from adventure.js
      grp.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ flatShading: true })), new THREE.Mesh(new THREE.OctahedronGeometry(0.5), new THREE.MeshBasicMaterial()),
        new THREE.Mesh(new THREE.RingGeometry(1, 2, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))); return grp; });
    tryAdd(fx, () => new THREE.Mesh(new THREE.OctahedronGeometry(0.5), new THREE.MeshBasicMaterial()));
    tryAdd(fx, () => new THREE.Mesh(new THREE.RingGeometry(1, 2, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
    this.extra = [extra, fx];
    yield* this.objects(this.collect(extra), false); yield* this.objects(this.collect(fx), true, false);
    for (const k of ['poke', 'ultra', 'dusk', 'net', 'quick', 'master']) { const t = new Set(); for (const o of this.collect(makeBall(k))) texturesOf(o.material, t); for (const x of t) if (this.upload(x)) yield; }
    // scenery, nearest first
    const c = w.camera.position, v = new THREE.Vector3(), all = this.collect(w.scene);
    const dist = o => { const G = o.geometry; if (!G.boundingSphere) G.computeBoundingSphere(); return v.copy(G.boundingSphere.center).applyMatrix4(o.matrixWorld).distanceTo(c); };
    const order = all.map(o => [dist(o), o]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
    for (const o of w.scene.children) this.seen.add(o);
    yield* this.objects(order, false);
    const lib = []; for (const k in g.props.lm?.src || {}) this.collect(g.props.lm.src[k], lib);
    yield* this.objects(lib, false);
    this.stats.world = true;
  }
  start() { if (this.enabled && !this.started) { this.started = true; this.add(this.world(), true); } }

  // Structures streamed in later (towns, arenas) are prepared while still far away.
  scan() {
    if (!this.started || !this.active()) return;
    const list = [];
    for (const o of this.w.scene.children) { if (this.seen.has(o)) continue; this.seen.add(o); if (o.isGroup && !o.isLight) { let skinned = false; o.traverse(q => { if (q.isSkinnedMesh) skinned = true; }); if (!skinned) this.collect(o, list); } }
    if (list.length) this.add(this.objects(list, false), true);
  }

  // Fetch models the player is about to need, one at a time.
  prefetch() {
    const g = this.g; if (!this.active() || g.mode !== 'play' || g.deferring || g.battle || this.fetching || this.jobs.length || this.parseQ.length) return;
    // Party members loaded during start-up get the same preparation.
    for (const m of g.party) { const M = MODELS[m.id]; if (M && !M.warm && !M.users && !M.queued) { M.queued = true; this.add(this.model(m.id, M, true), true); return; } }
    const id = this.wanted(); if (!id) return;
    this.fetching = true; (this.tried ||= new Set()).add(id); this.stats.prefetched++;
    loadModel(id).catch(() => {}).finally(() => { this.fetching = false; });
  }
  wanted() {
    const g = this.g, ok = id => id && !modelReady(id) && !this.tried?.has(id), P = g.player.pos;
    for (const m of g.party) if (ok(m.id)) return m.id;
    const A = g.adv; if (!A?.on || !A.s) return null;
    let best = null, bd = 230;
    for (const n of A.npcs) { const d = Math.hypot(n.pos.x - P.x, n.pos.z - P.z); if (d < bd && ok(n.key) && A.present(n)) { bd = d; best = n.key; } }
    return best;
  }
}
