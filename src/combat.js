// Deeper combat: perfect dodges and counters, team-up attacks, type-based fighting styles and trainer switching.
import * as THREE from 'three';
import { MOVES, effectiveness, SPECIES, makeMon } from './data.js';
import { clamp, rr, rand, lerp, easeOut } from './util.js';
import { beamFx, strikeFx, novaFx, sendOutFx } from './movefx.js';
import { Creature, groundY } from './creature.js';
import { modelReady, loadModel } from './models.js';
import { SPR, pal } from './vfx.js';
import { makeMech } from './bossmech.js';
import { DIFFS } from './difficulty.js';
import { healFx } from './movefx.js';
import { Doubles } from './doubles.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V();
const gp = p => V(p.x, groundY(p.x, p.z), p.z);

// ---------------------------------------------------------------- fighting styles
// near/far: preferred distance band. pace: multiplier on the pause between attacks. pref: favoured move kinds.
export const STYLES = {
  rush: { name: 'Rusher', desc: 'Charges in and attacks relentlessly', near: 2.5, far: 5, pace: 0.85, speed: 1.35, pref: ['dash', 'nova'] },
  brawl: { name: 'Brawler', desc: 'Chains quick combos up close', near: 2.5, far: 5.5, pace: 1.0, speed: 1.2, pref: ['dash'], combo: 0.4 },
  kite: { name: 'Mystic', desc: 'Keeps its distance and teleports away', near: 10, far: 17, pace: 1.05, speed: 0.9, pref: ['shot', 'beam', 'strike', 'volley'], blink: 5 },
  phase: { name: 'Phantom', desc: 'Melts into shadow and strikes from behind', near: 5, far: 11, pace: 1.05, speed: 1, blink: 6, behind: true },
  brace: { name: 'Bulwark', desc: 'Braces to shrug off hits', near: 4, far: 9, pace: 1.2, speed: 0.7, brace: 7 },
  skirmish: { name: 'Skirmisher', desc: 'Darts sideways to evade attacks', near: 6, far: 12, pace: 0.95, speed: 1.3, evade: 5 },
  swarm: { name: 'Swarmer', desc: 'Circles quickly with rapid jabs', near: 4, far: 8, pace: 0.75, speed: 1.25, orbit: 4.5 },
  ambush: { name: 'Ambusher', desc: 'Slips behind you for a sneak attack', near: 5, far: 10, pace: 1.05, speed: 1.2, pref: ['dash'], flank: 7 },
  root: { name: 'Grovekeeper', desc: 'Holds its ground and slowly regrows', near: 6, far: 12, pace: 1.15, speed: 0.7, regen: 0.008 },
  tide: { name: 'Tidecaller', desc: 'Fights at mid range and washes away ailments', near: 7, far: 13, pace: 1.0, speed: 1, pref: ['beam', 'shot', 'nova'], cleanse: 8 },
  hexer: { name: 'Venomist', desc: 'Keeps away and poisons its target', near: 8, far: 14, pace: 1.1, speed: 0.9, pref: ['shot', 'volley', 'strike'], ail: 'poison' },
  frost: { name: 'Frostbinder', desc: 'Chills foes to slow their moves', near: 7, far: 13, pace: 1.1, speed: 0.85, pref: ['beam', 'strike', 'nova'], chill: true },
  charm: { name: 'Charmer', desc: 'Softens blows and mends itself', near: 7, far: 13, pace: 1.1, speed: 0.9, mend: 0.15 },
  quake: { name: 'Earthshaker', desc: 'Sends shockwaves through the ground', near: 4, far: 9, pace: 1.2, speed: 0.8, pref: ['nova', 'strike', 'dash'], quake: 8 },
  fury: { name: 'Dragonheart', desc: 'Grows fiercer as it weakens', near: 5, far: 10, pace: 1.0, speed: 1.1, fury: true },
  steady: { name: 'All-rounder', desc: 'Fights with balanced tactics', near: 5, far: 11, pace: 1.0, speed: 1 },
};
export const TYPE_STYLE = { fire: 'rush', fighting: 'brawl', psychic: 'kite', ghost: 'phase', rock: 'brace', steel: 'brace', electric: 'skirmish', flying: 'skirmish', bug: 'swarm', dark: 'ambush', grass: 'root', water: 'tide', poison: 'hexer', ice: 'frost', fairy: 'charm', ground: 'quake', dragon: 'fury', normal: 'steady' };
export const styleOf = types => TYPE_STYLE[types[0] === 'normal' && types[1] ? types[1] : types[0]] || 'steady';

// ---------------------------------------------------------------- team-up attacks
const WORD = { normal: ['Star', 'Stampede'], fire: ['Blazing', 'Inferno'], water: ['Tidal', 'Deluge'], electric: ['Voltaic', 'Thunderclap'], grass: ['Verdant', 'Overgrowth'], ice: ['Glacial', 'Whiteout'], fighting: ['Valiant', 'Barrage'], poison: ['Venomous', 'Miasma'], ground: ['Seismic', 'Cataclysm'], flying: ['Tempest', 'Cyclone'], psychic: ['Astral', 'Mindbreak'], bug: ['Swarming', 'Onslaught'], rock: ['Titan', 'Avalanche'], ghost: ['Phantom', 'Requiem'], dragon: ['Draconic', 'Cataclysm'], dark: ['Midnight', 'Eclipse'], steel: ['Iron', 'Judgment'], fairy: ['Moonlit', 'Radiance'] };
const FINISH = { normal: 'judgment', fire: 'fireblast', water: 'vortex', electric: 'thunder', grass: 'vortex', ice: 'blizzard', fighting: 'eruption', poison: 'hex', ground: 'eruption', flying: 'tornado', psychic: 'psychic', bug: 'vortex', rock: 'rockfall', ghost: 'hex', dragon: 'meteor', dark: 'rend', steel: 'judgment', fairy: 'judgment' };
const BEAM = { fire: 'fire', water: 'water', electric: 'lightning', ice: 'ice', grass: 'solar', poison: 'venom', ghost: 'dark', dark: 'dark', dragon: 'dragon', psychic: 'psy', bug: 'buzz', rock: 'gem', fairy: 'gem', steel: 'steel' };
const AIL = { fire: 'burn', poison: 'poison', electric: 'para', ice: 'freeze' };
const SPECIAL = {
  'fire+water': ['Scalding Geyser', 'eruption', 'azure', 'burn'], 'electric+water': ['Maelstrom Storm', 'thunder', 'azure', 'para'], 'fire+grass': ['Wildfire Bloom', 'vortex', 'fire', 'burn'],
  'grass+water': ['Monsoon Garden', 'vortex', 'grass'], 'electric+fire': ['Plasma Supernova', 'judgment', 'magma', 'para'], 'fire+ice': ['Thermal Rupture', 'rend', 'gem'],
  'fire+flying': ['Firestorm', 'tornado', 'fire', 'burn'], 'flying+water': ['Hurricane Surge', 'tornado', 'water'], 'electric+flying': ['Thunderhead', 'tornado', 'electric', 'para'],
  'flying+ice': ['Polar Vortex', 'blizzard', 'ice', 'freeze'], 'ice+water': ['Frozen Tide', 'icicle', 'ice', 'freeze'], 'fire+ground': ['Magma Upheaval', 'eruption', 'magma', 'burn'],
  'fire+rock': ['Meteor Shower', 'meteor', 'magma'], 'dragon+fire': ['Dragonfall', 'meteor', 'fire'], 'ghost+psychic': ['Nightmare Rift', 'rend', 'mystic'], 'dark+ghost': ['Abyssal Eclipse', 'hex', 'ghost'],
  'fairy+psychic': ['Starlight Prism', 'judgment', 'aurora'], 'fairy+grass': ['Petal Paradise', 'vortex', 'bloom'], 'electric+steel': ['Railgun Overload', 'thunder', 'electric', 'para'],
  'fighting+steel': ['Colossus Impact', 'eruption', 'steel'], 'ground+rock': ['Continental Crush', 'rockfall', 'ground'], 'grass+poison': ['Blight Bloom', 'vortex', 'poison', 'poison'],
  'dragon+fairy': ['Aurora Ascension', 'judgment', 'aurora'], 'dark+fire': ['Hellfire', 'fireblast', 'red', 'burn'], 'electric+ice': ['Cryo Discharge', 'thunder', 'ice', 'para'],
  'bug+grass': ['Thorn Swarm', 'vortex', 'bug'], 'dark+fighting': ['Shadow Rush', 'rend', 'red'], 'dragon+electric': ['Storm Sovereign', 'thunder', 'dragon', 'para'],
};
export function comboFor(t1, t2) {
  const S = SPECIAL[[t1, t2].sort().join('+')];
  if (S) return { name: S[0], fx: S[1], pal: S[2], st: S[3] || null, types: [t1, t2], special: true };
  return { name: `${WORD[t1][0]} ${WORD[t2][1]}`, fx: FINISH[t2], pal: t2, st: AIL[t1] || AIL[t2] || null, types: [t1, t2], special: false };
}
// Pick the pair of types that makes the best combo.
export function comboOf(a, b) {
  let best = null, bs = -1;
  for (const t1 of a.types) for (const t2 of b.types) { const c = comboFor(t1, t2); const s = (c.special ? 2 : 0) + (t1 !== t2 ? 1 : 0); if (s > bs) { bs = s; best = c; } }
  return best;
}
// How well `m` matches up against `foe`.
export function matchup(m, foe) {
  let off = 0, def = 0;
  for (const id of m.moves) { const mv = MOVES[id]; if (mv?.power) off = Math.max(off, effectiveness(mv.type, foe.types) * (m.types.includes(mv.type) ? 1.2 : 1)); }
  for (const id of foe.moves) { const mv = MOVES[id]; if (mv?.power) def = Math.max(def, effectiveness(mv.type, m.types)); }
  return off - def * 0.9;
}

export class Combat {
  constructor(b) {
    this.b = b; this.g = b.g; this.threats = []; this.counterT = 0; this.counterHit = 0; this.perfects = 0; this.teamups = 0;
    this.trainer = b.enemy.trainer || null; this.switchCd = 6; this.switches = 0; this.stats = {};
    if (this.g.bond === undefined) this.g.bond = 0;
    this.D = this.g.story ? this.g.adv.diff : DIFFS.medium; this.pace = this.D.pace; this.ease = this.D.relief ? this.g.adv.relief(b) : 1;
    if (this.trainer && this.D.smart) this.switchCd = 4;
    this.setEnemy(b.enemy);
    if (b.big) this.mech = makeMech(b, this);
    const D4 = this.trainer?.duo || b.alpha?.duo; if (D4) this.dbl = new Doubles(this, D4);
  }
  note(k) { this.stats[k] = (this.stats[k] || 0) + 1; }
  setEnemy(e) {
    this.styleId = styleOf(e.mon.types); this.style = STYLES[this.styleId];
    this.sT = rr(2.5, 4); this.braceT = 0; this.comboQ = false; this.mended = false; this.raged = false; this.evT = 0; this.baseMul = e.dmgMul;
    if (e.tune) { e.dmgMul = this.baseMul = e.tune.out; }
  }
  onAlly(a) { const e = this.b.enemy; if (this.D.smart && this.trainer && this.lastAlly && this.lastAlly !== a.mon) this.switchCd = Math.min(this.switchCd, 1.5); this.lastAlly = a.mon; if (e.tune?.in) { a.dmgMul = e.tune.in * clamp(Math.pow(a.mon.level / e.mon.level, 1.5), 0.4, 1.5); e.dmgMul = e.tune.out * clamp(1 + (e.mon.level - a.mon.level) * 0.04, 0.8, 1.5); } else if (!this.b.big) a.dmgMul *= (e.tune?.hit || 1) * clamp(1 + (a.mon.level - e.mon.level) * 0.035, 0.6, 1.5); if (!this.b.big) e.dmgMul = this.baseMul * clamp(1 + (e.mon.level - a.mon.level) * 0.035, 0.6, 1.5); }

  // ------------------------------------------------------------ threats & perfect dodge
  threat(delay, at, r) { this.threats.push({ t: this.b.t + delay, at: at ? at.clone() : null, r }); }
  incoming(win = 0.5) {
    const b = this.b, a = b.ally; if (!a) return false;
    for (const th of this.threats) { const dt = th.t - b.t; if (dt > -0.05 && dt < win && (!th.at || a.distTo(th.at) < th.r + a.radius + 1)) return true; }
    for (const p of b.projectiles) if (p.att.side !== 'ally' && !p.passed) { const d = p.pos.distanceTo(a.center) - a.radius; if (d / Math.max(1, p.vel.length()) < win) return true; }
    return false;
  }
  onDodge() { this.dodgeAt = this.b.t; if (this.incoming(this.D.dodge)) this.perfect(); }
  perfect() {
    const b = this.b, g = this.g, a = b.ally; if (!a || b.t - (this.lastPerfect ?? -9) < 1.2) return;
    this.lastPerfect = b.t; this.perfects++; this.counterT = 3; this.threats.length = 0;
    a.cds = [0, 0, 0, 0]; a.invuln = Math.max(a.invuln, 0.9); a.dodgeCd = 0.3;
    g.slowmo(0.9, 0.25); g.vfx.flashScreen(0.25, 0x9fe8ff); g.vfx.shockwave(a.center, 0.8); g.vfx.ringFx(gp(a.pos), 'azure', 7, 0.6, 2.5); g.vfx.burst(a.center, 'azure', 30, { speed: 10, spr: SPR.star, stretch: 0, size: 0.5 });
    g.popup(a, 'Perfect!', 'perfect'); g.audio.sfx('caught', { volume: 0.5, rate: 1.4 }); g.ui.say('Perfect dodge! Attack now to counter!', 1.4);
    this.charge(0.15); g.adv?.event('perfect');
  }
  onUse(att, def, m, wind, travel) {
    const b = this.b; if (att.dbl && att.dbl !== this.pack) return;
    if (att.side === 'ally') {
      if (this.counterT <= 0 && this.counterLanded) this.counterHit = 0; // the bonus belongs to the countering move alone
      if (this.counterT > 0) { this.counterT = 0; this.counterHit = 2.6; this.counterLanded = false; this.g.popup(att, 'Counter!', 'perfect'); this.g.vfx.shellFx(att.center, 'azure', 0.5, 3, 0.4, 2); this.note('counter'); this.g.adv?.event('counter'); }
      if (!b.big && this.style.evade && this.sT <= 0 && def.busy <= 0 && !this.g.passive && m.power) this.evade(def, att);
      if (!b.big && this.style.brace && this.sT <= 0 && def.busy <= 0 && !this.g.passive && m.power >= 60) this.brace(def);
      return;
    }
    if (att !== b.enemy && !(this.pack && att.dbl === this.pack)) return;
    const S = b.big ? 1.7 : clamp(att.fxScale, 0.85, 1.5);
    if (m.kind === 'dash') this.threat(wind + travel, null, 0);
    else if (m.kind === 'beam') this.threat(wind + 0.12, null, 0);
    else if (m.kind === 'strike') this.threat(wind + 0.6, def.pos, 3.6 * S);
    else if (m.kind === 'nova' && m.power) this.threat(wind + 0.15, att.pos, m.range * Math.max(1, S * 0.8));
  }
  onEvaded(def) { if (def.side === 'ally' && this.dodgeAt !== undefined && this.b.t - this.dodgeAt < this.D.dodge * 0.8) this.perfect(); }

  // ------------------------------------------------------------ damage shaping
  mod(att, def, m, dmg, frac) {
    if (dmg <= 0) return dmg; const b = this.b;
    if (this.pack) { if (att.dbl || def.dbl) return this.pack.mod(att, def, m, dmg); if (att.side !== 'ally') dmg *= this.pack.share; }
    if (att.dbl || def.dbl) { if (att.dbl) this.dbl.stats[att.side === 'ally' ? 'mateHits' : 'foeHits']++; let q = att.side === 'ally' ? (def === b.enemy && this.mech ? this.mech.taken(m) : 1) : def.dbl ? 1 : this.D.dmg * this.ease; return Math.max(1, Math.round(dmg * q)); }
    let k = att.side === 'ally' ? 1 / (this.D.tough * this.ease) : (b.big && this.D.boss || this.D.dmg) * this.ease;
    if (att.side === 'ally') {
      if (this.counterHit > 0 && !m.team) { k *= 1.8; this.counterLanded = true; }
      if (this.braceT > 0 && def === b.enemy && !m.team) { k *= 0.4; if (b.t - (this.braceMsg || -9) > 1) { this.braceMsg = b.t; this.g.popup(def, 'Braced', 'immune'); } }
      if (this.mech) k *= this.mech.taken(m);
    } else if (this.mech) k *= this.mech.dealt(m);
    return Math.max(1, Math.round(dmg * k));
  }
  onHit(att, def, m, dmg, frac) {
    if (this.pack && dmg > 0) this.pack.splash(att, def, m, frac);
    if (dmg <= 0 || att.dbl || def.dbl) return; const b = this.b;
    if (att.side === 'ally') { if (!m.team) this.charge(0.05 * frac); }
    else {
      this.charge(0.02 * frac);
      if (!b.big && att === b.enemy) {
        if (this.style.ail && rand() < 0.3 * frac) b.inflict(def, this.style.ail);
        if (this.style.chill) { for (let i = 0; i < 4; i++) def.cds[i] += 0.8 * frac; this.note('chill'); }
      }
    }
  }
  charge(v) { if (this.partner()) this.g.bond = Math.min(1, (this.g.bond || 0) + v); }
  partner() {
    const g = this.g, a = this.b.ally; if (!a) return null; let best = null, bs = -1e9;
    for (const m of g.party) { if (m === a.mon || m.hp <= 0) continue; const s = matchup(m, this.b.enemy.mon) + m.level * 0.05; if (s > bs) { bs = s; best = m; } }
    return best;
  }

  // ------------------------------------------------------------ team-up
  teamUp() {
    const b = this.b, g = this.g, a = b.ally, e = b.enemy;
    if (!a || b.over || a.mon.hp <= 0 || e.mon.hp <= 0 || e.state === 'caught' || this.duo) return false;
    const pm = this.partner();
    if (!pm) { g.ui.toast('You need a second healthy Pokémon for a team-up attack', { kind: 'info' }); return false; }
    if ((g.bond || 0) < 1) { g.ui.toast('Keep fighting to charge the team-up meter', { kind: 'info' }); return false; }
    if (!modelReady(pm.id)) { loadModel(pm.id).then(() => { if (g.battle === b) this.teamUp(); }); return true; }
    g.bond = 0; this.teamups++;
    const C = this.lastCombo = comboOf(a.mon, pm);
    const dir = V(e.pos.x - a.pos.x, 0, e.pos.z - a.pos.z).normalize(); const side = V(-dir.z, 0, dir.x);
    const at = a.pos.clone().addScaledVector(side, 3.5);
    const d = this.duo = new Creature(g, pm.id, { ...pm }, at.x, at.z); g.fitAlly(d); d.side = 'ally'; d.yaw = Math.atan2(dir.x, dir.z); d.sync(0); d.play('battle', 0);
    const fx = g.vfx, [t1, t2] = C.types, S = b.big ? 1.8 : 1.3;
    sendOutFx(fx, d.pos, 1.2); g.audio.sfx('sendOut'); g.audio.cry(pm.id); g.audio.sfx('charge');
    g.ui.banner3?.(C.name, `${a.mon.name} & ${pm.name}`, t1, t2); g.ui.say(`${a.mon.name} and ${pm.name} unleash ${C.name}!`, 2.2);
    g.slowmo(0.5, 0.4); a.busy = 2.4; a.invuln = 2.8; a.lunge = null; b.queue = null; e.busy = Math.max(e.busy, 2.2); b.cleanup();
    for (const [c, t] of [[a, t1], [d, t2]]) { fx.charge(o => c.centerV(o), t, 0.8, 1.6); fx.pillar(gp(c.pos), t, 1.6, 14, 1.0, 1.6); fx.ringFx(gp(c.pos), t, 6, 0.8, 2); c.once('roar', { dur: 0.8 }); }
    const live = () => !b.over && b.enemy === e && e.alive && e.mon.hp > 0 && e.state !== 'caught' && a.alive;
    const best = effectiveness(t1, e.mon.types) >= effectiveness(t2, e.mon.types) ? t1 : t2;
    const mv = { id: 'teamup', name: C.name, type: effectiveness(best, e.mon.types) ? best : ['normal', 'dragon', 'fighting', 'ghost'].find(t => effectiveness(t, e.mon.types)) || 'fire', power: 120, kind: 'strike', fx: C.fx, pal: C.pal, range: 12, team: true, crit: 0.0001 };
    const hit = f => { if (live()) b.damage(a, e, mv, f * (b.big ? 3.2 : 2.6) * (C.special ? 1.15 : 1)); };
    g.after(0.8, () => {
      if (!live()) return; g.audio.sfx(t1 === 'bug' ? 'normal' : t1); g.shake(0.5);
      for (const [c, t] of [[a, t1], [d, t2]]) { c.play('beam', 0.1); beamFx(fx, { id: 'teamup', type: t, fx: BEAM[t] || 'hyper', pal: t, power: 120 }, o => c.muzzle(o), o => e.centerV(o), 1.0, S); }
      for (let i = 0; i < 4; i++) g.after(0.15 + i * 0.2, () => hit(0.1));
    });
    g.after(1.2, () => { if (!live()) return; strikeFx(fx, mv, e.pos.clone(), 0.6, S * 1.2, f => hit(f * 0.6)); });
    g.after(1.8, () => {
      if (!live()) return; const p = gp(e.pos); g.audio.sfx(t2 === 'bug' ? 'normal' : t2); g.audio.sfx('explosion', { volume: 0.6 }); g.impactFrame(); g.shake(0.9); fx.shockwave(e.center, 1.4); fx.flashScreen(0.3, pal(C.pal)[2]);
      fx.ringFx(p, t1, 14, 0.8, 2.5); fx.ringFx(p, t2, 10, 0.7, 2.5, 0.12); fx.shellFx(e.center, C.pal, 1, 9, 0.6, 1.6);
      for (const t of [t1, t2]) fx.burst(e.center, t, 40, { speed: 16, size: 0.6, life: 0.9, spr: { grass: SPR.leaf, ice: SPR.flake, fire: SPR.flame, poison: SPR.bubble, fairy: SPR.heart, water: SPR.drop, rock: SPR.shard, ghost: SPR.wisp }[t] ?? SPR.star, stretch: 0 });
      if (C.st && g.statusOn) b.inflict(e, C.st);
      if ([t1, t2].some(t => t === 'grass' || t === 'fairy')) { const h = Math.min(a.mon.maxHp - a.mon.hp, Math.round(a.mon.maxHp * 0.2)); if (h > 0) { a.mon.hp += h; g.popup(a, '+' + h, 'heal'); } }
    });
    g.after(2.8, () => this.dropDuo());
    g.adv?.event('teamup');
    return true;
  }
  dropDuo() { if (!this.duo) return; this.g.vfx.burst(this.duo.center, 'red', 16, { speed: 5 }); this.duo.remove(); this.duo = null; }

  // ------------------------------------------------------------ enemy styles
  blink(e, x, z, pk) {
    const fx = this.g.vfx; fx.burst(e.center, pk, 26, { speed: 6, spr: SPR.star, stretch: 0, size: 0.5 }); fx.glow(e.center, pk, 4, 0.35);
    if (pk === 'ghost') fx.smoke(e.center, 8, { color: 0x2a1040, size: 2, a: 0.7 });
    e.pos.x = x; e.pos.z = z; e.knock = null; e.sync(0); fx.ringFx(gp(e.pos), pk, 3.5, 0.5, 2); fx.burst(e.center, pk, 20, { speed: 5, spr: SPR.star, stretch: 0, size: 0.4 });
    this.g.audio.sfx(pk === 'ghost' ? 'ghost' : 'psychic', { volume: 0.35 }); this.note('blink');
  }
  evade(e, a) {
    this.sT = this.style.evade * rr(0.8, 1.3); _a.set(e.pos.x - a.pos.x, 0, e.pos.z - a.pos.z).normalize(); const s = rand() < 0.5 ? 1 : -1;
    e.dodgeV = V(-_a.z * s, 0, _a.x * s).multiplyScalar(16); e.dodgeT = 0.3; e.invuln = 0.75; e.busy = 0.35;
    this.g.vfx.trail(o => e.centerV(o), e.mon.types[0], 0.45, e.height * 0.4, 2); this.note('evade');
  }
  brace(e) {
    this.sT = this.style.brace * rr(0.9, 1.3); this.braceT = 2.6; e.busy = Math.max(e.busy, 0.6);
    const pk = e.mon.types.includes('steel') ? 'steel' : 'rock', fx = this.g.vfx;
    fx.spikes(gp(e.pos), pk, 8, e.radius + 1.2, Math.max(1, e.height * 0.6), { dur: 2.6, glowK: 0.8 }); fx.shellFx(e.center, pk, e.height, e.height * 1.1, 0.6, 1.5);
    this.g.popup(e, 'Brace!', 'dodge'); this.g.ui.say(`${e.mon.name} is bracing itself!`, 1.4); this.note('brace');
  }
  ai(dt, tgt) {
    const b = this.b, g = this.g, e = b.enemy, S = this.style;
    this.sT -= dt;
    const frac = e.mon.hp / e.mon.maxHp;
    if (S.regen && frac < 1 && !g.passive) { e._rg = (e._rg || 0) + e.mon.maxHp * S.regen * dt; if (e._rg > e.mon.maxHp * 0.03) { const h = Math.round(e._rg); e._rg = 0; e.mon.hp = Math.min(e.mon.maxHp, e.mon.hp + h); g.vfx.burst(e.center, 'grass', 12, { speed: 3, up: 3, spr: SPR.leaf, stretch: 0, size: 0.4 }); this.note('regen'); } }
    if (S.fury && !this.raged && frac < 0.5) { this.raged = true; e.dmgMul *= 1.25; e.actor.setGlow(0x7a5cff, 0.8); g.vfx.ringFx(gp(e.pos), 'dragon', 7, 0.7, 2); g.ui.say(`${e.mon.name} is flying into a rage!`, 1.6); this.note('fury'); }
    if (S.mend && !this.mended && frac < 0.4) { this.mended = true; const h = Math.round(e.mon.maxHp * S.mend); e.mon.hp += h; g.popup(e, '+' + h, 'heal'); g.vfx.burst(e.center, 'fairy', 24, { speed: 5, spr: SPR.heart, stretch: 0, size: 0.5 }); this.note('mend'); }
    if (S.cleanse && e.status && this.sT <= 0 && e.status !== 'freeze') { this.sT = S.cleanse; b.cure(e); g.vfx.ringFx(gp(e.pos), 'water', 5, 0.6, 2); g.popup(e, 'Cleansed', 'heal'); this.note('cleanse'); }
    if (e.busy > 0 || e.dodgeT > 0) return;
    const d = e.distTo(tgt.pos) - e.radius * 0.5;
    const dx = (e.pos.x - tgt.pos.x) / Math.max(0.01, e.distTo(tgt.pos)), dz = (e.pos.z - tgt.pos.z) / Math.max(0.01, e.distTo(tgt.pos));
    if (!g.passive && this.sT <= 0) {
      if (S.blink && (d < S.near - 2 || S.behind)) {
        this.sT = S.blink * rr(0.8, 1.3); const ang = S.behind ? Math.atan2(-dx, -dz) + rr(-0.6, 0.6) : Math.atan2(dx, dz) + rr(0.8, 1.6) * (rand() < 0.5 ? 1 : -1); const R = S.behind ? 4.5 + e.radius : 14;
        this.blink(e, tgt.pos.x + Math.sin(ang) * R, tgt.pos.z + Math.cos(ang) * R, S.behind ? 'ghost' : 'psychic'); e.yaw = Math.atan2(tgt.pos.x - e.pos.x, tgt.pos.z - e.pos.z); e.busy = 0.5; b.aiT = Math.min(b.aiT, 0.4); return;
      }
      if (S.flank && d < 16) {
        this.sT = S.flank; const to = V(tgt.pos.x - dx * (4 + e.radius) - dz * 3, 0, tgt.pos.z - dz * (4 + e.radius) + dx * 3);
        e.lunge = { from: e.pos.clone(), to, t: 0, d: 0.35 }; e.busy = 0.45; g.vfx.trail(o => e.centerV(o), 'dark', 0.5, e.height * 0.4, 2); b.aiT = 0.2; this.note('flank'); return;
      }
      if (S.quake && d < 14) {
        this.sT = S.quake; const p = gp(tgt.pos), mv = MOVES.earthPower; e.busy = 1.2; e.once('attack', { dur: 1.2 }); g.vfx.telegraph(p, 3.5, 1.2); this.threat(1.2, p, 3.5); this.note('quake');
        g.after(1.2, () => { if (b.over || b.enemy !== e || e.state === 'caught' || e.mon.hp <= 0) return; g.vfx.spikes(p, 'ground', 7, 2.8, 3, { dur: 1.1 }); g.vfx.smoke(p, 8, { ring: true, speed: 6, size: 2 }); g.audio.sfx('ground', { volume: 0.5 }); g.shake(0.3); if (b.ally && b.ally.distTo(p) < 3.5 + b.ally.radius) b.damage(e, b.ally, mv, 0.6); });
        return;
      }
      if (S.brace && this.sT < -3) { this.brace(e); return; }
    }
    b.aiT -= e.status === 'para' ? dt * 0.6 : dt;
    const opts = e.mon.moves.map((id, i) => [MOVES[id], i]).filter(([m, i]) => e.cds[i] <= 0);
    if (b.aiT <= 0 && opts.length && !g.passive) {
      const inR = opts.filter(([m]) => b.inRange(e, tgt, m));
      if (inR.length) {
        const sc = ([m]) => m.power * (effectiveness(m.type, tgt.mon.types) + 0.2) * (this.trainer && this.D.smart ? rr(0.85, 1.15) : rr(0.6, 1.4)) * (S.pref?.includes(m.kind) ? 1.6 : 1);
        const pick = inR.map(o => [sc(o), o[1]]).sort((x, y) => y[0] - x[0])[0][1];
        b.use(e, tgt, pick);
        b.aiT = rr(1.6, 2.8) * S.pace * (this.raged ? 0.75 : 1) * (e.tune?.pace || 1);
        if (S.combo && !this.comboQ && rand() < S.combo) { this.comboQ = true; b.aiT = 0.15; this.note('combo'); } else this.comboQ = false;
        return;
      }
      e.moveTo(tgt.pos.x, tgt.pos.z, e.sp.speed * S.speed, dt); e.loco(); return;
    }
    if (d > S.far) { e.moveTo(tgt.pos.x, tgt.pos.z, e.sp.speed * S.speed, dt); e.loco(); if (this.styleId === 'rush' && rand() < 0.3) g.vfx.P(g.vfx.add, e.pos, { oy: 0.5, vy: 2, c0: pal('fire')[2], c1: pal('fire')[0], k: 3, s0: 0.7, s1: 0, life: 0.5, spr: SPR.flame, rot: 0 }); }
    else if (d < S.near && !e.sp.water) { const sp = 3.5 * S.speed; e.pos.x += dx * sp * dt; e.pos.z += dz * sp * dt; e.play('walk'); }
    else if ((S.orbit || b.strafeT > 1.5) && !e.sp.water) { const sp = S.orbit || 1.8; e.pos.x += -dz * b.strafe * sp * dt; e.pos.z += dx * b.strafe * sp * dt; e.play(S.orbit ? 'run' : 'walk', 0.25, 0.8); }
    else e.play('battle');
  }

  // ------------------------------------------------------------ trainers
  nextFoe() {
    const T = this.trainer, a = this.b.ally?.mon || this.g.party[this.g.lead]; const left = T.team.filter(m => m.hp > 0 && m !== this.b.enemy.mon && m !== this.dbl?.foe?.mon);
    if (!left.length) return null; return left.sort((x, y) => matchup(y, a) - matchup(x, a))[0];
  }
  swapFoe(m) {
    const b = this.b, g = this.g, old = b.enemy; const x = old.pos.x, z = old.pos.z;
    b.cleanup(); this.threats.length = 0; g.removeCreature(old);
    const c = new Creature(g, m.id, m, x, z); c.trainer = this.trainer; c.tune = old.tune; c.noCatch = true; g.creatures.push(c);
    c.state = 'battle'; c.aware = true; c.cds = [0.5, 1, 2, 3]; c.busy = 1.0; c.dmgMul = 0.7;
    if (b.ally) c.yaw = Math.atan2(b.ally.pos.x - x, b.ally.pos.z - z); c.sync(0);
    b.enemy = c; b.over = false; b.aiT = 1.2; b.queue = null; this.setEnemy(c); if (b.ally) { const cd = b.ally.cds, busy = b.ally.busy; b.setAlly(b.ally); b.ally.cds = cd; b.ally.busy = busy; }
    sendOutFx(g.vfx, c.pos, clamp(c.height / 1.5, 0.8, 1.6)); g.audio.sfx('sendOut'); g.audio.cry(c.id);
    g.ui.say(`${this.trainer.name} sent out ${m.name}!`, 1.8); this.trainer.onSend?.(c);
  }
  // returns true when the trainer has another Pokémon to send out
  foeDown() {
    if (this.pack) return this.pack.foeDown();
    if (!this.trainer) return false; const b = this.b, g = this.g, e = b.enemy; const m = this.nextFoe();
    if (!m && this.dbl?.reserve()) { g.adv?.trainerKO(e); g.after(1.2, () => { if (g.battle !== b) return; const q = this.dbl.take(); if (!q) return; this.swapFoe(q.m); b.enemy.pos.x = q.p[0]; b.enemy.pos.z = q.p[1]; b.enemy.sync(0); g.ui.say(`${q.m.name} turns to face you!`, 1.6); }); return true; }
    if (!m) return false;
    g.adv?.trainerKO(e); loadModel(m.id);
    g.after(1.5, () => { if (g.battle !== b) return; const go = () => { if (g.battle === b) this.swapFoe(m); }; if (modelReady(m.id)) go(); else loadModel(m.id).then(go); });
    return true;
  }
  maybeSwitch(dt) {
    const T = this.trainer, b = this.b, a = b.ally, e = b.enemy; if (!T || !a || a.mon.hp <= 0 || this.duo) return;
    const sm = this.D.smart;
    if (T.pots > 0 && e.mon.hp > 0 && e.mon.hp < e.mon.maxHp * 0.35 && e.busy <= 0 && !this.g.passive && b.t > (this.potAt || 0)) {
      T.pots--; this.potAt = b.t + 10; const h = Math.round(e.mon.maxHp * this.D.heal); e.mon.hp = Math.min(e.mon.maxHp, e.mon.hp + h); e.busy = 1.2; b.cure(e);
      healFx(this.g.vfx, e.pos); this.g.popup(e, '+' + h, 'heal'); this.g.audio.sfx('heal'); this.g.ui.say(`${T.name} used a Potion on ${e.mon.name}!`, 2); T.npc?.anim('order', { dur: 1 }); this.note('potion'); return; }
    this.switchCd -= dt; if (this.switchCd > 0 || e.busy > 0 || this.switches >= (T.maxSwitch ?? 1) || e.mon.hp < e.mon.maxHp * (sm ? 0.3 : 0.4)) return;
    this.switchCd = sm ? 2 : 3; const cur = matchup(e.mon, a.mon); if (cur > (sm ? 0.6 : 0.3)) return;
    const m = this.nextFoe(); if (!m || m.hp < m.maxHp * 0.4 || matchup(m, a.mon) < cur + (sm > 1 ? 0.7 : sm ? 0.9 : 1.2) || !modelReady(m.id)) return;
    this.switches++; this.switchCd = sm ? 10 : 14; this.g.vfx.burst(e.center, 'red', 20, { speed: 5 }); this.g.audio.sfx('recall'); this.swapFoe(m);
    this.g.ui.say(`${T.name} withdrew ${e.mon.name} and sent out ${m.name} to counter you!`, 2.2); this.note('switch');
  }

  update(dt) {
    const b = this.b;
    this.counterT = Math.max(0, this.counterT - dt); this.counterHit -= dt; this.braceT -= dt;
    if (this.threats.length) this.threats = this.threats.filter(t => t.t > b.t - 0.3);
    if (this.duo) { this.duo.faceTo(b.enemy.pos.x, b.enemy.pos.z, 8, dt); this.duo.sync(dt); this.duo.actor.update(dt); }
    if (this.dbl) { this.dbl.update(dt); if (this.g.battle !== b) return; }
    if (this.pack) this.pack.update(dt);
    if (b.over || b.enemy.state === 'caught') return;
    this.maybeSwitch(dt);
    this.mech?.update(dt);
  }
  extra() { const n = this.g.itemsLeft?.(); const a = n !== undefined && n !== Infinity ? `Healing left: ${n}/${this.D.items}` : '', t = this.g.story ? this.g.adv.nuz.fightTag(this.b.enemy) : ''; const s = a && t ? a + ' · ' + t : a || t; return this.dbl ? (s ? s + ' · ' : '') + this.dbl.hud() : s; }
  end() { this.dropDuo(); this.dbl?.end(); this.pack?.end(); this.mech?.end(); this.threats.length = 0; }
}
