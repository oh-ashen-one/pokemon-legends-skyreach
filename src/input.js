// Shared input-device state and button prompts for keyboard and controller.
export const INPUT = { pad: false, style: 'xbox' };

const XBOX = { A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', Back: 'View', Start: 'Menu', LS: 'L', RS: 'R', L3: 'L3', R3: 'R3', Up: '▲', Down: '▼', Left: '◀', Right: '▶', Dpad: '✚' };
const PS = { ...XBOX, A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', Back: 'Share', Start: 'Options' };
const COLOR = { A: '#3fbf5f', B: '#e8453c', X: '#3a8ee6', Y: '#e8b020' };

// Keyboard prompt -> controller button, per context.
const MAP = {
  world: { Y: 'Back', Next: 'A', E: 'A', Space: 'B', C: 'X', V: 'Y', Shift: 'L3', RMB: 'LT', LMB: 'RT', X: 'RT', Z: 'LT', G: 'LB', Q: 'RB', R: 'Right', H: 'Left', F: 'R3', B: 'Down', T: 'Up', M: 'Back', Tab: 'Start', J: 'Start', P: 'Start', Enter: 'A', Esc: 'B', WASD: 'LS', Mouse: 'RS' },
  ride: { Shift: 'RB' },
  fly: { E: 'B', V: 'B', Space: 'A', C: 'LT', Shift: 'RT', B: 'Down', M: 'Back', Tab: 'Start' },
  battle: { Y: 'Back', N: 'L3', 1: 'X', 2: 'Y', 3: 'B', 4: 'A', '1–4': 'X Y B A', Space: 'RB', K: 'LB', R: 'Right', H: 'Left', Q: 'Down', F: 'R3', RMB: 'LT', LMB: 'RT', X: 'RT', G: 'Up', Tab: 'Start' },
  menu: { Enter: 'A', Next: 'A', E: 'A', Space: 'A', Esc: 'B', B: 'B', Q: 'LB', R: 'RB', C: 'X', '/': 'Y', F: 'Y', Tab: 'Start', 'W A S D': 'Dpad', 'W S': 'Dpad', 'A D': 'Dpad' },
};
export const padName = b => b.split(' ').map(k => (INPUT.style === 'ps' ? PS : XBOX)[k] || k).join(' ');
export function padFor(k, ctx = 'world') { const b = (MAP[ctx] || MAP.world)[k] ?? (ctx === 'fly' ? MAP.world[k] : undefined); return ctx === 'world' && b && BIND.pad[b] ? BIND.pad[b] : b; }
export function glyph(b, cls = '') {
  const one = b.split(' ');
  return one.map(k => `<kbd class="pk-key pad ${cls}"${COLOR[k] ? ` style="--pc:${COLOR[k]}" data-face="1"` : ''}>${padName(k)}</kbd>`).join('');
}
export const label = (k, ctx = 'world') => { if (!INPUT.pad) return ctx === 'menu' ? k : keyName(k); if (k === 'Y') return 'Hold ' + padName('Back'); const b = padFor(k, ctx); return b ? padName(b) : k; };
// Replace {E}-style tokens in tutorial text with the right prompt for the active device.
export const fill = (s, ctx = 'world') => (INPUT.pad ? String(s).replace(/[Pp]ress \{Y\}/g, m => (m[0] === 'P' ? 'H' : 'h') + 'old ' + padName('Back')) : String(s)).replace(/\{([^}]+)\}/g, (_, k) => { const [key, c] = k.split('@'); return label(key, c || ctx); });

// ---------------------------------------------------------------- rebinding
// Gameplay actions, keyed by their default code. `bind` maps default code -> chosen code.
export const ACTIONS = [['KeyW', 'Move forward'], ['KeyS', 'Move back'], ['KeyA', 'Move left'], ['KeyD', 'Move right'], ['ShiftLeft', 'Sprint'], ['Space', 'Jump / Pokémon dodge'], ['KeyN', 'Trainer roll (battle)'], ['KeyC', 'Crouch / descend'],
  ['KeyE', 'Talk / interact / ride'], ['Enter', 'Advance dialogue'], ['KeyV', 'Take flight'], ['KeyB', 'Switch mount'], ['KeyT', 'Skip time'], ['KeyZ', 'Aim (toggle)'], ['KeyX', 'Throw ball (any time)'], ['KeyG', 'Cycle ball'],
  ['KeyQ', 'Partner / run away'], ['Digit1', 'Move 1'], ['Digit2', 'Move 2'], ['Digit3', 'Move 3'], ['Digit4', 'Move 4'], ['KeyK', 'Team-up attack'], ['KeyF', 'Lock on / switch target'],
  ['KeyR', 'Switch party member'], ['KeyH', 'Use Potion'], ['KeyP', 'Pokédex'], ['KeyM', 'Map'], ['KeyJ', 'Journal'], ['KeyY', 'Co-op: emotes & regroup']];
export const PAD_ACTIONS = [['A', 'Talk / interact'], ['B', 'Jump'], ['X', 'Crouch'], ['Y', 'Take flight'], ['LB', 'Cycle ball'], ['RB', 'Partner'], ['RT', 'Throw ball'], ['Right', 'Switch party member'], ['Left', 'Use Potion'], ['Down', 'Switch mount'], ['Up', 'Skip time'], ['R3', 'Battle target']];
export const BIND = { keys: {}, pad: {} };
try { Object.assign(BIND, JSON.parse(localStorage.getItem('skyreach-keys') || '{}')); } catch {}
let rev = {}, revPad = {};
const index = () => { rev = {}; revPad = {}; for (const k in BIND.keys) if (k !== 'Enter') rev[BIND.keys[k]] = k; for (const k in BIND.pad) revPad[BIND.pad[k]] = k; };
index();
const store = () => { index(); try { localStorage.setItem('skyreach-keys', JSON.stringify(BIND)); } catch {} };
export const mapKey = c => rev[c] === 'Enter' ? c : rev[c] || (BIND.keys[c] && c !== 'Enter' ? '' : c);
// Keys that move dialogue along: the chosen dialogue key and the talk key.
export const talkKey = c => c === (BIND.keys.Enter || 'Enter') || mapKey(c) === 'KeyE';
export const mapPad = b => revPad[b] || (BIND.pad[b] ? '' : b);
function rebind(set, list, def, to) {
  const cur = set[def] || def; if (cur === to) return;
  // The dialogue key only applies inside conversations, so it never takes a key away from the world.
  const other = def !== 'Enter' && list.map(a => a[0]).find(a => a !== def && a !== 'Enter' && (set[a] || a) === to); if (other) set[other] = cur;
  set[def] = to; for (const k in set) if (set[k] === k) delete set[k]; store();
}
export const bindKey = (def, to) => rebind(BIND.keys, ACTIONS, def, to);
export const bindPad = (def, to) => rebind(BIND.pad, PAD_ACTIONS, def, to);
export const resetBinds = () => { BIND.keys = {}; BIND.pad = {}; store(); };
export const codeName = c => ({ ShiftLeft: 'Shift', ShiftRight: 'RShift', ControlLeft: 'Ctrl', ControlRight: 'RCtrl', AltLeft: 'Alt', CapsLock: 'Caps', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' })[c] || c.replace(/^Key|^Digit/, '').replace('Arrow', '');
const codeOf = k => k === 'Shift' ? 'ShiftLeft' : k === 'Space' ? 'Space' : /^[A-Z]$/.test(k) ? 'Key' + k : /^[1-4]$/.test(k) ? 'Digit' + k : null;
export function keyName(k) {
  if (k === 'RMB') return 'Right mouse';
  if (!Object.keys(BIND.keys).length) return k === 'Next' ? 'Enter' : k;
  if (k === 'WASD') return [...'WASD'].map(keyName).join(''); if (k === '1–4') return [...'1234'].map(keyName).join(' ');
  if (k === 'Next') return codeName(BIND.keys.Enter || 'Enter'); const c = codeOf(k); return c && BIND.keys[c] ? codeName(BIND.keys[c]) : k;
}
