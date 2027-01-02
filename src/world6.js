// Lingering wounds, the in-battle catch prompt, wild packs, group fights and the turning seasons.
import * as THREE from 'three';
import { SPECIES, MOVES, BALLS, RARITY, effectiveness, itemName, itemIcon, evoRoot, formAt, PREVO } from './data.js';
import { modelReady } from './models.js';
import { getHeight } from './terrain.js';
import { standable } from './expansion.js';
import { SPR } from './vfx.js';
import { clamp, rr, rand } from './util.js';
import { esc, K } from './ui4.js';
import { money } from './ui3.js';
import { SEASONS, SEASON, SEASON_HOURS, seasonAt, seasonIcon, seasonOf, seasonWeight, resetSeasons } from './seasons6.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const el = (cls, parent, first) => { const e = document.createElement('div'); e.className = cls; e.hidden = true; first ? parent.prepend(e) : parent.append(e); return e; };
const setH = (e, v) => { if (e._h !== v) { e._h = v; e.innerHTML = v; } };
const vis = (e, on) => { on = !!on; if (e.hidden === on) e.hidden = !on; };
const _p = V();

export const PACK = { joinR: 16, woundS: 900, maxMates: 10, maxFoes: 3 };
const SOLO = ['soar', 'sleep', 'splash', 'cruise', 'meditate', 'lurk'];
const DRIFT = {
  spring: { c: [0xffb0d4, 0xffe0ee], spr: SPR.leaf, size: 0.22, rate: 7, vy: -0.9 },
  summer: { c: [0xfff0a0, 0xffc860], spr: SPR.glow, size: 0.16, rate: 4, vy: 0.25, add: true },
  autumn: { c: [0xe8702a, 0xc8401c], spr: SPR.leaf, size: 0.3, rate: 7, vy: -1.3 },
  winter: { c: [0xffffff, 0xd8ecff], spr: SPR.flake, size: 0.2, rate: 10, vy: -1.2 },
};
for (const k in DRIFT) DRIFT[k].col = DRIFT[k].c.map(c => new THREE.Color(c));

// Ordinary wild Pokémon that live in the world, as opposed to scripted, trainer or boss encounters.
export const isWild = c => !!c && !c.trainer && !c.alpha && !c.sp.boss && !c.guard && !c.scripted && !c.x4down && !c.script && !c.noCatch;
const canPack = c => isWild(c) && !c.legend && !c.route && !c.sp.water && !c.flying && (c.xslot?.x4 || c.pack) && !c.coop;

export class World6 {
  constructor(g) {
    this.g = g; this.mates = []; this.t = 0; this.tint = new THREE.Color(1, 1, 1); this.want = new THREE.Color(); this.sat = 0; this.driftT = 0;
    const u = g.ui;
    this.chip = el('pk-season6', u.hud);
    this.catchEl = el('pk-catch6', u.br, true);
    this.foesEl = el('pk-pack6', u.topStack);
    // Fold the season's tint into the final pass without disturbing tints set by boss fights.
    const post = g.world.post, render = post.render.bind(post), keep = new THREE.Color();
    post.render = (...a) => { const f = post.fx, s = f.sat; if (!this.tinted) return render(...a);
      keep.copy(f.tint); f.tint.multiply(this.tint); f.sat = s + this.sat;
      try { return render(...a); } finally { f.tint.copy(keep); f.sat = s; } };
  }
  get on() { return this.g.x4on && !!this.g.flags.adv && !this.g.demo; }

  // ------------------------------------------------------------ lifecycle
  populate() {
    this.clear(); if (!this.on) return; resetSeasons();
    const f = this.g.flags; if (!Number.isFinite(f.season6)) f.season6 = 0;
    const q = this.g.params.get('season'); if (SEASONS.includes(q) && !this.qDone) { this.qDone = true; f.season6 = SEASONS.indexOf(q) * SEASON_HOURS; }
    this.lastT = this.g.world.sky.time; this.cur = this.season; this.snap();
  }
  clear() { this.mates = []; this.tinted = false; this.tint.setRGB(1, 1, 1); this.sat = 0; this.cur = null; this.shared = null; for (const e of [this.chip, this.catchEl, this.foesEl]) vis(e, false); this.g.ui.el.classList.remove('has6'); }

  // ------------------------------------------------------------ seasons
  get hours() { return this.shared ?? (this.g.flags.season6 || 0); }
  get season() { return seasonAt(this.hours); }
  get left() { return SEASON_HOURS - (((this.hours % SEASON_HOURS) + SEASON_HOURS) % SEASON_HOURS); }
  weight(id) { return this.on ? seasonWeight(id, this.season) : 1; }
  setSeason(s, quiet = true) { const i = typeof s === 'number' ? s : SEASONS.indexOf(s); if (i < 0) return; this.g.flags.season6 = i * SEASON_HOURS; this.turn(quiet); if (quiet) this.snap(); }
  advance(h) { if (!this.on || !(h > 0)) return; this.g.flags.season6 = (this.g.flags.season6 || 0) + h; this.turn(); }
  turn(quiet) {
    const s = this.season; if (s === this.cur) return; const was = this.cur; this.cur = s; if (!was) return;
    const g = this.g, X = g.x;
    // Far-off groups move on so the new cast can arrive.
    for (const sl of X.slots) if (sl.x4 && !sl.pin) { if (sl.c && !this.busy(sl.c) && sl.c.distTo(g.player.pos) > 70 && !sl.wound) { X.drop(sl); sl.cur = null; } else if (!sl.c && !sl.wound) sl.cur = null; }
    X.tick = 0;
    if (!quiet && g.mode === 'play') { g.ui.toast(`${SEASON[s].name} has arrived. ${SEASON[s].blurb}, and different Pokémon are out.`, { kind: 'level', label: 'New Season' }); g.audio.sfx('levelUp', { volume: 0.4 }); }
  }
  snap() { this.tint.setRGB(...SEASON[this.season].tint); this.sat = SEASON[this.season].sat; this.tinted = true; }
  menu() { return this.on ? { now: this.season, left: this.left } : null; }

  // ------------------------------------------------------------ lingering wounds
  keeps(c) { return this.on && isWild(c) && c.mon.hp > 0; }
  wounded(c) { if (!this.keeps(c)) return false; if (c.mon.hp < c.mon.maxHp) { c.hurt = true; if (!this.g.flags.hurtTip) { this.g.flags.hurtTip = 1; this.g.ui.toast(`${c.mon.name} will stay weakened. Come back and finish the job!`, { kind: 'info', icon: c.sp.icon }); } } return true; }
  // Called before a slot lets its Pokémon go, so the same one is waiting later.
  remember(sl) {
    const c = sl.c; if (!this.on || !c || !c.hurt || c.mon.hp <= 0 || c.mon.hp >= c.mon.maxHp) return;
    sl.wound = { mon: c.mon, until: this.g.playTime + PACK.woundS }; if (sl.x4 && sl.alts) { sl.cur = c.id; sl.lv = c.mon.level; }
  }
  restore(sl, c) {
    const w = sl.wound; if (!w) return; sl.wound = null;
    if (w.until < this.g.playTime || w.mon.id !== c.id) return;
    if (!!w.mon.shiny !== !!c.mon.shiny) { if (!w.mon.shiny) return; c.actor.setShiny(c.sp.hue || 2); }
    c.mon = w.mon; c.hurt = true;
  }

  // ------------------------------------------------------------ packs
  busy(c) { return c.state === 'battle' || c.state === 'caught' || c.state === 'held' || c.mon.hp <= 0 || this.g.balls.some(b => b.tgt === c); }
  // 0 = first steps, 1 = early, 2 = mid, 3 = late
  get stage() {
    const g = this.g, A = g.adv, top = A.topLevel(), fit = g.party.filter(m => m.hp > 0).length;
    if (this.force !== undefined) return this.force;
    if (A.tier === 0 && !A.s.free && (g.battlesWon < 3 || top < 12)) return 0;
    if (top < 18 || fit < 2 || (A.tier === 0 && !A.s.free)) return 1;
    if (top < 28 || fit < 3) return 2;
    return 3;
  }
  get maxFoes() { return [1, 2, 2, 3][this.stage]; }
  mateId(lead, sl) {
    const W = this.g.x.w4, lv = lead.mon.level;
    const p = PREVO[lead.id]; if (p && rand() < 0.5 && modelReady(p.from) && !SPECIES[p.from].water) return p.from;
    if (sl?.alts && rand() < 0.4) { const o = sl.alts.filter(id => id !== lead.id && modelReady(id) && W.open(id) && this.g.x.available(id) && !SOLO.includes(SPECIES[id].behavior) && !SPECIES[id].water && RARITY[SPECIES[id].rarity].rank <= 1 && formAt(id, lv + 6) === id && seasonOf(id) === this.season);
      if (o.length) return o[Math.floor(rand() * o.length)]; }
    return lead.id;
  }
  // Gather a small group around a freshly spawned leader.
  gather(lead, sl, n) {
    if (!this.on || this.noPacks || lead.pack || lead.flying || lead.sp.water || SOLO.includes(lead.sp.behavior) || lead.legend) return null;
    const st = this.stage, rank = RARITY[lead.sp.rarity]?.rank || 0;
    if (n === undefined) {
      const cap = Math.round(PACK.maxMates * ((this.g.world.monCap || 12) / 12)); if (this.mates.length >= cap) return null;
      if (rand() > [0.75, 0.65, 0.45, 0.25][rank]) return null;
      n = Math.min(cap - this.mates.length, st >= 2 && rand() < 0.55 ? 2 : 1);
    }
    const pack = lead.pack = { lead, all: [lead], sl }; const a0 = rr(0, 6.28);
    for (let i = 0; i < n; i++) {
      const id = this.mateId(lead, sl); let spot = null;
      for (let k = 0; k < 10 && !spot; k++) { const a = a0 + i * 2.4 + k * 0.7, d = rr(3.5, 7) + lead.radius, x = lead.pos.x + Math.cos(a) * d, z = lead.pos.z + Math.sin(a) * d;
        if (standable(x, z, 1) && Math.abs(getHeight(x, z) - getHeight(lead.pos.x, lead.pos.z)) < 2.5 && !this.g.adv.locked(x, z)) spot = [x, z]; }
      if (!spot) continue;
      const c = this.g.x.make(id, spot[0], spot[1], { level: Math.max(3, lead.mon.level - Math.round(rr(1, st < 2 ? 3 : 2))), ground: true });
      c.pack = pack; c.mate6 = true; pack.all.push(c); this.mates.push(c);
      if (c.mon.shiny) this.g.ui.toast('Something is sparkling nearby…', { kind: 'level', icon: c.sp.icon });
    }
    for (const c of pack.all) c.roam6 = 7;
    return pack;
  }
  tickPacks() {
    const g = this.g, P = g.player.pos;
    this.mates = this.mates.filter(c => {
      if (!c.alive) return false; if (this.busy(c)) return true;
      const pk = c.pack; if (!pk.lead.alive || pk.lead.mon.hp <= 0) pk.lead = pk.all.find(o => o.alive && o.mon.hp > 0) || c;
      const d = c.distTo(P);
      if (d > 190 || (!g.x.available(c.id) && d > 50) || (!g.x.on) || (pk.sl && pk.sl.c && !pk.all.includes(pk.sl.c) && d > 40)) { g.removeCreature(c); return false; }
      if (pk.lead !== c && pk.lead.state !== 'battle') c.home.set(pk.lead.pos.x, 0, pk.lead.pos.z);
      return true;
    });
  }

  // ------------------------------------------------------------ fights
  onFight(b) {
    if (!this.on || !b.cx || b.big || b.cx.dbl || !canPack(b.enemy) || this.g.adv.saga.piece) return;
    const max = this.maxFoes; if (max < 2 || this.g.coop?.peers.size) return;
    b.cx.pack = new PackFight(b.cx, this, max);
  }
  onEnd(b, why) {
    const F = b.cx?.pack; if (!F) return;
    if ((why === 'win' || why === 'caught') && F.peak > 1) F.bonus();
  }

  // ------------------------------------------------------------ catch prompt
  catchInfo(b = this.g.battle) {
    const g = this.g; if (!b) return null; const e = b.enemy;
    let kind = g.ballSel; if (!(g.inv[kind] > 0)) kind = Object.keys(BALLS).find(k => g.inv[k] > 0) || kind;
    const n = g.inv[kind] || 0, base = { kind, n, name: BALLS[kind].name };
    const no = (why, title = 'Can’t catch') => ({ ...base, ok: false, title, why });
    if (e.state === 'caught' || g.captures.some(k => k.c === e)) return { ...base, ok: false, wait: true, title: 'Catching…', why: `Hold on, ${e.sp.name}!` };
    if (e.mon.hp <= 0 || b.over) return no(`${e.sp.name} has fainted`, 'No target');
    if (e.noCatch) return no(e.trainer ? 'Belongs to another trainer' : (e.noCatchMsg || 'This Pokémon can’t be caught').replace(/!$/, ''));
    if (g.nuz && !g.nuz.can(e)) { const r = g.nuz.rule(e); return no(r === 'dupe' ? 'Nuzlocke: duplicate family' : r === 'guard' ? 'Nuzlocke: story encounter' : 'Nuzlocke: encounter already used'); }
    if (!n) return no('Out of Poké Balls', 'No balls left');
    const keep = g.ballSel; g.ballSel = kind; const p = g.catchChance(e); g.ballSel = keep;
    if (p <= 0) return no('Too strong. Weaken it below 35% HP', 'Can’t catch yet');
    const pct = Math.round(p * 100);
    return { ...base, ok: true, pct, title: `Throw ${base.name}`, why: pct >= 60 ? 'Great chance!' : pct >= 30 ? 'Fair chance' : 'Weaken it to raise the odds' };
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    if (!this.on) { if (this.tinted || this.cur) this.clear(); return; }
    const g = this.g, sky = g.world.sky;
    if (this.cur == null) this.populate();
    const dh = (sky.time - this.lastT + 24) % 24; this.lastT = sky.time;
    if (g.mode === 'play' && dh > 0 && dh < 23) this.advance(dh); else if (this.season !== this.cur) this.turn();
    const S = SEASON[this.cur], k = 1 - Math.exp(-dt * 0.8); this.want.setRGB(...S.tint); this.tint.lerp(this.want, k); this.sat += (S.sat - this.sat) * k; this.tinted = true;
    if ((this.t -= dt) <= 0) { this.t = 0.5; this.tickPacks(); }
    this.drift(dt);
  }
  drift(dt) {
    const g = this.g, W = g.world, D = DRIFT[this.cur]; if (g.battle || W.sky.w.rain > 0.3 || ['volcano', 'snow', 'grave', 'canyon'].includes(W.biome)) return;
    this.driftT -= dt * D.rate; if (this.driftT > 0) return; this.driftT += 1; if (this.driftT < -3) this.driftT = 0;
    const cam = W.camera; cam.getWorldDirection(_p); const d = rr(5, 22), a = Math.atan2(_p.x, _p.z) + rr(-0.8, 0.8);
    const x = cam.position.x + Math.sin(a) * d, z = cam.position.z + Math.cos(a) * d, y = Math.max(getHeight(x, z), 0); if (cam.position.y - y > 30) return;
    _p.set(x, y + rr(D.add ? 0.5 : 3, D.add ? 3 : 8), z);
    g.vfx.P(D.add ? g.vfx.add : g.vfx.alpha, _p, { vx: rr(0.6, 1.6), vy: D.vy * rr(0.7, 1.3), vz: rr(-0.4, 0.6), c0: D.col[0], c1: D.col[1], k: D.add ? 1.6 : 1, a: D.add ? 0.8 : 0.85, s0: D.size * rr(0.8, 1.3), life: 5, spr: D.spr, vr: rr(-2, 2), fin: 0.2 });
  }
  hud() {
    if (!this.on || !this.cur) return; const g = this.g, b = g.battle, S = SEASON[this.cur];
    if (this.chip.hidden) { vis(this.chip, true); g.ui.el.classList.add('has6'); } if (this.chip.dataset.s !== this.cur) { this.chip.dataset.s = this.cur; this.chip.style.setProperty('--sc', S.color); setH(this.chip, `${seasonIcon(this.cur)}<b>${S.name}</b>`); }
    const I = b && !g.demo ? this.catchInfo(b) : null; vis(this.catchEl, I);
    if (I) {
      const st = I.ok ? (I.pct >= 60 ? 'hi' : I.pct >= 30 ? 'mid' : 'lo') : I.wait ? 'wait' : 'no'; if (this.catchEl.dataset.st !== st) this.catchEl.dataset.st = st;
      setH(this.catchEl, `<span class="k">${K('X', 'battle')}</span><img src="${BALLS[I.kind].icon}" alt=""><span class="tx"><b>${esc(I.title)}${I.ok ? ` <em>×${I.n}</em>` : ''}</b><small>${esc(I.why)}</small></span>${I.ok ? `<span class="pc"><b>${I.pct}%</b><small>catch</small></span>` : `<span class="pc x">${I.wait ? '…' : '✕'}</span>`}`);
    }
    const F = b?.cx?.pack, list = F && F.peak > 1 ? F.foes() : null; vis(this.foesEl, list && list.length);
    if (list?.length) setH(this.foesEl, list.map(c => `<div class="${c === b.enemy ? 'on' : ''}"><img src="${c.sp.icon}" alt=""><span><b>${esc(c.mon.name)} <em>Lv.${c.mon.level}</em></b><i><u style="width:${Math.round(c.mon.hp / c.mon.maxHp * 100)}%"></u></i></span></div>`).join('') + (list.length > 1 ? `<span class="sw">${K('F', 'battle')} Switch target</span>` : ''));
  }
}

// Up to three wild Pokémon fighting the player at once. One is the focus (b.enemy); the rest circle and strike.
export class PackFight {
  constructor(cx, W, max) { this.cx = cx; this.b = cx.b; this.g = cx.g; this.W = W; this.max = max; this.stage = W.stage; this.helpers = []; this.peak = 1; this.down6 = 0; this.scanT = 0.8; this.gap = 0; this.stats = { mateHits: 0, foeHits: 0, swaps: 0 }; this.order = [this.b.enemy]; }
  foes() { return this.order.filter(c => c.alive && c.mon.hp > 0 && (c === this.b.enemy || this.helpers.includes(c))); }
  get count() { return this.foes().length; }
  // Share of normal damage each attacker deals while others are in the fight.
  get share() { const n = this.count; if (n < 2) return 1; return (n === 2 ? 0.8 : 0.66) * (this.stage <= 1 ? 0.8 : this.stage === 2 ? 0.9 : 1); }
  get expMul() { return 1 + 0.2 * (this.peak - 1); }

  scan() {
    const b = this.b, e = b.enemy, g = this.g; if (this.order.length >= this.max || b.t > 12) return;
    const top = g.adv.topLevel();
    const near = g.creatures.filter(c => c !== e && !this.order.includes(c) && canPack(c) && c.alive && c.mon.hp > 0 && !['caught', 'held', 'sleep', 'flee', 'battle'].includes(c.state) && !(c.graceT > 0 && !c.pack6go) && !g.balls.some(q => q.tgt === c)
      && c.distTo(e.pos) < (c.state === 'chase' ? 30 : PACK.joinR) && (c.pack6go || c.mon.level <= top + 4)
      && (c.pack6go || c.state === 'chase' || (c.pack && c.pack === e.pack ? c.sp.temper !== 'shy' || this.stage >= 2 : c.sp.temper === 'bold' || evoRoot(c.id) === evoRoot(e.id))));
    near.sort((p, q) => (q.pack === e.pack) - (p.pack === e.pack) || p.distTo(e.pos) - q.distTo(e.pos));
    if (near[0]) this.join(near[0]);
  }
  join(c) {
    const g = this.g; g.adv.tuneFoe(c); this.enlist(c); this.order.push(c); this.peak = Math.max(this.peak, this.count);
    c.actor.stopOnce(); c.once('roar', { dur: 1 }); c.aiT = rr(1.8, 2.8) + this.helpers.length * 0.8; g.see(c.id); g.cryAt(c, 0.7); g.popup(c, '!', 'dodge');
    g.ui.say(`A wild ${c.mon.name} joined the fight!`, 1.8);
    if (!g.flags.packTip) { g.flags.packTip = 1; g.after(1.5, () => g.ui.toast(g.fmt('Group fight! Press {F@battle} to switch targets. Area moves hit nearby foes, and bigger groups pay bigger rewards.'), { kind: 'info', label: 'Group Battle' })); }
  }
  enlist(c) { c.state = 'battle'; c.aware = true; c.dbl = this; c.leap = null; c.hop = 0; c.actor.u.uFade.value = 1; c.cds = [0.5, 1, 1.5, 2]; c.busy = 0.6; c.aiT = rr(1.5, 2.5); c.side6 = this.helpers.some(h => h.side6 === 1) ? -1 : 1; this.helpers.push(c); }
  // Make a helper the focus of the fight.
  focus(c) {
    const b = this.b, old = b.enemy, cx = this.cx; this.helpers.splice(this.helpers.indexOf(c), 1);
    if (old.alive && old.mon.hp > 0) { const cd = old.cds, busy = old.busy, st = [old.status, old.statusT, old.statusTick, old.statusFx]; this.enlist(old); old.side6 = c.side6; old.cds = cd; old.busy = Math.min(busy, 1); [old.status, old.statusT, old.statusTick, old.statusFx] = st; }
    c.dbl = null; c.busy = Math.min(c.busy, 0.6); b.enemy = c; b.over = false; b.aiT = 1.2; b.queue = null; cx.setEnemy(c);
    if (b.ally) { const a = b.ally, cd = a.cds, busy = a.busy; b.setAlly(a); a.cds = cd; a.busy = busy; }
    this.stats.swaps++;
  }
  cycle() {
    const b = this.b; if (!this.helpers.length || b.over || b.enemy.state === 'caught' || this.g.throwing || this.g.balls.some(q => q.tgt)) return false;
    const l = this.foes(), c = l[(l.indexOf(b.enemy) + 1) % l.length]; if (!c || c === b.enemy) return false;
    this.focus(c); this.g.cam.lock = true; this.g.audio.sfx('uiMove'); return true;
  }
  mod(att, def, m, dmg) {
    if (dmg <= 0) return dmg; const cx = this.cx, D = cx.D;
    if (att.side === 'ally') return Math.max(1, Math.round(dmg / (D.tough * cx.ease) * (this.stage <= 1 ? 1.3 : 1.15)));
    this.stats.foeHits++; return Math.max(1, Math.round(dmg * D.dmg * cx.ease));
  }
  // Area attacks and team-ups catch other members of the group.
  splash(att, def, m, frac) {
    if (this.splashing || att.side !== 'ally' || att.dbl || !(m.team || m.kind === 'nova' || m.kind === 'strike')) return;
    const R = m.team ? 30 : m.kind === 'nova' ? Math.max(m.range, 7) : 6, o = m.kind === 'nova' ? att : def; this.splashing = true;
    for (const c of this.foes()) if (c !== def && c.distTo(o.pos) < R + c.radius) this.b.damage(att, c, m, frac * 0.5);
    this.splashing = false;
  }
  reward(c) { const g = this.g; this.down6++; g.giveExp(g.adv.expFor(c.mon.level) * this.expMul, g.ally?.mon || g.party[g.lead], 1.2, c.mon.level); g.battlesWon++; g.adv.onWin(c); }
  fade(c) { this.g.vfx.fx(0.8, t => { c.actor.u.uFade.value = 1 - t; }, { end: () => this.g.removeCreature(c) }); }
  down(c) {
    const g = this.g, i = this.helpers.indexOf(c); if (i < 0) return; this.helpers.splice(i, 1);
    c.dbl = null; c.lunge = null; c.beaming = false; c.busy = 99; c.status = null; c.hop = 0; c.actor.stopOnce(); c.actor.once('faint', { hold: true }); g.audio.sfx('faint', { volume: 0.7 });
    g.ui.say(`The wild ${c.mon.name} fainted!`, 1.6); this.reward(c); g.after(1.4, () => this.fade(c));
  }
  next() { const a = this.b.ally || this.g.player; return this.helpers.filter(c => c.alive && c.mon.hp > 0).sort((p, q) => p.distTo(a.pos) - q.distTo(a.pos))[0]; }
  // The focus fell or was caught: carry on with another member.
  foeDown(caught) {
    const b = this.b, g = this.g, e = b.enemy; if (!this.next()) return false;
    if (caught) { g.battlesWon++; this.down6++; } else this.reward(e);
    b.over = true; b.cleanup(); if (!caught) this.pending = e;
    g.after(caught ? 1.2 : 1.1, () => { if (g.battle !== b) return; this.pending = null; const c = this.next(); if (!c) { g.endBattle(caught ? 'caught' : 'win'); if (!caught) this.fade(e); return; } this.focus(c); if (!caught) this.fade(e); g.ui.say(`${c.mon.name} steps up!`, 1.4); });
    return true;
  }
  bonus() {
    const g = this.g, n = this.peak, lv = Math.max(...this.order.map(c => c.mon.level)), cash = Math.round((10 + lv * 3) * n * 0.75);
    const k = n >= 3 ? (lv >= 30 ? 'ultra' : 'great') : (lv >= 30 ? 'great' : 'poke'), q = n >= 3 ? 3 : 2; g.adv.earn(cash, true); g.x.give(k, q);
    this.paid = { n, cash, k, q }; g.adv.event('pack');
    g.ui.toast(`${n}-on-1 bonus: +${Math.round((this.expMul - 1) * 100)}% EXP, ${money(cash)}, ${q} × ${itemName(k)}`, { kind: 'level', label: 'Group Victory', icon: itemIcon(k) });
  }
  update(dt) {
    const b = this.b, g = this.g, e = b.enemy, a = b.ally?.mon.hp > 0 ? b.ally : null;
    this.helpers = this.helpers.filter(c => c.alive);
    if (e.state === 'caught') { for (const c of this.helpers) { c.play('battle'); c.sync(dt); } return; }
    if (!b.over && (this.scanT -= dt) <= 0) { this.scanT = 1.1; this.scan(); }
    this.gap -= dt; const share = this.share;
    for (const c of [...this.helpers]) {
      const t = c.tune || { out: 0.78 }; c.dmgMul = t.out * share * 0.9 * clamp(1 + (c.mon.level - (a?.mon.level || c.mon.level)) * 0.035, 0.6, 1.5);
      b.updateFighter(c, a || g.player, dt); if (!c.dbl) continue;
      if (a && c.busy <= 0 && !b.over) {
        c.aiT -= dt; const d = c.distTo(a.pos) - a.radius;
        let moved = false;
        if (c.aiT <= 0 && this.gap <= 0 && !g.passive) {
          const opts = c.mon.moves.map((id, i) => [MOVES[id], i]).filter(([m, i]) => m?.power && c.cds[i] <= 0), inR = opts.filter(([m]) => b.inRange(c, a, m));
          if (inR.length) { const sc = ([m]) => m.power * (effectiveness(m.type, a.mon.types) + 0.2) * rr(0.6, 1.4); inR.sort((x, y) => sc(y) - sc(x)); b.use(c, a, inR[0][1]);
            c.aiT = rr(2.2, 3.4) * (this.stage <= 1 ? 1.25 : 1) * (this.cx.pace || 1); this.gap = 0.9; moved = true; }
          else if (opts.length && d > 4) { c.moveTo(a.pos.x, a.pos.z, Math.max(7, c.sp.speed), dt); c.loco(); moved = true; }
          else c.aiT = 0.5;
        }
        if (!moved) { // hold a flank beside the focus
          const ang = Math.atan2(e.pos.x - a.pos.x, e.pos.z - a.pos.z) + c.side6 * 1.15, R = 6.5 + c.radius + a.radius, x = a.pos.x + Math.sin(ang) * R, z = a.pos.z + Math.cos(ang) * R, gd = Math.hypot(x - c.pos.x, z - c.pos.z);
          if (gd > (c.mv6 ? 1 : 3.5)) { c.mv6 = true; c.moveTo(x, z, clamp(gd * 1.5, 3, 11), dt); c.loco(); } else { c.mv6 = false; c.play('battle'); }
        }
      }
      for (const o of [e, a, ...this.helpers]) { if (!o || o === c) continue; const d = c.distTo(o.pos), min = c.radius + o.radius + 0.3; if (d < min && d > 0.01) { c.pos.x += (c.pos.x - o.pos.x) / d * (min - d) * 0.5; c.pos.z += (c.pos.z - o.pos.z) / d * (min - d) * 0.5; } }
      c.sync(dt);
    }
  }
  end() {
    for (const c of this.helpers) { c.dbl = null; if (!c.alive) continue; Object.assign(c, { lunge: null, beaming: false, busy: 0, status: null, thawT: 0, hop: 0, dodgeT: 0, knock: null, state: 'idle' }); c.actor.stopOnce(); c.calm(); c.graceT = 8; this.W.wounded(c); }
    this.helpers = [];
    if (this.pending?.alive) this.fade(this.pending); this.pending = null;
  }
}
