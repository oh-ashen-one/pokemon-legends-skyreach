// Game controller support. Buttons are translated into the same actions the keyboard triggers.
import { INPUT, mapPad } from './input.js';

const BTN = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right'];
const COMMON = { R3: 'KeyF', Start: 'Tab', Back: 'KeyM', Right: 'KeyR', Left: 'KeyH', RT: 'KeyX' };
const WORLD = { ...COMMON, A: 'KeyE', B: 'Space', X: 'KeyC', Y: 'KeyV', LB: 'KeyG', RB: 'KeyQ', Down: 'KeyB', Up: 'KeyT' };
const FLY = { ...COMMON, B: 'KeyE', Y: 'KeyV', Down: 'KeyB', Up: 'KeyT' };
const BATTLE = { ...COMMON, X: 'Digit1', Y: 'Digit2', B: 'Digit3', A: 'Digit4', RB: 'Space', LB: 'KeyK', Down: 'KeyQ', Up: 'KeyG' };
const MENU = { A: 'Enter', B: 'Escape', X: 'KeyC', LB: 'KeyQ', RB: 'KeyR', Start: 'Tab', Back: 'KeyM', Up: 'ArrowUp', Down: 'ArrowDown', Left: 'ArrowLeft', Right: 'ArrowRight' };
const NAV = { A: 'ok', B: 'back', LB: 'prev', RB: 'next', Start: 'back', Up: 'up', Down: 'down', Left: 'left', Right: 'right' };
const dz = (x, y) => { const l = Math.hypot(x, y); if (l < 0.16) return [0, 0]; const k = Math.min(1, (l - 0.16) / 0.78) / l; return [x * k, y * k]; };

export class Pad {
  constructor(g) {
    this.g = g; this.held = {}; this.rep = {}; this.mx = this.my = this.lx = this.ly = 0; this.sprint = false; this.aim = false; this.ctx = '';
    const off = e => { if (INPUT.pad && e.isTrusted && (e.type !== 'mousemove' || Math.abs(e.movementX) + Math.abs(e.movementY) > 12)) this.set(false); };
    for (const t of ['keydown', 'mousedown', 'mousemove']) addEventListener(t, off, true);
  }
  set(on) {
    if (INPUT.pad === on) return; INPUT.pad = on; this.g.ui.el.classList.toggle('pad-on', on);
    if (on) { document.exitPointerLock?.(); this.g.audio.unlock(); } else { this.sprint = this.aim = false; this.mx = this.my = this.lx = this.ly = 0; }
    this.g.ui.refreshKeys(); const m = this.g.ui3.modal; if (m && m.kind !== 'talk' && m.kind !== 'credits') this.g.ui3.render();
  }
  read() { if (this.fake) return this.fake; let l; try { l = navigator.getGamepads?.() || []; } catch { return null; } for (const p of l) if (p && p.connected && p.buttons.length >= 10) return p; return null; }
  poll(dt) {
    const p = this.read(); if (!p) { if (INPUT.pad) this.set(false); return; }
    const [mx, my] = dz(p.axes[0] || 0, p.axes[1] || 0), [lx, ly] = dz(p.axes[2] || 0, p.axes[3] || 0);
    const now = {}; let any = !!(mx || my || lx || ly);
    BTN.forEach((b, i) => { const s = p.buttons[i]; now[b] = !!s && (s.pressed || s.value > 0.4); if (now[b]) any = true; });
    if (any && !INPUT.pad) { INPUT.style = /054c|playstation|dualsense|dualshock|wireless controller/i.test(p.id || '') && !/xbox|045e/i.test(p.id || '') ? 'ps' : 'xbox'; this.set(true); }
    if (!INPUT.pad) { this.held = now; return; }
    this.mx = mx; this.my = my; this.lx = lx; this.ly = ly;
    const g = this.g, ui = g.ui, u3 = g.ui3;
    const ctx = u3.open ? 'modal' : ui.isOpen || ui._end || (g.mode === 'title') ? 'menu' : g.mode !== 'play' ? 'none' : g.cine ? 'cine' : g.battle ? 'battle' : g.player.mountFly ? 'fly' : 'world';
    // Buttons still held across a context change must be released first.
    if (ctx !== this.ctx) { this.backT = 0; this.backDone = false; this.ctx = ctx; this.stale = { ...this.held }; this.rep = {}; if (ctx !== 'world') this.sprint = false; }
    const prev = this.held; this.held = now;
    for (const b in this.stale) if (!now[b]) this.stale[b] = false;
    const down = b => now[b] && !this.stale[b]; this.down = down;
    if (ctx === 'modal' && u3.modal.wait && u3.modal.capture) { for (const b of BTN) if (down(b) && !prev[b]) { u3.modal.capture(b); this.stale[b] = true; this.rep[b] = 0.6; break; } return; }
    if (ctx === 'modal' || ctx === 'menu') {
      const dirs = { Up: down('Up') || my < -0.55, Down: down('Down') || my > 0.55, Left: down('Left') || mx < -0.55, Right: down('Right') || mx > 0.55 };
      for (const d in dirs) { if (!dirs[d]) { delete this.rep[d]; continue; } const r = this.rep[d]; if (r === undefined) { this.rep[d] = 0.38; this.press(ctx, d); } else if ((this.rep[d] -= dt) <= 0) { this.rep[d] = 0.11; this.press(ctx, d, true); } }
      for (const b of BTN) if (!(b in dirs) && down(b) && !prev[b]) { this.press(ctx, b); break; }
      if (ly) { const sc = ctx === 'modal' ? u3.layer.querySelector('.sc') : [...ui.mbody.querySelectorAll('.pk-scroll')].pop() || ui.thelp; if (sc) sc.scrollTop += ly * 700 * dt; }
      return;
    }
    // In a co-op room, holding View opens the co-op wheel and tapping it still opens the map.
    if (g.coop?.live && ctx !== 'cine' && ctx !== 'none') {
      if (down('Back')) { this.backT = (this.backT || 0) + dt; if (this.backT > 0.3 && !this.backDone) { this.backDone = true; g.onKey('KeyY'); } }
      else if (this.backT) { const tap = !this.backDone; this.backT = 0; this.backDone = false; if (tap) this.press(ctx, 'Back'); }
      for (const b of BTN) if (b !== 'Back' && down(b) && !prev[b]) this.press(ctx, b); return;
    }
    for (const b of BTN) if (down(b) && !prev[b]) this.press(ctx, b);
  }
  press(ctx, b, repeat = false) {
    const g = this.g;
    if (ctx === 'modal') { if (NAV[b]) g.ui3.nav(NAV[b]); return; }
    if (ctx === 'menu') {
      if (b === 'Y') return g.ui.padFilter?.();
      const code = g.mode === 'title' && b === 'Start' ? 'Enter' : MENU[b]; if (!code) return;
      if (document.activeElement && /INPUT|SELECT/.test(document.activeElement.tagName)) document.activeElement.blur();
      g.ui._onKey({ code, key: code, repeat, timeStamp: performance.now() + 1, target: document.body, preventDefault() {}, stopImmediatePropagation() {} }); return;
    }
    if (ctx === 'cine') { if (b === 'B') g.ui3.onAnyKey?.('KeyB'); return; }
    if (ctx === 'none') return;
    if (b === 'L3' && ctx === 'battle' && g.splitDodge) return g.onKey('KeyN');
    if (b === 'L3') { this.sprint = !this.sprint; return; }
    if (ctx === 'world') b = mapPad(b);
    const k = (ctx === 'battle' ? BATTLE : ctx === 'fly' ? FLY : WORLD)[b]; if (k) g.onKey(k);
  }
  apply(I, dt) {
    if (!INPUT.pad || !this.down) return;
    if (this.mx || this.my) { I.x = this.mx; I.y = -this.my; }
    const g = this.g, fly = this.ctx === 'fly';
    if (fly) { I.up = (this.down('A') ? 1 : 0) - (this.down('LT') ? 1 : 0); if (this.down('RT')) I.sprint = true; }
    else if (this.ctx === 'world' && g.player.mount && this.down('RB')) I.sprint = true;
    if (this.sprint) { if (!this.mx && !this.my) { this.idle = (this.idle || 0) + dt; if (this.idle > 0.4) this.sprint = false; } else this.idle = 0; I.sprint = true; }
    const aim = !fly && (this.ctx === 'world' || this.ctx === 'battle') && this.down('LT'); if (aim !== this.aim) { this.aim = aim; g.mouse.r = aim; }
    const k = 1100 * dt; g.mouse.dx += this.lx * Math.abs(this.lx) * k; g.mouse.dy += this.ly * Math.abs(this.ly) * k * 0.7;
  }
}
