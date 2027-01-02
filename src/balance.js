import { combatRatio } from './training.js';

// Four ordinary shake checks, combined into one probability for Skyreach's throw.
// No critical capture, badge penalty or meal powers. Stealth is specific to this world.
export function captureProbability(mon, rate, ball, status, approach = 1) {
  if (mon.hp <= 0 || mon.maxHp <= 0) return 0;
  const hp = 1 - 2 * Math.min(1, mon.hp / mon.maxHp) / 3;
  const level = Math.max(1, (36 - 2 * mon.level) / 10);
  const condition = status === 'sleep' || status === 'freeze' ? 2.5 : status ? 1.5 : 1;
  const score = Math.floor(hp * rate * ball * 4096) / 4096 * level * condition * approach;
  const shake = Math.floor(65536 * Math.min(1, score / 255) ** (3 / 16));
  return (shake / 65536) ** 4;
}

// A shorter interval between attacks calls for smaller hits than in a turn-based battle.
export function baseDamage(attacker, defender, move) {
  if (!move.power) return 0;
  const levelTerm = Math.floor(2 * attacker.level / 5) + 2;
  return Math.floor(levelTerm * move.power * combatRatio(attacker, defender, move) / 50) + 2;
}
export function partialHit(move, amount, fraction) {
  if (fraction === 1 || !('delivered' in move)) return Math.round(amount * fraction);
  // Carry rounding across hits. Five projectiles should not guarantee five damage.
  const before = Math.ceil(move.delivered - 1e-8);
  move.delivered += amount * fraction;
  return Math.ceil(move.delivered - 1e-8) - before;
}

export function shuffled(source, random) {
  const out = source.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i],out[j]] = [out[j],out[i]];
  }
  return out;
}
