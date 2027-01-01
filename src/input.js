// Shared input-device state and button prompts for keyboard and controller.
export const INPUT = { pad: false, style: 'xbox' };

const XBOX = { A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', Back: 'View', Start: 'Menu', LS: 'L', RS: 'R', L3: 'L3', R3: 'R3', Up: '▲', Down: '▼', Left: '◀', Right: '▶', Dpad: '✚' };
const PS = { ...XBOX, A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', Back: 'Share', Start: 'Options' };
const COLOR = { A: '#3fbf5f', B: '#e8453c', X: '#3a8ee6', Y: '#e8b020' };

// Keyboard prompt -> controller button, per context.
const MAP = {
  world: { E: 'A', Space: 'B', C: 'X', V: 'Y', Shift: 'L3', RMB: 'LT', LMB: 'RT', X: 'RT', Z: 'LT', G: 'LB', Q: 'RB', R: 'Right', H: 'Left', F: 'R3', B: 'Down', T: 'Up', M: 'Back', Tab: 'Start', J: 'Start', P: 'Start', Enter: 'A', Esc: 'B', WASD: 'LS', Mouse: 'RS' },
  fly: { E: 'B', V: 'B', Space: 'A', C: 'LT', Shift: 'RT', B: 'Down', M: 'Back', Tab: 'Start' },
  battle: { 1: 'X', 2: 'Y', 3: 'B', 4: 'A', '1–4': 'X Y B A', Space: 'RB', K: 'LB', R: 'Right', H: 'Left', Q: 'Down', F: 'R3', RMB: 'LT', LMB: 'RT', G: 'Up', Tab: 'Start' },
  menu: { Enter: 'A', E: 'A', Space: 'A', Esc: 'B', B: 'B', Q: 'LB', R: 'RB', C: 'X', '/': 'Y', F: 'Y', Tab: 'Start', 'W A S D': 'Dpad', 'W S': 'Dpad', 'A D': 'Dpad' },
};
export const padName = b => b.split(' ').map(k => (INPUT.style === 'ps' ? PS : XBOX)[k] || k).join(' ');
export function padFor(k, ctx = 'world') { return (MAP[ctx] || MAP.world)[k] ?? (ctx === 'fly' ? MAP.world[k] : undefined); }
export function glyph(b, cls = '') {
  const one = b.split(' ');
  return one.map(k => `<kbd class="pk-key pad ${cls}"${COLOR[k] ? ` style="--pc:${COLOR[k]}" data-face="1"` : ''}>${padName(k)}</kbd>`).join('');
}
export const label = (k, ctx = 'world') => { if (!INPUT.pad) return k; const b = padFor(k, ctx); return b ? padName(b) : k; };
// Replace {E}-style tokens in tutorial text with the right prompt for the active device.
export const fill = (s, ctx = 'world') => String(s).replace(/\{([^}]+)\}/g, (_, k) => { const [key, c] = k.split('@'); return label(key, c || ctx); });
