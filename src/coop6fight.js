// Shared co-op fights. Everyone fights their own copy of the same foe; health is shared as a fraction
// and settled by whoever owns the fight. Each helper earns their own rewards and their own catch.
import * as THREE from 'three';
import { SPECIES, MOVES, makeMon } from './data.js';
import { Creature, groundY } from './creature.js';
import { loadModel, modelReady, MODELS } from './models.js';
import { ALPHAS } from './expansion.js';
import { FINAL } from './adventure.js';
import { TUNE4 } from './saga.js';
import { L, ARENA_R, getHeight } from './terrain.js';
import { clamp, rr } from './util.js';

const KIND = { wild: 'battle', raid: 'raid', giant: 'giant invasion', boss: 'boss fight' };
const r3 = v => Math.round(v * 1000) / 1000, r1 = v => Math.round(v * 10) / 10;
const num = (v, d = 0) => Number.isFinite(v) ? v : d;

export function kindOf(b) {
  const e = b.enemy;
  if (e.trainer || b.cx?.dbl && !b.alpha?.raid) return null;
  if (b.alpha?.raid) return 'raid';
  if (b.big) return 'boss';
  if (e.giant) return 'giant';
  if (e.guard || e.scripted || e.x4down || e.noCatch || e.script) return null;
  return 'wild';
}

export class Fights {
  constructor(C) { this.C = C; this.g = C.g; this.all = new Map(); this.cur = null; this.n = 0; this.prizes = []; this.log = []; }
  get me() { return this.C.me; }
  label(F) { return `${F.kind === 'giant' ? 'giant ' : ''}${SPECIES[F.id].name}`; }
  what(F) { return KIND[F.kind]; }
  wire(F) { const { fid, owner, kind, id, lv, shiny, x, z, hp, mem, A, sc, tune, nc, left } = F; return { fid, owner, kind, id, lv, shiny, x: r1(x), z: r1(z), hp: r3(hp), mem, A, sc, tune, nc, left }; }
  clean(w) {
    if (!w || typeof w.fid !== 'string' || !SPECIES[w.id] || !KIND[w.kind]) return null;
    const F = { fid: w.fid.slice(0, 60), owner: String(w.owner), kind: w.kind, id: w.id, lv: clamp(Math.round(num(w.lv, 10)), 1, 100), shiny: !!w.shiny, x: num(w.x), z: num(w.z), hp: clamp(num(w.hp, 1)), mem: (Array.isArray(w.mem) ? w.mem : []).slice(0, 4).map(String), sc: clamp(num(w.sc, 1), 0.3, 8), nc: !!w.nc, left: clamp(num(w.left, 0), 0, 600) };
    if (w.tune) F.tune = { out: clamp(num(w.tune.out, 0.8), 0.1, 4), hit: w.tune.hit ? clamp(num(w.tune.hit, 1), 0.02, 4) : undefined, in: w.tune.in ? clamp(num(w.tune.in, 0.03), 0.002, 1) : undefined };
    if (w.A) F.A = { x: num(w.A.x), z: num(w.A.z), y: num(w.A.y), r: clamp(num(w.A.r, 18), 10, 40), entry: num(w.A.entry), size: clamp(num(w.A.size, 7), 2, 16), hover: clamp(num(w.A.hover), 0, 6), x4: !!w.A.x4, mech: String(w.A.mech || ''), title: String(w.A.title || '').slice(0, 60), raid: w.A.raid ? String(w.A.raid).slice(0, 20) : null, hunt: !!w.A.hunt, big4: !!w.A.big4, music: w.A.music ? String(w.A.music).slice(0, 20) : null };
    if ((F.kind === 'raid' || F.kind === 'boss') && !F.A) return null;
    return F;
  }

  // ------------------------------------------------------------ starting
  started(b) {
    if (this.joining) return this.attach(this.joining, b);
    const kind = kindOf(b); if (!kind || !b.cx || !this.C.peers.size) return;
    const e = b.enemy, A = b.alpha;
    const F = { fid: this.me.slice(0, 8) + '-' + Date.now().toString(36) + '-' + (++this.n), owner: this.me, kind, id: e.id, lv: e.mon.level, shiny: !!e.mon.shiny, x: e.pos.x, z: e.pos.z, hp: e.mon.hp / e.mon.maxHp, mem: [this.me], sc: e.scaleMul || 1, nc: !!e.noCatch,
      tune: e.tune && { out: e.tune.out, hit: e.tune.hit, in: e.tune.in }, left: b.cx.dbl?.left || 0 };
    if (b.boss) F.A = { x: L.summit.x, z: L.summit.z, y: L.summit.y + 0.06, r: ARENA_R - 4, entry: 0, size: 12, hover: 2, x4: false, title: 'Sovereign of the Sky' };
    else if (A) F.A = { x: A.x, z: A.z, y: A.y, r: A.r, entry: A.entry, size: A.size, hover: A.hover || 0, x4: !!A.x4, mech: A.mech, title: A.title, raid: A.raid || null, hunt: !!A.hunt, big4: !!A.big4, music: A.music || null };
    this.all.set(F.fid, F); this.attach(F, b); this.C.send({ t: 'fight', f: this.wire(F) });
  }
  attach(F, b) {
    this.cur = F; F.b = b; b.coop = F; F.last = b.enemy.mon.hp; F.pend = 0; F.seq = 0; F.sent = []; F.ack = {}; F.sendT = 0; F.dealt = 0; F.time = 0; F.over = false; F.dirty = false; F.caught = false;
    if (F.owner !== this.me) this.setHp(F, F.hp);
    // Damage is shared out so a full party doesn't flatten every foe at once.
    const dmg = b.damage.bind(b);
    b.damage = (att, def, m, frac) => {
      if (def === b.enemy && att.side === 'ally') {
        if (F.over) return; const n = F.mem.length, k = n > 1 ? 1 / (1 + (F.kind === 'wild' ? 0.6 : 0.45) * (n - 1)) : 1;
        return dmg(att, def, m, frac * k);
      }
      return dmg(att, def, m, frac);
    };
    b.floor6 = (def, d) => { if (def !== b.enemy || F.owner === this.me || F.over) return d; const room = def.mon.hp - 1; if (d > room) { F.pend += (d - room) / def.mon.maxHp; F.sendT = 0; return Math.max(0, room); } return d; };
    const faint = b.faint.bind(b);
    b.faint = c => {
      if (c === b.enemy) {
        if (F.owner !== this.me && !F.over) { c.mon.hp = 1; this.flush(F, true); return; }
        if (!F.over) this.finish(F, 'win');
      }
      faint(c);
    };
    const use = b.use.bind(b);
    b.use = (att, def, i) => { if (att.side === 'ally' && !att.dbl && F.mem.length > 1) this.C.send({ t: 'mv', f: F.fid, m: att.mon.moves[i] }); return use(att, def, i); };
    if (b.cx) { const extra = b.cx.extra.bind(b.cx); b.cx.extra = () => { const s = extra(), o = F.mem.filter(i => i !== this.me).map(i => this.C.nameOf(i)); return o.length ? (s ? s + ' · ' : '') + 'With ' + o.join(', ') : s; }; }
  }
  setHp(F, f) { const e = F.b.enemy.mon; e.hp = clamp(Math.round(f * e.maxHp), 1, e.maxHp); F.last = e.hp; }

  // ------------------------------------------------------------ joining
  open() { return [...this.all.values()].filter(F => F !== this.cur && !F.over && this.C.peers.has(F.owner)); }
  near() {
    const g = this.g, P = g.player.pos; if (g.battle || this.cur) return null; let best = null, bd = 1e9;
    for (const F of this.open()) { const c = F.A || F, d = Math.hypot(c.x - P.x, c.z - P.z); if (d < (F.A ? F.A.r + 22 : F.kind === 'giant' ? 40 : 32) && d < bd) { bd = d; best = F; } }
    return best;
  }
  // The level a helper's copy fights at, so friends at different points in the story can team up.
  levelFor(F) { const top = this.g.adv.topLevel(); return Math.round(clamp(F.lv, Math.max(2, top - 6), top + (F.kind === 'wild' ? 4 : 5))); }
  async join(F) {
    const g = this.g, A = g.adv, S = A.saga; if (!F || this.cur || this.busy || g.battle) return false;
    if (!g.canFight()) { g.ui.toast('Heal your team before joining a fight', { kind: 'warn' }); return false; }
    if (S.piece || S.league) { g.ui.toast('Finish what you’re doing first', { kind: 'warn' }); return false; }
    this.busy = true;
    try {
      await loadModel(F.id);
      if (!this.all.has(F.fid) || F.over || g.battle || !this.C.room) { g.ui.toast('That fight has already ended', { kind: 'info' }); return false; }
      const own = this.ownBoss(F), P = g.player.pos, c0 = F.A || F, d = Math.hypot(c0.x - P.x, c0.z - P.z);
      const inside = F.A ? d < F.A.r - 2 : d < 30;
      if (!inside) {
        const peer = this.C.peers.get(F.owner), a = (peer?.has ? Math.atan2(peer.pos.x - c0.x, peer.pos.z - c0.z) : F.A?.entry || 0) + 0.5, r = F.A ? F.A.r * 0.7 : 11;
        await this.C.travel(c0.x + Math.sin(a) * r, c0.z + Math.cos(a) * r, c0.x, c0.z, true);
        if (!this.all.has(F.fid) || F.over || g.battle) { g.ui.toast('That fight has already ended', { kind: 'info' }); return false; }
      } else this.C.visit(c0.x, c0.z);
      if (g.player.mount) g.player.dismount(true);
      this.dropGhost(F);
      const c = this.body(F, own); if (!c) return false;
      for (const o of [...g.creatures]) if (o !== c && !o.sp.boss && !o.alpha && !o.guard && o.distTo(c.pos) < 25) g.removeCreature(o);
      F.joined = true; this.joining = F; try { g.startBattle(c); } finally { this.joining = null; }
      if (this.cur !== F) { this.discard(F, c); return false; }
      if (!F.mem.includes(this.me)) F.mem.push(this.me);
      this.C.send({ t: 'fjoin', f: F.fid }, F.owner);
      g.ui.say(`You joined ${this.C.nameOf(F.owner)} against ${this.label(F)}!`, 2);
      return true;
    } catch (e) { console.warn('join failed', e); return false; } finally { this.busy = false; }
  }
  // The helper's own version of this boss, when their story stands at the same point.
  ownBoss(F) {
    const g = this.g, A = g.adv; if (F.kind !== 'boss') return null;
    if (F.id === 'rayquaza') return g.boss && g.boss.state === 'perch' && A.bossReady('rayquaza') && !A.s.done ? g.boss : null;
    const B = g.x.alphas.find(B => B.id === F.id && !B.raid && !B.gone && !B.coop && Math.hypot(B.x - F.A.x, B.z - F.A.z) < 30);
    return B && (B.x4 ? !!B.run && !B.run.dead : A.bossReady(B.id) && !B.rematch) ? B : null;
  }
  body(F, own) {
    const g = this.g, X = g.x, A = g.adv, S = A.saga, lv = this.levelFor(F); F.own = !!own; F.tmp = null;
    if (own && !own.r) { own.pos.set(F.x, own.pos.y, F.z); own.alt = 2; own.sync(0); g.bossMoodTarget = 1; g.dex.rayquaza ||= { seen: true, caught: false, count: 0 }; return own; }
    if (own) { const c = own.c || X.spawnAlpha(own); c.pos.x = F.x; c.pos.z = F.z; c.sync(0); g.bossMoodTarget = 0.45; return c; }
    if (F.A) {
      const D = F.A.x4 || !(ALPHAS[F.id] || F.id === 'eternatus') ? S.bossDef(F.id) : { ...(ALPHAS[F.id] || FINAL) };
      const B = { ...D, ...F.A, id: F.id, c: null, x4: true, coop: F, lv, trig: 0, hold4: true, mech: F.A.x4 ? F.A.mech : '', music: F.A.music || 'alpha', title: F.A.title || D.title, final: false, onStart: () => {} };
      if (F.id === 'rayquaza') Object.assign(B, { pal: 'ascent', glow: 0x30ff90, size: 14, hover: 2 });
      if (F.kind === 'raid') { B.raid = F.A.raid || 'valley'; B.npcs = []; B.duo = { raid: true, squad: [], limit: F.left || TUNE4.raidTime, power: 0.5 }; }
      else B.raid = null;
      X.alphas.push(B); F.tmp = B;
      const c = X.spawnAlpha(B); if (c.sp.boss) { c.sp = { ...c.sp, boss: false }; c.radius = 4; }
      c.mon.level = lv; c.pos.x = F.x; c.pos.z = F.z; c.sync(0); c.noCatch = true; c.noCatchMsg = 'Win together to earn your catch!'; g.bossMoodTarget = 0.45;
      return c;
    }
    const c = X.make(F.id, F.x, F.z, { level: lv, shiny: F.shiny, ground: true, scale: F.sc }); c.coop = F; c.wild2 = true;
    if (F.tune && !F.tune.in) c.tune = { out: F.tune.out, hit: F.tune.hit };
    if (F.kind === 'giant') { c.guard = 'x4'; c.scripted = true; c.giant = true; c.noCatch = true; c.noCatchMsg = 'Topple the giant together to earn your catch!'; c.radius = Math.min(c.radius, 3.5); c.fxScale = 1.8; c.music = S.music('alpha'); c.aura = 'fire'; c.actor.setGlow(0xff6020, 0.6);
      c.x4down = c => this.giantPrize(c); }
    return c;
  }
  giantPrize(c) { const S = this.g.adv.saga, keep = S.inv; S.inv = null; try { S.giantDown(c); } finally { S.inv = keep; } }
  // Rewards for helping with a boss that isn't part of the helper's own story right now.
  bossPrize(B, mon) {
    const g = this.g, A = g.adv, raid = !!B.raid, had = !!g.dex[B.id]?.caught;
    A.event(raid ? 'raid' : 'coopboss'); g.giveExp(A.expFor(B.lv) * (raid || B.hunt ? 6 : 7), null); g.healAll();
    A.give({ cash: (raid ? 3000 : 2500) + B.lv * 80, items: { candy: 1, ultra: 5 } });
    g.ui.toast(`You and your friends overcame ${SPECIES[B.id].name}!`, { kind: 'level', label: 'Co-op Victory', icon: SPECIES[B.id].icon });
    this.dropTmp(B);
    return had ? null : mon;
  }
  dropTmp(B) { B.gone = true; const i = this.g.x.alphas.indexOf(B); if (i >= 0) this.g.x.alphas.splice(i, 1); }
  discard(F, c) { if (F.tmp) { this.dropTmp(F.tmp); this.g.removeCreature(c); F.tmp.c = null; F.tmp = null; } else if (!F.own && c?.alive) this.g.removeCreature(c); }

  // ------------------------------------------------------------ per frame
  update(dt) {
    const F = this.cur;
    if (F && !F.over && this.g.battle === F.b) {
      const e = F.b.enemy.mon; F.time += dt; F.sendT -= dt;
      if (F.owner === this.me) { if (F.late && F.b.enemy.state !== 'caught' && !F.b.over) { const d = F.late; F.late = 0; this.hurt(F, d); if (F.over) return; } const f = e.hp / e.maxHp; if (Math.abs(f - F.hp) > 0.0005) { if (f < F.hp) F.dealt += F.hp - f; F.hp = f; F.dirty = true; } F.x = F.b.enemy.pos.x; F.z = F.b.enemy.pos.z; if (F.b.cx?.dbl) F.left = F.b.cx.dbl.left;
        if (F.dirty && F.sendT <= 0) { F.sendT = 0.15; F.dirty = false; this.C.send({ t: 'hp', f: F.fid, hp: r3(F.hp), ack: F.ack }); } }
      else { this.collect(F); if (F.pend > 0 && F.sendT <= 0) this.flush(F); }
    }
    for (const O of this.all.values()) if (O !== this.cur) this.ghost(O, dt);
    if (this.prizes.length) this.prizes = this.prizes.filter(p => { if (!p.c.alive) return false; p.t -= dt; if (p.c.state === 'caught' || this.g.balls.some(b => b.tgt === p.c)) return true;
      if (p.t <= 0 || p.c.distTo(this.g.player.pos) > 70) { this.g.vfx.burst(p.c.center, 'normal', 16, { speed: 5 }); this.g.removeCreature(p.c); return false; } return true; });
  }
  collect(F) { const e = F.b.enemy.mon; if (e.hp < F.last) F.pend += (F.last - e.hp) / e.maxHp; else if (e.hp > F.last) e.hp = F.last; F.last = e.hp; }
  flush(F) { this.collect(F); if (F.pend <= 0) return; F.seq++; F.dealt += F.pend; F.sent.push([F.seq, F.pend]); this.C.send({ t: 'hit', f: F.fid, d: Math.round(F.pend * 1e4) / 1e4 || 1e-4, s: F.seq }, F.owner); F.pend = 0; F.sendT = 0.15; }

  // A stand-in so passers-by can see a friend's fight.
  ghost(F, dt) {
    const g = this.g, d = Math.hypot(F.x - g.player.pos.x, F.z - g.player.pos.z);
    if (d > 220) return this.dropGhost(F);
    if (!F.ghost) {
      if (!modelReady(F.id)) { if (!F.loading) { F.loading = true; loadModel(F.id).catch(() => {}); } return; }
      const own = F.A && (F.id === 'rayquaza' ? g.boss : g.x.alphas.find(B => B.id === F.id && B.c && Math.hypot(B.x - F.A.x, B.z - F.A.z) < 30)?.c);
      if (own) { own.actor.root.visible = false; F.hid = own; }
      const sp = SPECIES[F.id], sc = F.A ? (F.id === 'rayquaza' ? 14 : F.A.size) / (MODELS[F.id].size.y * sp.scale) : F.sc;
      const c = F.ghost = new Creature(g, F.id, makeMon(F.id, F.lv, F.shiny), F.x, F.z, sc); c.state = 'battle'; c.alt = F.A?.hover || 0; c.sync(0); c.play('battle', 0);
      if (F.kind !== 'wild') c.actor.setGlow(0xff6020, 0.5);
    }
    if (F.hid?.alive) F.hid.actor.root.visible = false;
    const c = F.ghost, k = 1 - Math.exp(-dt * 6), mx = (F.x - c.pos.x) * k, mz = (F.z - c.pos.z) * k; c.pos.x += mx; c.pos.z += mz;
    if (F.yaw !== undefined) c.faceTo(c.pos.x + Math.sin(F.yaw), c.pos.z + Math.cos(F.yaw), 6, dt);
    c.play(Math.hypot(mx, mz) / Math.max(dt, 1e-3) > 2 ? 'walk' : 'battle'); c.sync(dt); c.actor.update(dt);
  }
  dropGhost(F) { if (F.ghost) { F.ghost.remove(); F.ghost = null; } if (F.hid?.alive) F.hid.actor.root.visible = true; F.hid = null; }

  // ------------------------------------------------------------ messages
  recv(m, from) {
    const g = this.g;
    if (m.t === 'fight') { const F = this.clean(m.f); if (!F || this.all.has(F.fid)) return; F.owner = from; this.all.set(F.fid, F);
      g.ui.toast(g.fmt(`${this.C.nameOf(from)} is fighting ${this.label(F)} (Lv. ${F.lv}). Walk up and press {E}, or press {Y} to join.`), { kind: F.kind === 'wild' ? 'info' : 'warn', label: 'Co-op ' + KIND[F.kind], icon: SPECIES[F.id].icon }); return; }
    const F = this.all.get(m.f); if (!F) { if (m.t === 'fjoin' && typeof m.f === 'string') this.C.send({ t: 'fend', f: m.f, why: this.won6?.has(m.f) ? 'win' : 'flee' }, from); return; }
    if (m.t === 'fjoin' && F === this.cur && F.over) { this.C.send({ t: 'fend', f: F.fid, why: 'win', by: F.by || this.me }, from); return; } const mine = F === this.cur, boss = mine && F.owner === this.me;
    if (m.t === 'fjoin' && boss) { if (!F.mem.includes(from)) F.mem.push(from); this.C.send({ t: 'mem', f: F.fid, mem: F.mem, hp: r3(F.hp), left: F.b.cx?.dbl?.left || 0 }); g.ui.toast(`${this.C.nameOf(from)} joined your fight!`, { kind: 'level', label: 'Co-op' }); }
    else if (m.t === 'mem' && from === F.owner) { F.mem = (m.mem || []).slice(0, 4).map(String); F.hp = clamp(num(m.hp, F.hp)); if (mine && !F.over) { this.collect(F); this.apply(F); if (F.b.cx?.dbl && m.left) F.b.cx.dbl.left = num(m.left, 60); } }
    else if (m.t === 'hit' && boss && !F.over) {
      const e = F.b.enemy, d = clamp(num(m.d), 0, 1); F.ack[from] = num(m.s); if (!F.mem.includes(from)) F.mem.push(from);
      if (e.state === 'caught' || F.b.over) { F.late = (F.late || 0) + d; F.dirty = true; return; }
      this.hurt(F, d + (F.late || 0)); F.late = 0;
    }
    else if (m.t === 'hp' && from === F.owner) { F.hp = clamp(num(m.hp, F.hp)); if (mine && !F.over) { const a = num(m.ack?.[this.me]); F.sent = F.sent.filter(s => s[0] > a); this.collect(F); this.apply(F); } }
    else if (m.t === 'fcaught' && boss && !F.over) { F.by = from; this.win(F); }
    else if (m.t === 'fleave' && boss) { F.mem = F.mem.filter(i => i !== from); this.C.send({ t: 'mem', f: F.fid, mem: F.mem, hp: r3(F.hp) }); }
    else if (m.t === 'fend' && from === F.owner) {
      if (m.why === 'win') { F.by = m.by; if (mine && !F.over) this.win(F); else this.forget(F); }
      else if (m.next) this.handover(F, String(m.next), clamp(num(m.hp, F.hp)));
      else { if (mine && !F.over) this.handover(F, this.me, F.hp); else this.forget(F); }
    }
    else if (m.t === 'mv' && mine) this.C.showMove(from, MOVES[m.m], F.b.enemy);
  }
  apply(F) { const e = F.b.enemy; if (e.state === 'caught') return; const left = F.hp - F.pend - F.sent.reduce((s, q) => s + q[1], 0); const was = e.mon.hp; this.setHp(F, left); if (e.mon.hp < was && F.time - (F.fxT || 0) > 0.6) { F.fxT = F.time; e.actor.flash(0x9fd8ff, 0.3, 0.12); } }
  hurt(F, d) { const e = F.b.enemy, n = Math.max(1, Math.round(d * e.mon.maxHp)); e.mon.hp = Math.max(0, e.mon.hp - n); F.hp = e.mon.hp / e.mon.maxHp; F.dirty = true;
    if (F.time - (F.fxT || 0) > 0.5) { F.fxT = F.time; this.g.popup(e, String(n), 'weak'); e.actor.flash(0x9fd8ff, 0.35, 0.12); }
    if (e.mon.hp <= 0) F.b.faint(e); }
  // The shared foe is down.
  win(F) {
    const g = this.g, b = F.b, e = b.enemy; if (g.battle !== b) return;
    const k = g.captures.find(k => k.c === e && !k.done);
    if (k) { if (k.success) { if (F.owner === this.me) this.finish(F, 'win'); F.over = true; return; } // let a sure catch land
      g.captures.splice(g.captures.indexOf(k), 1); k.mesh.removeFromParent(); g.refund(k); if (k.c0) e.pos.copy(k.c0); e.actor.root.visible = true; e.actor.body.scale.setScalar(1); e.actor.holdFlash = false; e.actor.blob.visible = !e.sp.water; e.state = 'battle'; e.sync(0); }
    if (F.owner === this.me) this.finish(F, 'win'); F.over = true; F.helped = true;
    if (e.mon.hp > 0 || !b.over) { e.mon.hp = 0; if (!b.over) b.faint(e); }
  }
  finish(F, why) {
    if (F.over) return; F.over = true; F.helped = true; F.hp = 0;
    if (F.owner === this.me) { (this.won6 ||= new Set()).add(F.fid); this.C.send({ t: 'fend', f: F.fid, why, by: F.by || this.me }); }
  }
  caught(c) {
    const F = this.cur; if (!F || F.b.enemy !== c) return; F.caught = true;
    if (F.over) return; F.by = this.me;
    if (F.owner === this.me) this.finish(F, 'win'); else { F.over = true; this.C.send({ t: 'fcaught', f: F.fid }, F.owner); }
  }
  handover(F, next, hp) {
    F.mem = F.mem.filter(i => i !== F.owner); F.owner = next; F.hp = hp;
    if (F === this.cur && next === this.me) { F.ack = {}; F.pend = 0; F.sent = []; F.dirty = true; if (!F.mem.includes(this.me)) F.mem.unshift(this.me); this.g.ui.toast('You’re leading this fight now', { kind: 'info', label: 'Co-op' }); }
    else if (F === this.cur) { F.pend += F.sent.reduce((s, q) => s + q[1], 0); F.sent = []; }
  }
  left(id) {
    for (const F of [...this.all.values()]) {
      if (F.owner === id) { const rest = F.mem.filter(i => i !== id); if (!rest.length) { this.forget(F); continue; } this.handover(F, rest[0], F.hp); }
      else F.mem = F.mem.filter(i => i !== id);
    }
  }
  forget(F) { this.dropGhost(F); this.all.delete(F.fid); }

  // ------------------------------------------------------------ ending
  ended(b, why) {
    const F = b.coop; if (!F || F !== this.cur) return; this.cur = null; const g = this.g, e = b.enemy, won = why === 'win' || why === 'caught';
    if (!won) {
      if (!F.over) { if (F.owner === this.me) { const next = F.mem.find(i => i !== this.me && this.C.peers.has(i)); this.C.send({ t: 'fend', f: F.fid, why: 'flee', next, hp: r3(F.hp) }); if (next) { this.handover(F, next, F.hp); F.b = null; this.tidy(F, e); return; } }
        else { this.flush(F); this.C.send({ t: 'fleave', f: F.fid }, F.owner); F.mem = F.mem.filter(i => i !== this.me); F.b = null; this.tidy(F, e); return; } }
      this.tidy(F, e); this.forget(F); return;
    }
    if (!F.over) this.finish(F, 'win');
    const shared = F.mem.length > 1 || (F.by && F.by !== this.me) || !!e.coop || !!b.alpha?.coop || F.joined;
    if (b.alpha?.coop) this.dropTmp(b.alpha);
    this.forget(F);
    if (!shared) return;
    this.log.push({ kind: F.kind, id: F.id, why }); g.adv.event('coop');
    const lv = e.mon.level, cash = 20 + lv * 4; g.adv.earn(cash, true); g.giveExp(g.adv.expFor(lv) * 0.25, null, 1.5, lv);
    if (F.kind === 'wild' && why === 'win') this.prize(F, e);
    else g.ui.toast(`Co-op bonus: ₽${cash} and extra EXP`, { kind: 'info', label: 'Co-op' });
  }
  tidy(F, e) { const g = this.g; if (F.tmp) { const B = F.tmp; F.tmp = null; this.dropTmp(B); g.removeCreature(e); B.c = null; } else if (e.coop === F) g.removeCreature(e); F.own = false; }
  // After a shared wild victory each helper gets a catch of their own.
  prize(F, e) {
    const g = this.g, x = e.pos.x, z = e.pos.z, lv = e.mon.level;
    g.after(1.2, () => {
      if (!modelReady(F.id) || g.mode !== 'play') return;
      const c = g.x.make(F.id, x, z, { level: lv, shiny: F.shiny, ground: true }); c.mon.hp = Math.max(1, Math.round(c.mon.maxHp * 0.15)); c.prize6 = true; c.aware = false; c.graceT = 1e9; c.aura = 'gold';
      c.sp = { ...c.sp, temper: 'calm', behavior: 'guard', catch: Math.max(c.sp.catch, 0.3) * 1.5 };
      if (g.nuz && !g.nuz.can(c)) { g.removeCreature(c); return; }
      c.script = (c, dt) => { c.speedNow = 0; c.aware = false; c.faceTo(g.player.pos.x, g.player.pos.z, 3, dt); c.play('idle'); c.sync(dt); c.ambient(dt, 10); };
      if (!Object.keys(g.inv).some(k => ['poke', 'great', 'ultra'].includes(k) && g.inv[k] > 0)) g.x.give('poke', 3);
      this.prizes.push({ c, t: 30 }); g.vfx.ringFx(new THREE.Vector3(x, groundY(x, z), z), 'gold', 4, 0.8, 2);
      g.ui.toast(g.fmt(`${c.mon.name} is dazed. Press {X} for your own catch!`), { kind: 'level', label: 'Co-op Catch', icon: c.sp.icon });
    });
  }
  prizeTarget() { const p = this.prizes.find(p => p.c.alive && p.c.state !== 'caught'); return p?.c || null; }
  clear() {
    const F = this.cur; if (F) { F.mem = [this.me]; F.owner = this.me; F.pend = 0; F.sent = []; } // carry on alone
    for (const O of [...this.all.values()]) if (O !== this.cur) this.forget(O);
  }
  reset() { for (const O of this.all.values()) this.dropGhost(O); this.all.clear(); this.cur = null; this.prizes = []; }
}
