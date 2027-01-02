import { levelCost, CAMPAIGN_CAP } from './experience.js';
import odds from './move-odds.json';
import { statLine, natureNames, baseFriendship, speciesDefaults } from './training.js';
import dex from './dexdata.json';
import roster from './roster.json';
import roster3 from './roster3.json';
import EVOS3 from './evos.json';
import LEARN from './learnsets.json';
import roster4 from './roster4.json';
import EVOS4 from './evos4.json';
// The original evolutions stay first so they keep priority.
const EVOS_ALL = { ...EVOS3 }; for (const f in EVOS4) EVOS_ALL[f] = [...(EVOS3[f] || []), ...EVOS4[f].map(e => ({ ...e, x4: 1 }))];
const EVOS = { ...EVOS3 };
export { EVOS, LEARN, EVOS4 };
import SOURCES from './move-sources.json';

// Lab progression. Chapter rewards grant machine access, never automatic moves.
export function machinesFor(id, chapters) {
  return (SOURCES[id]?.machine || []).filter(k => {
    const power = MOVES[k].power;
    return chapters >= (power <= 60 ? 1 : power <= 80 ? 3 : power <= 100 ? 5 : 8);
  });
}
import { MOVES2, MOVE_EXTRA } from './moves2.js';

export const TYPE_COLORS = {
  normal: '#a8a77a', fire: '#ee8130', water: '#6390f0', electric: '#f7d02c', grass: '#7ac74c', ice: '#96d9d6',
  fighting: '#c22e28', poison: '#a33ea1', ground: '#e2bf65', flying: '#a98ff3', psychic: '#f95587', bug: '#a6b91a',
  rock: '#b6a136', ghost: '#735797', dragon: '#6f35fc', dark: '#705746', steel: '#b7b7ce', fairy: '#d685ad',
};

const CHART = {
  normal: { 0.5: 'rock steel', 0: 'ghost' },
  fire: { 2: 'grass ice bug steel', 0.5: 'fire water rock dragon' },
  water: { 2: 'fire ground rock', 0.5: 'water grass dragon' },
  electric: { 2: 'water flying', 0.5: 'electric grass dragon', 0: 'ground' },
  grass: { 2: 'water ground rock', 0.5: 'fire grass poison flying bug dragon steel' },
  ice: { 2: 'grass ground flying dragon', 0.5: 'fire water ice steel' },
  fighting: { 2: 'normal ice rock dark steel', 0.5: 'poison flying psychic bug fairy', 0: 'ghost' },
  poison: { 2: 'grass fairy', 0.5: 'poison ground rock ghost', 0: 'steel' },
  ground: { 2: 'fire electric poison rock steel', 0.5: 'grass bug', 0: 'flying' },
  flying: { 2: 'grass fighting bug', 0.5: 'electric rock steel' },
  psychic: { 2: 'fighting poison', 0.5: 'psychic steel', 0: 'dark' },
  bug: { 2: 'grass psychic dark', 0.5: 'fire fighting poison flying ghost steel fairy' },
  rock: { 2: 'fire ice flying bug', 0.5: 'fighting ground steel' },
  ghost: { 2: 'psychic ghost', 0.5: 'dark', 0: 'normal' },
  dragon: { 2: 'dragon', 0.5: 'steel', 0: 'fairy' },
  dark: { 2: 'psychic ghost', 0.5: 'fighting dark fairy' },
  steel: { 2: 'ice rock fairy', 0.5: 'fire water electric steel' },
  fairy: { 2: 'fighting dragon dark', 0.5: 'fire poison steel' },
};
export function effectiveness(atk, defTypes) {
  let m = 1; const row = CHART[atk] || {};
  for (const d of defTypes) for (const k in row) if (row[k].split(' ').includes(d)) m *= +k;
  return m;
}

// kind: dash (melee lunge), shot (projectile), beam (sustained), strike (from sky / targeted burst), nova (ring around self), volley (multi projectile)
const M = (name, type, power, cd, kind, fx, extra = {}) => ({ name, type, power, cd, kind, fx, range: { dash: 14, shot: 30, beam: 26, strike: 30, nova: 9, volley: 30 }[kind], ...extra });
export const MOVES = {
  thunderbolt: M('Thunderbolt', 'electric', 90, 3.2, 'beam', 'lightning'),
  quickAttack: M('Quick Attack', 'normal', 45, 1.2, 'dash', 'speed'),
  ironTail: M('Iron Tail', 'steel', 85, 3.5, 'dash', 'steel'),
  thunder: M('Thunder', 'electric', 120, 7, 'strike', 'thunder'),
  electroBall: M('Electro Ball', 'electric', 60, 1.6, 'shot', 'orb'),
  flamethrower: M('Flamethrower', 'fire', 90, 3.4, 'beam', 'fire'),
  ember: M('Ember', 'fire', 50, 1.3, 'volley', 'orb'),
  fireBlast: M('Fire Blast', 'fire', 125, 7.5, 'strike', 'fireblast'),
  flameWheel: M('Flame Wheel', 'fire', 65, 2.2, 'dash', 'fire'),
  flareBlitz: M('Flare Blitz', 'fire', 115, 6, 'dash', 'fire'),
  extremeSpeed: M('Extreme Speed', 'normal', 80, 3, 'dash', 'speed', { range: 22 }),
  airSlash: M('Air Slash', 'flying', 75, 2.4, 'volley', 'slash'),
  dragonClaw: M('Dragon Claw', 'dragon', 80, 2.8, 'dash', 'claw'),
  hydroPump: M('Hydro Pump', 'water', 110, 4.5, 'beam', 'water'),
  waterGun: M('Water Gun', 'water', 50, 1.3, 'beam', 'water', { small: true }),
  waterPulse: M('Water Pulse', 'water', 65, 2, 'shot', 'orb'),
  aquaTail: M('Aqua Tail', 'water', 85, 3.2, 'dash', 'water'),
  surf: M('Surf', 'water', 95, 5, 'nova', 'wave', { range: 12 }),
  iceBeam: M('Ice Beam', 'ice', 90, 3.6, 'beam', 'ice'),
  blizzard: M('Blizzard', 'ice', 115, 7, 'strike', 'blizzard'),
  razorLeaf: M('Razor Leaf', 'grass', 60, 1.6, 'volley', 'leaf'),
  vineWhip: M('Vine Whip', 'grass', 55, 1.4, 'dash', 'leaf'),
  solarBeam: M('Solar Beam', 'grass', 125, 7, 'beam', 'solar'),
  sludgeBomb: M('Sludge Bomb', 'poison', 90, 3.6, 'shot', 'orb'),
  tackle: M('Tackle', 'normal', 45, 1.2, 'dash', 'impact'),
  bodySlam: M('Body Slam', 'normal', 85, 3.2, 'dash', 'impact'),
  hyperBeam: M('Hyper Beam', 'normal', 140, 9, 'beam', 'hyper'),
  earthquake: M('Earthquake', 'ground', 100, 5.5, 'nova', 'quake', { range: 13 }),
  swift: M('Swift', 'normal', 60, 1.8, 'volley', 'star'),
  bite: M('Bite', 'dark', 60, 1.8, 'dash', 'claw'),
  crunch: M('Crunch', 'dark', 80, 3, 'dash', 'claw'),
  shadowBall: M('Shadow Ball', 'ghost', 85, 2.8, 'shot', 'orb'),
  darkPulse: M('Dark Pulse', 'dark', 80, 3.2, 'beam', 'dark'),
  nightShade: M('Night Shade', 'ghost', 70, 3, 'nova', 'pulse'),
  confusion: M('Confusion', 'psychic', 55, 1.5, 'shot', 'orb'),
  psychic: M('Psychic', 'psychic', 95, 4, 'strike', 'psychic'),
  auraSphere: M('Aura Sphere', 'fighting', 85, 2.6, 'shot', 'orb'),
  closeCombat: M('Close Combat', 'fighting', 115, 5.5, 'dash', 'fist'),
  flashCannon: M('Flash Cannon', 'steel', 85, 3.4, 'beam', 'steel'),
  meteorMash: M('Meteor Mash', 'steel', 90, 3.6, 'dash', 'steel'),
  dragonPulse: M('Dragon Pulse', 'dragon', 90, 3.4, 'beam', 'dragon'),
  dracoMeteor: M('Draco Meteor', 'dragon', 130, 8, 'strike', 'meteor'),
  dragonAscent: M('Dragon Ascent', 'flying', 120, 6, 'dash', 'ascent', { range: 40 }),
  hurricane: M('Hurricane', 'flying', 110, 6.5, 'strike', 'tornado'),
  stoneEdge: M('Stone Edge', 'rock', 100, 4.5, 'strike', 'rocks'),
  splash: M('Splash', 'normal', 0, 1.5, 'nova', 'splash', { range: 4 }),
  flail: M('Flail', 'normal', 40, 2, 'dash', 'impact'),
  bounce: M('Bounce', 'flying', 60, 4, 'dash', 'speed'),
  babyDollEyes: M('Baby-Doll Eyes', 'fairy', 0, 2, 'shot', 'orb'),
  moonblast: M('Moonblast', 'fairy', 95, 4, 'shot', 'orb'),
};
for (const [id, name, type, power, cd, kind, fx, x] of MOVES2) MOVES[id] = M(name, type, power, cd, kind, fx, x);
for (const k in MOVE_EXTRA) Object.assign(MOVES[k], MOVE_EXTRA[k]);
// One supported secondary effect per damaging move, shared by both sides.
for (const k in MOVES) {
  const m = MOVES[k];
  m.id = k;
  m.crit = odds[k]?.crit;
  m.drain = odds[k]?.drain;
  m.st = odds[k]?.st;
  m.priority = odds[k]?.priority || 0;
}
export function typeFactor(eff) {
  return eff === 0 ? 0 : eff > 1 ? 1 + (eff - 1) * 0.6 : eff < 1 ? 0.45 + eff * 0.4 : 1;
}
export const STATUS = {
  burn: { name: 'Burned', tag: 'BRN', color: '#ee6a30', msg: 'was burned!', immune: 'fire', dur: 10, pal: 'fire' },
  poison: { name: 'Poisoned', tag: 'PSN', color: '#a33ea1', msg: 'was poisoned!', immune: 'poison steel', dur: 12, pal: 'poison' },
  para: { name: 'Paralyzed', tag: 'PAR', color: '#d8b020', msg: 'is paralyzed!', immune: 'electric', dur: 9, pal: 'electric' },
  freeze: { name: 'Frozen', tag: 'FRZ', color: '#5ab8d8', msg: 'was frozen solid!', immune: 'ice', dur: 1.8, pal: 'ice' },
};

// scale multiplies the real-world model size so small Pokémon read well on screen.
const S = {
  pikachu: { scale: 1.9, radius: 0.5, speed: 7, behavior: 'scurry', temper: 'shy', habitat: 'Sunmeadow Plains', levels: [8, 14], moves: ['thunderbolt', 'quickAttack', 'ironTail', 'thunder'], catch: 0.45, hpMul: 1.25 },
  bulbasaur: { scale: 1.6, radius: 0.6, speed: 4, behavior: 'graze', temper: 'calm', habitat: 'Sunmeadow Plains', levels: [8, 13], moves: ['razorLeaf', 'vineWhip', 'solarBeam', 'sludgeBomb'], catch: 0.4 },
  charmander: { scale: 1.8, radius: 0.5, speed: 5.5, behavior: 'wander', temper: 'bold', habitat: 'Ember Foothills', levels: [10, 15], moves: ['ember', 'flameWheel', 'flamethrower', 'dragonClaw'], catch: 0.4 },
  squirtle: { scale: 2.0, radius: 0.5, speed: 4.5, behavior: 'wander', temper: 'calm', habitat: 'Mirror Lake Shore', levels: [9, 14], moves: ['waterGun', 'aquaTail', 'hydroPump', 'iceBeam'], catch: 0.4 },
  eevee: { scale: 2.3, radius: 0.5, speed: 7.5, behavior: 'play', temper: 'shy', habitat: 'Sunmeadow Plains', levels: [8, 13], moves: ['quickAttack', 'swift', 'bite', 'babyDollEyes'], catch: 0.42 },
  psyduck: { scale: 1.3, radius: 0.6, speed: 3, behavior: 'daze', temper: 'calm', habitat: 'Mirror Lake Shore', levels: [10, 15], moves: ['waterPulse', 'confusion', 'psychic', 'surf'], catch: 0.5 },
  magikarp: { scale: 1.8, radius: 0.7, speed: 5, behavior: 'splash', temper: 'calm', water: true, habitat: 'Mirror Lake', levels: [6, 12], moves: ['splash', 'tackle', 'flail', 'bounce'], catch: 0.7 },
  lapras: { scale: 1.5, radius: 1.6, speed: 5, behavior: 'cruise', temper: 'calm', water: true, habitat: 'Mirror Lake', levels: [18, 24], moves: ['iceBeam', 'hydroPump', 'surf', 'blizzard'], catch: 0.3 },
  snorlax: { scale: 1.5, radius: 1.7, speed: 3.5, behavior: 'sleep', temper: 'calm', habitat: 'Whisperwood Edge', levels: [18, 24], moves: ['bodySlam', 'crunch', 'earthquake', 'hyperBeam'], catch: 0.25 },
  gengar: { scale: 1.2, radius: 0.9, speed: 6, behavior: 'haunt', temper: 'bold', night: true, habitat: 'Whisperwood (night only)', levels: [18, 25], moves: ['shadowBall', 'sludgeBomb', 'darkPulse', 'nightShade'], catch: 0.3 },
  arcanine: { scale: 1.25, radius: 1.1, speed: 11, behavior: 'patrol', temper: 'bold', habitat: 'Ember Foothills', levels: [18, 25], moves: ['extremeSpeed', 'flamethrower', 'flareBlitz', 'fireBlast'], catch: 0.3 },
  lucario: { scale: 1.35, radius: 0.6, speed: 9, behavior: 'train', temper: 'bold', habitat: 'Whisperwood Ruins', levels: [18, 25], moves: ['auraSphere', 'closeCombat', 'flashCannon', 'meteorMash'], catch: 0.3 },
  charizard: { scale: 1.6, radius: 1.3, speed: 9, behavior: 'soar', temper: 'bold', habitat: 'Skies over Ember Foothills', levels: [24, 30], moves: ['flamethrower', 'airSlash', 'dragonClaw', 'fireBlast'], catch: 0.25 },
  garchomp: { scale: 1.4, radius: 1.2, speed: 10, behavior: 'prowl', temper: 'bold', habitat: 'Skyreach Ascent', levels: [26, 32], moves: ['dragonClaw', 'earthquake', 'stoneEdge', 'dragonPulse'], catch: 0.25 },
  rayquaza: { scale: 5.2, radius: 5, speed: 14, behavior: 'boss', temper: 'boss', habitat: 'Skyreach Summit', levels: [40, 40], moves: ['dragonPulse', 'dracoMeteor', 'dragonAscent', 'hurricane'], catch: 0.12, boss: true },
};
export const RARITY = { c: { name: 'Common', rank: 0, catch: 0.36, lv: 0, color: '#9aa4b5' }, u: { name: 'Uncommon', rank: 1, catch: 0.31, lv: 1, color: '#4cc38a' }, r: { name: 'Rare', rank: 2, catch: 0.26, lv: 3, color: '#4a9df0' }, e: { name: 'Epic', rank: 3, catch: 0.21, lv: 5, color: '#b06cf0' }, l: { name: 'Legendary', rank: 4, catch: 0.13, lv: 10, color: '#f0b030' } };
export const REGIONS = {
  meadow: { name: 'Sunmeadow Plains', lv: [12, 18] }, forest: { name: 'Whisperwood', lv: [16, 22] }, ruins: { name: 'Whisperwood Ruins', lv: [20, 26] }, lake: { name: 'Mirror Lake', lv: [15, 21] },
  foothills: { name: 'Ember Foothills', lv: [18, 24] }, mountain: { name: 'Skyreach Ascent', lv: [24, 30] }, coast: { name: 'Sunspire Coast', lv: [14, 20] }, swamp: { name: 'Mirefen Marsh', lv: [20, 26] },
  canyon: { name: 'Redrock Canyon', lv: [23, 29] }, grave: { name: 'Gloomhollow', lv: [25, 31] }, snow: { name: 'Frostfang Heights', lv: [28, 34] }, volcano: { name: 'Cinder Wastes', lv: [30, 36] },
};
export const BEHAVIORS = { scurry: 'Darts about restlessly', graze: 'Grazes peacefully', wander: 'Roams its territory', play: 'Plays and frolics', daze: 'Stares into space', splash: 'Leaps from the water', cruise: 'Cruises open water', sleep: 'Sleeps soundly', haunt: 'Drifts and phases through shadows', patrol: 'Patrols a wide range', soar: 'Circles high overhead', prowl: 'Stalks its hunting ground', boss: 'Rules the summit', train: 'Practices its fighting form', guard: 'Stands watch over one spot', meditate: 'Floats in quiet meditation', lurk: 'Lies in wait to ambush', herd: 'Runs with its herd' };
export const LAIRS = { caldera: 'Cinder Caldera', frostTop: 'Frostfang Crown', crypt: 'Gloomhollow Crypt', mesaTop: 'Sun Mesa', mireHeart: 'Heart of the Mire', isle: 'Tide Shrine Isle', shrine: 'Cliffside Shrine', island: 'Mirror Lake Isle', grove: 'Elder Grove', belfry: 'Broken Belfry', circle: 'Moonstone Circle' };
const BASE_META = { pikachu: ['meadow', 'c', 0.25], bulbasaur: ['meadow', 'c', -1.2], charmander: ['foothills', 'c', 0.9], squirtle: ['lake', 'c', -1.6], eevee: ['meadow', 'c', 3.0], psyduck: ['lake', 'c', 3.6], magikarp: ['lake', 'c', 0.75], lapras: ['lake', 'r', 1.9], snorlax: ['forest', 'u', -1.4], gengar: ['forest', 'r', 2.4], arcanine: ['foothills', 'u', 0.5], lucario: ['ruins', 'r', 2.9], charizard: ['foothills', 'e', 3.6], garchomp: ['mountain', 'e', 1.2], rayquaza: ['mountain', 'l', 2.6] };
export const SPECIES = {};
export const BASE_IDS = Object.keys(S);
for (const id in S) {
  const d = dex[id]; const [biome, rarity, hue] = BASE_META[id];
  SPECIES[id] = { id, name: id[0].toUpperCase() + id.slice(1), ...d, ...S[id], biome, rarity, hue: Math.abs(hue) < 0.9 ? hue * 2 : hue, time: S[id].night ? 'n' : 'a', base: true, art: `assets/img/art/${id}.webp`, icon: `assets/img/icon/${id}.webp` };
}
export const NEW_IDS = Object.keys(roster);
// Secondary habitats that round out the thinner frontier regions.
const ALSO = { volcano: ['typhlosion', 'houndoom', 'talonflame', 'armarouge', 'delphox', 'aggron'], coast: ['blastoise', 'vaporeon', 'greninja', 'gyarados', 'staraptor', 'ampharos'], snow: ['absol', 'ursaluna', 'dragonite', 'corviknight'], swamp: ['houndoom', 'vaporeon', 'venusaur'] };
for (const id of NEW_IDS) {
  const r = roster[id], R = RARITY[r.rarity], G = REGIONS[r.biome];
  const when = [r.time === 'd' ? 'day' : r.time === 'n' ? 'night' : '', r.weather ? (r.weather === 'storm' ? 'storms' : r.weather) : ''].filter(Boolean).join(', ');
  const where = r.boss || r.lair ? LAIRS[r.boss || r.lair] : r.roam ? 'Roams the region' : G.name;
  const levels = r.rarity === 'l' ? [Math.max(38, G.lv[0] + 12), Math.max(42, G.lv[1] + 10)] : [G.lv[0] + R.lv, G.lv[1] + R.lv];
  const also = Object.keys(ALSO).filter(b => ALSO[b].includes(id));
  SPECIES[id] = { id, ...r, also, boss: false, alpha: r.boss, levels, catch: R.catch, night: r.time === 'n', habitat: [where, ...also.map(b => REGIONS[b].name)].join(', ') + (when ? ` (${when})` : ''), art: `assets/img/art/${id}.webp`, icon: `assets/img/icon/${id}.webp` };
}
// Earlier evolution stages and the final boss, added with the story campaign.
export const EVO_IDS = Object.keys(roster3);
const ALSO3 = { coast: ['froakie', 'dratini', 'wartortle', 'mareep'], swamp: ['gastly', 'slowpoke', 'frogadier', 'ivysaur'], canyon: ['gible', 'larvitar', 'machop', 'charcadet'], grave: ['gastly', 'haunter', 'houndour', 'zorua'], snow: ['gabite', 'riolu', 'dragonair', 'luxio'], volcano: ['charmeleon', 'quilava', 'larvesta', 'machoke', 'houndour'] };
for (const id of EVO_IDS) {
  const r = roster3[id], R = RARITY[r.rarity], G = REGIONS[r.biome]; const also = Object.keys(ALSO3).filter(b => ALSO3[b].includes(id));
  const when = r.time === 'd' ? 'day' : r.time === 'n' ? 'night' : '';
  SPECIES[id] = { id, ...r, also, boss: false, gen3: true, levels: r.final ? [55, 55] : [Math.max(6, G.lv[0] - 3 + R.lv), G.lv[1] - 3 + R.lv], catch: r.final ? R.catch : R.catch + 0.06, night: r.time === 'n', habitat: r.final ? 'Above Skyreach Summit' : [G.name, ...also.map(b => REGIONS[b].name)].join(', ') + (when ? ` (${when})` : ''), art: `assets/img/art/${id}.webp`, icon: `assets/img/icon/${id}.webp` };
}
// The 250 species of the second expansion.
export const X4_IDS = Object.keys(roster4);
const WXN = { rain: 'rain', storm: 'storms', fog: 'fog', cloudy: 'cloudy skies', clear: 'clear skies' };
for (const id of X4_IDS) {
  const r = roster4[id], R = RARITY[r.rarity], G = REGIONS[r.biome], also = (r.also || []).filter(b => REGIONS[b] && b !== r.biome);
  const when = [r.time === 'd' ? 'day' : r.time === 'n' ? 'night' : '', r.wx ? 'often in ' + (WXN[r.wx] || r.wx) : ''].filter(Boolean).join(', ');
  SPECIES[id] = { id, ...r, also, boss: false, gen4: true, levels: r.rarity === 'l' ? [55, 60] : [Math.max(6, G.lv[0] - 3 + R.lv), G.lv[1] - 3 + R.lv], catch: r.rarity === 'l' ? R.catch : R.catch + 0.04, night: r.time === 'n', habitat: [G.name, ...also.map(b => REGIONS[b].name)].join(', ') + (when ? ` (${when})` : ''), art: `assets/img/art/${id}.webp`, icon: `assets/img/icon/${id}.webp` };
}
// A new roster row may omit its reference stats, types and catch rate.
for (const [id,s] of Object.entries(SPECIES)) {
  const base = typeof ROSTER_SCAN === 'undefined' ? speciesDefaults?.[id] : null;
  if (base) {
    s.stats ??= base.stats;
    s.types ??= base.types;
    s.rate ??= base.rate;
  }
}
export const PREVO = {}; const linkPrevo = () => { for (const k in PREVO) delete PREVO[k]; for (const f in EVOS) for (const e of EVOS[f]) PREVO[e.to] = { from: f, ...e }; }; linkPrevo();
export const evoRoot = id => { while (PREVO[id]) id = PREVO[id].from; return id; };
export const evoText = e => e.stone ? `${e.stone[0].toUpperCase() + e.stone.slice(1)} Stone` : `Lv. ${e.lv}${e.time ? (e.time === 'd' ? ' by day' : ' at night') : ''}`;
export function evoLine(id) { const out = []; const walk = (k, e, d) => { out.push({ id: k, e, d }); for (const n of EVOS[k] || []) walk(n.to, n, d + 1); }; walk(evoRoot(id), null, 0); return out.length > 1 ? out : []; }
// The form a species would have at a given level, walking back down its line.
export function formAt(id, lv) {
  // Classic sessions keep the original lines; babies like Pichu never replace a grown partner.
  while (PREVO[id] && lv < (PREVO[id].lv || 24)) { const p = PREVO[id]; if (p.x4 && !SPECIES[id].gen4 && (!RULES.x4 || p.lv <= 12)) break; id = p.from; } return id; }
export const learnable = (id, lv) => { const out = []; for (const [l, m] of LEARN[id] || []) if (l <= lv && MOVES[m] && !out.includes(m)) out.push(m); return out; };
export function movesAt(id, lv) {
  const L = (LEARN[id] || []).filter(([l, m]) => l <= lv && MOVES[m] && !SOURCES[id]?.relearnOnly?.includes(m)).map(e => e[1]); if (L.length <= 4) return L;
  const pick = []; for (let i = L.length - 1; i >= 0 && pick.length < 4; i--) { const m = L[i]; if (pick.length >= 2 && i > 0 && pick.filter(k => MOVES[k].type === MOVES[m].type).length >= 2 && L.slice(0, i).some(k => !pick.some(p => MOVES[p].type === MOVES[k].type))) continue; pick.push(m); }
  for (let i = L.length - 1; i >= 0 && pick.length < 4; i--) if (!pick.includes(L[i])) pick.push(L[i]);
  return pick.sort((a, b) => MOVES[a].power - MOVES[b].power);
}
export const RULES = { story: false, x4: false };
const byDex = (a, b) => SPECIES[a].dex - SPECIES[b].dex;
export const ALL_IDS = Object.keys(SPECIES).sort(byDex);
const DEX3 = ALL_IDS.filter(id => !SPECIES[id].gen4);
export const DEX_ORDER = DEX3.slice();
// Switch between the classic roster and the expanded one. Tables change in place so every holder sees it.
export function setX4(on) {
  on = !!on; if (RULES.x4 === on) return; RULES.x4 = on;
  for (const k in EVOS) delete EVOS[k]; Object.assign(EVOS, on ? EVOS_ALL : EVOS3); linkPrevo();
  DEX_ORDER.length = 0; DEX_ORDER.push(...(on ? ALL_IDS : DEX3));
  STONES.length = 0; STONES.push(...(on ? STONES4 : STONES3));
  for (const s of STONES4) GOODS['st_' + s].desc = stoneDesc(s);
}

export function refreshStats(mon) {
  // Old saves used a flat +20 on each base stat.
  mon.friendship ??= baseFriendship[mon.id] ?? 50;
  if (!natureNames.includes(mon.nature)) mon.nature = 'hardy';
  mon.ivs ??= Array(6).fill(20);
  mon.evs ??= Array(6).fill(0);
  const s = SPECIES[mon.id], old = mon.maxHp;
  const [hp, atk, def, spa, spdef, spd] = statLine(s.stats, mon.level, mon.ivs, mon.evs, mon.nature);
  const base = Math.round(hp * 2.2 * (s.hpMul || 1));
  const maxHp = s.dex === 292 ? 1 : RULES.story ? hp : mon.starter ? Math.round(base * 1.2) : base;
  Object.assign(mon, { atk, def, spa, spdef, spd, maxHp, hp: old ? (mon.hp ? Math.max(1, Math.min(maxHp, Math.round(mon.hp * maxHp / old))) : 0) : maxHp });
  return mon;
}
export function makeMon(id, level, shiny = false, genes = null) {
  const s = SPECIES[id];
  const ivs = genes?.ivs || Array.from({ length: 6 }, () => RULES.story ? Math.floor(Math.random()*32) : 20);
  const nature = genes ? genes.nature : RULES.story ? natureNames[Math.floor(Math.random()*natureNames.length)] : 'hardy';
  return refreshStats({ nature, uid: Math.random().toString(36).slice(2, 9), id, name: shiny ? '★ ' + s.name : s.name, ...(shiny ? { shiny: true } : {}), level, ivs, evs: genes?.evs || Array(6).fill(0), exp: 0, moves: RULES.story ? movesAt(id, level) : s.moves.slice(), types: s.types });
}
export function expToNext(mon) {
  if (mon.level >= (RULES.story ? CAMPAIGN_CAP : 60)) return 0;
  return RULES.story ? levelCost(mon.id, mon.level) : 30 + mon.level * 8;
}
export function levelUp(mon) {
  const bond = mon.friendship ?? 50;
  if (bond < 160) mon.friendship = Math.min(160, bond + (bond < 100 ? 3 : 2));
  const frac = mon.hp / mon.maxHp; const n = makeMon(mon.id, mon.level + 1, mon.shiny, mon);
  Object.assign(mon, { level: n.level, maxHp: n.maxHp, atk: n.atk, def: n.def, spa: n.spa, spdef: n.spdef, spd: n.spd, hp: Math.max(1, Math.round(n.maxHp * Math.min(1, frac + 0.25))) });
}

// Distinct colour markers for additional ball types in shop and reward rows.
const marker = color => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="'+color+'" stroke="#172343" stroke-width="2"/><path d="M3 16h26" stroke="#172343" stroke-width="3"/><circle cx="16" cy="16" r="4" fill="white" stroke="#172343" stroke-width="2"/></svg>');
export const BALLS = {
  poke: { name: 'Poké Ball', mul: 1, icon: 'assets/img/poke-ball.png', color: 0xe8312f },
  great: { name: 'Great Ball', mul: 1.5, desc: 'Applies a 1.5× catch multiplier.', icon: 'assets/img/great-ball.png', color: 0x2f6fe0 },
  ultra: { name: 'Ultra Ball', mul: 2, desc: 'Applies a 2× catch multiplier.', icon: 'assets/img/ultra-ball.png', color: 0x2a2a30 },
  dusk: { name: 'Dusk Ball', mul: 1, icon: 'assets/img/dusk-ball.png', color: 0x2f8a4a, desc: 'Works far better at night and in Gloomhollow (×3).', bonus: (c, g) => g.world.sky.isNight || g.world.biome === 'grave' ? 3 : 1 },
  net: { name: 'Net Ball', mul: 1, icon: 'assets/img/net-ball.png', color: 0x2ab0b0, desc: 'Works far better on Water- and Bug-type Pokémon (×3.5).', bonus: c => c.mon.types.some(t => t === 'water' || t === 'bug') ? 3.5 : 1 },
  quick: { name: 'Quick Ball', mul: 1, icon: 'assets/img/quick-ball.png', color: 0x3a7ae0, desc: 'Works far better in the first 6 seconds of battle (×5).', bonus: (c, g) => g.battle && g.battle.t < 6 ? 5 : 1 },
  premier: { name: 'Premier Ball', mul: 1, icon: marker('#f9f9f9'), color: 0xf9f9f9, desc: 'Same catch multiplier as a Poké Ball (×1).' },
  fast: { name: 'Fast Ball', mul: 1, icon: marker('#ff9942'), color: 0xff9942, desc: '4× on species with base Speed of at least 100.', bonus: c => c.sp.stats[5] >= 100 ? 4 : 1 },
  timer: { name: 'Timer Ball', mul: 1, icon: marker('#45b6ad'), color: 0x45b6ad, desc: 'Gains 0.3× every 6 seconds in battle, up to 4× at 60 seconds.', bonus: (c, g) => Math.min(4, 1 + 0.3 * Math.floor((g.battle?.t || 0) / 6)) },
  master: { name: 'Master Ball', mul: 255, icon: 'assets/img/master-ball.png', color: 0x8a3fc7, desc: 'Catches any Pokémon without fail.' },
};
export const GOODS = {
  hyper: { name: 'Hyper Potion', icon: 'assets/img/hyper-potion.png', cat: 'Medicine', desc: 'Fully restores the HP of one Pokémon.', use: m => m.hp > 0 && m.hp < m.maxHp },
  revive: { name: 'Revive', icon: 'assets/img/revive.png', cat: 'Medicine', desc: 'Revives a fainted Pokémon with half its HP.', use: m => m.hp <= 0 },
  fullheal: { name: 'Full Heal', icon: 'assets/img/full-heal.png', cat: 'Medicine', desc: 'Cures any status condition. Used automatically on your partner in battle.' },
  candy: { name: 'Rare Candy', icon: 'assets/img/rare-candy.png', cat: 'Treasures', desc: 'Raises the level of one Pokémon by 1.', use: m => expToNext(m) > 0 },
  shard: { name: 'Star Shard', icon: 'assets/img/star-piece.png', cat: 'Treasures', desc: 'A hidden fragment of a fallen star. Collect them to earn rewards.' },
};
// Campaign goods: evolution stones, foraged berries, and treasures to sell.
const STONES3 = ['fire', 'water', 'thunder', 'leaf', 'ice', 'shiny', 'dusk', 'dawn'], STONES4 = [...STONES3, ...['moon', 'sun'].filter(s => Object.values(EVOS4).flat().some(e => e.stone === s))];
export const STONES = STONES3.slice();
const stoneDesc = s => `A peculiar stone that makes certain Pokémon evolve: ${(l => l.length > 6 ? l.slice(0, 6).join(', ') + ` and ${l.length - 6} more` : l.join(', '))(Object.entries(EVOS).filter(([, l]) => l.some(e => e.stone === s)).map(([f]) => SPECIES[f].name))}.`;
const cap1 = s => s[0].toUpperCase() + s.slice(1);
for (const s of STONES4) GOODS['st_' + s] = { name: cap1(s) + ' Stone', icon: `assets/img/${s}-stone.png`, cat: 'Evolution Stones', stone: s, desc: stoneDesc(s), use: m => m.hp > 0 && !!EVOS[m.id]?.some(e => e.stone === s) };
const G3 = (k, name, img, cat, sell, desc, extra = {}) => GOODS[k] = { name, icon: `assets/img/${img}.png`, cat, sell, desc, ...extra };
G3('oran', 'Oran Berry', 'oran-berry', 'Berries', 40, 'A tart blue berry. Restores 25% of one Pokémon’s HP.', { heal: 0.25, use: m => m.hp > 0 && m.hp < m.maxHp });
G3('sitrus', 'Sitrus Berry', 'sitrus-berry', 'Berries', 120, 'A juicy berry. Restores 45% of one Pokémon’s HP.', { heal: 0.45, use: m => m.hp > 0 && m.hp < m.maxHp });
G3('razz', 'Razz Berry', 'razz-berry', 'Berries', 60, 'A spicy berry. Shopkeepers pay a fair price for it.');
G3('pecha', 'Pecha Berry', 'pecha-berry', 'Berries', 60, 'A very sweet berry. Sells well in town.');
G3('cheri', 'Cheri Berry', 'cheri-berry', 'Berries', 60, 'A bright red berry. Sells well in town.');
G3('aspear', 'Aspear Berry', 'aspear-berry', 'Berries', 90, 'A sour berry that grows in the cold. Valued by merchants.');
G3('rawst', 'Rawst Berry', 'rawst-berry', 'Berries', 90, 'A bitter berry from hot places. Valued by merchants.');
G3('lum', 'Lum Berry', 'lum-berry', 'Berries', 200, 'A rare, nourishing berry. Merchants love it.');
G3('mushroom', 'Tiny Mushroom', 'tiny-mushroom', 'Valuables', 250, 'A small mushroom prized by collectors.');
G3('honey', 'Honey', 'honey', 'Valuables', 200, 'Sweet honey with a lush aroma. Can be sold.');
G3('feather', 'Pretty Feather', 'pretty-feather', 'Valuables', 300, 'A beautiful feather. Can be sold at a shop.');
G3('pearl', 'Pearl', 'pearl', 'Valuables', 600, 'A lustrous pearl from the sea. Sells for a high price.');
G3('stardust', 'Stardust', 'stardust', 'Valuables', 700, 'Lovely red sand with a silky feel. Sells for a high price.');
G3('bone', 'Rare Bone', 'rare-bone', 'Valuables', 1200, 'A fossil bone. Collectors pay handsomely.');
G3('nugget', 'Nugget', 'nugget', 'Valuables', 2000, 'A nugget of pure gold. Sells for a very high price.');
G3('core', 'Storm Core', 'comet-shard', 'Key Items', 0, 'A shard of crimson energy left by the fallen star. The wardens need these to break the storm seals.');
export const itemName = k => BALLS[k]?.name || GOODS[k]?.name || 'Potion';
export const itemIcon = k => BALLS[k]?.icon || GOODS[k]?.icon || 'assets/img/potion.png';
