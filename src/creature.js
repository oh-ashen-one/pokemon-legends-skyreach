import * as THREE from 'three';
import { Actor } from './models.js';
import { SPECIES, makeMon } from './data.js';
import { getHeight, lakeDist, L, inTallGrass, inBounds, biomeAt, lavaAt } from './terrain.js';
import { collide } from './foliage.js';
import { clamp, damp, dampAngle, rr, rand, lerp, smooth, wrapAngle } from './util.js';
import { SPR, pal } from './vfx.js';
import { splashFx } from './movefx.js';
const AURA = { fire: ['fire', SPR.glow], ghost: ['ghost', SPR.glow], electric: ['electric', SPR.spark], ice: ['ice', SPR.flake], fairy: ['fairy', SPR.star], psychic: ['psychic', SPR.star], poison: ['poison', SPR.bubble] };

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
export const groundY = (x, z) => (Math.abs(z - L.summit.z) < 47 && Math.hypot(x - L.summit.x, z - L.summit.z) < 47) ? L.summit.y + 0.06 : Math.max(getHeight(x, z), 0);

const FLYMAP = { idle: 'hover', battle: 'hoverBattle', walk: 'fly', run: 'flyFast', roar: 'flyRoar', attack: 'flyAttack', attack2: 'flyAttack', ranged: 'flyAttack', beam: 'flyBeam', beamStart: 'flyBeam', hit: 'flyHit', hit2: 'flyHit', notice: 'flyRoar', fidget: 'hover' };

export class Creature {
  constructor(game, id, mon, x, z, scaleMul = 1) {
    this.game = game; this.id = id; this.sp = SPECIES[id];
    this.mon = mon || makeMon(id, Math.round(rr(this.sp.levels[0], this.sp.levels[1])));
    this.scaleMul = scaleMul;
    this.actor = new Actor(id, this.sp.scale * scaleMul);
    if (this.mon.shiny) this.actor.setShiny(this.sp.hue || 2);
    this.pos = this.actor.root.position; this.pos.set(x, groundY(x, z), z);
    this.home = new THREE.Vector3(x, 0, z); this.yaw = rr(0, 6.28); this.vel = new THREE.Vector3();
    this.radius = this.sp.radius * scaleMul; this.height = this.actor.height;
    this.alt = 0; this.flying = false; this.state = 'idle'; this.timer = rr(0.5, 3); this.goal = new THREE.Vector3();
    this.alert = 0; this.aware = false; this.side = 'wild'; this.cds = [0, 0, 0, 0]; this.busy = 0; this.dodgeT = 0; this.invuln = 0; this.stun = 0;
    this.fxT = rr(0, 2); this.alive = true; this.speedNow = 0; this.orbit = rr(0, 6.28); this.leap = null; this.sink = 0;
    this.fxScale = clamp(this.height / 1.6, 0.75, 3);
    if (this.sp.water) { this.sink = id === 'lapras' ? 0.5 : 0.4; this.actor.blob.visible = false; if (!this.sp.base) this.sink = (this.actor.M.box.min.y + this.actor.M.size.y * (({ gyarados: 0.2, kyogre: 0.1, sharpedo: 0.22, dondozo: 0.3 })[id] ?? 0.4)) * 1.5 * scaleMul; }
    if (id === 'yveltal' || id === 'aerodactyl') { this.hoverer = true; this.lift = 1.2; this.actor.play('hover', 0); }
    if (!this.sp.base) { this.fxScale = clamp(this.height / 1.8, 0.8, 2.4); this.hover = ['meditate', 'haunt'].includes(this.sp.behavior); }
    if (id === 'rayquaza') this.actor.blob.visible = false;
    game.world.scene.add(this.actor.root);
    this.sync(0);
  }
  get center() { return _w.set(this.pos.x, this.pos.y + this.height * (this.id === 'rayquaza' ? 0.55 : 0.5), this.pos.z); }
  centerV(o = new THREE.Vector3()) { return o.copy(this.center); }
  muzzle(o = new THREE.Vector3()) {
    const b = this.actor.bone('jaw', 'Jaw', 'head', 'Head');
    if (b && this.height > 1.4) { b.getWorldPosition(o); o.x += Math.sin(this.yaw) * this.radius * 0.5; o.z += Math.cos(this.yaw) * this.radius * 0.5; return o; }
    return o.set(this.pos.x + Math.sin(this.yaw) * this.radius, this.pos.y + this.height * 0.55, this.pos.z + Math.cos(this.yaw) * this.radius);
  }
  anim(n) { if (this.hoverer && !this.flying) { const f = FLYMAP[n]; if (f && this.actor.has(f) && n !== 'faint') return f; }
    if (this.sp.air && !this.flying && this.state === 'battle') { if (n === 'walk') return 'fly'; if (n === 'run') return 'flyFast'; }
    if (this.flying && FLYMAP[n]) { const f = FLYMAP[n]; return this.actor.has(f) ? f : (this.actor.has('hover') ? 'hover' : n); } return n; }
  play(n, fade = 0.25, ts = 1) { this.actor.play(this.anim(n), fade, ts); }
  once(n, o) { return this.actor.once(this.anim(n), o); }
  faceTo(x, z, k, dt) { this.yaw = dampAngle(this.yaw, Math.atan2(x - this.pos.x, z - this.pos.z), k, dt); }
  distTo(p) { return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }

  canStand(x, z) {
    if (this.side !== 'wild' || this.state === 'battle') return inBounds(x, z, -10);
    const h = getHeight(x, z);
    if (this.sp.water) return h < -1.5;
    if (this.flying) return true;
    if (this.sp.base) return h > 0.4 && Math.abs(x) < 520 && Math.abs(z) < 520;
    return (h > 0.3 || (h > -0.9 && biomeAt(x, z) === 'swamp')) && inBounds(x, z, 15) && lavaAt(x, z) < 0.3;
  }
  // move toward point; returns remaining distance
  moveTo(x, z, speed, dt, turn = 8) {
    const dx = x - this.pos.x, dz = z - this.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.05) { this.speedNow = 0; return d; }
    this.faceTo(x, z, turn, dt);
    const step = Math.min(d, speed * dt); const nx = this.pos.x + dx / d * step, nz = this.pos.z + dz / d * step;
    if (!this.canStand(nx, nz)) { this.speedNow = 0; return -1; }
    if (this.side === 'wild' && this.state !== 'battle' && this.state !== 'chase' && !this.flying && !this.sp.water && step > 1e-4 && Math.abs(getHeight(nx, nz) - getHeight(this.pos.x, this.pos.z)) / step > 1.1) { this.speedNow = 0; return -1; }
    this.pos.x = nx; this.pos.z = nz; this.speedNow = speed;
    if (!this.flying && !this.sp.boss && !this.alpha) collide(this.pos, this.radius * 0.7);
    return d - step;
  }
  loco(runAt = 3.5) {
    const s = this.speedNow;
    if (s < 0.2) this.play(this.state === 'battle' ? 'battle' : 'idle');
    else if (s < runAt * Math.max(0.7, this.sp.speed / 7)) this.play('walk', 0.2, clamp(s / (this.sp.speed * 0.35), 0.7, 1.6));
    else this.play('run', 0.15, clamp(s / this.sp.speed, 0.75, 1.5));
  }
  sync(dt) {
    const g = this.game.groundAt ? this.game.groundAt(this.pos.x, this.pos.z) : groundY(this.pos.x, this.pos.z);
    let y = Math.max(g, 0) + this.alt + (this.hop || 0) + (this.lift || 0);
    if (g < 0 && !this.flying) y -= this.sp.water ? this.sink * (this.sp.scale / 1.5) : Math.min(-g, this.height * 0.35);
    this.pos.y = dt && !this.leap ? (Math.abs(y - this.pos.y) > 4 ? y : damp(this.pos.y, y, this.alt > 0 || this.hop ? 30 : 18, dt)) : y;
    this.actor.root.rotation.y = this.yaw;
  }
  pickGoal(range) {
    for (let i = 0; i < 10; i++) {
      const a = rr(0, 6.283), d = rr(range * 0.3, range); const x = this.home.x + Math.cos(a) * d, z = this.home.z + Math.sin(a) * d;
      if (this.canStand(x, z) && Math.abs(getHeight(x, z) - getHeight(this.pos.x, this.pos.z)) < Math.max(4, Math.hypot(x - this.pos.x, z - this.pos.z) * 0.5)) { this.goal.set(x, 0, z); return true; }
    }
    return false;
  }
  setState(s, t = 0) { this.state = s; this.timer = t; }

  // ---------------- wild behaviour ----------------
  updateWild(dt) {
    const G = this.game, P = G.player, sp = this.sp; const d = this.distTo(P.pos);
    this.timer -= dt; this.fxT -= dt; this.speedNow = 0;
    if (this.state === 'caught' || this.state === 'held') return;

    // perception
    this.graceT = (this.graceT || 0) - dt;
    if (this.graceT <= 0 && !['flee', 'chase', 'sleep', 'notice', 'return', 'fainted'].includes(this.state) && !sp.boss && !this.alpha && G.mode === 'play') {
      let range = sp.temper === 'bold' ? 20 : sp.temper === 'shy' ? 17 : 9;
      if (this.flying) range = 26;
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); const facing = ((P.pos.x - this.pos.x) * fx + (P.pos.z - this.pos.z) * fz) / Math.max(d, 0.01);
      let vis = facing > 0.2 ? 1 : facing > -0.5 ? 0.5 : 0.25;
      if (P.crouch) vis *= 0.45; if (P.hidden) vis *= 0.12; if (P.sprinting || P.mount) vis *= 1.6; if (P.speedNow < 0.5) vis *= 0.6;
      if (sp.behavior === 'daze' || sp.behavior === 'splash') vis *= 0.3;
      if (sp.behavior === 'lurk') { range = 13; vis = 1.6; } else if (sp.behavior === 'guard') range = 16; else if (sp.behavior === 'meditate') vis *= 0.6;
      if (P.mountFly) vis = 0;
      const eff = range * (P.hidden ? 0.35 : 1);
      if (d < eff && !(G.battle && sp.temper !== 'shy')) this.alert += dt * vis * (1.6 - d / eff) * 1.3 + (d < 2.5 && !P.hidden ? 2 * dt : 0);
      else this.alert -= dt * 0.25;
      this.alert = clamp(this.alert);
      if (this.alert >= 1 && !this.aware) this.notice();
    } else if (this.state === 'sleep' && d < 5 && (P.sprinting || P.mount) && G.mode === 'play') { this.alert += dt; if (this.alert > 1) this.wake(); }

    switch (this.state) {
      case 'idle': this.idleBehaviour(dt); break;
      case 'move': {
        const r = this.moveTo(this.goal.x, this.goal.z, this.moveSpeed, dt, 6); this.loco();
        if (r < 0.3 || this.timer < 0) this.arrive();
        break;
      }
      case 'act': if (this.timer <= 0) { this.actor.stopOnce(); this.setState('idle', rr(0.5, 2)); } break;
      case 'sleep':
        this.play('sleep', 0.5);
        if (this.fxT <= 0 && d < 60) { this.fxT = 1.3; const h = this.actor.bonePos(['head', 'Head'], _v); G.vfx.P(G.vfx.alpha, h, { oy: 0.6, vx: 0.4, vy: 0.9, c0: G.vfx.white, s0: 0.4 * this.fxScale, s1: 1.0 * this.fxScale, life: 2.6, spr: SPR.z, rot: -0.2, fin: 0.2 }); }
        if (sp.behavior !== 'sleep' && this.timer <= 0) this.wake(true);
        break;
      case 'notice':
        this.faceTo(P.pos.x, P.pos.z, 10, dt);
        if (this.timer <= 0) {
          if (sp.temper === 'shy') { this.setState('flee', 5); }
          else if (sp.temper === 'bold') { this.setState('chase', 10); }
          else this.setState('idle', 2);
        }
        break;
      case 'flee': {
        _v.set(this.pos.x - P.pos.x, 0, this.pos.z - P.pos.z).normalize();
        const r = this.moveTo(this.pos.x + _v.x * 5 + Math.sin(this.timer) * 2, this.pos.z + _v.z * 5, sp.speed * 1.05, dt); this.loco();
        if (r < 0 || this.timer <= 0 || d > 45) { this.home.set(this.pos.x, 0, this.pos.z); this.calm(); }
        break;
      }
      case 'chase': {
        if (G.battle || this.timer <= 0 || d > 50 || G.mode !== 'play') { this.calm(); break; }
        if (this.flying) { this.alt = damp(this.alt, 0, 1.5, dt); if (this.alt < 1) { this.alt = 0; this.flying = false; G.vfx.smoke(this.pos, 10, { ring: true, speed: 6, size: 2 }); } }
        if (d > 7 + this.radius) { const r = this.moveTo(P.pos.x, P.pos.z, sp.speed * (this.flying ? 1.6 : 0.85), dt); this.loco(); if (r < 0) this.calm(); }
        else if (!this.flying) { this.play('battle'); this.faceTo(P.pos.x, P.pos.z, 8, dt); G.startBattle(this, true); }
        break;
      }
      case 'soar': this.soar(dt); break;
      case 'roam': this.roam(dt); break;
      case 'leap': break;
    }
    if (this.aware && this.state !== 'chase' && this.state !== 'flee' && this.state !== 'notice' && d > 30) this.calm();
    this.ambient(dt, d);
    if (this.leap) this.updateLeap(dt);
    this.sync(dt);
  }
  calm() { this.aware = false; this.alert = 0; this.provoked = false; if (this.route && !this.flying && this.sp.behavior !== 'soar') { this.setState('roam', 0); return; } if (this.sp.behavior === 'soar') { this.flying = true; this.setState('soar', rr(20, 40)); } else this.setState('idle', 1); }
  notice() {
    this.aware = true; this.actor.stopOnce(); this.actor.u.uFade.value = 1;
    if (this.sp.temper === 'calm') { this.once('notice', { dur: 1 }); this.setState('notice', 1.2); return; }
    this.setState('notice', this.sp.temper === 'bold' ? 1.1 : 0.6);
    this.once(this.sp.temper === 'bold' ? 'roar' : 'notice', { dur: this.timer + 0.2 });
    this.game.onNoticed(this);
  }
  wake(quiet) {
    this.once('wake', { dur: 1.4 }); this.alert = 0;
    if (quiet) { this.setState('act', 1.4); return; }
    this.aware = true; this.setState('chase', 12); this.busy = 0; this.game.onNoticed(this);
  }
  go(range, speed) { if (this.roam6) range = Math.min(range, this.roam6); if (this.pickGoal(range)) { this.moveSpeed = speed; this.setState('move', 8); } else this.timer = 1; }
  arrive() {
    const b = this.sp.behavior;
    if (b === 'scurry') { this.setState('idle', rr(0.4, 1.6)); if (rand() < 0.4) this.once('fidget', { dur: 1.2 }); }
    else if (b === 'graze') { this.play('eat'); this.setState('act', rr(3, 6)); }
    else if (b === 'play' && rand() < 0.6) { this.once('cheer'); this.setState('act', 1.5); }
    else this.setState('idle', rr(1.5, 4));
  }
  idleBehaviour(dt) {
    const b = this.sp.behavior, sp = this.sp, G = this.game;
    if (b === 'haunt') { this.hop = 0.25 + Math.sin(G.time * 2 + this.orbit) * 0.15; }
    if (b === 'meditate') this.hop = damp(this.hop || 0, this.aware ? 0.1 : 0.6 + Math.sin(G.time * 1.5 + this.orbit) * 0.2, 2, dt);
    if (b === 'lurk' && !this.aware) this.actor.u.uFade.value = damp(this.actor.u.uFade.value, 0.45, 2, dt);
    this.play(this.aware && sp.temper !== 'shy' ? 'battle' : 'idle');
    if (this.aware && sp.temper === 'calm') this.faceTo(G.player.pos.x, G.player.pos.z, 3, dt);
    if (b === 'splash') { if (this.timer <= 0) { this.startLeap(); } return; }
    if (this.timer > 0) return;
    const r = rand();
    switch (b) {
      case 'sleep': this.setState('sleep', 1e9); break;
      case 'soar': this.flying = true; this.setState('soar', rr(25, 45)); break;
      case 'scurry': this.go(14, sp.speed * rr(0.8, 1.2)); if (rand() < 0.3) G.vfx.burst(this.center, sp.base ? 'electric' : sp.types[0], 6, { speed: 4, size: 0.15, life: 0.25 }); break;
      case 'graze': if (r < 0.5) { this.play('eat'); this.setState('act', rr(3, 6)); } else if (r < 0.6) this.setState('sleep', rr(10, 20)); else this.go(10, sp.speed * 0.35); break;
      case 'play': if (r < 0.25) { this.once('cheer'); this.setState('act', 1.6); } else this.go(14, sp.speed * (r < 0.6 ? 0.9 : 0.35)); break;
      case 'daze': if (r < 0.6) { const t = this.once('fidget'); this.setState('act', t || 2); } else this.go(6, sp.speed * 0.4); break;
      case 'cruise': this.go(50, sp.speed * 0.5); this.timer = 14; break;
      case 'patrol': if (r < 0.2) { this.once('roar'); this.setState('act', 2); } else this.go(35, sp.speed * (r < 0.6 ? 0.8 : 0.25)); break;
      case 'prowl': if (r < 0.25) { this.once('roar'); this.setState('act', 2); } else this.go(20, sp.speed * 0.25); break;
      case 'train': if (r < 0.65) { const m = ['attack', 'attack2', 'ranged'][Math.floor(rand() * 3)]; this.once(m, { dur: 1.3 }); this.setState('act', 1.6); G.vfx.after(0.5, () => { if (this.alive && this.distTo(G.player.pos) < 80) G.vfx.burst(this.muzzle(_v), 'fighting', 10, { speed: 5, size: 0.25 }); }); } else this.go(10, sp.speed * 0.3); break;
      case 'guard': if (r < 0.3) { this.once(rand() < 0.5 ? 'roar' : 'fidget', { dur: 2 }); this.setState('act', 2.2); } else if (r < 0.6) { this.yaw += rr(-1.2, 1.2); this.timer = rr(3, 6); } else this.go(6, sp.speed * 0.25); break;
      case 'meditate': if (r < 0.25) this.phase(); else if (r < 0.5) this.go(10, sp.speed * 0.25); else { this.timer = rr(4, 8); if (this.distTo(G.player.pos) < 60) G.vfx.ringFx(this.pos, sp.types[0], 3, 1.2, 0.8); } break;
      case 'lurk': if (r < 0.25) { this.actor.u.uFade.value = 1; this.go(8, sp.speed * 0.2); } else this.timer = rr(4, 9); break;
      case 'herd': this.go(30, sp.speed * 0.7); break;
      case 'haunt': if (r < 0.35) { this.once('fidget'); this.setState('act', 2); } else if (r < 0.55) this.phase(); else this.go(16, sp.speed * 0.4); break;
      default: if (r < 0.25) { const t = this.once('fidget'); this.setState('act', t); } else if (r < 0.32 && G.world.sky.isNight) this.setState('sleep', 20); else this.go(14, sp.speed * 0.35);
    }
  }
  phase() { // Gengar melts into shadow and reappears
    this.setState('act', 1.6); const G = this.game; const c = this.centerV();
    if (this.sp.behavior === 'meditate') { G.vfx.burst(c, this.sp.types[0], 24, { speed: 5, spr: SPR.star, stretch: 0, size: 0.5 }); G.vfx.glow(c, this.sp.types[0], 4, 0.4); } else G.vfx.smoke(c, 10, { color: 0x2a1040, size: 2.2, a: 0.7 });
    G.vfx.fx(1.4, t => { this.actor.u.uFade.value = t < 0.4 ? 1 - t / 0.4 : t > 0.6 ? (t - 0.6) / 0.4 : 0; if (t >= 0.5 && !this._ph) { this._ph = true; if (this.state === 'act' && this.pickGoal(14)) { this.pos.x = this.goal.x; this.pos.z = this.goal.z; this.sync(0); } } }, { end: () => { this._ph = false; this.actor.u.uFade.value = 1; } });
  }
  startLeap() {
    const a = rr(0, 6.28); let tx = this.pos.x + Math.cos(a) * 4, tz = this.pos.z + Math.sin(a) * 4;
    if (!this.canStand(tx, tz) || Math.hypot(tx - this.home.x, tz - this.home.z) > 25) { tx = lerp(this.pos.x, this.home.x, 0.3); tz = lerp(this.pos.z, this.home.z, 0.3); }
    this.leap = { t: 0, d: rr(0.9, 1.2), fx: this.pos.x, fz: this.pos.z, tx, tz, h: rr(1.8, 3.2) }; this.yaw = Math.atan2(tx - this.pos.x, tz - this.pos.z);
    this.setState('leap'); this.actor.play('leap', 0.1);
    if (this.distTo(this.game.world.camera.position) < 120) { splashFx(this.game.vfx, _v.set(this.pos.x, 0, this.pos.z), 0.8); this.game.sfxAt('splash', this.pos, 0.5); }
  }
  updateLeap(dt) {
    const l = this.leap; l.t += dt / l.d; const t = Math.min(1, l.t);
    this.pos.x = lerp(l.fx, l.tx, t); this.pos.z = lerp(l.fz, l.tz, t); this.hop = Math.sin(t * Math.PI) * l.h;
    this.actor.body.rotation.x = lerp(-1.0, 1.0, t);
    if (t >= 1) { this.leap = null; this.hop = 0; this.actor.body.rotation.x = 0; if (this.state === 'leap') this.setState('idle', rr(0.8, 4));
      if (this.distTo(this.game.world.camera.position) < 120) { splashFx(this.game.vfx, _v.set(this.pos.x, 0, this.pos.z), 1); this.game.sfxAt('splash', this.pos, 0.6); } }
  }
  // Roaming legendaries travel between waypoints across the region.
  roam(dt) {
    const w = this.route[this.leg % this.route.length]; const d = Math.hypot(w[0] - this.pos.x, w[1] - this.pos.z);
    if (d < 5) { this.leg++; if (this.leg % 9 === 0) this.restT = rr(5, 10); return; }
    if (this.restT > 0) { this.restT -= dt; this.play('idle'); if (rand() < dt * 0.15) this.once('roar', { dur: 2 }); return; }
    const sp = this.sp.speed * 0.8; const nx = this.pos.x + (w[0] - this.pos.x) / d * sp * dt, nz = this.pos.z + (w[1] - this.pos.z) / d * sp * dt;
    this.faceTo(w[0], w[1], 3, dt); this.pos.x = nx; this.pos.z = nz; this.speedNow = sp; this.home.set(nx, 0, nz); this.loco();
  }
  soar(dt) {
    if (this.route) { const w = this.route[this.leg % this.route.length]; const d = Math.hypot(w[0] - this.home.x, w[1] - this.home.z); if (d < 10) this.leg++; else { this.home.x += (w[0] - this.home.x) / d * 9 * dt; this.home.z += (w[1] - this.home.z) / d * 9 * dt; } }
    this.orbit += dt * 0.16; const R = 55 + Math.sin(this.orbit * 0.7) * 20;
    const tx = this.home.x + Math.cos(this.orbit) * R, tz = this.home.z + Math.sin(this.orbit) * R;
    const targetAlt = 26 + Math.sin(this.orbit * 1.3) * 8;
    const gy = groundY(this.pos.x, this.pos.z); const wantY = Math.max(groundY(this.home.x, this.home.z), gy) + targetAlt;
    this.flyY = damp(this.flyY ?? this.pos.y, wantY, 0.8, dt); this.alt = Math.max(0.5, this.flyY - gy);
    const before = this.yaw; this.moveTo(tx, tz, this.route ? 18 : 13, dt, 1.5);
    this.actor.body.rotation.z = damp(this.actor.body.rotation.z, clamp(-wrapAngle(this.yaw - before) / Math.max(dt, 1e-3) * 0.8, -0.6, 0.6), 3, dt);
    this.play(Math.sin(this.orbit * 2) > 0.3 ? 'run' : 'walk', 0.5);
    if (this.fxT <= 0) { this.fxT = rr(8, 16); if (this.distTo(this.game.player.pos) < 150) this.game.cryAt(this, 0.6); }
  }
  ambient(dt, d) {
    if (d > 70) return; const G = this.game;
    if (!this.flying && this.actor.body.rotation.z) this.actor.body.rotation.z = damp(this.actor.body.rotation.z, 0, 5, dt);
    this.ambT = (this.ambT || 0) - dt; if (this.ambT > 0) return;
    if (this.id === 'gengar') { this.ambT = 0.12; G.vfx.P(G.vfx.add, this.pos, { ox: rr(-1, 1), oy: rr(0, 1.5), oz: rr(-1, 1), vy: 0.8, c0: pal('ghost')[1], c1: pal('ghost')[0], k: 1.5, s0: 0.5, s1: 0, life: 1.2, spr: SPR.glow }); }
    else if (this.id === 'charmander' || this.id === 'charizard') { this.ambT = 0.1; const b = this.actor.bone('tail_07', 'tail_06'); if (b) { b.getWorldPosition(_v); G.vfx.P(G.vfx.add, _v, { oy: 0.2, vx: rr(-0.3, 0.3), vy: rr(1, 2), vz: rr(-0.3, 0.3), c0: pal('fire')[2], c1: pal('fire')[0], k: 3, s0: 0.12 * this.fxScale, s1: 0, life: 0.7 }); } }
    else if (this.mon.shiny) { this.ambT = 0.12; const s = this.radius + 0.4; G.vfx.P(G.vfx.add, this.pos, { ox: rr(-s, s), oy: rr(0, this.height), oz: rr(-s, s), vy: 0.4, c0: pal('gold')[2], c1: pal('gold')[1], k: 4, s0: 0.5, s1: 0, life: 0.8, spr: SPR.star }); }
    else if (this.aura) { this.ambT = 0.07; const s = this.radius + 0.5, p = pal(this.aura); G.vfx.P(G.vfx.add, this.pos, { ox: rr(-s, s), oy: rr(0, this.height), oz: rr(-s, s), vy: rr(1, 2.5), c0: p[2], c1: p[1], k: 2.5, s0: 0.45 * Math.min(2, this.fxScale), s1: 0, life: 1.3, spr: SPR.glow }); }
    else if (this.sp.water && this.speedNow > 0.5) { this.ambT = 0.5; G.world.water.ripple(this.pos.x, this.pos.z, 0.6); }
    else if (this.id === 'arcanine' && this.speedNow > 6) { this.ambT = 0.15; G.vfx.smoke(this.pos, 1, { size: 1.2, speed: 1, life: 0.8, a: 0.3, color: 0xb0a080 }); }
    else if (!this.sp.base && d < 45 && (AURA[this.sp.types[0]] || AURA[this.sp.types[1]])) { const [pk, spr] = AURA[this.sp.types[0]] || AURA[this.sp.types[1]]; this.ambT = pk === 'electric' ? rr(0.3, 1.5) : 0.3; const s = this.radius; G.vfx.P(G.vfx.add, this.pos, { ox: rr(-s, s), oy: rr(this.height * 0.2, this.height), oz: rr(-s, s), vy: pk === 'ice' ? -0.4 : 0.9, c0: pal(pk)[2], c1: pal(pk)[1], k: 2, s0: 0.22, s1: 0, life: 1, spr }); }
    else this.ambT = 1;
  }
  remove() { this.alive = false; this.actor.dispose(); }
}
