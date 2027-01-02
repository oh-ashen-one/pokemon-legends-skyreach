// The four seasons of Skyreach and the season each family favours.
import { SPECIES, ALL_IDS, evoRoot, evoLine } from './data.js';

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_HOURS = 12; // in-game hours per season (about 12 real minutes)
export const SEASON = {
  spring: { name: 'Spring', color: '#ff8fc4', tint: [1.06, 0.99, 1.05], sat: 0.06, blurb: 'Blossoms drift on the breeze', types: ['grass', 'fairy', 'bug', 'normal', 'flying'] },
  summer: { name: 'Summer', color: '#ffc23a', tint: [1.07, 1.02, 0.9], sat: 0.08, blurb: 'Warm days and bright skies', types: ['fire', 'water', 'electric', 'ground', 'fighting'] },
  autumn: { name: 'Autumn', color: '#ff8a3d', tint: [1.16, 0.93, 0.78], sat: 0.04, blurb: 'Leaves turn gold and red', types: ['ghost', 'dark', 'poison', 'psychic', 'dragon'] },
  winter: { name: 'Winter', color: '#7cc8ff', tint: [0.88, 0.98, 1.14], sat: -0.14, blurb: 'A crisp chill settles in', types: ['ice', 'steel', 'rock', 'water', 'psychic'] },
};
const hash = s => { let h = 11; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

const PATHS = {
  spring: '<g fill="currentColor"><circle cx="12" cy="6.5" r="4"/><circle cx="17.2" cy="10.3" r="4"/><circle cx="15.2" cy="16.5" r="4"/><circle cx="8.8" cy="16.5" r="4"/><circle cx="6.8" cy="10.3" r="4"/></g><circle cx="12" cy="12" r="2.8" fill="#ffd23a"/>',
  summer: '<circle cx="12" cy="12" r="5" fill="currentColor"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  autumn: '<path d="M20.5 3C10 3 4 7.5 4 14.5c0 1.6.5 3 1.2 4L3.3 20.7l1.3 1.3 2-2.2c1 .6 2.3 1 3.7 1C17.5 20.8 21 14 20.5 3z" fill="currentColor"/><path d="M6.5 18.5L15 9" stroke="rgba(0,0,0,.35)" stroke-width="1.6"/>',
  winter: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M3.6 10.6l4-1.2-1-4M20.4 13.4l-4 1.2 1 4M3.6 13.4l4 1.2-1 4M20.4 10.6l-4-1.2 1-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
};
export const seasonIcon = s => `<svg class="s6i" viewBox="0 0 24 24" style="color:${SEASON[s].color}" aria-hidden="true">${PATHS[s]}</svg>`;

let table = null;
// One season per family. Authored seasons win; the rest follow type and habitat while staying roughly even.
function build() {
  table = {}; const fam = {}, n = Object.fromEntries(SEASONS.map(s => [s, 0]));
  for (const id of ALL_IDS) { const r = evoRoot(id); if (fam[r]) { table[id] = fam[r]; continue; }
    const line = evoLine(id).map(e => e.id); if (!line.length) line.push(id);
    let pick = line.map(k => SPECIES[k].season).find(s => SEASON[s]);
    if (!pick) {
      const top = SPECIES[line[line.length - 1]], h = hash(r);
      const score = (s, i) => (SEASON[s].types.includes(top.types[0]) ? 3 : 0) + (top.types[1] && SEASON[s].types.includes(top.types[1]) ? 1.5 : 0)
        + (s === 'winter' && (top.types.includes('ice') || top.biome === 'snow') ? 4 : 0) + (s === 'summer' && top.biome === 'volcano' ? 2 : 0) + (s === 'autumn' && top.biome === 'grave' ? 2 : 0)
        + ((h >>> (i * 4)) & 15) / 10 - n[s] * 0.12;
      pick = SEASONS.map((s, i) => [score(s, i), s]).sort((a, b) => b[0] - a[0])[0][1];
    }
    fam[r] = pick; n[pick]++; for (const k of line) table[k] = pick; table[id] = pick;
  }
}
export const seasonOf = id => { if (!table) build(); return table[id] || SEASONS[hash(id) % 4]; };
export const resetSeasons = () => { table = null; };
// How strongly a species shows up in a given season.
export function seasonWeight(id, now) {
  const d = (SEASONS.indexOf(seasonOf(id)) - SEASONS.indexOf(now) + 4) % 4;
  return d === 0 ? 5 : d === 2 ? 0.06 : 0.6;
}
export const seasonAt = hours => SEASONS[((Math.floor(hours / SEASON_HOURS) % 4) + 4) % 4];

// Pokédex markup.
export function dexSeason(id, now) {
  const s = seasonOf(id), S = SEASON[s], sp = SPECIES[id];
  const fixed = sp.rarity === 'l' || sp.boss || sp.alpha || sp.final || sp.water;
  return `<div class="wide s6fact" data-season="${s}">${seasonIcon(s)}<span>Season</span><b>${fixed ? `Fond of ${S.name}` : `Most common in ${S.name}`}${s === now ? ' <em class="now">In season</em>' : ''}</b></div>`;
}
export function dexSeasonNow(now, left) {
  const S = SEASON[now], next = SEASON[SEASONS[(SEASONS.indexOf(now) + 1) % 4]];
  return `<div class="s6dex" style="--sc:${S.color}" title="${next.name} begins in about ${Math.ceil(left)} in-game hours">${seasonIcon(now)}<div><small>Season</small><b>${S.name}</b></div></div>`;
}
