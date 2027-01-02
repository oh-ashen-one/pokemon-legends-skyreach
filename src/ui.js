import './ui.css';
import { DIFFS, DIFF_IDS } from './difficulty.js';
import { keyName, BIND } from './input.js';
import { INPUT, glyph, padFor, padName, label as keyLabel } from './input.js';
import { chapterPace, profiles } from './training.js';
import { describeMove, defenseChart, multiplier } from './move-notes.js';
import { typeFactor } from './data.js';
import natures from './natures.json';
import { moveBadge } from './move-category.js';
import { LEARN, EVOS, evoLine, evoText, STONES, SPECIES, DEX_ORDER, MOVES, TYPE_COLORS, BALLS, GOODS, STATUS, RARITY, REGIONS, BEHAVIORS, effectiveness, expToNext } from './data.js';

/* ------------------------------------------------------------------ helpers */

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : '');
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const U = n => `calc(var(--u)*${n})`;

function h(tag, cls, html, parent) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  if (parent) parent.appendChild(e);
  return e;
}
const $ = (r, s) => r.querySelector(s);
function txt(e, v) { v = String(v ?? ''); if (e._t !== v) { e._t = v; e.textContent = v; } }
function html(e, v) { if (e._h !== v) { e._h = v; e.innerHTML = v; } }
function show(e, on) { on = !!on; if (e._s !== on) { e._s = on; e.hidden = !on; } }
function cls(e, c, on) { on = !!on; const k = '_c' + c; if (e[k] !== on) { e[k] = on; e.classList.toggle(c, on); } }
function attr(e, a, v) { const k = '_a' + a; v = String(v ?? ''); if (e[k] !== v) { e[k] = v; e.setAttribute(a, v); } }
function cssv(e, p, v) { const k = '_v' + p; if (e[k] !== v) { e[k] = v; e.style.setProperty(p, v); } }
function src(e, v) { if (e._src !== v) { e._src = v; if (v) e.src = v; else e.removeAttribute('src'); } }
function replay(e, c) { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); }

const species = m => SPECIES[typeof m === 'string' ? m : m?.id] || {};
const artOf = m => (m?.shiny && !species(m).base ? `assets/img/shiny/${m.id}.webp` : '') || species(m).art || `assets/img/art/${typeof m === 'string' ? m : m?.id}.webp`;
const iconOf = m => species(m).icon || `assets/img/icon/${typeof m === 'string' ? m : m?.id}.webp`;
const hueCss = (m, full) => m?.shiny && (!full || species(m).base) ? `hue-rotate(${Math.round((species(m).hue || 2) * 57.3)}deg)` : '';
const hueAttr = (m, full) => { const h = hueCss(m, full); return h ? ` style="filter:${h}"` : ''; };
const rar = s => { const r = RARITY[s.rarity]; return r ? `<span class="pk-rar" style="--rc:${r.color}">${r.name}</span>` : ''; };
const stTag = k => STATUS[k] ? `<span class="pk-st" style="--sc:${STATUS[k].color}">${STATUS[k].tag}</span>` : '';
const mvNote = mv => mv.id === 'thunderWave' ? 'Paralyzes' : mv.id === 'teleport' ? 'Evade' : mv.id === 'babyDollEyes' ? 'Lowers Attack' : mv.st ? `${Math.round(100 * mv.st[1])}% ${{ burn: 'burn', poison: 'poison', para: 'paralyze', freeze: 'freeze' }[mv.st[0]]}` : mv.drain ? 'Drains HP' : mv.crit >= 1 ? 'Always crits' : mv.crit ? 'High crit' : '';
const nameOf = m => m?.name || species(m).name || '???';
const typesOf = m => m?.types || species(m).types || [];
const moveOf = m => (typeof m === 'string' ? MOVES[m] : m && (m.name ? m : MOVES[m.id])) || null;
const tcol = t => TYPE_COLORS[t] || '#8a93a6';
const LIGHT_TYPES = new Set(['electric', 'ice', 'steel', 'ground', 'grass', 'bug']);
const dexNo = s => 'No. ' + String(s.dex ?? 0).padStart(4, '0');
const hpInt = v => Math.max(0, Math.ceil(num(v) - 1e-6));
const hpFrac = m => (m && m.maxHp > 0 ? clamp(num(m.hp) / m.maxHp) : 0);
const hpTier = f => (f > 0.5 ? 'g' : f > 0.2 ? 'y' : 'r');

function fmtTime(t) {
  if (t == null) return '—';
  if (typeof t === 'string') return t;
  const s = Math.max(0, Math.floor(num(t)));
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  return hh ? `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${mm}:${String(ss).padStart(2, '0')}`;
}
function fmtClock(t) {
  const mins = Math.floor((((num(t) % 24) + 24) % 24) * 60);
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
}
function fmtDist(d) { d = num(d); return d >= 1000 ? (d / 1000).toFixed(1) + 'km' : Math.round(d) + 'm'; }

/* ------------------------------------------------------------------ icons */

const ICONS = {
  // types
  normal: '<path fill-rule="evenodd" d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 5a4 4 0 1 1 0 8 4 4 0 0 1 0-8z"/>',
  fire: '<path d="M12.5 2c.6 3.6 6.5 6.4 6.5 12.2A7 7 0 0 1 5 14.4c0-2.7 1.4-4.6 2.8-6 .2 1.8.9 2.8 1.9 3.3C9.4 8 10.6 4.6 12.5 2zm-.3 11.2c-.5 1.7-2.7 2.6-2.7 4.6a2.6 2.6 0 0 0 5.2 0c0-1.8-1.6-2.8-2.5-4.6z" fill-rule="evenodd"/>',
  water: '<path d="M12 2.5c3.2 4.4 6.5 8 6.5 12a6.5 6.5 0 0 1-13 0c0-4 3.3-7.6 6.5-12z"/>',
  electric: '<path d="M13.8 2 5 13.5h5.6L9.8 22 19 10h-5.8z"/>',
  grass: '<path d="M20 3.5C10 3.5 4.5 7.5 4.5 14c0 1.5.4 2.8 1 3.8L3.8 20l1.6 1.2 1.7-2.1c1 .6 2.3.9 3.7.9C17.5 20 20.5 13 20 3.5zM8.3 16.4c1.6-3.6 4.2-6.2 7.7-8.2-2.6 2.6-4.6 5.4-6.2 9z" fill-rule="evenodd"/>',
  ice: '<path d="M12 1.5 15 7l-3 3.5L9 7zm0 21L9 17l3-3.5 3 3.5zM2.9 6.7l6.2.2 1.6 4.3-4.6.9zm18.2 10.6-6.2-.2-1.6-4.3 4.6-.9zm0-10.6-3 5.4-4.6-.9 1.6-4.3zM2.9 17.3l3-5.4 4.6.9-1.6 4.3z"/>',
  fighting: '<path d="M6 4h2.6v6H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm4-1h3v7h-3zm4.5.5h3V10h-3zm4.5 2h1a1 1 0 0 1 1 1V12c0 5-3 9-8.5 9C8 21 5 18.5 4.3 15.5L3 12.6c-.3-.7.2-1.1 1-1.1h8.5a1.5 1.5 0 0 1 0 3H9v1.3h4.2c2 0 3.3-1.6 3.3-4.3H19z"/>',
  poison: '<path fill-rule="evenodd" d="M12 3c4.7 0 8 3.2 8 7.5 0 2.6-1.3 4.3-3 5.2V20a1 1 0 0 1-2 0v-2h-1.5v3a1.5 1.5 0 0 1-3 0v-3H9v2a1 1 0 0 1-2 0v-4.3c-1.7-.9-3-2.6-3-5.2C4 6.2 7.3 3 12 3zM8.8 8.5a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zm6.4 0a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z"/>',
  ground: '<path d="M9 5h6l4 14H5zM3.5 11h2.3l-2 8H1zm17 0h-2.3l2 8H23z"/>',
  flying: '<path d="M22 4c-7 0-12 2.5-15 7-1.5 2.2-3 4-5 5 3 3.5 8 4 11.5 2.2 2.3-1.2 3.6-2.6 4.5-4.2-2 .6-4 .8-6 .6 3.6-1.2 6.4-3 8-5.6-2 .8-3.8 1.2-5.8 1.2C17.8 8.8 20.5 6.8 22 4z"/>',
  psychic: '<path fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" d="M12 12.2a1.6 1.6 0 1 1 1.8 1.6 3.8 3.8 0 0 1-4.6-4 5.8 5.8 0 0 1 7.6-4.6A8 8 0 0 1 19 16.5 9 9 0 0 1 6 19"/>',
  bug: '<path d="M11 9v12c-3.6-.5-6-3.6-6-7.2C5 11.3 7.5 9 11 9zm2 0c3.5 0 6 2.3 6 4.8 0 3.6-2.4 6.7-6 7.2zM8 7.5a4 4 0 0 1 8 0z"/>',
  rock: '<path d="m8 4 8-1 5 7-2 9-9 2-7-6 1-6zm1 3-2.5 3.5 4 1.5L14 9zm6.5 4-3 3.5 1 4 3.5-1.5z" fill-rule="evenodd"/>',
  ghost: '<path fill-rule="evenodd" d="M12 2.5c4.7 0 8 3.6 8 8.3V21l-2.7-2-2.6 2.2L12 19l-2.7 2.2L6.7 19 4 21V10.8c0-4.7 3.3-8.3 8-8.3zM9 8.5c-1 0-1.7 1-1.7 2.3S8 13 9 13s1.7-1 1.7-2.2S10 8.5 9 8.5zm6 0c-1 0-1.7 1-1.7 2.3S14 13 15 13s1.7-1 1.7-2.2S16 8.5 15 8.5z"/>',
  dragon: '<path fill-rule="evenodd" d="M3 3l7 3.5L15 2l.5 5.5c3 1 5 3.5 6.5 7l-5 1 2.5 3.5-6-.5L10 22l-1-5-5 1 2-5-4-2 4-2zm10 7.5c0 1.6 1.4 2.6 3.5 2.3-.6-1.6-1.8-2.4-3.5-2.3z"/>',
  dark: '<path d="M14.5 2.5a9.5 9.5 0 1 0 7 13.2A8 8 0 0 1 14.5 2.5z"/>',
  steel: '<path fill-rule="evenodd" d="M12 2.5 20.5 7.3v9.4L12 21.5l-8.5-4.8V7.3zm0 5.7a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z"/>',
  fairy: '<path d="M12 1.5c1 6 4.5 9.5 10.5 10.5-6 1-9.5 4.5-10.5 10.5C11 16.5 7.5 13 1.5 12 7.5 11 11 7.5 12 1.5z"/>',
  // weather
  sun: '<circle cx="12" cy="12" r="5"/><path stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M12 2v2.2M12 19.8V22M2 12h2.2M19.8 12H22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/>',
  moon: '<path d="M14 2.5a9.5 9.5 0 1 0 7.5 13A8 8 0 0 1 14 2.5z"/>',
  rain: '<path d="M7 15a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 7.6 3.8 3.8 0 0 1 17.5 15z"/><path stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="m8 18-1 3m5.5-3-1 3m5.5-3-1 3"/>',
  storm: '<path d="M7 14a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 6.6 3.8 3.8 0 0 1 17.5 14h-2l1-2.5h-5L9.5 14z"/><path d="m12.3 12.5-3 5.5h2.8l-1 5 5-6.5h-3l1.6-4z"/>',
  fog: '<path fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" d="M4 6h13M7 10.5h13M3 15h13M8 19.5h11"/>',
  auto: '<path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M19.5 10A8 8 0 0 0 5 8m-.5 6A8 8 0 0 0 19 16M5 3.5V8h4.5M19 20.5V16h-4.5"/>',
  // markers
  boss: '<path d="M2.5 7.5 7.5 12 12 4l4.5 8 5-4.5L19.5 19h-15z"/>',
  camp: '<path d="M12 3 23 20h-7.5L12 13l-3.5 7H1z"/>',
  target: '<path d="M12 2 22 12 12 22 2 12z"/>',
  lake: '<path fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" d="M2.5 9c2.4-3 4.7-3 7 0s4.7 3 7 0 3.5-2.5 5-1M2.5 16c2.4-3 4.7-3 7 0s4.7 3 7 0 3.5-2.5 5-1"/>',
  pin: '<path fill-rule="evenodd" d="M12 2a7.5 7.5 0 0 1 7.5 7.5C19.5 15 12 22 12 22S4.5 15 4.5 9.5A7.5 7.5 0 0 1 12 2zm0 4.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/>',
  goal: '<path d="m12 2 3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21.1l1.4-7L2 9.3l7-.8z"/>',
  side: '<path d="M9.5 3h5l-1 12h-3zM12 17a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/>',
  // ui
  ball: '<path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM4.1 13h3.5a4.5 4.5 0 0 0 8.8 0h3.5a8 8 0 0 1-15.8 0zM12 9.6a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8z"/>',
  dex: '<path fill-rule="evenodd" d="M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm3 2.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM7 11v8h10v-8z"/>',
  bag: '<path fill-rule="evenodd" d="M9 5V4a3 3 0 0 1 6 0v1h1a5 5 0 0 1 5 5v9a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-9a5 5 0 0 1 5-5zm2 0h2V4a1 1 0 0 0-2 0zM7 14v4h10v-4z"/>',
  map: '<path d="M2 6l6-3 8 3 6-3v15l-6 3-8-3-6 3zm7-.5v12.8l6 2.2V7.7z" fill-rule="evenodd"/>',
  gear: '<path fill-rule="evenodd" d="m10 2h4l.6 2.7 1.6.7 2.4-1.5 2.8 2.8-1.5 2.4.7 1.6 2.4.6v4l-2.7.6-.7 1.6 1.5 2.4-2.8 2.8-2.4-1.5-1.6.7L14 22h-4l-.6-2.7-1.6-.7-2.4 1.5-2.8-2.8 1.5-2.4-.7-1.6L1 13.5v-3l2.4-.6.7-1.6-1.5-2.4 2.8-2.8 2.4 1.5 1.6-.7zm2 6.3a3.7 3.7 0 1 0 0 7.4 3.7 3.7 0 0 0 0-7.4z" transform="translate(1.2 .6) scale(.9)"/>',
  help: '<path fill-rule="evenodd" d="M7 6h10a5 5 0 0 1 4.9 4l1 6a3 3 0 0 1-5.2 2.4L15.5 16h-7l-2.2 2.4A3 3 0 0 1 1.1 16l1-6A5 5 0 0 1 7 6zm0 3v1.5H5.5v2H7V14h2v-1.5h1.5v-2H9V9zm9 .5a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zm2.5 2.3a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z"/>',
  info: '<path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.4 4.5h2.8v2.8h-2.8zm.1 4.5h2.6v6.5h-2.6z"/>',
  warn: '<path fill-rule="evenodd" d="M12 2.5c.7 0 1.3.4 1.7 1l8.5 15c.7 1.3-.2 2.8-1.7 2.8h-17c-1.5 0-2.4-1.5-1.7-2.8l8.5-15c.4-.6 1-1 1.7-1zM10.7 8.5v6.5h2.6V8.5zm0 8v2.5h2.6v-2.5z"/>',
  up: '<path d="M12 2.5 21.5 12h-5.5v4H8v-4H2.5zM8 18h8v3.5H8z"/>',
  eye: '<path fill-rule="evenodd" d="M12 5c5.5 0 9.5 4.5 11 7-1.5 2.5-5.5 7-11 7S2.5 14.5 1 12c1.5-2.5 5.5-7 11-7zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6z"/>',
  eyeoff: '<path d="M12 5c5.5 0 9.5 4.5 11 7-.7 1.2-2 2.8-3.7 4.2l-3.6-3.6A4 4 0 0 0 11.4 8.3L9 5.9C10 5.3 11 5 12 5zM6.2 7.6l2.3 2.3a4 4 0 0 0 5.4 5.4l2.4 2.4C15 18.5 13.6 19 12 19c-5.5 0-9.5-4.5-11-7 .9-1.5 2.8-3.2 5.2-4.4z"/><path stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M4 3.5 20 20.5"/>',
  alpha: '<path fill-rule="evenodd" d="M12 1c1.5 3.5 3 4.5 4.5 5.5L19 3c1.5 3.5 3 7 3 10.5C22 19 17.5 23 12 23S2 19 2 13.5C2 10 3.5 6.5 5 3l2.5 3.5C9 5.5 10.5 4.5 12 1zM6 12c.5 2.5 2.5 4 5 4l-.5-2zm12 0-4.5 2-.5 2c2.5 0 4.5-1.5 5-4z"/>',
  swap: '<path fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" d="M4 8h15m-4.5-4.5L19 8l-4.5 4.5M20 16H5m4.5-4.5L5 16l4.5 4.5"/>',
  star: '<path d="m12 2 3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21.1l1.4-7L2 9.3l7-.8z"/>',
  sound: '<path d="M3 9h4l5.5-5v16L7 15H3z"/><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M16 8.5a5 5 0 0 1 0 7M18.8 5.5a9 9 0 0 1 0 13"/>',
  mute: '<path d="M3 9h4l5.5-5v16L7 15H3z"/><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="m16 9 6 6m0-6-6 6"/>',
  check: '<path fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" d="m5 12.5 4.5 4.5L19 7.5"/>',
  chev: '<path fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" d="m9 5 7 7-7 7"/>',
  cross: '<path fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" d="m6 6 12 12M18 6 6 18"/>',
  tri: '<path d="M5 3.5c0-1 1-1.5 1.9-1L20 10.6c.8.6.8 2.2 0 2.8L6.9 21.5c-.9.5-1.9 0-1.9-1z"/>',
  dodge: '<path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="m5 6 6 6-6 6m7-12 6 6-6 6"/>',
  clock: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.6"/><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M12 7v5l3.5 2"/>',
  exit: '<path fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" d="M10 4H5v16h5m4-13 5 5-5 5m5-5H9"/>',
  box: '<path d="M3 4h18v4.5H3zm1.5 6.5h15V20h-15zM9 13v2h6v-2z" fill-rule="evenodd"/>',
  run: '<path d="M13.5 2 4.5 13.5H11L10 22l9.5-12H13z"/>',
  arrow: '<path d="M12 2 20.5 21 12 16.5 3.5 21z"/>',
  height: '<path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>',
  plus: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  weight: '<path fill-rule="evenodd" d="M12 2.5a3.5 3.5 0 0 1 3.3 4.5H18l3 14H3L6 7h2.7A3.5 3.5 0 0 1 12 2.5zm0 2.3A1.3 1.3 0 1 0 12 7.4a1.3 1.3 0 0 0 0-2.6z"/>',
};
const ic = (n, c = '') => `<svg class="pk-ic ${c}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONS[n] || ICONS.pin}</svg>`;

const pill = t => `<span class="pk-type${LIGHT_TYPES.has(t) ? ' lt' : ''}" style="--tc:${tcol(t)}">${ic(t)}<b>${esc(cap(t))}</b></span>`;
const pills = ts => ts.map(pill).join('');
const tdot = t => `<span class="pk-tdot${LIGHT_TYPES.has(t) ? ' lt' : ''}" style="--tc:${tcol(t)}" title="${esc(cap(t))}">${ic(t)}</span>`;

let svgUid = 0;
function ballSVG(kind = 'poke', c = '') {
  const id = 'pkb' + (++svgUid);
  const top = { premier: '#f9f9f9', fast: '#ff9942', timer: '#45b6ad', poke: '#ee3b32', great: '#2f6fe0', ultra: '#33343c', master: '#8a3fc7', dusk: '#2f8a4a', net: '#2ab0b0', quick: '#3a7ae0' }[kind] || '#ee3b32';
  const deco = {
    great: '<path d="M9 13 19 22M55 13 45 22" stroke="#ee3b32" stroke-width="8" stroke-linecap="round"/>',
    ultra: '<path d="M17 4c-3 10-1 20 6 28M47 4c3 10 1 20-6 28" stroke="#f7c62b" stroke-width="8" fill="none"/>',
    dusk: '<circle cx="32" cy="32" r="20" fill="#1c1c22"/><circle cx="32" cy="32" r="14" fill="#f08a20"/>',
    net: '<path d="M0 4l28 28M16 0l30 30M34 0l30 30M64 4L36 32M48 0L18 32M30 0L0 30" stroke="#12303a" stroke-width="3"/>',
    quick: '<path d="M32 2l10 30H22zM8 10l14 22H10zM56 10L42 32h12z" fill="#f5d020"/>',
    master: '<circle cx="15" cy="19" r="6" fill="#f06aa8"/><circle cx="49" cy="19" r="6" fill="#f06aa8"/>',
  }[kind] || '';
  return `<svg class="pk-ball ${c}" viewBox="0 0 64 64" aria-hidden="true"><defs><clipPath id="${id}"><circle cx="32" cy="32" r="28"/></clipPath></defs>
  <g clip-path="url(#${id})"><rect width="64" height="64" fill="#f4f6fa"/><path d="M0 40c14 14 36 14 64-4v28H0z" fill="#cfd6e3"/><rect width="64" height="32" fill="${top}"/>${deco}<rect y="28.5" width="64" height="7" fill="#1d2436"/><ellipse cx="21" cy="15" rx="8" ry="4.5" fill="#fff" opacity=".45" transform="rotate(-28 21 15)"/></g>
  <circle cx="32" cy="32" r="28" fill="none" stroke="#1d2436" stroke-width="4.5"/><circle cx="32" cy="32" r="9.5" fill="#fff" stroke="#1d2436" stroke-width="4.5"/><circle cx="32" cy="32" r="4" fill="none" stroke="#aab3c5" stroke-width="2"/></svg>`;
}
function potionSVG(c = '') {
  return `<svg class="pk-ball ${c}" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#1d2436" stroke-width="3.5" stroke-linejoin="round">
  <path d="M24 22h16c0 8 10 12 10 24 0 9-6 14-18 14s-18-5-18-14c0-12 10-16 10-24z" fill="#9b6be0"/>
  <path d="M16.5 42c10 4 21 4 31 0 1 9-4 16-15.5 16s-16.5-7-15.5-16z" fill="#7a48c4" stroke="none"/>
  <path d="M24 22h16c0 8 10 12 10 24 0 9-6 14-18 14s-18-5-18-14c0-12 10-16 10-24z" fill="none"/>
  <path d="M27 14 14 20l2 5 12-4z" fill="#e9edf5"/><rect x="25" y="6" width="20" height="12" rx="4" fill="#f4f6fa"/><rect x="26" y="18" width="12" height="7" rx="2" fill="#5cc98a"/></g>
  <path d="M32 36v14M25 43h14" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg>`;
}

const ITEMS = {
  poke: { name: 'Poké Ball', img: 'assets/img/poke-ball.png', cat: 'Poké Balls', desc: 'A device for catching wild Pokémon. It is thrown like a ball at the target.' },
  great: { name: 'Great Ball', img: 'assets/img/great-ball.png', cat: 'Poké Balls', desc: 'A good, high-performance Ball that provides a higher catch rate than a standard Poké Ball.' },
  ultra: { name: 'Ultra Ball', img: 'assets/img/ultra-ball.png', cat: 'Poké Balls', desc: 'An ultra-performance Ball that provides a higher catch rate than a Great Ball.' },
  master: { name: 'Master Ball', img: 'assets/img/master-ball.png', cat: 'Poké Balls', desc: 'The best Ball with the ultimate level of performance. It will catch any wild Pokémon without fail.' },
  potion: { name: 'Potion', img: 'assets/img/potion.png', cat: 'Medicine', desc: 'A spray-type medicine for treating wounds. It restores the HP of one Pokémon.' },
  superpotion: { name: 'Super Potion', img: 'assets/img/super-potion.png', cat: 'Medicine', desc: 'A spray-type medicine for treating wounds. It restores a good amount of HP to one Pokémon.' },
  revive: { name: 'Revive', img: 'assets/img/revive.png', cat: 'Medicine', desc: 'A medicine that revives a fainted Pokémon.' },
  razz: { name: 'Razz Berry', img: 'assets/img/razz-berry.png', cat: 'Berries', desc: 'A Berry that makes it easier to catch wild Pokémon.' },
  oran: { name: 'Oran Berry', img: 'assets/img/oran-berry.png', cat: 'Berries', desc: 'A Berry that restores a little HP.' },
};
const itemKey = k => { const n = String(k).toLowerCase().replace(/[-_ ]|ball|berry/g, ''); return n === 'potions' ? 'potion' : n; };
function itemInfo(k) {
  const b = BALLS[k], g = GOODS[k], i = g || ITEMS[itemKey(k)];
  return { name: b?.name || i?.name || cap(String(k)), img: b?.icon || g?.icon || i?.img || '', cat: i?.cat || (b ? 'Poké Balls' : 'Items'), desc: b?.desc || i?.desc || '', mul: b?.mul };
}
// The shipped item sprites are 30px pixel art; draw crisp vector versions of the core items.
function itemArt(k, c = '') {
  const n = itemKey(k);
  if (BALLS[n] || ['poke', 'great', 'ultra', 'master'].includes(n)) return ballSVG(n, c);
  if (n === 'potion') return potionSVG(c);
  const i = itemInfo(k);
  return i.img ? `<img class="pk-ball px ${c}" src="${i.img}" alt="">` : ic('bag', c);
}
const isBall = k => !!BALLS[k] || ['poke', 'great', 'ultra', 'master'].includes(itemKey(k));

const rawKey = k => `<kbd class="pk-key">${esc(k)}</kbd>`;
const key = (k, ctx = 'menu') => INPUT.pad && padFor(k, ctx) ? glyph(padFor(k, ctx)) : rawKey(ctx === 'menu' ? k : keyName(k));
const fixKey = (k, ctx) => `<span class="pk-fk" data-fk="${k}" data-ctx="${ctx}">${key(k, ctx)}</span>`;
const mouseKey = side => `<kbd class="pk-key mouse ${side}"><i></i></kbd>`;

/* ------------------------------------------------------------------ static content */

const CONTROLS = [
  { title: 'Exploration', icon: 'map', rows: [
    [['W', 'A', 'S', 'D'], 'Move'], [['Mouse'], 'Look around'], [['Shift'], 'Sprint / boost'], [['C'], 'Crouch / sneak', 'Descend while flying'], [['Space'], 'Jump', 'Climb while flying'],
    [['E'], 'Talk / interact / ride / land', 'Left click also talks'], [['V'], 'Take flight'], [['B'], 'Switch mount'], [['T'], 'Skip time']] },
  { title: 'Catching', icon: 'ball', rows: [
    [['RMB'], 'Aim (hold)'], [['LMB'], 'Throw ball', 'Only while aiming. Or press X'], [['G'], 'Cycle ball'], [['Q'], 'Send out / recall partner']] },
  { title: 'Battle', icon: 'fighting', rows: [
    [['1', '2', '3', '4'], 'Use moves'], [['Space'], 'Dodge', 'Dodge at the last instant to counter'], [['K'], 'Team-up attack'], [['F'], 'Lock on'], [['R'], 'Switch party member'], [['H'], 'Use Potion'], [['Q'], 'Run away']] },
  { title: 'Menus', icon: 'dex', rows: [
    [['Tab'], 'Open menu'], [['P'], 'Pokédex'], [['M'], 'Map & fast travel'], [['J'], 'Journal & mounts'], [['/'], 'Search in menus'], [['Q', 'R'], 'Switch menu tab'], [['Esc'], 'Back / close']] },
];
const PAD_CONTROLS = [
  { title: 'Exploration', icon: 'map', rows: [[['LS'], 'Move'], [['RS'], 'Look around'], [['L3'], 'Sprint', 'Or hold RB while riding'], [['X'], 'Crouch / sneak'], [['B'], 'Jump'], [['A'], 'Talk / interact / ride'], [['Y'], 'Take flight', 'A climb, LT descend, RT boost, B land'], [['Down'], 'Switch mount'], [['Up'], 'Skip time']] },
  { title: 'Catching', icon: 'ball', rows: [[['LT'], 'Aim (hold)'], [['RT'], 'Throw ball'], [['LB'], 'Cycle ball'], [['RB'], 'Send out / recall partner']] },
  { title: 'Battle', icon: 'fighting', rows: [[['X', 'Y', 'B', 'A'], 'Use moves'], [['RB'], 'Dodge', 'Dodge at the last instant to counter'], [['LB'], 'Team-up attack'], [['R3'], 'Lock on'], [['Right'], 'Switch party member'], [['Left'], 'Use Potion'], [['Down'], 'Run away']] },
  { title: 'Menus', icon: 'dex', rows: [[['Start'], 'Open menu'], [['Back'], 'Map & fast travel'], [['Dpad'], 'Navigate'], [['A'], 'Select'], [['B'], 'Back / close'], [['LB', 'RB'], 'Switch menu tab'], [['Y'], 'Filters & sorting']] },
];
const keyAny = (k, g) => INPUT.pad ? glyph(g === 'Exploration' || g === 'Catching' ? BIND.pad[k] || k : k) : (k === 'LMB' ? mouseKey('l') + '<span class="pk-kl">Left</span>' : k === 'RMB' ? mouseKey('r') + '<span class="pk-kl">Right</span>' : rawKey(g === 'Menus' && (k === 'Q' || k === 'R') ? k : keyName(k)));
const cgroup = g => `<section class="pk-cgroup"><h3>${ic(g.icon)}${g.title}</h3>${g.rows.map(([ks, l, sub]) =>
  `<div class="pk-crow"><span class="pk-ckeys">${ks.map(k => keyAny(k, g.title)).join('')}</span><span class="pk-clabel">${l}${sub ? `<small>${sub}</small>` : ''}</span></div>`).join('')}</section>`;
const splitRows = C => C.map(g => g.title !== 'Battle' ? g : { ...g, rows: g.rows.flatMap(r => r[1] !== 'Dodge' ? [r] : [[r[0], 'Pokémon dodge', 'At the last instant to counter'], [[INPUT.pad ? 'L3' : 'N'], 'Trainer roll']]) });
const controlsHTML = () => { let C = INPUT.pad ? PAD_CONTROLS : CONTROLS; if (INPUT.split) C = splitRows(C); return `<div class="pk-controls"><div>${cgroup(C[0])}${cgroup(C[1])}</div><div>${cgroup(C[2])}${cgroup(C[3])}</div></div>`; };

const HINTS = {
  explore: [[['Shift'], 'Sprint'], [['C'], 'Sneak'], [['RMB'], 'Aim'], [['Q'], 'Partner'], [['E'], 'Ride'], [['V'], 'Fly'], [['J'], 'Journal'], [['Tab'], 'Menu']],
  fly: [[['Space'], 'Climb'], [['C'], 'Descend'], [['Shift'], 'Boost'], [['B'], 'Switch'], [['E'], 'Land'], [['M'], 'Map']],
  aim: [[['LMB'], 'Throw'], [['G'], 'Cycle ball'], [['C'], 'Sneak'], [['Q'], 'Partner']],
  battle: [[['1–4'], 'Moves'], [['F'], 'Lock on'], [['R'], 'Switch'], [['RMB'], 'Aim'], [['Q'], 'Recall'], [['Tab'], 'Menu']],
  arcanine: [[['Shift'], 'Gallop'], [['Space'], 'Jump'], [['B'], 'Switch'], [['V'], 'Fly'], [['E'], 'Dismount'], [['M'], 'Map']],
  lapras: [[['Shift'], 'Swim faster'], [['E'], 'Dismount'], [['M'], 'Map']],
};
const hintKey = (k, ctx) => INPUT.pad && padFor(k, ctx) ? glyph(padFor(k, ctx)) : (k === 'LMB' ? mouseKey('l') : k === 'RMB' ? mouseKey('r') : rawKey(keyName(k)));

const TABS = [['party', 'Party', 'ball'], ['box', 'Box', 'box'], ['dex', 'Pokédex', 'dex'], ['bag', 'Bag', 'bag'], ['journal', 'Journal', 'target'], ['map', 'Map', 'map'], ['settings', 'Settings', 'gear'], ['help', 'Controls', 'help']];
const WEATHERS = ['auto', 'clear', 'rain', 'storm', 'fog'];
const TIMES = [['Dawn', 6, 'sun'], ['Noon', 12, 'sun'], ['Dusk', 18.5, 'sun'], ['Night', 22, 'moon']];
const STAT_NAMES = ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];
const KIND_NAMES = { dash: 'Melee', shot: 'Shot', beam: 'Beam', strike: 'Strike', nova: 'Area', volley: 'Volley' };
const POI_NAMES = { goal: 'Objective', side: 'Quest', boss: 'Boss', camp: 'Camp', target: 'Legendary', lake: 'Water', pin: 'Landmark' };
const TYPE_OPTS = [['', 'All types'], ...Object.keys(TYPE_COLORS).sort().map(t => [t, cap(t)])];
const RAR_OPTS = [['', 'Any rarity'], ...Object.keys(RARITY).map(k => [k, RARITY[k].name])];
const REG_OPTS = [['', 'All regions'], ...Object.keys(REGIONS).map(k => [k, REGIONS[k].name])];
const FILTERS = {
  party: [['type', TYPE_OPTS], ['rar', RAR_OPTS], ['flag', [['', 'Any'], ['shiny', 'Shiny'], ['hurt', 'Needs healing'], ['ready', 'Ready to fight']]], ['sort', [['', 'Sort: Default'], ['lv', 'Level'], ['name', 'Name'], ['rar', 'Rarity'], ['dex', 'Dex no.']]]],
  dex: [['st', [['', 'All'], ['caught', 'Caught'], ['seen', 'Seen'], ['unseen', 'Unseen']]], ['type', TYPE_OPTS], ['reg', REG_OPTS], ['rar', RAR_OPTS], ['time', [['', 'Any time'], ['d', 'Day only'], ['n', 'Night only'], ['w', 'Weather']]], ['sort', [['', 'Sort: Dex no.'], ['name', 'Name'], ['rar', 'Rarity'], ['bst', 'Total stats']]]],
};
FILTERS.box = FILTERS.party;
const rank = s => RARITY[s.rarity]?.rank || 0;
const inReg = (s, r) => s.biome === r || s.also?.includes(r);
const matches = (s, f, name) => { const q = (f.q || '').trim().toLowerCase(); return (!q || (name || s.name).toLowerCase().includes(q) || String(s.dex) === q || s.types.includes(q)) && (!f.type || s.types.includes(f.type)) && (!f.rar || s.rarity === f.rar); };
const filtering = f => !!(f && (f.q || f.type || f.rar || f.flag || f.st || f.reg || f.time));
const weatherIcon = (w, t = 12) => (w === 'clear' || !w ? (t >= 6 && t < 19 ? 'sun' : 'moon') : ICONS[w] ? w : 'sun');

const COMPASS_W = 420, COMPASS_SPAN = 160; // design units, degrees visible
const PPD = COMPASS_W / COMPASS_SPAN;

function injectFonts() {
  if (document.getElementById('pk-fonts')) return;
  const f = (fam, file, w, st = 'normal') => `@font-face{font-family:'${fam}';src:url('assets/fonts/${file}.woff2') format('woff2');font-weight:${w};font-style:${st};font-display:swap}`;
  const s = h('style');
  s.id = 'pk-fonts';
  s.textContent = f('PK Nunito', 'nunito', '200 1000') + f('PK Nunito', 'nunito-italic', '200 1000', 'italic') + f('PK Logo', 'lilita-one', '400') + f('PK Serif', 'cinzel', '400 900');
  document.head.appendChild(s);
}

function logoSVG() {
  // Each letter placed by hand on a gentle arch, like the classic wordmark.
  const L = [['P', 92, 168, -9, 1.18], ['o', 196, 160, -5, 1], ['k', 282, 150, -3, 1.08], ['é', 370, 150, 1, 1], ['m', 478, 154, 3, 1], ['o', 590, 160, 6, 1], ['n', 680, 168, 9, 1.08]];
  const layer = (attrs, dy = 0) => `<g ${attrs}>${L.map(([ch, x, y, r, s]) => `<text transform="translate(${x} ${y + dy}) rotate(${r}) scale(${s})" text-anchor="middle">${ch}</text>`).join('')}</g>`;
  let ext = '';
  for (let d = 16; d > 0; d -= 4) ext += layer('fill="#16306e" stroke="#16306e" stroke-width="30"', d);
  return `<svg class="pk-logo-svg" viewBox="0 -10 780 230" role="img" aria-label="Pokémon"><defs><linearGradient id="pkLogoG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff27a"/><stop offset=".45" stop-color="#ffd21f"/><stop offset="1" stop-color="#f7a90c"/></linearGradient></defs>
  <g font-family="'PK Logo','Arial Rounded MT Bold',sans-serif" font-size="168" stroke-linejoin="round" stroke-linecap="round">
  ${layer('fill="#0e1f4d" stroke="#0e1f4d" stroke-width="40"', 18)}${layer('fill="#0e1f4d" stroke="#0e1f4d" stroke-width="40"')}
  ${ext}${layer('fill="#2f5fc0" stroke="#2f5fc0" stroke-width="28"')}${layer('fill="#3f74d8" stroke="#3f74d8" stroke-width="16"')}
  ${layer('fill="url(#pkLogoG)" stroke="#c97a00" stroke-width="3"')}</g></svg>`;
}

/* ------------------------------------------------------------------ HP bar */

class Bar {
  constructor(parent, c = '') {
    this.el = h('div', 'pk-bar ' + c, '<i class="trail"></i><i class="fill"></i>', parent);
    this.trail = this.el.children[0]; this.fill = this.el.children[1];
    this.v = -1;
  }
  set(f, instant) {
    f = Math.round(clamp(f) * 500) / 500;
    if (f === this.v && !instant) return;
    const up = f > this.v;
    const jump = instant || this.v < 0;
    this.v = f;
    const t = `scaleX(${f})`;
    if (jump || up) {
      this.trail.style.transition = 'none';
      if (jump) this.fill.style.transition = 'none';
      this.trail.style.transform = t; this.fill.style.transform = t;
      void this.trail.offsetWidth;
      this.trail.style.transition = ''; this.fill.style.transition = '';
    } else {
      this.fill.style.transform = t; this.trail.style.transform = t;
    }
    attr(this.el, 'data-t', hpTier(f));
  }
}
const barHTML = (f, c = '') => `<div class="pk-bar ${c}" data-t="${hpTier(f)}"><i class="fill" style="transform:scaleX(${clamp(f).toFixed(3)})"></i></div>`;

/* ------------------------------------------------------------------ UI */

export class UI {
  constructor(root, cb = {}) {
    injectFonts();
    this.cb = cb || {};
    this.root = root || document.body;
    const el = this.el = h('div', 'pk-ui', null, this.root);
    this._timers = {};
    this._hud = false; this._open = false; this._battle = false; this._boss = false;
    this._mount = null; this._reticle = null; this._time = 12; this._leadUid = null; this._leadIdx = 0;
    this._counts = {}; this._sel = 'poke';
    this._build();
    this._onKey = this._onKey.bind(this);
    window.addEventListener('keydown', this._onKey, true);
    this._measure();
    window.addEventListener('resize', () => this._measure());
  }

  _measure() {
    this.vw = window.innerWidth; this.vh = window.innerHeight;
    this.u = clamp(Math.min(this.vh / 720, this.vw / 1280), 0.7, 2.2);
  }
  _call(n, ...a) { const f = this.cb[n]; if (typeof f === 'function') return f(...a); }
  _sfx(n) { this._call('onSfx', n); }
  _later(k, ms, fn) { clearTimeout(this._timers[k]); this._timers[k] = setTimeout(fn, ms); }

  /* ---------------------------------------------------------- construction */
  _build() {
    const el = this.el;
    this.lowHp = h('div', 'pk-lowhp', null, el);
    this.dmg = h('div', 'pk-dmgflash', null, el);

    // world-anchored
    this.world = h('div', 'pk-layer pk-world', null, el);
    this._buildTarget();
    this.reticle = h('div', 'pk-reticle', `<div class="r-aim"><i></i><i></i><i></i><i></i><b></b></div><div class="r-lock"><i></i><i></i><i></i><i></i><b></b></div>`, this.world);
    show(this.reticle, false); show(this.world, false);
    this.pops = h('div', 'pk-layer pk-world', null, el);

    // HUD
    const hud = this.hud = h('div', 'pk-layer pk-hud', null, el);
    show(hud, false);

    // top-left objective
    this.obj = h('div', 'pk-obj', `<div class="pk-zone">${ic('pin')}<span></span></div>
      <div class="pk-objbox"><div class="pk-objhead">${ic('target')}Objective</div><div class="pk-objtext"></div></div>`, hud);
    this.zoneTxt = $(this.obj, '.pk-zone span'); this.zoneRow = $(this.obj, '.pk-zone');
    this.objBox = $(this.obj, '.pk-objbox'); this.objTxt = $(this.obj, '.pk-objtext');
    show(this.zoneRow, false); show(this.objBox, false);

    // top-center stack
    const top = this.topStack = h('div', 'pk-top', null, hud);
    let ticks = '';
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let d = -90; d <= 450; d += 15) {
      const n = names[((d % 360) + 360) % 360];
      const x = U(((d + 90) * PPD).toFixed(2));
      ticks += n ? `<span class="tk ${n.length === 1 ? 'maj' : 'min'}${n === 'N' ? ' north' : ''}" style="left:${x}">${n}</span>` : `<span class="tk dot" style="left:${x}"></span>`;
    }
    this.compass = h('div', 'pk-compass', `<div class="pk-cwin"><div class="pk-cstrip">${ticks}</div></div><div class="pk-cmarks"></div><i class="pk-cneedle"></i>`, top);
    this.cstrip = $(this.compass, '.pk-cstrip'); this.cmarks = $(this.compass, '.pk-cmarks'); this.marks = [];

    this.boss = h('div', 'pk-boss', `<div class="pk-bosstitle"></div><div class="pk-bossname"><span></span><em class="pk-phase"></em></div><div class="pk-bossbar"><i class="cap l"></i><div class="slot"></div><i class="cap r"></i></div>`, top);
    this.bossBar = new Bar($(this.boss, '.slot'), 'boss');
    this.bossName = $(this.boss, '.pk-bossname span'); this.bossTitle = $(this.boss, '.pk-bosstitle'); this.bossPhase = $(this.boss, '.pk-phase');
    show(this.boss, false);

    this.enemy = this._fighter(top, 'enemy');
    show(this.enemy.el, false);

    this.stealth = h('div', 'pk-stealth', `<div class="pk-st-eye"><svg class="ring" viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="bg"/><circle cx="20" cy="20" r="17" class="fg" pathLength="100"/></svg><span class="g"></span></div><div class="pk-st-txt"><b></b><div class="pk-st-meter"><i></i></div></div>`, top);
    this.stRing = $(this.stealth, '.fg'); this.stIcon = $(this.stealth, '.g'); this.stTxt = $(this.stealth, 'b'); this.stMeter = $(this.stealth, '.pk-st-meter i');
    show(this.stealth, false);

    // top-right clock
    this.clock = h('div', 'pk-status', `<div class="pk-clock"><span class="w"></span><b class="t">--:--</b><span class="wl"></span></div><div class="pk-dexc">${ic('ball')}<b></b><span></span></div>`, hud);
    this.wIcon = $(this.clock, '.w'); this.tTxt = $(this.clock, '.t'); this.wLbl = $(this.clock, '.wl');
    this.dexC = $(this.clock, '.pk-dexc'); this.dexN = $(this.dexC, 'b'); this.dexT = $(this.dexC, 'span');
    show(this.dexC, false);

    // party
    this.partyEl = h('div', 'pk-party', null, hud);
    this.slots = [];
    for (let i = 0; i < 6; i++) {
      const s = h('div', 'pk-slot empty', `<div class="pic"><img alt="" draggable="false"></div><div class="info"><div class="lv"><small>Lv.</small><b></b></div></div><i class="tag">${ic('tri')}</i>`, this.partyEl);
      this.slots.push({ el: s, img: $(s, 'img'), lv: $(s, 'b'), bar: new Bar($(s, '.info'), 'mini') });
    }

    // bottom-left stack
    const bl = this.bl = h('div', 'pk-bl', null, hud);
    this.stam = h('div', 'pk-stam', `<div class="pk-mount"><img alt=""><span></span></div><div class="pk-stamrow">${ic('run')}<div class="pk-stambar"><i></i></div></div>`, bl);
    this.mountEl = $(this.stam, '.pk-mount'); this.mountImg = $(this.mountEl, 'img'); this.mountTxt = $(this.mountEl, 'span');
    this.stamFill = $(this.stam, '.pk-stambar i');
    show(this.mountEl, false);
    this.hints = h('div', 'pk-hints', null, bl);
    this.ally = this._fighter(bl, 'ally');
    show(this.ally.el, false);

    // bottom-right stack
    const br = this.br = h('div', 'pk-br', null, hud);
    const brow = h('div', 'pk-brow', null, br);
    this.items = h('div', 'pk-items', `<div class="pk-potion"><span class="ia">${itemArt('potion')}</span><b></b>${fixKey('H', 'world')}</div>
      <div class="pk-ballsel"><div class="pk-ballname"><span></span>${fixKey('G', 'world')}</div><div class="pk-ballrow"><div class="side prev"></div><div class="main"><div class="ia"></div><b class="cnt"></b></div><div class="side next"></div></div></div>`, brow);
    this.potEl = $(this.items, '.pk-potion'); this.potN = $(this.potEl, 'b');
    this.ballName = $(this.items, '.pk-ballname span'); this.ballMain = $(this.items, '.main'); this.ballArt = $(this.ballMain, '.ia'); this.ballCnt = $(this.ballMain, '.cnt');
    this.ballPrev = $(this.items, '.prev'); this.ballNext = $(this.items, '.next');
    show(this.items, false);

    this.movesEl = h('div', 'pk-moves', null, br);
    this.moves = [];
    for (let i = 0; i < 4; i++) {
      const m = h('div', 'pk-move', `<div class="sweep"></div><div class="mk"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="bg"/><circle cx="20" cy="20" r="17" class="fg" pathLength="100"/></svg><b>${i + 1}</b><em class="mcd"></em><em class="mfar">Far</em></div>
        <div class="mb"><div class="mn"></div><div class="ms"><span class="mt"></span><span class="me"></span></div></div>`, this.movesEl);
      this.moves.push({ el: m, ring: $(m, '.fg'), name: $(m, '.mn'), type: $(m, '.mt'), eff: $(m, '.me'), cd: $(m, '.mcd'), v: -1 });
    }
    this.dodge = h('div', 'pk-dodge', `<div class="dk"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="bg"/><circle cx="20" cy="20" r="17" class="fg" pathLength="100"/></svg>${ic('dodge')}</div><span>Dodge</span>${fixKey('Space', 'battle')}`);
    brow.prepend(this.dodge); show(this.dodge, false);
    this.dodgeRing = $(this.dodge, '.fg');
    this.roll = h('div', 'pk-dodge roll', `<div class="dk"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="bg"/><circle cx="20" cy="20" r="17" class="fg" pathLength="100"/></svg>${ic('run')}</div><span>Roll</span>${fixKey('N', 'battle')}`); brow.prepend(this.roll); show(this.roll, false); this.rollRing = $(this.roll, '.fg');
    show(this.movesEl, false);

    // bottom-center
    this.prompt = h('div', 'pk-prompt', `<kbd class="pk-key big"></kbd><span></span>`, hud);
    this.promptKey = $(this.prompt, 'kbd'); this.promptTxt = $(this.prompt, 'span');
    show(this.prompt, false);

    // transient overlays
    this.fx = h('div', 'pk-layer pk-fx', null, el);
    this.banner = h('div', 'pk-banner', '<div class="nm"></div><div class="rule"><i></i>' + ic('ball') + '<i></i></div><div class="sub"></div>', this.fx);
    this.toasts = h('div', 'pk-toasts', null, this.fx);
    this.catchEl = h('div', 'pk-catch', null, this.fx);
    this.sayEl = h('div', 'pk-say', `<div class="pk-sayin"><span class="a"></span><span class="b"></span></div><i class="more">${ic('tri')}</i>`, this.fx);
    this.sayA = $(this.sayEl, '.a'); this.sayB = $(this.sayEl, '.b');
    for (const e of [this.banner, this.catchEl, this.sayEl]) show(e, false);

    this.lb = h('div', 'pk-letterbox', '<i class="t"></i><i class="b"></i>', el);
    this.intro = h('div', 'pk-intro', '<div class="band"><div class="slash"></div><div class="in"><div class="ti"></div><div class="nm"></div><div class="ln"></div></div></div>', el);
    show(this.intro, false);
    this.wipe = h('div', 'pk-wipe', '<i class="fl"></i><div class="bars">' + '<i></i>'.repeat(6) + '</div><div class="emb">' + ballSVG('poke') + '</div>', el);
    show(this.wipe, false);

    this._buildMenu();
    this._buildTitle();
    this.endEl = h('div', 'pk-layer pk-end', null, el); show(this.endEl, false);
    this.endEl.addEventListener('click', () => this._endDone());
    this.fadeEl = h('div', 'pk-layer pk-fade', null, el);
    this.capEl = h('div', 'pk-caption', '<div class="t"></div><div class="s"></div>', el);
    this.loadEl = h('div', 'pk-layer pk-load', `<div class="pk-loadbg">${ic('ball')}</div><div class="pk-loadin"><div class="spin">${ballSVG('poke')}</div><div class="shadow"></div>
      <div class="pk-loadbar"><i></i></div><div class="pk-loadrow"><span class="lt"></span><b class="lp"></b></div></div>`, el);
    this.loadFill = $(this.loadEl, '.pk-loadbar i'); this.loadTxt = $(this.loadEl, '.lt'); this.loadPct = $(this.loadEl, '.lp');
    show(this.loadEl, false);
    this._syncHints();
  }

  _fighter(parent, side) {
    const el = h('div', 'pk-fighter ' + side, `<div class="pic"><img alt="" draggable="false"></div><div class="body">
      <div class="row1"><span class="al">${ic('alpha')}</span><span class="nm"></span><span class="lv"><small>Lv.</small><b></b></span><span class="sts"></span></div>
      <div class="row2"><span class="hpl">HP</span><div class="slot"></div></div>
      <div class="row3"><span class="types"></span><span class="num"><b></b><small></small></span></div>
      ${side === 'ally' ? '<div class="exp"><i></i></div>' : ''}</div>`, parent);
    return { el, sts: $(el, '.sts'), img: $(el, 'img'), nm: $(el, '.nm'), lv: $(el, '.lv b'), types: $(el, '.types'), n: $(el, '.num b'), max: $(el, '.num small'), exp: $(el, '.exp i'), bar: new Bar($(el, '.slot'), 'big'), id: null };
  }
  _setFighter(f, m, alpha) {
    if (!m) return;
    const id = (m.uid || '') + m.id;
    const fresh = id !== f.id;
    if (fresh) { f.id = id; src(f.img, iconOf(m)); f.img.style.filter = hueCss(m); cssv(f.el, '--tc', tcol(typesOf(m)[0])); }
    txt(f.nm, nameOf(m)); txt(f.lv, m.level ?? '');
    const tk = typesOf(m).join();
    if (f.tk !== tk) { f.tk = tk; f.types.innerHTML = pills(typesOf(m)); }
    const fr = hpFrac(m);
    if (!fresh && f.bar.v - fr > 0.004) this._hit(f.el);
    f.bar.set(fr, fresh);
    txt(f.n, hpInt(m.hp)); txt(f.max, ' / ' + hpInt(m.maxHp));
    cls(f.el, 'alpha', alpha); cls(f.el, 'low', fr <= 0.2);
    if (f.exp) { const cost = expToNext(m), e = cost ? clamp(num(m.exp) / cost) : 1; cssv(f.exp, 'transform', `scaleX(${e.toFixed(3)})`); }
  }

  _hit(el) { const n = performance.now(); if (n - (el._hitAt || 0) > 350) { el._hitAt = n; replay(el, 'hit'); } }

  _buildTarget() {
    const t = this.tgt = h('div', 'pk-target', `<div class="in">
      <div class="st"><span class="s-alert">?</span><span class="s-hostile">!</span><span class="s-sleep"><i>Z</i><i>z</i><i>z</i></span></div>
      <div class="plate"><div class="r1"><span class="al">${ic('alpha')}</span><span class="cg">${ballSVG('poke')}</span><span class="nm"></span><span class="lv"><small>Lv.</small><b></b></span></div>
      <div class="r2"><span class="types"></span><div class="slot"></div></div></div>
      <div class="catch"><span class="ci"></span><span class="pips"><i></i><i></i><i></i><i></i></span><b></b><span class="oor">Out of range</span></div>
      <i class="ptr"></i></div>`, this.world);
    this.T = { in: $(t, '.in'), nm: $(t, '.nm'), lv: $(t, '.lv b'), types: $(t, '.types'), bar: new Bar($(t, '.slot'), 'mini'), c: $(t, '.catch'), ci: $(t, '.ci'), cn: $(t, '.catch b'), pips: [...t.querySelectorAll('.pips i')], id: null };
    show(t, false);
  }

  /* ---------------------------------------------------------- loading & title */
  setLoading(frac, text) {
    const f = clamp(num(frac));
    clearTimeout(this._timers.load); clearTimeout(this._timers.loadHide);
    this._loading = true;
    this.loadEl.classList.remove('out');
    show(this.loadEl, true);
    cssv(this.loadFill, 'transform', `scaleX(${f})`);
    txt(this.loadPct, Math.round(f * 100) + '%');
    if (text != null) txt(this.loadTxt, text);
    if (f >= 1) this._later('load', 600, () => this._hideLoading());
  }
  _hideLoading() {
    if (!this._loading) return;
    this._loading = false;
    clearTimeout(this._timers.load);
    this.loadEl.classList.add('out');
    this._later('loadHide', 450, () => show(this.loadEl, false));
  }

  _buildTitle() {
    this.title = h('div', 'pk-layer pk-title', `<div class="veil"></div>
      <div class="pk-logo">${logoSVG()}<div class="pk-sub"><i class="wing l"></i><div class="st"><span class="l1">Legends:</span><span class="l2">Skyreach</span></div><i class="wing r"></i></div></div>
      <div class="pk-press"><span>Press ${fixKey('Enter', 'menu')}</span></div>
      <div class="pk-tmenu"></div>
      <div class="pk-thelp" hidden><div class="pk-thelp-in"><header><h2>${ic('help')}Controls</h2><button class="pk-btn" data-act="closehelp">${fixKey('Esc', 'menu')}Back</button></header>${controlsHTML()}</div></div>
      <div class="pk-tfoot">A free, unofficial fan game made for fun and never for profit. Not affiliated with or endorsed by Nintendo, Creatures Inc., GAME FREAK or The Pokémon Company.<br>Pokémon and all related names are trademarks of their respective owners.</div>`, this.el);
    this.tmenu = $(this.title, '.pk-tmenu'); this.thelp = $(this.title, '.pk-thelp');
    show(this.title, false);
    this.title.addEventListener('click', e => {
      if (this._tstage === 'press') return this._titleAdvance();
      if (this._tstage === 'help') { if (e.target.closest('[data-act=closehelp]') || !e.target.closest('.pk-thelp-in')) this._titleHelp(false); return; }
      const b = e.target.closest('[data-t]');
      if (b) { this._ti = +b.dataset.t; this._titleSelect(); }
    });
    this.tmenu.addEventListener('mousemove', e => {
      const b = e.target.closest('[data-t]');
      if (b && !b.disabled && +b.dataset.t !== this._ti) { this._ti = +b.dataset.t; this._sfx('uiMove'); this._titleFocus(); }
    });
  }
  showTitle({ slots }) {
    this._hideLoading();
    const hints = { casual: 'Party EXP from the start', classic: 'Earn EXP Share after Chapter 1', veteran: 'Assign EXP Share to one partner' };
    this._titems = slots.map(({ mode, active, level, invalid, recovered }) => ({
      id: level ? 'continue' : 'new', mode, off: invalid, label: profiles[mode].label, hint: level && active && mode !== active && profiles[active] ? 'Playing on ' + profiles[active].label : hints[mode],
      action: invalid ? 'Check save' : level ? (recovered ? 'Recover' : 'Continue') + ' · Lv. ' + level : 'New game'
    }));
    this._titems.push({ id: 'controls', label: 'Controls' }, { id: 'files', label: 'Save files' });
    this.tmenu.innerHTML = this._titems.map((t, i) => '<button class="pk-tbtn' + (t.mode ? ' campaign' : '') + '" data-t="' + i + '" ' + (t.off ? 'disabled' : '') + ' style="--i:' + i + '"><span class="cur">' + ic('ball') + '</span><span class="lb">' + t.label + (t.hint ? '<small>' + t.hint + '</small>' : '') + '</span>' + (t.action ? '<span class="slot-state">' + t.action + '</span>' : '') + '</button>').join('');
    this._ti = slots.findIndex(s => s.last && !s.invalid);
    if (this._ti < 0) this._ti = this._titems.findIndex(t => !t.off);
    this._titleFocus();
    this._setStage('press');
    this._guard = performance.now();
    show(this.title, true);
    replay(this.title, 'enter');
  }
  hideTitle() { show(this.title, false); this._tstage = null; this._hideLoading(); }
  _setStage(s) { this._tstage = s; this.title.dataset.stage = s; this.thelp.hidden = s !== 'help'; }
  _titleAdvance() { this._sfx('uiSelect'); this._setStage('menu'); }
  _titleHelp(on) { this._sfx(on ? 'uiOpen' : 'uiBack'); this._setStage(on ? 'help' : 'menu'); }
  _titleFocus() { [...this.tmenu.children].forEach((b, i) => b.classList.toggle('focus', i === this._ti)); }
  _titleSelect() {
    const t = this._titems[this._ti];
    if (!t || t.off) return this._sfx('uiBack');
    if (t.id === 'files') return this._call('onFiles');
    if (t.id === 'controls') return this._titleHelp(true);
    this._sfx('uiSelect');
    this._setStage('done');
    this._call('onStart', t.id, t.mode);
  }
  _titleKey(k, e) {
    const ok = k === 'ok';
    if (this._tstage === 'press') { if (ok || k === 'space') { e.preventDefault(); if (!e.repeat) this._titleAdvance(); } return; }
    if (this._tstage === 'help') { if (ok || k === 'back' || k === 'space') { e.preventDefault(); if (!e.repeat) this._titleHelp(false); } return; }
    if (this._tstage !== 'menu') return;
    if (k === 'up' || k === 'down') {
      const d = k === 'up' ? -1 : 1, n = this._titems.length;
      do this._ti = (this._ti + d + n) % n; while (this._titems[this._ti].off);
      this._sfx('uiMove'); this._titleFocus();
    } else if ((ok || k === 'space') && !e.repeat) this._titleSelect();
    else if (k === 'back' && !e.repeat) { this._sfx('uiBack'); this._setStage('press'); }
  }

  /* ---------------------------------------------------------- HUD */
  showHud(on) {
    on = !!on;
    if (on) this._hideLoading();
    this._hud = on;
    show(this.hud, on); show(this.world, on);
  }

  setParty(party, leadIndex = 0, activeIndex = -1) {
    party = party || [];
    this._leadIdx = leadIndex; this._leadUid = party[leadIndex]?.uid ?? null; this._activeIdx = activeIndex;
    for (let i = 0; i < 6; i++) {
      const s = this.slots[i], m = party[i];
      cls(s.el, 'empty', !m);
      if (!m) { s.id = null; continue; }
      const id = (m.uid || '') + m.id, fresh = s.id !== id;
      if (fresh) { s.id = id; src(s.img, iconOf(m)); s.img.style.filter = hueCss(m); }
      txt(s.lv, m.level);
      const f = hpFrac(m);
      s.bar.set(f, fresh);
      cls(s.el, 'lead', i === leadIndex); cls(s.el, 'active', i === activeIndex); cls(s.el, 'fainted', f <= 0);
    }
  }

  setBalls(counts, selected) {
    counts = counts || {};
    let sig = selected + '|';
    for (const k in counts) sig += k + counts[k] + ',';
    if (sig === this._ballSig) return;
    this._ballSig = sig;
    this._counts = { ...counts };
    const keys = Object.keys(counts).filter(k => isBall(k) && (counts[k] > 0 || k === selected || ['poke', 'great', 'ultra'].includes(k)));
    const sel = selected || keys[0] || 'poke';
    const changed = this._sel !== sel;
    this._sel = sel;
    show(this.items, true);
    const i = Math.max(0, keys.indexOf(sel)), n = keys.length;
    const side = k => `${itemArt(k)}<b>${num(counts[k])}</b>`;
    const prev = n > 2 ? keys[(i - 1 + n) % n] : null, next = n > 1 ? keys[(i + 1) % n] : null;
    this.ballPrev.innerHTML = prev ? side(prev) : ''; cls(this.ballPrev, 'none', prev && !counts[prev]);
    this.ballNext.innerHTML = next ? side(next) : ''; cls(this.ballNext, 'none', next && !counts[next]);
    if (this._ballArtKey !== sel) { this._ballArtKey = sel; this.ballArt.innerHTML = itemArt(sel); this.T.ci.innerHTML = itemArt(sel); }
    txt(this.ballName, itemInfo(sel).name);
    txt(this.ballCnt, '×' + num(counts[sel]));
    cls(this.ballMain, 'none', !counts[sel]);
    if (changed) replay(this.ballMain, 'swap');
    const pk = 'potion' in counts ? 'potion' : 'potions' in counts ? 'potions' : null;
    show(this.potEl, pk);
    if (pk) { const n = num(counts[pk]) + num(counts.hyper); txt(this.potN, '×' + n); cls(this.potEl, 'none', !n); }
  }

  setTarget(t) {
    if (!t) { show(this.tgt, false); this.T.id = null; return; }
    const T = this.T, el = this.tgt;
    show(el, true);
    const id = (t.id || '') + '|' + (t.name || '');
    const fresh = id !== T.id;
    if (fresh) { T.id = id; replay(T.in, 'pop'); }
    if (!this._ballArtKey && !T.ci.firstChild) T.ci.innerHTML = itemArt('poke');
    txt(T.nm, nameOf(t)); txt(T.lv, t.level ?? '');
    const ts = typesOf(t), tk = ts.join();
    if (T.tk !== tk) { T.tk = tk; T.types.innerHTML = ts.map(tdot).join(''); }
    T.bar.set(hpFrac(t), fresh);
    const st = t.state || 'idle';
    attr(el, 'data-state', st);
    cls(el, 'caught', t.caught); cls(el, 'alpha', t.alpha);
    cls(el, 'compact', st === 'battle' && (this._battle || this._boss));
    const has = t.catchChance != null && isFinite(t.catchChance);
    const oor = t.inRange === false;
    show(T.c, has || oor);
    cls(T.c, 'oor', oor);
    if (has) {
      const c = clamp(t.catchChance), p = Math.round(c * 100);
      if (T.p !== p) {
        T.p = p; txt(T.cn, p + '%');
        const lv = c >= 0.75 ? 4 : c >= 0.5 ? 3 : c >= 0.25 ? 2 : 1;
        attr(T.c, 'data-l', lv);
        T.pips.forEach((e, i) => e.classList.toggle('on', i < lv));
      }
    }
    const u = this.u;
    const x = Math.round(clamp(num(t.x, this.vw / 2), 100 * u, this.vw - 100 * u));
    const y = Math.round(clamp(num(t.y, this.vh / 2), (this._battle || this._boss ? 150 : x < 400 * u ? 200 : 120) * u, this.vh - 20 * u));
    if (x !== T.x || y !== T.y) { T.x = x; T.y = y; el.style.transform = `translate3d(${x}px,${y}px,0)`; }
  }

  setReticle(mode) {
    mode = mode || null;
    if (mode === this._reticle) return;
    this._reticle = mode;
    show(this.reticle, mode);
    if (mode) attr(this.reticle, 'data-mode', mode);
    cls(this.hud, 'aiming', mode === 'aim');
    this._syncHints();
  }

  setStealth(s) {
    show(this.stealth, s);
    if (!s) return;
    const a = Math.round(clamp(num(s.alert)) * 100);
    const lvl = a >= 100 ? 'spotted' : a > 5 ? 'wary' : s.hidden ? 'hidden' : 'seen';
    const k = lvl + (s.hidden ? 1 : 0);
    if (k !== this._stk) {
      this._stk = k;
      attr(this.stealth, 'data-l', lvl);
      html(this.stIcon, ic(s.hidden && lvl !== 'spotted' ? 'eyeoff' : 'eye'));
      txt(this.stTxt, { spotted: 'Spotted!', wary: 'Suspicious', hidden: 'Hidden', seen: 'Exposed' }[lvl]);
    }
    if (a !== this._sta) { this._sta = a; this.stRing.style.strokeDasharray = `${a} 100`; this.stMeter.style.transform = `scaleX(${a / 100})`; }
  }

  setPrompt(text, k = 'E') {
    show(this.prompt, text);
    if (!text) return;
    if (this.promptTxt._t !== text) replay(this.prompt, 'pop');
    txt(this.promptTxt, text);
    const pk = INPUT.pad ? 'pad' + (padFor(k || 'E') || 'A') : k || 'E'; if (this.promptKey._k !== pk) { this.promptKey._k = pk; this.promptKey.outerHTML = INPUT.pad ? glyph(padFor(k || 'E') || 'A', 'big') : `<kbd class="pk-key big">${esc(keyName(k || 'E'))}</kbd>`; this.promptKey = $(this.prompt, 'kbd'); this.promptKey._k = pk; }
  }

  setBattle(b) {
    const on = !!b;
    if (on !== this._battle) {
      this._battle = on; if (INPUT.pad) this.el.querySelectorAll('.pk-fk[data-fk=G]').forEach(e => e.innerHTML = key('G', on ? 'battle' : 'world'));
      cls(this.el, 'in-battle', on);
      show(this.ally.el, on); show(this.movesEl, on); show(this.dodge, on); if (!on) show(this.roll, false);
      this._syncTop(); this._syncHints();
      if (!on) { this.ally.id = this.enemy.id = null; this._moveSig = null; }
    }
    if (!on) return;
    this._setFighter(this.enemy, b.enemy, b.enemyAlpha);
    this._setFighter(this.ally, b.ally, false);
    html(this.enemy.sts, stTag(b.enemyStatus)); html(this.ally.sts, stTag(b.allyStatus));
    const mv = b.ally?.moves || [];
    const et = b.enemy ? typesOf(b.enemy) : [];
    const sig = (b.ally?.uid || b.ally?.id) + ':' + mv.map(m => (typeof m === 'string' ? m : m?.id || m?.name)).join() + ':' + et.join();
    if (sig !== this._moveSig) {
      this._moveSig = sig;
      this.moves.forEach((M, i) => {
        const m = M.m = moveOf(mv[i]);
        cls(M.el, 'empty', !m);
        M.v = -1;
        if (!m) { txt(M.name, '—'); M.type.innerHTML = ''; txt(M.eff, ''); attr(M.el, 'data-e', ''); return; }
        cssv(M.el, '--tc', tcol(m.type));
        txt(M.name, m.name);
        cls(M.el, 'long', m.name.length > 12);
        M.type.innerHTML = tdot(m.type) + moveBadge(m);
        const e = et.length && m.power > 0 ? effectiveness(m.type, et) : 1;
        const [c, l] = e === 0 ? ['none', 'No effect'] : e > 1 ? ['super', 'Super effective'] : e < 1 ? ['weak', 'Not very effective'] : ['', cap(m.type)];
        attr(M.el, 'data-e', c); txt(M.eff, !m.power ? 'Status' : e === 1 || e === 0 ? l : multiplier(typeFactor(e)) + ' damage');
      });
    }
    for (let i = 0; i < 4; i++) {
      const M = this.moves[i];
      if (!M.m) continue;
      const c = Math.round(clamp(num(b.cooldowns?.[i])) * 200) / 200;
      if (c !== M.v) {
        if (M.v > 0 && c === 0) replay(M.el, 'ready');
        M.v = c;
        M.el.style.setProperty('--cd', c);
        M.ring.style.strokeDasharray = `${(1 - c) * 100} 100`;
        cls(M.el, 'cooling', c > 0);
        const s = c * num(M.m.cd);
        txt(M.cd, c > 0 && s > 0 ? (s < 9.95 ? s.toFixed(1) : Math.ceil(s)) : '');
      }
      cls(M.el, 'far', b.inRange ? b.inRange[i] === false : false);
    }
    const d = Math.round(clamp(num(b.dodge)) * 100) / 100;
    if (d !== this._dv) { this._dv = d; this.dodgeRing.style.strokeDasharray = `${(1 - d) * 100} 100`; cls(this.dodge, 'cooling', d > 0); }
    show(this.roll, b.roll != null); if (b.roll != null) { const r = Math.round(clamp(num(b.roll)) * 100) / 100; if (r !== this._rv) { this._rv = r; this.rollRing.style.strokeDasharray = `${(1 - r) * 100} 100`; cls(this.roll, 'cooling', r > 0); } }
  }

  _syncTop() {
    show(this.enemy.el, this._battle && !this._boss);
    show(this.compass, !this._battle && !this._boss);
  }

  setBoss(b) {
    const on = !!b;
    if (on !== this._boss) {
      this._boss = on; show(this.boss, on); cls(this.el, 'in-boss', on); this._syncTop();
      if (!on) this._bossName = null;
    }
    if (!on) return;
    const fresh = this._bossName !== b.name;
    this._bossName = b.name;
    txt(this.bossName, b.name); txt(this.bossTitle, b.title || '');
    const ph = b.phase;
    const phs = ph == null || ph === '' || ph === 0 ? '' : typeof ph === 'number' ? 'Phase ' + (['I', 'II', 'III', 'IV', 'V'][ph - 1] || ph) : String(ph);
    if (this.bossPhase._t !== phs) { txt(this.bossPhase, phs); show(this.bossPhase, phs); if (!fresh) replay(this.boss, 'shift'); }
    attr(this.boss, 'data-phase', typeof ph === 'number' ? Math.min(ph, 3) : 1);
    const f = hpFrac(b);
    if (!fresh && this.bossBar.v - f > 0.004) this._hit(this.boss);
    this.bossBar.set(f, fresh);
  }

  setPlayer(p) {
    if (!p) return;
    // stamina
    const st = Math.round(clamp(num(p.stamina, 1)) * 200) / 200;
    if (st !== this._stam) { this._stam = st; this.stamFill.style.transform = `scaleX(${st})`; cls(this.stam, 'full', st >= 0.999); cls(this.stam, 'low', st < 0.25); }
    const mount = p.mount || null;
    if (mount !== this._mount) {
      this._mount = mount; this._mountMode = p.mountMode || mount; show(this.mountEl, mount);
      if (mount) { src(this.mountImg, iconOf(mount)); txt(this.mountTxt, 'Riding ' + (SPECIES[mount]?.name || cap(mount))); }
      this._syncHints();
    }
    // clock
    if (p.time != null) {
      this._time = p.time;
      const mins = Math.floor(num(p.time) * 6); // 10-minute steps keep the clock calm
      if (mins !== this._mins) { this._mins = mins; txt(this.tTxt, fmtClock(mins / 6 + 1e-6)); }
    }
    const w = p.weather || 'clear', wi = weatherIcon(w, this._time);
    if (wi !== this._wi) { this._wi = wi; this.wIcon.innerHTML = ic(wi); attr(this.clock, 'data-w', wi); txt(this.wLbl, cap(w)); }
    if (p.zone !== this._zone) { this._zone = p.zone; show(this.zoneRow, p.zone); txt(this.zoneTxt, p.zone); }
    if (p.objective !== this._objective) {
      const had = this._objective !== undefined; this._objective = p.objective;
      show(this.objBox, p.objective); txt(this.objTxt, p.objective);
      if (had && p.objective) replay(this.objBox, 'flash');
    }
    if (p.dexCaught !== this._dc || p.dexTotal !== this._dt) {
      this._dc = p.dexCaught; this._dt = p.dexTotal;
      show(this.dexC, p.dexTotal != null || p.dexCaught != null);
      txt(this.dexN, num(p.dexCaught)); txt(this.dexT, '/ ' + num(p.dexTotal, DEX_ORDER.length));
    }
    // compass
    if (this._battle || this._boss) return;
    const hd = num(p.heading);
    const bearing = (((-hd * 180 / Math.PI) % 360) + 360) % 360;
    const off = Math.round((COMPASS_W / 2 - (bearing + 90) * PPD) * this.u * 2) / 2;
    if (off !== this._coff) { this._coff = off; this.cstrip.style.transform = `translate3d(${off}px,0,0)`; }
    const ms = p.markers || [];
    while (this.marks.length < ms.length) {
      const e = h('div', 'pk-cmark', '<span class="g"></span><b></b>', this.cmarks);
      this.marks.push({ el: e, g: e.children[0], d: e.children[1] });
    }
    const placed = this._placed || (this._placed = []); placed.length = 0;
    for (let i = 0; i < this.marks.length; i++) {
      const M = this.marks[i], m = ms[i];
      if (!m) { show(M.el, false); continue; }
      const kind = m.kind || 'target';
      if (M.kind !== kind) { M.kind = kind; attr(M.el, 'data-k', kind); M.g.innerHTML = ic(ICONS[kind] ? kind : 'pin'); }
      let deg = -wrap(num(m.angle) - hd) * 180 / Math.PI;
      const lim = COMPASS_SPAN / 2 - 4, out = Math.abs(deg) > lim;
      const sticky = kind === 'boss' || kind === 'target' || kind === 'goal';
      show(M.el, !out || sticky);
      if (out && !sticky) continue;
      deg = clamp(deg, -lim, lim);
      cls(M.el, 'edge', out);
      const x = Math.round(deg * PPD * this.u);
      if (x !== M.x) { M.x = x; M.el.style.transform = `translate3d(${x}px,0,0)`; }
      let clash = false;
      for (let j = 0; j < placed.length; j++) if (Math.abs(placed[j] - x) < 38 * this.u) { clash = true; break; }
      if (!clash) placed.push(x);
      txt(M.d, m.dist == null || clash ? '' : fmtDist(m.dist));
    }
  }

  _syncHints() {
    const k = this._battle ? 'battle' : this._mount ? (HINTS[this._mountMode] ? this._mountMode : HINTS[this._mount] ? this._mount : 'arcanine') : this._reticle === 'aim' ? 'aim' : 'explore';
    const sig = k + (this._hintOff || '') + (this._deep ? 1 : 0); if (sig === this._hintK) return;
    this._hintK = sig;
    this.hints.dataset.k = k;
    const ctx = k === 'battle' || k === 'fly' ? k : 'world'; let list = HINTS[k];
    if (this._hintOff) list = list.filter(([ks]) => !this._hintOff.includes(ks[0]));
    if (this._deep && k === 'battle') list = [...list.slice(0, 1), [['K'], 'Team-up'], ...list.slice(1)];
    this.hints.innerHTML = list.map(([ks, l]) => `<span class="pk-hint">${ks.map(q => hintKey(q, ctx)).join('')}<span>${l}</span></span>`).join('');
  }
  setHintMode(deep, off) { if (deep !== this._deep || off !== this._hintOff) { this._deep = deep; this._hintOff = off; this._syncHints(); } }
  // Redraw every prompt after switching between keyboard and controller.
  refreshKeys() {
    this._hintK = null; this._syncHints(); this.promptKey._k = null;
    this.el.querySelectorAll('.pk-fk').forEach(e => e.innerHTML = key(e.dataset.fk, this._battle && e.dataset.ctx === 'world' ? 'battle' : e.dataset.ctx));
    this.moves.forEach((M, i) => { const b = $(M.el, '.mk b'); b.textContent = INPUT.pad ? padName(padFor(String(i + 1), 'battle')) : keyName(String(i + 1)); M.el.dataset.pad = INPUT.pad ? padFor(String(i + 1), 'battle') : ''; });
    $(this.thelp, '.pk-controls').outerHTML = controlsHTML();
    if (this._end) { const b = $(this.endEl, '.pk-btn'); if (b) b.innerHTML = key('Enter') + 'Continue'; }
    if (this._open) this._render();
  }
  // Controller access to the filter and sort menus.
  padFilter() {
    if (!this._open || this._mode || this._ms.forceSwitch || !FILTERS[this._tab]) return;
    const tab = this._tab, f = this._f[tab];
    this._call('onFilter', { items: [...FILTERS[tab].map(([k, opts]) => ({ t: k === 'sort' ? 'Sort' : opts[0][1], right: (opts.find(o => o[0] === (f[k] || '')) || opts[0])[1], v: k, opts })), ...(filtering(f) ? [{ t: 'Clear filters', v: '' }] : [])],
      apply: (k, v) => { if (!k) this._f[tab] = {}; else f[k] = v; this._refilter(); } });
  }

  /* ---------------------------------------------------------- transient */
  zoneBanner(name, subtitle) {
    const b = this.banner;
    $(b, '.nm').textContent = name || ''; $(b, '.sub').textContent = subtitle || '';
    show(b, true); replay(b, 'play');
    this._later('banner', 3800, () => show(b, false));
  }

  clearTransient() { clearTimeout(this._timers.banner); show(this.banner, false); [...this.toasts.children].forEach(e => this._dropToast(e)); this.pops.replaceChildren(); this.say(''); }

  toast(text, { icon, kind, label: lab } = {}) {
    kind = kind || 'info';
    const glyph = { info: 'info', catch: 'ball', dex: 'dex', warn: 'warn', level: 'up' }[kind] || 'info';
    const label = lab || { catch: 'Caught', dex: 'Pokédex', warn: 'Warning', level: 'Level Up' }[kind];
    const t = h('div', 'pk-toast k-' + kind, `<div class="ti">${icon ? `<img src="${esc(icon)}" alt="" class="${/\.png$/i.test(icon) ? 'px' : ''}">` : ic(glyph)}</div><div class="tt">${label ? `<small>${label}</small>` : ''}<span>${esc(text)}</span></div>`);
    this.toasts.prepend(t);
    const live = [...this.toasts.children].filter(e => !e._out);
    live.slice(4).forEach(e => this._dropToast(e));
    setTimeout(() => this._dropToast(t), kind === 'warn' ? 3200 : 4000);
  }
  _dropToast(t) { if (t._out) return; t._out = true; t.classList.add('out'); setTimeout(() => t.remove(), 320); }

  say(text, duration = 2.2) {
    clearInterval(this._sayI); clearTimeout(this._timers.say); clearTimeout(this._timers.sayHide);
    text = text == null ? '' : String(text);
    if (!text) { show(this.sayEl, false); cls(this.el, 'saying', false); return; }
    const ms = Math.max(300, num(duration, 2.2) * 1000);
    const hide = () => this._later('say', ms, () => {
      this.sayEl.classList.add('out');
      this._later('sayHide', 220, () => { show(this.sayEl, false); cls(this.el, 'saying', false); });
    });
    if (this.sayEl._s && this._sayText === text) { // same line again: just hold it longer
      this.sayA.textContent = text; this.sayB.textContent = '';
      this.sayEl.classList.remove('out'); this.sayEl.classList.add('done');
      return hide();
    }
    this._sayText = text;
    show(this.sayEl, true); cls(this.el, 'saying', true);
    this.sayEl.classList.remove('out', 'done');
    replay(this.sayEl, 'pop');
    const chars = [...text];
    const typeMs = Math.min(chars.length * 22, ms * 0.45);
    const t0 = performance.now();
    const step = () => {
      const n = Math.min(chars.length, Math.ceil(((performance.now() - t0) / typeMs) * chars.length) || 1);
      this.sayA.textContent = chars.slice(0, n).join(''); this.sayB.textContent = chars.slice(n).join('');
      if (n >= chars.length) { clearInterval(this._sayI); this.sayEl.classList.add('done'); }
    };
    step();
    this._sayI = setInterval(step, 16);
    hide();
  }

  popup(x, y, text, kind = 'dmg') {
    if (this.pops.childElementCount > 28) this.pops.firstChild.remove();
    const def = { dodge: 'Dodged!', immune: 'No effect', crit: 'Critical!', super: '', weak: '', heal: '', dmg: '' };
    let s = text == null || text === '' ? def[kind] || '' : String(text);
    if (typeof text === 'number') s = String(Math.round(text));
    if (kind === 'heal' && /^\d/.test(s)) s = '+' + s;
    const tag = kind === 'crit' && !/crit/i.test(s) ? '<small>Critical!</small>' : '';
    const jx = (Math.random() - 0.5) * 36 * this.u;
    const p = h('div', 'pk-pop k-' + (kind || 'dmg'), `<div class="pi">${tag}<b>${esc(s)}</b></div>`, this.pops);
    p.style.transform = `translate3d(${Math.round(num(x) + jx)}px,${Math.round(num(y))}px,0)`;
    p.style.setProperty('--dx', ((Math.random() - 0.5) * 40).toFixed(0));
    setTimeout(() => p.remove(), 1150);
  }

  catchBanner(mon, isNew) {
    if (typeof mon === 'string') mon = { id: mon };
    if (!mon) return;
    const s = species(mon), ts = typesOf(mon);
    const c = this.catchEl;
    c.style.setProperty('--tc', tcol(ts[0])); c.style.setProperty('--tc2', tcol(ts[1] || ts[0]));
    let stars = '';
    for (let i = 0; i < 9; i++) stars += `<i style="--a:${i * 40 + 10}deg;--d:${(i % 3) * 70}ms;--r:${90 + (i % 4) * 22}">${ic('fairy')}</i>`;
    c.innerHTML = `<div class="card"><div class="burst"></div>${ic('ball', 'wm')}
      <div class="art"><div class="stars">${stars}</div><img src="${artOf(mon)}"${hueAttr(mon, true)} alt=""></div>
      <div class="body">${mon.shiny ? `<div class="new">${ic('star')}Shiny Pokémon!</div>` : isNew ? `<div class="new">${ic('dex')}New Pokédex entry!</div>` : `<div class="again">${ic('ball')}Pokémon caught</div>`}
      <div class="gotcha">Gotcha!</div><div class="who"><b>${esc(nameOf(mon))}</b> was caught!</div>
      <div class="meta">${mon.level != null ? `<span class="lv"><small>Lv.</small>${esc(mon.level)}</span>` : ''}${pills(ts)}${s.dex ? `<span class="no">${dexNo(s)}</span>` : ''}</div></div></div>`;
    show(c, true); replay(c, 'play');
    cls(this.el, 'catching', true);
    this._later('catch', 3600, () => { show(c, false); cls(this.el, 'catching', false); });
  }

  bossIntro(name, title) {
    $(this.intro, '.nm').textContent = name || ''; $(this.intro, '.ti').textContent = title || '';
    show(this.intro, true); replay(this.intro, 'play');
    this._later('intro', 3100, () => show(this.intro, false));
  }

  encounterFlash() {
    show(this.wipe, true); replay(this.wipe, 'play');
    this._later('wipe', 800, () => show(this.wipe, false));
  }

  damageFlash(strength = 1) {
    const s = clamp(num(strength, 1), 0, 1.5);
    this._dmgA?.cancel();
    this._dmgA = this.dmg.animate([{ opacity: Math.min(1, 0.35 + s * 0.6) }, { opacity: 0 }], { duration: 380 + s * 200, easing: 'ease-out' });
  }

  fade(opacity, ms = 400) {
    opacity = clamp(num(opacity)); ms = Math.max(0, num(ms, 400));
    if (this._fadeDone) this._fadeDone();
    const from = getComputedStyle(this.fadeEl).opacity;
    this._fadeA?.cancel();
    this.fadeEl.style.opacity = opacity;
    if (!ms) return Promise.resolve();
    const a = this._fadeA = this.fadeEl.animate([{ opacity: from }, { opacity }], { duration: ms, easing: 'ease-in-out' });
    return new Promise(res => {
      const done = () => { clearTimeout(to); if (this._fadeDone === done) this._fadeDone = null; res(); };
      const to = setTimeout(done, ms + 30);
      this._fadeDone = done;
      a.onfinish = done;
    });
  }

  setLetterbox(on) { cls(this.el, 'letterbox', on); }

  caption(text, sub) {
    if (text) { $(this.capEl, '.t').textContent = text; $(this.capEl, '.s').textContent = sub || ''; }
    cls(this.capEl, 'on', text);
  }

  setLowHp(on) { cls(this.lowHp, 'on', on); }

  /* ---------------------------------------------------------- end screen */
  showEnd(kind, stats = {}, onDone) {
    this._hideLoading();
    const win = kind !== 'defeat';
    stats = stats || {};
    const caught = typeof stats.caught === 'number' && stats.caught <= DEX_ORDER.length ? `${stats.caught}<small> / ${DEX_ORDER.length}</small>` : esc(stats.caught ?? '—');
    this.endEl.className = 'pk-layer pk-end ' + (win ? 'victory' : 'defeat');
    this.endEl.innerHTML = `<div class="rays"></div>${ic('ball', 'wm')}<div class="in">
      <div class="emb">${win ? ballSVG('poke') : ic('ball')}</div>
      <div class="kick">${win ? 'Legends: Skyreach' : 'Your team can\'t battle anymore'}</div>
      <h1>${win ? 'Victory!' : 'Defeated'}</h1>
      <p>${win ? 'The skies over Skyreach are calm once more. Your legend has only just begun.' : 'You hurried back to safety, shielding your exhausted Pokémon from further harm…'}</p>
      <div class="stats"><div>${ic('ball')}<span>Pokémon caught</span><b>${caught}</b></div><div>${ic('clock')}<span>Time</span><b>${esc(fmtTime(stats.time))}</b></div></div>
      <button class="pk-btn primary">${key('Enter')}Continue</button></div>`;
    this._end = { onDone, at: performance.now() };
    show(this.endEl, true);
  }
  _endDone() {
    const e = this._end;
    if (!e || performance.now() - e.at < 700) return;
    this._end = null;
    this._sfx('uiSelect');
    show(this.endEl, false);
    if (typeof e.onDone === 'function') e.onDone();
  }

  /* ---------------------------------------------------------- input */
  _onKey(e) {
    if (e.target?.closest?.('.pk-files')) return;
    if (this.keyHook?.(e)) return;
    const active = this._end || this._open || (this._tstage && this._tstage !== 'done');
    const tg = e.target?.tagName;
    if (this._open && (tg === 'INPUT' || tg === 'SELECT')) { // typing in a search box or picking a filter
      e.stopImmediatePropagation();
      if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'NumpadEnter' || (tg === 'INPUT' && (e.code === 'ArrowDown' || e.code === 'Tab'))) { e.preventDefault(); e.target.blur(); }
      return;
    }
    if (!active || e.metaKey || e.ctrlKey || e.altKey) return;
    const c = e.code || e.key;
    if (this._open && (c === 'Slash' || c === 'KeyF') && !this._mode) { const i = $(this.mbody, 'input[data-f]'); if (i) { e.preventDefault(); e.stopImmediatePropagation(); i.focus(); i.select(); return; } }
    const k = {
      KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
      Enter: 'ok', NumpadEnter: 'ok', KeyE: 'ok', Space: 'space', Escape: 'back', Backspace: 'back', Tab: 'tab',
      KeyQ: 'prev', KeyR: 'next', BracketLeft: 'prev', BracketRight: 'next', PageUp: 'prev', PageDown: 'next', KeyP: 'dex', KeyM: 'map', KeyJ: 'journal', KeyC: 'cry',
    }[c];
    // The same keypress that opened this screen must not also act on it.
    if (e.timeStamp <= this._guard) return;
    if (this._end) {
      if (k === 'ok' || k === 'space') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this._endDone(); }
      return;
    }
    if (!this._open) {
      if (!k) return;
      e.stopImmediatePropagation(); e.preventDefault();
      this._titleKey(k === 'tab' ? 'back' : k, e);
      return;
    }
    e.stopImmediatePropagation();
    if (!k) return;
    e.preventDefault();
    this._menuKey(k, e);
  }

  /* ---------------------------------------------------------- menu shell */
  get isOpen() { return this._open; }

  _buildMenu() {
    const m = this.menu = h('div', 'pk-layer pk-menu', `<div class="bg">${ic('ball', 'wm')}</div><div class="frame">
      <header class="pk-mhead">${fixKey('Q', 'menu')}<nav class="pk-tabs">${TABS.map(([id, l, i]) => `<button class="pk-tab" data-tab="${id}"><span>${ic(i)}${l}</span></button>`).join('')}</nav>${fixKey('R', 'menu')}
      <div class="pk-ptime">${ic('clock')}<span></span></div><button class="pk-close" data-close>${ic('cross')}</button></header>
      <main class="pk-mbody"></main><footer class="pk-mfoot"></footer></div>`, this.el);
    show(m, false);
    this.mbody = $(m, '.pk-mbody'); this.mfoot = $(m, '.pk-mfoot'); this.ptime = $(m, '.pk-ptime');
    this.tabEls = [...m.querySelectorAll('.pk-tab')];
    m.addEventListener('contextmenu', e => { e.preventDefault(); this._back(); });
    m.addEventListener('click', e => {
      const t = e.target.closest('.pk-tab');
      if (t) return this._setTab(t.dataset.tab);
      if (e.target.closest('[data-close]')) return this._userClose();
      const ev = e.target.closest('[data-evo]'); if (ev) { this._f.dex = {}; this._sfx('uiSelect'); this._focus('d:' + DEX_ORDER.indexOf(ev.dataset.evo), true); return; }
      const pin = e.target.closest('[data-pin]'); if (pin) return this._focus('m:' + pin.dataset.pin);
      if (e.target.closest('[data-clear]')) { this._f[this._tab] = {}; this._sfx('uiBack'); return this._refilter(); }
      const o = e.target.closest('[data-opt]');
      const n = e.target.closest('[data-nav]');
      if (!n) return;
      if (!n.dataset.skip) this._focus(n.dataset.nav, true);
      if (o) return this._opt(n.dataset.nav, o.dataset.opt);
      if (e.target.closest('.pk-slider')) return;
      this._activate(n.dataset.nav, true);
    });
    this._f = { party: {}, box: {}, dex: {} };
    m.addEventListener('input', e => { const k = e.target.dataset?.f; if (!k) return; this._f[this._tab][k] = e.target.value; if (e.target.tagName === 'SELECT') { this._sfx('uiMove'); e.target.blur(); } this._refilter(); });
    m.addEventListener('mousemove', e => {
      if (this._drag) return;
      if (e.movementX === 0 && e.movementY === 0) return;
      const n = e.target.closest('[data-nav]');
      if (!n || n.dataset.nav === this._fid || n.dataset.nohover) return;
      const g = n.dataset.nav.split(':')[0];
      // Lists whose detail panel holds a button select on click, so crossing other cells keeps the selection.
      if (!this._mode && !this._ms.forceSwitch && (g === 'p' || g === 'x' || g === 'd' || g === 'm' || g === 'q' || g === 'mt')) return;
      this._focus(n.dataset.nav);
    });
    m.addEventListener('pointerdown', e => {
      const s = e.target.closest('.pk-slider');
      if (!s) return;
      this._drag = true;
      const r = s.getBoundingClientRect();
      const set = ev => this._setting('sensitivity', Math.round((0.3 + clamp((ev.clientX - r.left) / r.width) * 1.7) * 20) / 20);
      set(e);
      const up = () => { this._drag = false; window.removeEventListener('pointermove', set); window.removeEventListener('pointerup', up); this._sfx('uiMove'); };
      window.addEventListener('pointermove', set); window.addEventListener('pointerup', up);
    });
  }

  openMenu(tab = 'party', state = {}) {
    this._hideLoading();
    const was = this._open;
    this._open = true;
    this._guard = performance.now();
    this._ms = state || {};
    this._mode = null; this._quitArm = false;
    this._absorb(this._ms, true);
    if (this._ms.forceSwitch) tab = 'party';
    if (!TABS.some(t => t[0] === tab)) tab = 'party';
    show(this.menu, true); cls(this.el, 'menu-open', true);
    if (!was) { replay(this.menu, 'enter'); this._sfx('uiOpen'); }
    this._tab = null;
    this._setTab(tab, true);
  }
  updateMenu(state) {
    if (!state) return;
    const wasForce = !!this._ms?.forceSwitch;
    this._ms = state;
    this._absorb(state, false);
    if (!this._open) return;
    if (state.forceSwitch && !wasForce) { this._mode = null; this._tab = null; this._setTab('party', true); return; }
    this._render();
  }
  closeMenu() {
    if (!this._open) return;
    this._open = false; this._mode = null; if (this.menu.contains(document.activeElement)) document.activeElement.blur();
    show(this.menu, false); cls(this.el, 'menu-open', false);
  }
  _absorb(s, fresh) {
    if (fresh || !this._set) this._set = { muted: false, quality: 'high', sensitivity: 1, weather: 'auto' };
    if (s.settings) Object.assign(this._set, s.settings);
    const l = s.leadIndex ?? s.lead;
    if (typeof l === 'number') { this._leadIdx = l; this._leadUid = s.party?.[l]?.uid ?? null; }
  }
  _userClose() {
    if (this._ms.forceSwitch) { this._deny('Choose a Pokémon that can still battle!'); return; }
    this._sfx('uiBack');
    this.closeMenu();
    this._call('onClose');
  }
  _back() {
    if (this._mode) { const f = this._mode.from; this._mode = null; this._sfx('uiBack'); this._fid = f; this._render(); return; }
    if (this._quitArm) { this._quitArm = false; this._sfx('uiBack'); this._render(); return; }
    if ((this._tab === 'party' || this._tab === 'box') && this._fid?.startsWith('act:')) { this._sfx('uiBack'); this._focus(this._selKey()); return; }
    this._userClose();
  }
  _deny(msg) {
    this._sfx('uiBack');
    const n = this._navEl(this._fid); if (n) replay(n, 'shake');
    if (msg) { this._note = msg; this._renderFoot(); this._later('note', 1800, () => { this._note = null; if (this._open) this._renderFoot(); }); }
  }

  _setTab(tab, silent) {
    if (tab === this._tab) return;
    if (this._ms.forceSwitch && tab !== 'party') return this._deny('Choose a Pokémon that can still battle!');
    if (!silent) this._sfx('uiMove');
    this._tab = tab; this._mode = null; this._quitArm = false; this._note = null;
    this.menu.dataset.page = tab;
    const party = this._party();
    if (tab === 'party') {
      let i = this._lead();
      if (this._ms.forceSwitch) i = Math.max(0, party.findIndex(m => m.hp > 0));
      this._psel = { box: false, i: clamp(i, 0, Math.max(0, party.length - 1)) };
      this._fid = 'p:' + this._psel.i;
      if (this._ms.forceSwitch) this._f.party = {};
    } else if (tab === 'box') {
      const l = this._monList(this._boxList(), this._f.box); this._psel = { box: true, i: l[0]?.[1] ?? 0 }; this._fid = 'x:' + this._psel.i;
    } else if (tab === 'journal') { this._fid = null;
    } else if (tab === 'dex') {
      if (this._dsel == null) this._dsel = Math.max(0, DEX_ORDER.findIndex(id => this._dex(id).caught));
      this._fid = 'd:' + this._dsel;
    } else if (tab === 'bag') { this._bsel = 0; this._fid = 'b:0'; }
    else if (tab === 'map') { this._msel = 0; this._fid = 'm:0'; }
    else if (tab === 'settings') this._fid = 's:muted';
    else this._fid = null;
    this._render(true);
    replay(this.mbody, 'enter');
  }

  _party() { return this._ms.party || []; }
  _boxList() { return this._ms.box || []; }
  _lead() {
    const p = this._party();
    const i = this._leadUid != null ? p.findIndex(m => m.uid === this._leadUid) : -1;
    return i >= 0 ? i : clamp(num(this._leadIdx), 0, Math.max(0, p.length - 1));
  }
  _potions() {
    const p = this._ms.potions;
    if (typeof p === 'number') return p;
    if (p && typeof p === 'object') return num(p.potion ?? p.count);
    return num(this._ms.balls?.potion ?? this._counts.potion);
  }
  _dex(id) {
    const d = this._ms.dex?.[id];
    if (!d) return { seen: false, caught: false, count: 0 };
    if (d === true) return { seen: true, caught: true, count: 1 };
    return { seen: !!(d.seen || d.caught), caught: !!d.caught, count: num(d.count, d.caught ? 1 : 0) };
  }
  _selKey() { return (this._psel.box ? 'x:' : 'p:') + this._psel.i; }

  _render(fresh) {
    const s = this._ms;
    cls(this.menu, 'force', s.forceSwitch);
    this.tabEls.forEach(t => t.classList.toggle('on', t.dataset.tab === this._tab));
    show(this.ptime, s.playTime != null);
    txt($(this.ptime, 'span'), fmtTime(s.playTime));
    const scrolls = fresh ? [] : [...this.mbody.querySelectorAll('.pk-scroll')].map(e => e.scrollTop);
    const ae = document.activeElement, typing = ae?.tagName === 'INPUT' && this.mbody.contains(ae) ? [ae.dataset.f, ae.selectionStart, ae.selectionEnd] : null;
    if (fresh) this._gridWas = null;
    const out = this['_r_' + this._tab]();
    if (fresh || out !== this._lastHTML) {
      this._lastHTML = out;
      if (!fresh && this._tab === 'dex') this.mbody.classList.remove('enter');
      // Keep the Pokédex grid alive between selections so its thumbnails are never torn down and refetched.
      const keep = !fresh && this._tab === 'dex' && this._gridSig === this._gridWas ? $(this.mbody, '.pk-dgrid') : null;
      if (keep) { const t = document.createElement('template'); t.innerHTML = out; const L = keep.parentNode, NL = $(t.content, '.left'); while (L.firstChild !== keep) L.firstChild.remove(); L.prepend(...[...NL.children].slice(0, -1)); L.nextElementSibling.replaceWith($(t.content, '.right'));
        keep.querySelector('.sel')?.classList.remove('sel'); $(keep, `[data-nav="d:${this._dsel}"]`)?.classList.add('sel'); }
      else this.mbody.innerHTML = out;
      this._gridWas = this._tab === 'dex' ? this._gridSig : null;
      const sm = this._tab === 'party' || this._tab === 'box' ? this._selMon() : null;
      const dk = this._tab + ':' + (sm ? sm.uid || sm.id : this._tab === 'dex' ? this._dsel : '');
      this.mbody.classList.toggle('same', !fresh && dk === this._dk);
      this._dk = dk;
      if (this._tab === 'map') this._drawMap();
      this.mbody.querySelectorAll('.pk-scroll').forEach((sc, i) => { sc.scrollTop = this._resetScroll ? 0 : scrolls[i] || 0; });
      if (typing) { const i = $(this.mbody, `input[data-f="${typing[0]}"]`); if (i) { i.focus(); i.setSelectionRange(typing[1], typing[2]); } }
    } else if (this._tab === 'map') this._drawMap();
    if (this._fid && !this._navEl(this._fid)) this._fid = $(this.mbody, '[data-nav]')?.dataset.nav || null;
    this._paintFocus();
    this._renderFoot();
  }

  _renderFoot() {
    const H = (ks, l) => `<span class="pk-hint">${INPUT.pad && ks.length > 1 && ks[0] !== 'Q' ? glyph('Dpad') : ks.map(k => key(k)).join('')}<span>${INPUT.pad && l === 'Search' ? 'Filter' : l}</span></span>`;
    let left = '', right = H(['W', 'A', 'S', 'D'], 'Move');
    const f = this._ms.forceSwitch;
    if (this._note) left = `<span class="note warn">${ic('warn')}${esc(this._note)}</span>`;
    else if (this._mode) left = `<span class="note">${ic('swap')}${esc(this._mode.msg)}</span>`;
    if (this._tab === 'settings') right = H(['W', 'S'], 'Move') + H(['A', 'D'], 'Change') + H(['Enter'], 'Select');
    else if (this._tab === 'help') right = '';
    else if (this._tab === 'dex') right += H(['/'], 'Search') + H(['Enter'], 'Play cry');
    else if (this._tab === 'map') right = H(['W', 'S'], 'Browse locations') + H(['Enter'], 'Fast travel');
    else if (this._tab === 'journal') right += H(['Enter'], 'Track / choose');
    else right += (!f && !this._mode && FILTERS[this._tab] ? H(['/'], 'Search') : '') + H(['Enter'], this._mode ? 'Confirm' : 'Select');
    if (!f && !this._mode) right += H(['Q', 'R'], 'Tabs');
    if (!f || this._mode) right += H(['Esc'], this._mode ? 'Cancel' : 'Close');
    html(this.mfoot, `<div class="l">${left}</div><div class="r">${right}</div>`);
  }

  _navEl(id) { return id ? this.mbody.querySelector(`[data-nav="${id}"]`) : null; }
  _paintFocus() {
    this.mbody.querySelectorAll('.focus').forEach(e => e.classList.remove('focus'));
    const n = this._navEl(this._fid);
    if (n) {
      n.classList.add('focus');
      const sc = n.closest('.pk-scroll');
      if (sc) {
        const a = n.getBoundingClientRect(), b = sc.getBoundingClientRect(), pad = 8 * this.u;
        if (a.top < b.top + pad) sc.scrollTop -= b.top + pad - a.top;
        else if (a.bottom > b.bottom - pad) sc.scrollTop += a.bottom - (b.bottom - pad);
      }
    }
  }
  _focus(id, quiet) {
    if (!id || id === this._fid) return;
    this._fid = id;
    if (!quiet) this._sfx('uiMove');
    const [g, v] = id.split(':'), i = +v;
    if (this._quitArm && v !== 'quit') { this._quitArm = false; return this._render(); }
    if ((g === 'p' || g === 'x') && !this._mode) { this._psel = { box: g === 'x', i }; return this._render(); }
    if (g === 'd') { this._dsel = i; return this._render(); }
    if (g === 'b' && !this._mode) { this._bsel = i; return this._render(); }
    if (g === 'm') { this._msel = i; return this._render(); }
    this._paintFocus();
  }

  _move(dir) {
    const cur = this._navEl(this._fid);
    const all = [...this.mbody.querySelectorAll('[data-nav]')].filter(e => e !== cur && !e.dataset.skip);
    if (!cur) { if (all[0]) this._focus(all[0].dataset.nav); return; }
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    const horiz = dir === 'left' || dir === 'right', sg = dir === 'right' || dir === 'down' ? 1 : -1;
    let best = null, bs = Infinity;
    for (const e of all) {
      const b = e.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
      const along = horiz ? (bx - ax) * sg : (by - ay) * sg;
      const gap = horiz ? (sg > 0 ? b.left - a.right : a.left - b.right) : (sg > 0 ? b.top - a.bottom : a.top - b.bottom);
      if (along < 4 || gap < -Math.min(horiz ? a.width : a.height, horiz ? b.width : b.height) * 0.5) continue;
      const off = horiz ? Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom)) : Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right));
      const perp = horiz ? Math.abs(by - ay) : Math.abs(bx - ax);
      if (!horiz && off > 0 && this._tab !== 'party') continue;
      const sc = Math.max(0, gap) + off * 3 + perp * 0.3;
      if (sc < bs) { bs = sc; best = e; }
    }
    if (best) this._focus(best.dataset.nav);
  }

  _menuKey(k, e) {
    const [g, v] = (this._fid || '').split(':');
    if (k === 'up' || k === 'down' || k === 'left' || k === 'right') {
      if (g === 's' && (k === 'left' || k === 'right')) return this._adjust(v, k === 'left' ? -1 : 1);
      return this._move(k);
    }
    if (e.repeat) return;
    if (k === 'ok' || k === 'space') return this._activate(this._fid);
    if (k === 'back') return this._back();
    if (k === 'tab') return this._userClose();
    if (k === 'prev' || k === 'next') {
      if (this._mode) return;
      const i = TABS.findIndex(t => t[0] === this._tab);
      return this._setTab(TABS[(i + (k === 'next' ? 1 : -1) + TABS.length) % TABS.length][0]);
    }
    if (k === 'dex' || k === 'map' || k === 'journal') { if (this._mode) return; return this._tab === k ? this._userClose() : this._setTab(k); }
    if (k === 'cry') {
      if (this._tab === 'dex') return this._activate('cry');
      if (this._tab === 'party' || this._tab === 'box') { const m = this._selMon(); if (m) this._call('onCry', m.id); }
    }
  }

  _selMon() { return this._psel && (this._psel.box ? this._boxList() : this._party())[this._psel.i]; }

  _activate(id, mouse) {
    if (!id) return;
    const [g, v] = id.split(':'), i = +v;
    const party = this._party(), mode = this._mode;

    if (g === 'p') {
      const m = party[i]; if (!m) return;
      if (this._ms.forceSwitch) {
        if (m.hp <= 0) return this._deny(`${nameOf(m)} has no energy left to battle!`);
        this._sfx('uiSelect');
        this._leadIdx = i; this._leadUid = m.uid ?? null;
        this._call('onSetLead', i);
        if (this._open) { this.closeMenu(); this._call('onClose'); }
        return;
      }
      if (mode) {
        if (mode.kind === 'swap') {
          if (i === mode.i) return this._back();
          this._mode = null; this._sfx('uiSelect');
          this._psel = { box: false, i }; this._fid = 'p:' + i;
          this._call('onSwap', mode.i, i);
        } else if (mode.kind === 'box') {
          this._mode = null; this._sfx('uiSelect');
          if (this._tab === 'box') { this._psel = { box: true, i: mode.i }; this._fid = 'x:' + mode.i; } else { this._psel = { box: false, i }; this._fid = 'p:' + i; }
          this._call('onSwapBox', i, mode.i);
        } else if (mode.kind === 'use') {
          const G = GOODS[mode.k]; if (!G.use(m)) return this._deny(`It won't have any effect on ${nameOf(m)}.`);
          if (this._call('onUse', mode.k, i) === false) return this._deny("Can't use that right now.");
          this._sfx('uiSelect');
          if (!this._open) return;
          if (!(this._ms.x?.inv[mode.k] > 0) || !this._party().some(q => G.use(q))) { this._mode = null; this._fid = mode.from; }
        } else if (mode.kind === 'heal') {
          if (!this._canHeal(m)) return;
          this._sfx('uiSelect');
          this._call('onHeal', i);
          if (this._potions() <= 0 || !this._party().some(q => q.hp < q.maxHp)) { this._mode = null; this._fid = mode.from; }
        }
        if (this._open) this._render();
        return;
      }
      if (this._tab === 'box') { // clicking a party member on the Box tab swaps it with the selected Box Pokémon
        if (!this._selMon()) return;
        if (this._ms.x?.inBattle) return this._deny("Can't do that during battle.");
        this._sfx('uiSelect'); this._fid = 'x:' + this._psel.i; this._call('onSwapBox', i, this._psel.i); return this._render();
      }
      this._psel = { box: false, i };
      if (mouse) { this._sfx('uiSelect'); return this._render(); }
      return this._toActions();
    }
    if (g === 'x') {
      if (mode || this._ms.forceSwitch) return;
      this._psel = { box: true, i };
      if (mouse) { this._sfx('uiSelect'); return this._render(); }
      return this._toActions();
    }
    if (g === 'act') {
      const m = this._selMon(); if (!m) return;
      const si = this._psel.i;
      if (v === 'share') {
        this._call('onShare', this._ms.training.holder === m.uid ? null : m.uid);
        this._sfx('uiSelect'); return;
      }
      if (v === 'lead') {
        if (si === this._lead()) return this._deny(`${nameOf(m)} is already in the lead.`);
        if (m.hp <= 0) return this._deny(`${nameOf(m)} has fainted and can't lead.`);
        this._sfx('uiSelect');
        this._leadIdx = si; this._leadUid = m.uid ?? null;
        this._call('onSetLead', si);
        if (!this._open) return;
        const ni = this._lead();
        this._psel = { box: false, i: ni };
        return this._render();
      }
      if (v === 'swap') {
        if (party.length < 2) return this._deny('You have no other Pokémon to swap with.');
        this._sfx('uiSelect');
        this._mode = { kind: 'swap', i: si, from: 'p:' + si, msg: `Choose a Pokémon to swap with ${nameOf(m)}` };
        const nb = si ^ 1;
        this._fid = 'p:' + (nb < party.length ? nb : si > 0 ? si - 1 : 1);
        return this._render();
      }
      if (v === 'heal') {
        if (!this._canHeal(m)) return;
        this._sfx('uiSelect'); this._call('onHeal', si);
        if (this._open) this._render();
        return;
      }
      if (v === 'toParty') {
        if (!party.length) return;
        this._sfx('uiSelect');
        this._mode = { kind: 'box', i: si, from: 'x:' + si, msg: `Choose a party member to swap with ${nameOf(m)}` };
        this._fid = 'p:0';
        return this._render();
      }
      if (v === 'cry') { this._call('onCry', m.id); return; }
      if (v === 'evolve' || v === 'relearn') { if (this._ms.x?.inBattle) return this._deny("Can't do that during battle."); if (v === 'evolve' && m.hp <= 0) return this._deny(`${nameOf(m)} has fainted.`); this._sfx('uiSelect'); return this._call(v === 'evolve' ? 'onEvolve' : 'onRelearn', si); }
      if (v === 'deposit' || v === 'withdraw') {
        if (this._ms.x?.inBattle) return this._deny("Can't do that during battle.");
        if (v === 'deposit' && party.length < 2) return this._deny('You need at least one Pokémon in your party.');
        if (v === 'withdraw' && party.length >= 6) return this._deny('Your party is full.');
        this._sfx('uiSelect');
        if (v === 'deposit') { this._psel = { box: false, i: 0 }; this._fid = 'p:0'; this._call('onDeposit', si); }
        else { this._call('onWithdraw', si); if (this._tab === 'box') { const l = this._monList(this._boxList(), this._f.box); this._psel = { box: true, i: l[0]?.[1] ?? 0 }; this._fid = 'x:' + this._psel.i; } else { this._psel = { box: false, i: this._party().length - 1 }; this._fid = 'p:' + this._psel.i; } }
        return this._render();
      }
      if (v.startsWith('use-')) { const k = v.slice(4); if (!GOODS[k].use(m)) return this._deny(`It won't have any effect on ${nameOf(m)}.`); if (this._call('onUse', k, si) === false) return this._deny("Can't use that right now."); this._sfx('uiSelect'); return this._render(); }
    }
    if (g === 'd' || g === 'cry') {
      const sid = DEX_ORDER[this._dsel];
      if (g === 'd' && mouse) { this._sfx('uiSelect'); return; }
      if (this._dex(sid).caught) { this._call('onCry', sid); const a = $(this.mbody, '.pk-dart img'); if (a) replay(a, 'cry'); }
      else if (!mouse || g === 'cry') this._deny(this._dex(sid).seen ? 'Catch this Pokémon to hear its cry.' : 'You haven\'t encountered this Pokémon yet.');
      return;
    }
    if (g === 'b') {
      this._bsel = i;
      const it = this._bagItems()[i];
      if (!it) return;
      if (itemKey(it.k) === 'potion') {
        if (it.n <= 0) return this._deny('You have no Potions left.');
        const t = party.findIndex(m => m.hp < m.maxHp);
        if (t < 0) return this._deny('All your Pokémon are already at full HP.');
        this._sfx('uiSelect');
        this._mode = { kind: 'heal', from: id, msg: 'Choose a Pokémon to use a Potion on' };
        this._fid = 'p:' + t;
      } else if (GOODS[it.k]?.use) {
        const t = party.findIndex(m => GOODS[it.k].use(m));
        if (t < 0) return this._deny(GOODS[it.k].stone ? `None of your party reacts to the ${it.name}.` : `None of your Pokémon need a ${it.name}.`);
        this._sfx('uiSelect');
        this._mode = { kind: 'use', k: it.k, from: id, msg: `Choose a Pokémon to use a ${it.name} on` };
        this._fid = 'p:' + t;
      } else this._sfx('uiSelect');
      return this._render();
    }
    if (g === 'm' || g === 'travel') {
      const p = this._ms.map?.pois?.[this._msel]; if (!p) return;
      if (mouse && g === 'm') return;
      if (!p.travel) return this._deny(p.kind === 'camp' ? 'Discover this camp first to fast travel here.' : 'You can only fast travel to camps.');
      if (this._ms.x?.inBattle) return this._deny("Can't travel during battle.");
      this._sfx('uiSelect'); return this._call('onTravel', p.id);
    }
    if (g === 'bind') { this._sfx('uiSelect'); return this._call('onRebind'); }
    if (g === 'n4') return this._sfx('uiMove');
    if (g === 'q' && v.startsWith('tale_')) { const q = this._ms.adv?.sides.find(q => q.id === v); if (!q || q.done) return this._deny('That quest is already complete.'); this._sfx('uiSelect'); return this._call('onTrack', v); }
    if (g === 'q' && v.startsWith('side_')) { const q = this._ms.adv?.sides.find(q => q.id === v); return this._deny(q?.done ? 'That quest is already complete.' : 'Village quests are always shown on your HUD.'); }
    if (g === 'q') { const q = this._ms.x?.quests.find(q => q.id === v); if (!q || q.done) return this._deny('That objective is already complete.'); this._sfx('uiSelect'); return this._call('onTrack', v); }
    if (g === 'mt') { const mt = this._ms.x?.mounts.find(q => q.id === v); if (!mt?.open) return this._deny(mt?.hint?.startsWith('Story') ? `Unlock ${SPECIES[v].name} in Chapter ${mt.hint.split(' ').pop()}, or catch one.` : `Catch ${SPECIES[v].name} to ride it.`); this._sfx('uiSelect'); return this._call('onMount', v); }
    if (g === 'go') return this._activate('p:' + this._psel.i);
    if (g === 'use') return this._activate('b:' + this._bsel);
    if (g === 's') return this._setActivate(v, mouse);
  }
  _toActions() {
    this._sfx('uiSelect');
    this._render();
    const a = this.mbody.querySelector('[data-nav^="act:"]:not(.off)') || this.mbody.querySelector('[data-nav^="act:"]');
    if (a) { this._fid = a.dataset.nav; this._paintFocus(); }
  }
  _canHeal(m) {
    if (this._potions() <= 0) { this._deny('You have no Potions left.'); return false; }
    if (m.hp >= m.maxHp) { this._deny(`${nameOf(m)} is already at full HP.`); return false; }
    return true;
  }

  /* ---------------------------------------------------------- party tab */
  _monCard(m, i, o = {}) {
    const f = hpFrac(m), ts = typesOf(m);
    const c = ['pk-card', f <= 0 && 'fainted', o.sel && 'sel', o.src && 'src', o.dim && 'dim', o.lead && 'lead'].filter(Boolean).join(' ');
    return `<div class="${c}" ${o.nav === false ? '' : `data-nav="p:${i}"`} style="--tc:${tcol(ts[0])};--i:${i}">
      <div class="pic"><img src="${iconOf(m)}"${hueAttr(m)} alt="" draggable="false"></div>
      <div class="info"><div class="r1"><span class="nm">${esc(nameOf(m))}</span><span class="lv"><small>Lv.</small>${esc(m.level)}</span></div>
      <div class="r2">${barHTML(f)}<span class="num">${hpInt(m.hp)}<small>/${hpInt(m.maxHp)}</small></span></div></div>
      ${o.lead ? `<span class="badge">${ic('star')}Lead</span>` : ''}${f <= 0 ? '<span class="fnt">Fainted</span>' : ''}</div>`;
  }

  _filterBar(tab, n, tot) {
    const f = this._f[tab];
    return `<div class="pk-filter"><label class="q">${ic('eye')}<input type="text" data-f="q" placeholder="Search Pokémon…" value="${esc(f.q || '')}" spellcheck="false" autocomplete="off">${key('/')}</label>
      ${FILTERS[tab].map(([k, opts]) => `<select data-f="${k}" class="${f[k] ? 'on' : ''}" aria-label="${esc(opts[0][1])}">${opts.map(([v, l]) => `<option value="${v}"${(f[k] || '') === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`).join('')}
      ${filtering(f) ? `<button class="clr" data-clear>${ic('cross')}${n}/${tot}</button>` : ''}</div>`;
  }
  _monList(list, f) {
    let l = list.map((m, i) => [m, i]).filter(([m]) => matches(species(m), f, nameOf(m)) && (!f.flag || (f.flag === 'shiny' ? m.shiny : f.flag === 'hurt' ? m.hp < m.maxHp : m.hp > 0)));
    const S = { lv: (a, b) => b.level - a.level, name: (a, b) => species(a).name.localeCompare(species(b).name), rar: (a, b) => rank(species(b)) - rank(species(a)), dex: (a, b) => species(a).dex - species(b).dex }[f.sort];
    if (S) l.sort((a, b) => S(a[0], b[0]) || a[1] - b[1]);
    return l;
  }
  _dexList() {
    const f = this._f.dex;
    const l = DEX_ORDER.map((id, i) => [SPECIES[id], i, this._dex(id)]).filter(([s, , d]) => matches(s, f) && (!f.st || (f.st === 'caught' ? d.caught : f.st === 'seen' ? d.seen && !d.caught : !d.seen)) && (!f.reg || inReg(s, f.reg)) && (!f.time || (f.time === 'w' ? s.weather || s.wx : s.time === f.time)));
    const tot = s => s.stats.reduce((a, b) => a + b, 0);
    const S = { name: (a, b) => a.name.localeCompare(b.name), rar: (a, b) => rank(b) - rank(a), bst: (a, b) => tot(b) - tot(a) }[f.sort];
    if (S) l.sort((a, b) => S(a[0], b[0]) || a[1] - b[1]);
    return l;
  }
  _refilter() {
    const t = this._tab;
    if (t === 'dex') { const l = this._dexList(); if (l.length && !l.some(e => e[1] === this._dsel)) this._dsel = l[0][1]; this._fid = 'd:' + this._dsel; }
    else { const f = this._f[t]; const p = t === 'party' ? this._monList(this._party(), f) : [], b = this._monList(this._boxList(), f);
      const cur = this._psel.box ? b : p; if (!cur.some(e => e[1] === this._psel.i)) { if (p.length) this._psel = { box: false, i: p[0][1] }; else if (b.length) this._psel = { box: true, i: b[0][1] }; }
      this._fid = this._selKey(); }
    this._resetScroll = true; this._render(); this._resetScroll = false;
  }
  _bcell(m, i, nav, big) {
    return `<div class="pk-bcell${this._psel.box && this._psel.i === i ? ' sel' : ''}${m.hp <= 0 ? ' fainted' : ''}${m.shiny ? ' shiny' : ''}" ${nav ? `data-nav="x:${i}"` : ''} style="--tc:${tcol(typesOf(m)[0])};--rc:${RARITY[species(m).rarity]?.color || '#999'}" title="${esc(nameOf(m))}"><img src="${iconOf(m)}"${hueAttr(m)} alt="" draggable="false" loading="lazy">${big ? `<b>${esc(nameOf(m))}</b>` : ''}<span>Lv.${esc(m.level)}</span></div>`;
  }
  _r_party() {
    const party = this._party(), box = this._boxList(), force = !!this._ms.forceSwitch, mode = this._mode, lead = this._lead();
    if (this._psel.box && !box[this._psel.i]) this._psel = { box: false, i: 0 };
    if (!this._psel.box && this._psel.i >= party.length) this._psel.i = Math.max(0, party.length - 1);
    const f = force ? {} : this._f.party, plain = !filtering(f) && !f.sort;
    const pl = mode || force ? party.map((m, i) => [m, i]) : this._monList(party, f), bl = this._monList(box, f);
    let cards = pl.map(([m, i]) => this._monCard(m, i, { lead: i === lead && !force, sel: !this._psel.box && this._psel.i === i && !mode, src: mode?.kind === 'swap' && mode.i === i, dim: force && m.hp <= 0 })).join('');
    if (plain) for (let i = party.length; i < 6; i++) cards += `<div class="pk-card empty">${ic('ball')}</div>`;
    else if (!cards) cards = '<div class="pk-empty">No party members match.</div>';
    const boxNav = !mode && !force;
    const boxHTML = force ? '' : `<div class="pk-boxwrap"><h3 class="pk-h3">${ic('box')}Box <em>${plain || !filtering(f) ? box.length : bl.length + '/' + box.length}</em></h3>
      <div class="pk-box pk-scroll">${bl.length ? bl.map(([m, i]) => this._bcell(m, i, boxNav)).join('')
        : `<div class="pk-empty">${box.length ? 'No boxed Pokémon match.' : 'Pokémon you catch beyond your party of six will rest here.'}</div>`}</div></div>`;
    const head = force ? `<div class="pk-forcehead">${ic('ball')}<div><h2>Choose the next Pokémon</h2><p>Your partner can't battle anymore. Who will you send out?</p></div></div>` : `<h3 class="pk-h3">${ic('ball')}Party <em>${party.length}/6</em></h3>${this._filterBar('party', pl.length + bl.length, party.length + box.length)}`;
    return `<div class="pk-ptab${force ? '' : ' compact'}"><div class="left">${head}<div class="pk-cards${force ? '' : ' pk-scroll'}">${cards}</div>${boxHTML}</div><div class="right">${this._monDetail()}</div></div>`;
  }
  _r_box() {
    const party = this._party(), box = this._boxList(), mode = this._mode, f = this._f.box;
    if (!box[this._psel.i]) this._psel = { box: true, i: 0 };
    const bl = this._monList(box, f);
    const strip = party.map((m, i) => `<div class="pk-bcell mini${m.hp <= 0 ? ' fainted' : ''}" data-nav="p:${i}" ${mode ? '' : 'data-skip="1" data-nohover="1"'} style="--tc:${tcol(typesOf(m)[0])}" title="${esc(nameOf(m))}"><img src="${iconOf(m)}"${hueAttr(m)} alt="" draggable="false"><span>Lv.${esc(m.level)}</span></div>`).join('') + '<div class="pk-bcell mini empty"></div>'.repeat(Math.max(0, 6 - party.length));
    return `<div class="pk-ptab pk-xtab"><div class="left"><h3 class="pk-h3">${ic('ball')}Party <em>${party.length}/6</em><small>${box.length ? 'Click a party member to swap with the selected Pokémon' : ''}</small></h3><div class="pk-strip">${strip}</div>
      <h3 class="pk-h3">${ic('box')}Box <em>${box.length}</em></h3>${this._filterBar('box', bl.length, box.length)}
      <div class="pk-box big pk-scroll">${bl.length ? bl.map(([m, i]) => this._bcell(m, i, !mode, true)).join('') : `<div class="pk-empty">${box.length ? 'No Pokémon match these filters.' : 'Pokémon you catch beyond your party of six will rest here.'}</div>`}</div></div>
      <div class="right">${box.length ? this._monDetail() : '<div class="pk-panel pk-detail none"><div class="pk-empty">Your Box is empty.</div></div>'}</div></div>`;
  }

  _trainingPanel(m, training) {
    if (!m.ivs || !m.evs) return '';
    const stats = [m.maxHp,m.atk,m.def,m.spa,m.spdef,m.spd];
    const labels = ['HP','Atk','Def','Sp. Atk','Sp. Def','Speed'];
    const nature = Object.hasOwn(natures, m.nature) ? m.nature : 'hardy';
    const {up, down} = natures[nature];
    const traits = up ? 'Raises ' + up + ' by 10% and lowers ' + down + ' by 10%' : 'Neutral stats';
    const total = m.evs.reduce((a,b) => a+b, 0);
    const status = training?.mode === 'veteran' ? (training.holder === m.uid ? 'Holding EXP Share' : 'Single EXP Share')
      : training?.mode === 'classic' && !training.unlocked ? 'EXP Share after Ch. 1' : 'Party EXP on';
    const row = (heading, vals) => '<span>' + heading + '</span>' + vals.map(v => '<b>' + v + '</b>').join('');
    return '<div class="pk-training"><div class="summary"><strong>' + status + '</strong><span title="' + traits + '">' + cap(nature) + '</span><span title="Friendship grows on level-up and falls on fainting">♥ ' + (Number(m.friendship) || 0) + '</span><span>EVs ' + total + ' / 510</span></div>' +
      '<div class="numbers" title="Stats include nature, IVs and EVs. IVs are fixed potential. EVs come from battles and captures.">' +
      row('',labels) + row('Battle',stats) + row('IV',m.ivs) + row('EV',m.evs) + '</div></div>';
  }
  _monDetail() {
    const m = this._selMon();
    if (!m) return `<div class="pk-panel pk-detail none"><div class="pk-empty">No Pokémon in your party.</div></div>`;
    const s = species(m), ts = typesOf(m), f = hpFrac(m), { box, i } = this._psel;
    const need = expToNext(m), ex = clamp(num(m.exp), 0, need);
    const force = !!this._ms.forceSwitch, lock = force || this._mode;
    const pots = this._potions();
    const A = (id, icon, label, off) => `<button class="pk-btn${off ? ' off' : ''}" ${lock ? 'disabled' : `data-nav="act:${id}"`}>${icon}<span>${label}</span></button>`;
    const inv = this._ms.x?.inv || {}; const extra = ['hyper', 'revive', 'candy', ...STONES.map(k => 'st_' + k), 'sitrus', 'oran'].filter(k => inv[k] > 0 && (k === 'candy' || GOODS[k].use(m)));
    const G = this._ms.grow, evoTo = G && !box ? G.evo[i] : null; const evos = EVOS[m.id] || [];
    const grow = G && !box ? (evoTo ? A('evolve', ic('up'), `Evolve into ${esc(SPECIES[evoTo].name)}`, m.hp <= 0).replace('pk-btn', 'pk-btn evo') : '') + A('relearn', ic('auto'), 'Relearn Moves · TMs') : '';
    const evoHint = G && evos.length && !evoTo ? `<div class="pk-evohint">${ic('up')} Evolves ${evos.length > 2 ? 'with stones, or at ' + evoText(evos.find(e => e.lv)) : evos.map(e => (e.stone ? 'with a ' : 'at ') + evoText(e)).join(' or ')}</div>` : '';
    const training = this._ms.training;
    const pace = chapterPace(training?.mode, m.level, this._ms.chapterLevel);
    const paceNote = need && pace < 1 ? ' · ' + Math.round(pace * 100) + '%' : '';
    const holder = training?.holder === m.uid;
    const share = !force && !box && training?.mode === 'veteran' ? A('share', ic('star'), holder ? 'Remove EXP Share' : 'Give EXP Share', this._ms.battling) : '';
    const acts = force ? `<button class="pk-btn primary${m.hp > 0 ? '' : ' off'}" data-nav="go" data-skip="1" data-nohover="1">${ic('ball')}<span>Go, ${esc(nameOf(m))}!</span></button>` : box ? (this._party().length < 6 ? A('withdraw', ic('plus'), 'Add to Party') : '') + A('toParty', ic('swap'), 'Swap into Party', !this._party().length) + A('cry', ic('sound'), 'Play Cry')
      : (evoTo ? grow : '') + A('lead', ic('star'), i === this._lead() ? 'In the Lead' : 'Make Lead', i === this._lead() || m.hp <= 0) + A('swap', ic('swap'), 'Swap', this._party().length < 2)
        + A('heal', itemArt('potion'), `Potion <em>×${pots}</em>`, pots <= 0 || m.hp >= m.maxHp) + (this._ms.x ? A('deposit', ic('box'), 'To Box', this._party().length < 2) : '') + extra.map(k => A('use-' + k, itemArt(k), `${GOODS[k].name} <em>×${inv[k]}</em>`)).join('') + (evoTo ? '' : grow) + share;
    const next = G && (LEARN[m.id] || []).find(([lv,id]) => lv > m.level && !m.moves.includes(id));
    const moves = (m.moves || s.moves || []).map(moveOf).filter(Boolean).map(mv => `<div class="pk-mv" style="--tc:${tcol(mv.type)}">${tdot(mv.type)}<div class="mi"><b>${esc(mv.name)}</b><small>${moveBadge(mv)} ${cap(mv.type)} · ${KIND_NAMES[mv.kind] || ''}</small></div>
      <div class="mn"><small>Power</small><b>${mv.power || '—'}</b></div><div class="mn"><small>Cooldown</small><b>${mv.cd != null ? (+mv.cd).toFixed(1) + 's' : '—'}</b></div><div class="move-note">${esc(describeMove(mv))}</div></div>`).join('');
    return `<div class="pk-panel pk-detail${G ? ' grow' : ''}" style="--tc:${tcol(ts[0])};--tc2:${tcol(ts[1] || ts[0])}">
      <div class="hero">${ic('ball', 'wm')}<img class="art" src="${artOf(m)}"${hueAttr(m, true)} alt="" draggable="false">
        <div class="hd"><div class="no">${box ? 'In Box · ' : ''}${s.dex ? dexNo(s) : ''} ${rar(s)}</div><h2 class="${nameOf(m).length > 12 ? 'long' : ''}">${esc(nameOf(m))}</h2><div class="types">${pills(ts)}</div>
        <div class="biglv"><small>Lv.</small>${esc(m.level)}</div></div></div>
      <div class="dbody">
        <div class="gauges"><div class="g"><div class="gl"><span class="hpl">HP</span><b>${hpInt(m.hp)}<small> / ${hpInt(m.maxHp)}</small></b></div>${barHTML(f, 'big')}</div>
        <div class="g"><div class="gl"><span class="exl" title="Ahead of this chapter, EXP slows until you advance the story.">EXP${paceNote}</span><span class="nx">${need ? Math.ceil(need - ex) + ' to next level' : 'Max level'}</span></div><div class="pk-exp"><i style="width:${(need ? ex / need * 100 : 100).toFixed(1)}%"></i></div></div></div>
        ${this._trainingPanel(m, training)}
        <div class="pk-mvs">${moves}</div>${next ? `<div class="pk-next">Next move · Lv. ${next[0]} &nbsp; ${moveBadge(MOVES[next[1]])} ${esc(MOVES[next[1]].name)}</div>` : ''}${evoHint}
        ${acts ? `<div class="pk-acts">${acts}</div>` : ''}
      </div></div>`;
  }

  /* ---------------------------------------------------------- dex tab */
  _r_dex() {
    let seen = 0, caught = 0;
    for (const id of DEX_ORDER) { const d = this._dex(id); if (d.seen) seen++; if (d.caught) caught++; }
    const list = this._dexList();
    if (list.length && !list.some(e => e[1] === this._dsel)) { this._dsel = list[0][1]; this._fid = 'd:' + this._dsel; }
    this._gridSig = list.map(([, i, d]) => i + (d.caught ? 'c' : d.seen ? 's' : '')).join() + '|' + (this._f.dex.q ? 1 : 0);
    const reuse = this._gridSig === this._gridWas && this.mbody.querySelector('.pk-dgrid');
    const cells = reuse ? '' : list.map(([s, i, d], k) => {
      const st = d.caught ? 'caught' : d.seen ? 'seen' : 'unseen';
      return `<div class="pk-dcell ${st}${i === this._dsel ? ' sel' : ''}" data-nav="d:${i}" style="--tc:${d.caught ? tcol(s.types[0]) : '#8a93a6'};--rc:${RARITY[s.rarity]?.color};--i:${Math.min(k, 20)}">
        <span class="no">${String(s.dex).padStart(4, '0')}</span>${d.caught ? `<span class="ck">${ic('ball')}</span>` : ''}<i class="rd"></i>
        <img src="${s.icon}" alt="" draggable="false" width="160" height="160" decoding="async"><span class="nm">${d.seen || this._f.dex.q ? esc(s.name) : '???'}</span></div>`;
    }).join('') || '<div class="pk-empty">No Pokémon match these filters.</div>';
    const tot = DEX_ORDER.length;
    const id = DEX_ORDER[this._dsel] || DEX_ORDER[0], s = SPECIES[id], d = this._dex(id);
    let det;
    const line = evoLine(id), many = line.length > 3 || line.some((n, i) => i && n.d <= line[i - 1].d);
    const evoHTML = line.length ? `<div class="pk-evo-line${many ? ' many' : ''}"><h4>Evolution</h4><div class="ch">${line.map(n => { const q = SPECIES[n.id], kn = this._dex(n.id).seen || n.id === id; return (n.e ? `<span class="ar">${esc(evoText(n.e))}</span>` : '') + `<span class="ev${n.id === id ? ' cur' : ''}${kn ? '' : ' unk'}" data-evo="${n.id}"><img src="${q.icon}" alt="" draggable="false">${kn ? esc(q.name) : '???'}${n.e ? `<small>${esc(evoText(n.e))}</small>` : ''}</span>`; }).join('')}</div></div>` : '';
    if (d.caught) {
      const max = 160;
      const col = v => (v < 50 ? '#f0643c' : v < 80 ? '#f5a623' : v < 100 ? '#e6c619' : v < 120 ? '#7cc63e' : '#22b8a0');
      det = `<div class="pk-panel pk-ddetail caught${evoHTML ? ' hasevo' : ''}" style="--tc:${tcol(s.types[0])};--tc2:${tcol(s.types[1] || s.types[0])}">
        <div class="hero">${ic('ball', 'wm')}<div class="pk-dart"><img src="${s.art}" alt="" draggable="false"></div>
          <div class="hd"><div class="no">${dexNo(s)} ${rar(s)}</div><h2 class="${s.name.length > 10 ? 'long' : ''}">${esc(s.name)}</h2><div class="genus">${esc(s.genus)}</div><div class="types">${pills(s.types)}</div>
          <button class="pk-btn cry" data-nav="cry" data-skip="1" data-nohover="1">${ic('sound')}<span>Play Cry</span></button></div></div>
        <div class="dbody"><p class="flavor">${esc(s.flavor)}</p>
          <div class="facts"><div>${ic('height')}<span>Height</span><b>${num(s.height).toFixed(1)} m</b></div><div>${ic('weight')}<span>Weight</span><b>${num(s.weight).toFixed(1)} kg</b></div><div>${ic('ball')}<span>Caught</span><b>${d.count}</b></div>
          <div class="wide">${ic('pin')}<span>Habitat</span><b>${esc(s.habitat)}</b></div><div class="wide">${ic('eye')}<span>Behavior</span><b>${esc(BEHAVIORS[s.behavior] || '')}</b></div></div>
          <details class="pk-matchups"><summary>Type matchups &nbsp; · &nbsp; Catch rate ${s.rate} / 255</summary>
            ${defenseChart(s.types)}
            <div class="pk-rate">Aim to see your actual chance with the selected ball.</div>
          </details>
          ${evoHTML}<div class="cols"><div><h4>Base Stats</h4><div class="pk-stats">${s.stats.map((v, k) => `<div class="pk-stat"><span>${STAT_NAMES[k]}</span><b>${v}</b><div class="sb"><i style="width:${(clamp(v / max) * 100).toFixed(1)}%;background:${col(v)}"></i></div></div>`).join('')}</div></div>
          <div><h4>Example moves</h4><div class="dmv">${s.moves.map(moveOf).filter(Boolean).map(mv => `<div class="pk-chip" title="${esc(describeMove(mv))}" style="--tc:${tcol(mv.type)}">${tdot(mv.type)}<span>${esc(mv.name)}</span></div>`).join('')}</div></div></div></div></div>`;
    } else {
      det = `<div class="pk-panel pk-ddetail ${d.seen ? 'seen' : 'unseen'}${d.seen && evoHTML ? ' hasevo' : ''}"><div class="hero">${ic('ball', 'wm')}<div class="pk-dart"><img src="${s.art}" alt="" draggable="false"></div>
        <div class="hd"><div class="no">${dexNo(s)} ${rar(s)}</div><h2>${d.seen || this._f.dex.q ? esc(s.name) : '???'}</h2><div class="genus">${d.seen ? 'Seen in the wild' : 'Unknown Pokémon'}</div></div></div>
        <div class="dbody locked"><div class="facts"><div class="wide">${ic('pin')}<span>${d.seen ? 'Habitat' : 'Rumored habitat'}</span><b>${esc(s.habitat)}</b></div>${d.seen ? `<div class="wide">${ic('eye')}<span>Behavior</span><b>${esc(BEHAVIORS[s.behavior] || '')}</b></div>` : ''}</div>
        ${d.seen ? evoHTML : ''}<div class="lockmsg">${ic('ball')}<p>${d.seen ? `Catch ${esc(s.name)} to complete this Pokédex entry.` : 'You haven\'t encountered this Pokémon yet. Keep exploring Skyreach!'}</p></div></div></div>`;
    }
    return `<div class="pk-dtab"><div class="left"><div class="pk-dprog"><div class="cnt">${ballSVG('poke')}<div><small>Caught</small><b>${caught}<em>/${tot}</em></b></div></div>
      <div class="meter"><div class="track"><i class="s" style="width:${seen / tot * 100}%"></i><i class="c" style="width:${caught / tot * 100}%"></i></div><div class="lg"><span><i class="c"></i>Caught ${caught}</span><span><i class="s"></i>Seen ${seen}</span></div></div></div>
      ${this._filterBar('dex', list.length, tot)}<div class="pk-dgrid pk-scroll" data-sel="${this._dsel}">${cells}</div></div><div class="right">${det}</div></div>`;
  }

  /* ---------------------------------------------------------- bag tab */
  _bagItems() {
    const b = this._ms.balls || {}, out = [];
    const keys = [...new Set([...Object.keys(BALLS).slice(0, 3), ...Object.keys(b)])].filter(k => itemKey(k) !== 'potion');
    for (const k of keys) out.push({ k, n: num(b[k]), ...itemInfo(k) });
    out.push({ k: 'potion', n: this._potions(), ...itemInfo('potion') });
    const inv = this._ms.x?.inv || {}; for (const k in GOODS) if (inv[k] > 0) out.push({ k, n: inv[k], ...itemInfo(k) });
    const p = this._ms.potions;
    if (p && typeof p === 'object') for (const k in p) if (k !== 'potion' && k !== 'count') out.push({ k, n: num(p[k]), ...itemInfo(k) });
    return out;
  }
  _r_bag() {
    const items = this._bagItems(), mode = this._mode;
    this._bsel = clamp(this._bsel, 0, items.length - 1);
    const it = items[this._bsel];
    let list = '', lastCat = '';
    items.forEach((t, i) => {
      if (t.cat !== lastCat) { lastCat = t.cat; list += `<h3 class="pk-h3">${ic(t.cat === 'Medicine' ? 'plus' : t.cat === 'Treasures' || t.cat === 'Valuables' || t.cat === 'Key Items' ? 'star' : t.cat === 'Berries' ? 'grass' : t.cat === 'Evolution Stones' ? 'fairy' : 'ball')}${t.cat}</h3>`; }
      list += `<div class="pk-item${i === this._bsel ? ' sel' : ''}${t.n ? '' : ' none'}" ${mode ? '' : `data-nav="b:${i}"`}><span class="ia">${itemArt(t.k)}</span><span class="nm">${esc(t.name)}</span><b>×${t.n}</b></div>`;
    });
    let right;
    if (mode) {
      right = `<div class="pk-panel pk-healpick"><h3>Use a ${esc(it.name)} on which Pokémon? <em>×${it.n}</em></h3><div class="pk-cards">${this._party().map((m, i) => this._monCard(m, i, { dim: mode.k ? !GOODS[mode.k].use(m) : m.hp >= m.maxHp })).join('')}</div></div>`;
    } else {
      const use = itemKey(it.k) === 'potion' || !!GOODS[it.k]?.use;
      right = `<div class="pk-panel pk-idetail" data-k="${itemKey(it.k)}"><div class="hero">${ic('ball', 'wm')}<div class="big">${itemArt(it.k)}</div></div>
        <div class="dbody"><div class="no">${it.cat}</div><h2>${esc(it.name)}</h2><p>${esc(it.desc)}</p>
        <div class="facts"><div><span>In bag</span><b>×${it.n}</b></div>${it.mul ? `<div><span>Catch rate</span><b>${it.mul > 100 ? 'Guaranteed' : '×' + it.mul}</b></div>` : ''}${GOODS[it.k]?.sell ? `<div><span>Sells for</span><b>₽${GOODS[it.k].sell}</b></div>` : ''}${it.k === 'shard' && this._ms.x ? `<div><span>Hidden in all</span><b>${this._ms.x.shards[1]}</b></div>` : ''}</div>
        ${use ? `<button class="pk-btn primary${it.n ? '' : ' off'}" data-nav="use" data-skip="1" data-nohover="1">${key('Enter')}<span>Use</span></button>` : isBall(it.k) ? `<div class="tip">${key('G', 'world')} Cycle balls while exploring</div>` : ''}</div></div>`;
    }
    return `<div class="pk-btab"><div class="left pk-scroll">${list}</div><div class="right">${right}</div></div>`;
  }

  /* ---------------------------------------------------------- map tab */
  _r_map() {
    const map = this._ms.map || {}, pois = map.pois || [];
    this._msel = clamp(this._msel || 0, 0, Math.max(0, pois.length - 1));
    const pc = v => (clamp(num(v)) * 100).toFixed(2) + '%';
    const pl = map.player;
    const labels = (map.labels || []).map(l => `<span class="pk-region" style="left:${pc(l.u)};top:${pc(l.v)}">${esc(l.label)}</span>`).join('');
    const pins = labels + pois.map((p, i) => `<div class="pk-poi${i === this._msel ? ' sel' : ''}${p.u > 0.72 ? ' flip' : ''}${p.minor ? ' minor' : ''}${p.found === false ? ' unk' : ''}" data-pin="${i}" data-k="${esc(p.kind)}" style="left:${pc(p.u)};top:${pc(p.v)}"><span class="g">${ic(ICONS[p.kind] ? p.kind : 'pin')}</span><span class="lb">${esc(p.label)}</span></div>`).join('');
    const me = pl ? `<div class="pk-me" style="left:${pc(pl.u)};top:${pc(pl.v)};--rot:${(-num(pl.heading)).toFixed(3)}rad"><i class="cone"></i>${ic('arrow')}</div>` : '';
    const kinds = [...new Set(pois.map(p => p.kind))];
    return `<div class="pk-mtab"><div class="pk-mapframe"><canvas></canvas>${map.canvas ? '' : '<div class="pk-empty">Map unavailable</div>'}${pins}${me}<div class="north">N</div></div>
      <div class="right"><div class="pk-mapnow"><small>Current location</small><h2>${esc(this._zone || 'Skyreach')}</h2><div class="w">${ic(weatherIcon(this._wi === 'moon' || this._wi === 'sun' ? 'clear' : this._wi, this._time))}${fmtClock(this._time)}</div>
      ${this._objective ? `<div class="o">${ic('target')}<span>${esc(this._objective)}</span></div>` : ''}</div>
      <h3 class="pk-h3">${ic('pin')}Locations</h3>
      <div class="pk-poilist pk-scroll">${pois.map((p, i) => `<div class="pk-poirow${i === this._msel ? ' sel' : ''}" data-nav="m:${i}" data-k="${esc(p.kind)}"><span class="g">${ic(ICONS[p.kind] ? p.kind : 'pin')}</span><span>${esc(p.label)}</span>${p.travel ? `<em>${ic('flying')}Travel</em>` : p.found && p.id ? `<em class="ok">${ic('check')}</em>` : ''}</div>`).join('') || '<div class="pk-empty">No locations discovered.</div>'}</div>
      ${pois[this._msel] ? `<div class="pk-poiinfo"><div><b>${esc(pois[this._msel].label)}</b><small>${esc(pois[this._msel].desc || (pois[this._msel].kind === 'boss' ? 'Rayquaza circles above the summit.' : 'Part of the Skyreach valley.'))}</small></div>${pois[this._msel].kind === 'camp' ? `<button class="pk-btn primary${pois[this._msel].travel ? '' : ' off'}" data-nav="travel" data-skip="1" data-nohover="1">${ic('flying')}<span>${pois[this._msel].travel ? 'Travel' : 'Locked'}</span></button>` : ''}</div>` : ''}
      <div class="pk-legend"><span class="me">${ic('arrow')}You</span>${kinds.map(k => `<span data-k="${esc(k)}">${ic(ICONS[k] ? k : 'pin')}${esc(POI_NAMES[k] || cap(k))}</span>`).join('')}</div></div></div>`;
  }
  _drawMap() {
    const c = $(this.mbody, '.pk-mapframe canvas'), s = this._ms.map?.canvas;
    if (!c || !s || !s.width) return;
    const n = Math.min(2048, Math.max(s.width, Math.round(c.clientWidth * (window.devicePixelRatio || 1))));
    c.width = c.height = n;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    try { g.drawImage(s, 0, 0, n, n); if (this._ms.map.overlay) g.drawImage(this._ms.map.overlay, 0, 0, n, n); } catch (e) { /* ignore unusable source */ }
  }

  /* ---------------------------------------------------------- journal tab */
  _r_journal() {
    const X = this._ms.x; if (!X) return '<div class="pk-empty">Nothing in your journal yet.</div>';
    const qs = [...X.quests].sort((a, b) => a.done - b.done || b.tracked - a.tracked);
    const done = qs.filter(q => q.done).length;
    const rowOf = q => `<div class="pk-quest${q.done ? ' done' : ''}${q.tracked ? ' on' : ''}" data-nav="q:${q.id}"><div class="qi">${ic(q.done ? 'check' : 'target')}</div>
      <div class="qb"><div class="qt"><b>${esc(q.name)}</b>${q.tracked ? '<em>Tracking</em>' : ''}<span>${q.val}/${q.goal}</span></div><small>${esc(q.desc)}</small><div class="qbar"><i style="width:${(q.val / Math.max(1, q.goal) * 100).toFixed(1)}%"></i></div></div>
      <div class="qr">${Object.entries(q.reward).map(([k, n]) => `<span title="${esc(itemInfo(k).name)}"><i>${itemArt(k)}</i>×${n}</span>`).join('')}</div></div>`;
    const rows = qs.map(rowOf).join(''); const ADV = this._ms.adv;
    const grp = (k, l, hint) => `<h4>${l}<small>${hint}</small></h4><div class="pk-mounts">${X.mounts.filter(m => m.kind === k).map(m => `<div class="pk-mnt${m.sel ? ' on' : ''}${m.open ? '' : ' lock'}" data-nav="mt:${m.id}" title="${esc(SPECIES[m.id].name)}"><img src="${iconOf(m.id)}" alt="" draggable="false"><b>${esc(SPECIES[m.id].name)}</b><small>${m.open ? (m.sel ? 'Selected' : m.speed + ' m/s') : m.hint || 'Catch to ride'}</small></div>`).join('')}</div>`;
    const head = `<h3 class="pk-h3">${ic('target')}Side Objectives <em>${done}/${qs.length}</em><small>${ic('star')} Star Shards ${X.shards[0]}/${X.shards[1]}</small></h3>`;
    const S = ADV?.story, sides = ADV ? [...ADV.sides].sort((a, b) => a.done - b.done) : [];
    const story = S ? `<div class="pk-story"><small>${esc(S.head)}</small><h2>${esc(S.title)}</h2><p>${esc(S.text)}</p><div class="now">${ic('star')}<span>${esc(S.now)}</span></div><div class="steps">${Array.from({ length: S.n }, (_, i) => `<i class="${i < S.at ? 'on' : i === S.at ? 'cur' : ''}"></i>`).join('')}</div></div>` : '';
    const body = S ? `${story}<div class="pk-quests pk-scroll">${ADV.x4?.top || ''}<h3 class="pk-h3">${ic('side')}Village Quests <em>${sides.filter(q => q.done).length}/${sides.length}</em><small>₽${ADV.cash.toLocaleString('en-US')}</small></h3>${sides.map(rowOf).join('') || '<div class="pk-empty">Look for villagers marked with a blue ! to find quests.</div>'}${ADV.x4?.mid || ''}${head}${rows}${ADV.x4?.bottom || ''}</div>` : `${head}<div class="pk-quests pk-scroll">${rows}</div>`;
    return `<div class="pk-jtab"><div class="left">${body}</div>
      <div class="right"><h3 class="pk-h3">${ic('run')}Mounts <em>${X.mounts.filter(m => m.open).length}/${X.mounts.length}</em></h3><div class="pk-scroll pk-mlist">${grp('land', 'Land', keyLabel('E') + ' to ride')}${grp('fly', 'Flying', keyLabel('V') + ' to take off')}${grp('water', 'Water', keyLabel('E') + ' near water')}</div></div></div>`;
  }

  /* ---------------------------------------------------------- settings tab */
  _r_settings() {
    const S = this._set;
    const seg = (opts, cur) => `<div class="pk-seg">${opts.map(([v, l, i]) => `<span class="${String(v) === String(cur) ? 'on' : ''}" data-opt="${v}">${i ? ic(i) : ''}${l}</span>`).join('')}</div>`;
    const row = (id, icon, label, desc, ctl) => `<div class="pk-srow" data-nav="s:${id}"><div class="si">${ic(icon)}</div><div class="sl"><b>${label}</b><small>${desc}</small></div><div class="sc">${ctl}</div></div>`;
    const sens = clamp(num(S.sensitivity, 1), 0.3, 2), pct = ((sens - 0.3) / 1.7 * 100).toFixed(1);
    const ti = this._tskip ?? 1;
    return `<div class="pk-stab${S.diff ? ' more' : ''}"><div class="pk-panel pk-settings">
      ${row('muted', S.muted ? 'mute' : 'sound', 'Sound', 'Music, effects and Pokémon cries', seg([['false', 'On'], ['true', 'Muted']], !!S.muted))}
      ${row('quality', 'fairy', 'Graphics Quality', 'Lower this for smoother performance', seg([['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], S.quality))}
      ${S.difficulty ? row('difficulty','star','Training', this._ms.battling ? 'Change between battles' : 'Changes EXP Share, XP and future battles in this slot', this._ms.battling ? profiles[S.difficulty].label : seg(Object.entries(profiles).map(([id,p]) => [id,p.label]), S.difficulty)) : ''}
      ${row('sensitivity', 'eye', 'Camera Sensitivity', 'How quickly the camera turns', `<div class="pk-slider"><div class="tr"><i style="width:${pct}%"></i><b style="left:${pct}%"></b></div></div><span class="val">${sens.toFixed(2)}</span>`)}
      ${row('weather', weatherIcon(S.weather), 'Weather', 'Let the skies change, or hold one forecast', seg(WEATHERS.map(w => [w, cap(w), weatherIcon(w)]), S.weather))}
      ${row('timeSkip', 'clock', 'Time of Day', `Rest until a chosen hour · now ${fmtClock(this._time)}`, `<div class="pk-seg act">${TIMES.map(([l, , i], k) => `<span class="${k === ti ? 'pick' : ''}${this._tskipped === k ? ' on' : ''}" data-opt="${k}" data-tod="${k}">${ic(i)}${l}</span>`).join('')}</div>`)}
      ${S.diff ? row('diff', 'fighting', 'Difficulty', esc(this._ms.adv?.diffNote || ''), seg(DIFF_IDS.map(d => ['d-' + d, DIFFS[d].name]), S.diff)) : ''}
      </div>
      <div class="pk-quitrow"><button class="pk-btn" data-nav="s:save">Save now</button><span class="pk-save-time">${S.savedTime === 'Export needed' ? 'Save failed · export needed' : S.savedTime ? 'Saved at ' + S.savedTime : 'No checkpoint yet'}</span><button class="pk-btn quit${this._quitArm ? ' armed' : ''}" data-nav="s:quit">${ic('exit')}<span>${this._quitArm ? 'Press again to quit to title' : 'Quit to Title'}</span></button></div></div>`;
  }
  _setting(k, v) {
    if (k !== 'timeSkip') {
      if (this._set[k] === v) return;
      this._set[k] = v;
    } else this._time = v;
    this._call('onSetting', k, v);
    if (this._open) this._render();
  }
  _opt(id, v) {
    const k = id.split(':')[1];
    this._sfx('uiSelect');
    if (k === 'muted') this._setting(k, v === 'true');
    else if (k === 'timeSkip') { this._tskip = this._tskipped = +v; this._setting(k, TIMES[+v][1]); }
    else this._setting(k, v);
  }
  _adjust(k, d) {
    const S = this._set;
    const cyc = (arr, cur) => arr[(Math.max(0, arr.indexOf(cur)) + d + arr.length) % arr.length];
    if (k === 'quit') return;
    this._sfx('uiMove');
    if (k === 'muted') this._setting(k, !S.muted);
    else if (k === 'difficulty' && !this._ms.battling) this._setting(k, cyc(Object.keys(profiles), S.difficulty));
    else if (k === 'quality') this._setting(k, cyc(['high', 'medium', 'low'], S.quality));
    else if (k === 'diff') this._setting(k, cyc(DIFF_IDS.map(d => 'd-' + d), S.diff));
    else if (k === 'weather') this._setting(k, cyc(WEATHERS, S.weather));
    else if (k === 'sensitivity') this._setting(k, Math.round(clamp(num(S.sensitivity, 1) + d * 0.1, 0.3, 2) * 100) / 100);
    else if (k === 'timeSkip') { this._tskip = cyc([0, 1, 2, 3], this._tskip ?? 1); this._render(); }
  }
  _setActivate(k, mouse) {
    if (k === 'save') return this._call('onManualSave');
    if (k === 'quit') {
      if (!this._quitArm) { this._quitArm = true; this._sfx('uiSelect'); return this._render(); }
      this._quitArm = false; this._sfx('uiSelect');
      this.closeMenu();
      return this._call('onQuit');
    }
    if (mouse) return;
    if (k === 'timeSkip') return this._opt('s:timeSkip', this._tskip ?? 1);
    if (k !== 'sensitivity') this._adjust(k, 1);
  }

  _r_help() { return `<div class="pk-htab"><div class="pk-rebind"><button class="pk-btn primary" data-nav="bind:1">${ic('gear')}<span>${INPUT.pad ? 'Remap controller buttons' : 'Rebind keys'}</span></button></div>${controlsHTML()}</div>`; }
}
export const UIH = { ic, tdot, moveBadge, mvNote, itemArt };
