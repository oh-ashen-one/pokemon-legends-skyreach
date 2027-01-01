import * as THREE from 'three';
import { makeMon, SPECIES, MOVES, DEX_ORDER, EVOS, LEARN, GOODS, effectiveness } from 'game/data.js';
import { L, getHeight, SITES, POIS, trails, ascentPath, biomeAt } from 'game/terrain.js';
import { groundY } from 'game/creature.js';
import { nearCollider } from 'game/foliage.js';
import { Battle } from 'game/battle.js';
import { Combat } from 'game/combat.js';
import { CHAPTERS } from 'game/story.js';
import { damp, dampAngle, easeInOut } from 'game/util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function makeBot(g, clock) {
  const P = g.player, ui = g.ui, sky = g.world.sky, X = g.x, A = g.adv, U3 = g.ui3;
  const B = { g, P, ui, U3, sky, X, A, L, V, SITES, POIS, MOVES, SPECIES, DEX_ORDER, EVOS, LEARN, GOODS, CHAPTERS, trails, ascentPath, biomeAt, getHeight, groundY, nearCollider, makeMon, marks: [], hooks: [] };

  // ------------------------------------------------------------ caption chip
  const cap = document.createElement('div');
  cap.style.cssText = 'position:fixed;left:50%;bottom:150px;transform:translate(-50%,8px);opacity:0;transition:opacity .3s,transform .3s;z-index:500;padding:7px 20px 8px;border-radius:999px;background:rgba(14,20,40,.8);color:#fff;font:800 20px "PK Nunito",sans-serif;letter-spacing:.01em;white-space:nowrap;box-shadow:0 4px 18px rgba(0,0,0,.3), inset 0 0 0 1.5px rgba(255,255,255,.2);pointer-events:none';
  document.body.append(cap);
  const css = document.createElement('style'); css.textContent = '.pk-counter{top:36%!important} .pk-hints,.pk-tip,.pk-skipc,.pk-evo .cancel,.m-credits .skip{display:none!important} .pk-toasts .pk-toast:nth-child(n+3){display:none}'; document.head.append(css);
  let capT = 0;
  B.cap = (text, dur = 3) => { cap.textContent = text; cap.style.opacity = 1; cap.style.transform = 'translate(-50%,0)'; capT = dur; B.placeCap(); };
  B.placeCap = () => {
    const s = cap.style, m = ui.isOpen, k = U3.modal?.kind, b = !m && !k && !!g.battle; let top = 'auto', bot = 'auto', left = '50%';
    if (m) { bot = '6px'; left = '24%'; }
    else if (k === 'talk') top = '26px';
    else if (k) bot = '14px';
    else if (!U3.evo.hidden) top = '30px';
    else if (b) top = g.battle.big ? '176px' : g.battle.enemy.trainer ? '172px' : '146px';
    else if (B.cam) bot = '48px';
    else bot = ui.sayEl.hidden ? '60px' : '124px';
    if (B.capAt) { top = B.capAt; bot = 'auto'; }
    s.top = top; s.bottom = bot; s.left = left; s.fontSize = m || (k && k !== 'talk') ? '16px' : '21px'; s.padding = m || (k && k !== 'talk') ? '4px 16px' : '7px 22px 8px';
  };
  B.uncap = () => { capT = 0; cap.style.opacity = 0; cap.style.transform = 'translate(-50%,8px)'; };
  const zb = ui.zoneBanner.bind(ui); ui.zoneBanner = (a, b) => { if (B.banners) zb(a, b); };
  const rr_ = ui._render.bind(ui); ui._render = f => { if (!f) ui.mbody.classList.remove('enter'); rr_(f); for (const i of ui.mbody.querySelectorAll('img[loading]')) i.loading = 'eager'; };
  const fl = g.vfx.flashScreen; g.vfx.flashScreen = (a, c) => fl(a * 0.4, c);
  const pil = g.vfx.pillar.bind(g.vfx); g.vfx.pillar = (p, pk, r, h, d, k = 1.5) => B.soft === -1 ? null : pil(p, pk, r, h, d, k * (B.soft || 1));
  const bi = ui.bossIntro.bind(ui); ui.bossIntro = (n, t) => { if (B.noIntro) return; bi(n, t); if (B.quickIntro) ui._later('intro', 1700, () => { ui.intro.hidden = true; ui.intro._s = false; }); };
  const ef = ui.encounterFlash.bind(ui); ui.encounterFlash = () => { if (B.flash) { B.flash = false; ef(); } };
  const toast = ui.toast.bind(ui); B.toast = toast; ui.toast = (t, o) => { if (B.toasts) toast(t, o); };
  const card = U3.chapterCard.bind(U3); B.card = card; U3.chapterCard = () => {};
  g.giveExp = () => {}; g.audio.allowJingle = false;
  B.music = (n, at, fade = 0.6) => g.audio.score(n, { at, fade });
  B.jingle = n => { g.audio.allowJingle = true; g.audio.jingle(n); g.audio.allowJingle = false; };
  B.mark = n => { B.marks.push([+clock().toFixed(1), n]); console.log('MARK ' + clock().toFixed(1) + ' ' + n); };

  // ------------------------------------------------------------ staging hooks
  X.need = () => false; X.checkQuests = () => {}; g.fillSlot = () => {};
  const inflict = Battle.prototype.inflict; Battle.prototype.inflict = function (c, s, force) { return force ? inflict.call(this, c, s, true) : false; };
  const sb = g.startBattle.bind(g);
  g.startBattle = (e, amb) => { if (B.block && !e.trainer && !e.alpha && !e.sp.boss) return; sb(e, amb); const b = g.battle; if (b && !b.staged) { b.staged = true; g.passive = true; b.cx.switchCd = 1e9; b.cx.sT = 1e9; B.anchor = e.pos.clone(); B.dmg(B.f || 0.2); } };
  const faint = Battle.prototype.faint; Battle.prototype.faint = function (c) { const n = g.timers.length; faint.call(this, c); if (!this.big && c.side !== 'ally') { g.slowT = 0.4; for (const t of g.timers.slice(n)) t.t = Math.min(t.t, 1.0); } };
  const swap = Combat.prototype.swapFoe; Combat.prototype.swapFoe = function (m) { swap.call(this, m); this.sT = 1e9; this.switchCd = 1e9; };
  const partner = Combat.prototype.partner; Combat.prototype.partner = function () { return B.mate ? g.party.find(m => m.id === B.mate) || partner.call(this) : partner.call(this); };
  // Every landed move takes a scripted share of HP, so fights land on cue.
  const dmg0 = Battle.prototype.damage;
  Battle.prototype.damage = function (att, def, m, frac) {
    const D = B.D; if (!D) return dmg0.call(this, att, def, m, frac);
    g.damageHook = (a, d, v) => {
      if (!v) return 0; const ally = d.side === 'ally', mx = d.mon.maxHp;
      if (!ally && D.kill) return d.mon.hp; if (!ally && D.spare && frac < 0.2) return Math.max(0, Math.min(Math.round(mx * 0.02), d.mon.hp - 2));
      let f = (ally ? D.af : D.f) * frac * (m.team ? 1.6 : 1) * (0.9 + Math.random() * 0.2); if (!ally && this.cx?.counterHit > 0 && !m.team) f *= 1.6;
      return Math.max(0, Math.min(Math.max(1, Math.round(mx * f)), d.mon.hp - Math.ceil(mx * (ally ? 0.35 : 0.08))));
    };
    dmg0.call(this, att, def, m, frac); g.damageHook = null;
  };
  B.dmg = (f = 0.2, af = 0.1) => { B.D = { f, af }; };
  B.kill = () => { B.D = { f: 1, af: 0, kill: true }; };
  const talk = U3.talk.bind(U3); U3.talk = (lines, who) => talk(B.lines ? B.lines(lines) : lines, who);
  B.pick = (...ix) => { B.lines = l => { B.lines = null; return ix.map(i => typeof i === 'number' ? l[i] : i); }; };

  B.wait = s => ({ s });
  B.until = (fn, max = 10, name = 'until') => ({ fn, max, name });
  B.key = code => {
    if (ui.isOpen) { const e = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }); Object.defineProperty(e, 'timeStamp', { value: performance.now() + 1 }); window.dispatchEvent(e); }
    else g.onKey(code);
  };
  B.nav = k => U3.nav(k);
  B.ok = () => { const m = U3.modal; if (!m) return; if (m.kind === 'talk' && !m.choices) m.finish(); U3.nav('ok'); };
  B.sel = i => { if (U3.modal) { U3.modal.i = i; U3.sfx('uiMove'); U3.paint(); } };
  B.stop = () => { g.keys = {}; B.goal = null; B.path = null; B.mv = null; };
  B.aim = on => { g.mouse.r = on; };
  B.focus = id => ui._focus(id);
  B.act = id => { ui._focus(id); ui._activate(id); };
  B.scroll = (px, dur) => { let t = 0; B.hooks.push(dt => { const e = ui.mbody.querySelector('.pk-scroll'); if (!e || t >= dur) return; const a = easeInOut(t / dur); t += dt; e.scrollTop += px * (easeInOut(t / dur) - a); }); };
  B.look = null; B.goal = null; B.orbit = 0; B.pitch = null;
  B.face = (x, z, k = 4, off = 0) => { B.look = { x, z, k, off }; };
  B.track = (c, k = 4, off = 0) => { B.look = { c, k, off }; };
  B.free = () => { B.look = null; B.orbit = 0; B.pitch = null; };
  B.go = (x, z, { sprint = false, near = 1, k = 3.5, up = 0 } = {}) => { B.goal = { x, z, sprint, near, k, up }; B.look = null; };
  B.follow = (pts, { sprint = true, k = 3 } = {}) => { B.path = { pts, i: 0, sprint, k }; B.look = null; };
  // world-space movement that leaves the battle camera alone
  B.strafe = (x, z, near = 1.2) => { B.mv = { x, z, near }; };
  g.bot = { apply: I => { const M = B.mv; if (!M) return; const t = M.fn ? M.fn() : M; if (!t) return; const dx = t.x - P.pos.x, dz = t.z - P.pos.z, d = Math.hypot(dx, dz); if (d < (M.near || 1)) { if (!M.fn) B.mv = null; return; } I.world = true; I.x = dx / d; I.y = dz / d; I.sprint = true; } };
  B.chase = () => { B.mv = { fn: () => g.battle?.cx?.mech?.goal(), near: 1 }; };

  // ------------------------------------------------------------ world setup
  g.clearWorld(); g.resetState(); A.enable(true); A.setStage(0, 0); g.populate();
  Object.assign(g.flags, { noticed: 1, fought: 1, rode: 1, clipped: 1, flew: 1, lava: 1, teamTip: 1 });
  for (const p of POIS) X.s.found[p.id] = 1; for (const b of ['snow', 'volcano', 'swamp', 'canyon', 'coast', 'grave']) X.s.biomes[b] = 1;
  for (const p of g.pickups) p.mesh.removeFromParent(); g.pickups = [];
  for (const s of X.shards) s.mesh.removeFromParent(); X.shards = [];
  g.inv = { poke: 20, great: 12, ultra: 8, potion: 8, hyper: 4, revive: 2, fullheal: 2 };
  g.playTime = 4200; g.battlesWon = 40;
  for (const id of DEX_ORDER) if (SPECIES[id].rarity !== 'l' && SPECIES[id].dex % 4 !== 3) g.dex[id] = { seen: true, caught: true, count: 1 };

  B.reset = () => {
    B.stop(); B.free(); B.hooks = []; B.anchor = null; B.home = null; B.toasts = false; B.banners = false; B.aim(false); B.uncap(); B.cam = null; B.capAt = null; B.quickIntro = false; B.noIntro = false; B.mate = null; B.lines = null; B.block = false; B.f = 0.2; B.D = null; B.soft = 0;
    ui.capEl.style.transition = 'none'; ui.capEl.classList.remove('on'); ui.capEl._con = false; void ui.capEl.offsetWidth; ui.capEl.style.transition = ''; ui.fade(0, 0);
    if (ui.isOpen) ui.closeMenu();
    if (g.cine) { g.cine = null; } ui.setLetterbox(false);
    if (g.battle) g.endBattle('x');
    A.gen++; A.busy = false; A.fight = null; A.talking = null; A.hold = null; A.creditsOn = false; A.music = null; A.curMusic = null; A.noAggro = true; A.dropCut(); A.introStar?.removeFromParent(); A.introStar = null; g.talkFace = null; A.subT = 0;
    for (const n of A.npcs) { n.state = 'idle'; n.goal = null; n.alertT = 0; n.cool = 0; n.t = 3; n.place(n.home.x, n.home.z, n.homeYaw); }
    U3.clear(); g.growth.gen = (g.growth.gen || 0) + 1; g.growth.clear();
    for (const b of g.balls) b.mesh.removeFromParent(); for (const c of g.captures) c.mesh.removeFromParent(); g.balls = []; g.captures = []; g.lastCapture = null;
    g.timers = []; g.throwing = false; g.forceCatch = undefined; g.fastCatch = false; g.aimTarget = null; g.damageHook = null; g.passive = false; g.godMode = false; g.slowT = 0; g.stopT = 0; g.cam.override = null; g.cam.zoom = 1; g.cam.inCap = false; g.cam.manualT = 0; g.cam.shake = 0; g.flashA = 0; g.musicHold = 0; g.bossMoodTarget = 0; sky.mood = 0; g.hideSee = true; g.potionAt = 0; g.bond = 0.45;
    g.world.post.fx.distort = 0; g.world.post.fx.tint.setRGB(1, 1, 1); P.slowMul = 1;
    P.clearMount(); P.actor.root.visible = true; ui.showHud(true);
    P.crouch = false; P.actor.stopOnce(); P.throwT = -1; P.lockT = 0; P.dodgeT = 0; P.dodgeCd = 0; P.onGround = true; P.stamina = 1; P.faceYaw = null; P.idleAnim = null; P.idleT = 0; P.invuln = 0;
    for (const c of [...g.creatures]) g.removeCreature(c); g.boss = null;
    X.alphas = X.alphas.filter(a => !a.final); A.finalA = null;
    for (const a of X.alphas) { a.c = null; a.cool = 1e9; a.warned = true; a.rematch = false; }
    g.vfx.clear(); ui.clearTransient(); ui.toasts.replaceChildren(); for (const e of [ui.catchEl, ui.intro, ui.wipe]) { e.hidden = true; e._s = false; } ui.el.classList.remove('catching'); ui.el._ccatching = false; ui.banner.style.visibility = ''; g.resetHud(); ui.caption(null);
  };
  // Put the story at a chapter and step. `st` may be a predicate over steps.
  B.stage = (ch, st = 0, { cash, free = false, done = false } = {}) => {
    if (typeof st === 'function') st = CHAPTERS[ch].steps.findIndex(st); if (st < 0) throw new Error('no step in ' + ch);
    X.s.alphas = {}; g.bossDone = false; const s = A.setStage(ch, st, done); s.cash = cash ?? 1500 + ch * 3200; s.found = { hollow: 1 }; if (free) s.free = 1;
    for (const c of CHAPTERS) s.seen[c.id] = 1; A.enterStep(true); return s;
  };
  B.cut = (x, z, yaw, { time, weather = 'clear', pitch = 0.13, ally = true, lead, stage } = {}) => {
    B.reset(); if (stage) B.stage(...stage);
    if (time != null) g.skipTo(time); sky.speed = 0; sky.auto = false; sky.setWeather(weather, true);
    dbg.tp(x, z, yaw); g.cam.pitch = pitch; g.world.camera.position.copy(P.pos);
    g.recall(true); if (lead) B.lead(lead); g.healAll(); if (ally) g.sendOut(true);
    g.zone = ''; g.target = null; g.lastSee = -9; A.tickT = 0;
    for (let i = 0; i < 3; i++) g.step(1 / 30);
    for (const n of A.npcs) if (n.actor) n.actor.mixer.update(0.6);
  };
  B.yawTo = (x, z, tx, tz) => Math.atan2(x - tx, z - tz);
  B.cutTo = (x, z, tx, tz, o) => B.cut(x, z, B.yawTo(x, z, tx, tz), o);
  B.onTrail = (id, f, { rev, ...o } = {}) => { let p = trails.find(t => t.id === id).pts; if (rev) p = [...p].reverse(); const i = Math.floor(f * (p.length - 1)), j = Math.min(p.length - 1, i + 4); B.cutTo(p[i][0], p[i][1], p[j][0], p[j][1], o); return p.slice(i); };
  B.npc = id => A.byId[id];
  B.atNpc = (id, r = 2.4, o, off = 0) => { const n = A.byId[id], a = n.homeYaw + off; const [x, z] = A.freeNear(n.home.x + Math.sin(a) * r, n.home.z + Math.cos(a) * r); B.cutTo(x, z, n.home.x, n.home.z, o); return n; };
  B.talk = n => { A.talkTo(n); };
  B.say = (n, lines) => A.run(async () => { A.beginTalk(n); await A.say(lines, n); });
  B.shot = (dur, f, { hud = false, hide = true } = {}) => { B.cam = { t: 0, dur, f }; if (!hud) ui.showHud(false); if (hide) { P.actor.root.visible = false; g.recall(true); } B.camStep(0); };
  B.camStep = dt => { const c = B.cam; if (!c) return; c.t += dt; const r = c.f(Math.min(1, c.t / c.dur), c.t); g.cam.override = { pos: r[0], look: r[1], fov: r[2] || 55, snap: true }; };
  // Find an approach to (x, z) with a clear view.
  B.view = (x, z, r, pref = 0) => { let best = pref, bs = -1e9; const h = getHeight(x, z);
    for (let i = 0; i < 24; i++) { const a = pref + i / 24 * 6.283; let s = -Math.min(i, 24 - i) * 0.15;
      for (let d = 2; d <= r + 8; d += 2) { const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; if (nearCollider(px, pz, 4)) s -= 5; const ph = getHeight(px, pz); s -= Math.abs(ph - h) * 0.5; if (ph < 0.5) s -= 10; }
      if (s > bs) { bs = s; best = a; } }
    return [x + Math.sin(best) * r, z + Math.cos(best) * r]; };
  B.ahead = (d, side = 0) => { const y = g.cam.yaw + Math.PI; return [P.pos.x + Math.sin(y) * d - Math.cos(y) * side, P.pos.z + Math.cos(y) * d + Math.sin(y) * side]; };

  // ------------------------------------------------------------ creatures
  B.spawn = (id, x, z, lvl = 30, { yaw, hold = true, calm = true, shiny = false, moves, scale } = {}) => {
    const c = X.make(id, x, z, { level: lvl, shiny, ground: true, scale }); c.yaw = yaw ?? Math.atan2(P.pos.x - x, P.pos.z - z); c.sync(0);
    if (hold) c.setState('idle', 999); if (calm) c.graceT = 999; if (moves) c.mon.moves = moves; c.actor.u.uFade.value = 1; c.actor.mixer.update(0.5); return c;
  };
  B.sp = (id, d, side, lvl, o) => B.spawn(id, ...B.ahead(d, side), lvl, o);
  B.walk = (c, x, z, speed) => { c.goal.set(x, 0, z); c.moveSpeed = speed || c.sp.speed * 0.4; c.setState('move', 30); c.arrive = () => { c.setState('idle', 999); }; return c; };
  B.mon = (id, lvl, moves, shiny) => { const m = makeMon(id, lvl, shiny); if (moves) m.moves = moves; return m; };
  B.team = (list, lvl = 40) => { g.recall(true); g.party = list.map(e => { const [id, moves] = Array.isArray(e) ? e : [e]; g.dex[id] = { seen: true, caught: true, count: 1 }; return B.mon(id, lvl, moves); }); g.lead = 0; };
  B.lead = id => { const i = g.party.findIndex(m => m.id === id); if (i < 0) console.log('NOLEAD ' + id); else g.lead = i; };
  B.swap = id => { const i = g.party.findIndex(m => m.id === id); if (i >= 0) g.setLead(i); };
  B.ride = (k, alt = 0) => { A.s.mounts[k] = 1; P.toggleMount(k); if (alt) { P.takeoff = 0; P.pos.y += alt; P.sync(0); } g.snapCam = true; g.step(1 / 30); g.vfx.clear(); };

  // ------------------------------------------------------------ combat
  const idx = (c, m, foe) => {
    if (typeof m === 'number') return m;
    let i = c.mon.moves.indexOf(m);
    if (i < 0 && MOVES[m]) { i = 3; c.mon.moves[3] = m; }
    if (i < 0) { let best = -1; c.mon.moves.forEach((k, j) => { const v = MOVES[k].power * effectiveness(MOVES[k].type, foe.mon.types); if (v > best) { best = v; i = j; } }); }
    return i;
  };
  B.fight = (c, f = 0.2) => { c.script = null; B.f = f; g.startBattle(c); return g.battle; };
  B.use = m => { if (g.ally && g.battle) { const i = idx(g.ally, m, g.battle.enemy); g.ally.cds[i] = 0; g.ally.busy = Math.min(g.ally.busy, 0); g.commandMove(i); } };
  B.euse = m => { const b = g.battle; if (b && g.ally && !b.over) { b.enemy.busy = 0; b.enemy.lunge = null; b.use(b.enemy, g.ally, idx(b.enemy, m, g.ally)); } };
  B.dodge = (k = 'KeyD', plain) => { if (plain && g.battle) { g.battle.cx.threats.length = 0; g.battle.cx.dodgeAt = undefined; } if (g.ally) { g.ally.dodgeCd = 0; g.ally.beaming = false; } P.dodgeCd = 0; g.keys[k] = true; P.input.world = false; P.input.x = k === 'KeyD' ? 1 : -1; P.input.y = 0; g.doDodge(); g.keys[k] = false; P.input.x = 0; if (plain && g.battle) { g.battle.cx.dodgeAt = undefined; g.battle.cx.counterT = 0; g.slowT = 0; } };
  B.throwAt = (c, ok = true, fast = true) => { g.forceCatch = ok; g.fastCatch = fast; g.lastCapture = null; P.lockT = 0; g.throwing = false; if (!(g.inv[g.ballSel] > 0)) g.inv[g.ballSel] = 5; g.tryThrow(c); if (!g.throwing) console.log('throw refused ' + c.id); };
  const uc = g.updateCapture.bind(g); g.updateCapture = (k, dt) => uc(k, k.stage !== 'click' && k.stage !== 'wobble' && k.stage !== 'wait' ? dt * 1.5 : dt);
  B.caught = () => !!g.lastCapture?.done;
  B.bossCut = (id, o, d = 17) => {
    const ch = CHAPTERS.findIndex(c => c.steps.some(s => s.k === 'boss' && s.id === id));
    const a = id === 'rayquaza' || id === 'eternatus' ? { x: L.summit.x, z: L.summit.z, entry: Math.atan2(ascentPath.at(-1)[0] - L.summit.x, ascentPath.at(-1)[1] - L.summit.z) } : X.alphas.find(a => a.id === id);
    B.cutTo(a.x + Math.sin(a.entry) * d, a.z + Math.cos(a.entry) * d, a.x, a.z, { ally: false, ...o, stage: [ch, s => s.k === 'boss'] });
    if (id === 'rayquaza') return g.boss;
    const al = X.alphas.find(a => a.id === id); al.cool = 1e9; return X.spawnAlpha(al);
  };
  B.mech = (n) => { const M = g.battle.cx.mech; M.force = true; M.count = n ?? M.count + 1; M.start(); return M; };

  B.update = dt => {
    if (capT > 0) { capT -= dt; if (capT <= 0) B.uncap(); }
    B.placeCap(); B.camStep(dt);
    const k = g.captures[0]; if (k) { if (k.stage === 'wait' || k.stage === 'close') k.t += dt * 3; if (k.stage === 'wobble') k.t += dt * 1.2; }
    for (const h of B.hooks) h(dt);
    const bt = g.battle;
    if (bt && !bt.big && !bt.over) {
      const e = bt.enemy; bt.strafeT = 1;
      if (e.knock) e.knock.multiplyScalar(0.3);
      if (bt.ally?.knock) bt.ally.knock.multiplyScalar(0.3);
      if (B.anchor && !e.lunge && e.busy <= 0 && e.distTo(B.anchor) > 1.5) e.moveTo(B.anchor.x, B.anchor.z, 6, dt);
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
    if (B.pitch != null && !bt) C.pitch = damp(C.pitch, B.pitch, 3, dt);
  };
  B.post = () => { if (B.cam) g.ui.setTarget(null); };
  return B;
}
