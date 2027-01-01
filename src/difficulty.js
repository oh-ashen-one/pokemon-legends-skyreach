// Difficulty levels for the story campaign. Medium leaves every value untouched.
// dmg: enemy damage. tough: enemy toughness. lv: trainer level offset. team: extra trainer Pokémon.
// items: healing items allowed per fight (0 = unlimited). dodge: perfect dodge window in seconds.
// smart: trainers switch more cleverly. pots: potions each trainer carries. pace: pause between boss attacks.
// cap: level cap per chapter. share: toughness of each member of an enlarged team. heal: trainer potion strength.
// relief: how much a fight eases after each loss to it, so no wall is permanent.
export const DIFFS = {
  easy: { name: 'Easy', color: '#4cc38a', desc: 'A relaxed journey with gentler foes and smaller trainer teams.', dmg: 0.7, tough: 0.8, lv: -3, team: -1, items: 0, dodge: 0.7, pace: 1.15, smart: 0, pots: 0, cap: 0 },
  medium: { name: 'Medium', color: '#4a9df0', desc: 'The intended adventure, with balanced foes and no limit on healing.', dmg: 1, tough: 1, lv: 0, team: 0, items: 0, dodge: 0.5, pace: 1, smart: 0, pots: 0, cap: 0 },
  hard: { name: 'Hard', color: '#f08a30', desc: 'Tougher foes, clever trainers who use potions, and faster bosses.', dmg: 1.2, boss: 1.35, tough: 1.1, lv: 1, team: 1, items: 6, dodge: 0.4, pace: 0.9, smart: 1, pots: 1, cap: 0, share: 0.85, heal: 0.35, relief: 0.14 },
  extreme: { name: 'Extremely Hard', color: '#e8312f', desc: 'Relentless foes, scarce healing, and a level cap in every chapter.', dmg: 1.25, boss: 1.4, tough: 1.12, lv: 2, team: 2, items: 5, dodge: 0.32, pace: 0.85, smart: 2, pots: 1, cap: 1, share: 0.75, heal: 0.4, relief: 0.14 },
};
export const DIFF_IDS = Object.keys(DIFFS);
export const diffOf = id => DIFFS[id] || DIFFS.medium;
const pct = v => v === 1 ? 'Normal' : `${v > 1 ? '+' : '−'}${Math.round(Math.abs(v - 1) * 100)}%`;
const sgn = v => v === 0 ? 'Normal' : (v > 0 ? '+' : '−') + Math.abs(v);
export function diffFacts(D) {
  return [['Enemy damage', pct(D.dmg)], ['Enemy toughness', pct(D.tough)], ['Trainer levels', sgn(D.lv)], ['Trainer team size', sgn(D.team)],
    ['Healing per fight', D.items ? String(D.items) : 'Unlimited'], ['Perfect dodge', D.dodge.toFixed(2) + 's'],
    ['Trainer tactics', D.smart ? 'Clever, uses potions' : 'Standard'], ['Boss tempo', D.pace < 1 ? 'Faster chains' : D.pace > 1 ? 'Slower' : 'Normal'], ['Level cap', D.cap ? 'Per chapter' : 'None']];
}
// Extra Pokémon a trainer brings on harder settings, by region.
export const RESERVES = {
  valley: ['luxray', 'arcanine', 'staraptor', 'gardevoir', 'scizor', 'venusaur', 'ampharos'], coast: ['gyarados', 'starmie', 'slowbro', 'staraptor', 'inteleon'],
  swamp: ['gengar', 'scolipede', 'goodra', 'feraligatr', 'toxtricity'], canyon: ['krookodile', 'excadrill', 'tyranitar', 'aggron', 'houndoom'],
  grave: ['gengar', 'chandelure', 'absol', 'umbreon', 'mimikyu'], snow: ['weavile', 'froslass', 'abomasnow', 'glaceon', 'garchomp'], volcano: ['houndoom', 'typhlosion', 'arcanine', 'aggron', 'volcarona'],
};
