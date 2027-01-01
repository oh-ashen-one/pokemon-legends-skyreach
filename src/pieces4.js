// Set pieces: chases, stealth, escorts, defences, escapes, timed rushes, gauntlets and races.
// Each exposes goal() for the objective marker and for playtest bots.
import * as THREE from 'three';
import { SPECIES, makeMon } from './data.js';
import { Creature, groundY } from './creature.js';
import { loadModel, modelReady, MODELS } from './models.js';
import { getHeight, trails, PATHS, ascentPath, lavaAt } from './terrain.js';
import { standable } from './expansion.js';
import { MOUNTS } from './player.js';
import { prop, beacon, gate, cone, wall, avalanche, groundRing } from './props4.js';
import { SPR } from './vfx.js';
import { esc, keys } from './ui4.js';
import { INPUT } from './input.js';
import { clamp, lerp, rr, rand, wrapAngle, dampAngle } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const d2 = (p, x, z) => Math.hypot(p.x - x, p.z - z);
const bar = (f, c = '#ffd23a') => `<div class="bar"><i style="width:${Math.round(clamp(f) * 100)}%;background:${c}"></i></div>`;
const clock = t => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;

export function pathPts(id) {
  if (id === 'asc') return ascentPath;
  if (/^p\d$/.test(id)) { const P = PATHS[+id[1]], o = []; for (let i = 0; i < P.length - 1; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 4); for (let k = 0; k < n; k++) o.push([lerp(ax, bx, k / n), lerp(az, bz, k / n)]); } o.push(P[P.length - 1]); return o; }
  return trails.find(t => t.id === id).pts;
}
export function pathAt(id, f) { const p = pathPts(id); return p[clamp(Math.round(f * (p.length - 1)), 0, p.length - 1)]; }
// A stretch of trail addressed by distance travelled.
export class Route {
  constructor(def) {
    this.pts = []; for (const [id, a, b] of Array.isArray(def[0]) ? def : [def]) { const p = pathPts(id), i = Math.round(a * (p.length - 1)), j = Math.round(b * (p.length - 1)); this.pts.push(...(i <= j ? p.slice(i, j + 1) : p.slice(j, i + 1).reverse()).map(q => [q[0], q[1]])); }
    this.acc = [0]; for (let k = 1; k < this.pts.length; k++) this.acc.push(this.acc[k - 1] + Math.hypot(this.pts[k][0] - this.pts[k - 1][0], this.pts[k][1] - this.pts[k - 1][1])); this.len = this.acc[this.acc.length - 1];
  }
  at(s) { s = clamp(s, 0, this.len); let k = 1; while (k < this.acc.length - 1 && this.acc[k] < s) k++; const a = this.pts[k - 1], b = this.pts[k], L = this.acc[k] - this.acc[k - 1] || 1, t = (s - this.acc[k - 1]) / L; return { x: lerp(a[0], b[0], t), z: lerp(a[1], b[1], t), yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) }; }
  near(p, from = 0) { let best = from, bd = 1e9; for (let k = 0; k < this.pts.length; k++) { if (Math.abs(this.acc[k] - from) > 80) continue; const d = d2(p, this.pts[k][0], this.pts[k][1]); if (d < bd) { bd = d; best = this.acc[k]; } } return best; }
}

class Piece {
  constructor(S, R) { this.S = S; this.R = R; this.t = R.t; this.g = S.g; this.A = S.A; this.objs = []; this.npcs = []; this.mons = []; this.time = 0; this.tries = R.tries || 0; this.ease = Math.max(0.6, 1 - this.tries * 0.12) * (this.A.diff.dmg < 1 ? 0.85 : this.A.diff.dmg > 1.2 ? 1.08 : 1); this.music = 'chase'; }
  get P() { return this.g.player; }
  add(m, x, z, dy = 0, fx) { m.position.set(x, Math.max(0, this.g.groundAt(x, z)) + dy, z); (fx ? this.g.world.fxScene : this.g.world.scene).add(m); this.objs.push(m); return m; }
  mark(x, z, c = 0xffc040) { const b = this.add(beacon(c), x, z, 0, true); const r = groundRing(c, 3); b.add(r); r.position.y = 0.3; return b; }
  npc(who, x, z, yaw = 0) { const n = this.S.tempNpc(who, x, z, yaw); n.ctl = true; this.npcs.push(n); return n; }
  mon(id, lv, x, z, o) { const c = this.S.foe(id, lv, x, z, { ...o, onDown: c => this.down?.(c) }); if (c) this.mons.push(c); return c; }
  hud(text, extra = '') { if (INPUT.pad) text = text.replace('hold [Shift]', this.P.mount ? 'hold [Shift@ride]' : 'press [Shift]'); this.g.ui3.setEvent(`<b>${esc(this.t.title)}</b><span>${keys(text)}</span>${extra}`); }
  win() { if (this.over) return; this.over = true; this.S.pieceEnd(this, true); }
  fail(msg) { if (this.over) return; this.over = true; this.S.pieceEnd(this, false, msg); }
  topSpeed() { const k = this.g.x.mountFor('land'); return k ? MOUNTS[k].speed[1] : 10.5; }
  lend() { const k = this.g.x.mountFor('land'); if (k && !this.P.mount) this.P.toggleMount(k); }
  clear() { for (const o of this.objs) o.removeFromParent(); for (const n of this.npcs) this.S.dropNpc(n); for (const c of this.mons) if (c.alive && c.mon.hp > 0) { if (this.g.battle?.enemy === c) this.g.endBattle('flee'); this.g.removeCreature(c); } this.objs = []; this.npcs = []; this.mons = []; this.cleanup?.(); }
  update(dt) { this.time += dt; if (!this.over) this.tick(dt); }
  onLost() { this.fail('You were driven back.'); }
}

// Run down a fleeing target. Its pace bends so a determined pursuer always closes in.
class Chase extends Piece {
  async load() { await (this.t.mon ? loadModel(this.t.mon) : loadModel(this.S.npcKey(this.t.who))); }
  start() {
    const R = this.R0 = new Route(this.t.route); this.s = 14; this.lost = 0; const p = R.at(this.s);
    if (this.t.mon) { const id = this.t.mon; this.c = new Creature(this.g, id, makeMon(id, 50), p.x, p.z, 3 / (MODELS[id].size.y * SPECIES[id].scale)); this.c.actor.setGlow(0xff4060, 0.5); }
    else this.n = this.npc(this.t.who, p.x, p.z, p.yaw);
    this.base = (this.t.speed || 15) * this.ease; this.lend(); this.beam = this.mark(p.x, p.z, 0xff5040); this.beam.scale.set(2, 1, 2); if (this.n) { this.n.show(); this.n.actor?.setGlow(0xff3020, 0.8); }
  }
  get pos() { return (this.c || this.n).pos; }
  goal() { return this.pos; }
  tick(dt) {
    const R = this.R0, d = d2(this.P.pos, this.pos.x, this.pos.z), f = this.s / R.len;
    // Pull away early, tire toward the end.
    // Hold a lead that shrinks along the route; sprinting closes it, dawdling opens it.
    const top = this.P.mount ? this.topSpeed() : 9.5, want = lerp(26, 0, clamp((f - 0.1) / 0.8)) * this.ease;
    let sp = clamp(top * 0.75 + (want - d) * 0.5, top * 0.35, top * 1.2); if (f > 0.85) sp = Math.min(sp, top * 0.65);
    this.s = Math.min(R.len, this.s + sp * dt); const p = R.at(this.s), moving = this.s < R.len;
    if (this.c) { const c = this.c; c.pos.x = p.x; c.pos.z = p.z; c.yaw = dampAngle(c.yaw, p.yaw, 8, dt); c.play(moving ? 'run' : 'idle', 0.2, 1.3); c.sync(dt); c.actor.update(dt); }
    else { const n = this.n; n.pos.x = p.x; n.pos.z = p.z; n.yaw = dampAngle(n.yaw, p.yaw, 8, dt); n.actor?.play(moving ? 'run' : 'idle', 0.2, 1.6); }
    this.beam.position.set(p.x, groundY(p.x, p.z), p.z);
    if (rand() < dt * 10 && moving) this.g.vfx.smoke(this.pos, 1, { size: 1.2, a: 0.3, color: 0xc8b898 });
    this.lost = d > 110 ? this.lost + dt : 0;
    this.hud(this.lost > 0 ? `You’re losing them! ${Math.ceil(6 - this.lost)}` : `${Math.round(d)} m behind · hold [Shift] to wear them down`, bar(1 - f / 0.85, '#ff7050'));
    if ((d < 5 && f > 0.75) || (!moving && d < 8)) return this.win();
    if (this.lost > 6) this.fail('They got away.');
  }
  cleanup() { this.c?.remove(); }
}

// Slip past patrolling sentries. Bushes hide you.
class Stealth extends Piece {
  async load() { await Promise.all(['grunt', 'gruntf'].map(w => loadModel(this.S.npcKey(w)))); }
  start() {
    this.music = 'cult'; const [x, z, ry] = this.S.loc(this.t.at); this.o = { x, z, ry }; if (this.P.mount) this.P.dismount(true);
    const at = (lx, lz) => this.A.freeNear(x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry));
    this.from = at(0, 34); this.to = at(0, -30); this.P.place(this.from[0], this.from[1], ry + Math.PI); this.g.cam.yaw = ry; this.g.snapCam = true; this.g.recall(true);
    this.chest = this.add(prop('chest', 0xffc040), ...this.to); this.mark(...this.to);
    this.cover = [[-4, 24], [3, 11.5], [-3, 0.5], [3, -10.5], [-2, -22]].map(([a, b]) => { const p = at(a, b); this.add(prop('bush'), ...p); return { x: p[0], z: p[1] }; });
    this.guards = [[17, 1], [6, -1], [-5, 1], [-16, -1]].map(([lz, dir], i) => { const a = at(-18 * dir, lz), b = at(18 * dir, lz); const n = this.npc(i % 2 ? 'gruntf' : 'grunt', a[0], a[1]); const c = cone(12, 0.55); this.add(c, a[0], a[1], 0.6, true); return { n, a, b, k: 1, wait: i * 0.7, c }; });
    this.alert = 0;
  }
  goal() { return { x: this.to[0], z: this.to[1] }; }
  hidden() { return this.cover.some(c => d2(this.P.pos, c.x, c.z) < 3); }
  sees(G, x, z) { const n = G.n, d = Math.hypot(x - n.pos.x, z - n.pos.z); if (d > 12 * (this.P.crouch ? 0.75 : 1)) return 0; if (d < 2.2) return 2; return Math.abs(wrapAngle(Math.atan2(x - n.pos.x, z - n.pos.z) - n.yaw)) < 0.55 ? 1.5 - d / 12 : 0; }
  tick(dt) {
    const P = this.P; if (P.mount) P.dismount(true); let seen = 0; const hid = this.hidden();
    for (const G of this.guards) { const n = G.n, tg = G.k ? G.b : G.a;
      if (G.wait > 0) { G.wait -= dt; n.actor?.play('idle'); } else if (n.walk(tg[0], tg[1], 2.6, dt)) { G.k ^= 1; G.wait = 2.5; }
      G.c.position.set(n.pos.x, n.pos.y + 0.6, n.pos.z); G.c.rotation.y = n.yaw; const s = hid ? 0 : this.sees(G, P.pos.x, P.pos.z); G.c.material.color.setHex(s ? 0xff3020 : 0xffc040); seen = Math.max(seen, s); }
    this.alert = clamp(this.alert + (seen ? dt * seen * 0.9 * this.ease * (P.sprinting ? 1.5 : 1) : -dt * 0.3)); this.hide = hid;
    this.hud(hid ? 'Hidden in the bushes' : seen ? 'A sentry is looking your way!' : 'Stay out of the cones of sight. [C] to sneak', bar(this.alert, '#ff4030'));
    if (d2(P.pos, ...this.to) < 3.5) return this.win();
    if (this.alert >= 1) { this.g.audio.sfx('notice'); this.fail('A sentry spotted you!'); }
    else if (d2(P.pos, this.o.x, this.o.z) > 90) this.fail('You left the area.');
  }
  // For bots: wait in cover while the way ahead is watched.
  botGoal() { const P = this.P.pos, g = this.goal(); if (this.time > 150) return g; const hops = [...this.cover, g]; this.hop ||= 0; const h = hops[this.hop];
    if (d2(P, h.x, h.z) > 1.2) return h; const nx = hops[this.hop + 1]; if (!nx) return g;
    for (let k = 0.2; k <= 1; k += 0.2) { const x = lerp(h.x, nx.x, k), z = lerp(h.z, nx.z, k); if (this.guards.some(G => this.sees(G, x, z) || d2(G.n.pos, x, z) < 6)) return null; }
    this.hop++; return nx; }
  cleanup() { this.g.sendOut(true); }
}

class Escort extends Piece {
  async load() { await Promise.all([loadModel(this.S.npcKey(this.t.who)), ...this.t.ambush.flat().map(id => loadModel(this.S.form(id, this.t.lv)))]); }
  start() { this.music = null; const R = this.R0 = new Route(this.t.route); this.s = 0; const p = R.at(0), e = R.at(R.len); this.n = this.npc(this.t.who, p.x, p.z, p.yaw); this.mark(e.x, e.z, 0x60e0ff); this.amb = 0; this.foes = []; this.noMount = true; }
  goal() { return this.foes.find(c => c.alive && c.mon.hp > 0)?.pos || this.n.pos; }
  botGoal() { const f = this.foes.find(c => c.alive && c.mon.hp > 0); return f ? f.pos : this.R0.at(this.s + 6); }
  tick(dt) {
    const R = this.R0, n = this.n, d = d2(this.P.pos, n.pos.x, n.pos.z); this.foes = this.foes.filter(c => c.alive && c.mon.hp > 0);
    if (this.foes.length) { n.actor?.play('idle'); n.face(this.foes[0].pos, dt); this.hud(`Ambush! Drive them off (${this.foes.length} left)`); if (!this.g.battle && !this.A.busy && (this.gap -= dt) <= 0) this.S.engage(this.foes[0]); return; }
    if (this.amb < this.t.ambush.length && this.s > R.len * (this.amb + 1) / (this.t.ambush.length + 1)) { const p = R.at(this.s + 14); this.foes = this.t.ambush[this.amb++].map((id, i) => this.mon(id, this.t.lv, p.x + (i ? 4 : -4), p.z + 2, { hp: 1.3 })).filter(Boolean); this.gap = 1.2; this.g.audio.sfx('notice'); this.g.ui.toast('Ambush!', { kind: 'warn' }); return; }
    if (d < 16) { this.s = Math.min(R.len, this.s + 5.2 * dt); const p = R.at(this.s); n.pos.x = p.x; n.pos.z = p.z; n.yaw = dampAngle(n.yaw, p.yaw, 8, dt); n.actor?.play('run', 0.2, 1); this.hud(`Stay close to ${n.name}`, bar(this.s / R.len, '#60e0ff')); }
    else { n.actor?.play('idle'); n.face(this.P.pos, dt); this.hud(`${n.name} is waiting for you`, bar(this.s / R.len, '#60e0ff')); }
    if (this.s >= R.len) this.win(); else if (d > 120) this.fail(`You left ${n.name} behind.`);
  }
}

class Defend extends Piece {
  async load() { await Promise.all(this.t.waves.flat().map(id => loadModel(this.S.form(id, this.t.lv)))); }
  start() { this.music = 'cultBattle'; const [x, z] = this.S.loc(this.t.at); this.c = { x, z }; const col = this.t.color || 0x80c0ff; this.add(prop('ward', col), x, z); const r = this.add(groundRing(col, 14, 0.5), x, z, 0.5, true); this.hp = 100; this.wave = -1; this.foes = []; this.next = 2; }
  goal() { return this.foes.find(c => c.alive && c.mon.hp > 0)?.pos || this.c; }
  tick(dt) {
    const C = this.c; this.foes = this.foes.filter(c => c.alive && c.mon.hp > 0);
    if (!this.foes.length) { if (this.g.battle) return; if ((this.next -= dt) > 0) { this.hud(this.wave < 0 ? 'Get ready…' : 'Next wave incoming…', bar(this.hp / 100, '#80c0ff')); return; }
      if (++this.wave >= this.t.waves.length) return this.win(); this.next = 3; const a0 = rr(0, 6.28);
      this.foes = this.t.waves[this.wave].map((id, i) => { const a = a0 + i * 2.2; const c = this.mon(id, this.t.lv, C.x + Math.sin(a) * 26, C.z + Math.cos(a) * 26, { hp: 1.2 }); if (c) c.script = (c, dt) => this.march(c, dt); return c; }).filter(Boolean);
      this.g.ui.toast(`Wave ${this.wave + 1} of ${this.t.waves.length}!`, { kind: 'warn' }); this.g.audio.sfx('notice'); }
    for (const c of this.foes) { const d = d2(c.pos, C.x, C.z); if (c.state !== 'battle' && d < 5) this.hp -= dt * 3.2 * this.ease; else if (c.state === 'battle' && this.foes.length > 1) this.hp -= dt * 0.25 * this.ease; }
    this.hud(`Wave ${this.wave + 1}/${this.t.waves.length} · stop them reaching the ward`, bar(this.hp / 100, this.hp < 35 ? '#ff5040' : '#80c0ff'));
    if (this.hp <= 0) this.fail('The ward was overwhelmed.'); else if (d2(this.P.pos, C.x, C.z) > 100) this.fail('You abandoned your post.');
  }
  march(c, dt) { const C = this.c, d = d2(c.pos, C.x, C.z); c.speedNow = 0;
    if (!this.g.battle && !this.A.busy && c.distTo(this.P.pos) < 7 && this.g.canFight()) { this.g.startBattle(c, true); return; }
    if (d > 4) { const s = Math.min(d, 3.4 * dt); c.pos.x += (C.x - c.pos.x) / d * s; c.pos.z += (C.z - c.pos.z) / d * s; c.faceTo(C.x, C.z, 6, dt); c.play('walk'); }
    else { c.play('battle'); c.hitT = (c.hitT || 0) - dt; if (c.hitT <= 0) { c.hitT = 1.6; c.once('attack', { dur: 0.8 }); this.g.vfx.burst(V(C.x, groundY(C.x, C.z) + 3, C.z), 'red', 12, { speed: 6 }); } }
    c.sync(dt); }
}

class Escape extends Piece {
  start() { const R = this.R0 = new Route(this.t.route); this.s = 0; this.w = -35; const e = R.at(R.len); this.mark(e.x, e.z, 0x60ff90); this.wall = this.add(avalanche(100), 0, 0, 0, true); this.wall2 = this.add(wall(0xc8d8ec, 120, 50), 0, 0, 0, true); this.wall.frustumCulled = this.wall2.frustumCulled = false; this.lend(); this.sp = Math.min(this.topSpeed() * 0.62, 15) * this.ease; this.g.shake(1); this.g.audio.sfx('explosion'); }
  goal() { return this.R0.at(this.s + 25); }
  tick(dt) {
    const R = this.R0; this.s = Math.max(this.s, R.near(this.P.pos, this.s)); const gap = this.s - this.w;
    if (this.time > 2.5) this.w += this.sp * (gap > 60 ? 1.6 : gap < 12 ? 0.85 : 1) * (this.P.mount ? 1 : 0.6) * dt;
    const p = R.at(Math.max(0, this.w)), back = Math.min(0, this.w), x = p.x + Math.sin(p.yaw) * back, z = p.z + Math.cos(p.yaw) * back, y = groundY(x, z);
    const fy = gap > 8 ? Math.atan2(this.P.pos.x - x, this.P.pos.z - z) : p.yaw; // Lift the front over ridges so it stays in sight.
    let top = y; for (let k = 1; k < 6; k++) { const f = k / 8; top = Math.max(top, groundY(lerp(x, this.P.pos.x, f), lerp(z, this.P.pos.z, f)) - 3); }
    this.wy = this.wy === undefined || Math.abs(top - this.wy) > 30 ? top : lerp(this.wy, top, Math.min(1, dt * 4));
    this.wall.position.set(x - Math.sin(fy) * 6, this.wy - 1, z - Math.cos(fy) * 6); this.wall.rotation.y = fy; this.wall.userData.tick(this.time); this.wall2.position.set(x - Math.sin(p.yaw) * 22, y - 8, z - Math.cos(p.yaw) * 22); this.wall2.rotation.y = p.yaw;
    if (rand() < dt * 24) { const o = rr(-40, 40); this.g.vfx.smoke(V(x + Math.cos(p.yaw) * o, y + rr(0, 10), z - Math.sin(p.yaw) * o), 1, { color: 0xe8f0fa, size: 11, speed: 6, life: 1.5, a: 0.35 }); }
    if (gap < 30) this.g.shake(0.15);
    this.hud(`Run! ${Math.max(0, Math.round(gap))} m ahead of the avalanche · hold [Shift]`, bar(this.s / R.len, '#a0d8ff'));
    if (this.s > R.len - 8) return this.win(); if (gap <= 0) this.fail('The avalanche caught you.');
  }
}

class Rush extends Piece {
  start() {
    const [x, z] = this.S.loc(this.t.at), t = this.t; this.left = t.time / this.ease; this.total = this.left; this.list = []; this.hz = 3; this.zones = [];
    for (let i = 0; i < t.n; i++) { let p = null; for (let k = 0; k < 60 && !p; k++) { const a = i / t.n * 6.283 + k * 0.4, r = (t.spread || 34) * (1 - k / 90) * (i % 2 ? 0.7 : 1), px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
        if (standable(px, pz, 1.5) && this.g.x.reach(px, pz) && !this.A.locked(px, pz) && Math.abs(getHeight(px, pz) - getHeight(x, z)) < 14 && this.clearLine(x, z, px, pz)) p = [px, pz]; }
      p ||= this.A.freeNear(x + Math.sin(i * 2) * 8, z + Math.cos(i * 2) * 8); this.list.push({ x: p[0], z: p[1], m: this.add(prop(t.prop, t.color), ...p), b: this.mark(...p, t.color) }); }
  }
  clearLine(ax, az, bx, bz) { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 3); let h = getHeight(ax, az); for (let i = 1; i <= n; i++) { const x = lerp(ax, bx, i / n), z = lerp(az, bz, i / n), q = getHeight(x, z); if (Math.abs(q - h) > 2.6 || lavaAt(x, z) > 0.3 || q < -0.8) return false; h = q; } return true; }
  goal() { let b = null; for (const o of this.list) if (!o.done && (!b || d2(this.P.pos, o.x, o.z) < d2(this.P.pos, b.x, b.z))) b = o; return b; }
  tick(dt) {
    const P = this.P, g = this.g, pk = this.t.hazard || 'fire'; this.left -= dt; let n = 0;
    for (const o of this.list) { if (o.done) { n++; continue; } if (o.m.userData.spin) o.m.userData.spin.rotation.y += dt * 2;
      if (d2(P.pos, o.x, o.z) < 3.8) { o.done = true; n++; o.b.visible = false; if (this.t.prop === 'vent') o.m.userData.spin.visible = false; else o.m.visible = false; g.audio.sfx('caught', { volume: 0.5 }); g.vfx.burst(V(o.x, o.m.position.y + 2, o.z), pk, 40, { speed: 9, spr: SPR.star, stretch: 0, size: 0.6 }); g.vfx.smoke(o.m.position, 8, { color: 0xdddddd, size: 3, up: 3 }); } }
    if ((this.hz -= dt) <= 0) { this.hz = 2.2 / this.ease; const p = V(P.pos.x + P.vel.x * 0.8, 0, P.pos.z + P.vel.z * 0.8); p.y = groundY(p.x, p.z); g.vfx.telegraph(p, 3.5, 1.3); this.zones.push({ p, t: 1.3 }); }
    this.zones = this.zones.filter(Z => { if ((Z.t -= dt) > 0) return true; g.vfx.pillar(Z.p, pk, 2.6, 24, 0.6, 1.6); g.vfx.impact(Z.p, pk, 1.4, Z.p); g.audio.sfx('explosion', { volume: 0.25 }); if (d2(P.pos, Z.p.x, Z.p.z) < 3.6 && P.invuln <= 0) { this.left -= 4; P.invuln = 1; g.ui.damageFlash(0.5); g.shake(0.4); g.ui.toast('Hit! −4 seconds', { kind: 'warn' }); } return false; });
    this.hud(`${n}/${this.list.length} · ${clock(this.left)} left`, bar(this.left / this.total, this.left < 15 ? '#ff5040' : '#ffa040'));
    if (n === this.list.length) this.win(); else if (this.left <= 0) this.fail('Time ran out.');
  }
}

class Gauntlet extends Piece {
  start() { this.music = 'cult'; const [x, z, ry] = this.S.loc(this.t.at); this.c = { x, z, ry }; this.i = 0; this.wait = 1; this.noMount = true; }
  goal() { return this.n?.pos || this.c; }
  botGoal() { return null; }
  tick(dt) {
    this.hud(`Round ${Math.min(this.i + 1, this.t.waves.length)} of ${this.t.waves.length}`, bar(this.i / this.t.waves.length, '#ff5040'));
    if (this.fighting || this.g.battle || this.A.busy || (this.wait -= dt) > 0) return;
    if (this.i >= this.t.waves.length) return this.win();
    const [who, team] = this.t.waves[this.i], P = this.P; if (this.n) this.S.dropNpc(this.n);
    const [x, z] = this.A.freeNear(P.pos.x + Math.sin(P.yaw) * 6, P.pos.z + Math.cos(P.yaw) * 6); const n = this.n = this.npc(who, x, z, P.yaw + Math.PI); n.ctl = false; this.fighting = true;
    const boss = !who.startsWith('grunt');
    this.A.run(async () => { await loadModel(n.key); n.show(); await this.S.duel(n, team, this.t.lv + this.i, { cmd: boss, grunt: !boss, hp: 0.85, onWin: async () => { this.i++; this.fighting = false; this.wait = 1; if (this.i < this.t.waves.length) { this.S.mend(0.35); this.g.ui.toast('You catch your breath. Your team recovers some HP.', { kind: 'info' }); } }, onLose: () => this.fail('The line held against you.') }); if (!this.g.battle) this.fail('You can’t go on.'); });
  }
  onLost() {}
}

class Race extends Piece {
  start() { const R = this.R0 = new Route(this.t.route); this.gates = []; for (let i = 1; i <= this.t.n; i++) { const p = R.at(R.len * i / this.t.n); const m = this.add(gate(0x60d0ff, 6), p.x, p.z); m.rotation.y = p.yaw; this.gates.push({ x: p.x, z: p.z, m }); }
    this.i = 0; this.total = this.left = Math.max(this.t.time, R.len / 13) / this.ease; this.b = this.mark(this.gates[0].x, this.gates[0].z, 0x60d0ff); this.lend(); }
  goal() { return this.gates[this.i]; }
  tick(dt) { this.left -= dt; const G = this.gates[this.i];
    if (d2(this.P.pos, G.x, G.z) < 8) { G.m.visible = false; this.i++; this.g.audio.sfx('caught', { volume: 0.4 }); this.g.vfx.burst(V(G.x, G.m.position.y + 4, G.z), 'azure', 40, { speed: 10, spr: SPR.star, stretch: 0, size: 0.6 }); if (this.i >= this.gates.length) return this.win(); const N = this.gates[this.i]; this.b.position.set(N.x, N.m.position.y, N.z); }
    this.hud(`Gate ${this.i}/${this.gates.length} · ${clock(this.left)}`, bar(this.left / this.total, '#60d0ff')); if (this.left <= 0) this.fail('You missed the record.'); }
}

export const PIECES = { chase: Chase, stealth: Stealth, escort: Escort, defend: Defend, escape: Escape, rush: Rush, gauntlet: Gauntlet, race: Race };
