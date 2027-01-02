// Signature mechanics for every boss. Each one tells the player what to do and exposes
// goal() (where to stand) and danger(x, z) so playtest bots can respond the same way a player would.
import * as THREE from 'three';
import { MOVES } from './data.js';
import { U, clamp, rr, rand, lerp, damp, smooth, easeOut } from './util.js';
import { Creature, groundY } from './creature.js';
import { L, ARENA_R } from './terrain.js';
import { SPR, pal, PAL } from './vfx.js';
import { beamFx, strikeFx } from './movefx.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const d2 = (a, x, z) => Math.hypot(a.x - x, a.z - z);

// ---------------------------------------------------------------- shared visuals
const VS = `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=cameraPosition-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const GEO = { disc: new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), ring: new THREE.RingGeometry(0.86, 1, 64).rotateX(-Math.PI / 2), ball: new THREE.IcosahedronGeometry(1, 2), gem: new THREE.OctahedronGeometry(1, 0), col: new THREE.CylinderGeometry(1, 1, 1, 32, 1, true).translate(0, 0.5, 0), rock: new THREE.DodecahedronGeometry(1, 0), spike: new THREE.ConeGeometry(0.4, 2, 6).rotateX(Math.PI), strip: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5) };
function poolMat(a, b, kind = 0) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uNoise: U.uNoise, cA: { value: new THREE.Color(a) }, cB: { value: new THREE.Color(b) }, uA: { value: 0 }, uK: { value: kind } }, vertexShader: VS,
    fragmentShader: `varying vec2 vUv; uniform float uTime,uA,uK; uniform vec3 cA,cB; uniform sampler2D uNoise;
    void main(){ vec2 q=vUv*2.-1.; float r=length(q); float n=texture2D(uNoise,q*.7+vec2(uTime*.05,uTime*.03)).r; float n2=texture2D(uNoise,q*1.6-vec2(uTime*.04,0.)).g;
      float edge=smoothstep(1.,.9,r+(n-.5)*.12); float rim=smoothstep(.78,.93,r)*edge;
      vec3 c; float al;
      if(uK<.5){ float v=smoothstep(.35,.7,n*.7+n2*.5); c=mix(cA*1.5+cB*.25,cB*1.5,v)+cB*rim; al=.92; }
      else { float pulse=.5+.5*sin(r*14.-uTime*4.); c=cB*(1.+rim*1.3+pulse*.3); al=.2+rim*.65+pulse*.1; }
      gl_FragColor=vec4(c,al*edge*uA); }` });
}
function glowMat(c, k = 2.5, o = 1) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), transparent: o < 1, opacity: o, depthWrite: o >= 1, blending: o < 1 ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide }); }
function colMat(c) { return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(c) }, uA: { value: 1 }, uTime: U.uTime }, vertexShader: VS, fragmentShader: `varying vec2 vUv; uniform vec3 c; uniform float uA,uTime; void main(){ float v=1.-vUv.y; float s=.7+.3*sin(vUv.x*40.+uTime*3.); gl_FragColor=vec4(c*v*v*s*uA*.5,1.); }` }); }

class Mech {
  constructor(b, cx) {
    this.b = b; this.cx = cx; this.g = b.g; this.fx = b.g.vfx; this.e = b.enemy;
    const A = b.alpha; this.A = A ? { x: A.x, z: A.z, y: A.y, r: A.r } : { x: L.summit.x, z: L.summit.z, y: L.summit.y + 0.06, r: ARENA_R - 4 };
    this.objs = []; this.t = 0; this.cd = 6; this.state = 'idle'; this.st = 0; this.count = 0; this.done = 0; this.hint = ''; this.exposeT = 0; this.timers = []; this.zones = [];
  }
  get P() { return this.g.player.pos; }
  add(geo, mat, x, y, z, s = 1) { const m = new THREE.Mesh(GEO[geo] || geo, mat); m.position.set(x, y, z); m.scale.setScalar(s); m.renderOrder = 14; m.frustumCulled = false; this.g.world.fxScene.add(m); this.objs.push(m); return m; }
  drop(m) { if (!m) return; m.removeFromParent(); m.material.dispose(); const i = this.objs.indexOf(m); if (i >= 0) this.objs.splice(i, 1); }
  later(t, fn) { this.timers.push({ t, fn }); }
  go(s) { this.state = s; this.st = 0; }
  say(t, d = 2.6) { this.g.ui.say(t, d); }
  // a point inside the arena, some distance from the player
  spot(minD = 8, maxD = 16, from = this.P, avoid = []) {
    let best = null, bs = -1;
    for (let i = 0; i < 24; i++) { const a = rr(0, 6.283), r = Math.sqrt(rand()) * (this.A.r - 3); const x = this.A.x + Math.cos(a) * r, z = this.A.z + Math.sin(a) * r; const d = d2(from, x, z);
      let s = d < minD ? d - minD : d > maxD ? maxD - d : rand(); for (const o of avoid) s -= Math.max(0, 9 - d2(o, x, z)) * 3; if (s > bs || !best) { bs = s; best = V(x, this.A.y, z); } }
    return best;
  }
  inside(p, pad = 2) { const dx = p.x - this.A.x, dz = p.z - this.A.z, d = Math.hypot(dx, dz), r = this.A.r - pad; if (d > r) { p.x = this.A.x + dx / d * r; p.z = this.A.z + dz / d * r; } return p; }
  hurt(frac, m = MOVES.tackle, chip = false) {
    const a = this.b.ally; if (!a || a.mon.hp <= 0 || this.b.over) return;
    if (chip) { let d = Math.max(1, Math.round(a.mon.maxHp * frac * (this.cx.D?.dmg || 1))); if (this.g.godMode) d = Math.min(d, Math.max(0, a.mon.hp - Math.ceil(a.mon.maxHp * 0.35))); if (d <= 0) return; a.mon.hp = Math.max(0, a.mon.hp - d); this.g.popup(a, String(d), 'weak'); a.actor.flash(0xff4020, 0.4, 0.2); if (a.mon.hp <= 0) this.b.faint(a); return; }
    this.b.damage(this.e, a, m, frac);
  }
  blast(p, r, delay, pk, m, frac = 0.6, kind = 'pillar') {
    p = p.clone(); p.y = this.A.y; this.fx.telegraph(p, r, delay); this.cx.threat(delay, p, r); const z = { x: p.x, z: p.z, r, t: delay }; this.zones.push(z);
    this.later(delay, () => { const fx = this.fx;
      if (kind === 'spikes') fx.spikes(p, pk, 8, r * 0.8, 5, { glowK: 1.3, dur: 1.3 }); else if (kind === 'orb') { fx.shellFx(p.clone().setY(p.y + 1), pk, 0.5, r * 1.4, 0.5, 2); fx.ringFx(p, pk, r * 1.6, 0.6, 2); } else fx.pillar(p, pk, r * 0.8, 34, 0.8, 1.8);
      fx.impact(p.clone().setY(p.y + 1), pk, 1.6, p); this.g.audio.sfx(m.type, { volume: 0.35 }); this.g.shake(0.2);
      if (this.b.ally && d2(this.P, p.x, p.z) < r + 0.3) { this.hurt(frac, m); this.g.ui.damageFlash(0.5); } });
  }
  orb(p, c, pk) { // collectible beacon
    const o = { x: p.x, z: p.z, p: p.clone(), pk, core: this.add('gem', glowMat(c, 3), p.x, p.y + 1.6, p.z, 0.8), col: this.add('col', colMat(c), p.x, p.y, p.z), ring: this.add('disc', poolMat(c, c, 1), p.x, p.y + 0.25, p.z, 2.6) };
    o.core.scale.set(0.7, 1.1, 0.7); o.col.scale.set(0.6, 14, 0.6); o.ring.material.uniforms.uA.value = 1; return o;
  }
  orbTick(o, dt) { o.core.rotation.y += dt * 3; o.core.position.y = o.p.y + 1.7 + Math.sin(this.t * 3 + o.x) * 0.25; if (rand() < dt * 14) this.fx.P(this.fx.add, o.p, { ox: rr(-1, 1), oz: rr(-1, 1), oy: rr(0.5, 2.5), vy: 2, c0: pal(o.pk)[2], c1: pal(o.pk)[1], k: 3, s0: 0.5, s1: 0, life: 0.8, spr: SPR.star }); return d2(this.P, o.x, o.z) < 2.8; }
  orbDrop(o, pop) { if (pop) { this.fx.burst(o.core.position, o.pk, 40, { speed: 10, spr: SPR.star, stretch: 0, size: 0.6, life: 0.8 }); this.fx.ringFx(o.p, o.pk, 7, 0.6, 2); this.g.audio.sfx('caught', { volume: 0.5 }); } this.drop(o.core); this.drop(o.col); this.drop(o.ring); }
  nearest(list) { let best = null, bd = 1e9; for (const o of list) { const d = d2(this.P, o.x, o.z); if (d < bd) { bd = d; best = o; } } return best; }
  expose(t, msg) { this.exposeT = t; this.done++; this.e.busy = Math.max(this.e.busy, Math.min(t, 3.5)); this.e.once('hit2', { dur: 1.2 }); this.fx.shellFx(this.e.center, 'gold', 2, 12, 0.7, 2); this.fx.shockwave(this.e.center, 1); this.g.audio.sfx('hitSuper'); this.say(msg || `${this.e.sp.name} is exposed! Attack now!`); }
  taken() { return this.exposeT > 0 ? 1.6 : 1; }
  dealt() { return 1; }
  goal() { return null; }
  danger(x, z) { return this.zones.some(o => d2(o, x, z) < o.r + 1); }
  update(dt) {
    this.t += dt; this.st += dt; this.exposeT -= dt;
    for (let i = this.timers.length - 1; i >= 0; i--) { const T = this.timers[i]; T.t -= dt; if (T.t <= 0) { this.timers.splice(i, 1); T.fn(); } }
    if (this.zones.length) { for (const z of this.zones) z.t -= dt; this.zones = this.zones.filter(z => z.t > 0); }
    if (this.g.passive && !this.force) return;
    if (this.state === 'idle') { this.hint = this.exposeT > 0 ? `${this.e.sp.name} is exposed! Deal extra damage!` : ''; this.cd -= dt; if (this.cd <= 0 && this.b.ally) { this.count++; this.start(); } }
    else this.tick(dt);
    this.always?.(dt);
  }
  rest(t = 12) { this.go('idle'); this.cd = t * [1, 1, 0.85, 0.7][this.b.phase] * (this.cx.pace || 1); this.hint = ''; }
  end() { for (const m of [...this.objs]) this.drop(m); this.timers = []; this.cleanup?.(); const f = this.g.world.post.fx; f.distort = 0; f.tint.setRGB(1, 1, 1); this.g.player.slowMul = 1; this.b.hold = false; }
}

// Groudon: lava floods the arena and leaves only a few safe islands.
class Lava extends Mech {
  name = 'Molten Flood';
  start() {
    this.go('warn'); this.safe = []; const n = this.b.phase === 3 ? 2 : 3;
    for (let i = 0; i < n; i++) { const p = this.spot(i ? 6 : 7, i ? 30 : 12, this.P, this.safe); const m = this.add('disc', poolMat(0x40c0ff, 0x60e0ff, 1), p.x, p.y + 0.45, p.z, 4.2); m.renderOrder = 16; const c = this.add('col', colMat(0x40c0ff), p.x, p.y, p.z); c.scale.set(4, 3, 4); c.material.uniforms.uA.value = 0.5; this.safe.push({ x: p.x, z: p.z, r: 4.2, m, c }); }
    this.lava = this.add('disc', poolMat(0x300800, 0xff5a10, 0), this.A.x, this.A.y + 0.3, this.A.z, this.A.r + 5); this.lava.renderOrder = 13;
    this.fx.telegraph(V(this.A.x, this.A.y, this.A.z), this.A.r + 3, 3.2); this.say('Groudon is flooding the arena with lava! Get to safe ground!'); this.g.audio.sfx('fire'); this.g.shake(0.6); this.e.once('roar', { dur: 1.5 }); this.e.busy = 1.5; this.burnT = 0; this.burned = 0;
  }
  inSafe(x, z, pad = 0) { return this.safe?.some(s => d2(s, x, z) < s.r + pad); }
  danger(x, z) { return (this.state !== 'idle' && !this.inSafe(x, z, -0.8)) || super.danger(x, z); }
  goal() { return this.state !== 'idle' ? this.nearest(this.safe) : null; }
  tick(dt) {
    const on = this.state === 'flood'; const k = on ? Math.min(1, this.st * 2) * Math.min(1, (7 - this.st) * 2) : 0;
    this.lava.material.uniforms.uA.value = k; for (const s of this.safe) s.m.material.uniforms.uA.value = Math.min(1, this.st * 3 + (on ? 1 : 0));
    if (!on) { this.hint = `Lava incoming! Stand on the blue safe ground (${Math.ceil(3.2 - this.st)})`; if (this.st > 3.2) { this.go('flood'); this.g.audio.sfx('explosion', { volume: 0.6 }); this.g.shake(0.7); } return; }
    this.hint = this.inSafe(this.P.x, this.P.z) ? 'Hold your ground until the lava cools' : 'You’re standing in lava! Move to safe ground!';
    if (rand() < 0.8) { const a = rr(0, 6.28), r = rr(0, this.A.r); this.fx.P(this.fx.add, V(this.A.x + Math.cos(a) * r, this.A.y + 0.4, this.A.z + Math.sin(a) * r), { vy: rr(2, 5), c0: pal('fire')[2], c1: pal('fire')[0], k: 3, s0: 0.8, s1: 0, life: 0.9, spr: SPR.flame, rot: 0 }); }
    this.burnT -= dt; if (this.burnT <= 0) { this.burnT = 0.7; if (!this.inSafe(this.P.x, this.P.z, 0.3)) { this.burned++; this.hurt(0.05, null, true); this.g.ui.damageFlash(0.4); } }
    if (this.st > 7) { for (const s of this.safe) { this.drop(s.m); this.drop(s.c); } this.drop(this.lava); this.safe = []; if (this.burned < 3) this.expose(5, 'Groudon is winded after the eruption! Attack now!'); else this.done++; this.rest(13); }
  }
}

// Giratina: drags the fight into the Distortion World until its anchors are broken.
class Distort extends Mech {
  name = 'Distortion World'; amt = 0;
  start() {
    this.go('warp'); this.anchors = []; this.rocks = [];
    for (let i = 0; i < 3; i++) this.anchors.push(this.orb(this.spot(8, 18, this.P, this.anchors), 0x50ffd0, 'aurora'));
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, r = rr(14, 30); const m = this.add(i % 2 ? 'spike' : 'rock', glowMat(i % 3 ? 0x3a1060 : 0x10a090, 1.2), this.A.x + Math.cos(a) * r, this.A.y + rr(8, 26), this.A.z + Math.sin(a) * r, rr(1.5, 4)); m.userData = { a, r, y: m.position.y }; this.rocks.push(m); }
    this.say('Giratina dragged you into the Distortion World! Shatter its three anchors!'); this.g.audio.sfx('ghost'); this.fx.flashScreen(0.5, 0x6020c0); this.fx.shockwave(this.e.center, 1.5); this.zapT = 2;
  }
  taken(m) { return this.state === 'warp' ? 0.35 : super.taken(m); }
  goal() { return this.state === 'warp' ? this.nearest(this.anchors) : null; }
  always(dt) { this.amt = damp(this.amt, this.state === 'warp' ? 1 : 0, 2.5, dt); this.g.world.post.fx.distort = this.amt < 0.01 ? 0 : this.amt; }
  tick(dt) {
    this.hint = `Distortion World: shatter the anchors (${3 - this.anchors.length}/3)`;
    for (const m of this.rocks) { const u = m.userData; u.a += dt * 0.15; m.position.set(this.A.x + Math.cos(u.a) * u.r, u.y + Math.sin(this.t + u.r) * 1.5, this.A.z + Math.sin(u.a) * u.r); m.rotation.y += dt * 0.5; }
    for (let i = this.anchors.length - 1; i >= 0; i--) if (this.orbTick(this.anchors[i], dt)) { this.orbDrop(this.anchors[i], true); this.anchors.splice(i, 1); }
    this.zapT -= dt; if (this.zapT <= 0) { this.zapT = 2.6; this.blast(this.P, 3.5, 1.4, 'ghost', MOVES.hex, 0.45, 'orb'); }
    if (!this.anchors.length || this.st > 22) { const ok = !this.anchors.length; for (const o of this.anchors) this.orbDrop(o); for (const m of this.rocks) this.drop(m); this.anchors = []; this.fx.flashScreen(0.2, 0xffffff);
      if (ok) this.expose(6, 'The Distortion World collapses! Giratina is exposed!'); else { this.say('Giratina unleashes the rift’s power!'); this.blast(this.P, 6, 1.3, 'ghost', MOVES.shadowForce, 1.0); } this.rest(14); }
  }
}

// Mewtwo: splits into decoys. Only the real one has a golden glint.
class Decoys extends Mech {
  name = 'Mirage Split';
  start() {
    this.go('split'); this.list = []; const n = this.b.phase === 3 ? 4 : 3; const real = Math.floor(rand() * n);
    // Keep the player between two illusions, so none appears on top of them and sets itself off.
    const a0 = Math.atan2(this.P.z - this.A.z, this.P.x - this.A.x) + Math.PI / n + rr(-0.25, 0.25);
    this.fx.burst(this.e.center, 'psychic', 50, { speed: 14, spr: SPR.star, stretch: 0, size: 0.7 }); this.fx.flashScreen(0.35, 0xff80d0); this.g.audio.sfx('psychic');
    for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283, x = this.A.x + Math.cos(a) * 11, z = this.A.z + Math.sin(a) * 11; let c = this.e;
      if (i === real) { c.pos.x = x; c.pos.z = z; c.lunge = null; c.sync(0); } else { c = new Creature(this.g, 'mewtwo', { ...this.e.mon }, x, z, this.e.scaleMul); c.alt = this.e.alt; c.actor.setGlow(0xc070ff, 0.6); c.play('battle', 0); c.sync(0); }
      const ring = this.add('disc', poolMat(0xc070ff, 0xd080ff, 1), x, this.A.y + 0.3, z, 3.4); ring.material.uniforms.uA.value = 1;
      let glint = null; if (i === real) { glint = this.add('gem', glowMat(0xffc020, 3), x, this.A.y + c.height + 2.6, z, 0.6); }
      this.list.push({ x, z, c, real: i === real, ring, glint }); this.fx.pillar(V(x, this.A.y, z), 'psychic', 2.5, 16, 0.7, 1.5); }
    this.b.hold = true; this.e.actor.setGlow(0xc070ff, 0.6); this.zapT = 2.5; this.say('Mewtwo split into illusions! Find the real one. Look for the golden glint!');
  }
  taken(m) { return this.state === 'split' ? 0.15 : super.taken(m); }
  goal() { return this.state === 'split' ? this.list.find(o => o.real) : null; }
  clear() { for (const o of this.list || []) { this.drop(o.ring); this.drop(o.glint); if (!o.real) { this.fx.burst(o.c.center, 'psychic', 30, { speed: 10, spr: SPR.star, stretch: 0, size: 0.6 }); o.c.remove(); } } this.list = []; this.b.hold = false; this.e.actor.setGlow(0xc070ff, 0.5); }
  cleanup() { for (const o of this.list || []) if (!o.real) o.c.remove(); this.list = []; }
  tick(dt) {
    this.hint = 'Find the real Mewtwo! The true one gives off a golden glint'; this.e.busy = 1;
    for (let i = this.list.length - 1; i >= 0; i--) { const o = this.list[i]; o.c.faceTo(this.P.x, this.P.z, 4, dt); o.c.sync(dt); if (!o.real) o.c.actor.update(dt);
      else { o.glint.rotation.y += dt * 4; o.glint.scale.setScalar(0.45 + Math.sin(this.t * 6) * 0.2); } if (o.real && rand() < dt * 16) this.fx.P(this.fx.add, o.c.pos, { ox: rr(-1.5, 1.5), oy: rr(1, o.c.height), oz: rr(-1.5, 1.5), vy: 1, c0: pal('gold')[2], c1: pal('gold')[1], k: 5, s0: 1.1, s1: 0, life: 0.7, spr: SPR.star });
      if (this.st > 0.8 && d2(this.P, o.x, o.z) < 3.6) {
        if (o.real) { this.clear(); this.expose(6, 'You saw through the illusion! Mewtwo is exposed!'); return this.rest(14); }
        this.fx.shellFx(o.c.center, 'psychic', 1, 8, 0.5, 2); this.g.audio.sfx('psychic'); this.say('It was a decoy!'); this.hurt(0.6, MOVES.psychic); o.c.remove(); this.drop(o.ring); this.list.splice(i, 1);
      } }
    this.zapT -= dt; if (this.zapT <= 0) { this.zapT = 3; this.blast(this.P, 3.4, 1.4, 'psychic', MOVES.psyshock, 0.4, 'orb'); }
    if (this.st > 18) { this.clear(); this.blast(this.P, 6, 1.3, 'psychic', MOVES.psystrike, 1.0, 'orb'); this.rest(13); }
  }
}

// Articuno: a whiteout that freezes anyone outside the warm updrafts.
class Whiteout extends Mech {
  name = 'Absolute Zero'; chill = 0;
  start() {
    this.go('warn'); this.warm = []; for (let i = 0; i < 2; i++) { const p = this.spot(i ? 8 : 7, i ? 30 : 12, this.P, this.warm); const m = this.add('disc', poolMat(0xff9030, 0xffb040, 1), p.x, p.y + 0.3, p.z, 4.5); const c = this.add('col', colMat(0xff9030), p.x, p.y, p.z); c.scale.set(4.2, 4, 4.2); c.material.uniforms.uA.value = 0.5; this.warm.push({ x: p.x, z: p.z, r: 4.5, m, c, p }); }
    this.say('Articuno is summoning a whiteout! Shelter in a warm updraft!'); this.g.audio.sfx('ice'); this.e.once('roar', { dur: 1.5 }); this.e.busy = 1.5; this.chill = 0; this.froze = false;
  }
  inWarm(x, z, pad = 0) { return this.warm?.some(s => d2(s, x, z) < s.r + pad); }
  goal() { return this.state !== 'idle' ? this.nearest(this.warm) : null; }
  danger(x, z) { return (this.state === 'storm' && !this.inWarm(x, z, -0.8)) || super.danger(x, z); }
  tick(dt) {
    for (const w of this.warm) { w.m.material.uniforms.uA.value = 1; if (rand() < 0.5) this.fx.P(this.fx.add, w.p, { ox: rr(-3, 3), oz: rr(-3, 3), vy: rr(3, 6), c0: pal('fire')[2], c1: pal('fire')[0], k: 3, s0: 0.6, s1: 0, life: 1.2 }); }
    if (this.state === 'warn') { this.hint = `Whiteout incoming! Reach a warm updraft (${Math.ceil(3 - this.st)})`; if (this.st > 3) { this.go('storm'); this.g.audio.sfx('ice', { rate: 0.7 }); } return; }
    const warm = this.inWarm(this.P.x, this.P.z); this.chill = clamp(this.chill + (warm ? -0.5 : 0.3) * dt);
    this.g.world.post.fx.tint.setRGB(1 - this.chill * 0.35, 1 - this.chill * 0.1, 1 + this.chill * 0.3); this.g.player.slowMul = 1 - this.chill * 0.4;
    for (let i = 0; i < 6; i++) this.fx.P(this.fx.add, this.P, { ox: rr(-20, 10), oy: rr(0, 10), oz: rr(-15, 15), vx: 22, vy: -3, vz: 6, c0: pal('ice')[2], c1: pal('ice')[1], k: 1.5, s0: 0.35, s1: 0.2, life: 1.2, spr: SPR.flake });
    if (rand() < 0.3) this.fx.smoke(V(this.P.x + rr(-12, 12), this.A.y + 1, this.P.z + rr(-12, 12)), 1, { color: 0xe0f0ff, size: 6, speed: 8, life: 1.5, a: 0.3 });
    this.hint = warm ? 'Stay warm until the whiteout passes' : `Freezing! ${Math.round(this.chill * 100)}% · Reach a warm updraft`;
    if (this.chill >= 1) { this.chill = 0.3; this.froze = true; this.fx.spikes(V(this.P.x, this.A.y, this.P.z), 'ice', 10, 3, 4, { glowK: 1.4 }); this.hurt(1.0, MOVES.blizzard); if (this.b.ally) this.b.inflict(this.b.ally, 'freeze', true); this.say('The cold bit deep!'); }
    if (this.st > 8) { for (const w of this.warm) { this.drop(w.m); this.drop(w.c); } this.warm = []; this.g.world.post.fx.tint.setRGB(1, 1, 1); this.g.player.slowMul = 1; if (!this.froze) this.expose(5, 'Articuno tires after the storm! Attack now!'); else this.done++; this.rest(13); }
  }
}

// Zygarde: scatters cells that crawl back to heal and shield it.
class Cells extends Mech {
  name = 'Cell Convergence';
  start() {
    this.go('cells'); this.cells = []; this.got = 0; this.absorbed = 0; const n = 4 + (this.b.phase > 1 ? 1 : 0); this.n = n;
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rr(-0.3, 0.3); const p = V(this.A.x + Math.cos(a) * (this.A.r - 1), this.A.y, this.A.z + Math.sin(a) * (this.A.r - 1)); this.cells.push(this.orb(p, 0x60ff50, 'ascent')); }
    this.shield = this.add('ball', glowMat(0x40ff60, 0.5, 0.08), 0, 0, 0, this.e.height * 0.7);
    this.say('Zygarde calls its cells! Gather them before they reach it!'); this.g.audio.sfx('grass');
  }
  taken(m) { return this.state === 'cells' ? 0.5 : super.taken(m); }
  goal() { return this.state === 'cells' ? this.nearest(this.cells) : null; }
  tick(dt) {
    this.hint = `Gather Zygarde’s cells before they return (${this.got}/${this.n})`; this.e.centerV(this.shield.position);
    for (let i = this.cells.length - 1; i >= 0; i--) { const o = this.cells[i]; const dx = this.e.pos.x - o.x, dz = this.e.pos.z - o.z, d = Math.hypot(dx, dz) || 1; const s = (this.st > 2 ? 1.5 : 0) * dt;
      o.x += dx / d * s; o.z += dz / d * s; o.p.x = o.x; o.p.z = o.z; for (const m of [o.core, o.col, o.ring]) { m.position.x = o.x; m.position.z = o.z; }
      if (this.orbTick(o, dt)) { this.orbDrop(o, true); this.cells.splice(i, 1); this.got++; }
      else if (d < this.e.radius + 1) { this.orbDrop(o); this.cells.splice(i, 1); this.absorbed++; const h = Math.round(this.e.mon.maxHp * 0.03); this.e.mon.hp = Math.min(this.e.mon.maxHp, this.e.mon.hp + h); this.g.popup(this.e, '+' + h, 'heal'); this.fx.ringFx(V(this.e.pos.x, this.A.y, this.e.pos.z), 'ascent', 10, 0.6, 2); } }
    if (!this.cells.length || this.st > 25) { for (const o of this.cells) this.orbDrop(o); this.cells = []; this.drop(this.shield); if (this.got >= this.n - 2) this.expose(6, 'Zygarde’s shield shatters! Attack now!'); else { this.say('Zygarde absorbed its cells and surges with power!'); this.done++; } this.rest(14); }
  }
}

// Rayquaza: rises out of reach and sweeps the summit with gale walls that have one gap.
class Gales extends Mech {
  name = 'Delta Stream'; lift = 0;
  start() { this.go('rise'); this.b.hold = true; this.walls = []; this.left = this.b.phase + 1; this.wT = 1.5; this.hits = 0; this.say('Rayquaza soars skyward! Slip through the gaps in the gale!'); this.g.audio.sfx('flying'); this.e.once('roar', { dur: 1.4 }); this.e.lunge = null; }
  taken(m) { return this.state === 'rise' ? 0.2 : super.taken(m); }
  wall() {
    const dir = V(this.P.x - this.e.pos.x, 0, this.P.z - this.e.pos.z).normalize(), side = V(-dir.z, 0, dir.x); const o = V(this.P.x, this.A.y, this.P.z).addScaledVector(dir, -26);
    const W = 40, G = 5; let gap = (rand() < 0.5 ? -1 : 1) * rr(5, 10); const gp = k => this.P.clone().addScaledVector(side, k); if (d2(this.A, gp(gap).x, gp(gap).z) > this.A.r - 4) gap = -gap; if (d2(this.A, gp(gap).x, gp(gap).z) > this.A.r - 4) gap = 0; const w = { o, dir, side, gap, G, s: 0, parts: [], hit: false };
    for (const [a, b] of [[-W, gap - G], [gap + G, W]]) { const m = this.add('strip', glowMat(0x40ff90, 1.2, 0.35), 0, 0, 0); const v = this.add(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uNoise: U.uNoise }, vertexShader: VS, fragmentShader: `varying vec2 vUv; uniform float uTime; uniform sampler2D uNoise; void main(){ float n=texture2D(uNoise,vec2(vUv.x*3.-uTime*.8,vUv.y*.8-uTime*.5)).r; gl_FragColor=vec4(vec3(.25,1.,.55)*(1.-vUv.y)*(.35+n*1.1),1.); }` }), 0, 0, 0); w.parts.push({ m, v, c: (a + b) / 2, len: b - a }); }
    const mark = this.add('disc', poolMat(0xffd040, 0xffe060, 1), 0, 0, 0, 4); mark.material.uniforms.uA.value = 1; w.mark = mark; this.walls.push(w);
  }
  pos(w, lat) { return w.o.clone().addScaledVector(w.dir, w.s).addScaledVector(w.side, lat); }
  goal() { const w = this.walls?.find(w => !w.hit); if (this.state !== 'rise' || !w) return null; const rel = V().subVectors(this.P, w.o); const along = rel.dot(w.dir); return this.inside(w.o.clone().addScaledVector(w.dir, along).addScaledVector(w.side, w.gap), 1); }
  tick(dt) {
    this.e.busy = 1; this.e.alt = damp(this.e.alt, 22, 2, dt); this.e.play('walk', 0.3); this.hint = 'Slip through the golden gaps in Rayquaza’s gale!';
    this.wT -= dt; if (this.wT <= 0 && this.left > 0) { this.left--; this.wT = 3.2; this.wall(); this.g.audio.sfx('flying', { volume: 0.6 }); }
    for (let i = this.walls.length - 1; i >= 0; i--) { const w = this.walls[i]; w.s += dt * 13;
      for (const q of w.parts) { const p = this.pos(w, q.c); q.m.position.set(p.x, p.y + 0.3, p.z); q.m.rotation.y = Math.atan2(w.dir.x, w.dir.z); q.m.scale.set(q.len, 1, 2.5); q.v.position.set(p.x, p.y, p.z); q.v.rotation.y = q.m.rotation.y; q.v.scale.set(q.len, 7, 1); }
      const mk = this.pos(w, w.gap); w.mark.position.set(mk.x, mk.y + 0.35, mk.z);
      const rel = V().subVectors(this.P, w.o), along = rel.dot(w.dir), lat = rel.dot(w.side);
      if (!w.hit && w.s > along - 1) { w.hit = true; if (Math.abs(lat - w.gap) > w.G + 0.5) { this.hits++; this.hurt(0.9, MOVES.hurricane); this.g.ui.damageFlash(0.6); this.g.shake(0.5); } else this.g.popup(this.b.ally || this.e, 'Dodged!', 'dodge'); }
      if (w.s > 60) { for (const q of w.parts) { this.drop(q.m); q.v.geometry.dispose(); this.drop(q.v); } this.drop(w.mark); this.walls.splice(i, 1); } }
    if (this.left <= 0 && !this.walls.length) { this.b.hold = false; this.walls = []; if (this.hits < 2) this.expose(6, 'Rayquaza descends, exhausted! Attack now!'); else this.done++; this.rest(14); }
  }
}

// Eternatus: a rotating Eternabeam, then a Max Barrier fed by the guardians' stolen light.
class Eterna extends Mech {
  name = 'Eternabeam';
  start() { if (this.count % 2) this.beam(); else this.barrier(); }
  beam() {
    this.go('charge'); this.b.hold = true; this.e.lunge = null; this.e.once('roar', { dur: 2 }); this.g.audio.sfx('charge'); this.say('Eternatus is charging Eternabeam! Keep ahead of the beam!');
    this.c = V(this.e.pos.x, this.A.y, this.e.pos.z); this.spin = rand() < 0.5 ? 1 : -1; this.ang = Math.atan2(this.P.x - this.c.x, this.P.z - this.c.z) - this.spin * 1.3; this.n = this.b.phase === 3 ? 2 : 1; this.lanes = [];
    for (let i = 0; i < this.n; i++) { const a = this.ang + i * Math.PI; this.fx.teleLane(this.c, this.c.clone().add(V(Math.sin(a) * 60, 0, Math.cos(a) * 60)), 6, 2.2); const m = this.add('strip', glowMat(0xff2040, 1.5, 0.5), this.c.x, this.c.y + 0.3, this.c.z); m.scale.set(5, 1, 70); m.visible = false; this.lanes.push(m); }
    this.fx.charge(o => this.e.centerV(o), 'red', 2.2, 5); this.hitT = 0; this.hits = 0;
  }
  barrier() {
    this.go('barrier'); this.orbs = []; const cols = [[0x60ff50, 'ascent'], [0xc070ff, 'psychic'], [0x50ffd0, 'aurora'], [0x80d0ff, 'ice'], [0xff6020, 'fire']]; const n = this.b.phase === 3 ? 4 : 3; this.total = n;
    for (let i = 0; i < n; i++) this.orbs.push(this.orb(this.spot(10, 24, this.P, this.orbs), ...cols[(i + this.count) % 5]));
    this.shield = this.add('ball', glowMat(0xff2050, 0.8, 0.1), 0, 0, 0, this.e.height * 0.75); this.zapT = 2; this.say('Eternatus raises a Max Barrier! Gather the guardians’ light to break it!'); this.g.audio.sfx('bossRoar', { volume: 0.6 });
  }
  taken(m) { return this.state === 'barrier' ? 0.15 : this.state === 'sweep' || this.state === 'charge' ? 0.5 : super.taken(m); }
  rel(x, z) { let best = 9; for (let i = 0; i < this.n; i++) { let d = (Math.atan2(x - this.c.x, z - this.c.z) - (this.ang + i * Math.PI)) * this.spin; d = ((d % 6.2832) + 6.2832) % 6.2832; best = Math.min(best, d); } return best; }
  goal() { if (this.state === 'barrier') return this.nearest(this.orbs); if (this.state === 'charge' || this.state === 'sweep') { const a = this.ang + this.spin * (this.n > 1 ? 1.6 : 2.2); const r = clamp(d2(this.c, this.P.x, this.P.z), 14, 24); return this.inside(V(this.c.x + Math.sin(a) * r, 0, this.c.z + Math.cos(a) * r), 2); } return null; }
  tick(dt) {
    if (this.state === 'barrier') {
      this.hint = `Gather the guardians’ light (${this.total - this.orbs.length}/${this.total})`; this.e.centerV(this.shield.position); this.shield.rotation.y += dt;
      for (let i = this.orbs.length - 1; i >= 0; i--) if (this.orbTick(this.orbs[i], dt)) { this.fx.lightning(this.orbs[i].core.position, this.e.centerV(), { pk: this.orbs[i].pk, width: 1, dur: 0.5, n: 3 }); this.orbDrop(this.orbs[i], true); this.orbs.splice(i, 1); }
      this.zapT -= dt; if (this.zapT <= 0) { this.zapT = 2.4; this.blast(this.P, 4, 1.4, 'red', MOVES.dragonPulse, 0.5); }
      if (!this.orbs.length || this.st > 26) { const ok = !this.orbs.length; for (const o of this.orbs) this.orbDrop(o); this.orbs = []; this.drop(this.shield); if (ok) { this.fx.flashScreen(0.5, 0xffffff); this.expose(7, 'The guardians’ light shatters the barrier! Strike now!'); } else this.blast(this.P, 7, 1.4, 'red', MOVES.dracoMeteor, 1.1); this.rest(11); }
      return;
    }
    this.e.busy = 1;
    if (this.state === 'charge') { this.hint = 'Eternabeam incoming! Move away from the red lane!'; if (this.st > 2.2) { this.go('sweep'); this.g.audio.sfx('dragon'); this.g.audio.sfx('explosion', { volume: 0.6 }); this.g.shake(0.8);
      for (let i = 0; i < this.n; i++) { this.lanes[i].visible = true; beamFx(this.fx, { id: 'eternabeam', type: 'dragon', fx: 'hyper', pal: 'red', power: 160 }, o => this.e.centerV(o), o => { const a = this.ang + i * Math.PI; return o.set(this.c.x + Math.sin(a) * 70, this.c.y + 1.5, this.c.z + Math.cos(a) * 70); }, 6, 1.8); } } return; }
    this.hint = 'Outrun the Eternabeam!'; this.ang += this.spin * dt * 0.62; this.hitT -= dt;
    this.lanes.forEach((m, i) => { m.rotation.y = this.ang + i * Math.PI; });
    const r = this.rel(this.P.x, this.P.z), dist = d2(this.c, this.P.x, this.P.z); const off = Math.min(r, 6.2832 - r) * dist;
    if (off < 3 && this.hitT <= 0) { this.hitT = 1; this.hits++; this.hurt(0.8, MOVES.dragonPulse); this.g.ui.damageFlash(0.7); }
    if (rand() < 0.6) { const d = rr(8, 50); this.fx.burst(V(this.c.x + Math.sin(this.ang) * d, this.c.y + 0.5, this.c.z + Math.cos(this.ang) * d), 'red', 4, { speed: 8, up: 6, size: 0.6 }); }
    if (this.st > 6) { for (const m of this.lanes) this.drop(m); this.b.hold = false; if (!this.hits) this.expose(4, 'Eternatus reels from the recoil! Attack now!'); else this.done++; this.rest(10); }
  }
}

// ---------------------------------------------------------------- second expansion bosses
// Shared base: arenas sit on uneven ground, so everything follows the terrain.
// Faceted crystal that keeps its shape instead of blooming into a flat blob.
function gemMat(c) { return new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(c) }, uTime: U.uTime }, vertexShader: VS,
  fragmentShader: `varying vec3 vN; varying vec3 vV; uniform vec3 c; uniform float uTime; void main(){ vec3 n=normalize(vN), v=normalize(vV); float f=pow(1.-abs(dot(n,v)),2.); float l=.45+.55*max(dot(n,normalize(vec3(.4,.8,.3))),0.); gl_FragColor=vec4(c*(l*1.1+f*1.2)+vec3(f*.5)+c*.15*sin(uTime*4.),1.); }` }); }
// Barrier bubble: clear in the middle, bright at the rim, with drifting bands.
function wardMat(c) { return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(c) }, uTime: U.uTime, uNoise: U.uNoise }, vertexShader: VS,
  fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform vec3 c; uniform float uTime; uniform sampler2D uNoise; void main(){ float d=length(vV); float f=pow(1.-abs(dot(normalize(vN),vV/d)),2.5); float n=texture2D(uNoise,vec2(vUv.x*3.,vUv.y*1.5-uTime*.15)).r; float band=smoothstep(.92,1.,sin(vUv.y*40.+uTime*3.)); gl_FragColor=vec4(c*(f*1.1+band*.25*f+smoothstep(.55,.8,n)*.18)*smoothstep(2.,8.,d),1.); }` }); }
const WARD = new THREE.SphereGeometry(1, 40, 24);
class Mech4 extends Mech {
  constructor(b, cx) { super(b, cx); this.B = b.alpha; this.nm = this.e.sp.name; this.pk = this.B.pal; this.col = this.B.glow; this.mv = MOVES[this.B.haz] || MOVES.hyperBeam; }
  gy(x, z) { return this.g.groundAt(x, z); }
  spot(...a) { const p = super.spot(...a); p.y = Math.max(0, this.gy(p.x, p.z)); return p; }
  // Same rules as the classic blast, with lighter effects so frequent strikes around the trainer don't wash out the screen.
  blast(p, r, delay, pk, m, frac = 0.6, kind = 'pillar') {
    p = p.clone(); p.y = Math.max(0, this.gy(p.x, p.z)); this.fx.telegraph(p, r, delay); this.cx.threat(delay, p, r); this.zones.push({ x: p.x, z: p.z, r, t: delay });
    this.later(delay, () => { const fx = this.fx, near = d2(this.g.world.camera.position, p.x, p.z) < r + 9, k = near ? 0.45 : 1;
      if (kind === 'orb') { fx.burst(p.clone().setY(p.y + 0.5), pk, 24, { speed: 9, up: 6, size: 0.4, life: 0.6, k: 2 * k + 0.5 }); fx.ringFx(p, pk, r, 0.35, 1.5, 0.1); } else fx.pillar(p, pk, r * (near ? 0.3 : 0.55), 26, 0.6, 1.1 * k);
      fx.ringFx(p, pk, r * 1.3, 0.5, 1.2); fx.impact(p.clone().setY(p.y + 0.8), pk, 0.9 * k, p); this.g.audio.sfx(m.type, { volume: 0.35 }); this.g.shake(0.2);
      if (this.b.ally && d2(this.P, p.x, p.z) < r + 0.3) { this.hurt(frac, m); this.g.ui.damageFlash(0.5); } });
  }
  orb(p, c, pk) { const o = super.orb(p, c, pk); o.core.material.dispose(); o.core.material = gemMat(c); o.core.scale.set(0.55, 0.95, 0.55); o.col.scale.set(0.35, 12, 0.35); o.col.material.uniforms.uA.value = 0.7; o.ring.position.y = p.y + 0.4; return o; }
  orbTick(o, dt) { const d = d2(this.g.world.camera.position, o.x, o.z); o.col.material.uniforms.uA.value = 0.7 * clamp((d - 3) / 8); o.core.visible = d > 2.5; return super.orbTick(o, dt); }
  zone(p, c, r) { const m = this.add('disc', poolMat(c, c, 1), p.x, p.y + 0.5, p.z, r); m.material.uniforms.uA.value = 1; const k = this.add('col', colMat(c), p.x, p.y - 1, p.z); k.scale.set(r * 0.95, 6, r * 0.95); k.material.uniforms.uA.value = 0.6; return { x: p.x, z: p.z, r, m, k, p }; }
  unzone(z) { if (z) { this.drop(z.m); this.drop(z.k); } }
  finish(ok, msg, t = 13) { if (ok) this.expose(6, msg); else { this.done++; this.blast(this.P, 6, 1.3, this.pk, this.mv, 0.9); } this.rest(t); }
}
// Expanding shockwaves roll outward; shelter in the calm eye.
class Tide extends Mech4 {
  name = 'Tidal Surge';
  start() { this.go('warn'); this.safe = this.zone(this.spot(7, 13), 0x60ffb0, 4); this.waves = []; this.left = this.b.phase + 1; this.wT = 0; this.hits = 0; this.c = V(this.e.pos.x, 0, this.e.pos.z);
    this.say(`${this.nm} gathers a massive surge! Take shelter in the green light!`); this.e.once('roar', { dur: 1.5 }); this.e.busy = 1.5; this.g.audio.sfx(this.mv.type); }
  goal() { return this.state !== 'idle' ? this.safe : null; }
  tick(dt) {
    const inside = d2(this.P, this.safe.x, this.safe.z) < this.safe.r;
    if (this.state === 'warn') { this.hint = `Surge incoming! Shelter in the green light (${Math.ceil(3 - this.st)})`; if (this.st > 3) this.go('surge'); return; }
    this.hint = inside ? 'Hold fast until the surge passes' : 'Get into the green shelter!';
    this.wT -= dt; if (this.wT <= 0 && this.left > 0) { this.left--; this.wT = 1.8; const m = this.add('col', colMat(this.col), this.c.x, this.gy(this.c.x, this.c.z) - 2, this.c.z); this.waves.push({ r: 2, m, hit: false }); this.g.shake(0.4); this.g.audio.sfx('explosion', { volume: 0.4 }); }
    for (let i = this.waves.length - 1; i >= 0; i--) { const w = this.waves[i]; w.r += dt * 14; w.m.scale.set(w.r, 7, w.r); const d = d2(this.P, this.c.x, this.c.z);
      if (rand() < 0.7) { const a = rr(0, 6.28), x = this.c.x + Math.cos(a) * w.r, z = this.c.z + Math.sin(a) * w.r; this.fx.burst(V(x, this.gy(x, z) + 1, z), this.pk, 4, { speed: 6, up: 5, size: 0.7 }); }
      if (!w.hit && w.r > d) { w.hit = true; if (!inside) { this.hits++; this.hurt(0.8, this.mv); this.g.ui.damageFlash(0.6); } }
      if (w.r > 45) { this.drop(w.m); this.waves.splice(i, 1); } }
    if (!this.left && !this.waves.length) { this.unzone(this.safe); this.finish(this.hits < 1, `${this.nm} is spent after the surge! Attack now!`); }
  }
}
// A frontal guard: circle behind to strike the weak point.
class Shield extends Mech4 {
  name = 'Dauntless Shield';
  start() { this.go('guard'); this.ang = Math.atan2(this.P.x - this.e.pos.x, this.P.z - this.e.pos.z); this.wall = this.add(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true, -1.3, 2.6).translate(0, 0.5, 0), colMat(this.col), 0, 0, 0); this.wall.material.uniforms.uA.value = 1.2;
    this.back = this.orb(V(this.e.pos.x, this.A.y, this.e.pos.z), 0xffd040, 'gold'); this.b.hold = true; this.e.lunge = null; this.zapT = 2.5; this.prog = 0; this.say(`${this.nm} raises an unbreakable guard! Circle behind it!`); this.g.audio.sfx('steel'); }
  taken(m) { return this.state === 'guard' ? 0.2 : super.taken(m); }
  rear() { const r = this.e.radius + 5; return this.inside(V(this.e.pos.x - Math.sin(this.ang) * r, 0, this.e.pos.z - Math.cos(this.ang) * r), 1); }
  goal() { if (this.state !== 'guard') return null; const me = Math.atan2(this.P.x - this.e.pos.x, this.P.z - this.e.pos.z); let d = ((me - this.ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI; if (Math.abs(d) > 2.2) return this.rear(); const a = me + (d >= 0 ? 1 : -1) * 0.9, r = this.e.radius + 6; return this.inside(V(this.e.pos.x + Math.sin(a) * r, 0, this.e.pos.z + Math.cos(a) * r), 1); }
  clearW() { this.drop(this.wall); if (this.back) this.orbDrop(this.back); this.back = null; this.b.hold = false; }
  tick(dt) {
    this.e.busy = 1; const me = Math.atan2(this.P.x - this.e.pos.x, this.P.z - this.e.pos.z); const d = ((me - this.ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI; this.ang += clamp(d, -1, 1) * dt * 0.55; this.e.yaw = this.ang;
    const R = this.e.radius + 2.5; this.wall.position.set(this.e.pos.x, this.e.pos.y - 0.5, this.e.pos.z); this.wall.rotation.y = this.ang; this.wall.scale.set(R, this.e.height + 1, R);
    const p = this.rear(), o = this.back; o.x = o.p.x = p.x; o.z = o.p.z = p.z; o.p.y = this.gy(p.x, p.z); for (const m of [o.core, o.col, o.ring]) { m.position.x = p.x; m.position.z = p.z; } o.col.position.y = o.p.y; o.ring.position.y = o.p.y + 0.4; this.orbTick(o, dt);
    const behind = Math.abs(d) > 2 && d2(this.P, this.e.pos.x, this.e.pos.z) < R + 9; this.prog = clamp(this.prog + (behind ? dt : -dt * 0.5), 0, 1.5);
    this.hint = behind ? `Breaking the guard… ${Math.round(this.prog / 1.5 * 100)}%` : `Circle behind ${this.nm} to the golden mark!`;
    this.zapT -= dt; if (this.zapT <= 0) { this.zapT = 2.6; this.blast(this.P, 3.5, 1.3, this.pk, this.mv, 0.5, 'orb'); }
    if (this.prog >= 1.5 || this.st > 18) { const ok = this.prog >= 1.5; this.clearW(); this.finish(ok, `You broke through ${this.nm}’s guard! Attack now!`); }
  }
}
// Judgment: the boss changes type and rains light; gather plates to endure.
class Judge extends Mech4 {
  name = 'Judgment';
  start() { this.go('judge'); this.orbs = []; const types = ['fire', 'water', 'electric', 'grass', 'psychic', 'dragon', 'fairy', 'dark', 'ice', 'ghost']; const t = types[Math.floor(rand() * types.length)];
    this.base ||= this.e.mon.types; if (this.e.id === 'arceus') { this.e.mon.types = [t]; this.e.actor.setGlow(PAL[t][1], 0.6); this.say(`Arceus became ${t[0].toUpperCase() + t.slice(1)} type! Gather the plates before Judgment falls!`); } else this.say(`${this.nm} weaves a vision! Gather the lights to break free!`);
    this.tp = this.e.id === 'arceus' ? t : this.pk; for (let i = 0; i < 3; i++) this.orbs.push(this.orb(this.spot(7, 16, this.P, this.orbs), PAL[this.tp][1], this.tp));
    this.shield = this.add('ring', glowMat(PAL[this.tp][1], 1.2, 0.5), 0, 0, 0, this.e.height * 0.6); this.zapT = 1; this.g.audio.sfx('charge'); }
  taken(m) { return this.state === 'judge' ? 0.25 : super.taken(m); }
  goal() { return this.state === 'judge' ? this.nearest(this.orbs) : null; }
  tick(dt) {
    this.hint = `Gather the lights (${3 - this.orbs.length}/3) · ${Math.max(0, Math.ceil(16 - this.st))}s`; this.shield.position.set(this.e.pos.x, this.gy(this.e.pos.x, this.e.pos.z) + 0.6, this.e.pos.z);
    for (let i = this.orbs.length - 1; i >= 0; i--) if (this.orbTick(this.orbs[i], dt)) { this.orbDrop(this.orbs[i], true); this.orbs.splice(i, 1); }
    this.zapT -= dt; if (this.zapT <= 0) { this.zapT = 1.5 - this.b.phase * 0.2; this.blast(this.P, 3.4, 1.3, this.tp, this.mv, 0.45, 'orb'); this.blast(this.spot(6, 14), 3.4, 1.3, this.tp, this.mv, 0.45, 'orb'); }
    if (!this.orbs.length || this.st > 16) { const ok = !this.orbs.length; for (const o of this.orbs) this.orbDrop(o); this.orbs = []; this.drop(this.shield); this.fx.flashScreen(0.4, 0xffffff); this.finish(ok, `${this.nm} falters! Attack now!`); }
  }
  cleanup() { if (this.base) this.e.mon.types = this.base; }
}
// A moving storm: stay inside the drifting calm.
class Storm extends Mech4 {
  name = 'Eye of the Storm';
  start() { this.go('storm'); const p = this.spot(6, 10); this.eye = this.zone(p, 0x80e0ff, 4.5); this.a = Math.atan2(p.x - this.A.x, p.z - this.A.z); this.r = clamp(d2(this.A, p.x, p.z), 6, this.A.r - 5); this.dir = rand() < 0.5 ? 1 : -1; this.out = 0; this.zT = 0; this.say(`${this.nm} whips up a storm! Stay inside the moving eye!`); this.g.audio.sfx(this.mv.type); }
  goal() { return this.state === 'storm' ? this.eye : null; }
  tick(dt) {
    const E = this.eye; if (this.st > 2.5) { this.a += this.dir * dt * 3.2 / this.r; E.x = this.A.x + Math.sin(this.a) * this.r; E.z = this.A.z + Math.cos(this.a) * this.r; const y = this.gy(E.x, E.z); E.m.position.set(E.x, y + 0.5, E.z); E.k.position.set(E.x, y - 1, E.z); }
    const inside = d2(this.P, E.x, E.z) < E.r; this.hint = this.st < 2.5 ? 'Storm coming! Get inside the eye!' : inside ? 'Follow the eye of the storm!' : 'You’re caught in the storm! Get back inside the eye!';
    this.zT -= dt; if (this.st > 2.5 && this.zT <= 0) { this.zT = 0.6; const p = this.spot(5, 16); this.fx.lightning(V(p.x, p.y + 40, p.z), p, { pk: this.pk, width: 0.8, dur: 0.25 }); this.fx.impact(p, this.pk, 1.2, p); if (!inside) { this.out++; this.hurt(0.04, null, true); this.g.ui.damageFlash(0.35); } }
    if (this.st > 10) { this.unzone(E); this.finish(this.out < 4, `The storm breaks! ${this.nm} is exposed!`); }
  }
}
// Raid barrier: allies and the player must break crystals together.
class RaidWard extends Mech4 {
  name = 'Raid Barrier';
  start() { this.go('ward'); this.orbs = []; for (let i = 0; i < 4; i++) this.orbs.push(this.orb(this.spot(8, 18, this.P, this.orbs), 0xff40c0, 'psychic')); this.shield = this.add(WARD, wardMat(0xff40c0), 0, 0, 0, this.e.height * 0.7); this.zapT = 2; this.helpT = 5; this.say(`${this.nm} raised a raid barrier! Break the four crystals!`); this.g.audio.sfx('bossRoar', { volume: 0.5 }); }
  taken(m) { return this.state === 'ward' ? 0.15 : super.taken(m); }
  goal() { return this.state === 'ward' ? this.nearest(this.orbs) : null; }
  tick(dt) {
    this.hint = `Raid barrier! Break the crystals (${4 - this.orbs.length}/4)`; this.e.centerV(this.shield.position);
    for (let i = this.orbs.length - 1; i >= 0; i--) if (this.orbTick(this.orbs[i], dt)) { this.orbDrop(this.orbs[i], true); this.orbs.splice(i, 1); }
    this.helpT -= dt; if (this.helpT <= 0 && this.orbs.length > 1) { this.helpT = 5; this.orbDrop(this.orbs.pop(), true); this.say('An ally shattered a crystal!', 1.5); }
    this.zapT -= dt; if (this.zapT <= 0) { this.zapT = 2.2; this.blast(this.P, 3.6, 1.3, this.pk, this.mv, 0.45); }
    if (!this.orbs.length || this.st > 20) { const ok = !this.orbs.length; for (const o of this.orbs) this.orbDrop(o); this.orbs = []; this.drop(this.shield); this.finish(ok, 'The barrier shattered! Everyone, attack!', 15); }
  }
}
export const MECHS4 = { tide: Tide, shield: Shield, judge: Judge, storm: Storm, raid: RaidWard };

export const MECHS = { groudon: Lava, giratina: Distort, mewtwo: Decoys, articuno: Whiteout, zygarde: Cells, rayquaza: Gales, eternatus: Eterna };
export function makeMech(b, cx) { const M = b.alpha?.x4 ? MECHS4[b.alpha.mech] : MECHS[b.enemy.id]; return M ? new M(b, cx) : null; }
