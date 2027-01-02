import { baseDamage, partialHit } from './balance.js';
import { combatRatio, special } from './training.js';
import * as THREE from 'three';
import { MOVES, typeFactor, effectiveness, SPECIES, STATUS, makeMon } from './data.js';
import { clamp, damp, rr, rand, lerp, smooth, easeOut } from './util.js';
import { beamFx, projectileFx, strikeFx, novaFx, meleeFx, palFor, sendOutFx } from './movefx.js';
import { groundY } from './creature.js';
import { L, ARENA_R } from './terrain.js';
import { SPR, pal } from './vfx.js';
import { Combat } from './combat.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V(), _b = V();

export function calcDamage(att, def, move) {
  const eff = effectiveness(move.type, def.mon.types);
  if (move.power === 0) return { dmg: 0, eff: 1, crit: false };
  const crit = (move.criticalRoll ?? rand()) < (move.crit ?? 1/24);
  // Preserve scripted bosses with encounter-specific HP pools and phase thresholds.
  const e2 = typeFactor(eff);
  const ratio = clamp(Math.pow(combatRatio(att.mon, def.mon, move), 0.6), 0.6, 1.6);
  const scripted = att.sp?.boss || def.sp?.boss || att.alpha || def.alpha;
  const base = scripted ? def.mon.maxHp * (0.25 + move.power / 100 * 0.75) * 0.24 * ratio
    : baseDamage(att.mon, def.mon, move) * 0.55;
  let d = base * (att.mon.types.includes(move.type) ? 1.2 : 1) * e2 * (crit ? 1.4 : 1) * rr(0.92, 1.08);
  d *= att.dmgMul || 1;
  if (def.defenseBoost && !special.has(move.id) && !crit) d *= 2 / (2 + def.defenseBoost);
  if (att.attackDrops && !special.has(move.id) && !crit) d *= 2 / (2 + att.attackDrops);
  if (att.status === 'burn' && !special.has(move.id)) d *= 0.8; if (move.id === 'hex' && def.status) d *= 1.5;
  const wx = att.game?.statusOn && att.game.world.sky.weather; if (wx === 'rain' || wx === 'storm') d *= move.type === 'water' ? 1.15 : move.type === 'fire' ? 0.85 : wx === 'storm' && move.type === 'electric' ? 1.15 : 1;
  return { dmg: eff === 0 ? 0 : Math.max(1, Math.round(d)), eff, crit };
}

export class Battle {
  constructor(game, enemy, ally) {
    this.participants = new Map();
    this.g = game; this.enemy = enemy; this.ally = ally; this.t = 0; this.over = false;
    this.boss = !!enemy.sp.boss; this.alpha = enemy.alpha || null; this.big = this.boss || !!this.alpha; this.projectiles = []; this.aiT = this.big ? 2.5 : 1.6; this.strafe = rand() < 0.5 ? 1 : -1; this.strafeT = 3;
    this.queue = null; this.phase = 1; this.anchor = enemy.pos.clone().lerp(game.player.pos, 0.5);
    enemy.state = 'battle'; enemy.aware = true; enemy.leap = null; enemy.hop = 0; enemy.actor.body.rotation.set(0, 0, 0); enemy.actor.u.uFade.value = 1; enemy.actor.stopOnce();
    enemy.attackDrops = enemy.defenseBoost = 0;
    enemy.cds = [0.5, 1, 2, 3]; enemy.busy = 0.8; enemy.dmgMul = this.boss ? 0.85 : this.alpha ? 1.0 : enemy.legend ? 0.85 : 0.7;
    if (!this.boss) { enemy.flying = false; }
    this.hazards = [];
    this.cx = game.deep && !game.demo ? new Combat(this) : null;
  }
  setAlly(a) {
    const foe = this.enemy.mon;
    if (!this.participants.has(foe)) this.participants.set(foe, new Set());
    this.participants.get(foe).add(a.mon);
    a.attackDrops = a.defenseBoost = 0; this.ally = a; a.side = 'ally'; a.state = 'battle'; a.cds = [0, 0, 0, 0]; a.busy = 0.5; a.dmgMul = this.boss ? 0.065 * clamp(a.mon.level / 28, 0.45, 1.4) * (this.g.bossDmgMul || 1) : this.alpha ? 0.1 * clamp(a.mon.level / this.enemy.mon.level, 0.4, 1.5) : this.enemy.legend ? 0.6 : 1.25; this.cx?.onAlly(a); }

  // ---- status conditions ----
  inflict(c, s, force) {
    const S = STATUS[s]; if (!S || c.status || c.mon.hp <= 0 || this.over) return false;
    if (!force && (this.boss || c.alpha || S.immune.split(' ').some(t => c.mon.types.includes(t)) || (s === 'freeze' && c.thawT > this.t))) return false;
    c.status = s; c.statusT = s === 'freeze' && c.side === 'ally' ? 1.1 : S.dur; c.statusTick = 1.2; c.statusFx = 0;
    const g = this.g; g.ui.say(`${c.mon.name} ${S.msg}`, 1.5); g.popup(c, S.name, 'dodge'); g.vfx.ringFx(groundP(c.pos), S.pal, 3 + c.radius, 0.6, 1.5); c.actor.flash(S.color, 0.6, 0.4);
    if (s === 'freeze') { g.vfx.spikes(groundP(c.pos), 'ice', 7, c.radius + 0.6, Math.max(1.2, c.height * 0.8), { glowK: 1.4, dur: c.statusT }); c.busy = Math.max(c.busy, c.statusT); }
    if (c.side === 'ally' && g.inv.fullheal > 0 && !force) g.after(1.2, () => { if (!this.over && c.alive && c.status && g.inv.fullheal > 0 && this.ally === c) { g.inv.fullheal--; this.cure(c); g.ui.say(`Full Heal cured ${c.mon.name}!`, 1.4); g.audio.sfx('heal'); g.vfx.burst(c.center, 'grass', 20, { speed: 5, spr: SPR.star, stretch: 0, size: 0.5 }); } });
    return true;
  }
  cure(c) { if (c.status === 'freeze') { c.thawT = this.t + 8; this.g.vfx.burst(c.center, 'ice', 16, { speed: 7, spr: SPR.shard, stretch: 0, grav: 12 }); } c.status = null; }
  tickStatus(c, dt) {
    if (!c.status) return; const s = c.status, S = STATUS[s], fx = this.g.vfx;
    if (this.over || c.mon.hp <= 0) { c.status = null; return; }
    if (this.enemy.state === 'caught') return;
    c.statusT -= dt; c.statusTick -= dt; c.statusFx -= dt;
    if (c.statusFx <= 0) { c.statusFx = 0.1; const p = pal(S.pal), r = c.radius; const o = { ox: rr(-r, r), oy: rr(0.2, c.height), oz: rr(-r, r), vy: 1.5, c0: p[2], c1: p[1], k: 2.5, s0: 0.4, s1: 0, life: 0.6, spr: SPR.glow };
      if (s === 'burn') Object.assign(o, { spr: SPR.flame, s0: 0.7, vy: 2.5, rot: 0 }); else if (s === 'poison') Object.assign(o, { spr: SPR.bubble, s0: 0.5, s1: 0.3, vy: 1.2, life: 0.9 }); else if (s === 'para') { Object.assign(o, { spr: SPR.spark, life: 0.2, s0: 0.7, k: 4 }); if (rand() < 0.15) fx.lightning(c.centerV(), c.centerV().add(V(rr(-1.5, 1.5), rr(-0.5, 1), rr(-1.5, 1.5))), { width: 0.15, dur: 0.15, n: 1 }); } else Object.assign(o, { spr: SPR.flake, vy: -0.5 });
      fx.P(fx.add, c.pos, o); }
    if ((s === 'burn' || s === 'poison') && c.statusTick <= 0) { c.statusTick = 1.5; const base = Math.min(c.mon.maxHp, c.natHp ||= makeMon(c.id, c.mon.level).maxHp * 1.3); let d = Math.max(1, Math.round(base * (s === 'burn' ? 0.025 : 0.035)));
      if (this.g.godMode && c.side === 'ally') d = Math.min(d, Math.max(0, c.mon.hp - Math.ceil(c.mon.maxHp * 0.35))); if (this.g.damageHook) d = this.g.damageHook(c === this.enemy ? this.ally || c : this.enemy, c, d);
      if (d > 0) { c.mon.hp = Math.max(0, c.mon.hp - d); this.g.popup(c, String(d), 'weak'); c.actor.flash(S.color, 0.35, 0.2); if (c.mon.hp <= 0) { c.status = null; this.faint(c); return; } } }
    if (c.statusT <= 0) this.cure(c);
  }

  range(c, m) { return m.range + (this.boss ? 30 : this.alpha ? 20 : 0) + c.radius; }
  inRange(c, t, m) { return c.distTo(t.pos) - t.radius <= this.range(c, m); }

  command(i) {
    const a = this.ally; if (!a || this.over || a.mon.hp <= 0 || this.enemy.mon.hp <= 0) return false;
    if (!MOVES[a.mon.moves[i]] || a.cds[i] > 0) return false;
    this.queue = { i, t: 3 }; return true;
  }
  use(att, def, i) {
    const base = MOVES[att.mon.moves[i]]; const g = this.g, fx = g.vfx;
    if (!base) return;
    // A beam or volley shares its one roll across every hit of this use.
    const m = { ...base, statusRolled: false, delivered: 0, criticalRoll: rand() };
    const speed = Math.max(0.85, Math.min(1.15, Math.pow((def.mon.spd || 1) / (att.mon.spd || 1), 0.15)));
    att.cds[i] = m.cd * speed * (att.side === 'wild' ? 1.5 : 1) * (this.big && att.side === 'wild' ? 0.8 : 1);
    if (m.id === 'harden') {
      const stage = att.defenseBoost || 0;
      att.defenseBoost = Math.min(stage + 1, 6);
      att.busy = .35;
      g.ui.say(att.mon.name + (stage < 6 ? ' raised Defense!' : ' cannot raise Defense further.'), 1.2);
      return;
    }
    const isEnemy = att.side !== 'ally'; const S = (this.boss && isEnemy ? 1.9 : this.boss ? (m.fx === 'lightning' || m.fx === 'thunder' ? 1.15 : 1.4) : this.alpha && isEnemy ? 1.6 : clamp(att.fxScale, 0.85, 1.5)) * (m.big ? 1.35 : 1);
    const pk = palFor(m);
    const wind = (isEnemy ? (m.kind === 'dash' ? 0.55 : 0.7) + (this.big ? 0.35 : 0) : (m.power >= 100 ? 0.4 : 0.22)) / (1 + 0.4 * m.priority);
    att.yaw = Math.atan2(def.pos.x - att.pos.x, def.pos.z - att.pos.z);
    g.onMoveUsed(att, m);
    this.cx?.onUse(att, def, m, wind, clamp(Math.max(0, att.distTo(def.pos) - def.radius - att.radius * 0.8) / 45, 0.12, 0.4) * (this.big && isEnemy ? 1.6 : 1));
    const target = def.pos.clone(); target.y = groundY(target.x, target.z);
    const valid = () => !this.over && att.alive && att.mon.hp > 0 && this.enemy.state !== 'caught';
    const hit = (frac = 1, at = null, rad = 0) => {
      if (this.over || !def.alive) return;
      if (at && rad && Math.hypot(def.pos.x - at.x, def.pos.z - at.z) > rad + def.radius) { if (!isEnemy || frac === 1) this.miss(def); this.hitPlayerCheck(att, m, at, rad); return; }
      this.damage(att, def, m, frac);
      if (at && rad) this.hitPlayerCheck(att, m, at, rad);
    };
    const snd = () => g.audio.sfx(m.type === 'bug' ? 'normal' : m.type, { volume: att.dbl ? 0.3 : isEnemy ? 0.6 : 0.9 });

    if (m.id === 'teleport') {
      att.invuln = 1.2;
      att.busy = 0.45;
      fx.ringFx(groundP(att.pos), 'psychic', 2, 0.45, 1);
      return;
    }
    if (m.kind === 'dash') {
      const dist = att.distTo(def.pos); const stop = Math.max(0, dist - def.radius - att.radius * 0.8);
      const dir = V(def.pos.x - att.pos.x, 0, def.pos.z - att.pos.z).normalize();
      const from = att.pos.clone(), to = att.pos.clone().addScaledVector(dir, isEnemy ? (this.boss ? Math.max(0, stop - 4) : this.alpha ? Math.max(0, stop - 1) : stop + 2) : stop);
      if (this.alpha) clampTo(to, this.alpha, this.alpha.r - 2);
      if (isEnemy) fx.teleLane(groundP(from), groundP(to.clone().addScaledVector(dir, 2)), 2.5 * S + att.radius, wind);
      const travel = clamp(stop / 45, 0.12, 0.4) * (this.big && isEnemy ? 1.6 : 1);
      att.busy = wind + travel + 0.45;
      att.once(rand() < 0.5 ? 'attack' : 'attack2', { dur: wind + travel + 0.6, start: 0.1 });
      if (m.fx === 'ascent' || m.power > 100) fx.charge(o => att.centerV(o), pk, wind, S);
      g.after(wind, () => {
        if (!valid()) return; snd(); from.copy(att.pos);
        if (!isEnemy) { dir.set(def.pos.x - att.pos.x, 0, def.pos.z - att.pos.z).normalize(); to.copy(att.pos).addScaledVector(dir, Math.max(0, att.distTo(def.pos) - def.radius - att.radius * 0.8)); }
        att.lunge = { from: from.clone(), to, t: 0, d: travel };
        fx.trail(o => att.centerV(o), pk, travel + 0.3, 0.5 * S + att.radius * 0.4, 2.5);
        if (m.fx === 'fire' || m.fx === 'ascent') { const big = att.height > 8; const sh = fx.mesh('shell', 'sphere', pk, big ? 0.5 : 2); fx.fx(travel + 0.1, () => { att.centerV(sh.position); sh.scale.setScalar(att.height * (big ? 0.5 : 0.7)); if (big) { for (let q = 0; q < 3; q++) fx.burst(_a.copy(sh.position).add(V(rr(-5, 5), rr(-6, 6), rr(-5, 5))), pk, 2, { speed: 8, size: 0.6, life: 0.5, k: 3, stretch: 0.12 }); } else fx.burst(sh.position, pk, 3, { speed: 3, size: 0.8 * S, spr: SPR.smoke, stretch: 0, life: 0.4, k: 2 }); }, { meshes: [sh] }); }
        g.after(travel, () => {
          if (!valid()) return; att.lunge = null;
          const hp = def.centerV(); const reach = att.distTo(def.pos) - def.radius - att.radius;
          if (reach < 2.5 + (this.boss ? (isEnemy ? 5 : 8) : this.alpha ? (isEnemy ? 3 : 5) : 0)) { const mid = att.centerV().lerp(hp, this.boss && !isEnemy ? 0.5 : 0.8); if (this.boss && !isEnemy) mid.y = Math.min(mid.y, att.pos.y + 3); meleeFx(fx, m, mid, dir, S, groundP(mid)); hit(1); }
          else { this.miss(def); if (m.fx === 'ascent') meleeFx(fx, m, att.centerV(), dir, S, groundP(att.pos)); }
          if (isEnemy) this.hitPlayerCheck(att, m, att.pos, 3 * S);
        });
      });
    } else if (m.kind === 'beam') {
      const dur = m.small ? 0.6 : 1.1;
      att.busy = wind + dur + 0.3;
      if (att.actor.has('beamStart') && !att.flying) att.once('beamStart', { dur: wind }); 
      fx.charge(o => att.muzzle(o), pk, wind, S * (m.small ? 0.6 : 1));
      const aim = def.centerV();
      if (isEnemy) { fx.teleLane(groundP(att.pos), groundP(aim.clone().addScaledVector(_a.subVectors(aim, att.pos).setY(0).normalize(), 6)), 2.2 * S, wind); g.audio.sfx('charge', { volume: 0.4 }); }
      g.after(wind, () => {
        if (!valid()) return; snd();
        att.play('beam', 0.08); att.beaming = true;
        const endP = isEnemy ? aim.clone() : def.centerV();
        const ext = V();
        const getB = o => { if (!isEnemy) endP.lerp(def.center, 0.5); else endP.lerp(def.center, 0.012); att.muzzle(_b); ext.subVectors(endP, _b); const l = ext.length(); return o.copy(_b).addScaledVector(ext.normalize(), l + (isEnemy ? 8 : 0.5)); };
        const B = V();
        beamFx(fx, m, o => att.muzzle(o), o => o.copy(getB(B)), dur, S);
        if (!m.small && !att.dbl) g.shake(isEnemy ? 0.25 : 0.3);
        const ticks = 4;
        for (let k = 0; k < ticks; k++) g.after(0.12 + k * (dur - 0.25) / ticks, () => {
          if (!valid()) return;
          if (isEnemy) { const A = att.muzzle(V()); if (segDist(def.center, A, B) < 1.3 * S + def.radius) hit(1 / ticks); else if (k === 1) this.miss(def); if (k === 1 && !att.dbl && segDist(_a.copy(g.player.pos).setY(g.player.pos.y + 1), A, B) < 1.5 * S) g.hurtPlayer(m); }
          else hit(1 / ticks);
        });
        g.after(dur, () => { att.beaming = false; if (!this.over && att.alive && att.mon.hp > 0 && att.state !== 'caught') att.play('battle', 0.2); });
      });
    } else if (m.kind === 'shot' || m.kind === 'volley') {
      const n = m.kind === 'volley' ? 5 : 1; att.busy = wind + 0.35 + n * 0.06;
      att.once('ranged', { dur: wind + 0.7, start: 0.15 });
      if (n === 1) fx.charge(o => att.muzzle(o), pk, wind, S * 0.8);
      for (let k = 0; k < n; k++) g.after(wind + k * 0.08, () => {
        if (!valid()) return; if (k === 0) snd();
        const pos = att.muzzle(V()); const tgt = def.centerV();
        if (n > 1) tgt.add(V(rr(-0.6, 0.6), rr(-0.4, 0.6), rr(-0.6, 0.6)));
        const vel = tgt.clone().sub(pos).normalize().multiplyScalar(isEnemy ? 24 : 42);
        const side = V(-vel.z, 0, vel.x).normalize().multiplyScalar(n > 1 ? rr(-8, 8) : 0);
        this.projectiles.push({ pos, vel, side, att, def, m, frac: 1 / n, life: 2, home: isEnemy ? 1.2 : 12, fx: projectileFx(fx, m, pos, S), S, t: 0 });
      });
    } else if (m.kind === 'strike') {
      const delay = isEnemy ? wind + 0.6 : Math.max(wind + 0.15, m.fx === 'meteor' ? 0.6 : 0.45);
      att.busy = Math.min(delay, 1.2) + 0.4;
      att.once(m.fx === 'thunder' || m.fx === 'meteor' ? 'roar' : 'ranged', { dur: Math.min(delay, 1.2) + 0.6, start: 0.1 });
      fx.charge(o => att.centerV(o), pk, Math.min(wind, 0.5), S);
      const rad = 3.6 * S;
      if (isEnemy) fx.telegraph(target, rad + (m.fx === 'meteor' ? 2 * S : 0), delay);
      else fx.ringFx(target, pk, rad, delay, 1);
      g.after(Math.max(0, delay - 0.1), () => { if (valid()) snd(); });
      const tgt = isEnemy ? target : def.pos.clone();
      strikeFx(fx, m, tgt, delay, S, (frac, at) => { if (this.over) return; if (isEnemy) hit(frac, at || target, at ? 2.6 * S : rad); else hit(frac); });
      if (this.big && isEnemy && m.fx !== 'meteor') { // extra strikes around the arena
        for (let k = 0; k < (this.alpha ? this.phase - 1 : this.phase); k++) { const sp = this.alpha ? 9 : 14; const p = k === 0 ? g.player.pos.clone() : target.clone().add(V(rr(-sp, sp), 0, rr(-sp, sp))); p.y = groundY(p.x, p.z); const dl = delay + 0.3 + k * 0.25; fx.telegraph(p, rad * 0.8, dl); this.cx?.threat(dl, p, rad * 0.8); strikeFx(fx, m, p, dl, S * 0.8, (frac) => hit(frac * 0.6, p, rad * 0.8)); }
      }
    } else if (m.kind === 'nova') {
      att.busy = wind + 0.7; att.once(m.fx === 'quake' ? 'attack' : 'roar', { dur: wind + 0.8, start: 0.1 });
      const R0 = m.range * Math.max(1, S * 0.8) + (this.boss && !isEnemy ? 14 : this.alpha && !isEnemy ? 10 : 0);
      if (isEnemy && m.power) fx.telegraph(groundP(att.pos), R0, wind + 0.2);
      g.after(wind, () => { if (!valid()) return; if (m.power) snd(); else g.audio.sfx('splash'); novaFx(fx, m, att.pos.clone(), S, f => { if (m.power) hit(f, att.pos, R0); else if (!isEnemy) g.ui.say('But nothing happened!', 1.4); }); });
    }
  }
  hitPlayerCheck(att, m, at, rad) { if (att.side === 'ally' || att.dbl) return; const p = this.g.player.pos; if (Math.hypot(p.x - at.x, p.z - at.z) < rad) this.g.hurtPlayer(m); }
  miss(def) { if (def.mon.hp > 0) this.g.popup(def, def.side === 'ally' ? 'Dodged!' : 'Miss', 'dodge'); }

  damage(att, def, m, frac) {
    if (def.mon.hp <= 0 || this.over || this.enemy.state === 'caught') return;
    if (def.invuln > 0) { this.cx?.onEvaded(def); if (!def._dodged || this.t - def._dodged > 0.6) { def._dodged = this.t; this.g.popup(def, 'Dodged!', 'dodge'); } return; }
    if (!m.power) {
      if (m.id === 'thunderWave' && this.g.statusOn) {
        if (def.mon.types.includes('ground') || !this.inflict(def, 'para')) this.g.ui.say('It had no effect.', 1.2);
      }
      if (m.id === 'babyDollEyes') {
        const stages = def.attackDrops || 0;
        def.attackDrops = Math.min(stages + 1, 6);
        this.g.ui.say(def.mon.name + (stages < 6 ? '’s Attack fell!' : '’s Attack can’t go lower.'), 1.5);
      }
      return;
    }
    const r = calcDamage(att, def, m); let dmg = partialHit(m, r.dmg, frac);
    if (r.eff && !dmg) return;
    if (this.cx) dmg = this.cx.mod(att, def, m, dmg, frac);
    if (this.g.godMode && def.side === 'ally') dmg = Math.min(dmg, Math.max(0, def.mon.hp - Math.ceil(def.mon.maxHp * 0.35)));
    if (this.g.damageHook) dmg = this.g.damageHook(att, def, dmg);
    dmg = Math.min(dmg, def.mon.hp);
    def.mon.hp = Math.max(0, def.mon.hp - dmg);
    this.cx?.onHit(att, def, m, dmg, frac);
    if (att.dbl || def.dbl) { // supporting fighters stay quieter than the main duel
      if (frac === 1 || this.t - (def._q || -9) > 0.8) { def._q = this.t; this.g.popup(def, r.eff === 0 ? 'Immune' : String(Math.round(frac < 1 ? dmg / frac : dmg)), r.eff > 1 ? 'super' : 'dmg'); def.actor.flash(0xffffff, 0.3, 0.1); if (def.busy <= 0 && !def.alpha && def.mon.hp > 0) def.once('hit', { dur: 0.4 }); }
      if (def.mon.hp <= 0) this.faint(def); return; }
    const now = this.t; const fresh = !def._lastMsg || now - def._lastMsg > (frac < 1 ? 1.3 : 0.7) || frac === 1;
    def._acc = (def._acc || 0) + dmg;
    if (fresh || frac < 1 && ((def._k = ((def._k || 0) + 1) % 3) === 0 || def.mon.hp <= 0)) {
      this.g.popup(def, r.eff === 0 ? 'Immune' : String(def._acc), r.eff === 0 ? 'immune' : r.crit ? 'crit' : r.eff > 1 ? 'super' : r.eff < 1 ? 'weak' : 'dmg'); def._acc = 0;
    }
    if (r.eff === 0) { if (fresh) { def._lastMsg = now; this.g.ui.say(`It doesn't affect ${def.mon.name}…`); } return; }
    if (frac === 1 || fresh) def.actor.flash(0xffffff, frac < 1 ? 0.3 : 0.55, 0.1);
    if (fresh) {
      def._lastMsg = now;
      this.g.audio.sfx(r.eff > 1 ? 'hitSuper' : r.eff < 1 ? 'hitWeak' : 'hit', { volume: 0.8 });
      if (r.eff > 1) this.g.ui.say("It's super effective!", 1.5); else if (r.eff < 1) this.g.ui.say("It's not very effective…", 1.5); else if (r.crit) this.g.ui.say('A critical hit!', 1.3);
      if (def.busy <= 0 && !def.beaming && def.mon.hp > 0) def.once(r.eff > 1 || m.power >= 100 ? 'hit2' : 'hit', { dur: 0.5 });
      if (frac >= 0.5 || m.power >= 90) { this.g.hitstop(r.eff > 1 || m.power >= 100 ? 0.07 : 0.035); this.g.shake(clamp(m.power / 160, 0.15, 0.7) * (frac < 1 ? 0.5 : 1)); }
      if (m.power >= 110 && frac === 1) this.g.impactFrame();
    }
    if (m.drain && dmg > 0 && att.mon.hp > 0 && att.mon.hp < att.mon.maxHp) { const h = Math.min(att.mon.maxHp - att.mon.hp, Math.max(1, Math.round((this.big && att.side === 'ally' ? att.mon.maxHp * 0.3 * frac : dmg) * m.drain))); att.mon.hp += h; if (fresh) { this.g.popup(att, '+' + Math.round(frac < 1 ? h / frac : h), 'heal'); this.g.vfx.burst(att.center, 'grass', 14, { speed: 3, up: 3, spr: SPR.glow, stretch: 0, size: 0.4, life: 0.7 }); } }
    if (m.st && !m.statusRolled && dmg > 0 && def.mon.hp > 0 && this.g.statusOn) {
      if ('statusRolled' in m) m.statusRolled = true;
      if (rand() < m.st[1]) this.inflict(def, m.st[0]);
    }
    if (def.status === 'freeze' && m.type === 'fire') { this.cure(def); def.busy = Math.min(def.busy, 0.3); }
    if (!def.sp.boss && !def.alpha && def.busy <= 0) { _a.subVectors(def.pos, att.pos).setY(0).normalize().multiplyScalar(6 * frac + 1); def.knock = (def.knock || V()).add(_a); }
    if (def.mon.hp <= 0) this.faint(def);
  }
  faint(c) {
    if (c.side === 'ally') c.mon.friendship = Math.max(0, (c.mon.friendship ?? 50) - 1);
    if (c.dbl) return c.dbl.down(c);
    const g = this.g; c.lunge = null; c.beaming = false; c.busy = 99; this.queue = null;
    c.actor.stopOnce(); c.flying = false;
    c.actor.once('faint', { hold: !c.actor.has('down'), cb: () => { if (c.actor.has('down')) c.actor.play('down', 0.1); } });
    if (c.actor.has('down')) c.actor.base = 'down';
    g.audio.cry(c.id, { rate: 0.8 }); g.audio.sfx('faint'); g.slowmo(this.big && c.side !== 'ally' || this.boss ? 2.5 : 0.9, 0.3);
    g.ui.say(`${c.side === 'ally' ? '' : this.boss ? '' : c.trainer ? `The opposing ` : 'The wild '}${c.mon.name} fainted!`, 2.2);
    if (c.side === 'ally') g.after(1.8, () => g.onAllyFainted(this)); else { this.over = true; this.cleanup(); if (this.cx?.foeDown()) return; g.after(this.big ? 3 : 1.6, () => g.onEnemyFainted(this)); }
  }
  cleanup() { for (const p of this.projectiles) p.fx.kill(); this.projectiles.length = 0; }
  end() { this.over = true; this.cleanup(); this.cx?.end(); for (const c of [this.ally, this.enemy]) if (c) { c.lunge = null; c.beaming = false; c.busy = 0; c.status = null; c.thawT = 0; } }

  dodge(dx, dz) {
    const a = this.ally; if (!a || a.mon.hp <= 0 || (a.dodgeCd || 0) > 0 || this.over) return false;
    let dir = V(dx, 0, dz); const toE = V(this.enemy.pos.x - a.pos.x, 0, this.enemy.pos.z - a.pos.z).normalize();
    if (dir.lengthSq() < 0.01 || Math.abs(dir.normalize().dot(toE)) > 0.8) dir.set(-toE.z, 0, toE.x).multiplyScalar(this.strafe);
    if (a.beaming || a.status === 'freeze') return false;
    a.lunge = null; a.dodgeV = dir.multiplyScalar(20); a.dodgeT = 0.3; a.invuln = 0.55; a.dodgeCd = 0.9; a.busy = Math.min(a.busy, 0.3); a.actor.stopOnce();
    this.g.vfx.trail(o => a.centerV(o), 'flying', 0.45, a.height * 0.4, 1.5); this.g.vfx.smoke(a.pos, 4, { size: 1, a: 0.3, color: 0xc8b898 });
    this.cx?.onDodge();
    return true;
  }

  updateFighter(c, o, dt) {
    const cdk = c.status === 'para' ? dt * 0.55 : dt; for (let i = 0; i < 4; i++) c.cds[i] = Math.max(0, c.cds[i] - cdk);
    this.tickStatus(c, dt);
    c.busy -= dt; c.invuln -= dt; c.dodgeCd = (c.dodgeCd || 0) - dt; c.speedNow = 0;
    if (c.mon.hp <= 0) { if (c.alt > 0) c.alt = Math.max(0, c.alt - dt * 12); c.sync(dt); return; }
    if (c.lunge) { const l = c.lunge; l.t += dt / l.d; const t = easeOut(l.t); c.pos.x = lerp(l.from.x, l.to.x, t); c.pos.z = lerp(l.from.z, l.to.z, t); c.hop = this.boss && c.side === 'ally' ? Math.sin(Math.min(1, l.t) * Math.PI) * 3 : Math.sin(Math.min(1, l.t) * Math.PI) * 0.4; if (l.t >= 1) { c.lunge = null; c.hop = 0; } }
    else if (c.dodgeT > 0) { c.dodgeT -= dt; c.pos.addScaledVector(c.dodgeV, dt); c.hop = Math.sin((1 - c.dodgeT / 0.3) * Math.PI) * 0.6; if (c.dodgeT <= 0) c.hop = 0; c.play('run', 0.08, 1.5); }
    else { c.hop = damp(c.hop || 0, 0, 10, dt); }
    if (c.knock && c.knock.lengthSq() > 0.01) { c.pos.addScaledVector(c.knock, dt); c.knock.multiplyScalar(Math.exp(-8 * dt)); }
    if (o && !c.lunge && c.dodgeT <= 0) c.faceTo(o.pos.x, o.pos.z, c.busy > 0 && c.side !== 'ally' ? 2 : 10, dt);
  }

  update(dt) {
    this.t += dt; const g = this.g, a = this.ally, e = this.enemy, P = g.player;
    // projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]; if (!p) continue; p.life -= dt; p.t += dt; const tgt = p.def.centerV(_b); const sp = p.vel.length();
      _a.subVectors(tgt, p.pos); const d = _a.length(); _a.normalize().multiplyScalar(sp);
      if (p.def.invuln <= 0 || p.att.side === 'ally') p.vel.lerp(_a, 1 - Math.exp(-p.home * dt * (p.t > 0.15 ? 1.5 : 0.3))).setLength(sp);
      p.pos.addScaledVector(p.vel, dt).addScaledVector(p.side, dt * Math.max(0, 1 - p.t * 3));
      let done = false;
      if (d < p.def.radius + 0.6 + sp * dt) { if (p.def.invuln > 0 && p.att.side !== 'ally') { if (!p.passed) { p.passed = true; this.damage(p.att, p.def, p.m, p.frac); } } else { this.damage(p.att, p.def, p.m, p.frac); done = true; } }
      else if (p.att.side !== 'ally' && Math.hypot(p.pos.x - P.pos.x, p.pos.z - P.pos.z) < 0.9 && Math.abs(p.pos.y - P.pos.y - 1) < 1.2) { g.hurtPlayer(p.m); done = true; }
      if (p.pos.y < groundY(p.pos.x, p.pos.z) || p.life <= 0) done = true;
      if (done) { p.fx.kill(); if (this.projectiles[i] === p) this.projectiles.splice(i, 1); }
    }
    if (!this.big && e.alt > 0) e.alt = Math.max(0, e.alt - dt * 15);
    this.updateFighter(e, a || P, dt);
    if (a) this.updateFighter(a, e, dt);
    this.cx?.update(dt);
    if (this.enemy !== e) return;
    if (this.over || e.mon.hp <= 0) { e.sync(dt); a?.sync(dt); return; }
    if (e.state === 'caught') { if (a) { a.play('battle'); a.sync(dt); } return; }

    this.strafeT -= dt; if (this.strafeT < 0) { this.strafeT = rr(2, 4); this.strafe *= -1; }

    // ally control
    if (a && a.mon.hp > 0) {
      const d = a.distTo(e.pos) - e.radius;
      if (this.queue && !a.mon.moves[this.queue.i]) this.queue = null;
      if (this.queue) {
        if (a.status !== 'freeze') this.queue.t -= dt; const m = MOVES[a.mon.moves[this.queue.i]];
        if (a.busy <= 0) {
          if (this.inRange(a, e, m) || m.fx === 'splash') { const i = this.queue.i; this.queue = null; this.use(a, e, i); }
          else if (this.queue.t < 0) { this.queue = null; }
          else { a.moveTo(e.pos.x, e.pos.z, Math.max(11, a.sp.speed * 1.5), dt, 14); a.play('run', 0.1, 1.4); }
        }
      } else if (a.busy <= 0 && a.dodgeT <= 0 && this.allySpot) {
        const gd = a.distTo(this.allySpot); if (gd > 1) { a.moveTo(this.allySpot.x, this.allySpot.z, clamp(gd * 3, 4, 14), dt, 12); a.play('run', 0.15, 1.2); } else a.play('battle');
      } else if (a.busy <= 0 && a.dodgeT <= 0) {
        // hold a position between player and enemy
        const want = this.boss ? 12 : this.alpha ? 9 : clamp(5.5 + e.radius, 5.5, 9);
        _a.set(P.pos.x - e.pos.x, 0, P.pos.z - e.pos.z); const pd = _a.length(); _a.normalize();
        const off = Math.min(want + e.radius, Math.max(3, pd - (this.boss ? 3 : 4)));
        const lat = this.boss ? 3 : 3.2 + a.radius; const gx = e.pos.x + _a.x * off + _a.z * lat, gz = e.pos.z + _a.z * off - _a.x * lat;
        const gd = Math.hypot(gx - a.pos.x, gz - a.pos.z);
        if (gd > (a.repositioning ? 0.8 : this.boss ? 4.5 : 2.5)) { a.repositioning = true; const sp = clamp(gd * 2.5, 5, 16); const yaw = a.yaw; a.moveTo(gx, gz, sp, dt, 12); a.play('run', 0.15, 1.2); }
        else { a.repositioning = false; a.play('battle'); }
      }
    }
    // enemy AI
    const tgt = a && a.mon.hp > 0 ? a : null;
    if (this.boss) this.bossAI(dt, tgt);
    else if (this.alpha) this.alphaAI(dt, tgt);
    else if (tgt && this.cx) this.cx.ai(dt, tgt);
    else if (tgt) {
      const d = e.distTo(tgt.pos);
      if (e.busy <= 0) {
        this.aiT -= e.status === 'para' ? dt * 0.6 : dt;
        const opts = e.mon.moves.map((id, i) => [MOVES[id], i]).filter(([m, i]) => e.cds[i] <= 0);
        if (this.aiT <= 0 && opts.length && !g.passive) {
          const inR = opts.filter(([m]) => this.inRange(e, tgt, m));
          if (inR.length) {
            inR.sort((x, y) => (y[0].power * (effectiveness(y[0].type, tgt.mon.types) + 0.2) * rr(0.5, 1.5)) - (x[0].power * (effectiveness(x[0].type, tgt.mon.types) + 0.2) * rr(0.5, 1.5)));
            this.use(e, tgt, inR[0][1]); this.aiT = rr(1.6, 2.8);
          } else { e.moveTo(tgt.pos.x, tgt.pos.z, e.sp.speed, dt); e.loco(); }
        } else if (d > 16) { e.moveTo(tgt.pos.x, tgt.pos.z, e.sp.speed * 0.8, dt); e.loco(); }
        else if (d < 3.5 + e.radius) { _a.subVectors(e.pos, tgt.pos).setY(0).normalize(); e.pos.addScaledVector(_a, 3 * dt); e.play('walk'); }
        else if (this.strafeT > 1.5 && !e.sp.water) { _a.subVectors(tgt.pos, e.pos).setY(0).normalize(); const sx = -_a.z * this.strafe, sz = _a.x * this.strafe; e.pos.x += sx * 1.8 * dt; e.pos.z += sz * 1.8 * dt; e.play('walk', 0.25, 0.8); }
        else e.play('battle');
      }
    } else if (e.busy <= 0) e.play('battle');
    // separation & bounds
    if (a && !this.big) { const d = a.distTo(e.pos), min = a.radius + e.radius; if (d < min && d > 0.01) { _a.subVectors(a.pos, e.pos).setY(0).normalize().multiplyScalar((min - d) * 0.5); a.pos.add(_a); e.pos.sub(_a); } }
    if (this.boss && a) clampArena(a.pos, ARENA_R - 3);
    if (this.alpha) { if (a) clampTo(a.pos, this.alpha, this.alpha.r); clampTo(e.pos, this.alpha, this.alpha.r - 3); }
    e.sync(dt); a?.sync(dt);
    if (!this.big && P.pos.distanceTo(e.pos) > 70) g.endBattle('flee');
  }

  // Alpha bosses of the frontier: three phases, each with its own signature hazard.
  alphaAI(dt, tgt) {
    const e = this.enemy, g = this.g, A = this.alpha, fx = g.vfx; const frac = e.mon.hp / e.mon.maxHp;
    const ph = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
    if (ph > this.phase) { this.phase = ph; e.busy = 2.2; e.once('roar', { dur: 2.2 }); g.x.onAlphaPhase(this, ph); }
    if (this.hold) return;
    e.alt = damp(e.alt, A.hover ? (e.lunge ? 0.3 : A.hover + Math.sin(this.t * 1.2) * 0.5) : 0, 3, dt);
    if (rand() < 0.5) { const r = e.radius + 1; fx.P(fx.add, e.pos, { ox: rr(-r, r), oy: rr(0, e.height), oz: rr(-r, r), vy: rr(2, 4), c0: pal(A.pal)[2], c1: pal(A.pal)[1], k: 3, s0: 0.6, s1: 0, life: 1.3, spr: SPR.glow }); }
    const P = g.player.pos;
    if (!e.lunge && e.busy <= 0) {
      this.orbitA = (this.orbitA || 0) + dt * 0.3 * this.strafe;
      const base = Math.atan2(A.z - P.z, A.x - P.x); const oa = base + Math.sin(this.orbitA * 1.4) * 0.8; const R = 13 + e.radius;
      const gp = clampTo(V(P.x + Math.cos(oa) * R, 0, P.z + Math.sin(oa) * R), A, A.r - 5);
      const d = Math.hypot(gp.x - e.pos.x, gp.z - e.pos.z);
      if (d > (e.repositioning ? 1 : 4)) { e.repositioning = true; const st = Math.min(d, dt * (5 + d * 0.8)); e.pos.x += (gp.x - e.pos.x) / d * st; e.pos.z += (gp.z - e.pos.z) / d * st; e.play('walk', 0.3); }
      else { e.repositioning = false; e.play('battle', 0.3); }
    }
    if (!tgt || g.passive) return;
    this.hazT = (this.hazT ?? 5) - dt;
    if (this.hazT <= 0 && (this.phase >= 2 || this.t > 8)) { this.hazT = [0, 9, 6, 4.2][this.phase] * (this.cx?.mech ? 1.5 : 1) * (this.cx?.pace || 1); if (!this.cx?.mech || this.cx.mech.state === 'idle') this.alphaHazard(tgt); }
    if (e.busy > 0) return;
    this.aiT -= dt;
    if (this.aiT <= 0) {
      const order = [0, 1, 2, 3].filter(i => e.cds[i] <= 0 && i !== this.lastMove);
      if (!order.length) { this.aiT = 0.5; return; }
      const i = order[Math.floor(rand() * order.length)]; this.lastMove = i;
      this.use(e, tgt, i); this.aiT = [0, 2.4, 1.9, 1.4][this.phase] * rr(0.8, 1.2); this.chain();
    }
  }
  // Harder settings shorten the gap between boss attacks and sometimes chain two together.
  chain() { const cx = this.cx; if (!cx || cx.pace === 1) return; this.aiT *= cx.pace; const e = this.enemy;
    if (cx.pace < 1) { for (let i = 0; i < 4; i++) e.cds[i] *= 0.5 + cx.pace / 2; this.chainK = (this.chainK || 0) + (1 - cx.pace) * 1.6 * rr(0.6, 1.4); if (!this.chained && this.chainK >= 0.8) { this.chainK = 0; this.chained = true; this.aiT = 0.2; e.busy *= 0.85; cx.note('chain'); } else this.chained = false; } }
  alphaHazard(tgt) {
    const e = this.enemy, g = this.g, A = this.alpha, fx = g.vfx; const mv = MOVES[A.haz]; const n = this.phase + 1;
    const blast = (p, r, delay) => {
      p = clampTo(groundP(p), A, A.r); p.y = groundY(p.x, p.z); fx.telegraph(p, r, delay); this.cx?.threat(delay, p, r);
      g.after(delay, () => { if (this.over || e.state === 'caught') return;
        if (A.style === 'spikes') { fx.spikes(p, A.pal, 7, r * 0.8, 4.5, { glowK: 1.2, dur: 1.4 }); fx.decal(p, A.pal, r, 2); }
        else if (A.style === 'orb') { fx.shellFx(p.clone().setY(p.y + 1), A.pal, 0.5, r * 1.3, 0.5, 2); fx.ringFx(p, A.pal, r * 1.6, 0.6, 2); }
        else fx.pillar(p, A.pal, r * 0.8, 30, 0.7, 1.8);
        fx.impact(p.clone().setY(p.y + 1), A.pal, 1.6, p); g.audio.sfx(mv.type, { volume: 0.35 }); g.shake(0.15);
        if (this.ally && this.ally.distTo(p) < r + 0.4) this.damage(e, this.ally, mv, 0.45); this.hitPlayerCheck(e, mv, p, r); });
    };
    if (A.style === 'ring' || (this.phase === 3 && rand() < 0.4)) { // expanding rings from the boss
      const c = e.pos.clone(); for (let w = 0; w < 2; w++) for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283 + w * 0.39, d = 7 + w * 7; blast(V(c.x + Math.cos(a) * d, 0, c.z + Math.sin(a) * d), 3, 1.2 + w * 0.6); }
    } else if (A.style === 'line') { // a marching line of eruptions toward the player
      const c = e.pos.clone(); const dir = V(tgt.pos.x - c.x, 0, tgt.pos.z - c.z).normalize();
      for (let l = 0; l < (this.phase > 1 ? 3 : 1); l++) { const d2 = dir.clone().applyAxisAngle(V(0, 1, 0), [0, 0.6, -0.6][l]); for (let k = 0; k < 5; k++) blast(c.clone().addScaledVector(d2, 6 + k * 5), 3, 1.0 + k * 0.2); }
    } else for (let k = 0; k < n + 1; k++) blast((k === 0 ? g.player.pos : tgt.pos).clone().add(V(k > 1 ? rr(-8, 8) : 0, 0, k > 1 ? rr(-8, 8) : 0)), 3.6, 1.3 + k * 0.15);
  }
  bossAI(dt, tgt) {
    const e = this.enemy, g = this.g; const frac = e.mon.hp / e.mon.maxHp;
    const ph = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
    if (ph > this.phase) { this.phase = ph; this.roarT = 2.2; e.busy = 2.2; e.once('roar', { dur: 2.2 }); g.onBossPhase(ph); }
    if (this.hold) return;
    this.orbitA = (this.orbitA ?? Math.atan2(e.pos.z - L.summit.z, e.pos.x - L.summit.x));
    if (!e.lunge) {
      if (e.busy <= 0) {
        this.orbitA += dt * 0.22 * this.strafe * (this.phase === 3 ? 1.5 : 1);
        const P = g.player.pos; const R = 27 + Math.sin(this.t * 0.4) * 4; const base = Math.atan2(L.summit.z - P.z, L.summit.x - P.x); const oa = (Math.hypot(P.x - L.summit.x, P.z - L.summit.z) < 8 ? this.orbitA : base + Math.sin(this.orbitA * 1.5) * 0.9); const gp = this.bossSpot ? V(this.bossSpot.x + Math.sin(this.t * 0.5) * 3, 0, this.bossSpot.z) : clampArena(V(P.x + Math.cos(oa) * R, 0, P.z + Math.sin(oa) * R), ARENA_R - 8); const gx = gp.x, gz = gp.z;
        const d = Math.hypot(gx - e.pos.x, gz - e.pos.z); const st = Math.min(d, dt * (10 + d));
        if (d > 0.01) { e.pos.x += (gx - e.pos.x) / d * st; e.pos.z += (gz - e.pos.z) / d * st; }
        e.play(d > 6 ? 'walk' : 'battle', 0.4);
      } else if (!e.beaming && !e.actor.oneShot) e.play('battle', 0.3);
    }
    e.alt = damp(e.alt, (e.lunge ? 0 : 1.5 + Math.sin(this.t * 0.8) * 1.2), 2, dt);
    // aura motes
    if (rand() < 0.5) g.vfx.P(g.vfx.add, e.pos, { ox: rr(-6, 6), oy: rr(0, 14), oz: rr(-6, 6), vy: rr(2, 5), c0: pal('ascent')[2], c1: pal('ascent')[1], k: 3, s0: 0.7, s1: 0, life: 1.5, spr: SPR.glow });
    if (!tgt || e.busy > 0 || g.passive) return;
    this.aiT -= dt;
    // ambient hazard rain in later phases
    this.hazT = (this.hazT ?? 4) - dt;
    if (this.phase >= 2 && this.hazT <= 0 && (!this.cx?.mech || this.cx.mech.state === 'idle')) {
      this.hazT = (this.phase === 3 ? 3.5 : 5) * (this.cx?.pace || 1);
      for (let k = 0; k < 3; k++) { const p = (k === 0 ? g.player.pos : tgt.pos).clone().add(V(k ? rr(-8, 8) : 0, 0, k ? rr(-8, 8) : 0)); p.y = L.summit.y; g.vfx.telegraph(p, 4, 1.3, 'ascent'); this.cx?.threat(1.3, p, 4);
        g.after(1.3, () => { if (this.over || e.state === 'caught') return; g.vfx.pillar(p, 'ascent', 3.5, 40, 0.7, 2); g.vfx.impact(p.clone().setY(p.y + 1), 'ascent', 2, p); g.audio.sfx('explosion', { volume: 0.4 }); g.shake(0.2);
          if (this.ally && this.ally.distTo(p) < 4.5) this.damage(e, this.ally, MOVES.dragonPulse, 0.5); this.hitPlayerCheck(e, MOVES.dragonPulse, p, 4); }); }
    }
    if (this.aiT <= 0) {
      const order = g.bossScript?.length ? [g.bossScript.shift()] : [0, 1, 2, 3].filter(i => e.cds[i] <= 0 && i !== this.lastMove);
      if (!order.length) { this.aiT = 0.5; return; }
      const i = order[Math.floor(rand() * order.length)]; this.lastMove = i;
      this.use(e, tgt, i); this.aiT = [0, 2.0, 1.5, 1.0][this.phase] * rr(0.8, 1.2); this.chain();
    }
  }
}
function groundP(p) { return V(p.x, groundY(p.x, p.z), p.z); }
function segDist(p, a, b) { const ab = _s.subVectors(b, a); const t = clamp(_t.subVectors(p, a).dot(ab) / Math.max(ab.lengthSq(), 1e-6), 0, 1); return _t.copy(a).addScaledVector(ab, t).distanceTo(p); }
const _s = V(), _t = V();
export function clampTo(p, A, r) { const dx = p.x - A.x, dz = p.z - A.z, d = Math.hypot(dx, dz); if (d > r) { p.x = A.x + dx / d * r; p.z = A.z + dz / d * r; } return p; }
export function clampArena(p, r) { const dx = p.x - L.summit.x, dz = p.z - L.summit.z, d = Math.hypot(dx, dz); if (d > r) { p.x = L.summit.x + dx / d * r; p.z = L.summit.z + dz / d * r; } return p; }
