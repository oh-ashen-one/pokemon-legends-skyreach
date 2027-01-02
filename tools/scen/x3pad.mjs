// Controller support across the title, world, mounts, combat, dialogue and every menu.
import { suite, setup } from '../x3lib.mjs';
export const query = '';
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite();
  check('title screen carries the fan-game disclaimer', /fan game/i.test(await page.locator('.pk-tfoot').textContent()) && await page.locator('.pk-tfoot').isVisible());
  check('a graphics preset was chosen automatically', await ev(() => ['high', 'medium', 'low'].includes(game.settings.quality) && game.world.quality === game.settings.quality), await ev(() => game.settings.quality));
  await ev(() => { const B = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right'];
    const f = game.pad.fake = { id: 'Xbox 360 Controller (STANDARD GAMEPAD)', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.G = { set(b, on) { f.buttons[B.indexOf(b)] = { pressed: on, value: on ? 1 : 0 }; },
      async hold(s, ...bs) { bs.forEach(b => G.set(b, true)); for (let t = 0; t < s; t += 0.05) { game.pad.poll(0.05); if (game.manual && !game.ui.isOpen && !game.ui3.blocking) game.step(0.05); await new Promise(r => setTimeout(r, 0)); } bs.forEach(b => G.set(b, false)); game.pad.poll(0.05); },
      async tap(...bs) { for (const b of bs) { game.pad.poll(0.05); G.set(b, true); game.pad.poll(0.05); G.set(b, false); game.pad.poll(0.05); await new Promise(r => setTimeout(r, 20)); } },
      stick(x, y, i = 0) { f.axes[i] = x; f.axes[i + 1] = y; } }; });
  await page.waitForTimeout(500);
  await ev(() => G.tap('A')); check('controller wakes the title menu', await ev(() => game.ui._tstage === 'menu' && dbg.IN.INPUT.pad));
  await ev(() => G.tap('Down', 'Down', 'A')); check('controller help lists controller buttons', await ev(() => game.ui._tstage === 'help' && game.ui.thelp.querySelectorAll('kbd.pad').length > 20)); await shot('pad_help', 500);
  await ev(() => G.tap('B', 'Up', 'Up', 'A')); await ev(() => G.tap('A')); await setup(ctx);
  check('controller skips the opening cutscene', await ev(async () => { const had = !!game.cine; await T.run(1.2); await G.tap('B'); await T.run(0.2); return had && !game.cine && !game.adv.busy; }));
  check('controller starts a new game', await ev(() => game.story));
  await ev(() => { dbg.freeze(); dbg.weather('clear'); dbg.time(10); game.ui3.learn = async () => -1; });
  const mv = await ev(async () => { const P = game.player, z = P.pos.z, y = game.cam.yaw; G.stick(0, -1); await G.hold(1); G.stick(0, 0); G.stick(1, 0, 2); await G.hold(0.5); G.stick(0, 0, 2); await G.tap('X'); const c = P.crouch; await G.tap('X'); await G.tap('B'); return { moved: z - P.pos.z, turned: Math.abs(game.cam.yaw - y), c, jump: !P.onGround, hints: game.ui.hints.querySelectorAll('kbd.pad').length, tip: game.ui3.tip.querySelectorAll('kbd.pad').length }; });
  check('sticks move and look; buttons crouch and jump', mv.moved > 3 && mv.turned > 0.3 && mv.c && mv.jump, mv);
  check('HUD prompts switch to controller glyphs', mv.hints >= 4 && mv.tip >= 3);
  await ev(async () => { await T.near('prof'); dbg.advance(0.05); }); await shot('pad_hud', 500);
  check('interaction prompt uses a controller glyph', await ev(() => game.ui.promptKey.classList.contains('pad')));
  await ev(async () => { game.ui3.fast = true; await G.tap('A'); for (let i = 0; i < 20 && game.ui3.open; i++) { if (game.ui3.modal.choices?.some(c => c.v === "squirtle")) await G.tap('Down', 'Down'); await G.tap('A'); } await T.run(0.3); });
  check('dialogue and choices work on a controller', await ev(() => game.party[1]?.id === 'squirtle' && !game.ui3.open));
  const cap = await ev(async () => { dbg.tp(10, 170); dbg.clearNear(80); const c = dbg.spawn('bulbasaur', 12, 8); c.timer = 99; c.graceT = 99; await T.run(0.5); G.set('LT', true); await G.hold(0.5); const aim = game.player.aiming; game.forceCatch = true; await G.tap('RT'); G.set('LT', false); await T.until('game.party.length===3', 10); game.forceCatch = undefined; await T.run(3); return { aim, n: game.party.length }; });
  check('aiming and throwing work on triggers', cap.aim && cap.n === 3, cap);
  // menus
  const tabs = await ev(async () => { await G.tap('Start'); const seen = [game.ui._tab]; for (let i = 0; i < 7; i++) { await G.tap('RB'); seen.push(game.ui._tab); await G.tap('Down', 'Right'); } await G.tap('LB'); return seen; });
  check('every menu tab is reachable', new Set(tabs).size === 8, tabs);
  const menu = await ev(async () => { const u = game.ui; u._setTab('party'); await G.tap('Right'); await G.tap('A'); const act = u._fid; await G.tap('A'); const lead = game.lead;
    u._setTab('dex'); await G.tap('Y'); const filt = game.ui3.open; await G.tap('A'); await G.tap('Down', 'A'); const f = u._f.dex.st;
    u._setTab('settings'); await G.tap('Down'); const q0 = game.settings.quality; await G.tap('Right'); const q1 = game.settings.quality; await G.tap('Left');
    u._setTab('journal'); await G.tap('Down', 'A'); const tr = game.x.s.track; await G.tap('A');
    game.party[0].hp = 10; u._setTab('bag'); u._focus('b:3'); await G.tap('A', 'A'); const healed = game.party[0].hp > 10; if (u._mode) await G.tap('B');
    u._setTab('party'); return { act, lead, filt, f, q: q0 !== q1, tr, healed }; });
  await shot('pad_menu', 500);
  check('party, filters, settings, journal and bag respond to the controller', menu.act?.startsWith('act:') && menu.lead === 1 && menu.filt && menu.f === 'caught' && menu.q && menu.tr && menu.healed, menu);
  await ev(() => G.tap('B')); if (await ev(() => game.ui.isOpen)) await ev(() => G.tap('B'));
  check('B closes menus and Back opens the map', await ev(async () => { const c = !game.ui.isOpen; await G.tap('Back'); const m = game.ui._tab === 'map' && game.ui.isOpen; await G.tap('Start'); return c && m && !game.ui.isOpen; }));
  // mounts
  const mt = await ev(async () => { Object.assign(game.adv.s.mounts, { arcanine: 1, corviknight: 1, luxray: 1 }); await dbg.loadAll(['arcanine', 'corviknight', 'luxray']); dbg.tp(10, 150); dbg.clearNear(100); await T.run(0.3); const P = game.player;
    await G.tap('Down'); const cyc = game.x.mountFor('land'); await G.tap('A'); const ride = P.mountKind; const z = P.pos.z; G.stick(0, -1); await G.hold(1.5, 'RB'); const fast = P.speedNow; G.stick(0, 0); await G.tap('A'); const off = !P.mount;
    await G.tap('Y'); await G.hold(1.5); const fly = P.mountFly, y0 = P.pos.y; await G.hold(1, 'A'); const up = P.pos.y - y0; await G.hold(0.8, 'LT'); const dn = y0 + up - P.pos.y; G.stick(0, -1); await G.hold(1.5, 'RT'); const boost = P.speedNow; G.stick(0, 0); await G.tap('B'); await G.hold(5); return { cyc, ride, fast, off, fly, up, dn, boost, landed: !P.mount }; });
  check('riding works on a controller', mt.cyc === 'luxray' && mt.ride === 'luxray' && mt.fast > 18 && mt.off, mt);
  check('flying, climbing, descending, boosting and landing work on a controller', mt.fly && mt.up > 5 && mt.dn > 3 && mt.boost > 25 && mt.landed);
  // combat
  // Exercise all four buttons with an eligible four-move partner.
  await ev(() => { const m = game.party[game.lead]; m.level = 45; dbg.DATA.refreshStats(m); m.moves = dbg.DATA.movesAt(m.id, m.level); });
  const cb = await ev(async () => { dbg.tp(10, 150); dbg.clearNear(100); game.healAll(); game.passive = true; game.damageHook = (a, d, v) => Math.min(v, 3); const e = dbg.spawn('snorlax', 8, 10); e.state = 'idle'; game.startBattle(e); await T.run(1.5); const used = []; const o = game.onMoveUsed; game.onMoveUsed = (c, m) => { if (c.side === 'ally') used.push(m.id); o.call(game, c, m); };
    for (const b of ['X', 'Y', 'B', 'A']) { game.ally.busy = 0; await G.tap(b); await T.run(2); } game.onMoveUsed = o;
    await G.tap('RB'); const dodge = game.ally.dodgeCd > 0; game.bond = 1; await G.tap('LB'); const tu = !!game.battle.cx.duo; await T.run(3);
    game.ally.mon.hp = 5; await G.tap('Left'); const heal = game.ally.mon.hp > 5; const l = game.lead; await G.tap('Right'); await T.run(1); const sw = game.lead !== l; await G.tap('R3'); const lock = !game.cam.lock; await G.tap('R3'); dbg.advance(0.05);
    return { used: used.length, dodge, tu, heal, sw, lock, glyph: document.querySelector('.pk-move .mk b').textContent }; });
  await shot('pad_battle', 600);
  check('all combat actions work on a controller', cb.used === 4 && cb.dodge && cb.tu && cb.heal && cb.sw && cb.lock && cb.glyph === 'X', cb);
  check('forced switching and running away work', await ev(async () => { game.damageHook = null; game.ally.mon.hp = 0; game.battle.faint(game.ally); await T.until('game.ui.isOpen', 5); await G.tap('A'); await T.run(1); const ok = !!game.ally && !game.ui.isOpen; await G.tap('Down'); return ok && !game.battle; }));
  check('shops and evolution cancel work on a controller', await ev(async () => { game.passive = false; game.adv.s.cash = 1000; game.adv.openShop(null); await G.tap('A'); const bought = game.adv.s.cash === 900; await G.tap('RB'); const tab = game.ui3.modal.t; await G.tap('B');
    game.healAll(); game.inv.st_thunder = 1; await dbg.load('raichu'); game.growth.queue = []; game.x.useItem('st_thunder', 0); await T.until('!!game.cine'); await T.run(1); await G.tap('B'); await T.until('!game.growth.busy', 5); return bought && tab === 1 && game.party[0].id === 'pikachu'; }));
  await page.keyboard.press('ShiftLeft');
  check('keyboard input restores keyboard prompts', await ev(() => !dbg.IN.INPUT.pad && !game.ui.hints.querySelector('kbd.pad')));
  done();
};
