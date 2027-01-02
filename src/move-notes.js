import { STATUS, TYPE_COLORS, effectiveness, typeFactor } from './data.js';

const effects = {
  harden: 'Raises physical Defense by one stage, up to six stages.',
  thunderWave: 'Paralyzes for 9s unless immune.',
  babyDollEyes: 'Lowers physical Attack by one stage, up to six stages.',
  splash: 'Makes a splash without dealing damage.',
  teleport: 'Evades attacks for 1.2s without dealing damage.',
  hex: 'Deals 50% more damage to a target with a status condition.',
};
const delivery = {
  dash: 'Closes in to strike.',
  shot: 'Homing shot.',
  volley: 'Splits damage across five shots.',
  strike: 'Strikes after a short delay.',
  nova: 'Hits nearby targets in a burst.',
};
export function describeMove(m) {
  if (effects[m.id]) return effects[m.id];
  const notes = [m.kind === 'beam' ? 'Channels a beam for ' + (m.small ? '0.6' : '1.1') + 's.' : delivery[m.kind]];
  if (m.priority) notes.push('Priority +' + m.priority + '.');
  if (m.st) {
    const [id, p] = m.st;
    const effect = { burn:'burn', para:'paralysis', freeze:'freeze', poison:'poison' }[id];
    notes.push(Math.round(p * 100) + '% ' + effect + ' for ' + STATUS[id].dur + 's.');
  }
  if (m.drain) notes.push('Restores HP on hit.');
  if (m.crit) notes.push(Number((m.crit * 100).toFixed(2)) + '% critical chance.');
  return notes.join(' ');
}
export const multiplier = n => Number(n.toFixed(2)) + '×';
export function defenseChart(types) {
  const groups = [4,2,1,0.5,0.25,0].map(n => {
    const names = Object.keys(TYPE_COLORS).filter(t => effectiveness(t, types) === n);
    if (!names.length) return '';
    return '<div><b>' + multiplier(n) + '</b><b>' + multiplier(typeFactor(n)) + '</b><span>' +
      names.map(t => '<i style="--dot:' + TYPE_COLORS[t] + '">' + t + '</i>').join('') + '</span></div>';
  });
  return '<section class="pk-defense"><h4>Incoming damage</h4><div><strong>Chart</strong><strong>Lab</strong><strong>Attacking type</strong></div>' +
    groups.join('') + '<small>Lab shows the type multiplier before weather, stats and other bonuses.</small></section>';
}
