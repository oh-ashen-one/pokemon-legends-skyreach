// Runs the expanded campaign: cult interludes, choices and endings, the postgame, gyms, the league,
// multi-part quests, legendary hunts, towns, raid dens and giant invasions.
import * as THREE from 'three';
import { SPECIES, MOVES, EVOS, GOODS, TYPE_COLORS, makeMon, formAt, evoRoot } from './data.js';
import { CHAPTERS, CAST, PLACES, COUNTER, RIVAL_FIGHTS, RIVAL, PROF } from './story.js';
import { CULT, FOLK, STARTERS, CHOICES, ALLIES, ENDINGS, INTERLUDES, REACT, POST, GYMS, LEAGUE, TALES, HUNTS, BOSSES4, GRUNT_HI, GRUNT_LOSE, resolveBefore } from './story4.js';
import { TOWNS, TRAINERS4, DENS, RAID_ALLIES, GIANTS } from './world4.js';
import SITES4 from './sites4.json';
import { setPaved } from './paved4.js';
import { PIECES, Route, pathAt } from './pieces4.js';
import * as P4 from './props4.js';
import { Creature, groundY } from './creature.js';
import { loadModel, modelReady, MODELS } from './models.js';
import { L, SITES, getHeight, biomeAt, ascentPath, BIOMES } from './terrain.js';
import { standable } from './expansion.js';
import { nearCollider } from './foliage.js';
import { SPR, PAL } from './vfx.js';
import { money } from './ui3.js';
import { esc } from './ui4.js';
import { clamp, rr, rand, lerp, easeOut } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const d2 = (p, x, z) => Math.hypot(p.x - x, p.z - z);
const cap = s => s[0].toUpperCase() + s.slice(1);
const pick = l => l[Math.floor(rand() * l.length)];
const regAt = (x, z) => biomeAt(x, z, 0.5) || 'valley';
const regName = r => r === 'valley' ? 'the valley' : BIOMES[r].name;
export const sp4 = id => String(id).split('|').find(k => SPECIES[k]) || 'lucario';
const FALLBACK_MUSIC = { cult: 'grave', cultBattle: 'trainer', cultBoss: 'rival', gym: 'rival', league: 'rival', chase: 'trainer', raid: 'alpha', legend: 'alpha' };

for (const T of TOWNS) PLACES[T.id] = T;
for (const G of GYMS) FOLK[G.id] = { name: G.name, model: G.model };
for (const G of LEAGUE) FOLK[G.id] = { name: G.name, model: G.model };
for (const I of INTERLUDES) I.st = resolveBefore(I);
const tag = (Q, kind) => Q.steps.forEach((t, i) => { t.x4 = kind; t.q = Q; t.i = i; t.key = Q.id + '.' + i; });
INTERLUDES.forEach(Q => tag(Q, 'main')); POST.forEach(Q => tag(Q, 'post')); [...TALES, ...HUNTS].forEach(Q => tag(Q, 'side'));
export const QUESTS4 = Object.fromEntries([...TALES, ...HUNTS].map(q => [q.id, q]));
const STORY_LEGENDS = new Set([...POST.flatMap(c => c.steps.filter(t => t.k === 'boss4').map(t => t.id)), ...HUNTS.map(h => h.hunt)]);
const TRIO = {}; for (let i = 0; i < 18; i += 3) { const [g, f, w] = STARTERS.slice(i, i + 3).map(s => s[0]); TRIO[g] = f; TRIO[f] = w; TRIO[w] = g; }
Object.assign(TRIO, { eevee: 'riolu', riolu: 'rowlet', dratini: 'froakie', treecko: 'torchic', torchic: 'mudkip', mudkip: 'treecko', litten: 'popplio', popplio: 'treecko', togepi: 'riolu', trapinch: 'popplio', 'jangmo-o': 'togepi' });
const finalForm = id => { while (EVOS[id]) id = EVOS[id][0].to; return id; };

const fresh = () => ({ v: 1, inter: {}, ch: {}, allies: {}, end: null, post: { c: 0, s: 0 }, prog: {}, tales: {}, track: null, badges: {}, champ: 0, towns: {}, dens: {}, beaten: {}, seen: {} });
export const TUNE4 = { gruntHp: 1.1, cmdHp: 1.35, cmdOut: 1.05, gymHp: 1.7, gymOut: 1.15, leagueHp: 1.3, duoHp: 1.25, bossIn: 1.0, bossOut: 0.95, huntIn: 1.35, raidIn: 0.85, raidOut: 0.85, raidTime: 240, giantHp: 7, giantOut: 1.2, exp: 0.6, curve: 0.85 };

// ?jump= links into the expanded campaign.
const I = (id, i = 0, o = {}) => { const Q = INTERLUDES.find(q => q.id === id); return { ch: Q.ch, st: Q.st, inter: id, i, t: 15, ...o }; };
const Pst = (c, s, o = {}) => ({ done: true, post: [c, s], t: 16, lv: POST[c].lv + 3, ...o });
export const JUMPS4 = {
  starters: { ch: 0, st: 0, fresh: true, t: 9, go: 'starter' },
  cult: I('i1', 1, { t: 17 }), choice: I('i1', 2, { t: 17 }), chase: I('i2', 1, { t: 11 }), hideout: I('i2', 2, { t: 18 }), stealth: I('i3', 1, { t: 18 }), escort: I('i4', 1),
  doubles: I('i4', 3, { skipTo: 9 }), defend: I('i5', 1, { t: 20 }), avalanche: I('i6', 2, { t: 12 }), vents: I('i7', 1), gauntlet: I('i8', 1, { t: 17.5 }), solon: I('i8', 2, { skipTo: 9, t: 18 }),
  fate: I('i9', 0, { summit: true, t: 17 }), ending: { ch: 8, st: 2, summit: true, t: 17, ending: 'dawn' }, 'ending-warden': { ch: 8, st: 2, summit: true, t: 17, ending: 'warden' }, 'ending-crown': { ch: 8, st: 2, summit: true, t: 17, ending: 'crown' },
  saga: Pst(0, 0, { t: 10 }), lugia: Pst(0, 5, { t: 17.5 }), zamazenta: Pst(1, 5, { t: 16 }), arceus: Pst(2, 5, { t: 17, summit: true }), thundurus: Pst(0, 4), heatran: Pst(1, 3), cresselia: Pst(2, 1, { t: 21 }),
  gym: { ch: 1, st: 0, site: 'g_valley', t: 11, lv: 18 }, league: { done: true, site: 'league', badges: 1, t: 16, lv: 60 },
  hunt: { ch: 5, st: 0, tale: 'h_zarude', i: 2, t: 13, lv: 47 }, tale: { ch: 1, st: 0, tale: 't_ranch', i: 0, t: 11 }, race: { ch: 5, st: 0, tale: 't_race', i: 0, t: 12 },
  raid: { ch: 4, st: 0, site: DENS.valley.site, raid: 'zapdos', t: 16, lv: 35 }, invasion: { ch: 2, st: 0, at: [10, 150, 0], go: 'invasion', t: 15, lv: 24 },
  town: { ch: 1, st: 0, site: 'w_lake', t: 16.5 }, thornwick: { ch: 1, st: 0, site: 'w_wood', t: 18.5 },
};
for (const G of GYMS) JUMPS4['gym-' + G.id] = { ch: G.ch, st: 0, site: 'g_' + G.reg, t: 14, lv: G.lv + 2 };

// Every point along the trails used by set pieces. Structures keep clear of them.
let ROUTES = null;
export function routePts() { if (!ROUTES) { ROUTES = []; for (const q of [...INTERLUDES, ...POST, ...TALES, ...HUNTS]) for (const t of q.steps) if (t.route) ROUTES.push(...new Route(t.route).pts); } return ROUTES; }

export class Saga {
  constructor(A) { this.A = A; this.g = A.g; this.runs = new Map(); this.built = {}; this.piece = null; this.tmp = 0; this.keep = new Set(); }
  get on() { return !!this.g.x4on && !!this.A.s?.x4; }
  get s() { return this.A.s.x4; }
  music(k) { return !k ? null : this.g.audio.hasMusic(k) ? k : FALLBACK_MUSIC[k] || 'battle'; }

  // ------------------------------------------------------------ lifecycle
  init(s = this.A.s) { const f = fresh(); s.x4 = { ...f, ...(s.x4 && typeof s.x4 === 'object' ? s.x4 : {}) }; for (const k in f) if (f[k] && typeof f[k] === 'object' && (!s.x4[k] || typeof s.x4[k] !== 'object')) s.x4[k] = f[k];
    const p = s.x4.post; p.c = clamp(p.c | 0, 0, POST.length); p.s = clamp(p.s | 0, 0, Math.max(0, (POST[p.c]?.steps.length || 1) - 1));
    for (const id in s.x4.tales) { const q = QUESTS4[id], t = s.x4.tales[id]; if (!q || !t) delete s.x4.tales[id]; else if (!t.done && !(t.i < q.steps.length)) t.i = 0; }
    return s.x4; }
  clear() {
    if (this.piece) { const p = this.piece; this.piece = null; p.clear(); }
    for (const R of this.runs.values()) this.dropRun(R); this.runs.clear();
    this.endInvasion(); for (const k in this.built) this.built[k].remove(); this.built = {}; if (this.cleared) this.clearGround(false); this.keep.clear(); this.queue = []; this.league = null; this.g.ui3.setEvent(null); this.evT = 240; this.kai = null;
  }
  setup() {
    this.clear(); if (!this.g.x4on) return; const s = this.A.s, old = !s.x4; this.init(s);
    // Saves from before this expansion pick up the new threads from where they stand.
    if (old) for (const Q of INTERLUDES) if (s.done || Q.ch < s.ch || (Q.ch === s.ch && Q.st < s.st)) this.s.inter[Q.id] = 99;
    if (old && s.done) this.s.end = 'warden';
    this.clearGround(true); this.populate();
    if (this.s.pend) { const t = this.active().find(t => t.key === this.s.pend); this.s.pend = null; if (t) this.later(async () => this.advance(t)); }
    if (old && (s.ch > 0 || s.done)) this.g.after(3, () => this.g.ui.toast('New towns, gyms, raids and hundreds of Pokémon have arrived in Skyreach!', { kind: 'level', label: 'Expanded World' }));
  }
  populate() {
    const A = this.A;
    for (const id in FOLK) { const F = FOLK[id]; if (!F.at) continue; const p = this.folkSpot(F.at, id); this.npc({ id, ...F, role: 'x4' }, p); }
    for (const G of GYMS) { const [x, z, ry] = SITES4['g_' + G.reg]; this.npc({ id: G.id, name: 'Leader ' + G.name, model: G.model, role: 'x4', gym: G }, [x - Math.sin(ry) * 5, z - Math.cos(ry) * 5, ry]); }
    { const [x, z, ry] = SITES4.league; this.npc({ id: 'guide', ...FOLK.guide, role: 'x4' }, [x + Math.sin(ry) * 15 + Math.cos(ry) * 2, z + Math.cos(ry) * 15 - Math.sin(ry) * 2, ry]); }
    for (const T of TOWNS) { const B = this.build(T.id); const fix = p => [...A.freeNear(p[0], p[1]), p[2]];
      this.npc({ id: T.id + '_n', name: 'Nurse Joy', model: 'nurse', at: T.id, role: 'nurse', lines: [`Welcome to ${T.name}.`] }, fix(B.nurse));
      this.npc({ id: T.id + '_s', name: T.shop[0], model: 'shop', at: T.id, role: 'shop', lines: [T.shop[1]] }, fix(B.shop));
      T.folk.forEach(([name, model, lines], i) => { const p = fix(B.spots[i]); const n = this.npc({ id: T.id + i, name, model, at: T.id, role: 'folk', lines }, p); if (i === 1) n.spot.w = [A.freeNear(T.x + 5, T.z + 3), A.freeNear(T.x - 5, T.z - 4)]; }); }
    for (const T of TRAINERS4) { const [x, z] = pathAt(...T.at), [x2, z2] = pathAt(T.at[0], Math.min(1, T.at[1] + 0.03)); const a = Math.atan2(x2 - x, z2 - z); let p = A.freeNear(x + Math.cos(a) * 5, z - Math.sin(a) * 5); if (regAt(p[0], p[1]) !== T.reg) p = [x, z];
      this.npc({ ...T, team: T.team.map(sp4), role: 'trainer' }, [p[0], p[1], a + Math.PI]); }
  }
  folkSpot(at, id) {
    const S = PLACES[at].site ? SITES[PLACES[at].site] : PLACES[at]; const others = this.A.npcs.map(n => n.home); const k = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
    for (let i = 0; i < 200; i++) { const a = k + i * 2.4, r = (at === 'base' ? 11 : 8) + (i % 10) * 1.6, x = S.x + Math.sin(a) * r, z = S.z + Math.cos(a) * r;
      if (!standable(x, z, 2) || others.some(o => d2(o, x, z) < 5) || Math.abs(this.g.groundAt(x, z) - getHeight(x, z)) > 0.1 || (at === 'base' && Math.abs(x + 8) < 5 && z < 250)) continue;
      if (this.g.x.camps.some(c => d2(c.pos, x, z) < 7)) continue; return [x, z, Math.atan2(S.x - x, S.z - z)]; }
    return [...this.A.freeNear(S.x + 8, S.z + 8), 0];
  }
  npc(def, p) { return this.A.addNpc(new this.A.Npc(this.A, def, { p })); }
  npcKey(who) { return '../npc/' + (FOLK[who]?.model || who); }
  tempNpc(who, x, z, yaw = 0, o = {}) { const F = FOLK[who] || { name: who, model: who }; const n = this.npc({ id: 'tmp' + (++this.tmp), who, name: F.name, model: F.model, role: 'x4', tmp: 1, ...o }, [x, z, yaw]); n.show(); return n; }
  dropNpc(n) { if (!n) return; n.hide(); n.off = true; const i = this.A.npcs.indexOf(n); if (i >= 0) this.A.npcs.splice(i, 1); delete this.A.byId[n.id]; }
  build(id) {
    if (this.built[id]) return this.built[id]; const S = SITES4[id], g = this.g; let b; P4.keepClear(routePts().filter(p => Math.hypot(p[0] - S[0], p[1] - S[1]) < 60));
    if (id.startsWith('w_')) b = P4.town(g, S, PLACES[id].style, TOWNS.findIndex(t => t.id === id) + 1);
    else if (id.startsWith('h_')) b = P4.hideout(g, S, id.length + id.charCodeAt(2));
    else if (id.startsWith('g_')) { const ty = GYMS.find(q => 'g_' + q.reg === id).type; b = P4.gym(g, S, new THREE.Color(TYPE_COLORS[ty]).getHex(), false, ty); }
    else if (id === 'league') b = P4.gym(g, S, 0xd8a030, true);
    else if (Object.values(DENS).some(d => d.site === id)) { b = P4.den(g, S); b.beam = P4.beacon(0xff40b0, 160); b.beam.scale.set(3, 1, 3); b.beam.position.set(S[0], b.y, S[1]); b.grp.add(b.beam); }
    else { const st = POST.flatMap(c => c.steps).find(t => t.at === id && t.k === 'boss4'); b = P4.sanctum(g, S, BOSSES4[st?.id]?.glow || 0xffd060); }
    return this.built[id] = b;
  }
  // Trees, rocks and grass make way for the new arenas and towns while the expanded world is active.
  clearGround(on) {
    const trees = [], floor = []; this.cleared = on;
    if (on) for (const id in SITES4) { const [x, z] = SITES4[id], den = Object.values(DENS).some(d => d.site === id);
      const [t, f] = den ? [20, 8] : id === 'league' ? [22, 13] : { w: [27, 10], g: [17, 10.5], h: [18, 8.5], a: [22, 0], u: [18, 0] }[id[0]] || [0, 0];
      if (t) trees.push([x, z, t]); if (f) floor.push([x, z, f]); }
    this.g.world.veg.userData.clearAreas?.(trees); setPaved(floor);
  }
  // Places kept free of wild Pokémon.
  quiet(x, z) {
    if (this.piece) { const g = this.piece.c || this.piece.o || this.g.player.pos; if (Math.hypot(g.x - x, g.z - z) < 70) return true; }
    for (const R of this.runs.values()) if (R.site && R.t.k !== 'seek' && R.t.k !== 'talk' && Math.hypot(R.site[0] - x, R.site[1] - z) < 35) return true; return false;
  }

  // ------------------------------------------------------------ lookups
  loc(at) {
    if (Array.isArray(at)) { const p = pathAt(at[0], at[1]); return [p[0], p[1], 0]; }
    if (at === 'summit') { const e = ascentPath[ascentPath.length - 1]; return [L.summit.x, L.summit.z, Math.atan2(e[0] - L.summit.x, e[1] - L.summit.z)]; }
    if (at.includes(':')) { const [k, i] = at.split(':'); const l = SITES4[k]; return [...l[+i % l.length], 0]; }
    return SITES4[at];
  }
  where(t) {
    if (t.route) { const p = new Route(t.route).at(0); return [p.x, p.z, 0]; }
    if (t.site) return this.loc(t.site); if (t.at) return this.loc(t.at); if (t.spots) return this.loc(t.spots[0]);
    const n = this.A.byId[t.who]; return n ? [n.home.x, n.home.z, n.homeYaw] : null;
  }
  form(id, lv) { id = sp4(id); return SPECIES[id].rarity === 'l' ? id : formAt(id, lv + 6); }
  test(c) { if (!c) return true; const neg = c[0] === '!'; const [k, v] = c.replace('!', '').split('='); const r = (k === 'end' ? this.s.end : this.s.ch[k]) === v; return neg ? !r : r; }
  lines(list, who) {
    return (list || []).filter(l => typeof l === 'string' || this.test(l.if)).map(l => {
      const o = typeof l === 'string' ? { text: l } : { text: l.text }; const w = (typeof l === 'object' && l.who) || who; if (!w) return o;
      if (w[0] === '#') return { ...o, who: w.slice(1), face: '' };
      if (w.startsWith('mon:')) { const s = SPECIES[sp4(w.slice(4))]; return { ...o, who: s.name, face: s.icon }; }
      const F = FOLK[w] || CAST.find(c => c.id === w); return F ? { ...o, who: F.name, face: `assets/img/npc/${F.model}.webp` } : { ...o, who: w, face: '' };
    });
  }
  say(list, who) { const l = this.lines(list, who); return l.length ? this.g.ui3.talk(l) : Promise.resolve(); }
  ask(text, who, choices) { return this.g.ui3.talk([{ ...(this.lines([text], who)[0]), choices }]); }

  // ------------------------------------------------------------ main thread
  interlude() { const s = this.A.s; if (s.done) return null; return INTERLUDES.find(Q => Q.ch === s.ch && Q.st === s.st && (this.s.inter[Q.id] || 0) < Q.steps.length) || null; }
  main() { if (!this.on) return null; const s = this.A.s; if (s.done) { const p = this.s.post; return POST[p.c]?.steps[p.s] || null; } const Q = this.interlude(); return Q ? Q.steps[this.s.inter[Q.id] || 0] : null; }
  get postCh() { return this.on && this.A.s.done ? POST[this.s.post.c] || null : null; }
  active() { const out = [], m = this.main(); if (m) out.push(m); for (const id in this.s.tales) { const T = this.s.tales[id]; if (!T.done) out.push(QUESTS4[id].steps[T.i]); } return out; }
  sync() {
    if (!this.on) return; const act = this.active();
    for (const [k, R] of this.runs) if (!act.includes(R.t)) { this.dropRun(R); this.runs.delete(k); }
    for (const t of act) if (!this.runs.has(t.key)) this.startRun(t);
    // Only one Kai at a time.
    const r = this.A.rival; if (r && this.A.s.done) { const away = [...this.runs.values()].some(R => R.t.who === 'kai' || R.t.duo); if (away) { r.off = true; r.hide(); } else r.off = false; }
    if (this.A.finalA) { const hide = this.main()?.at === 'summit'; this.A.finalA.hold4 = hide; if (hide && this.A.finalA.c?.state === 'perch') this.g.x.drop(this.A.finalA); }
  }
  advance(t) {
    const A = this.A, g = this.g, s = this.s; if (!this.active().includes(t)) return; delete s.prog[t.key];
    const lv = t.lv || t.q.lv || A.ch.lv;
    if (t.x4 !== 'side') A.log?.push({ ch: t.x4 === 'post' ? 10 + s.post.c : A.s.ch + 1, st: t.key, k: t.k, id: t.id || t.kind || t.site, text: t.text, time: Math.round(g.playTime), lv: A.topLevel(), losses: A.s.losses });
    A.give(t.give);
    if (['piece', 'seek', 'hunt', 'raid'].includes(t.k)) { g.audio.sfx('levelUp', { volume: 0.5 }); g.ui.toast(t.text, { kind: 'level', label: 'Objective Complete' }); g.giveExp(A.expFor(lv + 2) * (t.x4 === 'main' ? 1 : t.x4 === 'post' ? 4 : 2), null); }
    if (t.x4 === 'main') { s.inter[t.q.id] = t.i + 1; if (t.i + 1 >= t.q.steps.length) { this.sync(); A.enterStep(false); g.save(); return; } }
    else if (t.x4 === 'post') { s.post.s++; if (s.post.s >= t.q.steps.length) { s.post.c++; s.post.s = 0; A.give({ cash: 10000, items: { candy: 4, ultra: 10, hyper: 5 } }); } }
    else { const T = s.tales[t.q.id]; T.i++; if (T.i >= t.q.steps.length) this.finishTale(t.q); }
    this.sync(); A.subT = 0; g.save();
  }
  later(fn) { this.queue.push(fn); }

  // ------------------------------------------------------------ running steps
  startRun(t) {
    const g = this.g, R = { t, objs: [], npcs: [], mons: [], list: [], st: this.s.prog[t.key] ||= {}, cool: g.time + 1.5, site: this.where(t) }; this.runs.set(t.key, R);
    if (t.i === 0 && t.x4 !== 'side' && !this.s.seen[t.q.id]) { this.s.seen[t.q.id] = 1; const post = t.x4 === 'post'; if (t.q.id !== 'i9') g.after(post ? 5 : 1.2, () => g.ui3.chapterCard(post ? `Postgame · Chapter ${this.s.post.c + 1}` : CULT, t.q.title, post ? t.q.sub : '')); }
    const add = (m, x, z, fx, dy = 0) => { m.position.set(x, Math.max(0, g.groundAt(x, z)) + dy, z); (fx ? g.world.fxScene : g.world.scene).add(m); R.objs.push(m); return m; }; R.add = add;
    const mark = (x, z, c) => { const b = add(P4.beacon(c || (t.x4 === 'side' ? 0x40c0ff : 0xffc040)), x, z, true); const r = P4.groundRing(c || 0xffc040, 3); r.position.y = 0.3; b.add(r); return b; };
    const person = (who, x, z, yaw, o) => { const [px, pz] = this.A.freeNear(x, z); const n = this.tempNpc(who, px, pz, yaw, { run: R, ...o }); R.npcs.push(n); return n; }; R.person = person;
    const pre = () => {};
    switch (t.k) {
      case 'talk': case 'fight': case 'choose': if (t.who && t.at) R.n = person(t.who, ...R.site, t.name ? { name: t.name } : {}); else if (t.who) R.n = this.A.byId[t.who]; if (t.k !== 'talk') R.site = t.at ? R.site : null; break;
      case 'raid': { this.build(t.site); const B = this.built[t.site]; R.st.n ||= 0;
        R.list = t.grunts.map((team, i) => { const [x, z] = B.at(...P4.PYLONS[i]); const o = { i, x, z, team, m: add(P4.prop('pylon', 0xff2040), x, z) }; if (i < R.st.n) o.m.userData.spin.visible = false; else o.n = person(i % 2 ? 'gruntf' : 'grunt', ...B.at(P4.PYLONS[i][0] * 0.6, 6), B.ry, { o }); return o; });
        R.cmdAt = [...B.at(0, -4), B.ry]; if (R.st.n >= t.grunts.length) R.n = person(t.cmd.who, ...R.cmdAt, { cmd: 1 }); pre(t.cmd.team.map(id => this.form(id, t.cmd.lv))); break; }
      case 'piece': R.mark = mark(R.site[0], R.site[1]); break;
      case 'seek': R.st.got ||= {}; t.spots.forEach((sp, i) => { if (R.st.got[i]) return; const [x, z] = this.loc(sp); const o = { i, x, z, b: mark(x, z, t.color) }; if (t.mons) o.mon = sp4(t.mons[i]); else o.m = add(P4.prop(t.prop || 'gem', t.color || 0xffc040), x, z); if (t.guards && !R.st['g' + i]) o.guard = t.guards[i]; R.list.push(o); }); break;
      case 'hunt': { const [x, z] = R.site; R.st.n ||= 0; mark(x, z, t.color || 0xff6040); if (t.prop) add(P4.prop(t.prop, t.color), x, z); break; }
      case 'count': R.st.base ??= this.A.s.ev[t.ev] || 0; R.site = null; break;
      case 'boss4': { if (t.at !== 'summit' && t.at[0] === 'a') this.build(t.at); R.boss = this.boss(t.id, t.at, t.lv, { run: R, hunt: t.x4 === 'side' }); R.boss.onStart = () => this.challenge(R); break; }
      case 'call': case 'end4': R.site = null; break;
    }
    return R;
  }
  dropRun(R) {
    R.dead = true; if (this.piece?.R === R) { const p = this.piece; this.piece = null; p.clear(); this.g.ui3.setEvent(null); }
    for (const o of R.objs) o.removeFromParent(); for (const n of R.npcs) this.dropNpc(n);
    for (const c of R.mons) if (c.alive) { if (c.deco) c.remove(); else if (c.mon.hp > 0 && this.g.battle?.enemy !== c) this.g.removeCreature(c); }
    if (R.boss) this.dropBoss(R.boss);
  }
  target(t = this.main()) {
    const R = t && this.runs.get(t.key); if (!R) return null; const P = this.g.player.pos;
    if (this.piece?.R === R) return this.piece.goal();
    if (R.n) return R.n.pos; if (R.c?.alive) return R.c.pos;
    const l = R.list.filter(o => !o.done && (t.k !== 'raid' || o.n)); if (l.length) { const o = l.reduce((a, b) => d2(P, a.x, a.z) < d2(P, b.x, b.z) ? a : b); return o.c?.alive ? o.c.pos : o.n?.pos || o; }
    return R.site ? { x: R.site[0], z: R.site[1] } : null;
  }
  text(t) {
    const R = this.runs.get(t.key), st = R?.st || {}; let x = '';
    if (t.k === 'seek') x = ` (${Object.keys(st.got || {}).length}/${t.spots.length})`; else if (t.k === 'hunt' && t.waves.length > 1) x = ` (${st.n || 0}/${t.waves.length})`;
    else if (t.k === 'raid') x = (st.n || 0) < t.grunts.length ? `: break the pylons (${st.n || 0}/${t.grunts.length})` : `: defeat ${FOLK[t.cmd.who].name}`;
    else if (t.k === 'count') x = ` (${Math.min(t.n, (this.A.s.ev[t.ev] || 0) - (st.base || 0))}/${t.n})`;
    else if (t.k === 'boss4' && this.A.topLevel() < t.lv - 4) x = ` (Lv. ${t.lv - 4}+ advised)`;
    return t.text + x;
  }
  tracked() { const id = this.s.track, T = id && this.s.tales[id]; return T && !T.done ? QUESTS4[id].steps[T.i] : null; }

  // ------------------------------------------------------------ per frame
  update(dt, idle, slow) {
    if (!this.on) return; const g = this.g, P = g.player, A = this.A;
    if (slow) { this.sync(); this.stream(); this.discover(); }
    for (const k in this.built) { const b = this.built[k]; if (b.grp.visible) for (const f of b.anim) f(g.time); }
    if (this.piece) { if (g.mode === 'play' && !g.cine && !(A.busy && !g.battle && this.piece.t.kind !== 'gauntlet')) this.piece.update(dt); }
    if (idle && this.queue.length) { const f = this.queue.shift(); A.run(f); return; }
    for (const R of this.runs.values()) { if (R.dead) continue; this.tickRun(R, dt, idle && !A.busy && !this.piece, slow); if (A.busy) idle = false; }
    this.tickInvasion(dt, idle, slow);
  }
  stream() {
    const P = this.g.player.pos, tier = this.A.tier;
    let made = 0; for (const id in SITES4) { if (id[0] === 'q' || id[0] === 'u' || id[0] === 's' && !Object.values(DENS).some(d => d.site === id)) continue; const S = SITES4[id], d = d2(P, S[0], S[1]);
      if (!this.built[id] && d < 420 && (id[0] !== 'a' || this.A.s.done) && (d < 150 || !made++)) this.build(id);
      const b = this.built[id]; if (b) { b.grp.visible = d < 600; if (b.star) { const Q = INTERLUDES.find(q => q.steps.some(t => t.site === id)); b.star.visible = !Q || (this.s.inter[Q.id] || 0) < Q.steps.length; } } }
    for (const r in DENS) { const b = this.built[DENS[r].site]; if (b?.beam) b.beam.visible = this.denOpen(r) && !this.g.battle?.alpha?.raid; }
  }
  tickRun(R, dt, idle, slow) {
    const t = R.t, g = this.g, P = g.player, A = this.A, ready = idle && g.time > R.cool;
    const near = (x, z, r) => !P.mountFly && d2(P.pos, x, z) < r;
    for (const o of R.objs) if (o.userData.spin) o.userData.spin.rotation.y += dt * 1.5;
    switch (t.k) {
      case 'call': if (ready) A.run(async () => { g.audio.sfx('uiSelect'); await this.say(t.say); this.advance(t); }); break;
      case 'end4': if (ready) A.run(() => this.epilogue(t)); break;
      case 'choose': if (!t.who) { if (ready) A.run(async () => { await A.delay(4); await this.choose(R); }); break; }
      // falls through
      case 'fight': if (ready && R.n?.actor && near(R.n.pos.x, R.n.pos.z, t.k === 'fight' ? 11 : 6) && Math.abs(P.pos.y - R.n.pos.y) < 6) { if (t.k === 'fight' && !g.canFight()) break; R.cool = g.time + 6; if (t.k === 'fight') A.alert(R.n); else A.talkTo(R.n); } break;
      case 'raid': {
        if (ready && near(R.site[0], R.site[1], 40) && !R.st.in) { R.st.in = 1; g.ui.zoneBanner(cap(t.name.replace(/^the /, '')), `Hideout of the ${CULT}`); if (this.s.allies.jenny) { A.give({ items: { hyper: 3 } }); g.ui.toast('Officer Jenny sent supplies ahead.', { kind: 'info' }); } }
        if (ready && g.canFight()) for (const n of R.npcs) if (n.actor && !n.off && near(n.pos.x, n.pos.z, 9)) { R.cool = g.time + 5; A.alert(n); break; } break; }
      case 'piece': if (ready && near(R.site[0], R.site[1], 9)) { R.cool = g.time + 4; A.run(() => this.startPiece(R)); } break;
      case 'count': if (ready && (A.s.ev[t.ev] || 0) - R.st.base >= t.n) this.advance(t); break;
      case 'seek': for (const o of R.list) { if (o.done) continue; const d = d2(P.pos, o.x, o.z);
          if (slow && d < 130) { if (o.mon && !o.deco && g.x.need(o.mon)) { o.deco = new Creature(g, o.mon, makeMon(o.mon, 20), o.x, o.z); o.deco.deco = true; o.deco.sync(0); R.mons.push(o.deco); }
            if (o.guard && !o.c?.alive) { o.c = this.foe(o.guard, t.lv, o.x + 5, o.z + 3, { hp: 1.6, onDown: () => { R.st['g' + o.i] = 1; o.guard = null; o.c = null; g.ui.toast('The way is clear.', { kind: 'info' }); } }); if (o.c) R.mons.push(o.c); } }
          if (o.deco) { if (d > 180) { o.deco.remove(); o.deco = null; } else { if (d < 12) o.deco.faceTo(P.pos.x, P.pos.z, 4, dt); o.deco.actor.update(dt); } }
          if (o.c?.alive && d > 220 && o.c.state !== 'battle') { g.removeCreature(o.c); o.c = null; }
          if (!ready || P.mountFly) continue;
          if (o.guard) { if (o.c?.alive && d < 16) this.engage(o.c); continue; }
          if (d < 4.5) { this.found(R, o); break; } } break;
      case 'hunt': { const [x, z] = R.site, d = d2(P.pos, x, z); if (R.c && !R.c.alive) R.c = null;
        if (slow && d < 120 && !R.c && g.time > (R.next || 0)) { R.c = this.foe(t.waves[R.st.n], t.lv, x + 5, z + 4, { hp: t.waves.length > 2 ? 1.3 : 1.6, onDown: () => { R.c = null; R.st.n++; R.next = g.time + 1.5; if (R.st.n >= t.waves.length) this.advance(t); else g.ui.toast(`Another one approaches! (${R.st.n}/${t.waves.length})`, { kind: 'warn' }); } }); if (R.c) R.mons.push(R.c); }
        if (R.c && d > 220 && R.c.state !== 'battle') { g.removeCreature(R.c); R.c = null; }
        if (ready && R.c && (d < 18 || R.c.distTo(P.pos) < 14)) this.engage(R.c); break; }
    }
  }
  found(R, o) {
    const t = R.t, g = this.g; o.done = true; R.st.got[o.i] = 1; o.b.visible = false; const p = V(o.x, groundY(o.x, o.z) + 1.5, o.z);
    g.vfx.burst(p, 'gold', 40, { speed: 8, spr: SPR.star, stretch: 0, size: 0.6, life: 1 }); g.audio.sfx('caught', { volume: 0.5 });
    if (o.deco) { g.audio.cry(o.mon); o.deco.remove(); o.deco = null; g.see(o.mon); } else if (o.m) { if (!t.prop) o.m.visible = false; else if (o.m.userData.spin) o.m.userData.spin.visible = false; }
    g.giveExp(this.A.expFor(t.lv || t.q.lv || this.A.ch.lv) * 0.6, null);
    const fin = () => { if (Object.keys(R.st.got).length >= t.spots.length) this.advance(t); else { g.ui.toast(this.text(t), { kind: 'info' }); g.save(); } };
    if (t.clues?.[o.i]) this.A.run(async () => { await g.ui3.talk([{ who: 'Discovery', face: '', text: t.clues[o.i] }]); fin(); }); else fin();
  }

  // ------------------------------------------------------------ scripted wild foes
  foe(id, lv, x, z, o = {}) {
    id = o.raw ? id : this.form(id, lv); if (!modelReady(id)) { loadModel(id).catch(() => {}); return null; }
    [x, z] = this.A.freeNear(x, z); const T = this.A.TUNE, c = this.g.x.make(id, x, z, { level: Math.round(lv + this.A.diff.lv * 0.5), shiny: false, ground: true, scale: o.scale || 1.15 });
    c.guard = 'x4'; c.scripted = true; c.x4down = o.onDown || (() => {}); c.tune = { out: T.wildOut * (o.out || 1.1), hit: T.allyOut / (o.hp || 1.5) }; c.aura = 'red'; c.actor.setGlow(0xff2040, 0.7);
    c.sp = { ...c.sp, temper: 'bold', behavior: 'guard' }; c.noCatch = true; c.noCatchMsg = `${c.sp.name} is too frenzied to catch!`; c.graceT = 1e9; return c;
  }
  engage(c) { const g = this.g; if (!c?.alive || c.mon.hp <= 0 || g.battle || g.held || !g.canFight() || g.player.mountFly || g.time < (c.again || 0)) return; c.again = g.time + 3; c.aware = true; c.actor.u.uFade.value = 1; g.startBattle(c, true); }
  mend(f) { for (const m of this.g.party) { if (m.hp <= 0 && this.g.nuz) continue; m.hp = Math.min(m.maxHp, m.hp + Math.ceil(m.maxHp * f)); } }

  // ------------------------------------------------------------ trainers
  team(ids, lv, o = {}) {
    let l = ids.map(sp4); const al = this.s.allies;
    if (((o.grunt && al.rook) || (o.cmd && al.sable)) && l.length > 1 && !(o.duo && l.length < 3)) l = l.slice(1);
    const team = this.A.team(l, Math.round(lv)); if (o.duo && team.length < 2) team.push(makeMon(team[0].id, team[0].level)); return team;
  }
  // Kai keeps pace with the player's team.
  kaiLevel(base = 0) { const l = this.g.party.map(m => m.level).sort((a, b) => b - a).slice(0, 3); const avg = l.reduce((a, b) => a + b, 0) / Math.max(1, l.length); return Math.round(clamp(Math.max(avg, base ? base - 2 : 0), 8, 80)); }
  kaiStar() { const st = this.A.s.starter; return COUNTER[st] || (TRIO[st] ? finalForm(sp4(TRIO[st])) : 'charizard'); }
  kaiTeam(id, lv, ally) {
    const R = RIVAL_FIGHTS[id] || RIVAL_FIGHTS.r4; let L4 = lv || this.kaiLevel(R.lv); if (!lv && !ally) L4 = Math.min(L4, R.lv + 6);
    const n = this.g.party.length, pool = ['luxray', 'staraptor', 'lucario', 'garchomp', 'gardevoir'];
    const size = clamp(ally ? clamp(n, 3, 4) : clamp(lv ? n : n - 1, Math.min(R.team.length, Math.max(2, n)), lv ? 6 : R.team.length + 1), 2, 6);
    const ids = [...pool.slice(0, size - 1), this.kaiStar()];
    if (ally) return ids.map(k => makeMon(formAt(k, L4), L4));
    // Kai already keeps pace, so harder settings add only half their usual level bonus on top.
    const D = this.A.diff.lv, over = !lv && D > 0 ? clamp(L4 - R.lv, 0, Math.ceil(D / 2)) : 0; return this.A.team(ids, L4 - over + (this.s.ch.kai === 'push' ? 1 : 0));
  }
  async duel(n, ids, lv, o = {}) {
    const A = this.A, g = this.g, team = o.mons || this.team(ids, lv, o); let duo = null;
    if (o.duo) { const kt = this.kaiTeam('r4', Math.max(this.kaiLevel(), Math.round(lv) - 1), true); await Promise.all(kt.map(m => loadModel(m.id).catch(() => {})));
      const P = g.player; this.dropNpc(this.kai); const [x, z] = A.freeNear(P.pos.x + 2.5, P.pos.z + 1); this.kai = this.tempNpc('kai', x, z, P.yaw); await loadModel(this.kai.key); this.kai.show(); this.kai.state = 'fight';
      duo = { name: RIVAL, team: kt, npc: this.kai, power: this.s.allies.kai ? 1.3 : 1 }; g.ui.toast(`${RIVAL} joins the fight!`, { kind: 'level', label: 'Double Battle' }); }
    const hp = (o.hp || 1) * (o.cmd ? TUNE4.cmdHp : o.grunt ? TUNE4.gruntHp : 1) * (duo ? TUNE4.duoHp : 1);
    await A.startTrainer(n, team, { x4: o, key: o.key || n.def.who || n.id, duo, hp, out: (o.out || 1) * (o.cmd ? TUNE4.cmdOut : 1), boss: !!(o.cmd || o.boss), music: this.music(o.music || (o.cmd ? 'cultBoss' : o.grunt ? 'cultBattle' : null)) || undefined, prize: o.cmd || o.boss ? 1.2 : 0.6 });
  }
  async won(T) { const o = T.x4; this.s.pend = null; this.dropNpc(this.kai); this.kai = null; if (o.win) await this.say(o.win, T.npc.def.who || T.npc.id); await o.onWin?.(T); }
  lost(T) { this.dropNpc(this.kai); this.kai = null; T.x4.onLose?.(T); }

  // ------------------------------------------------------------ conversation
  async talk(n) {
    const d = n.def, A = this.A, g = this.g;
    const R = d.run || [...this.runs.values()].find(R => R.n === n);
    if (R && !R.dead) return this.talkRun(R, n);
    if (d.gym) return this.talkGym(n, d.gym);
    if (d.id === 'guide') return this.talkLeague(n);
    const mine = Object.values(QUESTS4).filter(q => q.giver === d.id), open = mine.filter(q => this.taleOpen(q)), act = mine.filter(q => this.s.tales[q.id] && !this.s.tales[q.id].done);
    if (d.id === 'fuji') {
      if (!open.length) return this.say([act.length ? 'Follow the trail wherever it leads. The old powers reward patience.' : A.tier < 5 ? 'I keep the oldest records in Skyreach. Return when you have calmed a few more guardians, and I will share their secrets.' : 'You have walked every legend in my books. Remarkable.'], 'fuji');
      await this.say(['The old records stir again. Which legend will you pursue?'], 'fuji');
      const id = await g.ui3.list({ title: 'Legendary Hunts', sub: 'Track a legend across Skyreach and prove yourself to it.', items: open.map(q => ({ t: q.name, sub: `${SPECIES[sp4(q.hunt)].name} · ${regName(regAt(...this.loc(q.steps[2].at)))}`, right: `Lv. ${q.lv}`, icon: SPECIES[sp4(q.hunt)].icon, v: q.id })) });
      if (id) return this.offer(QUESTS4[id]); return;
    }
    if (open.length) return this.offer(open[0]);
    if (act.length) { this.s.track = act[0].id; return this.say([`Any luck? ${this.text(act[0].steps[this.s.tales[act[0].id].i])}. I’ve marked it for you.`], d.id); }
    return this.say([d.id === 'jenny' ? (this.s.ch.rook === 'jail' ? 'Thanks again for bringing in that cultist. Stay vigilant, citizen.' : 'Keep your eyes open for crimson robes out there.') : 'Thanks again for all your help!'], d.id);
  }
  async talkRun(R, n) {
    const t = R.t, A = this.A, g = this.g;
    if (t.k === 'talk') { await this.say(t.say, t.who); return this.advance(t); }
    if (t.k === 'choose') return this.choose(R);
    if (t.k === 'fight') { await this.say(t.say, t.who); return this.duel(n, t.team, t.lv, { key: t.key, cmd: t.cmd, grunt: t.grunt, duo: t.duo, boss: 1, hp: t.cmd || t.grunt ? 1 : 1.2, win: t.win, onWin: () => this.advance(t), onLose: () => R.cool = g.time + 8 }); }
    if (t.k === 'raid') {
      const o = n.def.o;
      if (o) { await this.say([pick(GRUNT_HI)], n.def.who); return this.duel(n, o.team, t.lv, { key: t.key + 'g' + o.i, grunt: 1, win: [pick(GRUNT_LOSE)], onLose: () => R.cool = g.time + 8, onWin: () => {
        R.st.n = (R.st.n || 0) + 1; o.m.userData.spin.visible = false; g.vfx.burst(V(o.x, o.m.position.y + 4, o.z), 'red', 60, { speed: 12, size: 0.7, life: 1 }); g.vfx.shockwave(o.m.position, 0.8); g.audio.sfx('explosion', { volume: 0.5 }); g.shake(0.5);
        this.dropNpc(n); o.n = null; R.npcs = R.npcs.filter(q => q !== n); R.cool = g.time + 2;
        // pylons may fall in any order; remember how many are left by compacting on reload
        if (R.st.n >= t.grunts.length) { R.n = R.person(t.cmd.who, ...R.cmdAt, { cmd: 1 }); g.vfx.pillar(V(R.n.pos.x, R.n.pos.y, R.n.pos.z), 'red', 3, 40, 1.2, 1.5); g.ui.toast(`The barrier falls! ${FOLK[t.cmd.who].name} steps forward.`, { kind: 'warn', label: 'Commander' }); } else g.ui.toast(`Pylon destroyed (${R.st.n}/${t.grunts.length})`, { kind: 'level', label: 'Raid' }); } }); }
      const C = t.cmd; await this.say(C.say, C.who);
      return this.duel(n, C.team, C.lv, { key: t.key, cmd: 1, duo: t.duo, win: C.win, onLose: () => R.cool = g.time + 8, onWin: () => { A.event('hideout'); A.give({ cash: 800 + C.lv * 40, items: { [C.lv > 25 ? 'hyper' : 'potion']: 3, [C.lv > 25 ? 'ultra' : 'great']: 5 } }); g.healAll(); this.advance(t); } });
    }
  }
  async choose(R) {
    const t = R.t, C = CHOICES[t.id], g = this.g; await this.say(t.say, t.who);
    const v = await g.ui3.talk([{ who: 'Decision', face: '', text: C.q, x4choice: t.id, choices: C.opts.map(o => ({ t: o.t, sub: o.sub, v: o.v })) }]);
    const o = C.opts.find(o => o.v === v) || C.opts[0]; this.decide(t.id, o.v);
    await this.say(o.then); if (o.give) this.A.give(o.give);
    if (o.ally) { g.audio.jingle('item'); g.ui.toast(`${ALLIES[o.ally].name}: ${ALLIES[o.ally].perk}`, { kind: 'level', label: 'New Ally', icon: `assets/img/npc/${FOLK[o.ally].model}.webp` }); }
    else g.ui.toast('Skyreach will remember that.', { kind: 'info', label: 'Choice made' });
    this.advance(t);
  }
  decide(id, v) { const o = CHOICES[id].opts.find(o => o.v === v); this.s.ch[id] = v; if (o.ally) this.s.allies[o.ally] = 1; if (id === 'fate') this.s.end = this.ending(); }
  lean() { let m = 0, p = 0; for (const id in this.s.ch) { const o = CHOICES[id]?.opts.find(o => o.v === this.s.ch[id]); if (o) { m += o.m || 0; p += o.p || 0; } } return { m, p }; }
  ending() { const { m, p } = this.lean(); return this.s.ch.fate === 'claim' ? 'crown' : m > p ? 'dawn' : 'warden'; }
  react(n) { const l = REACT.filter(([c]) => this.test(c)); if (!l.length) return null; const end = l.find(([c]) => c.startsWith('end=')); return (end && n.i % 2 ? end : l[(n.i + this.A.s.ch) % l.length])[1]; }

  // ------------------------------------------------------------ starters
  starterLines(list) {
    const out = []; for (const l of list) { if (typeof l === 'string' && l.includes('Choose a second from these three')) { out.push('You shouldn’t face this with only one partner. Trainers from every region have sent partners for you to choose from.'); continue; }
      if (l.act === 'starter') { out.push({ ...l, choices: [...l.choices, { t: 'Meet more partners…', sub: `${STARTERS.length - 3} more Pokémon from other regions`, v: 'more', icon: SPECIES.chikorita.icon }] }); continue; } out.push(l); } return out;
  }
  async pickStarter() {
    const items = STARTERS.filter(([id]) => SPECIES[id]).map(([id, d]) => { const s = SPECIES[id]; return { v: id, t: s.name, sub: d, icon: s.icon, art: s.art, types: s.types, color: TYPE_COLORS[s.types[0]], line: `Evolves into ${SPECIES[finalForm(id)].name}` }; });
    items[items.findIndex(i => i.v === 'eevee')].line = 'Can evolve eight different ways';
    const v = await this.g.ui3.grid({ title: 'Choose your partner', sub: `${RIVAL} will pick a partner strong against yours.`, items, kind: 'starter' }); this.A.act('starter', v || 'bulbasaur');
  }

  // ------------------------------------------------------------ set pieces
  async startPiece(R) {
    const t = R.t, g = this.g, A = this.A;
    if (['escort', 'defend', 'gauntlet'].includes(t.kind) && !g.canFight()) return A.warn('Heal your team first.');
    if (!R.tries) { if (t.x4 === 'side' || t.say) { const go = await g.ui3.talk([...this.lines(t.say), { who: t.title, face: '', text: t.text + '. Ready?', choices: [{ t: 'Begin', v: 1 }, { t: 'Not yet', v: 0, cancel: 1 }] }]); if (!go) { R.cool = g.time + 10; return; } } }
    const p = new PIECES[t.kind](this, R); try { await p.load?.(); } catch (e) { console.warn(e); return this.advance(t); }
    if (R.dead) return; if (g.player.mountFly) g.player.dismount(true);
    const [x, z] = R.site; for (const c of [...g.creatures]) if (!c.sp.boss && !c.alpha && !c.guard && c.distTo({ x, z }) < 80) g.removeCreature(c);
    if (t.route) { const r = new Route(t.route), a = r.at(0); g.player.place(a.x, a.z, a.yaw); g.cam.yaw = a.yaw + Math.PI; g.snapCam = true; A.safe = [a.x, a.z]; }
    R.mark.visible = false; this.piece = p; p.start(); g.audio.jingle('item'); g.ui.zoneBanner(t.title, t.text);
  }
  pieceEnd(p, ok, msg) {
    if (this.piece !== p) return; const R = p.R, g = this.g; this.piece = null; p.clear(); g.ui3.setEvent(null);
    if (ok) { this.A.event('piece'); g.audio.jingle('victory'); this.later(async () => { await this.A.delay(0.8); await this.say(R.t.end); if (R.t.lv) g.healAll(); this.advance(R.t); }); R.cool = 1e12; return; }
    R.tries = (R.tries || 0) + 1; R.cool = g.time + 3; R.mark.visible = true; (this.fails ||= []).push(R.t.kind);
    this.later(async () => { const again = await g.ui3.talk([{ who: R.t.title, face: '', text: `${msg} Try again?`, choices: [{ t: 'Try again', v: 1 }, { t: 'Later', v: 0, cancel: 1 }] }]);
      if (again && !R.dead) { const [x, z] = R.site; if (d2(g.player.pos, x, z) > 30) { await g.ui.fade(1, 250); g.player.clearMount(); g.player.place(x, z); this.A.safe = [x, z]; g.snapCam = true; g.ui.fade(0, 300); } if (R.t.lv) this.mend(1); await this.startPiece(R); } });
  }

  // ------------------------------------------------------------ bosses
  bossDef(id) {
    if (BOSSES4[id]) return { p2: `${SPECIES[id].name} grows fiercer!`, p3: `${SPECIES[id].name} unleashes its full power!`, ...BOSSES4[id] };
    const s = SPECIES[id], ty = s.types[0], M = { fire: 'tide', water: 'tide', ground: 'tide', rock: 'shield', steel: 'shield', fighting: 'shield', dragon: 'shield', dark: 'storm', electric: 'storm', flying: 'storm', ice: 'storm', bug: 'storm', grass: 'storm' };
    const haz = s.moves.find(m => MOVES[m]?.kind === 'strike') || s.moves.find(m => MOVES[m]?.power) || 'hyperBeam';
    return { title: s.genus || 'Legendary Pokémon', pal: ty === 'dark' ? 'red' : ty, glow: PAL[ty][1], size: clamp(3.5 + (s.height || 2) * 1.2, 4.5, 8), hover: s.air || s.types.includes('flying') || s.types.includes('ghost') ? 1.5 : 0, haz, style: ['ring', 'line', 'pillar', 'orb'][s.dex % 4], mech: M[ty] || 'judge', p2: `${s.name} grows fiercer!`, p3: `${s.name} unleashes its full power!` };
  }
  boss(id, at, lv, o = {}) {
    id = sp4(id); const [x, z, ry] = this.loc(at), top = at === 'summit', D = this.bossDef(id);
    const B = { ...D, id, x, z, y: top ? L.summit.y + 0.06 : Math.max(0, getHeight(x, z)), r: top ? 32 : o.hunt ? 17 : 20, trig: top ? 26 : 14, c: null, entry: ry, x4: true, lv, big4: top, ...o, music: this.music(o.music || (D.music === 'final' || id === 'lugia' || id === 'zamazenta' ? 'legend' : 'alpha')) };
    if (o.title) B.title = o.title; this.g.x.alphas.push(B); return B;
  }
  dropBoss(B) { const X = this.g.x; if (B.c && this.g.battle?.enemy !== B.c && B.c.mon.hp > 0) X.drop(B); B.gone = true; const i = X.alphas.indexOf(B); if (i >= 0) X.alphas.splice(i, 1); }
  bossLevel(B) { const o = this.A.diff.lv, up = B.raid || !this.A.s.done ? 0 : clamp(this.A.topLevel() - 2 - B.lv, 0, 8); return Math.round(clamp(B.lv + Math.max(up, o), 5, 85) + (o < 0 ? o : 0)); }
  tune(c) {
    const B = c.alpha, T = this.A.TUNE; if (B?.x4) { c.tune = B.raid ? { in: T.bossIn * TUNE4.raidIn * (1 + clamp((45 - B.lv) / 25, 0, 0.8)), out: T.bossOut * TUNE4.raidOut } : { in: T.bossIn * (B.hunt ? TUNE4.huntIn : TUNE4.bossIn) * (c.id === 'arceus' ? 0.85 : 1), out: T.bossOut * TUNE4.bossOut }; return; }
    if (c.id === 'eternatus' && B && this.s.allies.morwen) c.tune = { ...c.tune, out: c.tune.out * 0.85 };
    if (c.id === 'zygarde' && B && this.s.ch.heart === 'shatter') c.tune = { ...c.tune, out: c.tune.out * 0.9 };
  }
  challenge(R) {
    const B = R.boss, t = R.t, g = this.g; if (this.A.busy || this.piece) return;
    if (!g.canFight()) return g.x.startAlpha(B);
    if (R.told || !t.pre) return g.x.startAlpha(B);
    this.A.run(async () => { R.told = 1; g.audio.cry(B.id); await this.say(t.pre); }).then(() => { if (!R.dead) g.x.startAlpha(B); });
  }
  bossMon(c) { const B = c.alpha; this.lastBoss = B; const m = makeMon(c.id, Math.min(c.mon.level, B.raid ? Math.max(20, Math.min(60, this.A.topLevel())) : 65)); return m; }
  onBoss(id, mon) {
    const B = this.lastBoss, g = this.g, A = this.A, s = this.s; this.lastBoss = null; if (B.coop) return g.coop.fights.bossPrize(B, mon); const had = !!g.dex[id]?.caught;
    s.beaten[id] = 1; A.event(B.raid ? 'raid' : 'boss4'); g.giveExp(A.expFor(B.lv) * (B.raid || B.hunt ? 6 : 9), null); g.healAll();
    if (B.raid) { s.dens[B.raid] = g.playTime; A.give({ cash: 3000 + B.lv * 100, items: { candy: 2, ultra: 5, ['st_' + pick(['fire', 'water', 'thunder', 'leaf', 'moon', 'sun', 'shiny'])]: 1 } }); this.dropBoss(B); for (const n of B.npcs || []) this.dropNpc(n); g.ui.toast(`${SPECIES[id].name} raid cleared!`, { kind: 'level', label: 'Raid Victory', icon: SPECIES[id].icon }); return had ? null : mon; }
    A.earn(3000 + B.lv * 80, true); const R = B.run; B.gone = true; const i = g.x.alphas.indexOf(B); if (i >= 0) g.x.alphas.splice(i, 1); R.boss = null;
    this.advance(R.t); if (R.t.post) { const nx = this.runs.get(this.main()?.key); if (nx) nx.cool = g.time + 4; this.later(async () => { await A.delay(3.5); await this.say(R.t.post); }); }
    return had ? null : mon;
  }
  legendOpen(id) { if (!this.A.s.done) return false; if (STORY_LEGENDS.has(id)) return false; return !this.g.x.alphas.some(a => a.id === id); }

  // ------------------------------------------------------------ gyms & league
  gymOpen(G) { return this.A.isOpen(G.reg) && (this.A.tier > 0 || this.A.s.st >= 4 || this.A.s.free); }
  get badges() { return GYMS.filter(G => this.s.badges[G.id]).length; }
  async talkGym(n, G) {
    const g = this.g, A = this.A, have = this.s.badges[G.id];
    if (!this.gymOpen(G)) return this.say(['The gym opens once you’ve found your footing. Come back after you’ve battled a few trainers.'], G.id);
    const lv = have ? clamp(A.topLevel(), G.lv + 5, 80) : Math.max(G.lv, Math.min(A.topLevel() - 3, G.lv + 15));
    const go = await this.ask(have ? 'Back for another match? I’ve been training too.' : `${G.hi[G.hi.length - 1]} (Lv. ${lv} ${cap(G.type)} team)`, G.id, [{ t: have ? 'Rematch' : `Challenge for the ${G.badge}`, v: 1 }, { t: 'Not now', v: 0, cancel: 1 }]);
    if (!go) return; if (!have && G.hi.length > 1) await this.say(G.hi.slice(0, -1), G.id);
    await this.duel(n, have ? [...G.team, G.team[0]].slice(0, 5) : G.team, lv, { key: 'gym' + G.id, boss: 1, hp: TUNE4.gymHp, out: TUNE4.gymOut, music: 'gym', win: [G.win], onWin: async () => {
      if (have) { A.give({ cash: 3000, items: { candy: 1 } }); return; }
      this.s.badges[G.id] = 1; A.event('badge'); g.audio.jingle('item'); g.healAll(); A.give({ cash: 2000 + G.lv * 100, items: { candy: 1, ultra: 3 } });
      g.ui3.chapterCard(`Badge ${this.badges} of ${GYMS.length}`, G.badge, this.badges === GYMS.length ? 'The Skyreach League now awaits you' : `Awarded by ${G.name}`); } });
  }
  async talkLeague(n) {
    const g = this.g, A = this.A, left = GYMS.filter(G => !this.s.badges[G.id]);
    if (left.length) return this.say([`Welcome to the Skyreach League! Only trainers holding all ${GYMS.length} badges may enter. You have ${this.badges}.`, `Still needed: ${left.map(G => `${G.badge} (${G.name}, ${regName(G.reg)})`).join(', ')}.`], 'guide');
    if (!await this.ask(this.s.champ ? 'Welcome back, Champion! Care to defend your title?' : `All ${GYMS.length} badges! Four masters wait inside, one after another, with no rest between rounds. Will you enter?`, 'guide', [{ t: 'Enter the League', v: 1 }, { t: 'Not yet', v: 0, cancel: 1 }])) return;
    if (!g.canFight()) return this.say(['Please heal your team first.'], 'guide');
    g.healAll(); this.league = { i: 0, up: this.s.champ ? 5 : 0 }; await Promise.all(LEAGUE.map(l => loadModel('../npc/' + l.model).catch(() => {}))); await this.leagueRound();
  }
  async leagueRound() {
    const Lg = this.league, g = this.g, E = LEAGUE[Lg.i], [x, z, ry] = SITES4.league; this.dropNpc(Lg.n);
    g.player.place(x + Math.sin(ry) * 6, z + Math.cos(ry) * 6, ry + Math.PI); g.cam.yaw = ry; g.snapCam = true;
    const n = Lg.n = this.tempNpc(E.id, x - Math.sin(ry) * 6, z - Math.cos(ry) * 6, ry); g.ui.zoneBanner(Lg.i === 3 ? 'Championship Match' : `League Round ${Lg.i + 1}`, E.name);
    await this.A.delay(1); await this.say([E.hi], E.id);
    const lv = Math.max(E.lv, Math.min(this.A.topLevel() - 4 + Lg.i, E.lv + 10)) + Lg.up;
    await this.duel(n, E.team, lv, { key: 'league', boss: 1, hp: TUNE4.leagueHp * (Lg.i === 3 ? 1.2 : 1), music: Lg.i === 3 ? 'league' : 'gym', win: [E.win], onLose: () => { this.dropNpc(n); this.league = null; },
      onWin: async () => { Lg.i++; if (Lg.i < LEAGUE.length) { if (this.A.diff.dmg <= 1) this.mend(0.3); return this.leagueRound(); }
        this.dropNpc(n); this.league = null; const first = !this.s.champ; this.s.champ++; this.A.event('league'); g.healAll(); g.audio.music(this.music('credits'), { fade: 1 }); this.A.music = 'credits';
        await g.ui3.summary({ kind: 'champ', kick: 'Hall of Fame', title: 'League Champion', text: first ? 'You have conquered every gym and defeated the masters of the Skyreach League. Your team enters the Hall of Fame.' : `Title defended. League victories: ${this.s.champ}.`, stats: [['Badges', `${this.badges}/${GYMS.length}`], ['Difficulty', this.A.diff.name], ['Trainers beaten', String(Object.keys(this.A.s.beaten).length)]], html: this.teamHtml(), buttons: [{ t: 'Continue', v: 1 }] });
        this.A.music = null; this.A.give(first ? { cash: 50000, items: { master: 1, candy: 5 } } : { cash: 15000, items: { candy: 3 } }); } });
  }
  teamHtml() { return `<div class="fallen team">${this.g.party.map(m => `<figure><img src="${SPECIES[m.id].icon}" alt=""><b>${esc(m.name)}</b><small>Lv. ${m.level}</small></figure>`).join('')}</div>`; }

  // ------------------------------------------------------------ quests
  taleOpen(q) { return !this.s.tales[q.id] && (this.A.tier >= q.ch || this.A.s.free) && this.A.isOpen(PLACES[q.at].reg) && (q.ch > 0 || this.A.tier > 0 || this.A.s.st >= 4 || this.A.s.free); }
  async offer(q) {
    await this.say(q.ask, q.giver);
    if (!await this.ask(`${q.name} · ${q.steps.length} parts · Lv. ${q.lv} · ${money(q.reward.cash)}${q.reward.mon ? ' and a gift Pokémon' : ''}`, q.giver, [{ t: 'I’ll take it on', v: 1 }, { t: 'Not now', v: 0, cancel: 1 }])) return;
    this.accept(q.id);
  }
  accept(id) { const q = QUESTS4[id]; this.s.tales[id] = { i: 0 }; this.s.track = id; this.g.audio.sfx('levelUp'); this.g.ui.toast(q.name, { kind: 'level', label: q.hunt ? 'Legendary Hunt' : 'New Quest' }); this.sync(); this.A.subT = 0; this.g.save(); }
  finishTale(q) {
    const g = this.g; this.s.tales[q.id].done = 1; if (this.s.track === q.id) this.s.track = Object.keys(this.s.tales).find(k => !this.s.tales[k].done) || null;
    g.audio.jingle('item'); g.ui.toast(q.name, { kind: 'level', label: 'Quest Complete' }); this.A.give({ cash: q.reward.cash, items: q.reward.items }); g.giveExp(this.A.expFor(q.lv) * 4, null); this.A.event(q.hunt ? 'hunt' : 'tale');
    if (q.reward.mon) { const m = makeMon(sp4(q.reward.mon), Math.max(10, q.lv - 3)); m.gift = 1; const nw = g.addMon(m); g.x.onJoin(m); g.after(1, () => g.ui.catchBanner(m, nw)); }
  }
  track(id) { this.s.track = this.s.track === id ? null : id; this.A.subT = 0; }

  // ------------------------------------------------------------ raid dens
  denOpen(r) { const D = DENS[r]; if (!D || !this.A.isOpen(r) || (this.A.tier < D.ch && !this.A.s.free)) return false; const t = this.s.dens[r]; return t === undefined || this.g.playTime - t > 600; }
  denBoss(r) { if (this.forceRaid && r === 'valley') return this.forceRaid; const l = DENS[r].pool.map(sp4).filter(id => !this.g.x.alphas.some(a => a.id === id && !a.raid)); const fresh = l.filter(id => !this.g.dex[id]?.caught); const p = fresh.length ? fresh : l; return p[(Math.floor(this.g.playTime / 900) + r.length) % p.length]; }
  denLevel() { return Math.round(clamp(this.A.topLevel() + 3, 20, 80)); }
  nearDen() { const P = this.g.player.pos; for (const r in DENS) { const S = SITES4[DENS[r].site]; if (d2(P, S[0], S[1]) < 8 && this.built[DENS[r].site]) return r; } return null; }
  async enterDen(r) {
    const g = this.g, A = this.A; if (!this.denOpen(r)) return g.ui3.talk([{ who: 'Raid Den', face: '', text: A.tier < DENS[r].ch && !A.s.free ? `The den lies dormant. Its power will wake in Chapter ${DENS[r].ch + 1}.` : 'The crystals are dim. Something new will gather here in a few minutes.' }]);
    const id = this.denBoss(r), lv = this.denLevel(); if (!id) return;
    const go = await g.ui3.talk([{ who: 'Raid Den', face: SPECIES[id].icon, text: `A colossal ${SPECIES[id].name} (Lv. ${lv}) stirs inside. Three allies will fight beside you. You have ${TUNE4.raidTime / 60} minutes to bring it down.`, choices: [{ t: 'Start the raid', v: 1 }, { t: 'Leave', v: 0, cancel: 1 }] }]);
    if (!go) return; if (!g.canFight()) return A.warn('Heal your team first.');
    await this.startRaid(r, id, lv);
  }
  async startRaid(r, id, lv) {
    const g = this.g, A = this.A, squad = [{ name: RIVAL, mon: makeMon(formAt(this.kaiStar(), lv), lv - 2) }];
    const friends = Object.keys(this.s.allies).filter(k => ALLIES[k].team.length).map(k => [ALLIES[k].name, FOLK[k].model, ALLIES[k].team[0]]);
    const pool = [...friends, ...RAID_ALLIES.slice().sort(() => rand() - 0.5)];
    const crew = pool.slice(0, 2); for (const [name, , m] of crew) squad.push({ name, mon: makeMon(formAt(sp4(m), lv + 10), lv - 2) });
    await Promise.all([id, ...squad.map(s => s.mon.id)].map(k => loadModel(k)));
    const B = this.boss(id, DENS[r].site, lv, { raid: r, mech: 'raid', r: 20, title: 'Raid Boss', music: 'raid', size: 9, duo: { raid: true, squad, limit: TUNE4.raidTime * (A.diff.dmg < 1 ? 1.3 : 1), power: 0.55 } });
    B.npcs = [['rival', 0], ...crew.map((c, i) => [c[1], i + 1])].map(([m, i]) => { const a = B.entry + (i - 1) * 0.5; const n = this.tempNpc(m, B.x + Math.sin(a) * 22, B.z + Math.cos(a) * 22, a + Math.PI, { name: i ? crew[i - 1][0] : RIVAL }); n.state = 'fight'; return n; });
    for (const c of [...g.creatures]) if (!c.sp.boss && !c.alpha && !c.guard && c.distTo(B) < 50) g.removeCreature(c);
    g.x.spawnAlpha(B); B.c.noCatch = true; B.c.noCatchMsg = 'Defeat the raid boss to earn a catch!'; this.raid = B;
    setTimeout(() => g.x.startAlpha(B), 0);
  }
  battleEnd(b, why) {
    const B = b.alpha; if (B?.raid && why !== 'win' && why !== 'caught') { this.dropBoss(B); for (const n of B.npcs) this.dropNpc(n); this.raid = null; if (B.duo.timeout) this.g.ui.toast('The raid failed. Regroup and try again!', { kind: 'warn' }); }
    if (B?.run && why === 'flee') B.cool = this.g.time + 8;
    if (why === 'flee' && this.piece && b.enemy.x4down && !this.g.canFight()) this.piece.onLost();
  }

  // ------------------------------------------------------------ giant invasions
  startInvasion(id) {
    const g = this.g, P = g.player.pos, reg = regAt(P.x, P.z); const spots = g.x.w4.layout().filter(s => { const d = d2(P, s.x, s.z); return d > 70 && d < 170 && regAt(s.x, s.z) === reg && !this.A.locked(s.x, s.z) && !this.A.sealedArena(s.x, s.z) && getHeight(s.x, s.z) > 0.5; });
    const any = spots.length ? spots : g.x.w4.layout().filter(s => d2(P, s.x, s.z) > 40 && d2(P, s.x, s.z) < 260 && !this.A.locked(s.x, s.z)); if (!any.length) return null;
    const s = pick(any); id = sp4(id || pick(GIANTS[reg])); const lv = Math.round(clamp(this.A.topLevel() + 2, 12, 80));
    const b = P4.beacon(0xff7020, 160); b.scale.set(3, 1, 3); b.position.set(s.x, groundY(s.x, s.z), s.z); g.world.fxScene.add(b);
    this.inv = { id, lv, x: s.x, z: s.z, reg, left: 300, c: null, b }; loadModel(id).catch(() => this.endInvasion());
    g.audio.sfx('bossRoar', { volume: 0.5 }); g.shake(0.3); g.ui.zoneBanner('Giant Invasion!', `A colossal ${SPECIES[id].name} has appeared nearby`); g.ui.toast(`Giant ${SPECIES[id].name} (Lv. ${lv}) spotted ${Math.round(d2(P, s.x, s.z))} m away!`, { kind: 'warn', label: 'Invasion', icon: SPECIES[id].icon }); this.A.subT = 0;
    return this.inv;
  }
  endInvasion() { const I = this.inv; if (!I) return; this.inv = null; I.b.removeFromParent(); if (I.c?.alive && I.c.mon.hp > 0 && this.g.battle?.enemy !== I.c) this.g.removeCreature(I.c); this.evT = rr(300, 480); this.A.subT = 0; }
  tickInvasion(dt, idle, slow) {
    const g = this.g, A = this.A, I = this.inv;
    if (!I) { if (this.noEvents || this.piece || this.league || !idle || A.tier < 1 || g.player.mountWater || Math.hypot(g.player.pos.x - L.summit.x, g.player.pos.z - L.summit.z) < 150) return; if ((this.evT -= dt) <= 0) { this.evT = 60; this.startInvasion(); } return; }
    const fighting = I.c && g.battle?.enemy === I.c; if (!fighting) I.left -= dt;
    if (I.c && !I.c.alive) return this.endInvasion();
    if (I.left <= 0) { g.ui.toast(`The giant ${SPECIES[I.id].name} wandered off.`, { kind: 'info' }); return this.endInvasion(); }
    const d = d2(g.player.pos, I.x, I.z);
    if (!I.c && d < 260 && modelReady(I.id)) { const M = MODELS[I.id].size, h = Math.max(M.y, Math.max(M.x, M.z) * 0.6) * SPECIES[I.id].scale;
      const c = I.c = this.foe(I.id, I.lv, I.x, I.z, { raw: 1, hp: TUNE4.giantHp, out: TUNE4.giantOut, scale: clamp(7 / h, 1.5, 6), onDown: c => this.giantDown(c) });
      c.radius = Math.min(c.radius, 3.5); c.fxScale = 1.8; c.tune.pace = 1.1; c.music = this.music('alpha'); c.actor.setGlow(0xff6020, 0.6); c.aura = 'fire'; c.giant = true;
      c.script = (c, dt) => { c.speedNow = 0; const q = c.distTo(g.player.pos); if (q < 40) c.faceTo(g.player.pos.x, g.player.pos.z, 2, dt); c.play(q < 30 ? 'battle' : 'idle'); c.sync(dt); }; }
    if (I.c) { I.b.visible = !fighting && d > 30; if (idle && I.c.distTo(g.player.pos) < 14 + I.c.radius) this.engage(I.c); }
  }
  giantDown(c) {
    const g = this.g, A = this.A, I = this.inv; A.event('giant'); g.giveExp(A.expFor(c.mon.level) * 3, null);
    A.give({ cash: 800 + c.mon.level * 40, items: { candy: 1, [c.mon.level > 25 ? 'ultra' : 'great']: 5, [pick(['stardust', 'pearl', 'feather'])]: 1 } });
    if (!g.nuz && !g.dex[c.id]?.caught) { const m = makeMon(c.id, c.mon.level); g.addMon(m); g.x.onJoin(m); g.after(1.2, () => g.ui.catchBanner(m, true)); }
    g.ui.toast(`You toppled the giant ${SPECIES[c.id].name}!`, { kind: 'level', label: 'Invasion Repelled', icon: SPECIES[c.id].icon }); if (I) { I.c = null; this.endInvasion(); }
  }

  // ------------------------------------------------------------ interaction
  interact() {
    const g = this.g, r = this.nearDen(); if (r && !this.piece) return { label: this.denOpen(r) ? `Enter raid den (${SPECIES[this.denBoss(r)]?.name})` : 'Inspect raid den', fn: () => this.A.run(() => this.enterDen(r)) };
    return null;
  }
  label(n) { const d = n.def; if (d.gym) return `Challenge ${n.name}`; if (d.run && d.run.t.k !== 'talk' && d.run.t.k !== 'choose') return `Confront ${n.name}`; return 'Talk to ' + n.name; }
  canTalk(n) { return !n.ctl && !(n.def.tmp && !n.def.run); }
  markFor(n, d) {
    const R = n.def.run || [...this.runs.values()].find(R => R.n === n); if (R) return [R.t.x4 === 'side' ? 'side' : 'main', '!'];
    if (d > 45) return null; const f = n.def; if (f.gym) return !this.s.badges[f.gym.id] && this.gymOpen(f.gym) ? ['foe', 'GYM'] : null;
    if (f.id === 'guide') return this.badges === GYMS.length && !this.s.champ ? ['main', '!'] : null;
    return Object.values(QUESTS4).some(q => q.giver === f.id && this.taleOpen(q)) ? ['side', '!'] : null;
  }
  travelTo(id) { const b = this.s.towns[id] && this.build(id); return b ? this.A.freeNear(b.arrive[0], b.arrive[1]) : null; }
  discover() { const g = this.g, P = g.player; if (P.mountFly) return; for (const T of TOWNS) if (!this.s.towns[T.id] && d2(P.pos, T.x, T.z) < 34) { this.s.towns[T.id] = 1; g.audio.sfx('levelUp', { volume: 0.4 }); g.ui.zoneBanner(T.name, T.sub); g.ui.toast(`Discovered ${T.name} · fast travel unlocked`, { kind: 'dex' }); g.giveExp(this.A.expFor(T.lv), null); } }
  musicHere() {
    if (this.piece?.music) return this.music(this.piece.music); const P = this.g.player.pos;
    for (const R of this.runs.values()) if (R.t.k === 'raid' && d2(P, R.site[0], R.site[1]) < 60) return this.music('cult');
    for (const T of TOWNS) if (d2(P, T.x, T.z) < 40) return 'village'; return null;
  }

  // ------------------------------------------------------------ endings
  endingDef() { return ENDINGS[this.s.end || (this.s.end = this.ending())]; }
  async endingCard() { const E = this.endingDef(), { m, p } = this.lean(), al = Object.keys(this.s.allies);
    await this.g.ui3.summary({ kind: 'end-' + this.s.end, kick: `Ending · ${E.name}`, title: E.title, text: E.caps[2][2] + '.', stats: [['Mercy', String(m)], ['Might', String(p)], ['Allies', String(al.length)], ['Badges', `${this.badges}/${GYMS.length}`], ['Endings', '1 of 3']],
      html: (al.length ? `<p class="al">Allies: ${al.map(a => esc(ALLIES[a].name)).join(', ')}</p>` : '') + this.teamHtml(), buttons: [{ t: 'Continue', v: 1 }] }); }
  async epilogue(t) {
    const g = this.g, A = this.A, P = g.player, S = L.summit, ids = ['lugia', 'zamazenta', 'arceus']; await A.delay(3); await Promise.all(ids.map(loadModel));
    g.recall(true); P.clearMount(); P.place(S.x, S.z + 14, Math.PI); const sky = g.world.sky; sky.time = 17.4; sky.setWeather('clear', true); sky.envT = -99; A.music = 'credits'; g.audio.music('credits', { fade: 2 });
    const ring = A.cutList = [[-16, 0, 8, 3], [16, 0, 5, 0], [0, -10, 11, 3]].map(([x, z, h, alt], i) => { const c = A.actor(ids[i], h, S.x + x, S.z + z); c.alt = alt; c.yaw = Math.atan2(-x, 14 - z); c.sync(0); return c; });
    await A.cutscene(12, (tt, dt, C) => { if (!C.a) { C.a = 1; g.ui.caption('The creator’s blessing', 'Skyreach is entrusted to its champion'); }
      if (tt > 6 && !C.b) { C.b = 1; g.ui.caption('A world made whole', 'Every legend now walks beside you'); ring.forEach(c => c.once('roar', { dur: 2.5 })); g.vfx.pillar(V(S.x, S.y, S.z - 10), 'gold', 8, 200, 3, 1); g.vfx.flashScreen(0.5, 0xfff0c0); }
      for (const c of ring) { c.sync(dt); c.actor.update(dt); } const a = -0.7 + tt * 0.11; g.cam.override = { pos: V(S.x + Math.sin(a) * 44, S.y + 6 + tt, S.z + Math.cos(a) * 44), look: V(S.x, S.y + 7, S.z - 4), fov: 58, k: 6 }; });
    await this.say([{ who: 'kai', text: 'Arceus. Actual Arceus. Nobody back home is going to believe this.' }, { who: 'fuji', text: '(Softly) The oldest story in my keeping has found its final page. Thank you, champion.' }]);
    A.music = null; this.advance(t); A.give({ items: { master: 1 } });
    await g.ui3.summary({ kind: 'champ', kick: 'Postgame Complete', title: 'Keeper of Skyreach', text: 'Lugia, Zamazenta and Arceus have judged you worthy. Legends now roam freely across the land.', stats: [['Ending', ENDINGS[this.s.end]?.name || '—'], ['Badges', `${this.badges}/${GYMS.length}`], ['Hunts', `${HUNTS.filter(h => this.s.tales[h.id]?.done).length}/${HUNTS.length}`], ['Pokédex', String(g.caughtCount)]], html: this.teamHtml(), buttons: [{ t: 'Keep exploring', v: 1 }] });
    g.save();
  }

  // ------------------------------------------------------------ presentation
  head() { const c = this.postCh; return c ? `Postgame ${this.s.post.c + 1} · ${c.title}` : null; }
  subs() { const out = [], tr = this.tracked(); if (tr) out.push(`${tr.q.name}: ${this.text(tr)}`); for (const id in this.s.tales) { const T = this.s.tales[id]; if (!T.done && id !== this.s.track && out.length < 2) out.push(this.text(QUESTS4[id].steps[T.i])); }
    if (this.inv) out.unshift(`Invasion: giant ${SPECIES[this.inv.id].name} (${Math.floor(this.inv.left / 60)}:${String(Math.floor(this.inv.left % 60)).padStart(2, '0')})`); return out; }
  marks(out) { const g = this.g, P = g.player.pos, put = (p, k, gl, label) => { if (!p) return; const d = d2(P, p.x, p.z); if (d < 8) return; const s = g.toScreen(V(p.x, groundY(p.x, p.z) + 4 + d * 0.04, p.z)); if (s.vis) out.push({ x: s.x, y: clamp(s.y, 90, innerHeight - 120), k, g: gl, t: (label ? label + ' · ' : '') + Math.round(d) + 'm' }); };
    const tr = this.tracked(); if (tr && !this.runs.get(tr.key)?.n?.actor) put(this.target(tr), 'side', '!'); if (this.inv) put(this.inv, 'alert', '!', 'Giant'); }
  compass(mk) { const o = [], tr = this.tracked(), p = tr && this.target(tr); if (p) o.push(mk(p, 'target')); if (this.inv) o.push(mk(this.inv, 'boss')); return o; }
  pois(uv) {
    const out = [], s = this.s, at = (id, o) => out.push({ ...uv({ x: SITES4[id][0], z: SITES4[id][1] }), found: true, ...o });
    for (const T of TOWNS) if (this.A.isOpen(T.reg)) at(T.id, { id: T.id, label: T.name, kind: 'camp', found: !!s.towns[T.id], travel: !!s.towns[T.id], desc: T.sub + '.' });
    for (const [k, R] of this.runs) { const p = this.target(R.t); if (R.t.x4 === 'side' && p) out.push({ ...uv(p), label: R.t.q.name, kind: 'side', found: true, desc: this.text(R.t) }); if (R.t.k === 'seek') for (const o of R.list) if (!o.done && o !== p) out.push({ ...uv(o), label: R.t.q.name, kind: R.t.x4 === 'side' ? 'side' : 'goal', minor: true, found: true, desc: this.text(R.t) }); }
    if (this.inv) out.push({ ...uv(this.inv), label: `Giant ${SPECIES[this.inv.id].name}`, kind: 'boss', found: true, desc: `A Lv. ${this.inv.lv} giant is on the rampage. Stop it before it leaves!` });
    for (const G of GYMS) if (this.A.isOpen(G.reg)) at('g_' + G.reg, { label: `${G.name}’s Gym`, kind: 'pin', found: true, minor: !!s.badges[G.id], desc: s.badges[G.id] ? `${G.badge} earned. Rematches available.` : `${cap(G.type)}-type gym · Lv. ${G.lv} · Win the ${G.badge}.` });
    at('league', { label: 'Skyreach League', kind: 'pin', desc: `Gather all ${GYMS.length} badges to challenge the League (${this.badges}/${GYMS.length}).` });
    for (const r in DENS) if (this.denOpen(r)) at(DENS[r].site, { label: 'Raid Den', kind: 'boss', minor: true, desc: `Team up against ${SPECIES[this.denBoss(r)]?.name}.` });
    for (const id in FOLK) { const q = Object.values(QUESTS4).find(q => q.giver === id && this.taleOpen(q)), n = this.A.byId[id]; if (q && n) out.push({ ...uv(n.pos), label: n.name, kind: 'side', minor: true, found: true, desc: q.hunt ? 'Offers legendary hunts.' : 'Has a request: ' + q.name }); }
    return out;
  }
  journal(J) {
    const s = this.s, c = this.postCh;
    if (c) J.story = { head: `Postgame · Chapter ${s.post.c + 1} of ${POST.length}`, title: c.title, text: c.intro, now: this.A.objective(), n: POST.length, at: s.post.c };
    else if (this.A.s.done) J.story = { ...J.story, title: 'Keeper of Skyreach', text: 'Arceus has blessed this world. Hunt the remaining legends, conquer the League, and raid the dens.' };
    const tales = Object.keys(s.tales).map(id => { const q = QUESTS4[id], T = s.tales[id]; return { id: 'tale_' + id, side: true, name: q.name, desc: T.done ? 'Completed' : `Part ${T.i + 1}: ${this.text(q.steps[T.i])}`, goal: q.steps.length, val: T.done ? q.steps.length : T.i, done: !!T.done, tracked: s.track === id, reward: q.reward.items || {} }; });
    J.sides = [...tales, ...J.sides];
    const badges = `<h3 class="pk-h3">Badges <em>${this.badges}/${GYMS.length}</em><small>${s.champ ? '★ League Champion' : 'Collect all seven to enter the League'}</small></h3><div class="pk-badges">${GYMS.map(G => `<div class="${s.badges[G.id] ? 'on' : ''}" style="--bc:${TYPE_COLORS[G.type]}" title="${esc(G.badge)} · ${esc(G.name)}"><i></i><b>${esc(G.badge.replace(' Badge', ''))}</b><small>${esc(G.name)}</small></div>`).join('')}</div>`;
    const al = Object.keys(s.allies), ch = Object.keys(s.ch);
    const fate = ch.length || s.end ? `<h3 class="pk-h3">Your Path <em>${ch.length}</em><small>${s.end ? 'Ending: ' + ENDINGS[s.end].name : esc(CULT)}</small></h3><div class="pk-path">${al.map(a => `<div class="ally"><img src="assets/img/npc/${FOLK[a].model}.webp" alt=""><span><b>${esc(ALLIES[a].name)}</b><small>${esc(ALLIES[a].perk)}</small></span></div>`).join('')}${ch.map(id => `<div class="ch"><span>${esc(CHOICES[id]?.opts.find(o => o.v === s.ch[id])?.t || '')}</span></div>`).join('')}</div>` : '';
    J.x4 = { top: J.x4?.top || '', mid: badges + fate, bottom: J.x4?.bottom || '' }; return J;
  }

  // ------------------------------------------------------------ jumps
  stage(J) {
    const s = this.A.s, x = this.init(s);
    for (const Q of INTERLUDES) { if (s.done || Q.ch < s.ch || (Q.ch === s.ch && (Q.st < s.st || (!J.inter && Q.st === s.st)))) { x.inter[Q.id] = 99; for (const t of Q.steps) if (t.k === 'choose') this.decide(t.id, CHOICES[t.id].opts[J.ending && J.ending !== 'dawn' ? (t.id === 'fate' && J.ending === 'warden' ? 0 : 1) : 0].v); } }
    if (J.inter) { const Q = INTERLUDES.find(q => q.id === J.inter); x.inter[Q.id] = J.i; x.seen[Q.id] = 1; if (J.skipTo) x.prog[Q.steps[J.i].key] = { n: Q.steps[J.i].grunts.length, in: 1 }; }
    if (J.ending) x.end = J.ending; if (s.done) x.end ||= 'dawn';
    if (J.post) { x.post = { c: J.post[0], s: J.post[1] }; x.seen[POST[J.post[0]].id] = 1; } else if (s.done) x.post = { c: POST.length, s: 0 };
    if (J.badges) for (const G of GYMS) x.badges[G.id] = 1;
    if (J.tale) { x.tales[J.tale] = { i: J.i }; x.track = J.tale; }
  }
  jumpSpot(J) {
    if (J.site) { const [x, z, ry] = SITES4[J.site], r = J.site[0] === 'w' ? 20 : J.site[0] === 'r' ? 11 : J.site === 'league' ? 24 : 9; return [x, z, x + Math.sin(ry) * r, z + Math.cos(ry) * r]; }
    const t = J.tale ? QUESTS4[J.tale].steps[J.i] : (J.inter || J.post) && this.main(); if (!t) return null; const w = this.where(t); if (!w) return null;
    const r = t.k === 'raid' ? 24 : t.k === 'boss4' ? 22 : t.k === 'piece' ? 13 : 9; let a = w[2] || 0; if (t.route) { const q = new Route(t.route).at(10); a = Math.atan2(w[0] - q.x, w[1] - q.z); }
    return [w[0], w[1], w[0] + Math.sin(a) * r, w[1] + Math.cos(a) * r];
  }
}
