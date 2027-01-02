// Advanced graphics settings: presets, per-option control, persistence, frame pacing and the performance overlay.
import { GFX_PRESETS, GFX_ORDER, GFX_OPTIONS, MONS_STD, QUALITIES, resolveGfx, detectQuality } from './quality.js';
import { GpuTimer, Pacer } from './gfx6_adapt.js';
import { Warmer } from './gfx6_warm.js';
import { K, esc } from './ui4.js';
import { INPUT, glyph } from './input.js';
import { JUMPS4 } from './saga.js';

const KEY = 'skyreach-gfx', LEGACY = 'skyreach-quality';
const OPT = Object.fromEntries(GFX_OPTIONS.map(o => [o.k, o]));
export const OVERLAYS = [['off', 'Off'], ['fps', 'FPS'], ['full', 'FPS + graph']];
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} }, del(k) { try { localStorage.removeItem(k); } catch {} } };
const valid = (k, v) => (k === 'scale' && v === null) || !!OPT[k]?.vals.some(a => a[0] === v);
const legacyOf = q => QUALITIES.includes(q) ? q : 'medium';
const COST = ['None', 'Low', 'Medium', 'High'];
const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Enter: 'ok', NumpadEnter: 'ok', KeyE: 'ok', Space: 'ok', Escape: 'back', Backspace: 'back', KeyB: 'back', KeyQ: 'prev', PageUp: 'prev', KeyR: 'next', PageDown: 'next', Tab: 'next' };
const wrap = (o, k, f) => { const orig = o[k]; o[k] = function (...a) { return f.call(this, orig.bind(this), ...a); }; };

class Gfx {
  constructor(g) {
    this.g = g; this.w = g.world; this.pacer = new Pacer(); this.overlay = 'off'; this.hist = new Float32Array(120); this.hi = 0; this.frames = 0; this.hidden = []; this.live = { dt: 0, gpu: 0, cpu: 0 };
    const q = g.params, jump = q.get('jump');
    // Same sessions in which main.js honours the saved preset.
    const legacy = q.get('autoplay') === '1' || (q.get('play') === '1' && q.get('story') !== '1') || q.get('classic') === '1';
    this.honours = !legacy && !q.get('quality');
    this.persist = !legacy && (jump ? jump === 'graphics' : q.get('play') !== '1');
    this.fixed = q.has('fixedres');
    this.adopt(g.settings.quality);
    const url = q.get('quality');
    if (url && GFX_PRESETS[url] && !QUALITIES.includes(url)) { this.use(url); g.settings.quality = GFX_PRESETS[url].legacy; this.apply(true); }
    else if (this.honours) {
      if (q.has('safe') && this.persist) store.del(KEY);
      let s = null; try { s = JSON.parse(store.get(KEY)); } catch {}
      if (s && typeof s === 'object' && !q.has('safe')) {
        if (OVERLAYS.some(o => o[0] === s.overlay)) this.overlay = s.overlay;
        // Ignored when something else (safe mode, an older build) has since changed the saved preset.
        if (GFX_PRESETS[s.base] && s.legacy === store.get(LEGACY) && s.legacy === g.settings.quality) {
          this.use(s.base);
          if (s.preset === 'custom' && s.o) { for (const k in this.o) if (valid(k, s.o[k])) this.o[k] = s.o[k]; this.preset = 'custom'; }
          this.apply(true);
        }
      }
    }
    if (OVERLAYS.some(o => o[0] === q.get('fps'))) this.overlay = q.get('fps'); else if (q.get('fps') === '1') this.overlay = 'full';
    this.sync();
    // world.setQuality() from elsewhere (the classic Settings row, the host page, scripts).
    this.w.onQuality = name => {
      if (this.booting && name === this.legacy && (this.preset !== name)) { this.apply(true); return; }
      this.adopt(name); this.sync(); this.applyExtras();
    };
    this.booting = true;
    wrap(g, 'setting', (orig, k, v) => { orig(k, v); if (k === 'quality') this.save(); });
  }
  get legacy() { return GFX_PRESETS[this.base].legacy; }
  get label() { return this.preset === 'custom' ? 'Custom' : GFX_PRESETS[this.preset].name; }
  adopt(q) { this.use(legacyOf(q)); }
  use(id) { this.base = this.preset = id; this.o = { ...GFX_PRESETS[id].o }; }

  // ---------------------------------------------------------------- state
  setPreset(id) { if (!GFX_PRESETS[id]) return; this.use(id); this.commit(true); }
  set(k, v) {
    if (k === 'overlay') { if (OVERLAYS.some(o => o[0] === v)) { this.overlay = v; this.sync(); this.save(); } return; }
    if (!valid(k, v) || this.o[k] === v) return;
    this.o[k] = v; this.preset = 'custom'; this.commit(false);
  }
  get(k) { return k === 'overlay' ? this.overlay : k === 'preset' ? this.preset : k === 'scale' ? this.o.scale ?? this.autoScale() : this.o[k]; }
  autoScale() { const B = GFX_PRESETS[this.base].budget; return Math.round(Math.max(B.minRatio, this.w.baseRatio(B)) / Math.min(devicePixelRatio, 2) * 100); }
  get recommended() { return this._rec ||= detectQuality(this.w.renderer); }
  reset() { this.overlay = 'off'; this.use(this.recommended); this.g.settings.quality = this.legacy; this.apply(true); if (this.persist) { store.del(KEY); store.del(LEGACY); } }
  commit(reset) { this.g.settings.quality = this.legacy; this.apply(reset); this.save(); }
  save() { if (this.persist) { store.set(LEGACY, this.legacy); store.set(KEY, JSON.stringify({ v: 1, preset: this.preset, base: this.base, legacy: this.legacy, o: this.o, overlay: this.overlay })); } }
  apply(reset) { this.w.applyGfx(resolveGfx(this.base, this.o), this.legacy, reset); this.sync(); this.applyExtras(); }
  sync() {
    const D = this.w.dyn, o = this.o, on = o.dynres && !this.fixed;
    if (D.on !== on || D.target !== o.target || D.cap !== o.cap) { D.on = on; D.target = o.target; D.cap = o.cap; D.reset(); if (!on && this.w.dynScale !== 1) { this.w.dynScale = 1; this.w.resize(); } }
    this.pacer.cap = o.cap; this.paintOverlay(true);
  }
  applyExtras() {
    const g = this.g, w = this.w, Q = w.cfg; if (!g.vfx) return;
    g.vfx.setDensity(Q.fxParticles ?? 1);
    if (g.ambient && (g.ambient.dens ?? 1) !== (w.sky.particles ?? 1)) { const d = g.ambient.dens = w.sky.particles ?? 1; for (const m of Object.values(g.ambient)) if (m?.isMesh && m.userData.n) m.geometry.instanceCount = Math.ceil(m.userData.n * d); }
    const mons = Q.mons ?? MONS_STD; w.monCap = mons === MONS_STD ? 0 : mons; this.monCull = mons < MONS_STD ? mons : 0; this.npcCull = Q.npcs || 0;
    if (g.x) g.x.tick = Math.min(g.x.tick, 0);
    this.cullT = 0;
  }

  // ---------------------------------------------------------------- crowd limits
  // Extra bystanders are left out of the draw only, so game logic never notices.
  cull() {
    const g = this.g, H = this.hidden; if ((!this.monCull && !this.npcCull) || g.demo) return;
    const P = g.player.pos, now = performance.now(), again = now >= this.cullT || g.manual;
    const pick = (list, n, tag) => {
      if (again || !this[tag]) { this[tag] = new Set(list.length > n ? list.sort((a, b) => a[0] - b[0]).slice(n).map(a => a[1]) : []); }
      for (const a of list) { const r = a[1].root; if (this[tag].has(a[1]) && r.visible) { r.visible = false; H.push(r); } }
    };
    const bias = (tag, a) => this[tag]?.has(a) ? 6 : 0; // a little stickiness avoids flicker
    if (this.monCull) {
      const L = [];
      for (const c of g.creatures) { if (!c.actor.root.visible || c.sp.boss || c.alpha || c.trainer || c.guard || c.script || c.legend || c.side !== 'wild' || c.state === 'battle' || c.state === 'caught' || c.state === 'chase' || c === g.target || c.mon.hp <= 0) continue;
        L.push([Math.hypot(c.pos.x - P.x, c.pos.z - P.z) + bias('cm', c.actor), c.actor]); }
      pick(L, this.monCull, 'cm');
    }
    if (this.npcCull && g.adv?.on) {
      const A = g.adv, L = [], who = A.s && A.step?.who; let kept = 0;
      for (const n of A.npcs) { if (!n.actor || !n.actor.root.visible) continue; const d = Math.hypot(n.pos.x - P.x, n.pos.z - P.z);
        if (d < 10 || n.state !== 'idle' || n.ctl || n.def.tmp || n === A.rival || n.id === who || n === A.talking) { kept++; continue; }
        L.push([d + bias('cn', n.actor), n.actor]); }
      pick(L, Math.max(0, this.npcCull - kept), 'cn');
    }
    if (again) this.cullT = now + 250;
    this.culled = H.length;
  }
  uncull() { for (const r of this.hidden) r.visible = true; this.hidden.length = 0; }

  // ---------------------------------------------------------------- frame loop
  // Called by the animation loop in game.js. Direct calls to game.frame() bypass all of this.
  tick(dt) {
    const g = this.g, w = this.w, now = g.last;
    if (this.prevNow) w.dyn.tick(now - this.prevNow); this.prevNow = now;
    const ms = this.pacer.frame(now); if (ms < 0) return;
    const step = this.pacer.cap ? Math.min(0.05, ms / 1000) : dt;
    const L = this.live; L.dt = ms / 1000; L.gpu = this.timer.fresh ? this.timer.ms : 0;
    const timing = w.dyn.on && g.mode === 'play' && !g.ui.isOpen;
    this.warm.external = false;
    const t0 = performance.now();
    w.live = L; this.inLoop = true;
    try {
      if (this.warm.active()) { this.warm.pump(); if ((this.scanT = (this.scanT || 0) - step) <= 0) { this.scanT = 0.5; this.warm.scan(); this.warm.prefetch(); } }
      if (timing) this.timer.begin();
      try { g.frame(step); } finally { if (timing) this.timer.end(); }
    } finally { w.live = null; this.inLoop = false; }
    const cpu = performance.now() - t0; L.cpu += (Math.min(cpu, 100) - L.cpu) * 0.1;
    this.frames++;
    if (ms > 0) { this.hist[this.hi = (this.hi + 1) % this.hist.length] = ms; if (this.ovEl || this.menu) { this.ovT = (this.ovT || 0) + ms; if (this.ovT > 250) { this.ovT = 0; this.paintOverlay(); this.menu?.live(); } } }
  }
  perf() {
    let sum = 0, n = 0, worst = 0; const N = this.hist.length;
    for (let i = 0; i < N && sum < 1000; i++) { const v = this.hist[(this.hi - i + N) % N]; if (!v) break; sum += v; n++; if (v > worst) worst = v; }
    return { fps: n ? 1000 * n / sum : 0, ms: n ? sum / n : 0, worst };
  }

  // ---------------------------------------------------------------- overlay
  paintOverlay(force) {
    if (this.overlay === 'off') { this.ovEl?.remove(); this.ovEl = null; return; }
    if (!this.ovEl || this.ovEl.dataset.mode !== this.overlay) {
      this.ovEl?.remove(); const e = this.ovEl = document.createElement('div'); e.className = 'g6-fps'; e.dataset.mode = this.overlay;
      e.innerHTML = `<div class="l1"><b>0</b><span>FPS</span><em>0.0 ms</em></div>${this.overlay === 'full' ? '<canvas width="240" height="64"></canvas><div class="l2"></div>' : ''}`;
      this.g.ui.el.append(e); force = true;
    }
    const e = this.ovEl, p = this.perf(), goal = this.pacer.cap || 60;
    e.querySelector('b').textContent = Math.round(p.fps); e.querySelector('em').textContent = p.ms.toFixed(1) + ' ms';
    e.dataset.q = p.fps >= goal * 0.9 ? 'g' : p.fps >= goal * 0.6 ? 'y' : 'r';
    const c = e.querySelector('canvas'); if (!c) return;
    const x = c.getContext('2d'), N = this.hist.length, top = 50; x.clearRect(0, 0, 240, 64);
    x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(0, 64 - (1000 / goal) / top * 64, 240, 1);
    for (let i = 0; i < N; i++) { const v = this.hist[(this.hi + 1 + i) % N]; if (!v) continue; const h = Math.min(64, v / top * 64); x.fillStyle = v > 2000 / goal * 0.95 ? '#ff6a5c' : v > 1300 / goal ? '#ffd23a' : '#3ddc84'; x.fillRect(i * 2, 64 - h, 2, h); }
    const cv = this.g.canvas; e.querySelector('.l2').textContent = `max ${p.worst.toFixed(0)} ms · ${cv.width}×${cv.height}${this.w.dynScale < 1 ? ` · ${Math.round(this.w.dynScale * 100)}%` : ''}`;
  }

  // ---------------------------------------------------------------- wiring
  ready() {
    const g = this.g, w = this.w, ui = g.ui, u3 = g.ui3; this.booting = false;
    this.timer = new GpuTimer(w.renderer); this.warm = new Warmer(g); this.warm.start();
    this.applyExtras();
    w.preRender = () => this.cull(); w.postRender = () => this.uncull();
    // Landmarks follow a custom view distance on the full-detail path.
    const lm = g.props.lm; if (lm) wrap(lm, 'cull', (orig, cam) => { orig(cam); const k = w.viewK || 1; if (k !== 1 && !w.detail) for (const c of lm.chunks) c.g.visible = c.c.distanceTo(cam) < c.far * k; });
    // A script driving game.frame() by hand gets the original, immediate loading.
    wrap(g, 'frame', (orig, dt) => { if (!this.inLoop) this.warm.external = true; return orig(dt); });

    // Title screen entry, after the existing ones.
    wrap(ui, 'showTitle', (orig, o) => { orig(o); const i = ui._titems.length; ui._titems.push({ id: 'graphics', label: 'Graphics' });
      const b = ui.tmenu.firstElementChild.cloneNode(true); b.disabled = false; b.dataset.t = i; b.dataset.g6 = '1'; b.style.setProperty('--i', i); b.querySelector('.lb').textContent = 'Graphics'; b.classList.remove('focus'); ui.tmenu.append(b); ui.tmenu.classList.add('g6-four'); });
    wrap(ui, '_titleSelect', orig => { if (ui._titems[ui._ti]?.id !== 'graphics') return orig(); ui._sfx('uiOpen'); this.open(); });
    // The title screen listens for keys before modals do, so hand them over while this menu is up.
    wrap(ui, 'keyHook', (orig, e) => {
      if (!this.menu || u3.modal !== this.menu || ui.isOpen) return orig(e);
      e.preventDefault(); e.stopImmediatePropagation(); if (e.timeStamp <= u3.guard) return true;
      const k = KEYS[e.code]; if (k && !(e.repeat && (k === 'ok' || k === 'back'))) u3.nav(k); return true;
    });

    // Settings tab entry, right below the classic preset row.
    wrap(ui, '_r_settings', orig => {
      let h = orig().replace('class="pk-stab', 'class="pk-stab g6-stab');
      const plain = this.preset === this.legacy;
      if (!plain) h = h.replace(/(data-nav="s:quality"[\s\S]*?<div class="pk-seg">)([\s\S]*?<\/div>)/, (m, a, b) => a + b.replace(/class="on"/g, 'class=""'));
      const row = `<div class="pk-srow g6-entry" data-nav="s:gfx"><div class="si">${u3.H.ic('gear')}</div><div class="sl"><b>Advanced Graphics</b><small>Resolution, frame cap, shadows, effects and more</small></div><div class="sc"><span class="g6-chip">${esc(this.label)}</span><span class="g6-open">Open${u3.H.ic('chev')}</span></div></div>`;
      const at = h.indexOf('<div class="pk-srow" data-nav="s:sensitivity"');
      return at < 0 ? h.replace('<div class="pk-quitrow">', row + '<div class="pk-quitrow">') : h.slice(0, at) + row + h.slice(at);
    });
    wrap(ui, '_setActivate', (orig, k, mouse) => { if (k === 'gfx') { ui._sfx('uiOpen'); this.open(); return; } return orig(k, mouse); });
    wrap(ui, '_adjust', (orig, k, d) => { if (k === 'gfx') return; return orig(k, d); });
    wrap(ui, '_setting', (orig, k, v) => { if (k === 'quality' && ui._set.quality === v && this.preset !== v) ui._set.quality = null; return orig(k, v); });

    // ?jump=graphics
    wrap(g.x, 'jump', async (orig, name) => {
      if (name !== 'graphics') return orig(name);
      // An open view over the meadow toward the lake, with grass, trees and water in frame.
      JUMPS4._gfx = { ch: 3, st: 0, at: [104, 192, -1.75], t: 16.8, lv: 30 }; let J;
      try { J = await g.adv.jump('_gfx'); } finally { delete JUMPS4._gfx; }
      g.adv.noAggro = true; g.timers = []; g.cam.pitch = 0.22;
      g.step(1 / 30); g.step(1 / 30); ui.clearTransient();
      this.open(); return J;
    });
    wrap(u3, 'close', (orig, silent) => { const m = u3.modal; orig(silent); if (m && m === this.menu) this.closed(m); });
  }

  // ---------------------------------------------------------------- menu
  rows() { return [{ k: 'preset', g: 'Preset', t: 'Quality preset', kind: 'preset' }, ...GFX_OPTIONS, { k: 'overlay', g: 'Overlay', t: 'Performance overlay', kind: 'choice', vals: OVERLAYS, cost: 0, d: 'Shows the current frame rate and frame time at the edge of the screen. This does not change your preset.' }, { k: 'reset', g: 'Overlay', t: 'Reset to defaults', kind: 'act' }, { k: 'done', g: 'Overlay', t: 'Done', kind: 'act' }]; }
  text(r) { const v = this.get(r.k); if (r.k === 'scale') return v + '%'; return (r.vals.find(a => a[0] === v) || [0, String(v)])[1]; }
  index(r) { const v = this.get(r.k); let i = r.vals.findIndex(a => a[0] === v); if (i < 0 && r.k === 'scale') { i = r.vals.findIndex(a => a[0] >= v); if (i < 0) i = r.vals.length - 1; } return i; }
  locked(r) { return (r.k === 'dynres' || r.k === 'target') && this.fixed ? 'Turned off by ?fixedres in the address.' : r.need && !this.o[r.need] ? 'Turn on Dynamic resolution to use this.' : ''; }
  nudge(r, d, cycle) {
    if (r.kind === 'preset') { const i = GFX_ORDER.indexOf(this.base), n = GFX_ORDER.length; let j = this.preset === 'custom' ? (d > 0 ? i + 1 : i) : i + d; j = cycle ? (j + n) % n : Math.max(0, Math.min(n - 1, j)); if (GFX_ORDER[j] === this.preset) return false; this.setPreset(GFX_ORDER[j]); return true; }
    if (this.locked(r)) return false;
    const n = r.vals.length; let i = this.index(r);
    if (r.kind === 'toggle') { this.set(r.k, !this.o[r.k]); return true; }
    let j = i + d; if (r.k === 'scale' && d > 0 && r.vals[i][0] > this.get('scale')) j = i;
    j = cycle ? (j + n) % n : Math.max(0, Math.min(n - 1, j)); if (r.vals[j][0] === this.get(r.k)) return false;
    this.set(r.k, r.vals[j][0]); return true;
  }
  control(r) {
    const v = this.get(r.k);
    if (r.kind === 'preset') return `<div class="g6-seg">${GFX_ORDER.map(id => `<span data-p="${id}" class="${id === this.preset ? 'on' : ''}${id === this.recommended ? ' rec' : ''}">${GFX_PRESETS[id].name}</span>`).join('')}<span data-p="custom" class="cu${this.preset === 'custom' ? ' on' : ''}">Custom</span></div>`;
    if (r.kind === 'toggle') return `<i class="g6-sw${v && !this.locked(r) ? ' on' : ''}"><u></u></i>`;
    const i = this.index(r), n = r.vals.length;
    const mid = r.kind === 'range' ? `<span class="g6-bar" data-bar><i style="width:${(i / (n - 1) * 100).toFixed(1)}%"></i><b style="left:${(i / (n - 1) * 100).toFixed(1)}%"></b></span>` : `<span class="g6-pips">${r.vals.map((a, k) => `<i class="${k === i ? 'on' : ''}" data-v="${k}"></i>`).join('')}</span>`;
    return `<span class="g6-ctl ${r.kind}"><span class="ar${i <= 0 ? ' end' : ''}" data-d="-1">◀</span>${r.kind === 'range' ? mid : ''}<em>${esc(r.k === 'target' && this.locked(r) ? '—' : this.text(r))}</em><span class="ar${i >= n - 1 ? ' end' : ''}" data-d="1">▶</span>${r.kind === 'range' ? '' : mid}</span>`;
  }
  open() {
    const g = this.g, u = g.ui3, ui = g.ui; if (this.menu) return this.menu.done;
    if (u.modal) return Promise.resolve();
    return new Promise(res => {
      const R = this.rows(), m = this.menu = { kind: 'gfx', block: true, res, n: R.length, rows: R, i: 0, msg: '' };
      m.done = new Promise(r => m.fin = r);
      const groups = [...new Set(R.map(r => r.g))];
      const changed = r => OPT[r.k] && this.o[r.k] !== GFX_PRESETS[this.base].o[r.k];
      const rowHTML = (r, i) => r.kind === 'preset' ? `<div class="row g6-pre" data-i="${i}" data-k="preset"><span class="tx"><b>${r.t}</b></span>${this.control(r)}</div>`
        : r.kind === 'act' ? `<button class="row g6-act ${r.k}" data-i="${i}" data-k="${r.k}"><b>${r.t}</b></button>`
        : `<div class="row g6-row${this.locked(r) ? ' off' : ''}${changed(r) ? ' mod' : ''}" data-i="${i}" data-k="${r.k}"><span class="tx"><b>${r.t}</b></span>${this.control(r)}</div>`;
      m.render = () => {
        const sc = u.layer.querySelector('.sc')?.scrollTop || 0; let h = '';
        R.forEach((r, i) => { if (i && r.g !== R[i - 1].g) h += `<h4>${r.g}</h4>`; if (r.k === 'reset') h += '<div class="g6-acts">'; h += rowHTML(r, i); if (r.k === 'done') h += '</div>'; });
        const hint = (k, t) => `<span>${k}${t}</span>`;
        u.layer.innerHTML = `<div class="veil"></div><div class="pk-sheet g6${m.shown ? ' still' : ''}"><header><h2>Graphics</h2><span class="g6-chip">${esc(this.label)}</span><button class="x" data-x>${K('Esc')}</button></header>
          <div class="sc">${h}</div><div class="g6-info"></div>
          <footer>${INPUT.pad ? hint(glyph('Dpad'), 'Move & change') + hint(glyph('LB RB'), 'Section') : hint(K('W S'), 'Move') + hint(K('A D'), 'Change') + hint(K('Q') + K('R'), 'Section')}${hint(K('Enter'), 'Select')}${hint(K('Esc'), 'Back')}</footer></div>
          <div class="g6-live"><div><b class="f">–</b><span>FPS</span></div><div><b class="t">–</b><span>ms / frame</span></div><div><b class="r">–</b><span>Resolution</span></div></div>`;
        m.shown = true; u.layer.querySelector('.sc').scrollTop = sc; m.live();
      };
      m.live = () => { const e = u.layer.querySelector('.g6-live'); if (!e) return; const p = this.perf(); e.querySelector('.f').textContent = p.fps ? Math.round(p.fps) : '–'; e.querySelector('.t').textContent = p.ms ? p.ms.toFixed(1) : '–'; e.querySelector('.r').textContent = `${g.canvas.width}×${g.canvas.height}`; };
      // Update rows in place so the list keeps its scroll position.
      m.refresh = () => {
        R.forEach((r, i) => { if (r.kind === 'act') return; const e = u.layer.querySelector(`[data-i="${i}"]`), h = rowHTML(r, i); if (e._h !== h) { const t = document.createElement('template'); t.innerHTML = h; const n = t.content.firstChild; n._h = h; e.replaceWith(n); } });
        u.layer.querySelector('header .g6-chip').textContent = this.label; u.paint(); m.live();
      };
      m.detail = () => {
        const r = R[m.i], e = u.layer.querySelector('.g6-info'); if (!e) return; let t = r.t, d = r.d, x = '';
        if (r.kind === 'preset') { t = this.label; d = this.preset === 'custom' ? `Your own mix, based on ${GFX_PRESETS[this.base].name}. Changed options are marked with a dot.` : GFX_PRESETS[this.preset].desc; x = `<span class="g6-rec">★ Recommended for this device: ${GFX_PRESETS[this.recommended].name}</span>`; }
        else if (r.k === 'reset') d = `Return every option to the recommended preset (${GFX_PRESETS[this.recommended].name}) and hide the overlay.`;
        else if (r.k === 'done') d = this.persist ? 'Changes apply instantly and are saved on this device.' : 'Changes apply instantly. They are not saved in this session.';
        else { const L = this.locked(r); if (L) x = `<span class="g6-lock">${L}</span>`; else if (r.cost) x = `<span class="g6-cost c${r.cost}">Performance cost <i></i><i></i><i></i> ${COST[r.cost]}</span>`;
          if (r.k === 'scale') { const b = Math.max(this.w.cfg.scale ? 0 : this.w.cfg.minRatio, this.w.baseRatio()); x = `<span>${Math.floor(innerWidth * b)}×${Math.floor(innerHeight * b)}</span>` + x; }
          if (r.k === 'target' && !L && this.o.cap && this.o.cap < this.o.target) x = `<span class="g6-lock">Limited to ${this.o.cap} FPS by the frame cap.</span>`; }
        const h = `<div class="hd"><b>${esc(t)}</b>${x}</div><p>${esc(m.msg || d)}</p>`; if (e._h !== h) { e._h = h; e.innerHTML = h; }
        // keep the section heading in view above the first row of a section
        const sc = u.layer.querySelector('.sc'); if (m.i === 0) sc.scrollTop = 0;
        else if (m.kb) { m.kb = false; const h = u.layer.querySelector('.focus')?.previousElementSibling; if (h?.tagName === 'H4') { const d = h.getBoundingClientRect().top - sc.getBoundingClientRect().top; if (d < 0) sc.scrollTop += d - 4; } }
      };
      const after = ok => { u.sfx(ok ? 'uiMove' : 'uiBack'); if (ok) { m.msg = ''; m.refresh(); } };
      m.nav = k => {
        const r = R[m.i]; m.kb = k === 'up' || k === 'down';
        if (k === 'left' || k === 'right') { const d = k === 'left' ? -1 : 1;
          if (r.kind === 'act') { const j = m.i + d; if (R[j]?.kind === 'act') { m.i = j; u.sfx('uiMove'); u.paint(); } return true; }
          after(this.nudge(r, d, false)); return true; }
        if (k === 'prev' || k === 'next') { const gi = (groups.indexOf(r.g) + (k === 'next' ? 1 : -1) + groups.length) % groups.length; m.i = R.findIndex(q => q.g === groups[gi]); m.msg = ''; u.sfx('uiMove'); u.paint();
          const h = u.layer.querySelector('.focus')?.previousElementSibling, sc = u.layer.querySelector('.sc'); if (h?.tagName === 'H4') sc.scrollTop += h.getBoundingClientRect().top - sc.getBoundingClientRect().top - 8; return true; }
        if (k === 'up' || k === 'down') { m.msg = ''; if (r.k === 'done' && k === 'up') m.i--; else if (r.k === 'reset' && k === 'down') m.i++; }
        return false;
      };
      m.pick = i => { const r = R[i];
        if (r.k === 'done') return m.back();
        if (r.k === 'reset') { this.reset(); u.sfx('uiSelect'); m.msg = `Graphics reset to ${this.label}.`; m.refresh(); return; }
        after(this.nudge(r, 1, true)); };
      m.back = () => { u.sfx('uiBack'); u.close(); };
      m.type = e => { if (e.code !== 'PageUp' && e.code !== 'PageDown') return false; u.nav(KEYS[e.code]); return true; };
      m.click = e => {
        const n = e.target.closest('[data-i]'); if (!n) return; const i = +n.dataset.i, r = R[i]; if (r.kind === 'act') return;
        e.stopPropagation(); m.i = i; m.msg = ''; m.kb = false;
        const p = e.target.closest('[data-p]'), d = e.target.closest('[data-d]'), v = e.target.closest('[data-v]'), bar = e.target.closest('[data-bar]');
        if (p) { if (p.dataset.p === 'custom' || p.dataset.p === this.preset) return u.paint(); this.setPreset(p.dataset.p); return after(true); }
        if (d) return after(this.nudge(r, +d.dataset.d, false));
        if (v && !this.locked(r)) { this.set(r.k, r.vals[+v.dataset.v][0]); return after(true); }
        if (bar && !this.locked(r)) { const b = bar.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)); this.set(r.k, r.vals[Math.round(f * (r.vals.length - 1))][0]); return after(true); }
        if (r.kind === 'toggle' || r.kind === 'choice') return after(this.nudge(r, 1, true));
        u.paint();
      };
      u.layer.addEventListener('click', m.click, true);
      ui.el.classList.add('g6-on');
      u.show(m);
    });
  }
  closed(m) {
    const g = this.g, ui = g.ui; this.menu = null; g.ui3.layer.removeEventListener('click', m.click, true); ui.el.classList.remove('g6-on');
    ui._guard = performance.now();
    if (ui.isOpen) { ui._set.quality = g.settings.quality; if (ui._ms.settings) ui._ms.settings.quality = g.settings.quality; ui._render(); }
    m.fin(); m.res();
  }
}

export function installGfx(g) { return g.gfx = new Gfx(g); }
