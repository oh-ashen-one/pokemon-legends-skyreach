import data from './experience-data.json';

export const CAMPAIGN_CAP = 80;
export const XP_VERSION = 2;

// Cumulative totals from PokéAPI. The save stores only progress within this level.
export function levelCost(id, level) {
  const curve = data.curves[data.species[id].group];
  return curve[level + 1] - curve[level];
}

export function restoreProgress(mon, version) {
  const xp = Number.isFinite(mon.exp) ? Math.max(0, Math.floor(mon.exp)) : 0;
  if (mon.level >= CAMPAIGN_CAP) { mon.exp = 0; return; }
  const need = levelCost(mon.id, mon.level);
  // Preserve the fraction of the old Lab bar once, even for a boxed Pokémon.
  const previous = Math.round((40 + mon.level * 12) * 11 * (mon.level < 15 ? 0.6 : 1));
  mon.exp = Math.min(need - 1, version === XP_VERSION ? xp : Math.floor(xp * need / previous));
}

// The level multiplier already rewards catching up. Never apply a second party-level bonus.
// See https://bulbapedia.bulbagarden.net/wiki/Experience#Experience_gain_in_battle
export function encounterXP(id, foeLevel, level, share = 1) {
  const base = Math.floor(data.species[id].base * foeLevel / 5);
  const scale = ((2 * foeLevel + 10) / (foeLevel + level + 10)) ** 2.5;
  return Math.floor(Math.floor(base * share) * scale) + 1;
}

// Skyreach-only rewards. These fractions replace fixed payouts that could skip
// several levels at the start, or become negligible late in the campaign.
const portion = { discovery: .04, shard: .05, objective: .20, side: .35, scout: .06, core: .10, rampage: .15 };
export function questXP(kind, member, limit = member.level) {
  const level = Math.min(member.level, limit);
  return Math.max(1, Math.round(levelCost(member.id, level) * portion[kind]));
}
