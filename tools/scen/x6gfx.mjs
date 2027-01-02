// Advanced graphics menu: title and in-game access by keyboard, controller and mouse; every option applies;
// Custom, persistence, legacy presets, reset, overlay, frame cap, dynamic resolution and warm-up.
import { suite, setup, pad } from '../x4lib.mjs';
export const query = '';
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite();
  const key = async (...ks) => { for (const k of ks) { await page.keyboard.press(k); await page.waitForTimeout(30); } };
  const isOpen = () => ev(() => game.ui3.modal?.kind === 'gfx');
  const focus = k => ev(k => { const m = game.ui3.modal; m.i = m.rows.findIndex(r => r.k === k); game.ui3.paint(); }, k);
  const go = async q => { await page.goto(new URL(q, page.url()).href); await page.waitForFunction('window.ready', null, { timeout: 90000 }); };
  const layout = () => ev(() => {
    const S = document.querySelector('.pk-sheet.g6'), b = S.getBoundingClientRect(), bad = [];
    if (b.left < 0 || b.top < 0 || b.bottom > innerHeight || b.right > innerWidth) bad.push('sheet off screen');
    for (const e of S.querySelectorAll('.tx b, .g6-ctl em, .g6-seg span, footer span')) if (e.scrollWidth > e.clientWidth + 1) bad.push('clipped ' + e.textContent);
    for (const e of S.querySelectorAll('footer span, .g6-info .hd')) { const r = e.getBoundingClientRect(); if (r.right > b.right || r.left < b.left) bad.push('overflow ' + e.textContent); }
    const f = S.querySelector('.focus').getBoundingClientRect(), sc = S.querySelector('.sc').getBoundingClientRect(); if (f.top < sc.top - 1 || f.bottom > sc.bottom + 1) bad.push('focus hidden');
    return bad;
  });

  // ------------------------------------------------------------ title, keyboard
  await page.waitForTimeout(600); await key('Enter'); await shot('g1_title', 600);
  check('title menu offers Graphics', await ev(() => game.ui._titems.at(-1).id === 'graphics' && document.querySelector('.pk-tmenu').getBoundingClientRect().bottom <= document.querySelector('.pk-tfoot').getBoundingClientRect().top + 8));
  await key('ArrowUp', 'Enter'); await shot('g2_menu', 500);
  check('keyboard opens the menu from the title', await isOpen());
  check('menu layout is clean', (await layout()).length === 0, await layout());
  check('five presets plus Custom', await ev(() => [...document.querySelectorAll('[data-p]')].map(e => e.textContent).join()) === 'Low,Low+,Medium,Medium+,High,Custom');
  await ev(() => { game.gfx.setPreset('low'); game.ui3.modal.refresh(); });
  const seen = [await ev(() => game.gfx.preset)]; for (let i = 0; i < 4; i++) { await key('ArrowRight'); seen.push(await ev(() => game.gfx.preset)); }
  check('arrow keys step through the presets', seen.join() === 'low,lowplus,medium,mediumplus,high', seen);
  await key('ArrowLeft', 'ArrowLeft', 'ArrowDown', 'ArrowLeft');
  const c1 = await ev(() => ({ p: game.gfx.preset, s: game.gfx.o.scale, w: game.canvas.width, chip: document.querySelector('.g6 header .g6-chip').textContent, q: game.settings.quality }));
  check('changing one option applies live and switches to Custom', c1.p === 'custom' && c1.chip === 'Custom' && c1.s < 100 && c1.w < 1280 && c1.q === 'medium', c1);
  for (let i = 0; i < 14; i++) await key('ArrowDown');
  check('the list scrolls with keyboard focus', await ev(() => document.querySelector('.g6 .sc').scrollTop > 100) && (await layout()).length === 0, await layout());
  await shot('g3_scrolled', 200);
  await key('KeyR'); check('R jumps to the next section', await ev(() => game.ui3.modal.rows[game.ui3.modal.i].k === 'overlay'));
  await key('Escape'); check('Esc returns to the title menu', !await isOpen() && await ev(() => game.ui._tstage === 'menu' && game.mode === 'title'));

  // ------------------------------------------------------------ title, controller
  await pad(ev); await ev(() => G.tap('A')); await page.waitForTimeout(300);
  check('controller opens the menu from the title', await isOpen() && await ev(() => document.querySelectorAll('.g6 footer kbd.pad').length >= 4));
  await ev(() => G.tap('Right', 'Down', 'Down')); const t0 = await ev(() => [game.gfx.preset, game.gfx.o.dynres]); await ev(() => G.tap('A'));
  check('controller changes presets and toggles', t0[0] === 'mediumplus' && await ev(t0 => game.gfx.o.dynres !== t0[1] && game.gfx.preset === 'custom', t0), t0);
  await ev(() => G.tap('A', 'RB', 'RB')); await shot('g4_pad', 300);
  check('shoulder buttons move between sections and scroll', await ev(() => game.ui3.modal.rows[game.ui3.modal.i].g === 'World' && document.querySelector('.g6 .sc').scrollTop > 0) && (await layout()).length === 0);
  await ev(() => G.tap('B')); check('B closes the menu', !await isOpen() && await ev(() => game.ui._tstage === 'menu'));
  await ev(() => G.off());

  // ------------------------------------------------------------ mouse
  await page.click('[data-g6]'); await page.waitForTimeout(300);
  await page.click('[data-p=low]'); check('clicking a preset selects it', await ev(() => game.gfx.preset === 'low' && game.world.quality === 'low'));
  await page.click('[data-k=cap] [data-d="-1"]'); check('clicking an arrow changes a value', await ev(() => game.gfx.o.cap === 60));
  await page.click('[data-p=medium]'); await page.click('.g6 header [data-x]'); check('mouse closes the menu', !await isOpen());

  // ------------------------------------------------------------ every option
  const res = await ev(() => {
    const X = game.gfx, w = game.world, P = w.post, sh = w.sky.sun.shadow, out = {};
    const grass = () => w.grass.children[1].geometry.instanceCount, trees = () => w.veg.children.reduce((a, m) => a + (m.visible ? m.count : 0), 0);
    const T = {
      scale: [70, () => Math.abs(w.pixelRatio - 0.7) < 0.01 && game.canvas.width === Math.floor(innerWidth * 0.7)],
      dynres: [false, () => !w.dyn.on], target: [45, () => w.dyn.target === 45], cap: [40, () => X.pacer.cap === 40 && w.dyn.goal === 40],
      aa: ['fxaa', () => P.fxaa && P.sceneRT.samples === 0], shadows: ['high', () => sh.mapSize.x === 4096], rays: ['full', () => P.rays], ao: [true, () => P.aoOn],
      bloom: ['off', () => P.bloomLevels === 0 && P.final.uniforms.uBloom.value === 0], reflect: ['full', () => w.water.reflect],
      foliage: [50, b => grass() === Math.floor(b.grass * 0.5)], view: [60, b => w.lodScale === 0.6 && trees() < b.trees],
      particles: [50, () => { const f = game.vfx; f.clear(); f.burst(game.player.pos, 'fire', 100); const n = f.add.n; f.clear(); return n === 50 && game.ambient.rain.geometry.instanceCount === Math.ceil(game.ambient.rain.userData.n / 2); }],
      mons: [6, () => w.monCap === 6 && X.monCull === 6], npcs: [8, () => X.npcCull === 8],
    };
    for (const k in T) {
      X.setPreset('medium'); w.update(0); const b = { grass: grass(), trees: trees() };
      X.set(k, T[k][0]); w.render(); out[k] = X.preset === 'custom' && X.get(k) === T[k][0] && !!T[k][1](b);
    }
    X.setPreset('medium'); X.set('shadows', 'off'); w.render(); out.shadowsOff = sh.intensity === 0 && !sh.autoUpdate;
    X.set('aa', 'msaa2'); w.render(); out.msaa2 = P.sceneRT.samples === 2; X.set('rays', 'lite'); X.set('bloom', 'low'); X.set('reflect', 'half'); w.render(); out.lite = P.lite && P.bloomLite && w.water.reduced;
    // the same options on the light scenery of the Low preset
    X.setPreset('low'); const g0 = grass(), n0 = trees(); X.set('foliage', 90); X.set('view', 90); w.render(); out.lowBase = grass() > g0 && trees() > n0;
    X.set('shadows', 'medium'); out.lowShadow = sh.mapSize.x === 2048 && w.sky.rangeK === 1;
    // and back to the untouched originals
    for (const q of ['high', 'low', 'medium']) { X.setPreset(q); w.render(); out['orig_' + q] = w.cfg === dbg.Q.PRESETS[q] && w.detail === dbg.Q.PRESETS[q].detail && sh.intensity === 1 && sh.autoUpdate && !P.fxaa && P.aoOn === P.rays && !w.monCap && game.vfx.density === 1 && (w.sky.particles ?? 1) === (q === 'low' ? 0.5 : 1) && (w.sky.rangeK ?? 1) === (q === 'low' ? 0.6 : 1); }
    out.restored = grass() === w.grass.children[1].userData.full.g.instanceCount;
    return out;
  });
  check('every option applies and switches to Custom', Object.values(res).every(Boolean), Object.keys(res).filter(k => !res[k]));
  for (const q of ['lowplus', 'mediumplus']) { await ev(q => game.gfx.setPreset(q), q); await shot('g5_' + q, 300); }

  // ------------------------------------------------------------ dynamic resolution
  const dr = await ev(() => {
    const X = game.gfx, w = game.world, D = w.dyn; X.setPreset('high');
    const run = (s, dt, gpu = 0) => { for (let t = 0; t < s; t += dt) D.update(dt, gpu); return w.dynScale; };
    const o = {}; run(3, 1 / 60); D.update(0.2); o.steady = run(1, 1 / 60);
    o.early = run(1.2, 1 / 52); o.low = run(6, 1 / 30); o.back = run(60, 1 / 60);
    D.reset(); run(2, 1 / 60, 8); o.pre = run(1.2, 1 / 60, 16.5);
    X.set('target', 30); X.set('scale', 100); run(2, 1 / 30); o.t30 = run(4, 1 / 30);
    X.set('dynres', false); o.off = run(4, 1 / 20); X.setPreset('medium'); return o;
  });
  check('dynamic resolution ignores steady frames and single hitches', dr.steady === 1, dr);
  check('dynamic resolution reacts within about a second, in small steps', dr.early < 1 && dr.early >= 0.85 && dr.low === 0.65 && dr.back === 1, dr);
  check('GPU load lowers resolution before frames drop', dr.pre < 1);
  check('target FPS and the off switch are honoured', dr.t30 === 1 && dr.off === 1);

  // ------------------------------------------------------------ frame cap
  const caps = await ev(async () => {
    const X = game.gfx, o = {};
    for (const c of [30, 40, 60, 0]) { X.set('cap', c); await new Promise(r => setTimeout(r, 200)); const f = X.frames, t = performance.now(); await new Promise(r => setTimeout(r, 1500)); o[c] = Math.round((X.frames - f) * 1000 / (performance.now() - t)); }
    // the pacer on a 144 Hz display
    const P = new X.pacer.constructor(); for (const c of [30, 40, 60]) { P.cap = c; P.next = P.last = 0; let n = 0; for (let i = 0; i < 1440; i++) if (P.frame(1000 + i * 1000 / 144) >= 0) n++; o['p' + c] = n / 10; }
    X.set('cap', 30); game.manual = true; const f0 = game.world.post.frame; for (let i = 0; i < 5; i++) game.frame(1 / 60); o.manual = game.world.post.frame - f0; dbg.resume(); X.set('cap', 0);
    return o;
  });
  check('frame cap holds 30, 40 and 60 fps', Math.abs(caps[30] - 30) <= 3 && Math.abs(caps[40] - 40) <= 4 && caps[60] <= 63 && caps[0] >= 20 && [30, 40, 60].every(c => Math.abs(caps['p' + c] - c) < 1), caps);
  check('manual game.frame() calls ignore the cap', caps.manual === 5);

  // ------------------------------------------------------------ overlay
  await ev(() => { game.gfx.setPreset('medium'); game.gfx.open(); }); await focus('overlay'); await key('ArrowRight'); await page.waitForTimeout(700);
  check('FPS overlay shows frame rate and frame time', await ev(() => { const e = document.querySelector('.g6-fps'); return e && +e.querySelector('b').textContent > 5 && /\d ms/.test(e.textContent) && !e.querySelector('canvas') && game.gfx.preset === 'medium'; }));
  await key('ArrowRight'); await page.waitForTimeout(500); check('detailed overlay adds a frame-time graph', await page.locator('.g6-fps canvas').isVisible()); await shot('g6_overlay');

  // ------------------------------------------------------------ persistence
  await ev(() => { const X = game.gfx; X.setPreset('lowplus'); X.set('shadows', 'high'); X.set('cap', 60); X.set('mons', 8); });
  await go('/');
  const kept = await ev(() => ({ p: game.gfx.preset, b: game.gfx.base, s: game.world.sky.sun.shadow.mapSize.x, c: game.gfx.pacer.cap, m: game.world.monCap, o: !!document.querySelector('.g6-fps'), q: game.settings.quality, d: !!game.world.detail }));
  check('custom settings persist across reloads', kept.p === 'custom' && kept.b === 'lowplus' && kept.s === 4096 && kept.c === 60 && kept.m === 8 && kept.o && kept.q === 'low' && kept.d, kept);

  // ------------------------------------------------------------ in game
  await ev(() => { game.noLock = true; return game.start('new'); }); await setup(ctx);
  await ev(async () => { await T.run(1); if (game.cine) { game.ui3.onAnyKey?.('Escape'); await T.run(0.5); } dbg.resume(); });
  await shot('g7_hud', 800);
  await key('Tab'); await page.waitForTimeout(300); await page.click('[data-tab=settings]'); await shot('g8_settings', 500);
  check('Settings tab fits with the new entry', await ev(() => document.querySelector('.pk-quitrow').getBoundingClientRect().bottom <= game.ui.mfoot.getBoundingClientRect().top + 2 && document.querySelector('[data-nav="s:gfx"] .g6-chip').textContent === 'Custom'));
  await ev(() => game.ui._focus('s:muted')); await key('ArrowDown', 'ArrowDown'); check('keyboard reaches the entry', await ev(() => game.ui._fid === 's:gfx'));
  await key('Enter'); check('keyboard opens the menu in game', await isOpen()); await shot('g9_ingame', 500);
  await key('ArrowRight'); check('keyboard works in game', await ev(() => game.gfx.preset === 'medium'));
  await key('Escape'); check('Esc returns to Settings, updated', !await isOpen() && await ev(() => game.ui.isOpen && game.ui._set.quality === 'medium' && !!document.querySelector('[data-opt=medium].on')));
  await pad(ev); await ev(() => G.tap('A')); check('controller opens the menu in game', await isOpen());
  await ev(() => G.tap('Left')); check('controller works in game', await ev(() => game.gfx.preset === 'lowplus'));
  await ev(() => G.tap('B')); check('B returns to Settings', !await isOpen() && await ev(() => game.ui.isOpen)); await ev(() => G.off());
  await page.click('[data-opt=low]'); check('the classic row still selects a preset over an in-between one', await ev(() => game.gfx.preset === 'low' && game.world.cfg === dbg.Q.PRESETS.low));

  // reset
  await page.click('[data-nav="s:gfx"]'); await ev(() => { game.gfx.set('cap', 30); game.gfx.set('overlay', 'fps'); }); await focus('reset'); await key('Enter'); await shot('g10_reset', 300);
  const rs = await ev(() => ({ p: game.gfx.preset, r: game.gfx.recommended, c: game.gfx.pacer.cap, o: !!document.querySelector('.g6-fps'), ls: localStorage.getItem('skyreach-gfx') || localStorage.getItem('skyreach-quality') }));
  check('Reset restores the recommended preset and clears saved settings', rs.p === rs.r && !rs.c && !rs.o && !rs.ls, rs);
  await key('Escape', 'Escape');

  // crowd limits
  const crowd = await ev(async () => {
    const g = game, X = g.gfx, w = g.world; g.manual = true; X.setPreset('medium'); await g.x.jump('town'); await T.run(1); dbg.tp(10, 150, 0); dbg.clearNear(100);
    const cs = []; for (let i = 0; i < 10; i++) { const c = dbg.spawn('eevee', 8 + i * 2, 5, (i % 3 - 1) * 3); c.graceT = 99; c.timer = 99; cs.push(c); }
    const A = g.adv, N = A.Npc; for (let i = 0; i < 10; i++) { const n = A.addNpc(new N(A, { id: 'g6n' + i, name: 'V', model: 'kid', at: 'harbor', role: 'folk', lines: [''] }, { p: [4 + i * 1.5, 135 - i, 0] })); await dbg.load(n.key); n.show(); }
    await T.run(0.3); g.target = null;
    const count = () => { let r; const d = w.draw; w.draw = function () { r = [cs.filter(c => c.actor.root.visible).length, A.npcs.filter(n => n.actor?.root.visible).length]; return d.call(this); }; w.render(); delete w.draw; return r; };
    const a = count(); X.set('mons', 4); X.set('npcs', 4); const b = count(); const logic = cs.every(c => c.actor.root.visible);
    X.setPreset('medium'); return { a, b, logic, c: count() };
  });
  check('visible Pokémon and people are limited while drawing', crowd.b[0] <= 4 && crowd.b[0] < crowd.a[0] && crowd.b[1] <= 4 && crowd.b[1] < crowd.a[1] && crowd.logic && crowd.c.join() === crowd.a.join(), crowd);

  // warm-up
  const wm = await ev(async () => {
    const g = game, X = g.gfx, R = g.world.renderer, o = {};
    let M = await dbg.load('zangoose'); o.manual = !M.warm && dbg.MODELS.zangoose === M; const a = new dbg.Actor('zangoose'); a.dispose();
    dbg.resume(); await new Promise(r => setTimeout(r, 100));
    M = await dbg.load('chandelure'); let up = true; M.scene.traverse(q => { if (q.isMesh && q.material.map && !R.properties.get(q.material.map).__webglTexture) up = false; });
    o.warm = !!M.warm && up && dbg.MODELS.chandelure === M; g.world.render(); const n = R.info.programs.length, spare = M.spare;
    const c = dbg.spawn('chandelure', 8, 10); o.rig = !!spare && c.actor.model === spare.root && c.actor.meshes.every(m => R.properties.get(m.material).currentProgram && m.skeleton.boneTexture); const known = new Set(R.info.programs); g.world.render(); o.fresh = R.info.programs.filter(p => !known.has(p)).map(p => p.name + p.cacheKey.slice(0, 8) + p.cacheKey.slice(-30)); o.noNew = !o.fresh.length; g.removeCreature(c);
    o.kept = R.info.programs.length >= n;
    const p = dbg.load('seviper'); g.manual = true; o.released = !!(await p);
    return o;
  });
  check('models are prepared before they appear in live play', wm.warm && wm.rig && wm.noNew && wm.kept, wm);
  check('scripted sessions load models immediately', wm.manual && wm.released, wm);

  // ------------------------------------------------------------ compatibility
  await ev(() => { localStorage.clear(); localStorage.setItem('skyreach-quality', 'low'); }); await go('/');
  check('a legacy saved preset still loads', await ev(() => game.world.quality === 'low' && game.settings.quality === 'low' && game.gfx.preset === 'low' && game.world.detail === dbg.Q.PRESETS.low.detail));
  await ev(() => { game.gfx.setPreset('high'); game.gfx.set('bloom', 'off'); localStorage.setItem('skyreach-quality', 'medium'); }); await go('/');
  check('a legacy preset written later wins over stale custom settings', await ev(() => game.gfx.preset === 'medium' && game.world.quality === 'medium'));
  await go('/?jump=graphics&fixedres=1&quality=low&lock=0'); await page.waitForFunction('window.jumped', null, { timeout: 60000 });
  check('?jump=graphics opens the menu in game', await isOpen() && await ev(() => game.mode === 'play')); await shot('g11_jump', 600);
  const fx = await ev(() => { const w = game.world, q = w.quality; game.playTime = 10; for (let i = 0; i < 200; i++) { w.adapt(0.05); } game.manual = true; game.ui3.nav('back'); for (let i = 0; i < 100; i++) game.frame(0.05);
    const d = w.dynScale; w.setQuality('high'); const h = w.quality === 'high' && game.gfx.preset === 'high' && w.lodScale === 1; w.setQuality('medium'); return { q, d, h, m: w.lodScale === 0.8 && game.gfx.preset === 'medium' }; });
  check('?quality=, ?fixedres=1 and world.setQuality() keep working', fx.q === 'low' && fx.d === 1 && fx.h && fx.m, fx);
  await ev(() => localStorage.clear());
  done();
};
