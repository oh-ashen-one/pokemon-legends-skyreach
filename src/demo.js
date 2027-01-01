import * as THREE from 'three';
import { L, getHeight, tallGrass } from './terrain.js';
import { groundY } from './creature.js';
import { makeMon, SPECIES } from './data.js';
import { clamp, lerp, smooth, easeInOut, easeOut, damp, reseed } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const G = (x, y, z) => V(x, groundY(x, z) + y, z);
const curve = pts => new THREE.CatmullRomCurve3(pts, false, 'centripetal');

// Cinematic autoplay: ?autoplay=1   (&t=SECONDS to skip ahead, &loop=0 to play once, &hud=0 to hide the HUD)
export class Demo {
  constructor(g) { this.g = g; this.t = 0; this.events = []; this.shots = []; this.musicLock = true; }

  start() {
    const g = this.g; reseed(20261231); g.demo = this; g.noSave = true;
    g.clearWorld(); g.resetState();
    const sky = g.world.sky; sky.speed = 0; sky.auto = false; sky.setWeather('clear', true); this.setTime(18.0);
    g.populate(); for (const p of g.pickups) p.mesh.removeFromParent(); g.pickups = [];
    g.party = [makeMon('pikachu', 32)]; g.party[0].maxHp = g.party[0].hp = 400;
    for (const id of ['lucario', 'gengar', 'lapras']) { const m = makeMon(id, 32); g.party.push(m); g.dex[id] = { seen: true, caught: true, count: 1 }; }
    g.inv = { poke: 12, great: 6, ultra: 5, potion: 5 };
    g.mode = 'play'; g.godMode = true; g.hideSee = true; g.ui.hideTitle(); g.ui.showHud(false); g.ui.setLetterbox(true); g.resetHud();
    g.player.input = { x: 0, y: 0, world: true };
    this.noHud = g.params.get('hud') === '0';
    this.build();
    g.ui.fade(0, 0); this.fadeIn = 1.2;
    const skip = +(g.params.get('t') || 0); if (skip > 0) this.seek(skip);
    window.demo = this;
  }
  seek(t) { const g = this.g, ui = g.ui; const m = g.audio.muted; g.audio.setMuted(true); this.seeking = true;
    const quiet = ['catchBanner', 'bossIntro', 'popup', 'encounterFlash', 'damageFlash', 'toast'], saved = quiet.map(k => ui[k]); for (const k of quiet) ui[k] = () => {};
    while (this.t < t) g.step(1 / 30, 1 / 30);
    quiet.forEach((k, i) => ui[k] = saved[i]); ui.clearTransient(); g.slowT = 0; g.stopT = 0; g.flashA = 0; g.cam.shake = 0; g.world.sky.envT = -99; this.seeking = false; g.audio.setMuted(m); }
  setTime(h) { const s = this.g.world.sky; s.time = h; s.envT = -99; }
  at(t, fn) { this.events.push({ t, fn }); this.events.sort((a, b) => a.t - b.t); }
  shot(t0, t1, fn) { this.shots.push({ t0, t1, fn }); }
  fly(t0, t1, pos, look, fov = 55, fov1 = fov) {
    const pc = curve(pos), lc = curve(look);
    this.shot(t0, t1, (u) => { const e = lerp(u, easeInOut(u), 0.35); return { pos: pc.getPoint(e), look: lc.getPoint(e), fov: lerp(fov, fov1, e), snap: true }; });
  }
  hud(on) { this.g.ui.showHud(on && !this.noHud); this.g.ui.setLetterbox(!on || this.noHud); }
  walk(x, z, speed) { this.goal = { x, z, speed }; }
  stop() { this.goal = null; this.g.player.input.x = this.g.player.input.y = 0; }
  actor(id, x, z, yaw, anim = 'idle', lvl) {
    const c = this.g.spawn(id, x, z, lvl, true); c.yaw = yaw; c.sync(0); c.play(anim, 0);
    c.script = (c, dt) => { c.speedNow = 0; if (c.brain) c.brain(c, dt); if (c.leap) c.updateLeap(dt); c.sync(dt); };
    c.actor.mixer.update(1); return c;
  }
  clearAround(x, z, r) { for (const c of [...this.g.creatures]) if (!c.sp.boss && Math.hypot(c.pos.x - x, c.pos.z - z) < r) this.g.removeCreature(c); }
  cut() { this.g.world.forestAmt = undefined; this.g.cam.shake = 0; }

  build() {
    const g = this.g, P = g.player, ui = g.ui;
    // ============ 1. Drone flythrough (0 - 15s) ============
    this.at(0, () => { g.world.sky.sunOverride = V(-0.9, 0.2, -0.15).normalize(); g.world.sky.envT = -99; g.world.fogMul = 0.65; g.audio.music('explore', { fade: 1 }); P.place(L.camp.x, L.camp.z - 10, Math.PI); this.stage(); });
    // sweeping reveal over the plains toward the mountain
    this.fly(0, 5.5, [G(-12, 14, 320), G(-8, 28, 250), G(20, 52, 165)], [V(0, 40, 150), V(0, 80, -60), V(-10, 150, -330)], 60, 55);
    this.at(0.8, () => ui.caption('Pokémon Legends: Skyreach', 'An open world awaits'));
    this.at(4.6, () => ui.caption(null));
    // skim the lake past Lapras and Magikarp
    this.at(5.5, () => { this.cut(); g.world.sky.sunOverride = null; g.world.sky.envT = -99; g.world.fogMul = 1; });
    this.fly(5.5, 10, [V(190, 6, 160), V(206, 3.5, 138), V(214, 5, 112)], [V(222, 2.5, 128), V(222, 2.5, 126), V(270, 8, 70)], 55);
    // Charizard soaring past the foothills
    this.at(10, () => { this.cut(); this.zard.actor.root.visible = true; });
    this.shot(10, 14.5, (u, t) => {
      const z = this.zard; const k = u;
      const p = V(lerp(120, 60, k), 62 + Math.sin(k * 3) * 3 + k * 6, lerp(110, 0, k));
      const dir = V(-60, 0, -110).normalize(); z.pos.copy(p); z.yaw = Math.atan2(dir.x, dir.z); z.actor.root.rotation.y = z.yaw; z.actor.body.rotation.z = -0.25 + Math.sin(k * 4) * 0.15;
      const side = V(-dir.z, 0, dir.x);
      const e = easeInOut(u); const an = lerp(0.6, 2.75, e), rad = lerp(9.5, 11, e); const cp = p.clone().addScaledVector(dir, Math.cos(an) * rad).addScaledVector(side, Math.sin(an) * rad).add(V(0, lerp(2.0, 4.5, e), 0));
      return { pos: cp, look: p.clone().addScaledVector(dir, lerp(0, 5, smooth(0.5, 1, e))).add(V(0, lerp(2.6, 2.0, e), 0)), fov: 55, snap: true };
    });
    this.at(11.2, () => { this.zard.once('roar', { dur: 2 }); g.audio.cry('charizard'); });

    // ============ 2. Sneak & catch (14.5s -) ============
    const T2 = 14.5; this.markCatch = T2;
    // Walk north through the patch at (40,120); prey waits just past its far edge.
    const S0 = V(36, 0, 130), S1 = V(39, 0, 121), TG = V(42, 0, 106);
    const fwd = V().subVectors(TG, S1).setY(0).normalize(), right = V(-fwd.z, 0, fwd.x);
    const rel = (base, f, r, y) => { const p = V(base.x, 0, base.z).addScaledVector(fwd, f).addScaledVector(right, r); p.y = groundY(p.x, p.z) + y; return p; };
    this.rel = rel;
    this.at(T2, () => {
      this.cut(); this.clearAround(S0.x, S0.z, 70); g.removeCreature(this.zard);
      P.place(S0.x, S0.z, Math.atan2(fwd.x, fwd.z)); P.crouch = true; g.cam.yaw = Math.atan2(-fwd.x, -fwd.z);
      this.objective = 'Sneak up on the wild Charizard';
      g.sendOut(true, rel(S0, 0.5, -1.5, 0)); g.ally.yaw = P.yaw; g.ally.holdPos = true; g.ally.holdAnim = 'walk';
      this.follow = () => { const a = g.ally; if (!a) return; const q = rel(P.pos, 0.2, -1.5, 0); a.pos.x = q.x; a.pos.z = q.z; a.yaw = P.yaw; a.holdAnim = this.goal ? 'walk' : 'idle'; };
      this.prey = this.actor('charizard', TG.x, TG.z, Math.atan2(fwd.x, fwd.z) + 1.9, 'idle', 30);
      this.prey.sp = { ...this.prey.sp, catch: 0.24 };
      this.walk(S1.x, S1.z, 2.5); this.hud(true); this.hideTarget = true;
      g.setBall('ultra');
    });
    // crane down behind the trainer as they creep through the grass
    this.shot(T2, T2 + 2.4, (u) => ({ pos: rel(P.pos, lerp(-5.5, -4.5, u), lerp(2.2, 1.2, u), lerp(3.0, 2.3, u)), look: rel(P.pos, 9, -0.5, 1.0), fov: 52, snap: true }));
    // reverse angle: trainer's face peeking over the grass
    this.shot(T2 + 2.4, T2 + 4.2, (u) => ({ pos: rel(P.pos, lerp(3.6, 3.0, u), lerp(0.9, 0.4, u), 1.45), look: rel(P.pos, 0, -0.6, 0.95), fov: 48, snap: true }));
    this.at(T2 + 3.6, () => this.prey.once('fidget', { dur: 2.6 }));
    this.at(T2 + 4.2, () => { this.stop(); this.cut(); P.holdFace = true; P.faceYaw = Math.atan2(TG.x - P.pos.x, TG.z - P.pos.z); P.aiming = true; g.aimTarget = this.prey; this.hideTarget = false; g.audio.sfx('uiSelect'); });
    this.shot(T2 + 4.2, T2 + 6.5, (u) => ({ pos: rel(P.pos, lerp(-5.2, -4.4, u), 1.3, lerp(2.7, 2.5, u)), look: rel(P.pos, 14, -0.4, 0.2), fov: lerp(52, 47, u), snap: true }));
    this.at(T2 + 6.1, () => { g.forceCatch = true; g.fastCatch = true; g.tryThrow(this.prey); });
    this.at(T2 + 6.5, () => { P.aiming = false; this.cut(); this.hideTarget = true; g.slowmo(1.4, 0.4); });
    this.shot(T2 + 6.5, T2 + 8.3, (u) => {
      const mid = rel(S1, 9, 0, 2.2); const b = g.balls[0]?.mesh.position || g.captures[0]?.mesh.position || mid;
      this._lk = this._lk && u > 0.02 ? this._lk.lerp(b, 0.2) : b.clone();
      return { pos: rel(S1, lerp(4, 11, u), 11, 2.6), look: this._lk.clone().lerp(mid, 0.55), fov: 55, snap: true };
    });
    this.at(T2 + 8.3, () => { g.aimTarget = null; g.cam.override = null; P.holdFace = false; P.faceYaw = null; });
    this.shot(T2 + 8.3, T2 + 30, () => null);

    // ============ 3. Boss (after catch) ============
    this.at(T2 + 8.3, () => { this.waitCatch = true; });
  }

  afterCatch() {
    const g = this.g, P = g.player, ui = g.ui; const T = this.t; this.objective = 'Climb Skyreach Summit and face Rayquaza';
    // celebration beat
    this.at(T + 1.3, () => {  this.cut(); this.follow = null; if (g.ally) g.ally.holdAnim = null; P.crouch = false; P.gesture('cheer', 2.0); g.ally?.once('cheer');
      const f = V(Math.sin(P.yaw), 0, Math.cos(P.yaw)), r = V(-f.z, 0, f.x); const base = P.pos.clone();
      if (g.ally) { g.ally.pos.copy(base).addScaledVector(r, -1.3).addScaledVector(f, 0.6); g.ally.yaw = P.yaw; g.ally.holdPos = true; g.ally.sync(0); }
      this.shot(T + 1.3, T + 3.6, u => ({ pos: base.clone().addScaledVector(f, 5 - u).addScaledVector(r, 1.2 - u * 1.5).add(V(0, 2.0, 0)), look: base.clone().addScaledVector(r, -0.5).add(V(0, 1.9, 0)), fov: 50, snap: true })); });
    // gallop toward the mountain
    const R0 = T + 3.6;
    this.at(R0, () => { this.cut(); g.forceCatch = undefined; g.fastCatch = false; g.recall(true); P.actor.stopOnce(); this.clearAround(15, 20, 70); this.hud(false);
      P.place(12, 50, Math.PI); P.toggleMount('arcanine'); g.vfx.clear(); this.walk(20, -60, 20); P.vel.set(0.5, 0, -18); });
    this.shot(R0, R0 + 3.4, u => { const f = V(Math.sin(P.yaw), 0, Math.cos(P.yaw)), r = V(-f.z, 0, f.x); const a = lerp(1.7, 2.7, easeInOut(u));
      const cp = P.pos.clone().addScaledVector(f, Math.cos(a) * 10).addScaledVector(r, -Math.sin(a) * 9); cp.y = Math.max(groundY(cp.x, cp.z) + 1.0, P.pos.y + lerp(1.8, 3.6, u));
      return { pos: cp, look: P.pos.clone().add(V(0, 2.0, 0)).addScaledVector(f, lerp(1, 6, u)), fov: 55, snap: true }; });

    // boss
    const B0 = R0 + 3.4; this.markBoss = B0;
    // Stage is rotated so open sky and the valley sit behind Rayquaza.
    const ROT = +(g.params.get('rot') ?? 3.3), cr = Math.cos(ROT), sr = Math.sin(ROT);
    const C = L.summit, at = (x, z, y = 0) => V(C.x + x * cr + z * sr, C.y + y, C.z - x * sr + z * cr);
    const dirv = (x, z) => [x * cr + z * sr, -x * sr + z * cr];
    // Stage: boss to the north, heroes to the south, sun from the west-southwest.
    const BS = at(0, -14), AS = at(2, 8), PS = at(-3, 17);
    this.at(B0, () => {
      this.cut(); this.stop(); P.dismount(); g.vfx.clear(); this.setTime(17.9); ui.say('');
      { const p0 = at(0, 24); P.place(p0.x, p0.z, Math.PI + ROT); } g.lead = 0; g.bossDmgMul = 5.5;
      g.startBoss(); g.passive = true;
      g.damageHook = (att, def, d) => def === g.boss ? Math.min(d, Math.max(1, def.mon.hp - 150)) : Math.round(d * 0.5);
      this.shot(B0, B0 + 6.5, 'keep');
    });
    const F0 = B0 + 6.5; this.markFight = F0;
    const ally = () => g.ally, boss = () => g.boss;
    const use = i => { if (g.battle && g.ally) { g.ally.cds[i] = 0; g.ally.busy = 0; g.ally.lunge = null; g.battle.use(g.ally, g.boss, i); } };
    const buse = i => { if (g.battle && g.ally) { const b = g.boss; b.busy = 0; b.lunge = null; b.actor.stopOnce(); if (b.distTo(BS) > 6) { b.pos.x = BS.x; b.pos.z = BS.z; } g.battle.use(b, g.ally, i); } };
    const place = (c, p) => { if (c) { c.lunge = null; c.dodgeT = 0; c.pos.x = p.x; c.pos.z = p.z; c.sync(0); } };
    const swap = (i, spot = AS) => { g.lead = i; g.recall(); g.battle.allySpot = spot; g.sendOut(false, spot); };
    const A3 = q => at(q[0], q[1], q[2]);
    const cam = (t0, t1, p0, p1, l0, l1 = l0, f0 = 55, f1 = f0) => this.shot(F0 + t0, F0 + t1, u => { const e = lerp(u, easeInOut(u), 0.5); return { pos: A3(p0).lerp(A3(p1), e), look: A3(l0).lerp(A3(l1), e), fov: lerp(f0, f1, e), snap: true }; });
    const ev = (t, fn) => this.at(F0 + t, fn);
    // Cinematic inserts drop the HUD; gameplay angles keep it.
    for (const [t, on] of [[3.0, false], [8.8, true], [12.0, false], [15.8, true], [19.2, false]]) ev(t, () => this.hud(on));
    ev(0.05, () => { this.hud(true); this.hideTarget = true; g.battle.bossSpot = BS; g.battle.allySpot = AS; this.walk(PS.x, PS.z, 6); });
    // 1. gameplay angle, Thunderbolt
    this.shot(F0, F0 + 3.0, () => null);
    ev(0.1, () => { const a = ally(); if (a) { a.pos.copy(at(3, 12)); a.sync(0); } });
    ev(1.0, () => use(0));
    // 2. low behind Pikachu: Thunder
    cam(3.0, 5.6, [3.6, 11.2, 0.6], [4.2, 12, 0.8], [0, -14, 7], [0, -14, 8], 70, 68);
    ev(3.0, () => { place(ally(), AS); place(boss(), BS); }); ev(3.4, () => use(3));
    // 3. wide side: Dragon Pulse, dodge
    cam(5.6, 8.8, [-30, 6, 5], [-30, -2, 7], [0, -4, 8], [0, -4, 8], 62);
    ev(5.6, () => { place(ally(), AS); buse(0); });
    ev(6.6, () => { if (g.battle) { g.battle.strafe = 1; g.battle.allySpot = at(8, 8); g.battle.dodge(...dirv(1, 0)); } });
    // 4. Lapras enters, Ice Beam
    ev(8.8, () => swap(3));
    cam(8.8, 12.0, [-9, 21, 3.5], [-13, 19, 5.5], [4, -8, 6], [3, -10, 8], 60);
    ev(9.5, () => use(0));
    // 5. phase shift + Draco Meteor, reverse angle from behind Rayquaza
    ev(12.0, () => { place(boss(), BS); place(ally(), AS); boss().mon.hp = Math.min(boss().mon.hp, boss().mon.maxHp * 0.62); });
    cam(12.0, 15.8, [34, -14, 15], [34, -4, 11], [0, -5, 8], [1, -3, 7], 66);
    ev(12.9, () => buse(1));
    ev(13.6, () => use(1));
    ev(14.45, () => { if (g.battle) { g.battle.allySpot = at(-4, 9); g.battle.dodge(...dirv(-1, 0)); } });
    // 6. gameplay cam: Dragon Ascent and Blizzard
    this.shot(F0 + 15.8, F0 + 19.2, () => null);
    ev(15.8, () => { place(boss(), BS); place(ally(), AS); P.place(PS.x, PS.z, Math.PI + ROT); g.cam.yaw = Math.atan2(P.pos.x - boss().pos.x, P.pos.z - boss().pos.z); g.battle.allySpot = AS; buse(2); });
    ev(16.75, () => { g.battle?.dodge(...dirv(1, 0)); P.dodge(...dirv(-1, 0)); });
    ev(17.7, () => { place(boss(), at(0, -6)); use(3); });
    // 7. finisher
    ev(19.2, () => { swap(0); const b = boss(); b.mon.hp = Math.min(b.mon.hp, b.mon.maxHp * 0.2); g.battle.phase = 3; b.actor.setGlow(0xffb030, 0.9); b.lunge = null; b.busy = 0; place(b, BS); b.yaw = ROT; });
    cam(19.2, 21.0, [3.6, 11.2, 0.6], [4.0, 12, 0.8], [0, -14, 7], [0, -14, 8], 70);
    ev(19.6, () => use(0));
    cam(21.0, 25.2, [-16, 20, 3], [-24, 14, 8], [0, -10, 10], [0, -12, 7], 60);
    ev(21.1, () => { g.damageHook = (att, def, d) => def === g.boss ? def.mon.hp : 0; use(3); });
    ev(22.4, () => { this.hud(false); g.slowT = Math.min(g.slowT, 1.2); });
    // 8. victory pose
    ev(25.2, () => {
      g.damageHook = null; ui.clearTransient(); g.cam.shake = 0; g.slowT = 0; g.timers = []; if (g.battle) g.endBattle('win'); if (g.boss) { g.removeCreature(g.boss); g.boss = null; } g.bossMoodTarget = 0; g.world.sky.mood = 0; g.world.sky.envT = -99; g.vfx.clear(); const vp = at(0, 6); P.place(vp.x, vp.z, 0.5 + ROT); P.actor.stopOnce();
      const a = ally(); if (a) { a.holdPos = true; a.pos.copy(at(1.5, 6.2)); a.yaw = 0.3 + ROT; a.sync(0); a.once('cheer'); }
      P.gesture('cheer', 2.2); this.at(this.t + 2.2, () => P.gesture('happy'));
    });
    this.shot(F0 + 25.2, F0 + 40, (u, t) => { const an = lerp(0.15, 0.8, clamp(t / 7)); const r = lerp(3.8, 5.6, easeInOut(t / 7)); return { pos: at(0.7 + Math.sin(an) * r, 6 + Math.cos(an) * r, lerp(0.9, 1.8, clamp(t / 7))), look: at(0.7, 6, 0.6), fov: 50, snap: true }; });
    ev(25.8, () => { ui.caption('Pokémon Legends: Skyreach', 'Gotta catch ’em all'); g.audio.music('title', { fade: 2 }); });
    ev(30.5, () => { this.fadeOut = this.t; });
    ev(32, () => { window.demoDone = true; if (g.params.get('loop') !== '0' && !g.manual) location.reload(); });
  }

  stage() {
    const g = this.g;
    // wildlife dressing for the flythrough
    this.clearAround(220, 130, 60);
    const lap = this.actor('lapras', 224, 126, -1.9, 'walk'); lap.brain = (c, dt) => { c.pos.x += Math.sin(c.yaw) * 1.5 * dt; c.pos.z += Math.cos(c.yaw) * 1.5 * dt; };
    this.at(6.6, () => { lap.once('roar'); g.audio.cry('lapras', { volume: 0.7 }); });
    [[200, 150], [212, 146], [208, 128], [232, 118], [196, 140], [226, 108]].forEach(([x, z], i) => {
      const k = this.actor('magikarp', x, z, i, 'idle'); k.brain = (c, dt) => { c.timer -= dt; if (!c.leap && c.timer < 0) { c.startLeap(); c.timer = 0.6 + (i % 3) * 0.4; } }; k.timer = (i * 0.37) % 1.5;
    });
    for (const c of [...g.creatures]) if (c.id === 'charizard') g.removeCreature(c);
    this.zard = g.spawn('charizard', 150, -20, 30); this.zard.flying = true; this.zard.state = 'held'; this.zard.actor.play('fly', 0); this.zard.actor.blob.visible = false;
    this.zard.pos.y = -500;
    // a herd on the plains
    for (let i = 0; i < 5; i++) { const c = this.actor(i % 2 ? 'eevee' : 'pikachu', -30 + i * 5, 215 - (i % 3) * 6, 2.5, 'run'); c.brain = (c, dt) => { c.yaw = 2.6 + Math.sin(g.time + i) * 0.4; c.pos.x += Math.sin(c.yaw) * 6 * dt; c.pos.z += Math.cos(c.yaw) * 6 * dt; }; }
  }

  update(dt, rdt) {
    const g = this.g, P = g.player; this.t += dt;
    g.world.post.fx.fade = this.t < 1.2 ? 1 - this.t / 1.2 : this.fadeOut ? clamp((this.t - this.fadeOut) / 1.3) : 0;
    if (this.fadeOut && !this.faded) { this.faded = true; g.ui.caption(null); }
    while (this.events.length && this.events[0].t <= this.t) this.events.shift().fn();
    if (this.waitCatch && g.lastCapture?.done) { this.waitCatch = false; this.afterCatch(); }
    if (this.goal) {
      const dx = this.goal.x - P.pos.x, dz = this.goal.z - P.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.4) this.stop(); else { P.input.x = dx / d; P.input.y = dz / d; P.input.speed = this.goal.speed; P.input.world = true; }
    }
    this.follow?.();
    if (this.zard?.alive && this.t < 10) this.zard.pos.y = -500;
    let s = null; for (const sh of this.shots) if (this.t >= sh.t0 && this.t < sh.t1) s = sh;
    if (s && s.fn !== 'keep' && !g.cine) { const o = s.fn(clamp((this.t - s.t0) / (s.t1 - s.t0)), this.t - s.t0); g.cam.override = o; }
  }
}
