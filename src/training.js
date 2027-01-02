// Stat order follows PokéAPI. Gen IX stats, before Skyreach's real-time HP scaling.
import { encounterXP, questXP } from './experience.js';
import data from './training-data.json';
export const speciesDefaults = data.defaults;
export const baseFriendship = data.friendship;
export const special = new Set(data.special);
export const profiles = {
  casual:  { label: 'Casual', grace: 5, rate: 1.15, share: 0.75, boss: 0.88 },
  classic: { label: 'Classic', grace: 3, rate: 1, share: 0.5, boss: 1 },
  veteran: { label: 'Veteran', grace: 2, rate: 0.9, share: 0.5, boss: 1.12 },
};
import natures from './natures.json';
export const natureNames = Object.keys(natures);
const axes = ['hp','attack','defense','special-attack','special-defense','speed'];
export function statLine(base, level, ivs, evs, nature = 'hardy') {
  const traits = natures[nature] || natures.hardy;
  return base.map((b, i) => {
    const stat = Math.floor((2*b + ivs[i] + Math.floor(evs[i]/4))*level/100) + (i ? 5 : level + 10);
    const factor = axes[i] === traits.up ? 11 : axes[i] === traits.down ? 9 : 10;
    return Math.floor(stat * factor / 10);
  });
}
export function train(mon, species) {
  const yieldStats = data.yields[species];
  if (!yieldStats) return false;
  let left = 510 - mon.evs.reduce((a, b) => a + b, 0), changed = false;
  for (let i = 0; i < 6 && left > 0; i++) {
    const gain = Math.min(252 - mon.evs[i], yieldStats[i], left);
    if (gain > 0) { mon.evs[i] += gain; left -= gain; changed = true; }
  }
  return changed;
}

// Slow down only the members that have already outgrown the chapter.
export function chapterPace(mode, level, chapterLevel) {
  if (chapterLevel == null) return 1;
  const ahead = Math.max(0, level - chapterLevel - (profiles[mode] || profiles.casual).grace);
  return Math.max(0.1, 0.6 ** ahead);
}

export function campaignXP(source, rules, member, active, chapterLevel) {
  const p = profiles[rules.mode] || profiles.casual;
  const reserve = member !== active && !source.participants?.has(member);
  if (reserve && rules.mode === 'classic' && !rules.unlocked) return 0;
  if (reserve && rules.mode === 'veteran' && rules.holder !== member.uid) return 0;
  const share = reserve ? p.share : 1;
  const amount = source.species ? encounterXP(source.species, source.level, member.level, share)
    : (source.quest ? questXP(source.quest, member, source.level) : source.points) * share;
  const pace = chapterPace(rules.mode, member.level, chapterLevel);
  return Math.max(1, Math.round(amount * p.rate * pace));
}

export function combatRatio(att, def, move) {
  const specialMove = special.has(move.id);
  return (specialMove ? att.spa : att.atk) / Math.max(5, specialMove ? def.spdef : def.def);
}

export function trainerScore(mode, attacker, target, move, effect, random) {
  if (mode === 'casual') return move.power * (effect + 0.2) * (0.6 + random * 0.8);
  const stab = attacker.types.includes(move.type) ? 1.2 : 1;
  const base = move.power * effect * stab;
  if (mode === 'classic') return base * (0.9 + random * 0.2);
  const fastFinish = target.hp / target.maxHp < 0.15 && move.power < 100 ? 1.3 : 1;
  return base * Math.pow(combatRatio(attacker, target, move), 0.6) * fastFinish;
}
