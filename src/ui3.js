// Adventure interface: dialogue, shops, move learning, evolution captions, credits and extra HUD.
import { SPECIES, MOVES, TYPE_COLORS } from './data.js';
import { INPUT, keyName, glyph, padFor, fill, talkKey, BIND } from './input.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : '');
const el = (cls, html = '', parent) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; if (parent) parent.append(e); return e; };
const $ = (r, s) => r.querySelector(s);
const setT = (e, v) => { if (e._t !== v) { e._t = v; e.textContent = v; } };
const setH = (e, v) => { if (e._h !== v) { e._h = v; e.innerHTML = v; } };
const vis = (e, on) => { on = !!on; if (e._v !== on) { e._v = on; e.hidden = !on; } };
const tog = (e, c, on) => { on = !!on; if (e['_' + c] !== on) { e['_' + c] = on; e.classList.toggle(c, on); } };
export const money = n => '₽' + Math.round(n).toLocaleString('en-US');
const K = (k, ctx = 'menu') => INPUT.pad && padFor(k, ctx) ? glyph(padFor(k, ctx)) : `<kbd class="pk-key">${esc(ctx === 'menu' ? k : keyName(k))}</kbd>`;
const KIND = { dash: 'Melee', shot: 'Shot', beam: 'Beam', strike: 'Strike', nova: 'Area', volley: 'Volley' };
const KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Enter: 'ok', NumpadEnter: 'ok', KeyE: 'ok', Space: 'ok', Escape: 'back', Backspace: 'back', KeyB: 'back', KeyQ: 'prev', KeyR: 'next', Tab: 'next' };

export class UI3 {
  constructor(ui, H) {
    this.ui = ui; this.H = H; this.modal = null; this.fast = false;
    const root = this.root = el('pk-layer pk-x3', '', null); ui.el.insertBefore(root, ui.endEl);
    // HUD extras live inside the existing HUD so they hide with it
    this.wallet = el('pk-wallet', '<i>₽</i><b>0</b>'); ui.clock.prepend(this.wallet); vis(this.wallet, false);
    this.sub = el('pk-subobj', '', ui.obj); vis(this.sub, false);
    this.tip = el('pk-tip', '', ui.hud); vis(this.tip, false);
    this.marks = el('pk-layer pk-marks', '', ui.world); this.markEls = [];
    this.bond = el('pk-bond', '<div class="bi"></div><div class="bb"><div class="bt"><b>Team-Up</b><span></span></div><div class="bm"><i></i></div></div><span class="bk"></span>'); ui.br.prepend(this.bond); vis(this.bond, false);
    this.foe = el('pk-foe', '', ui.topStack); vis(this.foe, false);
    this.mech = el('pk-mech', '', ui.hud); vis(this.mech, false);
    this.counter = el('pk-counter', '', ui.hud); vis(this.counter, false);
    this.combo = el('pk-combo', '', root); vis(this.combo, false);
    this.chapter = el('pk-chapter', '', root); vis(this.chapter, false);
    this.evo = el('pk-evo', '<div class="vig"></div><div class="msg"></div><div class="cancel"></div>', root); vis(this.evo, false);
    this.layer = el('pk-layer pk-modal', '', root); vis(this.layer, false);
    this.layer.addEventListener('click', e => this.click(e));
    this.layer.addEventListener('mousemove', e => { const n = e.target.closest?.('[data-i]'); if (n && this.modal && (e.movementX || e.movementY) && +n.dataset.i !== this.modal.i) { this.modal.i = +n.dataset.i; this.paint(); } });
    const onKey = e => {
      if (this.onAnyKey && !e.repeat && this.onAnyKey(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (!this.modal) return; if (this.modal.type && e.timeStamp > this.guard && this.modal.type(e)) { e.preventDefault(); e.stopImmediatePropagation(); return; } e.preventDefault(); e.stopImmediatePropagation();
      if (e.timeStamp <= this.guard) return; let k = KEYMAP[e.code]; if (this.modal.kind === 'talk') { if (talkKey(e.code)) k = 'ok'; else if ((e.code === 'KeyE' && BIND.keys.KeyE) || (e.code === 'Enter' && BIND.keys.Enter)) k = null; } if (!k) return; if (e.repeat && (k === 'ok' || k === 'back')) return; this.nav(k);
    };
    addEventListener('keydown', onKey, true);
    // The menu listens first, so it hands keys over while a modal sits on top of it.
    ui.keyHook = e => { if (!this.modal || !ui.isOpen || !e.isTrusted) return false; onKey(e); return true; };
  }
  sfx(n) { this.ui._sfx(n); }
  get open() { return !!this.modal; }
  get blocking() { return !!this.modal && this.modal.block; }

  // ------------------------------------------------------------ HUD
  setWallet(n) { vis(this.wallet, n != null); if (n == null) return; if (this._w !== undefined && n !== this._w) { this.wallet.classList.remove('bump'); void this.wallet.offsetWidth; this.wallet.classList.add('bump'); } this._w = n; setT(this.wallet.lastChild, Math.round(n).toLocaleString('en-US')); }
  setHead(t) { const h = this.ui.objBox.firstChild; if (h._t !== t) { h._t = t; h.innerHTML = this.H.ic('target') + esc(t || 'Objective'); } }
  setSub(list) { const s = (list || []).map(q => `<div>${esc(q)}</div>`).join(''); vis(this.sub, s); setH(this.sub, s); }
  setTip(t) { vis(this.tip, t); if (t) setH(this.tip, esc(fill(t)).replace(/\[([^\]]+)\]/g, (_, k) => { const [key, c] = k.split('@'); return K(key, c || 'world'); })); }
  setMarks(list) {
    while (this.markEls.length < list.length) this.markEls.push(el('pk-nmark', '<i></i><b></b>', this.marks));
    this.markEls.forEach((e, i) => { const m = list[i]; vis(e, m); if (!m) return; e.style.transform = `translate3d(${Math.round(m.x)}px,${Math.round(m.y)}px,0)`; if (e._k !== m.k) { e._k = m.k; e.dataset.k = m.k; } setT(e.firstChild, m.g || ''); setT(e.lastChild, m.t || ''); });
  }
  setFight(f) {
    vis(this.bond, f && f.bond != null); vis(this.foe, f && (f.style || f.team || f.extra)); vis(this.mech, f?.mech); vis(this.counter, f?.counter);
    tog(this.ui.el, 'trainer-fight', f?.team);
    if (!f) return;
    if (f.bond != null) { const v = Math.round(f.bond * 100); if (v !== this._b) { this._b = v; $(this.bond, '.bm i').style.transform = `scaleX(${v / 100})`; }
      tog(this.bond, 'ready', v >= 100); setT($(this.bond, '.bt span'), v >= 100 ? f.combo : v + '%'); setH($(this.bond, '.bi'), `<img src="${SPECIES[f.mate].icon}" alt="">`); setH($(this.bond, '.bk'), K('K', 'battle')); }
    setH(this.foe, (f.team ? `<div class="tm"><b>${esc(f.trainer)}</b>${f.team.map(a => `<i class="${a ? '' : 'out'}"></i>`).join('')}</div>` : '') + (f.style ? `<span class="sty">${esc(f.style)}</span>` : '') + (f.extra ? `<span class="sty x4">${esc(f.extra)}</span>` : ''));
    if (f.mech) setT(this.mech, f.mech);
    if (f.counter) setH(this.counter, `<b>Counter!</b><span>${K('1–4', 'battle')} Attack now</span>`);
  }
  comboBanner(name, sub, t1, t2) { const c = this.combo; c.style.setProperty('--c1', TYPE_COLORS[t1]); c.style.setProperty('--c2', TYPE_COLORS[t2]); c.innerHTML = `<small>Team-Up · ${esc(sub)}</small><b>${esc(name)}</b>`; this.flash(c, 2400); }
  chapterCard(k, t, s) { this.chapter.innerHTML = `<small>${esc(k)}</small><h1>${esc(t)}</h1><p>${esc(s || '')}</p>`; this.flash(this.chapter, 4200); this.setTip(null); if (this.ui.banner) this.ui.banner.classList.add('under'); clearTimeout(this._bt); this._bt = setTimeout(() => this.ui.banner?.classList.remove('under'), 3600); }
  flash(e, ms) { clearTimeout(e._to); vis(e, false); void e.offsetWidth; vis(e, true); e._to = setTimeout(() => vis(e, false), ms); }
  evoShow(on, msg, cancel) { vis(this.evo, on); if (!on) return; setT($(this.evo, '.msg'), msg || ''); vis($(this.evo, '.msg'), msg); setH($(this.evo, '.cancel'), cancel ? `${K('B')} Stop evolution` : ''); }
  skipHint(on) { this.skipEl ||= el('pk-skipc', '', this.root); vis(this.skipEl, on); if (on) setH(this.skipEl, `${K('Esc')} Skip`); }
  clear() { if (this.skipEl) vis(this.skipEl, false); this.close(true); this.setFight(null); this.setTip(null); this.setMarks([]); this.evoShow(false); vis(this.combo, false); vis(this.chapter, false); this.onAnyKey = null; }

  // ------------------------------------------------------------ modal plumbing
  show(m) { if (this.modal) this.close(true); this.modal = m; m.i = m.i || 0; this.guard = performance.now(); this.layer.className = 'pk-layer pk-modal m-' + m.kind; vis(this.layer, true); this.ui.el.classList.add('x3-open'); vis(this.chapter, false); this.onOpen?.(m); this.render(); }
  close(silent) { const m = this.modal; if (!m) return; this.closedAt = performance.now(); clearInterval(m.iv); this.modal = null; vis(this.layer, false); this.layer.innerHTML = ''; this.ui.el.classList.remove('x3-open'); this.onClose?.(m, silent); }
  paint() { this.layer.querySelectorAll('[data-i]').forEach(n => { const on = +n.dataset.i === this.modal.i; n.classList.toggle('focus', on); if (on && n.scrollIntoView && this.modal.kind !== 'talk') { const sc = n.closest('.sc'); if (sc) { const a = n.getBoundingClientRect(), b = sc.getBoundingClientRect(); if (a.top < b.top) sc.scrollTop -= b.top - a.top + 6; else if (a.bottom > b.bottom) sc.scrollTop += a.bottom - b.bottom + 6; } } }); this.modal.detail?.(); }
  click(e) { const m = this.modal; if (!m) return; const t = e.target.closest('[data-tab]'); if (t) return m.tab?.(+t.dataset.tab); if (e.target.closest('[data-x]')) return this.nav('back'); const n = e.target.closest('[data-i]'); if (n) { m.i = +n.dataset.i; return this.nav('ok'); } }
  nav(k) {
    const m = this.modal; if (!m) return;
    if (m.nav?.(k)) return;
    const n = m.n || 0;
    if ((k === 'up' || k === 'down' || ((k === 'left' || k === 'right') && m.grid)) && n) { const d = k === 'up' ? -(m.grid || 1) : k === 'down' ? (m.grid || 1) : k === 'left' ? -1 : 1; m.i = m.grid ? Math.max(0, Math.min(n - 1, m.i + d)) : (m.i + d + n) % n; this.sfx('uiMove'); this.paint(); }
    else if (k === 'ok' && n) m.pick(m.i);
    else if (k === 'back') m.back?.();
  }
  render() { this.modal.render(); this.paint(); }

  // ------------------------------------------------------------ dialogue
  // lines: array of string | { who, face, text, choices: [{ t, v, icon, sub }] }. Resolves with the last choice value.
  talk(lines, who = {}) {
    return new Promise(res => {
      const L = lines.map(l => typeof l === 'string' ? { text: l } : l); let idx = -1, val;
      const m = { kind: 'talk', block: false, res, lines: L };
      m.render = () => { this.layer.innerHTML = `<div class="pk-choices"></div><div class="pk-talk"><div class="face"><img alt=""></div><div class="who"></div><div class="box"><span class="a"></span><span class="b"></span></div><i class="more"></i></div>`; };
      const next = () => {
        idx++; if (idx >= L.length) { this.close(); res(val); return; }
        const l = m.line = L[idx]; const name = l.who ?? who.name ?? '', face = l.face ?? who.face; l.onShow?.();
        const T = $(this.layer, '.pk-talk'); setT($(T, '.who'), name); vis($(T, '.who'), name); vis($(T, '.face'), face); if (face) $(T, '.face img').src = face; T.classList.toggle('noface', !face);
        m.text = fill(l.text); m.shown = 0; m.choices = null; $(T, '.more').hidden = false; m.n = 0; m.i = 0; $(this.layer, '.pk-choices').innerHTML = ''; T.classList.remove('done'); setH($(T, '.more'), INPUT.split ? K('Next', 'world') : '▼'); $(T, '.more').classList.toggle('k6', !!INPUT.split);
        const A = $(T, '.a'), B = $(T, '.b'); clearInterval(m.iv);
        m.finish = () => { clearInterval(m.iv); m.shown = m.text.length; A.textContent = m.text; B.textContent = ''; T.classList.add('done');
          if (l.choices) { m.choices = l.choices; if (INPUT.split) $(T, '.more').hidden = true; m.n = l.choices.length; m.i = 0; $(this.layer, '.pk-choices').innerHTML = l.choices.map((c, i) => `<button data-i="${i}">${c.icon ? `<img src="${c.icon}" alt="">` : ''}<span>${esc(c.t)}${c.sub ? `<small>${esc(c.sub)}</small>` : ''}</span></button>`).join(''); this.paint(); } };
        if (this.fast) return m.finish();
        const t0 = performance.now(); const step = () => { m.shown = Math.min(m.text.length, Math.ceil((performance.now() - t0) / 14)); A.textContent = m.text.slice(0, m.shown); B.textContent = m.text.slice(m.shown); if (m.shown >= m.text.length) m.finish(); };
        step(); if (m.shown < m.text.length) m.iv = setInterval(step, 16);
      };
      m.nav = k => { if (m.shown < m.text.length) { if (k === 'ok' || k === 'back') m.finish(); return true; } if (m.choices) return false; if (k === 'ok' || k === 'back') { this.sfx('uiMove'); next(); } return true; };
      m.pick = i => { const c = m.choices[i]; val = c.v ?? i; this.sfx('uiSelect'); if (c.then) L.splice(idx + 1, 0, ...c.then.map(l => typeof l === 'string' ? { text: l } : l)); c.fn?.(); next(); };
      m.back = () => { const i = m.choices.findIndex(c => c.cancel); if (i >= 0) m.pick(i); };
      m.next = next;
      this.show(m); next();
    });
  }

  // ------------------------------------------------------------ generic list picker
  list({ title, sub, items, cancel = true, kind = 'list', head = '' }) {
    return new Promise(res => {
      const m = { kind, block: true, n: items.length, res };
      m.render = () => { this.layer.innerHTML = `<div class="veil"></div><div class="pk-sheet"><header><h2>${esc(title)}</h2>${cancel ? `<button class="x" data-x>${K('Esc')}</button>` : ''}</header>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}${head}<div class="sc">${items.map((it, i) => `<button class="row${it.off ? ' off' : ''}" data-i="${i}" ${it.color ? `style="--tc:${it.color}"` : ''}>${it.html || `${it.icon ? `<img src="${it.icon}" alt="">` : ''}<span class="tx"><b>${esc(it.t)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>${it.right ? `<em>${esc(it.right)}</em>` : ''}`}</button>`).join('')}</div><footer>${K('Enter')} Select ${cancel ? `${K('Esc')} Back` : ''}</footer></div>`; };
      m.pick = i => { if (items[i].off) return this.sfx('uiBack'); this.sfx('uiSelect'); this.close(); res(items[i].v ?? i); };
      m.back = () => { if (!cancel) return; this.sfx('uiBack'); this.close(); res(null); };
      this.show(m);
    });
  }
  moveRow(id, tag = '') { const mv = MOVES[id]; return { color: TYPE_COLORS[mv.type], html: `${this.H.tdot(mv.type)}<span class="tx"><b>${esc(mv.name)}</b><small>${cap(mv.type)} · ${KIND[mv.kind] || ''}${this.H.mvNote(mv) ? ' · ' + this.H.mvNote(mv) : ''}</small></span>${tag ? `<u>${esc(tag)}</u>` : ''}<span class="st"><small>Power</small><b>${mv.power || '—'}</b></span><span class="st"><small>Cooldown</small><b>${mv.cd.toFixed(1)}s</b></span>` }; }
  // Ask which move to forget. Resolves with a slot index, or -1 to skip.
  async learn(mon, id) {
    const r = await this.list({ kind: 'learn', title: `${mon.name} wants to learn ${MOVES[id].name}!`, sub: 'Choose a move to forget, or skip. You can relearn moves any time from the Party menu.', cancel: false,
      head: `<div class="newmv"><label>New move</label><div class="row" style="--tc:${TYPE_COLORS[MOVES[id].type]}">${this.moveRow(id).html}</div></div>`,
      items: [...mon.moves.map((k, i) => ({ ...this.moveRow(k, 'Forget'), v: i })), { t: `Don’t learn ${MOVES[id].name}`, v: -1 }] });
    return r ?? -1;
  }
  async relearn(mon, pool, apply) {
    for (;;) {
      const opts = pool.filter(k => !mon.moves.includes(k));
      if (!opts.length) { await this.list({ title: `${mon.name}’s moves`, sub: 'No other moves to remember yet. Level up to learn more.', items: [{ t: 'Back', v: 0 }] }); return; }
      const id = await this.list({ kind: 'learn', title: `Relearn a move · ${mon.name}`, sub: 'Pick a move to remember.', items: opts.map(k => ({ ...this.moveRow(k), v: k })) });
      if (id == null) return;
      const i = await this.list({ kind: 'learn', title: `Replace which move with ${MOVES[id].name}?`, head: `<div class="newmv"><label>New move</label><div class="row" style="--tc:${TYPE_COLORS[MOVES[id].type]}">${this.moveRow(id).html}</div></div>`, items: mon.moves.map((k, j) => ({ ...this.moveRow(k, 'Replace'), v: j })) });
      if (i != null) apply(i, id);
    }
  }

  // ------------------------------------------------------------ shop
  shop(S) {
    return new Promise(res => {
      const m = { kind: 'shop', block: true, res, t: 0, msg: '' };
      const rows = () => m.t === 0 ? S.stock() : S.goods();
      m.render = () => { const R = m.rows = rows(); m.n = R.length; m.i = Math.max(0, Math.min(m.i, R.length - 1)); const sc = $(this.layer, '.sc')?.scrollTop || 0;
        this.layer.innerHTML = `<div class="veil"></div><div class="pk-sheet shop"><header><h2>${esc(S.title)}</h2><div class="cash">${money(S.cash())}</div><button class="x" data-x>${K('Esc')}</button></header>
          <nav>${K('Q')}<button data-tab="0" class="${m.t === 0 ? 'on' : ''}">Buy</button><button data-tab="1" class="${m.t === 1 ? 'on' : ''}">Sell</button>${K('R')}</nav>
          <div class="cols"><div class="sc">${R.map((r, i) => `<button class="row${r.lock || (m.t === 0 && r.price > S.cash()) ? ' off' : ''}" data-i="${i}"><span class="ia">${this.H.itemArt(r.k)}</span><span class="tx"><b>${esc(r.name)}</b><small>${r.lock ? esc(r.lock) : `In bag: ${r.have}`}</small></span><em>${r.lock ? '🔒' : money(r.price)}</em></button>`).join('') || '<div class="none">You have nothing to sell. Gather berries and treasures out in the wild.</div>'}</div>
          <aside></aside></div><footer><span class="msg">${esc(m.msg || S.note || '')}</span><span>${K('Enter')} ${m.t ? 'Sell' : 'Buy'} ${K('Esc')} Leave</span></footer></div>`;
        $(this.layer, '.sc').scrollTop = sc; };
      m.detail = () => { const r = m.rows[m.i], a = $(this.layer, 'aside'); if (a) a.innerHTML = r ? `<div class="big">${this.H.itemArt(r.k)}</div><h3>${esc(r.name)}</h3><p>${esc(r.desc || '')}</p><div class="pr">${money(r.price)}</div>` : ''; };
      m.tab = t => { m.t = t; m.i = 0; m.msg = ''; this.sfx('uiMove'); this.render(); };
      m.nav = k => { if (k === 'prev' || k === 'next' || k === 'left' || k === 'right') { m.tab(1 - m.t); return true; } return false; };
      m.pick = i => { const r = m.rows[i]; if (!r) return; const out = m.t === 0 ? S.buy(r.k) : S.sell(r.k); this.sfx(out.ok ? 'uiSelect' : 'uiBack'); m.msg = out.msg; this.render(); };
      m.back = () => { this.sfx('uiBack'); this.close(); res(); };
      this.show(m);
    });
  }

  // ------------------------------------------------------------ credits
  credits(sections, stats) {
    return new Promise(res => {
      const m = { kind: 'credits', block: false, res, n: 0, t0: performance.now() };
      m.render = () => { this.layer.innerHTML = `<div class="roll"><div class="logo">Pokémon Legends: Skyreach</div>${sections.map(([h, ...l]) => `<section><h3>${esc(h)}</h3>${l.map(x => `<p>${esc(x)}</p>`).join('')}</section>`).join('')}
        <section class="team"><h3>Your Team</h3><div>${stats.team.map(t => `<figure><img src="${t.art}" alt=""><figcaption>${esc(t.name)}<small>Lv. ${t.level}</small></figcaption></figure>`).join('')}</div><p>${esc(stats.line)}</p></section><div class="fin">Thanks for playing!</div></div><button class="skip" data-x>${K('Esc')} Skip</button>`;
        const r = $(this.layer, '.roll'); const dur = this.fast ? 100 : 60000; m.anim = r.animate([{ transform: 'translateY(100vh)' }, { transform: `translateY(${-r.scrollHeight + innerHeight * 0.6}px)` }], { duration: dur, fill: 'forwards' }); m.anim.onfinish = () => { if (this.modal === m && !this.fast) setTimeout(() => this.modal === m && m.back(), 2500); }; };
      m.back = () => { this.close(); res(); };
      m.nav = k => { if (k === 'back' || (k === 'ok' && performance.now() - m.t0 > 3000)) m.back(); return true; };
      this.show(m);
    });
  }
}
