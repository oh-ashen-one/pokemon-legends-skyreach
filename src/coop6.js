// Co-op for up to four trainers: shared skies, visible friends, emotes, pings, regrouping and shared fights.
import * as THREE from 'three';
import { SPECIES, makeMon } from './data.js';
import { Actor, loadModel, modelReady, MODELS } from './models.js';
import { Player, MOUNTS, fitSaddle } from './player.js';
import { Creature, groundY } from './creature.js';
import { WEATHER } from './sky.js';
import { L, getHeight, inBounds } from './terrain.js';
import { beacon, groundRing } from './props4.js';
import { projectileFx, strikeFx, beamFx, novaFx, sendOutFx, palFor } from './movefx.js';
import { clamp, damp, dampAngle } from './util.js';
import { INPUT, glyph } from './input.js';
import { esc, K } from './ui4.js';
import { patchRooms, localRooms } from './net6.js';
import { Fights } from './coop6fight.js';

export const MAX_PLAYERS = 4;
const COLORS = ['#ffd23a', '#4cc9ff', '#ff7ab8', '#5be38f'];
export const EMOTES = [['wave', '👋', 'Hello!', 'order'], ['cheer', '🎉', 'Woohoo!', 'cheer'], ['love', '❤️', 'Love it!', 'happy'], ['lol', '😂', 'Haha!', 'happy'], ['help', '❗', 'Help me!', 'order'], ['go', '👍', 'Let’s go!', 'order']];
const EMOTE = Object.fromEntries(EMOTES.map(e => [e[0], e]));
const ERRS = { room_not_found: 'No room has that code. It may have closed.', room_full: 'That room is full (4 trainers).', room_needs_update: 'That room runs a newer version. Reload the game to join.', bad_code: 'Room codes are 6 letters and digits.', room_unreachable: 'Couldn’t reach the co-op service. Check your connection.', no_patch: 'Online co-op isn’t available here.' };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V();
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
const num = (v, d = 0) => Number.isFinite(v) ? v : d;
const enc = new TextEncoder(), dec = new TextDecoder();
const el = (cls, parent) => { const e = document.createElement('div'); e.className = cls; parent.append(e); return e; };
const setH = (e, v) => { if (e._h !== v) { e._h = v; e.innerHTML = v; } };
const vis = (e, on) => { if (e.hidden === !!on) e.hidden = !on; };
const clean = s => String(s || 'Trainer').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 18) || 'Trainer';
const LAST = 'skyreach-coop-last';
// Local rooms live in tabs of one browser, so each tab remembers its own room.
const box = k => k === LAST && !window.patch?.rooms ? sessionStorage : localStorage;
const store = { get(k) { try { return JSON.parse(box(k).getItem(k)); } catch { return null; } }, set(k, v) { try { v == null ? box(k).removeItem(k) : box(k).setItem(k, JSON.stringify(v)); } catch {} } };

class Peer {
  constructor(C, p) { this.C = C; this.g = C.g; this.id = p.id; this.name = clean(p.name || p.handle); this.pos = V(); this.to = V(); this.yaw = 0; this.has = false; this.on = p.connected !== false; this.info = {}; this.av = null; this.mon = null; this.mpos = V(); this.mto = V(); this.emote = null; this.heard = 0; }
  get color() { return this.C.colorOf(this.id); }
  need(id) { if (modelReady(id)) return true; if (!this.C.loading.has(id)) { this.C.loading.add(id); loadModel(id).catch(() => {}).finally(() => this.C.loading.delete(id)); } return false; }
  build() {
    const g = this.g, shim = { world: g.world, get time() { return g.time; }, get mode() { return g.mode; }, groundAt: (x, z) => g.groundAt(x, z), battle: null, target: null, after() {} };
    this.av = new Player(shim); const i = this.C.slotOf(this.id); if (i) this.av.actor.setShiny([0, 2.2, 4.0, 1.2][i]);
  }
  setMount(kind) {
    const A = this.av; if ((A.mountKind || null) === (kind || null)) return;
    if (A.mount) A.clearMount(); if (!kind || !MOUNTS[kind] || !this.need(kind)) return;
    const D = MOUNTS[kind], custom = kind !== 'arcanine' && kind !== 'lapras';
    A.mount = new Actor(kind, custom ? D.h / MODELS[kind].size.y : kind === 'arcanine' ? 1.35 : 1.5); A.mountKind = kind; A.saddle = null; A.bank = 0;
    if (custom) { A.saddle = fitSaddle(kind, A.mount, D.kind === 'fly' ? (A.mount.has('fly') ? 'fly' : 'walk') : 'idle'); A.mountSeat = A.mount.bone(A.saddle.bone); }
    else A.mountSeat = A.mount.bone('spine_01', 'EffCenter01', 'Waist', 'waist');
    if (D.kind !== 'land') A.mount.blob.visible = false; A.actor.blob.visible = false; A.actor.stopOnce(); this.g.world.scene.add(A.mount.root);
  }
  state(s) {
    if (!Array.isArray(s) || s.length < 6) return;
    this.to.set(num(s[0]), num(s[1]), num(s[2])); this.tyaw = num(s[3]); this.speed = clamp(num(s[4]), 0, 60); this.fl = num(s[5]) | 0; this.heard = this.C.clock;
    if (!this.has || this.to.distanceTo(this.pos) > 40) { this.pos.copy(this.to); this.yaw = this.tyaw; }
    if (s.length >= 10) { this.mto.set(num(s[6]), num(s[7]), num(s[8])); this.myaw = num(s[9]); if (!this.mhas || this.mto.distanceTo(this.mpos) > 40) this.mpos.copy(this.mto); this.mhas = true; } else this.mhas = false;
    this.has = true;
  }
  update(dt) {
    const g = this.g; if (!this.has) return;
    const k = 1 - Math.exp(-dt * 10); this.pos.lerp(this.to, k); this.yaw = dampAngle(this.yaw, this.tyaw, 12, dt);
    const d = this.pos.distanceTo(g.world.camera.position), show = d < 260 && !(this.fl & 16);
    if (!show) { this.hide(); return; }
    if (!this.av) this.build();
    const A = this.av, fl = this.fl, s = this.speed; this.setMount(this.info.m);
    A.actor.root.visible = true; if (A.mount) A.mount.root.visible = true; A.actor.u.uFade.value = this.on ? 1 : 0.4;
    A.pos.copy(this.pos); A.yaw = this.yaw; A.speedNow = s; A.crouch = !!(fl & 1); A.aiming = !!(fl & 2); A.phase += dt * s * 1.6;
    const M = A.mount;
    if (M) { const pick = (a, b) => M.has(a) ? a : b; A.actor.play('idle');
      if (A.mountFly) M.play(s > 28 ? pick('flyFast', 'run') : s > 4 ? pick('fly', 'walk') : pick('hover', 'idle'), 0.4);
      else if (A.mountWater && !A.saddle) M.play(s > 1 ? 'rideMove' : 'rideIdle', 0.3);
      else if (A.mountWater) M.play(s > 1 ? 'run' : 'idle', 0.3);
      else M.play(s > 7 ? 'run' : s > 0.8 ? 'walk' : 'idle', 0.2, s > 7 ? clamp(s / 15, 0.8, 1.5) : 1); }
    else if (fl & 8) A.actor.play('fall', 0.1, 0.01);
    else if (A.crouch) A.actor.play(s > 0.5 ? 'sneak' : 'crouch', 0.2);
    else if (s > 8.5) A.actor.play('sprint', 0.18); else if (s > 3.6) A.actor.play('run', 0.18, clamp(s / 5.2, 0.8, 1.5)); else if (s > 0.4) A.actor.play('walk', 0.2, clamp(s / 1.7, 0.7, 1.9));
    else A.actor.play(A.aiming ? 'aim' : fl & 4 ? 'battle' : 'idle', 0.25);
    if (s > 1.5 && A.actor.oneShot && A.actor.oneShot.name !== 'roll') A.actor.stopOnce();
    A.sync(dt);
    // partner
    const want = this.mhas && !M ? this.info.p : null;
    if (this.mon && (this.mon.id !== want || !!this.mon.mon.shiny !== !!this.info.ps)) { this.mon.remove(); this.mon = null; }
    if (want && !this.mon && this.need(want)) { const c = this.mon = g.fitAlly(new Creature(g, want, makeMon(want, 20, !!this.info.ps), this.mpos.x, this.mpos.z)); c.side = 'ally'; this.mpos.copy(this.mto); if (d < 60) sendOutFx(g.vfx, c.pos, 0.7); }
    if (this.mon) { const c = this.mon, ox = this.mpos.x, oz = this.mpos.z; this.mpos.lerp(this.mto, k); c.pos.x = this.mpos.x; c.pos.z = this.mpos.z; c.yaw = dampAngle(c.yaw, this.myaw, 12, dt);
      this.ms = damp(this.ms || 0, Math.hypot(this.mpos.x - ox, this.mpos.z - oz) / Math.max(dt, 1e-3), 8, dt);
      c.play(this.ms > 3.5 ? 'run' : this.ms > 0.8 ? 'walk' : fl & 4 ? 'battle' : 'idle', 0.2); c.sync(dt); c.actor.update(dt); }
  }
  hide() { if (this.av) { this.av.actor.root.visible = false; this.av.heldBall.visible = false; if (this.av.mount) this.av.mount.root.visible = false; } if (this.mon) { this.mon.remove(); this.mon = null; } }
  dispose() { this.hide(); if (this.av) { this.av.clearMount(); this.av.heldBall.removeFromParent(); this.av.actor.dispose(); this.av = null; } }
}

export class Coop {
  constructor(g) {
    this.g = g; this.room = null; this.peers = new Map(); this.loading = new Set(); this.pings = []; this.clock = 0; this.fights = new Fights(this); this.status = ''; this.busy = ''; this.feed = [];
    const u = g.ui; this.tags = el('pk-layer pk-tags6', u.world); this.tagEls = []; this.panel = el('pk-coop6', u.hud); this.panel.hidden = true; this.feedEl = el('pk-feed6', u.hud);
    u.coop6 = this;
  }
  get net() { if (this._net === undefined) this._net = patchRooms() || localRooms(this.g.params.get('name') || store.get('skyreach-coop-name')); return this._net; }
  get online() { return !!this.net && !this.net.local; }
  get on() { return !!this.room; }
  get me() { return this.room?.me?.id; }
  get isHost() { return !!this.room?.isHost; }
  get live() { return !!this.room && this.g.mode !== 'title' && this.g.mode !== 'loading' && this.g.x4on && !!this.g.flags.adv; }
  slotOf(id) { const p = this.room?.players.find(p => p.id === id); return (p?.n ?? Math.max(0, this.room?.players.findIndex(q => q.id === id) ?? 0)) % 4; }
  colorOf(id) { return COLORS[this.slotOf(id)]; }
  nameOf(id) { return id === this.me ? 'You' : this.peers.get(id)?.name || 'A friend'; }
  keyHint() { return INPUT.pad ? `Hold ${glyph('Back')}` : K('Y', 'world'); }

  // ------------------------------------------------------------ rooms
  async connect(how, code) {
    if (this.busy) return false; const net = this.net; if (!net) { this.status = ERRS.no_patch; return false; }
    if (this.room) this.leave(true);
    this.busy = how === 'quick' ? 'Looking for other trainers…' : how === 'host' ? 'Opening a room…' : 'Joining room…'; this.status = ''; this.refresh();
    try {
      const o = { max: MAX_PLAYERS, keep: 5 };
      const room = how === 'host' ? await net.create(o) : how === 'quick' ? await net.quickMatch(o) : await net.join(String(code).trim().toUpperCase());
      this.enter(room, how); return true;
    } catch (e) { this.status = ERRS[e?.code] || e?.message || 'Couldn’t connect.'; if (e?.code === 'room_not_found' && store.get(LAST)?.code === code) store.set(LAST, null); return false; }
    finally { this.busy = ''; this.refresh(); }
  }
  enter(room, how) {
    this.room = room; this.how = how; this.peers.clear(); this.fights.reset(); this.sentInfo = ''; this.stT = this.skyT = this.infoT = 0; this.sky = null; this.own = null; this.recon = false; this.rally = null; this.tokens = 40;
    store.set(LAST, { code: room.code, at: Date.now() });
    const on = (t, f) => room.on(t, (...a) => { if (this.room !== room) return; try { f(...a); } catch (e) { console.warn('coop', t, e); } });
    on('message', (m, from) => this.recv(m, from));
    on('stream', (b, from) => this.recvState(b, from));
    on('join', p => { this.add(p); this.note(`${this.nameOf(p.id)} joined the room`); this.g.audio.sfx('uiSelect'); this.hello(p.id); this.refresh(); });
    on('leave', p => this.drop(p.id));
    on('player', p => { const q = this.peers.get(p.id); if (q && p.connected !== undefined) { q.on = p.connected !== false; this.refresh(); } });
    on('host', id => { if (id === this.me) this.promote(); else this.note(`${this.nameOf(id)} is now hosting`); this.refresh(); });
    on('data', d => this.applySky(d));
    on('status', s => { const st = s?.status || s; this.recon = st === 'reconnecting'; if (st === 'connected') { this.sentInfo = ''; this.hello(); } this.refresh(); });
    on('close', c => this.closed(c || {}));
    on('error', e => { if (e?.code !== 'too_fast') console.warn('coop room', e?.code); });
    for (const p of room.players) if (p.id !== this.me) this.add(p);
    if (this.live) this.begin();
  }
  add(p) { if (p.id !== this.me && !this.peers.has(p.id)) this.peers.set(p.id, new Peer(this, p)); }
  drop(id) { const p = this.peers.get(id); if (!p) return; this.fights.left(id); p.dispose(); this.peers.delete(id); this.dropPings(id); if (this.rally?.id === id) this.rally = null; this.note(`${p.name} left the room`); this.refresh(); }
  // Called once the local world is up.
  begin() {
    const sky = this.g.world.sky; this.own = { time: sky.time, weather: sky.weather, auto: sky.auto }; this.sentInfo = ''; this.skyT = 0; this.began = true;
    if (!this.isHost && this.room.data) this.applySky(this.room.data, true);
    this.hello(); this.send({ t: 'hi?' });
    this.g.ui.toast(this.g.fmt(`Co-op room ${this.room.code}. Press {Y} for emotes, pings and regrouping.`), { kind: 'level', label: 'Co-op' });
    if (!this.isHost && this.peers.size && !this.stay) this.arrive = 6; this.stay = false;
  }
  leave(quiet) { const r = this.room; if (!r) return; const F = this.fights.cur; if (F && !F.over) { if (F.owner === this.me) this.send({ t: 'fend', f: F.fid, why: 'flee', next: F.mem.find(i => i !== this.me), hp: F.hp }); else this.send({ t: 'fleave', f: F.fid }, F.owner); }
    store.set(LAST, null); this.teardown(); try { r.leave(); } catch {} if (!quiet) this.g.ui.toast('You left the co-op room', { kind: 'info' }); this.refresh(); }
  closed(c) {
    const code = this.room.code; this.teardown();
    if (c.code === 'lost') { this.status = 'Connection lost. Reconnecting…'; this.retry(code); }
    else if (c.code !== 'left') { store.set(LAST, null); this.status = c.message || 'The co-op room closed.'; this.g.ui.toast(this.status, { kind: 'warn', label: 'Co-op' }); }
    this.refresh();
  }
  async retry(code) {
    const gen = this.gen = (this.gen || 0) + 1; this.g.ui.toast('Lost the connection. Reconnecting…', { kind: 'warn', label: 'Co-op' });
    for (let i = 0; i < 4; i++) { await new Promise(r => setTimeout(r, (this.retryMs ?? 1500) * (i + 1))); if (gen !== this.gen || this.room) return;
      this.stay = true; if (await this.connect('join', code)) { this.g.ui.toast('Reconnected to the co-op room', { kind: 'info', label: 'Co-op' }); return; } this.stay = false; if (!store.get(LAST)) break; }
    this.status = 'Couldn’t reconnect. You’re playing solo.'; this.g.ui.toast(this.status, { kind: 'warn', label: 'Co-op' }); this.refresh();
  }
  teardown() {
    this.room = null; for (const p of this.peers.values()) p.dispose(); this.peers.clear(); this.fights.clear(); this.dropPings(); this.rally = null; this.recon = false; this.feed = []; this.emote = null;
    this.restoreSky(); this.endVisit(); this.began = false; vis(this.panel, false); this.panel._n = ''; this.g.ui.el.classList.remove('coop6'); setH(this.feedEl, ''); for (const t of this.tagEls) vis(t, false);
  }
  // The world is being torn down (quit to title or a jump).
  reset() { if (this.room && !this.began) return; if (this.room) this.leave(true); this.gen = (this.gen || 0) + 1; this.fights.reset(); this.home = null; this.g.adv.visit6 = null; }
  async launch() {
    const g = this.g; let code = g.params.get('room');
    try { if (!code && window.patch?.getLaunch) code = (await window.patch.getLaunch())?.room; } catch {}
    if (!code && !patchRooms()) { try { code = sessionStorage.getItem('skyreach-rooms'); } catch {} }
    if (!code) return;
    if (g.mode === 'title') { g.ui._setStage('menu'); await this.lobby(code); }
    else if (g.mode === 'play' && g.x4on) await this.connect('join', code);
  }

  // ------------------------------------------------------------ messaging
  send(m, to) {
    if (!this.room) return; if (!to && !this.peers.size) return;
    if (this.tokens < 1 && (m.t === 'mv' || m.t === 'hp')) { if (m.t === 'hp' && this.fights.cur) this.fights.cur.dirty = true; return; }
    this.tokens -= 1; try { this.room.send(m, to ? { to } : undefined); } catch (e) { console.warn('coop send', e?.code || e); }
  }
  info() { const g = this.g, P = g.player, a = g.ally; return { m: P.mountKind || null, p: a && a.mon.hp > 0 ? a.id : null, ps: a?.mon.shiny ? 1 : 0, lv: g.adv.topLevel(), lead: g.party[g.lead]?.id || null, z: (g.zone || '').slice(0, 40) }; }
  hello(to) {
    if (!this.live) return; const i = this.info(); if (!to) this.sentInfo = JSON.stringify(i);
    this.send({ t: 'info', ...i, s: this.pack() }, to);
    const gb = this.g.battle; if (gb && !gb.coop && !gb.over && !gb.cx?.pack && !this.fights.cur && this.peers.size) this.fights.started(gb);
    const F = this.fights.cur; if (F && F.owner === this.me && !F.over) this.send({ t: 'fight', f: this.fights.wire(F) }, to);
    if (this.isHost) this.send({ t: 'sky', d: this.skyNow() }, to);
  }
  pack() {
    const g = this.g, P = g.player, a = g.ally, F = this.fights.cur;
    const fl = (P.crouch ? 1 : 0) | (P.aiming ? 2 : 0) | (g.battle ? 4 : 0) | (!P.onGround && !P.mount ? 8 : 0) | (!P.actor.root.visible ? 16 : 0);
    const s = [r1(P.pos.x), r1(P.pos.y), r1(P.pos.z), r2(P.yaw), r1(P.speedNow), fl];
    if (a && !P.mount) s.push(r1(a.pos.x), r1(a.pos.y), r1(a.pos.z), r2(a.yaw));
    if (F && F.owner === this.me) { while (s.length < 10) s.push(null); const e = F.b.enemy; s.push(r1(e.pos.x), r1(e.pos.z), r2(e.yaw)); }
    return s;
  }
  recvState(b, from) { const p = this.peers.get(from); if (!p) return; let s; try { s = JSON.parse(dec.decode(b)); } catch { return; } this.take(p, s); }
  take(p, s) {
    if (!Array.isArray(s)) return; p.state(s[6] === null ? s.slice(0, 6) : s);
    if (s.length >= 13) for (const F of this.fights.all.values()) if (F.owner === p.id) { F.x = num(s[10], F.x); F.z = num(s[11], F.z); F.yaw = num(s[12]); }
  }
  recv(m, from) {
    if (!m || typeof m !== 'object' || !from) return; let p = this.peers.get(from);
    if (!p) { const q = this.room.players.find(q => q.id === from); if (!q) return; this.add(q); p = this.peers.get(from); }
    if (!this.live) return;
    switch (m.t) {
      case 'hi?': this.hello(from); break;
      case 'info': p.info = { m: MOUNTS[m.m] ? m.m : null, p: SPECIES[m.p] ? m.p : null, ps: !!m.ps, lv: clamp(num(m.lv, 1) | 0, 1, 100), lead: SPECIES[m.lead] ? m.lead : null, z: String(m.z || '').slice(0, 40) }; if (m.s) this.take(p, m.s); break;
      case 'sky': if (from === this.room.host) this.applySky(m.d); break;
      case 'emote': if (EMOTE[m.e]) { p.emote = { e: EMOTE[m.e], t: 3.5 }; p.av?.gesture(EMOTE[m.e][3]); this.note(`${p.name}: ${EMOTE[m.e][1]} ${EMOTE[m.e][2]}`, p.color); } break;
      case 'ping': this.addPing(from, num(m.x), num(m.z)); this.note(`${p.name} pinged a spot`, p.color); this.g.audio.sfx('notice', { volume: 0.4 }); break;
      case 'rally': this.rally = { id: from, t: 30 }; this.g.ui.toast(this.g.fmt(`${p.name} wants everyone to regroup. Press {Y} to go to them.`), { kind: 'level', label: 'Regroup' }); this.g.audio.sfx('notice', { volume: 0.5 }); break;
      default: this.fights.recv(m, from);
    }
  }

  // ------------------------------------------------------------ shared sky
  skyNow() { const s = this.g.world.sky; return { v: 1, t: r2(s.time), w: s.weather, sp: s.speed, h: r2(this.g.w6.hours), at: this.room.now() }; }
  applySky(d, snap) {
    if (!d || d.v !== 1 || this.isHost || !this.live) return; const s = this.g.world.sky, W = this.g.w6;
    const lag = clamp((this.room.now() - num(d.at, this.room.now())) / 1000, 0, 30), sp = clamp(num(d.sp, s.speed), 0, 1), t = (num(d.t, s.time) + lag * sp) % 24;
    const first = !this.sky || snap; this.sky = d; s.auto = false; s.speed = sp;
    const diff = Math.abs(((t - s.time + 36) % 24) - 12);
    if (first || diff > 0.15) { s.time = t; if (diff > 0.5) { s.envT = -99; this.g.x.tick = 0; } }
    W.lastT = s.time; if (WEATHER[d.w] && d.w !== s.weather) s.setWeather(d.w, first);
    W.shared = num(d.h) + lag * sp; if (first) { W.turn(true); W.snap(); } else W.turn();
  }
  promote() { const g = this.g, s = g.world.sky; if (this.live && this.sky) { g.flags.season6 = g.w6.hours; g.w6.shared = null; s.auto = g.settings.weather === 'auto'; this.sky = null; this.skyT = 0; this.note('You’re hosting now'); } }
  restoreSky() {
    const g = this.g, s = g.world.sky; if (g.w6) { g.w6.shared = null; if (g.w6.on && g.w6.cur) g.w6.turn(true); }
    if (this.own && this.sky) { s.time = this.own.time; s.envT = -99; s.auto = this.own.auto; s.setWeather(this.own.weather); if (g.w6) g.w6.lastT = s.time; }
    this.sky = null; this.own = null;
  }
  // Guests can't move the shared clock.
  guestLock() { if (this.live && !this.isHost) { this.g.ui.toast('The host controls time and weather in co-op', { kind: 'info', label: 'Co-op' }); return true; } return false; }

  // ------------------------------------------------------------ emotes, pings, regrouping
  doEmote(k) { const E = EMOTE[k]; if (!E || !this.live) return; this.emote = { e: E, t: 3.5 }; this.g.player.gesture(E[3]); this.g.ally?.once('cheer', { dur: 1.2 }); this.note(`You: ${E[1]} ${E[2]}`, this.colorOf(this.me)); this.send({ t: 'emote', e: k }); }
  ping() {
    const g = this.g, P = g.player.pos; let x, z; const t = g.battle?.enemy || g.target;
    if (t) { x = t.pos.x; z = t.pos.z; } else { const cam = g.world.camera; cam.getWorldDirection(_a); x = P.x - Math.sin(g.cam.yaw) * 25; z = P.z - Math.cos(g.cam.yaw) * 25;
      for (let d = 8; d < 160; d += 3) { const px = cam.position.x + _a.x * d, py = cam.position.y + _a.y * d, pz = cam.position.z + _a.z * d; if (py < groundY(px, pz)) { x = px; z = pz; break; } } }
    this.addPing(this.me, x, z); this.send({ t: 'ping', x: r1(x), z: r1(z) }); g.audio.sfx('uiSelect');
  }
  addPing(id, x, z) {
    this.dropPings(id); const c = new THREE.Color(this.colorOf(id)).getHex(), y = groundY(x, z), b = beacon(c, 40), r = groundRing(c, 2.5);
    b.position.set(x, y, z); r.position.set(x, y + 0.3, z); this.g.world.fxScene.add(b, r); this.pings.push({ id, x, y, z, b, r, t: 15 });
  }
  dropPings(id) { this.pings = this.pings.filter(p => { if (id && p.id !== id) return true; p.b.removeFromParent(); p.r.removeFromParent(); return false; }); }
  callRally() { this.send({ t: 'rally' }); this.note('You called everyone to regroup', this.colorOf(this.me)); this.g.audio.sfx('uiSelect'); }
  // Visiting a friend beyond your own story's borders is allowed for as long as you stay with them.
  visit(x, z) {
    const g = this.g, A = g.adv, r = A.locked(x, z), a = A.sealedArena(x, z); if (!r && !a) return;
    if (!this.home) this.home = A.safe && !A.locked(...A.safe) && !A.sealedArena(...A.safe) ? [...A.safe] : [L.camp.x + 2, L.camp.z - 8];
    const v = A.visit6 ||= {}; if (r) v[r] = 1; if (a) v[a] = 1; A.buildWalls();
    if (!this.toldVisit) { this.toldVisit = 1; g.ui.toast('You’re visiting as a guest. Your own story is unchanged.', { kind: 'info', label: 'Co-op' }); }
  }
  endVisit() {
    const g = this.g, A = g.adv; if (!A.visit6) return; A.visit6 = null; const h = this.home || [L.camp.x + 2, L.camp.z - 8]; this.home = null; A.buildWalls();
    const P = g.player.pos; if (A.locked(P.x, P.z) || A.sealedArena(P.x, P.z)) { if (g.battle) g.endBattle('flee'); g.x.warp(h[0], h[1], 0, 1500); g.ui.toast('You returned to where you left off', { kind: 'info', label: 'Co-op' }); }
  }
  savePos() { const P = this.g.player.pos, A = this.g.adv; if (!A.visit6 || !this.home) return null; const v = A.visit6; A.visit6 = null; const out = A.locked(P.x, P.z) || A.sealedArena(P.x, P.z); A.visit6 = v; return out ? this.home : null; }
  async travel(x, z, lx, lz, exact) {
    const g = this.g, A = g.adv; if (!inBounds(x, z, 20)) { x = lx; z = lz; }
    if (getHeight(x, z) > 0.3) [x, z] = A.freeNear(x, z); else if (!exact || getHeight(lx, lz) > 0.3) { const q = A.freeNear(x, z); if (getHeight(q[0], q[1]) > 0.3) [x, z] = q; }
    this.visit(x, z); this.visit(lx, lz);
    g.x.traveling = true;
    try { await g.ui.fade(1, g.ui3.fast ? 0 : 250); await g.x.warp(x, z, Math.atan2(x - lx, z - lz), 1500); } finally { g.x.traveling = false; g.ui.fade(0, 400); }
    if (getHeight(x, z) < -1.2) { const k = g.x.mountFor('water') || 'lapras'; await loadModel(k).catch(() => {}); if (modelReady(k)) g.player.toggleMount(k); }
    this.stT = 0;
  }
  async regroup(id) {
    const g = this.g, p = this.peers.get(id); if (!p) return false;
    if (g.battle) { g.ui.toast('Can’t regroup during battle', { kind: 'warn' }); return false; }
    if (g.adv.saga.piece || g.x.traveling) { g.ui.toast('You can’t travel right now', { kind: 'warn' }); return false; }
    if (!p.has) { g.ui.toast(`${p.name} is still arriving`, { kind: 'info' }); return false; }
    const F = this.fights.open().find(F => F.mem.includes(id)); if (F) return this.fights.join(F);
    const a = p.yaw + 1.2 + this.slotOf(this.me) * 0.9; this.rally = null;
    await this.travel(p.to.x + Math.sin(a) * 4, p.to.z + Math.cos(a) * 4, p.to.x, p.to.z);
    g.vfx.ringFx(g.player.pos, 'azure', 4, 0.6, 2); return true;
  }

  showMove(from, m, e) {
    const p = this.peers.get(from), c = p?.mon, fx = this.g.vfx; if (!c || !m || !m.power || !e?.alive) return;
    c.once(m.kind === 'dash' ? 'attack' : 'ranged', { dur: 0.8 }); const S = 0.9, nop = () => {};
    try {
      if (m.kind === 'beam') beamFx(fx, m, o => c.muzzle(o), o => e.centerV(o), 0.6, S);
      else if (m.kind === 'strike') strikeFx(fx, m, V(e.pos.x, groundY(e.pos.x, e.pos.z), e.pos.z), 0.5, S, nop);
      else if (m.kind === 'nova') novaFx(fx, m, c.pos.clone(), S, nop);
      else if (m.kind === 'dash') fx.impact(e.centerV(), palFor(m), 0.8);
      else { const a = c.muzzle(V()), pos = a.clone(), f = projectileFx(fx, m, pos, S); fx.fx(0.4, t => { pos.lerpVectors(a, e.center, t); }, { end: () => f.kill() }); }
    } catch {}
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    if (!this.room) { if (this.fights.cur || this.fights.prizes.length) this.fights.update(dt); return; }
    if (!this.live) return; if (!this.began) this.begin();
    const g = this.g; this.clock += dt; this.tokens = Math.min(40, this.tokens + dt * 20);
    if (g.w6.shared != null) g.w6.shared += dt * g.world.sky.speed;
    if ((this.infoT -= dt) <= 0) { this.infoT = 0.3; const i = this.info(), s = JSON.stringify(i); if (s !== this.sentInfo) { this.sentInfo = s; this.send({ t: 'info', ...i, s: this.pack() }); } }
    if ((this.stT -= dt) <= 0 && this.peers.size) { this.stT = 1 / 12; const b = enc.encode(JSON.stringify(this.pack())); if (this.room.stream) this.room.stream(b); else { this.stT = 0.2; this.send({ t: 'info', ...this.info(), s: this.pack() }); } }
    if (this.isHost && (this.skyT -= dt) <= 0) { this.skyT = 4; this.pushSky(); }
    else if (this.isHost && this.lastSky && (this.lastSky.w !== g.world.sky.weather || Math.abs(((g.world.sky.time - this.lastSky.t - (4 - this.skyT) * g.world.sky.speed + 36) % 24) - 12) > 0.3 || Math.abs(g.w6.hours - this.lastSky.h) > 0.5)) this.pushSky();
    for (const p of this.peers.values()) { p.update(dt); if (p.emote && (p.emote.t -= dt) <= 0) p.emote = null; }
    if (this.emote && (this.emote.t -= dt) <= 0) this.emote = null;
    for (const p of [...this.pings]) { p.t -= dt; p.r.scale.setScalar(2 + Math.sin(this.clock * 5) * 0.5); if (p.t <= 0) this.dropPings(p.id); }
    if (this.rally && (this.rally.t -= dt) <= 0) this.rally = null;
    if (this.arrive > 0 && !g.held && !g.cine && !g.battle) { this.arrive -= dt; const h = this.peers.get(this.room.host); if (h?.has) { this.arrive = 0; if (h.to.distanceTo(g.player.pos) > 60) this.regroup(h.id); } }
    this.fights.update(dt);
  }
  pushSky() { const d = this.lastSky = this.skyNow(); this.skyT = 4; this.dataT = (this.dataT || 0) - 1; if (this.dataT <= 0 || this.dataW !== d.w) { this.dataT = 3; this.dataW = d.w; try { this.room.setData(d); } catch {} } this.send({ t: 'sky', d }); }

  interact() {
    if (!this.live || this.g.battle) return null; const F = this.fights.near();
    return F ? { label: `Join ${this.nameOf(F.owner)} vs ${this.fights.label(F)}`, fn: () => this.fights.join(F) } : null;
  }
  compass(mk) { if (!this.live) return []; return [...[...this.peers.values()].filter(p => p.has).map(p => mk(p.pos, 'friend')), ...this.pings.map(p => mk(p, 'target'))]; }
  pois(uv) { if (!this.live) return []; return [...this.peers.values()].filter(p => p.has).map(p => ({ ...uv(p.pos), id: 'coop:' + p.id, label: p.name, kind: 'side', found: true, travel: true, desc: `Co-op friend${p.info.z ? ' in ' + p.info.z : ''}. Travel here to regroup.` })); }

  // ------------------------------------------------------------ HUD
  note(t, c) { this.feed.push({ t, c, at: this.clock }); if (this.feed.length > 4) this.feed.shift(); }
  dist(p) { return Math.round(Math.hypot(p.pos.x - this.g.player.pos.x, p.pos.z - this.g.player.pos.z)); }
  hud() {
    if (!this.live) return; const g = this.g;
    if (this.panel.hidden) { vis(this.panel, true); g.ui.el.classList.add('coop6'); }
    const rows = [...this.peers.values()].map(p => { const F = [...this.fights.all.values()].find(F => F.mem.includes(p.id));
      return `<div class="${p.on ? '' : 'off'}" style="--pc:${p.color}"><i></i>${p.info.lead ? `<img src="${SPECIES[p.info.lead].icon}" alt="">` : ''}<b>${esc(p.name)}</b><span>${!p.on ? 'reconnecting' : F ? '⚔ ' + esc(SPECIES[F.id].name) : p.has ? this.dist(p) + 'm' : '…'}</span></div>`; }).join('');
    setH(this.panel, `<header>Co-op <b>${esc(this.room.code)}</b><em>${this.peers.size + 1}/${MAX_PLAYERS}</em></header>${this.recon ? '<p class="warn">Reconnecting…</p>' : ''}${rows || `<p>${this.how === 'quick' ? 'Waiting for trainers…' : 'Share the code to invite friends'}</p>`}<footer>${this.keyHint()} ${this.rally ? 'Regroup' : this.fights.open().length && !g.battle ? 'Join fight' : 'Emotes & regroup'}</footer>`);
    if (this.panel._n !== this.peers.size + ':' + this.recon) { this.panel._n = this.peers.size + ':' + this.recon; const h = this.panel.offsetHeight; if (h) g.ui.el.style.setProperty('--c6h', h + 'px'); else this.panel._n = ''; }
    this.feed = this.feed.filter(f => this.clock - f.at < 7); setH(this.feedEl, this.feed.map(f => `<div style="--pc:${f.c || '#fff'}">${esc(f.t)}</div>`).join(''));
    // name tags
    const T = [];
    for (const p of this.peers.values()) { if (!p.has || p.fl & 16) continue; const A = p.av, top = A?.mount ? A.actor.root.position.y + 2.4 : p.pos.y + 2.3, d = this.dist(p);
      const s = g.toScreen(_a.set(p.pos.x, top + Math.min(6, d * 0.02), p.pos.z)); if (s.vis) T.push({ x: s.x, y: s.y, c: p.color, h: `${p.emote ? `<u>${p.emote.e[1]} ${esc(p.emote.e[2])}</u>` : ''}<b>${p.id === this.room.host ? '★ ' : ''}${esc(p.name)}${d > 40 ? ` <small>${d}m</small>` : ''}</b>` }); }
    if (this.emote) { const P = g.player, s = g.toScreen(_a.set(P.pos.x, P.actor.root.position.y + 2.3, P.pos.z)); if (s.vis) T.push({ x: s.x, y: s.y, c: this.colorOf(this.me), h: `<u>${this.emote.e[1]} ${esc(this.emote.e[2])}</u>` }); }
    for (const p of this.pings) { const s = g.toScreen(_a.set(p.x, p.y + 5, p.z)); if (s.vis) T.push({ x: s.x, y: s.y, c: p.color, k: 'ping', h: `<b>◆ ${esc(this.nameOf(p.id))} <small>${Math.round(Math.hypot(p.x - g.player.pos.x, p.z - g.player.pos.z))}m</small></b>` }); }
    for (const F of this.fights.open()) if (F.ghost) { const c = F.ghost, s = g.toScreen(_a.set(c.pos.x, c.pos.y + Math.min(c.height, 14) + 1, c.pos.z)); if (s.vis) T.push({ x: s.x, y: s.y, c: '#ff7a5a', k: 'fight', h: `<b>⚔ ${esc(SPECIES[F.id].name)} <small>${Math.ceil(F.hp * 100)}%</small></b>` }); }
    while (this.tagEls.length < T.length) this.tagEls.push(el('pk-tag6', this.tags));
    this.tagEls.forEach((e, i) => { const t = T[i]; vis(e, t); if (!t) return; e.style.transform = `translate3d(${Math.round(t.x)}px,${Math.round(t.y)}px,0)`; if (e._c !== t.c) { e._c = t.c; e.style.setProperty('--pc', t.c); } setH(e, t.h); });
  }

  // ------------------------------------------------------------ menus
  actions() {
    const out = [], g = this.g;
    if (!this.room) {
      if (this.busy) return [{ v: 'wait', t: this.busy, off: true }];
      const last = store.get(LAST);
      if (last?.code && Date.now() - last.at < 10 * 60000) out.push({ v: 'rejoin', t: 'Rejoin last room', sub: `Room ${last.code}`, right: '↻' });
      out.push({ v: 'quick', t: 'Quick match', sub: 'Team up with other trainers right away', right: '⚡' }, { v: 'host', t: 'Host a room', sub: 'Get a code to share with up to 3 friends', right: '＋' }, { v: 'join', t: 'Join a friend', sub: 'Enter a 6-character room code', right: '→' });
      if (this.net?.local) out.push({ v: 'name', t: 'Your name', sub: this.net.name, right: '✎' });
      return out;
    }
    if (!g.battle) {
      for (const F of this.fights.open()) out.push({ v: 'f:' + F.fid, t: `Join fight: ${this.fights.label(F)}`, sub: `${this.nameOf(F.owner)}’s ${this.fights.what(F)} · Lv. ${F.lv} · ${Math.ceil(F.hp * 100)}% HP`, icon: SPECIES[F.id].icon, right: '⚔' });
      for (const p of this.peers.values()) out.push({ v: 'go:' + p.id, t: `Regroup with ${p.name}`, sub: [p.info.lv ? 'Lv. ' + p.info.lv : '', p.info.z, p.has ? this.dist(p) + ' m away' : 'Arriving…', p.id === this.room.host ? 'Host' : ''].filter(Boolean).join(' · '), icon: p.info.lead ? SPECIES[p.info.lead].icon : undefined, right: '➜', color: p.color });
      if (this.peers.size) out.push({ v: 'rally', t: 'Call everyone here', sub: 'Ask your friends to regroup with you', right: '⚑' });
    }
    out.push({ v: 'invite', t: 'Copy invite link', sub: `Room code ${this.room.code}`, right: '⧉' }, { v: 'leave', t: 'Leave room', sub: 'Keep playing solo with your own save', right: '✕' });
    return out;
  }
  blurb() { if (this.status) return this.status; if (this.room) return `${this.peers.size + 1} of ${MAX_PLAYERS} trainers · ${this.isHost ? 'You are the host' : this.nameOf(this.room.host) + ' is hosting'}. Everyone keeps their own save, team and story.`;
    return this.online ? 'Explore and battle with up to three other trainers. Everyone keeps their own save, team and story.' : 'Online co-op runs on patch.gg. Here you can play together across tabs of this browser.'; }
  async act(v) {
    const g = this.g; if (!v || v === 'wait') return;
    const closeMenu = () => { if (g.ui.isOpen) { g.ui.closeMenu(); g.onMenuClosed(); } };
    if (v === 'quick' || v === 'host') return this.connect(v);
    if (v === 'rejoin') return this.connect('join', store.get(LAST)?.code);
    if (v === 'join') { const c = await this.codeEntry(); return c ? this.connect('join', c) : false; }
    if (v === 'name') { const n = await g.ui3.naming({ title: 'Your trainer name', icon: SPECIES.pikachu.icon, ideas: s => [['Red', 'Leaf', 'Gold', 'Kris'], ['May', 'Dawn', 'Ethan', 'Lyra']][s % 2] }); if (n) { this.net.name = n; store.set('skyreach-coop-name', n); } this.refresh(); return; }
    if (v === 'leave') return this.leave();
    if (v === 'invite') { try { const r = await this.room.invite(); this.status = r?.copied ? 'Invite link copied!' : r?.link ? 'Invite link: ' + r.link : `Share room code ${this.room.code}`; } catch { this.status = `Share room code ${this.room.code}`; } this.refresh(); return; }
    if (v === 'rally') { closeMenu(); return this.callRally(); }
    if (v.startsWith('go:')) { closeMenu(); return this.regroup(v.slice(3)); }
    if (v.startsWith('f:')) { closeMenu(); return this.fights.join(this.fights.all.get(v.slice(2))); }
  }
  // From the title screen.
  async lobby(code) {
    const g = this.g; this.status = ''; if (g.mode === 'title') g.ui._setStage('done');
    if (code) await this.connect('join', code);
    while (!this.room) {
      const v = await g.ui3.list({ kind: 'coop', title: 'Co-op Multiplayer', sub: this.blurb(), items: this.actions() }); if (!v) { this.status = ''; if (g.mode === 'title') { g.ui._setStage('menu'); g.ui._guard = performance.now(); } return; }
      let p; if (v === 'join') { const c = await this.codeEntry(); if (!c) continue; p = this.connect('join', c); } else p = this.act(v);
      if (this.busy) { const w = this.waiting(); await p; w(); } else await p;
    }
    if (g.mode !== 'title') return;
    g.ui._setStage('done'); const room = this.room; await g.begin(g.hasSave() ? 'continue' : 'new');
    if (g.mode !== 'play' && this.room === room) this.leave(true);
  }
  waiting() { const u = this.g.ui3, m = { kind: 'coop', block: true, n: 0 }; m.render = () => { u.layer.innerHTML = `<div class="veil"></div><div class="pk-sheet coopwait"><header><h2>Co-op</h2></header><p class="sub"><i class="spin"></i>${esc(this.busy)}</p></div>`; }; m.nav = () => true; u.show(m); return () => { if (u.modal === m) u.close(); }; }
  // The quick wheel in the world.
  async wheel() {
    const g = this.g; if (!this.live) { if (g.x4on && !g.battle) g.openMenu('coop'); return; }
    const items = [];
    if (this.rally) items.push({ v: 'go:' + this.rally.id, g: '⚑', t: 'Regroup' });
    if (!g.battle) for (const F of this.fights.open().slice(0, 2)) items.push({ v: 'f:' + F.fid, g: '⚔', t: 'Join ' + SPECIES[F.id].name });
    items.push({ v: 'ping', g: '◆', t: 'Ping' });
    if (!g.battle && this.peers.size) { const near = this.peers.get(this.room.host) || [...this.peers.values()][0]; if (!this.rally) items.push({ v: this.peers.size === 1 || this.peers.has(this.room.host) ? 'go:' + near.id : 'menu', g: '➜', t: 'Regroup' }); items.push({ v: 'rally', g: '⚑', t: 'Come here' }); }
    for (const [k, e, t] of EMOTES) items.push({ v: 'e:' + k, g: e, t });
    items.push({ v: 'menu', g: '☰', t: 'Room ' + this.room.code });
    const v = await new Promise(res => { const u = g.ui3, m = { kind: 'wheel6', block: false, n: items.length, grid: 4, items };
      m.render = () => { u.layer.innerHTML = `<div class="pk-wheel6"><h3>Co-op</h3><div class="cells">${items.map((it, i) => `<button data-i="${i}"><i>${it.g}</i><span>${esc(it.t)}</span></button>`).join('')}</div><footer>${K('W A S D')} Choose ${K('Enter')} Select ${K('Esc')} Close</footer></div>`; };
      m.pick = i => { u.sfx('uiSelect'); u.close(); res(items[i].v); }; m.back = () => { u.close(); res(null); }; u.show(m); });
    if (!v || !this.live) return;
    if (v === 'ping') this.ping(); else if (v === 'menu') g.openMenu('coop'); else if (v.startsWith('e:')) this.doEmote(v.slice(2)); else this.act(v);
  }
  codeEntry() {
    return new Promise(res => { const u = this.g.ui3, KEYS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split(''), m = { kind: 'code6', block: true, code: '', n: 38, grid: 9 };
      const add = c => { if (m.code.length < 6) { m.code += c.toUpperCase(); if (m.code.length === 6) m.i = 37; u.render(); } }, del = () => { m.code = m.code.slice(0, -1); u.render(); };
      const fin = () => { if (m.code.length < 6) return u.sfx('uiBack'); u.sfx('uiSelect'); u.close(); res(m.code); };
      m.render = () => { u.layer.innerHTML = `<div class="veil"></div><div class="pk-sheet code6"><header><h2>Join a friend</h2><button class="x" data-x>${K('Esc')}</button></header><p class="sub">Enter the 6-character room code.</p>
        <div class="slots">${Array.from({ length: 6 }, (_, i) => `<b class="${i === m.code.length ? 'cur' : ''}">${m.code[i] || ''}</b>`).join('')}</div>
        <div class="kb">${KEYS.map((k, i) => `<button data-i="${i}">${k}</button>`).join('')}<button data-i="36" class="w">Delete</button><button data-i="37" class="w ok">Join</button></div><footer>${INPUT.pad ? '' : 'Type or paste the code '}${K('Enter')} Select ${K('Esc')} Back</footer></div>`; };
      m.type = e => { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyV') { navigator.clipboard?.readText?.().then(t => { const c = (t.match(/room=([A-Za-z0-9]{6})/) || t.match(/\b([A-Za-z0-9]{6})\b/) || [])[1]; if (c && u.modal === m) { m.code = c.toUpperCase(); m.i = 37; u.render(); } }).catch(() => {}); return true; }
        if (/^[a-zA-Z0-9]$/.test(e.key)) { add(e.key); return true; } if (e.code === 'Backspace') { del(); return true; } if (e.code === 'Enter' && m.code.length === 6 && !e.repeat) { fin(); return true; } return false; };
      m.nav = k => { if (k === 'next') { fin(); return true; } if (k === 'prev') { del(); return true; } return false; };
      m.pick = i => { if (i < 36) { u.sfx('uiMove'); add(KEYS[i]); } else if (i === 36) del(); else fin(); };
      m.back = () => { u.sfx('uiBack'); u.close(); res(null); }; u.show(m); });
  }
  // The Co-op tab of the pause menu.
  tab() {
    const A = this.actions(); this.tabActs = A.map(a => a.v);
    const who = this.room ? this.room.players.map(p => { const q = this.peers.get(p.id), lead = q ? q.info.lead : this.g.party[this.g.lead]?.id; return `<div class="pl" style="--pc:${this.colorOf(p.id)}">${lead ? `<img src="${SPECIES[lead].icon}" alt="">` : '<i></i>'}<span><b>${esc(q ? q.name : clean(p.name))} ${p.id === this.me ? '(you)' : ''}</b><small>${p.id === this.room.host ? '★ Host · ' : ''}Lv. ${q ? q.info.lv || '?' : this.g.adv.topLevel()}${q && !q.on ? ' · reconnecting' : ''}</small></span></div>`; }).join('') : '';
    return `<div class="pk-cooptab"><div class="side"><small>Multiplayer</small><h2>Co-op</h2>${this.room ? `<div class="code"><small>Room code</small><b>${esc(this.room.code)}</b></div><div class="pls">${who}</div>` : '<div class="art">' + ['pikachu', 'eevee', 'lucario', 'gengar'].map(i => `<img src="${SPECIES[i].icon}" alt="">`).join('') + '</div>'}<p>${esc(this.blurb())}</p>${this.room ? `<p class="tip">${this.keyHint()} in the world opens emotes, pings and regrouping.</p>` : ''}</div>
      <div class="acts pk-scroll">${A.map((a, i) => `<button class="c6row${a.off ? ' off' : ''}" data-nav="c6:${i}" data-act="${esc(a.v)}" style="--tc:${a.color || 'transparent'}">${a.icon ? `<img src="${a.icon}" alt="">` : ''}<span><b>${esc(a.t)}</b>${a.sub ? `<small>${esc(a.sub)}</small>` : ''}</span><em>${a.right || ''}</em></button>`).join('')}</div></div>`;
  }
  pick(i) { const v = this.tabActs?.[i]; if (v) this.act(v); }
  refresh() { const g = this.g; if (g.ui.isOpen && g.ui._tab === 'coop') g.ui._render(); }
}
