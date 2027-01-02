import * as THREE from 'three';
import { Actor, rotateBoneWorld, aimBone, modelReady, loadModel, MODELS } from './models.js';
import { getHeight, getNormal, inTallGrass, L, ARENA_R, inBounds, lavaAt, biomeAt, BOUNDS } from './terrain.js';
import { SPECIES } from './data.js';

// Rideable Pokémon. h = target model height (m); seat = [up, fwd] tweak on the auto-fitted saddle.
export const MOUNTS = {
  arcanine: { kind: 'land', free: true, speed: [15, 24], pal: 'fire' },
  luxray: { kind: 'land', free: true, h: 2.5, speed: [16, 26], pal: 'electric', seat: [0.05, 0] },
  houndoom: { kind: 'land', h: 2.5, speed: [16, 25], pal: 'fire', seat: [0.05, 0] },
  ursaluna: { kind: 'land', h: 2.6, speed: [13, 21], pal: 'ground', seat: [0.1, 0] },
  'great-tusk': { kind: 'land', h: 2.7, speed: [14, 22], pal: 'ground', seat: [0.1, 0] },
  corviknight: { kind: 'fly', free: true, h: 3.0, speed: [22, 38], pal: 'steel', seat: [0.1, 0] },
  salamence: { kind: 'fly', h: 2.8, speed: [25, 42], pal: 'red', seat: [0.1, 0] },
  altaria: { kind: 'fly', h: 2.8, speed: [20, 34], pal: 'flying', seat: [0.1, 0] },
  aerodactyl: { kind: 'fly', h: 2.2, speed: [25, 42], pal: 'rock', seat: [0.1, 0] },
  articuno: { kind: 'fly', h: 2.8, speed: [26, 44], pal: 'ice', seat: [0.1, 0] },
  zapdos: { kind: 'fly', h: 2.8, speed: [26, 44], pal: 'electric', seat: [0.1, 0] },
  lapras: { kind: 'water', free: true, speed: [11, 17], pal: 'water' },
  kyogre: { kind: 'water', h: 1.5, speed: [16, 26], pal: 'azure', seat: [0.6, 0.8] },
};
const saddles = {};
// Fit a saddle: find the top of the back above the spine in the riding pose.
function fitSaddle(id, A, clip) {
  if (saddles[id]) return saddles[id];
  A.play(clip, 0); A.mixer.update(0.2); A.root.updateMatrixWorld(true);
  const bone = A.bone('spine_01', 'spine_02', 'waist', 'Waist', 'EffCenter01', 'Spine1', 'spine') || A.bone('neck', 'head');
  const b = bone ? bone.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, A.height * 0.5, 0);
  const v = new THREE.Vector3(); let top = b.y; const R = 0.28;
  for (const m of A.meshes) { if (/fire|eff/i.test(m.material.name)) continue; const P = m.geometry.attributes.position; const st = Math.max(1, Math.floor(P.count / 6000));
    for (let i = 0; i < P.count; i += st) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (Math.abs(v.x - b.x) < R && Math.abs(v.z - b.z) < R && v.y > top && v.y < b.y + A.height * 0.35) top = v.y; } }
  return saddles[id] = { bone: bone?.name, off: new THREE.Vector3(0, top - b.y, 0), local: new THREE.Vector3(b.x, top, b.z) };
}
import { collide } from './foliage.js';
import { clamp, damp, dampAngle, lerp, smooth, rr, wrapAngle, easeOut } from './util.js';
import { makeBall } from './ball.js';
import { splashFx, sendOutFx } from './movefx.js';
import { SPR, pal } from './vfx.js';

const rand01 = Math.random;
export const THROW = { throw: { rel: 0.28, dur: 0.75 }, cthrow: { rel: 0.28, dur: 0.7 } };
// Upper-body key poses in character space (x = left, y = up, z = forward): [right upper arm, right forearm, left upper arm, left forearm, twist, lean]
const POSE = {
  aim: [[-0.8, 0.3, -0.5], [-0.15, 0.95, -0.3], [0.15, 0.1, 1], [-0.05, 0.2, 1], -0.5, -0.06],
  wind: [[-0.7, 0.3, -0.7], [-0.15, 0.8, -0.6], [0.2, 0.3, 1], [0.0, 0.4, 1], -0.8, -0.16],
  release: [[-0.3, 0.75, 0.6], [-0.05, 0.6, 0.8], [0.5, -0.5, 0.5], [0.1, -0.2, 1], 0.25, 0.18],
  follow: [[0.25, -0.35, 0.9], [0.6, -0.6, 0.5], [0.5, -0.8, -0.3], [0.2, -0.6, 0.6], 0.6, 0.35],
};
const mixPose = (a, b, t, out) => { for (let i = 0; i < 4; i++) out[i].set(lerp(a[i][0], b[i][0], t), lerp(a[i][1], b[i][1], t), lerp(a[i][2], b[i][2], t)).normalize(); out[4] = lerp(a[4], b[4], t); out[5] = lerp(a[5], b[5], t); return out; };
const _pose = [0, 1, 2, 3].map(() => new THREE.Vector3()).concat([0, 0]); const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _ax = new THREE.Vector3(), _f = new THREE.Vector3();

export class Player {
  constructor(game) {
    this.game = game; this.actor = new Actor('trainer', 1.05); game.world.scene.add(this.actor.root);
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = Math.PI; this.vy = 0; this.onGround = true;
    this.crouch = false; this.hidden = false; this.sprinting = false; this.speedNow = 0; this.stamina = 1; this.aiming = false;
    this.mount = null; this.mountKind = null; this.dodgeT = 0; this.dodgeCd = 0; this.lockT = 0; this.stepT = 0; this.phase = 0;
    this.input = { x: 0, y: 0, sprint: false }; this.invuln = 0; this.hp = 100;
    this.hand = this.actor.bone('RightHand', 'right_hand');
    this.heldBall = makeBall('poke', 0.09); this.heldBall.visible = false; game.world.scene.add(this.heldBall);
    const B = n => this.actor.bone(n);
    this.rig = { lThigh: B('LeftUpLeg'), rThigh: B('RightUpLeg'), lShin: B('LeftLeg'), rShin: B('RightLeg'), spine: B('Spine02'), spine2: B('Spine'), waist: B('Hips'), rArm: B('RightArm'), lArm: B('LeftArm'), rFore: B('RightForeArm'), lFore: B('LeftForeArm'), head: B('Head'), neck: B('neck'), spine1: B('Spine01'), lHand: B('LeftHand'), rHand: B('RightHand'), lFoot: B('LeftFoot'), rFoot: B('RightFoot') };
    this.aimAmt = 0; this.throwT = -1; this.lean = 0; this.lookYaw = 0; this.landT = 0; this.idleT = 0; this.lastYaw = this.yaw;
    this.saved = Object.values(this.rig).filter(Boolean).map(b => [b, b.quaternion.clone()]);
    this.crouchAmt = 0; this.rideAmt = 0;
  }
  place(x, z, yaw = this.yaw) { this.pos.set(x, this.game.groundAt(x, z), z); this.yaw = yaw; this.vel.set(0, 0, 0); this.vy = 0; this.landing = false; this.takeoff = 0; if (this.mountFly) this.pos.y = Math.max(this.pos.y, 0) + 20; this.sync(0); }
  get mountFly() { return !!this.mount && MOUNTS[this.mountKind]?.kind === 'fly'; }
  get mountWater() { return !!this.mount && MOUNTS[this.mountKind]?.kind === 'water'; }
  clearMount() { if (!this.mount) return; this.mount.dispose(); this.mount = null; this.mountKind = null; this.saddle = null; this.landing = false; this.actor.blob.visible = true; this.actor.body.rotation.z = 0; this.onGround = true; this.vy = 0; }

  canMountWater() { if (this.game.story && !this.game.x.mountFor('water')) return false; const g = getHeight(this.pos.x, this.pos.z); if (biomeAt(this.pos.x, this.pos.z, 0.2) === 'swamp') return false; if (g < 0.3) return true; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; if (getHeight(this.pos.x + Math.cos(a) * 6, this.pos.z + Math.sin(a) * 6) < -1) return true; } return false; }
  toggleMount(force) {
    const G = this.game;
    if (this.mount && !force) return this.dismount();
    if (G.story && !force) { const k = G.x.mountFor(this.canMountWater() ? 'water' : 'land'); if (!k) return; }
    const kind = force || (this.canMountWater() ? (G.x?.mountFor('water') || 'lapras') : (G.x?.mountFor('land') || 'arcanine'));
    const D = MOUNTS[kind]; if (!D) return;
    if (D.kind !== 'water' && (G.inArena?.(this.pos) || G.x?.inArena(this.pos))) { G.ui.toast(`${SPECIES[kind].name} refuses to approach this presence…`, { kind: 'warn' }); return; }
    if (!modelReady(kind)) { loadModel(kind).then(() => { if (!G.battle && G.mode === 'play' && !this.mount) this.toggleMount(kind); }); return; }
    const wasFly = this.mountFly, keepY = this.pos.y;
    if (this.mount) { this.mount.dispose(); this.mount = null; this.mountKind = null; this.saddle = null; }
    if (D.kind === 'water') { // find water
      let best = null; for (let r = 0; r <= 14 && !best; r += 1) for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, x = this.pos.x + Math.cos(a) * r, z = this.pos.z + Math.sin(a) * r; if (getHeight(x, z) < -1.2) { best = [x, z]; break; } }
      if (!best) return; this.pos.x = best[0]; this.pos.z = best[1]; this.pos.y = 0;
    }
    const custom = kind !== 'arcanine' && kind !== 'lapras';
    this.mount = new Actor(kind, custom ? D.h / MODELS[kind].size.y : kind === 'arcanine' ? 1.35 : 1.5); this.mountKind = kind; this.saddle = null; this.landing = false; this.bank = 0;
    if (custom) { const clip = D.kind === 'fly' ? (this.mount.has('fly') ? 'fly' : 'walk') : 'idle'; this.saddle = fitSaddle(kind, this.mount, clip); this.mountSeat = this.mount.bone(this.saddle.bone);
      const own = [...G.party, ...G.box].find(m => m.id === kind); if (own?.shiny) this.mount.setShiny(SPECIES[kind].hue); }
    else this.mountSeat = this.mount.bone('spine_01', 'EffCenter01', 'Waist', 'waist');
    G.world.scene.add(this.mount.root);
    if (D.kind === 'fly') { this.mount.blob.visible = false; this.onGround = true; this.vy = 0; this.takeoff = wasFly ? 0 : 1.1; this.pos.y = wasFly ? keepY : Math.max(this.pos.y, 0) + 1.5; if (!G.flags.flew) { G.flags.flew = 1; G.ui.toast(G.fmt ? G.fmt('{Space@fly} to climb, {C@fly} to descend, {Shift@fly} to boost, {E@fly} to land') : 'Space to climb, C to descend, Shift to boost, E to land', { kind: 'info', icon: SPECIES[kind].icon }); } G.x?.event('fly'); }
    this.crouch = false; this.actor.blob.visible = false; if (D.kind === 'water') this.mount.blob.visible = false;
    this.actor.stopOnce(); this.actor.play('idle', 0.1);
    this.sync(0); sendOutFx(G.vfx, this.pos, 1.3); if (D.kind === 'water') splashFx(G.vfx, this.pos, 1.6);
    G.audio.cry(kind); G.audio.sfx('mount');
  }
  dismount(force) {
    if (!this.mount) return; const G = this.game;
    if (this.mountFly) {
      const g = G.groundAt(this.pos.x, this.pos.z);
      if (force !== true) {
        if (g < -0.8 || lavaAt(this.pos.x, this.pos.z) > 0.4) { G.ui.toast('Find solid ground to land on', { kind: 'warn' }); return; }
        if (this.pos.y - g > 4) { this.landing = !this.landing; return; }
      }
      G.vfx.burst(_v.copy(this.pos).setY(this.pos.y + 1), 'red', 20, { speed: 6 }); G.vfx.smoke(_v.set(this.pos.x, Math.max(g, 0), this.pos.z), 8, { ring: true, speed: 5, size: 1.6, a: 0.3, color: 0xc8b898 });
      this.clearMount(); this.pos.y = Math.max(g, -1); G.audio.sfx('recall'); return;
    }
    if (this.mountWater) {
      let best = null; for (let r = 1; r <= 16 && !best; r += 1) for (let i = 0; i < 24; i++) { const a = this.yaw + i / 24 * 6.283, x = this.pos.x + Math.sin(a) * r, z = this.pos.z + Math.cos(a) * r; if (G.groundAt(x, z) > 0.2 && !(G.story && G.adv.blocks(x, z))) { best = [x, z]; break; } }
      if (!best) { G.ui.toast('Get closer to shore to dismount', { kind: 'warn' }); return; }
      G.vfx.burst(this.mount.root.position, 'red', 20, { speed: 6 }); this.pos.set(best[0], G.groundAt(best[0], best[1]), best[1]);
    } else G.vfx.burst(_v.copy(this.pos).setY(this.pos.y + 1), 'red', 20, { speed: 6 });
    this.mount.dispose(); this.mount = null; this.mountKind = null; this.saddle = null; this.actor.blob.visible = true; G.audio.sfx('recall');
  }
  updateFly(dt, mx, mz) {
    const G = this.game, I = this.input, D = MOUNTS[this.mountKind];
    this.sprinting = I.sprint && Math.hypot(mx, mz) > 0.1; this.stamina = 1; this.hidden = false;
    const speed = I.speed || D.speed[I.sprint ? 1 : 0];
    this.vel.x = damp(this.vel.x, mx * speed, 2.2, dt); this.vel.z = damp(this.vel.z, mz * speed, 2.2, dt);
    const ox = this.pos.x, oz = this.pos.z;
    this.pos.x = clamp(this.pos.x + this.vel.x * dt, BOUNDS.x0 + 5, BOUNDS.x1 - 5); this.pos.z = clamp(this.pos.z + this.vel.z * dt, BOUNDS.z0 + 5, BOUNDS.z1 - 5);
    if (G.story) { const nx = this.pos.x, nz = this.pos.z; this.pos.x = ox; this.pos.z = oz; if (!G.adv.blocks(nx, nz)) { this.pos.x = nx; this.pos.z = nz; } else if (!G.adv.blocks(nx, oz)) { this.pos.x = nx; this.vel.z = 0; } else if (!G.adv.blocks(ox, nz)) { this.pos.z = nz; this.vel.x = 0; } else this.vel.x = this.vel.z = 0; }
    this.speedNow = Math.hypot(this.vel.x, this.vel.z);
    const g = Math.max(G.groundAt(this.pos.x, this.pos.z), 0);
    const ahead = Math.max(getHeight(this.pos.x + this.vel.x * 0.8, this.pos.z + this.vel.z * 0.8), 0);
    let up = (I.up || 0) * 16;
    if (this.takeoff > 0) { this.takeoff -= dt; up = Math.max(up, 14); }
    if (this.landing) { if (I.up > 0) this.landing = false; else up = -clamp((this.pos.y - g) * 1.5, 6, 30); }
    if (!this.landing && ahead + 4 > this.pos.y && this.speedNow > 3) up = Math.max(up, Math.min(30, (ahead + 4 - this.pos.y) * 2.5));
    this.vy = damp(this.vy, up, 4, dt); this.pos.y += this.vy * dt;
    const floor = g + (this.landing ? 0.5 : 2.5); if (this.pos.y < floor) { this.pos.y = damp(this.pos.y, floor, 12, dt); if (this.pos.y < g) this.pos.y = g; }
    if (this.pos.y > 420) this.pos.y = 420;
    if (this.landing && this.pos.y - g < 3) { if (G.groundAt(this.pos.x, this.pos.z) < -0.8) this.landing = false; else { this.dismount(true); this.sync(dt); return; } }
    const y0 = this.yaw; if (this.speedNow > 1) this.yaw = dampAngle(this.yaw, Math.atan2(this.vel.x, this.vel.z), 4, dt);
    this.bank = damp(this.bank || 0, clamp(-wrapAngle(this.yaw - y0) / Math.max(dt, 1e-3) * 0.35, -0.6, 0.6), 4, dt);
    const M = this.mount, s = this.speedNow; const pick = (a, b) => M.has(a) ? a : b;
    M.play(s > 28 ? pick('flyFast', 'run') : s > 4 ? pick('fly', 'walk') : pick('hover', 'idle'), 0.4, s > 28 ? 1.2 : 1);
    this.actor.play('idle');
    this.stepT -= dt * s; if (this.stepT < 0 && s > 10) { this.stepT = 1.2; const p = pal(D.pal); for (const sd of [-1, 1]) G.vfx.P(G.vfx.add, this.pos, { ox: Math.cos(this.yaw) * sd * 2.2, oz: -Math.sin(this.yaw) * sd * 2.2, oy: 1.2, c0: p[2], c1: p[1], k: s > 28 ? 1.6 : 0.6, s0: 0.35, s1: 0, life: 0.7, spr: SPR.glow }); }
    this.sync(dt);
  }
  dodge(dirX, dirZ) {
    if (this.dodgeCd > 0 || this.mount) return false;
    if (Math.hypot(dirX, dirZ) < 0.1) { dirX = -Math.sin(this.yaw); dirZ = -Math.cos(this.yaw); }
    const l = Math.hypot(dirX, dirZ); this.dodgeDir = new THREE.Vector3(dirX / l, 0, dirZ / l); this.dodgeT = 0.4; this.dodgeCd = 0.7; this.invuln = 0.5; this.yaw = Math.atan2(dirX, dirZ);
    this.game.vfx.smoke(this.pos, 5, { size: 1, speed: 2, a: 0.35, color: 0xc8b898 }); this.game.audio.sfx('dodge');
    this.crouch = false; this.dodgeT = 0.5; this.actor.once('roll', { dur: 0.55, fade: 0.05 });
    return true;
  }
  throwAnim(cb) {
    const T = THROW[this.crouch ? 'cthrow' : 'throw'];
    this.actor.stopOnce(); this.throwT = 0; this.throwDur = T.dur; this.throwFrom = this.aimAmt;
    this.lockT = T.rel + 0.2; this.game.after(T.rel, cb);
  }
  gesture(n, dur) { if (this.mount) return; const map = { order: ['order', 1.0], happy: ['cheer', 1.5], cheer: ['cheer2', 1.8], hit: ['hit', 0.6] }[n] || [n, 1]; if (this.actor.has(map[0])) this.actor.once(map[0], { dur: dur || map[1], fade: 0.1 }); }

  update(dt, camYaw) {
    const G = this.game, I = this.input;
    this.dodgeCd -= dt; this.invuln -= dt; this.lockT -= dt;
    let ix = I.x, iz = I.y; const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
    // camera-relative
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw); const rx = -fz, rz = fx;
    let mx = fx * iz + rx * ix, mz = fz * iz + rz * ix;
    if (I.world) { mx = I.x; mz = I.y; }
    if (this.mountFly) return this.updateFly(dt, mx, mz);
    const moving = il > 0.1;
    let speed = 6.2;
    this.sprinting = I.sprint && moving && !this.aiming && (this.stamina > 0.02 || this.mount);
    if (this.mount) speed = MOUNTS[this.mountKind].speed[I.sprint ? 1 : 0];
    else if (this.aiming) speed = 2.6; else if (this.crouch) speed = 2.8; else if (this.sprinting) speed = 10.5;
    if (I.speed) speed = I.speed;
    if (this.slowMul) speed *= this.slowMul;
    if (this.sprinting && this.crouch) this.crouch = false;
    if (!this.mount) this.stamina = clamp(this.stamina + (this.sprinting ? -0.09 : 0.16) * dt); else this.stamina = 1;
    if (this.lockT > 0 && !this.mount) speed *= 0.15;
    const wade = !this.mount && G.groundAt(this.pos.x, this.pos.z) < -0.3; if (wade) speed *= G.story && biomeAt(this.pos.x, this.pos.z, 0.2) === 'swamp' ? 0.85 : 0.6;

    let tvx = mx * speed, tvz = mz * speed;
    if (this.dodgeT > 0) { this.dodgeT -= dt; const k = 13 * (0.35 + this.dodgeT / 0.5); tvx = this.dodgeDir.x * k; tvz = this.dodgeDir.z * k; this.vel.x = tvx; this.vel.z = tvz; }
    const acc = this.mount ? 4 : this.onGround ? 12 : 3;
    this.vel.x = damp(this.vel.x, tvx, acc, dt); this.vel.z = damp(this.vel.z, tvz, acc, dt);
    let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    // constraints
    const ok = (x, z) => {
      if (!inBounds(x, z)) return false;
      if (!this.mountWater && G.props.blocksRail(this.pos, x, z, this.mount ? 0.9 : 0.35)) return false;
      const g = G.groundAt(x, z), cur = G.groundAt(this.pos.x, this.pos.z);
      if (this.mountWater) return getHeight(x, z) < -0.7 && g < 0 && !(G.story && G.adv.blocks(x, z));
      if (x > 340 && z < -80) { const lv = lavaAt(x, z); if (lv > 0.55 && lv >= lavaAt(this.pos.x, this.pos.z)) { if (!G.flags.lava) { G.flags.lava = 1; G.ui.toast('The lava is too hot to cross on foot!', { kind: 'warn' }); } return false; } }
      if (g < -1.1 && g < cur) return false;
      if (g > cur + 0.01) { const run = Math.hypot(x - this.pos.x, z - this.pos.z); if (run > 1e-5 && (g - cur) / run > 1.5 && getNormal(x, z, _n).y < 0.55) return false; }
      if (G.moveBlock && G.moveBlock(x, z)) return false;
      return true;
    };
    if (!ok(nx, nz)) {
      if (!this.mount && G.groundAt(nx, nz) < -1.1 && !G.battle && G.mode === 'play' && moving) { this.autoSurf = (this.autoSurf || 0) + dt; if (this.autoSurf > 0.25) { this.autoSurf = 0; if (G.story && !G.x.mountFor('water')) G.adv.warn('The water is too deep to cross. You’ll need a water mount.'); else { this.toggleMount(G.x?.mountFor('water') || 'lapras'); return; } } }
      if (this.mountWater && moving && inBounds(nx, nz) && G.mode === 'play' && !(G.story && G.adv.locked(nx, nz))) { this.autoSurf = (this.autoSurf || 0) + dt; if (this.autoSurf > 0.35) { this.autoSurf = 0; this.dismount(); return; } }
      if (ok(nx, this.pos.z)) nz = this.pos.z; else if (ok(this.pos.x, nz)) nx = this.pos.x; else { nx = this.pos.x; nz = this.pos.z; }
    } else this.autoSurf = 0;
    this.pos.x = nx; this.pos.z = nz;
    if (!this.mountWater) collide(this.pos, this.mount ? 0.9 : 0.35);
    this.speedNow = Math.hypot(this.vel.x, this.vel.z);

    // vertical
    const gy = this.mountWater ? 0 : G.props.barrelFloor(this.pos, Math.max(G.groundAt(this.pos.x, this.pos.z), -1.0));
    if (this.onGround) { if (gy < this.pos.y - 1.2) { this.onGround = false; this.vy = 0; } else this.pos.y = damp(this.pos.y, gy, 25, dt); if (Math.abs(gy - this.pos.y) > 3) this.pos.y = gy; }
    this.airT = this.onGround ? 0 : (this.airT || 0) + dt;
    if (!this.onGround) { this.vy -= 24 * dt; this.pos.y += this.vy * dt; if (this.pos.y <= gy) { this.pos.y = gy; this.onGround = true; if (this.airT > 0.25 && !this.mount) { this.landT = 1; if (!moving && this.airT > 0.5 && !this.actor.oneShot) this.actor.once('land', { dur: 0.35, fade: 0.05 }); } this.vy = 0; G.vfx.smoke(this.pos, 4, { size: 0.8, speed: 2, a: 0.3, color: 0xc8b898, ring: true }); } }

    if (this.faceYaw != null) this.yaw = dampAngle(this.yaw, this.faceYaw, 18, dt);
    else if (this.speedNow > 0.5 && this.dodgeT <= 0) this.yaw = dampAngle(this.yaw, Math.atan2(this.vel.x, this.vel.z), this.mount ? 7 : 12, dt);

    this.hidden = this.crouch && !this.mount && inTallGrass(this.pos.x, this.pos.z);
    this.inGrass = inTallGrass(this.pos.x, this.pos.z);

    // animation
    const s = this.speedNow; this.phase += dt * s * (this.crouch ? 3.2 : 1.6);
    if (this.mount) {
      const water = this.mountWater;
      if (water && this.saddle) this.mount.play(s > 1 ? 'run' : 'idle', 0.3, s > 1 ? clamp(s / 14, 0.8, 1.4) : 1);
      else if (water) this.mount.play(s > 1 ? 'rideMove' : 'rideIdle', 0.3, s > 1 ? clamp(s / 10, 0.8, 1.6) : 1);
      else this.mount.play(s > 7 ? 'run' : s > 0.8 ? 'walk' : 'idle', 0.2, s > 7 ? clamp(s / 15, 0.8, 1.5) : s > 0.8 ? clamp(s / 3.5, 0.7, 1.8) : 1);
      this.actor.play('idle');
      this.stepT -= dt * s;
      if (this.stepT < 0 && s > 3) { this.stepT = water ? 2.5 : 3;
        if (water) { if (rand01() < 0.4) G.world.water.ripple(this.pos.x, this.pos.z, 0.3); for (const sd of [-1, 1]) G.vfx.P(G.vfx.add, this.pos, { ox: Math.cos(this.yaw) * sd * 1.2 + Math.sin(this.yaw) * 1.5, oz: -Math.sin(this.yaw) * sd * 1.2 + Math.cos(this.yaw) * 1.5, oy: 0.2, vx: Math.cos(this.yaw) * sd * 3, vy: rr(2, 4), vz: -Math.sin(this.yaw) * sd * 3, c0: pal('water')[2], c1: pal('water')[1], k: 0.9, s0: 0.2, s1: 0.1, life: 0.6, spr: SPR.drop, grav: 14, stretch: 0.03 });
          G.vfx.P(G.vfx.alpha, this.pos, { oy: 0.1, c0: G.vfx.white, s0: 2, s1: 5, life: 1.2, spr: SPR.smoke, flat: true, a: 0.25, soft: 0.01 }); }
        else { G.vfx.smoke(this.pos, 1, { size: 1.3, speed: 1, life: 0.9, a: 0.28, color: 0xc0b090 }); G.audio.sfx('step', { volume: 0.5, rate: 0.7 });
          if (s > 18) { const mp = pal(MOUNTS[this.mountKind].pal); G.vfx.P(G.vfx.add, this.pos, { ox: rr(-0.6, 0.6), oy: rr(0.5, 2), oz: rr(-0.6, 0.6), vy: 1, c0: mp[2], c1: mp[0], k: 3, s0: 0.18, s1: 0, life: 0.6 }); } }
      }
    } else {
      if (s > 1.5 && this.actor.oneShot && ['order', 'cheer', 'cheer2', 'land'].includes(this.actor.oneShot.name)) this.actor.stopOnce();
      // direction of travel relative to facing, for strafing while aiming
      const rel = this.faceYaw != null && s > 0.4 ? wrapAngle(Math.atan2(this.vel.x, this.vel.z) - this.yaw) : 0;
      this.idleT = s < 0.3 && !this.aiming && !this.crouch && !G.battle ? this.idleT + dt : 0;
      this.strafe = 0;
      if (!this.onGround && this.airT > 0.04) { this.actor.play('fall', 0.1, 0.01); const a = this.actor.cur; if (a && this.actor.curName === 'fall') a.time = clamp(0.5 - this.vy / 16) * 0.58; }
      else if (this.crouch) { const c = Math.abs(rel) > 2.3 ? 'sneakB' : rel > 0.8 ? 'sneakL' : rel < -0.8 ? 'sneakR' : 'sneak'; this.actor.play(s > 0.5 ? c : 'crouch', 0.2, s > 0.5 ? clamp(s / 1.8, 0.8, 1.7) : 1); }
      else if (s > 8.5) this.actor.play('sprint', 0.18, clamp(s / 9, 0.9, 1.3));
      else if (s > 3.6) this.actor.play('run', 0.18, clamp(s / 5.2, 0.8, 1.5));
      else if (s > 0.4) { const back = Math.abs(rel) > 1.9; this.strafe = clamp(back ? wrapAngle(rel - Math.PI) : rel, -1.1, 1.1); this.actor.play(back ? 'walkBack' : 'walk', 0.2, clamp(s / 1.7, 0.7, 1.9)); }
      else this.actor.play(this.aiming || this.throwT >= 0 ? 'aim' : G.battle ? 'battle' : (this.idleAnim || (this.idleT > 9 && !G.demo ? 'look' : 'idle')), this.aiming ? 0.15 : this.idleT > 9 ? 0.6 : 0.25);
      this.stepT -= dt * s; if (this.stepT < 0 && s > 1 && this.onGround) { this.stepT = s > 4 ? 2.2 : 1.4; G.audio.sfx('step', { volume: this.crouch ? 0.15 : 0.3, rate: rr(0.9, 1.1) }); if (this.sprinting) G.vfx.smoke(this.pos, 1, { size: 0.6, speed: 0.5, life: 0.6, a: 0.2, color: 0xc8b898 }); }
    }
    this.sync(dt);
  }
  jump() { if (this.mountFly) return; if (this.onGround && !this.mountWater) { this.vy = this.mount ? 11 : 8; this.onGround = false; this.crouch = false; } }

  sync(dt) {
    const A = this.actor;
    for (const [b, q] of this.saved) b.quaternion.copy(q);
    if (this.mount) {
      const M = this.mount; const water = this.mountWater, fly = this.mountFly;
      M.root.position.set(this.pos.x, water ? -0.05 + Math.sin(this.game.time * 2) * 0.06 - (this.saddle ? M.height * 0.4 : 0) : this.pos.y + (fly ? Math.sin(this.game.time * 2.2) * 0.15 : 0), this.pos.z); M.root.rotation.y = this.yaw;
      if (fly) { M.body.rotation.x = damp(M.body.rotation.x, clamp(-this.vy * 0.02, -0.35, 0.35) + this.speedNow * 0.004, 4, dt || 1); M.body.rotation.z = this.bank || 0; }
      else if (!water) { getNormal(this.pos.x, this.pos.z, _n); const fwd = _n.x * Math.sin(this.yaw) + _n.z * Math.cos(this.yaw); M.body.rotation.x = damp(M.body.rotation.x, clamp(fwd, -0.5, 0.5) * 0.8, 8, dt || 1); }
      M.update(dt); M.root.updateMatrixWorld(true);
      const seat = water ? (this.seatW || [0, 1.2, -0.4]) : (this.seatL || [0, 0.62, -0.3]);
      if (this.saddle) { const D = MOUNTS[this.mountKind]; if (this.mountSeat) { this.mountSeat.getWorldPosition(_v); _v.y += this.saddle.off.y; } else _v.copy(this.saddle.local).applyMatrix4(M.body.matrixWorld); _v.y += D.seat[0]; _v.x += Math.sin(this.yaw) * D.seat[1]; _v.z += Math.cos(this.yaw) * D.seat[1]; }
      else if (water) _v.set(seat[0], seat[1], seat[2]).applyAxisAngle(_f.set(0, 1, 0), this.yaw).add(M.root.position);
      else { this.mountSeat.getWorldPosition(_v); _v.y += seat[1]; _v.x += Math.sin(this.yaw) * seat[2]; _v.z += Math.cos(this.yaw) * seat[2]; }
      A.root.position.set(_v.x, _v.y - 0.9, _v.z); A.root.rotation.y = this.yaw;
    } else { A.root.position.copy(this.pos); A.root.rotation.y = this.yaw; }
    A.update(dt);
    for (const [b, q] of this.saved) q.copy(b.quaternion);
    // procedural overlays
    const R = this.rig, k1 = dt || 1; _ax.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); // actor's left axis (+x local)
    _f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const turn = dt > 0 ? wrapAngle(this.yaw - this.lastYaw) / dt : 0; this.lastYaw = this.yaw;
    this.lean = damp(this.lean, clamp(turn * 0.05, -0.3, 0.3) * clamp(this.speedNow / 8), 6, k1);
    this.landT = Math.max(0, this.landT - dt * 4);
    A.root.updateMatrixWorld(true);
    const toW = (x, y, z) => _d.set(_ax.x * x + _f.x * z, y, _ax.z * x + _f.z * z).normalize();
    const arm = (side, u, f, w) => { const L_ = side === 'l'; aimBone(L_ ? R.lArm : R.rArm, L_ ? R.lFore : R.rFore, toW(u[0], u[1], u[2]), w); aimBone(L_ ? R.lFore : R.rFore, L_ ? R.lHand : R.rHand, toW(f[0], f[1], f[2]), w); };

    // throw / aim layer weight
    let tw = 0;
    this.aimAmt = damp(this.aimAmt, this.aiming && this.throwT < 0 ? 1 : 0, 12, k1);
    if (this.throwT >= 0) {
      this.throwT += dt; const t = this.throwT, rel = THROW.throw.rel;
      if (t < rel * 0.55) mixPose(POSE.aim, POSE.wind, easeOut(t / (rel * 0.55)), _pose);
      else if (t < rel) mixPose(POSE.wind, POSE.release, (t - rel * 0.55) / (rel * 0.45), _pose);
      else mixPose(POSE.release, POSE.follow, easeOut((t - rel) / 0.15), _pose);
      tw = Math.max(this.throwFrom, clamp(t / 0.1)) * (1 - smooth(this.throwDur * 0.6, this.throwDur, t));
      if (t >= this.throwDur) this.throwT = -1;
    } else if (this.aimAmt > 0.01) { mixPose(POSE.aim, POSE.wind, 0.15 + Math.sin(this.game.time * 3) * 0.1, _pose); tw = this.aimAmt; }

    if (this.mount) {
      const water = this.mountWater, fly = this.mountFly; const sp = clamp(this.speedNow / 24);
      const bob = water || fly ? Math.sin(this.game.time * 2) * 0.03 : Math.sin(this.phase * 1.6) * 0.07 * sp;
      A.root.position.y += Math.abs(bob) * 0.6; A.body.position.y = 0; A.body.rotation.z = fly ? (this.bank || 0) * 0.6 : -this.lean * 0.6; A.root.updateMatrixWorld(true);
      const spread = water ? 0.7 : 0.85;
      for (const sd of [1, -1]) {
        const th = sd > 0 ? R.lThigh : R.rThigh, sh = sd > 0 ? R.lShin : R.rShin, ft = sd > 0 ? R.lFoot : R.rFoot;
        aimBone(th, sh, toW(sd * spread, water ? -0.15 : -0.4, 0.8)); aimBone(sh, ft, toW(sd * 0.2, -1, water ? 0.3 : -0.2));
      }
      const pitch = (water ? 0.08 : 0.12 + sp * 0.3) + bob;
      rotateBoneWorld(R.spine, _ax, pitch * 0.6); rotateBoneWorld(R.spine1, _ax, pitch * 0.4); rotateBoneWorld(R.head, _ax, -pitch * 0.7);
      if (tw < 0.5) { arm('l', [0.3, -0.8, 0.5], [-0.25, -0.3, 1], 1); arm('r', [-0.3, -0.8, 0.5], [0.25, -0.3, 1], 1); }
      this.sneakAmt = 0;
    } else {
      const sneaking = A.curName.startsWith('sneak');
      this.sneakAmt = damp(this.sneakAmt || 0, this.crouch && sneaking ? 1 : 0, 10, k1);
      const dip = 0.16 * this.sneakAmt + 0.1 * this.landT * this.landT;
      A.body.position.y = -dip; A.body.rotation.z = -this.lean * 0.5;
      this.strafeAmt = damp(this.strafeAmt || 0, this.strafe || 0, 10, k1);
      A.root.updateMatrixWorld(true);
      const k = this.sneakAmt + this.landT * this.landT * 0.6;
      if (Math.abs(this.strafeAmt) > 0.01) { rotateBoneWorld(R.waist, _up, this.strafeAmt); rotateBoneWorld(R.spine, _up, -this.strafeAmt * 0.5); rotateBoneWorld(R.spine1, _up, -this.strafeAmt * 0.5); }
      if (k > 0.01) { rotateBoneWorld(R.lThigh, _ax, -0.55 * k); rotateBoneWorld(R.rThigh, _ax, -0.55 * k); rotateBoneWorld(R.lShin, _ax, 0.75 * k); rotateBoneWorld(R.rShin, _ax, 0.75 * k); rotateBoneWorld(R.lFoot, _ax, -0.2 * k); rotateBoneWorld(R.rFoot, _ax, -0.2 * k); rotateBoneWorld(R.spine, _ax, 0.12 * k); rotateBoneWorld(R.head, _ax, -0.4 * this.sneakAmt); }
    }
    if (tw > 0.01) {
      const m = this.mount ? 0.5 : 1;
      rotateBoneWorld(R.spine, _up, _pose[4] * 0.5 * tw * m); rotateBoneWorld(R.spine1, _up, _pose[4] * 0.5 * tw * m);
      rotateBoneWorld(R.spine, _ax, _pose[5] * tw * m); rotateBoneWorld(R.head, _up, -_pose[4] * 0.85 * tw * m);
      aimBone(R.rArm, R.rFore, toW(_pose[0].x, _pose[0].y, _pose[0].z), tw); aimBone(R.rFore, R.rHand, toW(_pose[1].x, _pose[1].y, _pose[1].z), tw);
      if (!this.mount) { aimBone(R.lArm, R.lFore, toW(_pose[2].x, _pose[2].y, _pose[2].z), tw * 0.9); aimBone(R.lFore, R.lHand, toW(_pose[3].x, _pose[3].y, _pose[3].z), tw * 0.9); }
    } else {
      // glance toward whatever has the trainer's attention
      const tg = this.game.battle?.enemy || this.game.target; let want = 0;
      if (tg && !A.oneShot && this.game.mode === 'play') { const r = wrapAngle(Math.atan2(tg.pos.x - this.pos.x, tg.pos.z - this.pos.z) - this.yaw); if (Math.abs(r) < 1.8) want = clamp(r, -1, 1); }
      this.lookYaw = damp(this.lookYaw, want, 5, k1);
      if (Math.abs(this.lookYaw) > 0.01) { rotateBoneWorld(R.neck, _up, this.lookYaw * 0.4); rotateBoneWorld(R.head, _up, this.lookYaw * 0.5); }
    }
    this.heldBall.visible = (this.throwT >= 0 ? this.throwT < THROW.throw.rel : this.aiming && !A.oneShot) && !!this.hand;
    if (this.heldBall.visible) { this.hand.getWorldPosition(this.heldBall.position); this.heldBall.position.y += 0.07; }
  }
  handPos(o) { if (this.hand) { this.hand.getWorldPosition(o); return o; } return o.copy(this.pos).setY(this.pos.y + 1.5); }
}
