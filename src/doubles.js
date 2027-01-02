// Double battles: Kai's Pokémon fights beside yours against a second opponent.
import * as THREE from 'three';
import { MOVES, effectiveness } from './data.js';
import { Creature } from './creature.js';
import { loadModel, modelReady } from './models.js';
import { sendOutFx } from './movefx.js';
import { clamp, rr, rand } from './util.js';
import { matchup } from './combat.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Doubles {
  // D: { name, team: [mon], power } or, for raids, { raid: true, squad: [{ name, mon }], limit }
  constructor(cx, D) {
    this.cx = cx; this.b = cx.b; this.g = cx.g; this.D = D; this.T = cx.trainer; this.mate = null; this.foe = null; this.wait = 0.6; this.fwait = 0.3; this.stats = { mateHits: 0, foeHits: 0, swaps: 0, kos: 0 };
    this.squad = D.raid ? D.squad.map((s, i) => ({ ...s, i, c: null, wait: 0.5 + i * 0.5 })) : null; this.left = D.limit || 0;
  }
  get mates() { return this.squad ? this.squad.map(s => s.c).filter(Boolean) : this.mate ? [this.mate] : []; }
  hud() { const f = c => `${c.mon.name} ${Math.ceil(c.mon.hp / c.mon.maxHp * 100)}%`;
    if (this.squad) return `Raid ${Math.floor(Math.max(0, this.left) / 60)}:${String(Math.floor(Math.max(0, this.left) % 60)).padStart(2, '0')}${this.squad.length ? ' · ' : ''}` + this.squad.map(s => s.c ? f(s.c) : '…').join(' · ');
    return `Double battle · ${this.mate ? this.D.name + '’s ' + f(this.mate) : this.D.name + ' is regrouping'}${this.foe ? ' vs ' + f(this.foe) : ''}`; }
  raidTick(dt) {
    const b = this.b, e = b.enemy, g = this.g; if (b.over) { for (const s of this.squad) s.c?.actor.update(dt); return; }
    if (!g.passive || this.force) this.left -= dt;
    if (this.left <= 0 && e.mon.hp > 0 && e.state !== 'caught') { this.left = 0; g.ui.say(`Time’s up! ${e.sp.name} drove everyone out of the den!`, 2.5); this.D.timeout = true; g.endBattle('flee'); return; }
    const t = e.tune || { in: 0.03 };
    for (const s of this.squad) {
      if (!s.c) { if ((s.wait -= dt) > 0) continue; if (!modelReady(s.mon.id)) { loadModel(s.mon.id).catch(() => {}); s.wait = 0.5; continue; }
        s.mon.hp = s.mon.maxHp; const c = s.c = this.make(s.mon, -1); c.slot4 = s; const [x, z] = this.raidSpot(s.i); c.pos.x = x; c.pos.z = z; c.sync(0); }
      const c = s.c; c.dmgMul = t.in * (this.D.power || 0.5) * clamp(Math.pow(c.mon.level / e.mon.level, 1.5), 0.5, 1.3); c.invuln = 0;
      b.updateFighter(c, e, dt); if (b.over) return;
      c.aiT -= dt; const [x, z] = this.raidSpot(s.i);
      if (c.busy <= 0) {
        if (c.aiT <= 0 && !g.passive && e.mon.hp > 0) { const opts = c.mon.moves.map((id, i) => [MOVES[id], i]).filter(([m, i]) => m?.power && c.cds[i] <= 0 && b.inRange(c, e, m) && effectiveness(m.type, e.mon.types) > 0);
          if (opts.length) { opts.sort((p, q) => q[0].power * effectiveness(q[0].type, e.mon.types) - p[0].power * effectiveness(p[0].type, e.mon.types)); b.use(c, e, opts[0][1]); c.aiT = rr(2.2, 3.4); } else c.aiT = 0.5; }
        if (c.busy <= 0) { if (Math.hypot(x - c.pos.x, z - c.pos.z) > 2.5) { c.moveTo(x, z, 10, dt); c.play('run'); } else c.play('battle'); }
      }
      // the boss lashes out at the squad now and then
      s.hitT = (s.hitT ?? rr(4, 8)) - dt; if (s.hitT <= 0 && !g.passive) { s.hitT = rr(4, 7); const d = Math.round(c.mon.maxHp * rr(0.12, 0.22)); c.mon.hp = Math.max(0, c.mon.hp - d); g.popup(c, String(d), 'weak'); c.actor.flash(0xff4020, 0.4, 0.2); if (c.mon.hp <= 0) this.down(c); }
      if (s.c) { c.sync(dt); c.actor.update(dt); }
    }
  }
  raidSpot(i) { const b = this.b, e = b.enemy, P = this.g.player.pos, A = b.alpha; const a = Math.atan2(P.x - e.pos.x, P.z - e.pos.z) + [-1.3, 1.3, 2.6][i % 3], r = e.radius + 7; let x = e.pos.x + Math.sin(a) * r, z = e.pos.z + Math.cos(a) * r;
    const d = Math.hypot(x - A.x, z - A.z); if (d > A.r - 1) { x = A.x + (x - A.x) / d * (A.r - 1); z = A.z + (z - A.z) / d * (A.r - 1); } return [x, z]; }
  get live() { return !this.b.over && this.g.battle === this.b; }
  spot(sign) {
    const b = this.b, e = b.enemy, P = this.g.player.pos; let dx = e.pos.x - P.x, dz = e.pos.z - P.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    return sign > 0 ? [e.pos.x - dz * 6 + dx, e.pos.z + dx * 6 + dz] : [P.x + dx * 5 - dz * 5, P.z + dz * 5 + dx * 5];
  }
  make(m, sign) {
    const [x, z] = this.spot(sign); const c = new Creature(this.g, m.id, m, x, z); this.g.fitAlly(c); c.side = sign > 0 ? 'wild' : 'ally'; c.state = 'battle'; c.cds = [0.5, 1.5, 2.5, 3.5]; c.busy = 0.8; c.aiT = rr(1, 2); c.dbl = this; c.noCatch = true;
    c.yaw = Math.atan2(this.g.player.pos.x - x, this.g.player.pos.z - z) + (sign > 0 ? 0 : Math.PI); c.sync(0); c.play('battle', 0);
    sendOutFx(this.g.vfx, c.pos, 1.1); this.g.audio.sfx('sendOut', { volume: 0.6 }); return c;
  }
  sendMate() {
    const foe = (this.foe || this.b.enemy).mon; const m = this.D.team.filter(m => m.hp > 0).sort((a, b) => matchup(b, foe) - matchup(a, foe))[0]; if (!m) return;
    if (!modelReady(m.id)) { loadModel(m.id); this.wait = 0.5; return; }
    this.mate = this.make(m, -1); this.g.ui.say(`${this.D.name} sent out ${m.name}!`, 1.6); this.D.npc?.anim('throw', { dur: 0.9 });
  }
  sendFoe() {
    const e = this.b.enemy.mon; const left = this.T.team.filter(m => m.hp > 0 && m !== e); if (!left.length) return;
    const m = left[left.length - 1]; if (!modelReady(m.id)) { loadModel(m.id); this.fwait = 0.5; return; }
    this.foe = this.make(m, 1); this.foe.trainer = this.T;
  }
  // The main opponent fell: promote the second one if nobody else is waiting.
  reserve() { return this.foe && this.foe.mon.hp > 0 ? this.foe : null; }
  take() { const c = this.reserve(); if (!c) return null; const m = c.mon, p = [c.pos.x, c.pos.z]; c.remove(); this.foe = null; this.stats.swaps++; return { m, p }; }
  scale() {
    const e = this.b.enemy, t = e.tune || { out: 1, hit: 0.5 };
    if (this.mate) { const o = this.foe || e; this.mate.dmgMul = 1.25 * (t.hit || 0.5) * 0.75 * (this.D.power || 1) * clamp(1 + (this.mate.mon.level - o.mon.level) * 0.035, 0.6, 1.5); }
    if (this.foe) { const o = this.mate || this.b.ally || this.foe; this.foe.dmgMul = t.out * (this.mate ? 0.55 : 0.45) * clamp(1 + (this.foe.mon.level - o.mon.level) * 0.035, 0.6, 1.5); }
  }
  down(c) {
    const g = this.g; c.lunge = null; c.beaming = false; c.busy = 99; c.actor.stopOnce(); c.actor.once('faint', { hold: true }); g.audio.sfx('faint', { volume: 0.6 });
    if (c.slot4) { g.ui.say(`${c.slot4.name}’s ${c.mon.name} fainted!`, 1.5); c.slot4.c = null; c.slot4.wait = 6; }
    else g.ui.say(`${c === this.mate ? this.D.name + '’s' : 'The opposing'} ${c.mon.name} fainted!`, 1.8);
    if (c.slot4) {} else if (c === this.mate) { this.mate = null; this.wait = 2.2; } else { this.foe = null; this.fwait = 2.2; this.stats.kos++; g.adv?.trainerKO(c); }
    (this.gone ||= []).push({ c, t: 1.6 });
  }
  ai(c, tgt, dt, home) {
    const b = this.b; if (!tgt || c.busy > 0) return; c.aiT -= dt;
    const d = c.distTo(tgt.pos) - tgt.radius;
    if (c.aiT <= 0 && !this.g.passive) {
      const opts = c.mon.moves.map((id, i) => [MOVES[id], i]).filter(([m, i]) => m && m.power && c.cds[i] <= 0);
      const inR = opts.filter(([m]) => b.inRange(c, tgt, m));
      if (inR.length) { inR.sort((x, y) => y[0].power * effectiveness(y[0].type, tgt.mon.types) * rr(0.7, 1.3) - x[0].power * effectiveness(x[0].type, tgt.mon.types)); b.use(c, tgt, inR[0][1]); c.aiT = rr(1.8, 3); return; }
      if (opts.length) { c.moveTo(tgt.pos.x, tgt.pos.z, 9, dt); c.play('run'); return; }
    }
    if (d > 11) { c.moveTo(tgt.pos.x, tgt.pos.z, 7, dt); c.play('run'); }
    else if (d < 3.5) { const k = 3 * dt / Math.max(0.1, d + tgt.radius); c.pos.x += (c.pos.x - tgt.pos.x) * k; c.pos.z += (c.pos.z - tgt.pos.z) * k; c.play('walk'); }
    else c.play('battle');
  }
  update(dt) {
    const b = this.b;
    if (this.gone?.length) this.gone = this.gone.filter(o => { o.t -= dt; o.c.actor.update(dt); if (o.t < 0.5) o.c.actor.u.uFade.value = Math.max(0, o.t * 2); if (o.t <= 0) { o.c.remove(); return false; } return true; });
    if (this.squad) return this.raidTick(dt);
    if (b.over) { for (const c of [this.mate, this.foe]) if (c) { c.actor.update(dt); } return; }
    if (!b.over) {
      if (!this.foe && (this.fwait -= dt) <= 0) { this.fwait = 1; this.sendFoe(); }
      if (!this.mate && (this.wait -= dt) <= 0) { this.wait = 1; this.sendMate(); }
    }
    this.scale();
    const mt = this.foe || (b.enemy.mon.hp > 0 ? b.enemy : null), ft = this.mate || (b.ally?.mon.hp > 0 ? b.ally : null);
    if (this.mate) { b.updateFighter(this.mate, mt, dt); if (!b.over) this.ai(this.mate, mt, dt); this.mate?.sync(dt); this.mate?.actor.update(dt); }
    if (this.foe) { b.updateFighter(this.foe, ft, dt); if (!b.over) this.ai(this.foe, ft, dt); if (this.foe) { this.foe.sync(dt); if (!b.over) this.foe.actor.update(dt); } }
  }
  end() { for (const c of [this.mate, this.foe, ...(this.squad || []).map(s => s.c), ...(this.gone || []).map(o => o.c)]) c?.remove(); for (const s of this.squad || []) s.c = null; this.mate = this.foe = null; this.gone = []; }
}
