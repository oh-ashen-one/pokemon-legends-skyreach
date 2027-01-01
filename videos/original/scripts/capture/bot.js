import * as THREE from 'three';
import { makeMon, SPECIES, MOVES, DEX_ORDER, levelUp } from 'game/data.js';
import { L, getHeight, ascentPath, inTallGrass } from 'game/terrain.js';
import { groundY } from 'game/creature.js';
import { nearCollider } from 'game/foliage.js';
import { clamp, damp, dampAngle, wrapAngle, lerp } from 'game/util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function makeBot(g, clock) {
  const P = g.player, ui = g.ui, sky = g.world.sky;
  const B = { g, P, ui, sky, L, V, MOVES, DEX_ORDER, ascentPath, getHeight, groundY, marks: [], hooks: [] };

  // caption chip
  const cap = document.createElement('div');
  cap.style.cssText = 'position:fixed;left:50%;bottom:150px;transform:translate(-50%,8px);opacity:0;transition:opacity .3s,transform .3s;z-index:50;padding:7px 20px 8px;border-radius:999px;background:rgba(14,20,40,.78);color:#fff;font:800 20px "PK Nunito",sans-serif;letter-spacing:.01em;white-space:nowrap;box-shadow:0 4px 18px rgba(0,0,0,.3), inset 0 0 0 1.5px rgba(255,255,255,.18);pointer-events:none';
  document.body.append(cap);
  let capT = 0;
  B.cap = (text, dur = 3.2) => { cap.textContent = text; cap.style.opacity = 1; cap.style.transform = 'translate(-50%,0)'; capT = dur; B.placeCap(); };
  B.placeCap = () => { const m = ui.isOpen; cap.style.bottom = m ? '6px' : g.battle ? 'auto' : '64px'; cap.style.top = !m && g.battle ? '112px' : 'auto'; cap.style.fontSize = m ? '16px' : '20px'; cap.style.padding = m ? '4px 16px' : '7px 20px 8px'; cap.style.left = m ? '27%' : '50%'; };
  B.uncap = () => { capT = 0; cap.style.opacity = 0; cap.style.transform = 'translate(-50%,8px)'; };
  const shown = new Set(); const zb = ui.zoneBanner.bind(ui); ui.zoneBanner = (n, s) => { if (shown.has(n) || !B.banner) return; shown.add(n); zb(n, s); };
  const giveExp = g.giveExp.bind(g); g.giveExp = (n, w, d) => giveExp(n, w, d > 2 ? 1.6 : d);
  B.mark = n => { B.marks.push([+clock().toFixed(1), n]); console.log('MARK ' + clock().toFixed(1) + ' ' + n); };

  B.wait = s => ({ s });
  B.until = (fn, max = 10, name = 'until') => ({ fn, max, name });

  // input through the game's own handlers
  B.key = code => {
    if (ui.isOpen || ui._end || (ui._tstage && ui._tstage !== 'done')) { const e = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }); Object.defineProperty(e, 'timeStamp', { value: performance.now() + 1 }); window.dispatchEvent(e); }
    else g.onKey(code);
  };
  B.hold = (...ks) => { g.keys = {}; for (const k of ks) g.keys[k] = true; };
  B.stop = () => { g.keys = {}; B.goal = null; };
  B.aim = on => { g.mouse.r = on; };
  B.focus = id => ui._focus(id);
  B.act = id => { ui._focus(id); ui._activate(id); };

  // camera & movement steering
  B.look = null; B.goal = null; B.orbit = 0; B.pitch = null;
  B.face = (x, z, k = 4, off = 0) => { B.look = { x, z, k, off }; };
  B.track = (c, k = 4, off = 0) => { B.look = { c, k, off }; };
  B.free = () => { B.look = null; B.orbit = 0; B.pitch = null; };
  B.go = (x, z, { sprint = false, near = 1, k = 3.5 } = {}) => { B.goal = { x, z, sprint, near, k }; B.look = null; };
  B.arrived = () => !B.goal;

  // staging
  B.cut = (x, z, yaw, { time, weather = 'clear', clear = 90, pitch = 0.13, keepAlly = true } = {}) => {
    B.stop(); B.free(); B.hooks = []; B.anchor = null; B.home = null; B.banner = false; B.aim(false); B.uncap();
    if (ui.isOpen) ui.closeMenu();
    if (g.battle) g.endBattle('x');
    for (const b of g.balls) b.mesh.removeFromParent(); for (const c of g.captures) c.mesh.removeFromParent(); g.balls = []; g.captures = [];
    g.timers = []; g.throwing = false; g.forceCatch = undefined; g.fastCatch = false; g.aimTarget = null; g.damageHook = null; g.passive = false; g.godMode = false; g.slowT = 0; g.cam.override = null; g.cam.zoom = 1; g.cam.inCap = false; g.cam.manualT = 0; g.cam.shake = 0; g.flashA = 0; g.musicHold = 0;
    if (P.mount) { P.mount.dispose(); P.mount = null; P.mountKind = null; P.actor.blob.visible = true; }
    P.crouch = false; P.actor.stopOnce(); P.throwT = -1; P.lockT = 0; P.dodgeT = 0; P.onGround = true; P.stamina = 1; P.faceYaw = null; P.idleAnim = null; P.idleT = 0;
    g.vfx.clear(); ui.clearTransient(); ui.toasts.replaceChildren(); ui.catchEl.hidden = true; ui.catchEl._s = false; ui.el.classList.remove('catching'); ui.banner.style.visibility = '';
    if (time != null) g.skipTo(time); sky.speed = 0; sky.auto = false; sky.setWeather(weather, true);
    dbg.tp(x, z, yaw); g.cam.pitch = pitch; if (clear) dbg.clearNear(clear);
    g.recall(true); if (keepAlly) { g.healAll(); g.sendOut(true); }
    g.zone = ''; g.target = null; g.lastSee = -9;
    B.clearR = clear; B.mine = new Set();
    for (let i = 0; i < 3; i++) g.step(1 / 30);
  };
  B.yawTo = (x, z, tx, tz) => Math.atan2(x - tx, z - tz);
  B.ahead = (d, side = 0) => { const y = g.cam.yaw + Math.PI; return [P.pos.x + Math.sin(y) * d - Math.cos(y) * side, P.pos.z + Math.cos(y) * d + Math.sin(y) * side]; };
  B.spawn = (id, x, z, lvl, { yaw, hold = false, calm = true, grounded = true } = {}) => {
    const c = g.spawn(id, x, z, lvl, grounded); c.yaw = yaw ?? Math.atan2(P.pos.x - x, P.pos.z - z); c.sync(0);
    if (hold) c.timer = 999; if (calm) c.graceT = 999; c.actor.mixer.update(0.5); B.mine?.add(c); return c;
  };
  B.give = (id, lvl) => { const m = makeMon(id, lvl); const t = ui.toast; ui.toast = () => {}; g.addMon(m); ui.toast = t; return m; };
  B.team = (list, lead = 0) => { g.recall(true); g.party = []; g.box = []; for (const [id, l] of list) B.give(id, l); g.lead = lead; g.sendOut(true); };
  B.lead = id => { const i = g.party.findIndex(m => m.id === id); if (i < 0) return; if (g.battle) return g.setLead(i); g.recall(true); g.lead = i; g.sendOut(true); };
  B.swap = id => { const i = g.party.findIndex(m => m.id === id); if (i >= 0) g.setLead(i); };
  B.see = (...ids) => { for (const id of ids) g.dex[id] ||= { seen: true, caught: false, count: 0 }; };

  // combat helpers
  B.fight = (c, ambush) => { g.startBattle(c, ambush); g.passive = true; B.anchor = c.pos.clone(); return g.battle; };
  B.use = i => { if (g.ally && g.battle) { g.ally.cds[i] = 0; g.ally.busy = Math.min(g.ally.busy, 0); g.commandMove(i); } };
  B.euse = i => { const b = g.battle; if (b && g.ally && !b.over) { b.enemy.busy = 0; b.enemy.lunge = null; b.use(b.enemy, g.ally, i); } };
  B.floor = (f, allyF = 0.4, mul = 1) => { g.damageHook = (att, def, d) => { d = Math.round(d * (def.side === 'ally' ? 1 : mul)); if (!d) return 0; const fl = Math.ceil(def.mon.maxHp * (def.side === 'ally' ? allyF : f)); return Math.max(0, Math.min(d, def.mon.hp - fl)); }; };
  B.kill = () => { g.damageHook = (att, def, d) => def.side === 'ally' ? 0 : (d ? def.mon.hp : 0); };
  B.dodge = (k = 'KeyD') => { g.keys[k] = true; P.input.x = k === 'KeyD' ? 1 : -1; P.input.y = 0; g.doDodge(); g.keys[k] = false; P.input.x = 0; };
  B.throwAt = (c, ok = true, fast = true) => { g.forceCatch = ok; g.fastCatch = fast; g.lastCapture = null; P.lockT = 0; g.throwing = false; if (g.inv[g.ballSel] <= 0) g.inv[g.ballSel] = 5; g.tryThrow(c); if (!g.throwing) console.log('throw refused', JSON.stringify({ alive: c.alive, st: c.state, hp: c.mon.hp, b: g.battle?.enemy?.id, caps: g.captures.length })); };
  B.caught = () => !!g.lastCapture?.done;
  B.broke = () => !!g.lastCapture && g.lastCapture.stage === 'break';
  B.idle = () => !g.ally || g.ally.busy <= 0;

  B.update = dt => {
    if (capT > 0) { capT -= dt; if (capT <= 0) B.uncap(); }
    B.placeCap();
    const k = g.captures[0]; if (k && B.brisk && k.stage === 'wait') k.t += dt * 1.5;
    for (const h of B.hooks) h(dt);
    const bt = g.battle;
    if (bt && !bt.boss && !bt.over) {
      const e = bt.enemy; bt.strafeT = 1;
      if (e.knock) e.knock.multiplyScalar(0.3);
      if (bt.ally?.knock) bt.ally.knock.multiplyScalar(0.3);
      if (B.anchor && !e.lunge && e.busy <= 0 && e.distTo(B.anchor) > 1.5) e.moveTo(B.anchor.x, B.anchor.z, 6, dt);
      const d = e.distTo(P.pos); if (d > 15 && P.dodgeT <= 0 && !g.captures.length) { const k = (d - 15) * Math.min(1, dt * 2) / d; P.pos.x += (e.pos.x - P.pos.x) * k; P.pos.z += (e.pos.z - P.pos.z) * k; }
    }
    if (bt && bt.boss && B.home && P.dodgeT <= 0) { P.pos.x = damp(P.pos.x, B.home.x, 0.8, dt); P.pos.z = damp(P.pos.z, B.home.z, 0.8, dt); }
    if (B.clearR && g.mode === 'play') for (const c of [...g.creatures]) if (!c.sp.boss && !B.mine.has(c) && c.distTo(P.pos) < B.clearR + 60) g.removeCreature(c);
    if (g.mode !== 'play' || ui.isOpen) return;
    const C = g.cam;
    if (B.goal) {
      const G = B.goal, d = Math.hypot(G.x - P.pos.x, G.z - P.pos.z);
      if (d < G.near) B.stop();
      else { C.yaw = dampAngle(C.yaw, B.yawTo(P.pos.x, P.pos.z, G.x, G.z), G.k, dt); g.keys = { KeyW: true, ShiftLeft: G.sprint }; }
    } else if (B.look) {
      const t = B.look.c ? B.look.c.pos : B.look; C.yaw = dampAngle(C.yaw, B.yawTo(P.pos.x, P.pos.z, t.x, t.z) + B.look.off, B.look.k, dt);
    }
    if (B.orbit) C.yaw += B.orbit * dt;
    if (B.pitch != null) C.pitch = damp(C.pitch, B.pitch, 3, dt);
  };
  B.post = () => {};
  return B;
}
