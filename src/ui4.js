// Interface for the second expansion: run setup, naming, summaries, and the event HUD.
import { SPECIES, TYPE_COLORS } from './data.js';
import { INPUT, glyph, padFor, fill, keyName, padName, ACTIONS, PAD_ACTIONS, BIND, bindKey, bindPad, resetBinds, codeName } from './input.js';
import { DIFFS, DIFF_IDS, diffFacts } from './difficulty.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const el = (cls, html = '', parent) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; if (parent) parent.append(e); return e; };
const setH = (e, v) => { if (e._h !== v) { e._h = v; e.innerHTML = v; } };
const vis = (e, on) => { on = !!on; if (e._v !== on) { e._v = on; e.hidden = !on; } };
export const K = (k, ctx = 'menu') => INPUT.pad && padFor(k, ctx) ? glyph(padFor(k, ctx)) : `<kbd class="pk-key">${esc(ctx === 'menu' ? k : keyName(k))}</kbd>`;
export const keys = t => esc(fill(t)).replace(/\[([^\]]+)\]/g, (_, k) => { const [key, c] = k.split('@'); return K(key, c || 'world'); });

export function installUI4(u) {
  u.hud4 = el('pk-hud4', '', u.ui.obj); vis(u.hud4, false);
  u.ev4 = el('pk-ev4', '', u.ui.hud); vis(u.ev4, false);
  u.setChip = html => { vis(u.hud4, html); if (html) setH(u.hud4, html); };
  u.setEvent = html => { vis(u.ev4, html); if (html) setH(u.ev4, html); };
  const clear = u.clear.bind(u); u.clear = () => { clear(); u.setChip(null); u.setEvent(null); };

  // New game setup. rows: extra toggles [{ k, t, sub, def, need }]. Resolves with the chosen options or null.
  u.setup = (extra = []) => new Promise(res => {
    const o = { diff: 'medium' }; for (const r of extra) o[r.k] = !!r.def;
    const m = { kind: 'setup', block: true, res, o, i: 0 };
    const rows = () => [{ k: 'diff' }, ...extra.filter(r => !r.need || o[r.need]), { k: 'go' }];
    m.render = () => {
      const R = m.rows = rows(); m.n = R.length; const D = DIFFS[o.diff];
      u.layer.innerHTML = `<div class="veil"></div><div class="pk-sheet setup" style="--dc:${D.color}"><header><h2>New Adventure</h2><button class="x" data-x>${K('Esc')}</button></header>
        <div class="cols"><div class="sc">${R.map((r, i) => r.k === 'diff' ? `<div class="row diffs" data-i="${i}"><span class="tx"><b>Difficulty</b><small>${esc(D.desc)}</small></span><div class="seg">${DIFF_IDS.map(d => `<span data-d="${d}" class="${d === o.diff ? 'on' : ''}" style="--c:${DIFFS[d].color}">${DIFFS[d].name}</span>`).join('')}</div></div>`
          : r.k === 'go' ? `<button class="row go" data-i="${i}"><span class="tx"><b>Begin Adventure</b></span><em>${D.name}${o.nuz ? ' · Nuzlocke' : ''}</em></button>`
          : `<button class="row tog${o[r.k] ? ' on' : ''}${r.need ? ' subr' : ''}" data-i="${i}"><span class="tx"><b>${esc(r.t)}</b><small>${esc(r.sub)}</small></span><i class="sw"><u></u></i></button>`).join('')}</div>
        <aside><h3>${D.name}</h3>${diffFacts(D).map(([a, b]) => `<div class="f"><span>${a}</span><b>${b}</b></div>`).join('')}<p>You can change difficulty later in Settings.</p></aside></div>
        <footer>${K('A D')} Change ${K('Enter')} Select ${K('Esc')} Back</footer></div>`;
      u.layer.querySelectorAll('[data-d]').forEach(n => n.addEventListener('click', e => { e.stopPropagation(); o.diff = n.dataset.d; m.i = 0; u.sfx('uiMove'); u.render(); }));
    };
    const cyc = d => { const i = DIFF_IDS.indexOf(o.diff); o.diff = DIFF_IDS[(i + d + 4) % 4]; u.sfx('uiMove'); u.render(); };
    m.nav = k => { const r = m.rows[m.i]; if (k !== 'left' && k !== 'right') return false; if (r.k === 'diff') cyc(k === 'left' ? -1 : 1); else if (r.k !== 'go') m.pick(m.i); return true; };
    m.pick = i => { const r = m.rows[i]; if (r.k === 'diff') return cyc(1); u.sfx('uiSelect'); if (r.k === 'go') { u.close(); return res(o); } o[r.k] = !o[r.k]; u.render(); };
    m.back = () => { u.sfx('uiBack'); u.close(); res(null); };
    m.i = rows().length - 1; u.show(m);
  });

  // Nickname entry that works with a keyboard, a mouse, or a controller.
  u.naming = ({ title, icon, ideas }) => new Promise(res => {
    const ROWS = ['ABCDEFGHIJ', 'KLMNOPQRST', 'UVWXYZ-.!?']; const m = { kind: 'naming', block: true, res, name: '', seed: 0, i: 0 };
    const cells = () => [...ideas(m.seed).map(n => ({ t: n, idea: n })), { t: 'More', more: 1 }, ...ROWS.join('').split('').map(c => ({ t: c, ch: c })), { t: 'Space', ch: ' ' }, { t: 'Delete', del: 1 }, { t: 'Done', ok: 1 }];
    const add = c => { if (m.name.length < 12) m.name += c === ' ' || !/[A-Z]/.test(c) ? c : m.name && !m.name.endsWith(' ') ? c.toLowerCase() : c; };
    m.render = () => { const C = m.cells = cells(); m.n = C.length; const b = (c, i) => `<button data-i="${i}" class="${c.ok ? 'ok' : ''}">${esc(c.t)}</button>`;
      u.layer.innerHTML = `<div class="veil"></div><div class="pk-sheet naming"><header><img src="${icon}" alt=""><h2>${esc(title)}</h2></header><div class="nm">${esc(m.name) || '<i>Pick or type a name</i>'}<u></u></div>
        <div class="ideas">${C.slice(0, 5).map(b).join('')}</div><div class="kb">${C.slice(5, 35).map((c, i) => b(c, i + 5)).join('')}</div><div class="acts">${C.slice(35).map((c, i) => b(c, i + 35)).join('')}</div>
        <footer>${INPUT.pad ? `${K('Enter')} Select ${K('Esc')} Delete ${K('R')} Done` : `Type a name ${K('Enter')} Confirm`}</footer></div>`; };
    const fin = () => { u.sfx('uiSelect'); u.close(); res(m.name.trim() || ideas(m.seed)[0]); };
    const del = () => { m.name = m.name.slice(0, -1); u.sfx('uiBack'); u.render(); };
    m.type = e => { if (/^[a-zA-Z0-9]$/.test(e.key) || (e.key === ' ' && m.name)) { if (m.name.length < 12) m.name += e.key; m.i = 37; u.render(); return true; } if (e.code === 'Backspace') { del(); return true; } if (e.code === 'Enter' && m.name && !e.repeat) { fin(); return true; } return false; };
    m.nav = k => { if (k === 'next') { fin(); return true; } if (k === 'prev') { del(); return true; } if (!['up', 'down', 'left', 'right'].includes(k)) return false;
      // rows: 0-4 ideas, three rows of ten letters, 35-37 actions
      const R = [[0, 5], [5, 10], [15, 10], [25, 10], [35, 3]]; let r = R.findIndex(([s, n]) => m.i >= s && m.i < s + n), c = m.i - R[r][0];
      if (k === 'left' || k === 'right') c = (c + (k === 'left' ? -1 : 1) + R[r][1]) % R[r][1];
      else { const f = (c + 0.5) / R[r][1]; r = (r + (k === 'up' ? -1 : 1) + 5) % 5; c = Math.min(R[r][1] - 1, Math.floor(f * R[r][1])); }
      m.i = R[r][0] + c; u.sfx('uiMove'); u.paint(); return true; };
    m.pick = i => { const c = m.cells[i]; if (c.ok) return fin(); if (c.del) return del(); u.sfx('uiSelect'); if (c.idea) { m.name = c.idea; m.i = 37; } else if (c.more) m.seed++; else add(c.ch); u.render(); };
    m.back = () => { if (m.name) del(); };
    u.show(m);
  });

  u.rebind = () => new Promise(res => {
    const m = { kind: 'rebind', block: true, res, wait: null, pad: INPUT.pad };
    const list = () => m.pad ? PAD_ACTIONS : ACTIONS;
    m.render = () => { const L = list(); m.n = L.length + 2; const sc = u.layer.querySelector('.sc')?.scrollTop || 0;
      u.layer.innerHTML = `<div class="veil"></div><div class="pk-sheet rebind"><header><h2>${m.pad ? 'Controller Buttons' : 'Key Bindings'}</h2><button class="x" data-x>${K('Esc')}</button></header>
        <p class="sub">${m.wait ? (m.pad ? 'Press a controller button…' : 'Press a new key, or Esc to cancel.') : m.pad ? 'Choose an exploration action to remap. Menus and battle keep their layout.' : 'Choose an action, then press its new key. Conflicting keys swap.'}</p>
        <div class="sc grid2">${L.map(([d, t], i) => `<button class="row${m.wait === d ? ' wait' : ''}" data-i="${i}"><span class="tx"><b>${t}</b></span>${m.wait === d ? '<em>…</em>' : m.pad ? glyph(BIND.pad[d] || d) : `<kbd class="pk-key">${esc(codeName(BIND.keys[d] || d))}</kbd>`}</button>`).join('')}
        <button class="row" data-i="${L.length}"><span class="tx"><b>Reset to defaults</b></span></button><button class="row" data-i="${L.length + 1}"><span class="tx"><b>Done</b></span></button></div>
        <footer>${K('Enter')} Change ${K('Esc')} Back</footer></div>`; u.layer.querySelector('.sc').scrollTop = sc; };
    const set = to => { (m.pad ? bindPad : bindKey)(m.wait, to); m.wait = null; u.sfx('uiSelect'); u.ui.refreshKeys(); u.render(); };
    m.type = e => { if (!m.wait || m.pad) return false; if (e.repeat) return true; if ((['Escape', 'Tab', 'Enter', 'MetaLeft', 'MetaRight'].includes(e.code) && !(m.wait === 'Enter' && e.code === 'Enter')) || (m.wait === 'Enter' && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Backspace'].includes(e.code)) || e.code.startsWith('Arrow')) { m.wait = null; u.sfx('uiBack'); u.render(); return true; } set(e.code); return true; };
    m.capture = b => { if (!m.wait || !m.pad) return false; if (PAD_ACTIONS.some(a => a[0] === b)) set(b); else { m.wait = null; u.sfx('uiBack'); u.render(); } return true; };
    m.nav = k => { if (m.wait) return true; const d = { up: -2, down: 2, left: -1, right: 1 }[k]; if (!d) return false; m.i = Math.max(0, Math.min(m.n - 1, m.i + d)); u.sfx('uiMove'); u.paint(); return true; };
    m.pick = i => { const L = list(); u.sfx('uiSelect'); if (i < L.length) { m.wait = L[i][0]; u.render(); } else if (i === L.length) { resetBinds(); u.ui.refreshKeys(); u.render(); } else m.back(); };
    m.back = () => { u.close(); res(); };
    u.show(m);
  });

  // A grid of choices with a large preview.
  u.grid = ({ title, sub, items, kind = 'grid', cols = 6 }) => new Promise(res => {
    const m = { kind, block: true, res, n: items.length, grid: cols, items };
    m.render = () => { u.layer.innerHTML = `<div class="veil"></div><div class="pk-sheet pick4"><header><h2>${esc(title)}</h2></header><p class="sub">${esc(sub || '')}</p><div class="cols"><div class="cells" style="grid-template-columns:repeat(${cols},1fr)">${items.map((it, i) => `<button data-i="${i}" style="--tc:${it.color}"><img src="${it.icon}" alt=""><span>${esc(it.t)}</span></button>`).join('')}</div><aside></aside></div><footer>${K('W A S D')} Browse ${K('Enter')} Choose</footer></div>`; };
    m.detail = () => { const it = items[m.i], a = u.layer.querySelector('aside'); if (a._i === m.i) return; a._i = m.i; a.style.setProperty('--tc', it.color); a.innerHTML = `<img src="${it.art}" alt=""><h3>${esc(it.t)}</h3><div class="ty">${it.types.map(t => `<i style="background:${TYPE_COLORS[t]}">${t}</i>`).join('')}</div><p>${esc(it.sub)}</p><small>${esc(it.line || '')}</small>`; };
    m.pick = i => { u.sfx('uiSelect'); u.close(); res(items[i].v); };
    u.show(m);
  });

  // A full-screen summary. Resolves with the chosen button value.
  u.summary = ({ kind = 'summary', kick, title, text, stats = [], html = '', buttons }) => new Promise(res => {
    const m = { kind: 'summary', block: true, res, n: buttons.length, grid: buttons.length, t0: performance.now() };
    m.render = () => { u.layer.innerHTML = `<div class="pk-sum ${kind}"><div class="in"><small class="kick">${esc(kick)}</small><h1>${esc(title)}</h1><p>${esc(text)}</p>
      <div class="stats">${stats.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}</div>${html}
      <div class="btns">${buttons.map((b, i) => `<button data-i="${i}">${esc(b.t)}</button>`).join('')}</div></div></div>`; };
    m.nav = k => !u.fast && performance.now() - m.t0 < 900;
    m.pick = i => { u.sfx('uiSelect'); u.close(); res(buttons[i].v ?? i); };
    u.show(m);
  });
  return u;
}
