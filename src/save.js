// Repairs saves from any earlier version so that loading never trips over missing or stale data.
import { SPECIES, MOVES, makeMon } from './data.js';

const obj = o => o && typeof o === 'object' && !Array.isArray(o) ? o : {};
const fin = (v, d) => Number.isFinite(v) ? v : d;

export function fixMon(m) {
  if (!m || !SPECIES[m.id]) return null;
  const lv = Math.max(1, Math.min(100, Math.round(fin(m.level, 10)))); const f = makeMon(m.id, lv, !!m.shiny);
  const o = { ...f, ...m, level: lv };
  for (const k of ['maxHp', 'atk', 'def', 'spd']) if (!(fin(o[k], 0) > 0)) o[k] = f[k];
  o.hp = Math.max(0, Math.min(o.maxHp, fin(o.hp, o.maxHp))); o.exp = Math.max(0, fin(o.exp, 0));
  if (!Array.isArray(o.types) || !o.types.length) o.types = f.types;
  o.moves = (Array.isArray(o.moves) ? o.moves : []).filter(k => MOVES[k]).slice(0, 4);
  if (!o.moves.length) o.moves = f.moves;
  if (!m.ivs) o.ivs = Array(6).fill(20);
  if (!m.nature) o.nature = 'hardy';
  if (o.known) o.known = Array.isArray(o.known) ? o.known.filter(k => MOVES[k]) : [];
  if (typeof o.name !== 'string' || !o.name) o.name = f.name; if (!o.uid) o.uid = f.uid;
  return o;
}
export function fixSave(s, chapters) {
  if (!s || !Array.isArray(s.party)) return null;
  const party = s.party.map(fixMon).filter(Boolean), box = (Array.isArray(s.box) ? s.box : []).map(fixMon).filter(Boolean);
  while (party.length > 6) box.push(party.pop());
  if (!party.length && box.length) party.push(box.shift());
  if (!party.length) return null;
  const inv = { poke: 0, great: 0, ultra: 0, potion: 0 }; for (const [k, v] of Object.entries(obj(s.inv))) if (fin(v, -1) >= 0) inv[k] = Math.floor(v);
  const dex = {}; for (const [k, v] of Object.entries(obj(s.dex))) if (SPECIES[k] && v) dex[k] = typeof v === 'object' ? { seen: !!v.seen || !!v.caught, caught: !!v.caught, count: fin(v.count, v.caught ? 1 : 0) } : { seen: true, caught: true, count: 1 };
  const flags = obj(s.flags);
  if (flags.x) { flags.x = obj(flags.x); for (const k of ['found', 'biomes', 'shards', 'alphas', 'quests', 'ev', 'mounts']) flags.x[k] = obj(flags.x[k]); }
  if (flags.adv) { const a = flags.adv = obj(flags.adv);
    a.ch = Math.max(0, Math.min(chapters.length - 1, Math.floor(fin(a.ch, 0)))); a.st = Math.max(0, Math.min(chapters[a.ch].steps.length - 1, Math.floor(fin(a.st, 0))));
    for (const k of ['beaten', 'open', 'mounts', 'q', 'ev', 'cores', 'forage', 'bosses', 'seen']) if (a[k] !== undefined) a[k] = obj(a[k]);
    for (const k of ['n', 'cash', 'losses']) if (a[k] !== undefined) a[k] = fin(a[k], 0); }
  return { ...s, party, box, inv, dex, flags, lead: Math.max(0, Math.min(party.length - 1, Math.floor(fin(s.lead, 0)))), playTime: fin(s.playTime, 0), battlesWon: fin(s.battlesWon, 0), time: fin(s.time, 9), pos: Array.isArray(s.pos) && s.pos.every(Number.isFinite) ? s.pos : null };
}
