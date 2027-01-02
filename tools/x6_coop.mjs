// Multi-client co-op test. Runs two (and briefly more) game clients against local rooms,
// or against patch's real rooms with: COOP_URL=http://localhost:5173 node tools/x6_coop.mjs
import fs from 'node:fs';
import { withBrowser, waitReady } from './harness.mjs';
import { suite, setup4, pad } from './x4lib.mjs';

const out = process.argv[2] || 'artifacts/test/x6coop'; fs.mkdirSync(out, { recursive: true });
const { check, done } = suite();
const LIVE = process.env.COOP_URL;

await withBrowser(async ({ page, url, errors, ctx }) => {
  const base = LIVE || url;
  const client = async (p, i, name, q = 'jump=coop&lock=0') => {
    if (p !== page) { p.on('pageerror', e => { errors.push(String(e.stack || e)); console.log('PAGEERROR', e.stack || e); }); p.on('console', m => { if (m.type() === 'error' && !/404|favicon/.test(m.text())) { errors.push(m.text()); console.log('CONSOLE', m.text().slice(0, 500)); } }); }
    await p.goto(`${base}/?${q}&quality=low&fixedres=1&name=${name}${LIVE ? '&test=' + i : ''}`);
    await waitReady(p, errors, 'window.ready || !!window.failed', 150000);
    const ev = (fn, a) => p.evaluate(fn, a);
    if (q.includes('jump')) await p.waitForFunction('window.jumped', null, { timeout: 60000 });
    return { p, ev, shot: async n => { await ev(() => game.world.render()); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/${n}.jpg`, quality: 85 }); } };
  };
  const prep = async c => { await setup4({ page: c.p, ev: c.ev }); await c.ev(async () => { await T.run(1); if (game.ui.isOpen) game.ui.closeMenu(); game.flags.fought = 1; game.coop.retryMs = 300;
    window.peer = () => [...game.coop.peers.values()][0]; window.mons = () => game.party.length + game.box.length;
    window.wild = async (id = 'growlithe', lv = 30) => { await dbg.load(id); const P = game.player.pos; dbg.clearNear(60); const c = game.x.make(id, P.x, P.z - 10, { level: lv, shiny: false, ground: true }); game.startBattle(c); await T.until('!!game.ally'); await T.run(0.5); return c; };
    window.hit = (f = 1) => { const b = game.battle; b.enemy.invuln = 0; b.damage(game.ally, b.enemy, { ...dbg.DATA.MOVES.tackle, type: 'dragon', power: 80 }, f); };
    window.frac = () => game.battle ? game.battle.enemy.mon.hp / game.battle.enemy.mon.maxHp : -1; }); };
  const [A, B] = await Promise.all([client(page, 1, 'Alder'), (LIVE ? ctx.browser().newPage({ viewport: { width: 1280, height: 720 } }) : ctx.newPage()).then(p => client(p, 2, 'Birch'))]);
  await prep(A); await prep(B);
  const all = [A, B];
  // Advance every client together, letting messages cross between them.
  const run = async (s = 0.5) => { for (let t = 0; t < s; t += 0.1) { await Promise.all(all.map(c => c.ev(() => T.run(0.1)))); await A.p.waitForTimeout(LIVE ? 60 : 10); } };
  const until = async (c, expr, s = 15) => { const end = Date.now() + (LIVE ? 12000 : 0); for (let t = 0; t < s || Date.now() < end; t += 0.1) { if (await c.ev(expr)) return true; await run(0.1); } return !!(await c.ev(expr)); };

  check('single-player has no room and no co-op HUD', await A.ev(() => !game.coop.on && document.querySelector('.pk-coop6').hidden));
  // host from the pause menu with the keyboard
  await A.ev(() => { dbg.time(15); dbg.weather('rain'); game.w6.setSeason('autumn'); game.openMenu('map'); });
  await A.p.keyboard.press('KeyR'); await A.p.waitForTimeout(200);
  check('the pause menu has a Co-op tab', await A.ev(() => game.ui._tab === 'coop')); await A.shot('tab-empty');
  await A.p.keyboard.press('ArrowDown'); await A.p.keyboard.press('Enter');
  check('hosting opens a room for four', await until(A, 'game.coop.on && game.coop.isHost && game.coop.room.max === 4'));
  const code = await A.ev(() => game.coop.room.code); await A.ev(() => game.ui.closeMenu());

  // join with a typed code
  check('a wrong code is refused clearly', await B.ev(async () => !(await game.coop.connect('join', 'QQQQQQ')) && /No room/.test(game.coop.status)));
  await B.ev(() => { dbg.tp(-60, 60); game.openMenu('coop'); game.coop.act('join'); }); await B.p.waitForTimeout(100);
  await B.p.keyboard.type(code.toLowerCase()); await B.shot('code'); await B.p.keyboard.press('Enter');
  check('a friend joins by code', await until(B, 'game.coop.on && !game.coop.isHost') && await until(A, 'game.coop.peers.size === 1'));
  await B.ev(() => game.ui.closeMenu());
  check('joiners arrive beside the host', await until(B, 'peer()?.has && game.coop.dist(peer()) < 15 && !game.x.traveling', 20));

  // shared sky
  const sky = c => c.ev(() => ({ t: game.world.sky.time, w: game.world.sky.weather, s: game.w6.season, own: game.flags.season6 }));
  await until(B, '!!game.coop.sky'); await run(0.5); let sa = await sky(A), sb = await sky(B);
  check('time, weather and season are shared', Math.abs(sa.t - sb.t) < 0.3 && sb.w === 'rain' && sb.s === 'autumn' && sb.own < 12, [sa, sb]);
  await A.ev(() => { dbg.time(11); dbg.weather('clear'); }); await run(0.2); await A.ev(() => game.w6.setSeason('winter')); await until(B, 'game.w6.season === "winter"'); await run(0.6); sb = await sky(B);
  check('changes by the host reach guests', Math.abs(sb.t - 11) < 0.3 && sb.w === 'clear' && sb.s === 'winter', sb);
  check('guests cannot change the shared clock', await B.ev(() => { game.setting('timeSkip', 22); return game.world.sky.time < 12; }));

  // presence
  check('each sees the other’s trainer, name and partner', await until(A, 'peer().av?.actor.root.visible && peer().mon && document.querySelector(".pk-tag6")?.textContent.includes(peer().name)') && await until(B, 'peer().av && peer().mon'));
  const tgt = await A.ev(() => { const P = game.player.pos; dbg.tp(P.x + 3, P.z - 4); return [P.x, P.z]; }); await until(B, `Math.hypot(peer().pos.x - ${tgt[0]}, peer().pos.z - ${tgt[1]}) < 0.5`); await run(0.5);
  const pa = await A.ev(() => [game.player.pos.x, game.player.pos.z]), pb = await B.ev(() => [peer().pos.x, peer().pos.z]);
  check('movement is mirrored', Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) < 1, [pa, pb]);
  await A.ev(async () => { await dbg.load('arcanine'); game.player.toggleMount('arcanine'); });
  check('mounts are visible', await until(B, 'peer().av.mountKind === "arcanine" && !peer().mon'));
  await B.ev(() => { const p = peer().pos, P = game.player.pos; game.cam.yaw = Math.atan2(P.x - p.x, P.z - p.z); game.snapCam = true; }); await run(0.5); await B.shot('mount');
  await A.ev(() => game.player.dismount(true)); check('dismounting is mirrored', await until(B, '!peer().av.mount && peer().mon'));

  // emotes and pings through the wheel
  await A.p.keyboard.press('KeyY'); await A.p.waitForTimeout(100);
  check('Y opens the co-op wheel', await A.ev(() => game.ui3.modal?.kind === 'wheel6')); await A.shot('wheel');
  await A.ev(() => { const m = game.ui3.modal; m.i = m.items.findIndex(i => i.v === 'e:wave'); }); await A.p.keyboard.press('Enter');
  check('emotes reach friends', await until(B, 'peer().emote?.e[0] === "wave"')); await run(0.3); await B.shot('emote');
  await A.ev(() => game.coop.ping()); check('pings reach friends', await until(B, 'game.coop.pings.length === 1'));

  // controller
  await pad(B.ev);
  check('holding View on a controller opens the wheel', await B.ev(async () => { await G.hold(0.5, 'Back'); const ok = game.ui3.modal?.kind === 'wheel6'; game.ui3.modal.i = game.ui3.modal.items.findIndex(i => i.v === 'e:cheer'); await G.tap('A'); return ok && !game.ui3.open; }));
  check('controller emotes arrive', await until(A, 'peer().emote?.e[0] === "cheer"'));
  check('tapping View still opens the map', await B.ev(async () => { await G.tap('Back'); const ok = game.ui.isOpen && game.ui._tab === 'map'; game.ui.closeMenu(); G.off(); return ok; }));

  // regroup
  await B.ev(() => dbg.tp(-150, 100)); await run(0.5);
  await A.ev(() => game.coop.callRally()); check('a regroup call arrives', await until(B, '!!game.coop.rally'));
  await B.ev(() => { game.coop.wheel(); }); await B.p.waitForTimeout(50); await B.p.keyboard.press('Enter');
  check('regrouping brings friends together', await until(B, 'game.coop.dist(peer()) < 12 && !game.x.traveling'));

  // wild fight
  const snap = c => c.ev(() => ({ cash: game.adv.s.cash, won: game.battlesWon, n: mons(), log: game.coop.fights.log.length }));
  let a0 = await snap(A), b0 = await snap(B);
  await A.ev(async () => { game.passive = true; await wild('growlithe', 32); }); await B.ev(() => { game.passive = true; });
  check('friends see a wild fight start', await until(B, 'game.coop.fights.open().length === 1 && !!game.coop.fights.open()[0].ghost'));
  await run(0.3); check('a join prompt appears nearby', await B.ev(() => /Join/.test(game.ui.promptTxt.textContent)), await B.ev(() => [game.ui.promptTxt.textContent, game.adv.interactable()?.label, !!game.battle, game.coop.dist(peer())])); await B.shot('join-prompt');
  await B.p.keyboard.press('KeyE');
  check('E joins the fight', await until(B, '!!game.battle?.coop && !!game.ally') && await until(A, 'game.coop.fights.cur.mem.length === 2'));
  await B.ev(() => hit(1.5)); await until(A, 'frac() < 0.99'); await run(0.6);
  let fa = await A.ev('frac()'), fb = await B.ev('frac()');
  check('a helper’s damage counts on both screens', fa < 0.99 && Math.abs(fa - fb) < 0.03, [fa, fb]);
  await A.ev(() => hit(1)); await until(B, `frac() < ${fa - 0.005}`); await run(0.6); const fa2 = await A.ev('frac()'); fb = await B.ev('frac()');
  check('the owner’s damage reaches helpers', fa2 < fa && Math.abs(fa2 - fb) < 0.03, [fa2, fb]); await B.shot('shared-fight');
  await B.ev(() => { for (let i = 0; i < 20; i++) hit(3); });
  check('a shared victory ends both fights', await until(A, '!game.battle') && await until(B, '!game.battle'));
  let a1 = await snap(A), b1 = await snap(B);
  check('both players earn their own rewards', a1.cash > a0.cash && b1.cash > b0.cash && a1.won > a0.won && b1.won > b0.won, [a0, a1, b0, b1]);
  check('both players get their own catch', await until(A, '!!game.coop.fights.prizeTarget()') && await until(B, '!!game.coop.fights.prizeTarget()'));
  for (const c of all) await c.ev(() => { game.forceCatch = true; game.fastCatch = true; });
  await run(0.2); await A.p.keyboard.press('KeyX'); await B.p.keyboard.press('KeyX');
  check('each catch lands in that player’s own team', await until(A, `mons() === ${a0.n + 1}`) && await until(B, `mons() === ${b0.n + 1}`));

  // catching mid-fight, and the owner leaving
  await run(2.5); await B.ev(() => wild('eevee', 30)); await until(A, 'game.coop.fights.open().length === 1');
  await A.ev(() => game.coop.fights.join(game.coop.fights.open()[0])); await until(B, 'game.coop.fights.cur.mem.length === 2'); await run(0.8);
  await A.ev(() => game.tryThrow());
  const D = c => c.ev(() => ({ b: !!game.battle, cur: game.coop.fights.cur && { o: game.coop.fights.cur.owner === game.coop.me, mem: game.coop.fights.cur.mem.length, over: game.coop.fights.cur.over, st: game.battle?.enemy.state, hp: game.battle?.enemy.mon.hp }, pz: game.coop.fights.prizes.length, log: game.coop.fights.log, cap: game.captures.length, inv: game.inv.poke, sel: game.ballSel }));
  const pre = [await D(A), await D(B)];
  check('catching mid-fight wins it for the group', await until(A, '!game.battle') && await until(B, '!game.battle') && await until(B, '!!game.coop.fights.prizeTarget()'), [pre, await D(A), await D(B)]);
  await A.ev(() => wild('eevee', 30)); await until(B, 'game.coop.fights.open().length === 1');
  await B.ev(() => game.coop.fights.join(game.coop.fights.open()[0])); await until(A, 'game.coop.fights.cur.mem.length === 2'); await run(0.8);
  await A.ev(() => game.endBattle('flee'));
  check('when the owner flees a helper takes over', await until(B, 'game.coop.fights.cur?.owner === game.coop.me'));
  await B.ev(() => T.kill()); check('the helper can finish alone', await until(B, '!game.battle') && await until(A, 'game.coop.fights.all.size === 0'));

  // raid
  a0 = await snap(A); b0 = await snap(B);
  await A.ev(async () => { game.godMode = true; const [x, z] = dbg.SITES4[dbg.WORLD4.DENS.valley.site]; dbg.tp(x + 4, z); await game.adv.saga.startRaid('valley', 'zapdos', 35); });
  await B.ev(() => { game.godMode = true; });
  check('raids are shared', await until(B, 'game.coop.fights.open()[0]?.kind === "raid"', 25));
  await B.ev(() => game.coop.fights.join(game.coop.fights.open()[0])); await until(B, '!!game.ally && !!game.battle?.alpha?.raid'); await until(A, 'game.coop.fights.cur.mem.length === 2');
  await run(1); await B.shot('raid'); await B.ev(() => { for (let i = 0; i < 5; i++) hit(5); }); await until(A, 'frac() < 1');
  check('raid damage is shared', await A.ev('frac()') < 1);
  await A.ev(() => T.kill()); await until(A, '!game.battle'); await until(B, '!game.battle'); await run(0.5);
  a1 = await snap(A); b1 = await snap(B);
  check('raid helpers get rewards and their own catch', a1.n === a0.n + 1 && b1.n === b0.n + 1 && b1.cash > b0.cash && await B.ev(() => !!game.dex.zapdos?.caught && !game.x.alphas.some(a => a.coop)), [b0, b1]);

  // giant invasion
  a0 = await snap(A); b0 = await snap(B);
  await A.ev(async () => { dbg.tp(10, 150); const I = game.adv.saga.startInvasion('snorlax'); await dbg.load(I.id); await T.until(() => I.c, 5); dbg.tp(I.c.pos.x + 8, I.c.pos.z); });
  check('giant invasions are shared', await until(B, 'game.coop.fights.open()[0]?.kind === "giant"', 20));
  await B.ev(() => game.coop.fights.join(game.coop.fights.open()[0])); await until(B, '!!game.ally && game.battle?.enemy.giant'); await until(A, 'game.coop.fights.cur.mem.length === 2');
  await B.ev(() => { for (let i = 0; i < 40; i++) hit(10); }); await until(A, '!game.battle'); await until(B, '!game.battle');
  a1 = await snap(A); b1 = await snap(B);
  check('invasion helpers get rewards and their own catch', a1.n === a0.n + 1 && b1.n === b0.n + 1 && b1.cash > b0.cash && await B.ev(() => game.adv.s.ev.giant === 1), [b0, b1]);

  // boss: the helper is earlier in the story and visits a sealed region
  await B.ev(() => { const s = game.adv.s; delete s.free; s.ch = 0; s.open = {}; s.bosses = {}; game.adv.buildWalls(); });
  b0 = await snap(B);
  await A.ev(async () => { const X = game.x, Bo = X.alphas.find(a => !a.x4 && dbg.X.ALPHAS[a.id]); window.bossId = Bo.id; await dbg.load(Bo.id); dbg.tp(Bo.x + 12, Bo.z); if (!Bo.c) X.spawnAlpha(Bo); X.startAlpha(Bo); });
  const bossId = await A.ev('bossId');
  check('boss fights are shared', await until(B, 'game.coop.fights.open()[0]?.kind === "boss"', 25));
  await B.ev(() => game.coop.fights.join(game.coop.fights.open()[0])); await until(B, '!!game.ally && !!game.battle?.big'); await until(A, 'game.coop.fights.cur.mem.length === 2');
  await run(1); await B.shot('boss');
  await A.ev(() => T.kill()); await until(A, '!game.battle'); await until(B, '!game.battle'); await run(1);
  b1 = await snap(B); const st = await B.ev(id => ({ ch: game.adv.s.ch, bosses: Object.keys(game.adv.s.bosses).length, got: !!game.dex[id]?.caught, visit: !!game.adv.visit6, save: game.coop.savePos() }), bossId);
  check('boss helpers get rewards and a catch without skipping their story', b1.cash > b0.cash && st.got && st.ch === 0 && st.bosses === 0, [b0, b1, st]);
  check('visiting a sealed region never saves you inside it', !st.visit || !!st.save, st);

  // Rayquaza as a guest copy
  await A.ev(async () => { await dbg.load('rayquaza'); if (!game.boss) game.spawnBoss(); dbg.tp(dbg.L.summit.x + 20, dbg.L.summit.z); game.boss.alt = 2; game.boss.pos.set(dbg.L.summit.x, 0, dbg.L.summit.z); game.startBattle(game.boss); });
  await until(B, 'game.coop.fights.open().length === 1'); await B.ev(() => game.coop.fights.join(game.coop.fights.open()[0]));
  check('helpers can join the Rayquaza fight', await until(B, '!!game.ally && game.battle?.enemy.id === "rayquaza"')); await run(2); await B.shot('rayquaza');
  await B.ev(() => game.endBattle('flee')); await A.ev(() => game.endBattle('flee')); await run(0.5);
  check('leaving a boss fight cleans up', await B.ev(() => !game.x.alphas.some(a => a.coop) && !game.creatures.some(c => c.alpha?.coop)));

  // disconnects
  await B.ev(() => { game.adv.s.free = 1; game.adv.visit6 = null; game.coop.home = null; });
  if (!LIVE) {
    await B.ev(() => { game.coop.retryMs = 2500; game.coop.room.cut(); });
    check('a dropped connection falls back to solo', await B.ev(() => !game.coop.on && game.coop.peers.size === 0 && game.w6.shared === null && game.mode === 'play'));
    check('and reconnects by itself', await until(B, 'game.coop.on && game.coop.peers.size === 1', 60) && await until(A, 'game.coop.peers.size === 1 && peer().has'));
  }
  await A.ev(() => game.coop.leave());
  check('when the host leaves, the next player hosts', await until(B, 'game.coop.isHost && game.coop.peers.size === 0 && game.w6.shared === null'));
  check('the leaver is back in solo play', await A.ev(() => !game.coop.on && document.querySelector('.pk-coop6').hidden && !game.coop.fights.all.size));
  check('players can rejoin', await A.ev(c => game.coop.connect('join', c), code) && await until(A, 'peer()?.has'));
  await A.ev(() => game.coop.leave()); await B.ev(() => game.coop.leave());

  // quick match
  await A.ev(() => game.coop.connect('quick')); await B.ev(() => game.coop.connect('quick'));
  check('quick match pairs players', await until(A, 'game.coop.peers.size === 1') && (await A.ev(() => game.coop.room.code)) === (await B.ev(() => game.coop.room.code)));

  if (!LIVE) {
    // Fill the room with lightweight clients that speak the same protocol.
    const C = await B.ev(async () => { const res = []; const keep = sessionStorage.getItem('skyreach-rooms-id'), keepR = sessionStorage.getItem('skyreach-rooms'); const nets = [];
      for (let i = 0; i < 3; i++) { sessionStorage.removeItem('skyreach-rooms-id'); const n = dbg.NET.localRooms('Bot' + i); try { await n.join(game.coop.room.code); nets.push(n); res.push('ok'); } catch (e) { res.push(e.code); } }
      await new Promise(r => setTimeout(r, 200)); res.push(game.coop.peers.size); for (const n of nets) n.room.leave(); sessionStorage.setItem('skyreach-rooms-id', keep); sessionStorage.setItem('skyreach-rooms', keepR); return res; });
    check('rooms hold four players and turn away a fifth', C.join() === 'ok,ok,room_full,3', C);
  }
  await A.ev(() => game.coop.leave()); await B.ev(() => game.coop.leave());

  // title screen
  await B.p.close(); all.pop();
  await A.ev(() => { game.manual = false; game.last = performance.now(); game.storyMode = true; return game.quit(); });
  await A.p.waitForTimeout(600); await A.p.keyboard.press('Enter'); await A.p.waitForTimeout(300);
  check('the title screen offers co-op', await A.ev(() => game.ui._titems.some(t => t.id === 'coop'))); await A.shot('title');
  await A.ev(() => { game.ui._ti = game.ui._titems.findIndex(t => t.id === 'coop'); game.ui._titleFocus(); }); await A.p.keyboard.press('Enter'); await A.p.waitForTimeout(300);
  check('the title co-op menu lists quick match, host and join', await A.ev(() => { const t = game.ui3.layer.textContent; return /Quick match/.test(t) && /Host a room/.test(t) && /Join a friend/.test(t); })); await A.shot('lobby');
  await A.p.keyboard.press('ArrowDown'); await A.p.keyboard.press('Enter');
  await A.p.waitForFunction('game.ui3.modal?.kind === "setup" || game.mode === "play"', null, { timeout: 20000 }).catch(() => {});
  if (await A.ev(() => game.ui3.modal?.kind === 'setup')) { await A.p.waitForTimeout(200); await A.p.keyboard.press('Enter'); }
  const ok = await A.p.waitForFunction('game.mode === "play" && game.coop.on && game.coop.began', null, { timeout: 30000 }).then(() => true, () => false);
  check('hosting from the title starts the game in a room', ok, ok ? '' : await A.ev(() => [game.mode, game.coop.on, game.coop.began, game.coop.status, game.ui3.modal?.kind, game.ui._tstage, game.x4on]));
  await A.ev(() => game.quit()); check('quitting to the title leaves the room', await A.ev(() => !game.coop.on));
  check('no page errors', !errors.filter(e => !/GPU stall|WebGL|AudioContext/i.test(e)).length, errors.slice(0, 4));
}, { width: 1280, height: 720 });
done();
