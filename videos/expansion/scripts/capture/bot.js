import * as THREE from 'three';
import { makeMon, SPECIES, MOVES, DEX_ORDER, NEW_IDS } from 'game/data.js';
import { BIOMES, L, getHeight, SITES, CLIFFS, POIS, trails, bridges } from 'game/terrain.js';
import { groundY } from 'game/creature.js';
import { nearCollider } from 'game/foliage.js';
import { MOUNTS } from 'game/player.js';
import { Battle } from 'game/battle.js';
import { clamp, damp, dampAngle, lerp, easeInOut } from 'game/util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function makeBot(g, clock) {
  const P = g.player, ui = g.ui, sky = g.world.sky, X = g.x;
  const B = { g, P, ui, sky, X, L, V, SITES, CLIFFS, POIS, MOVES, SPECIES, DEX_ORDER, NEW_IDS, trails, bridges, getHeight, groundY, marks: [], hooks: [], mine: new Set() };

  // caption chip
  const cap = document.createElement('div');
  cap.style.cssText = 'position:fixed;left:50%;bottom:150px;transform:translate(-50%,8px);opacity:0;transition:opacity .3s,transform .3s;z-index:50;padding:7px 20px 8px;border-radius:999px;background:rgba(14,20,40,.78);color:#fff;font:800 20px "PK Nunito",sans-serif;letter-spacing:.01em;white-space:nowrap;box-shadow:0 4px 18px rgba(0,0,0,.3), inset 0 0 0 1.5px rgba(255,255,255,.18);pointer-events:none';
  document.body.append(cap);
  const css = document.createElement('style'); css.textContent = '.pk-hints{display:none!important} .pk-toasts .pk-toast:nth-child(n+3){display:none}'; document.head.append(css);
  let capT = 0;
  B.cap = (text, dur = 3) => { cap.textContent = text; cap.style.opacity = 1; cap.style.transform = 'translate(-50%,0)'; capT = dur; B.placeCap(); };
  B.placeCap = () => { const m = ui.isOpen, b = !m && !!g.battle; cap.style.bottom = m ? '6px' : b ? 'auto' : ui.sayEl.hidden ? '70px' : '124px'; if (B.cam && !m) cap.style.bottom = '48px'; cap.style.top = b ? (g.battle.big ? '128px' : '118px') : 'auto'; cap.style.fontSize = m ? '16px' : '21px'; cap.style.padding = m ? '4px 16px' : '7px 22px 8px'; cap.style.left = m ? '24%' : '50%'; };
  B.uncap = () => { capT = 0; cap.style.opacity = 0; cap.style.transform = 'translate(-50%,8px)'; };
  const zb = ui.zoneBanner.bind(ui); ui.zoneBanner = () => {}; B.zone = id => { const b = BIOMES[id]; zb(b.name, b.sub); };
  const rr_ = ui._render.bind(ui); ui._render = f => { if (!f) ui.mbody.classList.remove('enter'); rr_(f); for (const i of ui.mbody.querySelectorAll('img[loading]')) i.loading = 'eager'; };
  const fl = g.vfx.flashScreen; g.vfx.flashScreen = (a, c) => fl(a * 0.5, c);
  const bi = ui.bossIntro.bind(ui); ui.bossIntro = (n, t) => { bi(n, t); if (B.quickIntro) ui._later('intro', 1900, () => { ui.intro.hidden = true; ui.intro._s = false; }); };
  let flashes = 0; const ef = ui.encounterFlash.bind(ui); ui.encounterFlash = () => { if (flashes++ === 0) ef(); };
  const wu = g.world.update.bind(g.world); g.world.update = dt => { wu(dt); if (B.aurora) sky.u.uAurora.value = B.aurora; };
  const toast = ui.toast.bind(ui); B.toast = toast; ui.toast = (t, o) => { if (B.toasts) toast(t, o); };
  const giveExp = g.giveExp.bind(g); g.giveExp = (n, w, d) => giveExp(n, w, d > 2 ? 1.4 : d);
  B.mark = n => { B.marks.push([+clock().toFixed(1), n]); console.log('MARK ' + clock().toFixed(1) + ' ' + n); };

  // only staged creatures exist; status effects happen on cue
  X.need = () => false; X.checkQuests = () => {};
  const inflict = Battle.prototype.inflict; Battle.prototype.inflict = function (c, s, force) { return force ? inflict.call(this, c, s, true) : false; };

  B.wait = s => ({ s });
  B.until = (fn, max = 10, name = 'until') => ({ fn, max, name });

  B.key = code => {
    if (ui.isOpen) { const e = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }); Object.defineProperty(e, 'timeStamp', { value: performance.now() + 1 }); window.dispatchEvent(e); }
    else g.onKey(code);
  };
  B.hold = (...ks) => { g.keys = {}; for (const k of ks) g.keys[k] = true; };
  B.stop = () => { g.keys = {}; B.goal = null; B.path = null; };
  B.aim = on => { g.mouse.r = on; };
  B.focus = id => ui._focus(id);
  B.act = id => { ui._focus(id); ui._activate(id); };
  B.filter = (k, v) => { ui._f[ui._tab][k] = v; ui._refilter(); if (k !== 'q') g.audio.sfx('uiMove'); };
  B.unfilter = () => { ui._f[ui._tab] = {}; ui._refilter(); };
  B.scroll = (px, dur) => { let t = 0; B.hooks.push(dt => { const e = ui.mbody.querySelector('.pk-scroll'); if (!e || t >= dur) return; const a = easeInOut(t / dur); t += dt; e.scrollTop += px * (easeInOut(t / dur) - a); }); };

  B.look = null; B.goal = null; B.orbit = 0; B.pitch = null;
  B.face = (x, z, k = 4, off = 0) => { B.look = { x, z, k, off }; };
  B.track = (c, k = 4, off = 0) => { B.look = { c, k, off }; };
  B.free = () => { B.look = null; B.orbit = 0; B.pitch = null; };
  B.go = (x, z, { sprint = false, near = 1, k = 3.5, up = 0 } = {}) => { B.goal = { x, z, sprint, near, k, up }; B.look = null; };
  B.arrived = () => !B.goal;
  B.follow = (pts, { sprint = true, k = 3 } = {}) => { B.path = { pts, i: 0, sprint, k }; B.look = null; };

  B.reset = () => {
    B.stop(); B.free(); B.hooks = []; B.anchor = null; B.home = null; B.banner = false; B.toasts = false; B.aim(false); B.uncap(); B.cam = null; B.up = 0; B.aurora = 0; B.quickIntro = false; ui.capEl.style.transition = 'none'; ui.capEl.classList.remove('on'); ui.capEl._con = false; void ui.capEl.offsetWidth; ui.capEl.style.transition = ''; ui.fade(0, 0);
    if (ui.isOpen) ui.closeMenu();
    if (g.cine) { g.cine = null; ui.setLetterbox(false); }
    if (g.battle) g.endBattle('x');
    for (const b of g.balls) b.mesh.removeFromParent(); for (const c of g.captures) c.mesh.removeFromParent(); g.balls = []; g.captures = []; g.lastCapture = null;
    g.timers = []; g.throwing = false; g.forceCatch = undefined; g.fastCatch = false; g.aimTarget = null; g.damageHook = null; g.passive = false; g.godMode = false; g.slowT = 0; g.stopT = 0; g.cam.override = null; g.cam.zoom = 1; g.cam.inCap = false; g.cam.manualT = 0; g.cam.shake = 0; g.flashA = 0; g.musicHold = 0; g.bossMoodTarget = 0; sky.mood = 0; g.hideSee = true; g.potionAt = 0;
    P.clearMount(); P.actor.root.visible = true; ui.showHud(true);
    P.crouch = false; P.actor.stopOnce(); P.throwT = -1; P.lockT = 0; P.dodgeT = 0; P.dodgeCd = 0; P.onGround = true; P.stamina = 1; P.faceYaw = null; P.idleAnim = null; P.idleT = 0; P.invuln = 0;
    for (const c of [...g.creatures]) if (!c.sp.boss) g.removeCreature(c);
    for (const A of X.alphas) { A.c = null; A.cool = 1e9; A.warned = true; }
    g.vfx.clear(); ui.clearTransient(); ui.toasts.replaceChildren(); for (const e of [ui.catchEl, ui.intro, ui.wipe]) { e.hidden = true; e._s = false; } ui.el.classList.remove('catching'); ui.el._ccatching = false; ui.banner.style.visibility = ''; g.resetHud(); ui.caption(null);
    B.mine = new Set();
  };
  B.cut = (x, z, yaw, { time, weather = 'clear', pitch = 0.13, ally = true, lead } = {}) => {
    B.reset();
    if (time != null) g.skipTo(time); sky.speed = 0; sky.auto = false; sky.setWeather(weather, true);
    dbg.tp(x, z, yaw); g.cam.pitch = pitch;
    g.recall(true); if (lead) B.lead(lead); g.healAll(); if (ally) g.sendOut(true);
    g.zone = ''; g.target = null; g.lastSee = -9;
    for (let i = 0; i < 3; i++) g.step(1 / 30);
  };
  B.cutTo = (x, z, tx, tz, o) => B.cut(x, z, B.yawTo(x, z, tx, tz), o);
  // stand on a trail at fraction f, facing along it
  B.onTrail = (id, f, { rev, ...o } = {}) => { let p = trails.find(t => t.id === id).pts; if (rev) p = [...p].reverse(); const i = Math.floor(f * (p.length - 1)), j = Math.min(p.length - 1, i + 4); B.cutTo(p[i][0], p[i][1], p[j][0], p[j][1], o); return p.slice(i); };
  B.atCliff = (id, d, side = 0, o) => { const c = CLIFFS.find(c => c.id === id); const dx = -Math.cos(c.a), dz = -Math.sin(c.a); B.cutTo(c.x + dx * d - dz * side, c.z + dz * d + dx * side, c.x, c.z, o); return c; };
  B.atSite = (id, d, off = 0, o) => { const S = SITES[id]; const a = g.props.lm.entryAngle(S) + off; let x = S.x + Math.sin(a) * d, z = S.z + Math.cos(a) * d; for (let k = 1; k < 20 && nearCollider(x, z, 1.5); k++) { const b = a + (k % 2 ? 1 : -1) * k * 0.08; x = S.x + Math.sin(b) * d; z = S.z + Math.cos(b) * d; } B.cutTo(x, z, S.x, S.z, o); return S; };
  // cinematic camera move
  B.shot = (dur, f, { hud = false, hide = true } = {}) => { B.cam = { t: 0, dur, f, first: true }; if (!hud) ui.showHud(false); if (hide) { P.actor.root.visible = false; g.recall(true); } B.camStep(0); };
  B.camStep = dt => { const c = B.cam; if (!c) return; c.t += dt; const r = c.f(Math.min(1, c.t / c.dur), c.t); g.cam.override = { pos: r[0], look: r[1], fov: r[2] || 55, snap: true }; };

  B.yawTo = (x, z, tx, tz) => Math.atan2(x - tx, z - tz);
  B.ahead = (d, side = 0) => { const y = g.cam.yaw + Math.PI; return [P.pos.x + Math.sin(y) * d - Math.cos(y) * side, P.pos.z + Math.cos(y) * d + Math.sin(y) * side]; };
  B.spawn = (id, x, z, lvl = 30, { yaw, hold = true, calm = true, shiny = false, fly = false } = {}) => {
    const c = X.make(id, x, z, { level: lvl, shiny, ground: !fly }); c.yaw = yaw ?? Math.atan2(P.pos.x - x, P.pos.z - z); c.sync(0);
    if (hold) c.timer = 999; if (calm) c.graceT = 999; c.actor.mixer.update(0.5); B.mine.add(c); return c;
  };
  B.sp = (id, d, side, lvl, o) => B.spawn(id, ...B.ahead(d, side), lvl, o);
  B.walk = (c, x, z, speed) => { c.goal.set(x, 0, z); c.moveSpeed = speed || c.sp.speed * 0.4; c.setState('move', 30); c.arrive = () => { c.setState('idle', 999); }; return c; };
  // scripted flight along a line
  B.flyBy = (id, a, b, alt, speed, lvl = 40, scale = 1) => { const c = X.make(id, a[0], a[1], { level: lvl, shiny: false, ground: true, scale }); c.graceT = 999; c.flying = true; c.alt = alt; c.yaw = Math.atan2(b[0] - a[0], b[1] - a[1]); c.sync(0); c.play('walk', 0); c.script = (c, dt) => { c.moveTo(b[0], b[1], speed, dt, 3); c.play('walk'); c.sync(dt); c.ambient(dt, 30); }; return c; };
  B.give = (id, lvl, shiny) => { const m = makeMon(id, lvl, shiny); g.addMon(m); return m; };
  B.team = (list, lvl = 40) => { g.recall(true); g.party = list.map(id => { g.dex[id] = { seen: true, caught: true, count: 1 }; return makeMon(id, lvl); }); g.lead = 0; };
  B.lead = id => { let i = g.party.findIndex(m => m.id === id); if (i < 0) { g.dex[id] = { seen: true, caught: true, count: 1 }; g.party[0] = makeMon(id, g.party[0]?.level || 40); i = 0; } g.lead = i; };
  B.swap = id => { const i = g.party.findIndex(m => m.id === id); if (i >= 0) g.setLead(i); };
  B.ride = (k, alt = 0) => { P.toggleMount(k); if (alt) { P.takeoff = 0; P.pos.y += alt; P.sync(0); } g.snapCam = true; g.step(1 / 30); if (alt || MOUNTS[k].kind === 'water' || B.clean) g.vfx.clear(); };

  // combat
  const idx = (c, m) => { if (typeof m === 'number') return m; const i = c.mon.moves.indexOf(m); if (i < 0) console.log('NOMOVE ' + c.id + ' ' + m); return Math.max(0, i); };
  B.fight = (c, ambush) => { c.script = null; g.startBattle(c, ambush); g.passive = true; B.anchor = c.pos.clone(); return g.battle; };
  B.use = m => { if (g.ally && g.battle) { const i = idx(g.ally, m); g.ally.cds[i] = 0; g.ally.busy = Math.min(g.ally.busy, 0); g.commandMove(i); } };
  B.euse = m => { const b = g.battle; if (b && g.ally && !b.over) { b.enemy.busy = 0; b.enemy.lunge = null; b.use(b.enemy, g.ally, idx(b.enemy, m)); } };
  B.floor = (f, allyF = 0.4, mul = 1) => { g.damageHook = (att, def, d) => { d = Math.round(d * (def.side === 'ally' ? 1 : mul)); if (!d) return 0; const fl = Math.ceil(def.mon.maxHp * (def.side === 'ally' ? allyF : f)); return Math.max(0, Math.min(d, def.mon.hp - fl)); }; };
  // each landed move removes roughly `f` of the target's max HP
  B.chunk = (f, af = 0.12, fl = 0.12) => { g.damageHook = (att, def, d) => { if (!d) return 0; const ally = def.side === 'ally'; const nat = d / def.mon.maxHp; const v = Math.max(1, Math.round(def.mon.maxHp * nat * (ally ? af / 0.2 : f / (def.alpha ? 0.03 : 0.3)))); return Math.max(0, Math.min(v, def.mon.hp - Math.ceil(def.mon.maxHp * (ally ? 0.3 : fl)))); }; };
  B.kill = () => { g.damageHook = (att, def, d) => def.side === 'ally' ? 0 : (d ? def.mon.hp : 0); };
  B.status = (who, s) => { const b = g.battle; if (!b) return; const c = who === 'a' ? g.ally : b.enemy; if (c.status) b.cure(c); b.inflict(c, s, true); };
  B.dodge = (k = 'KeyD') => { g.keys[k] = true; P.input.x = k === 'KeyD' ? 1 : -1; P.input.y = 0; g.doDodge(); g.keys[k] = false; P.input.x = 0; };
  B.throwAt = (c, ok = true, fast = true) => { g.forceCatch = ok; g.fastCatch = fast; g.lastCapture = null; P.lockT = 0; g.throwing = false; if (!(g.inv[g.ballSel] > 0)) g.inv[g.ballSel] = 5; g.tryThrow(c); if (!g.throwing) console.log('throw refused ' + c.id); };
  const uc = g.updateCapture.bind(g); g.updateCapture = (k, dt) => uc(k, B.brisk && k.stage !== 'click' && k.stage !== 'wobble' && k.stage !== 'wait' ? dt * 1.5 : dt);
  B.caught = () => !!g.lastCapture?.done;
  B.alpha = id => { const A = X.alphas.find(a => a.id === id); delete X.s.alphas[id]; return X.spawnAlpha(A); };
  B.bossCut = (id, o, d = 17) => { const A = X.alphas.find(a => a.id === id); B.cutTo(A.x + Math.sin(A.entry) * d, A.z + Math.cos(A.entry) * d, A.x, A.z, o); return B.alpha(id); };

  B.update = dt => {
    if (capT > 0) { capT -= dt; if (capT <= 0) B.uncap(); }
    B.placeCap(); B.camStep(dt);
    const k = g.captures[0]; if (k && B.brisk) { if (k.stage === 'wait' || k.stage === 'close') k.t += dt * 3; if (k.stage === 'wobble') k.t += dt * 1.2; }
    for (const h of B.hooks) h(dt);
    const bt = g.battle;
    if (bt && !bt.big && !bt.over) {
      const e = bt.enemy; bt.strafeT = 1;
      if (e.knock) e.knock.multiplyScalar(0.3);
      if (bt.ally?.knock) bt.ally.knock.multiplyScalar(0.3);
      if (B.anchor && !e.lunge && e.busy <= 0 && e.distTo(B.anchor) > 1.5) e.moveTo(B.anchor.x, B.anchor.z, 6, dt);
      const d = e.distTo(P.pos); if (d > 16 && P.dodgeT <= 0 && !g.captures.length) { const k = (d - 16) * Math.min(1, dt * 2) / d; P.pos.x += (e.pos.x - P.pos.x) * k; P.pos.z += (e.pos.z - P.pos.z) * k; }
    }
    if (bt && bt.big && B.home && P.dodgeT <= 0) { P.pos.x = damp(P.pos.x, B.home.x, 0.8, dt); P.pos.z = damp(P.pos.z, B.home.z, 0.8, dt); }
    if (g.mode !== 'play' || ui.isOpen) return;
    const C = g.cam;
    if (B.path) { const F = B.path; while (F.i < F.pts.length - 1 && Math.hypot(F.pts[F.i][0] - P.pos.x, F.pts[F.i][1] - P.pos.z) < 10) F.i++; const q = F.pts[F.i]; C.yaw = dampAngle(C.yaw, B.yawTo(P.pos.x, P.pos.z, q[0], q[1]), F.k, dt); g.keys = { KeyW: true, ShiftLeft: F.sprint }; }
    else if (B.goal) {
      const G = B.goal, d = Math.hypot(G.x - P.pos.x, G.z - P.pos.z);
      if (d < G.near) B.stop();
      else { C.yaw = dampAngle(C.yaw, B.yawTo(P.pos.x, P.pos.z, G.x, G.z), G.k, dt); g.keys = { KeyW: true, ShiftLeft: G.sprint, Space: G.up > 0, KeyC: G.up < 0 }; }
    } else if (B.look) {
      const t = B.look.c ? B.look.c.pos : B.look; C.yaw = dampAngle(C.yaw, B.yawTo(P.pos.x, P.pos.z, t.x, t.z) + B.look.off, B.look.k, dt);
    }
    if (B.orbit) C.yaw += B.orbit * dt;
    if (B.pitch != null) C.pitch = damp(C.pitch, B.pitch, 3, dt);
  };
  B.post = () => { if (B.cam) g.ui.setTarget(null); };
  return B;
}
