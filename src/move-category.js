import { special } from './training.js';

const badge = (label, edge, fill, symbol) =>
  `<span class="pk-category" role="img" aria-label="${label}" title="${label}"><svg aria-hidden="true" viewBox="0 0 40 20"><rect x=".75" y=".75" width="38.5" height="18.5" rx="2.5" stroke="${edge}" stroke-width="1.5" fill="${fill}"/>${symbol}</svg></span>`;

const physical = badge('Physical', '#ae3413', '#ff690c',
  '<path fill="#ffe019" d="M20 2l3 4 7-2-3 4 7 2-7 2 3 4-7-2-3 4-3-4-7 2 3-4-7-2 7-2-3-4 7 2z"/>');
const energy = badge('Special', '#11296f', '#214bbc',
  '<g fill="none" stroke="#b3f0ff" stroke-width="1.65"><ellipse cx="20" cy="10" rx="12" ry="7"/><ellipse cx="20" cy="10" rx="7.4" ry="4.2"/></g><ellipse cx="20" cy="10" rx="3" ry="1.6" fill="#b3f0ff"/>');
const status = badge('Status', '#3c475b', '#667387',
  '<circle cx="20" cy="10" r="6" stroke="white" stroke-width="2" fill="none"/><circle cx="20" cy="10" r="2" fill="white"/>');

export function moveBadge(move) {
  return move.power === 0 ? status : special.has(move.id) ? energy : physical;
}
