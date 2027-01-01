// A scripted playthrough that drives the game through its normal controls.
export function* script(B) {
  const { g, P, ui, sky, L, wait, until } = B;
  const sp = (id, d, side, lvl, o) => B.spawn(id, ...B.ahead(d, side), lvl, o);
  const dexI = id => 'd:' + B.DEX_ORDER.indexOf(id);
  const mv = function* (i, t) { B.use(i); yield wait(t); };
  const tap = function* (k, t = 0.5) { B.key(k); yield wait(t); };
  const foc = function* (id, t = 0.6) { B.focus(id); yield wait(t); };
  const catchIt = function* (c, hold = 2.2, brisk = true) { B.brisk = brisk; B.throwAt(c, true, true); yield wait(0.5); B.aim(false); yield until(B.caught, 12, 'catch ' + c.id); yield wait(hold); };
  const finish = function* (i, hold = 1.6) { B.kill(); B.use(i); yield until(() => !g.battle || g.battle.over, 4, 'ko'); if (g.battle && !g.battle.over) { g.battle.enemy.mon.hp = 0; g.battle.faint(g.battle.enemy); } yield until(() => !g.battle, 6, 'finish'); yield wait(hold); };
  const engage = (c, amb) => { if (!g.battle) B.fight(c, amb); g.passive = true; B.anchor = c.pos.clone(); };
  const run = function* (x, z, max, o) { B.go(x, z, o); yield until(B.arrived, max); B.stop(); };
  const runFor = function* (x, z, t, o) { B.go(x, z, o); yield wait(t); B.stop(); };

  // ---------- Title ----------
  B.mark('Title screen');
  yield wait(2.2); yield* tap('Enter', 0.8); yield* tap('Enter', 0.2);
  yield until(() => g.mode === 'play', 3, 'start');
  sky.speed = 0; sky.auto = false; g.timers = []; g.flags.noticed = 1; g.flags.fought = 1; g.flags.rode = 1; g.flags.clipped = 1;

  // ---------- Explore ----------
  B.mark('Exploring');
  dbg.clearNear(70); B.clearR = 60; B.mine = new Set();
  yield wait(1.2);
  B.cap('Head out from Base Camp with Pikachu');
  yield* runFor(0, 190, 2.0);
  B.go(-8, 150, { sprint: true }); yield wait(1.0); B.key('Space'); yield wait(1.3); B.stop();

  // ---------- Sneak & catch ----------
  B.mark('Sneaking and catching');
  B.cut(36, 131, B.yawTo(36, 131, 42, 107), { time: 9.5 });
  let c = B.spawn('eevee', 42, 107, 10, { yaw: 2.2, hold: true, calm: false });
  B.key('KeyC'); B.cap('Crouch in tall grass to stay hidden');
  yield* runFor(39, 121, 2.0);
  B.track(c, 6); B.aim(true); yield wait(0.7);
  B.cap('Sneak attacks raise your catch chance', 2.2);
  yield wait(0.6); yield* tap('KeyG', 0.8);
  yield* catchIt(c, 2.3, false);

  // ---------- Wild behaviour ----------
  B.mark('Wild behaviour');
  B.cut(-30, 180, B.yawTo(-30, 180, -36, 160), { time: 10 });
  const pk = sp('pikachu', 15, 4, 11, { calm: false }); const bb = sp('bulbasaur', 11, -4, 10, { hold: true });
  bb.play('eat'); bb.setState('act', 99);
  pk.goal.set(...(([x, z]) => [x, 0, z])(B.ahead(13, -1))); pk.moveSpeed = 7; pk.setState('move', 5);
  B.cap('Wild Pikachu scurry around, and flee if spotted', 4);
  B.go(...B.ahead(8), { sprint: true }); yield wait(1.0); B.stop();
  if (!pk.aware) pk.notice(); B.track(pk, 3); yield wait(2.0);

  // ---------- First battle ----------
  B.mark('Real-time battle');
  B.cut(8, 165, 0.1, { time: 10.5 });
  c = sp('squirtle', 11, 0, 12, { hold: true });
  B.track(c, 5); yield wait(0.6); B.free(); B.fight(c); B.floor(0.3, 0.55);
  yield wait(1.3); B.cap('Real-time battles in the open world');
  yield* mv(0, 1.9);
  B.euse(0); yield wait(0.55); B.cap('Dodge incoming attacks', 2); B.dodge('KeyA'); yield wait(1.3);
  yield* mv(2, 1.3);
  yield* mv(1, 1.0);
  B.cap('Weaken it, then throw a ball', 2.2); B.aim(true); yield wait(0.8);
  yield* catchIt(c, 2.0);

  // ---------- Menus ----------
  B.mark('Party, Pokédex, Bag and Map');
  B.see('bulbasaur', 'snorlax', 'magikarp');
  g.party[0].hp = Math.round(g.party[0].maxHp * 0.35); g.party[1].hp = Math.round(g.party[1].maxHp * 0.7);
  yield* tap('Tab', 0.3); B.cap('Your party', 2.5); yield wait(1.0);
  yield* foc('p:1', 0.9); yield* foc('p:2', 0.9);
  yield* tap('KeyR', 0.2); B.cap('The Pokédex fills in as you explore', 3);
  yield* foc(dexI('squirtle'), 1.3); yield* tap('KeyC', 1.0); yield* foc(dexI('bulbasaur'), 1.0); yield* foc(dexI('eevee'), 0.9);
  yield* tap('KeyR', 0.2); B.cap('Browse the Bag and use items', 3); yield wait(0.9);
  yield* foc('b:1', 0.7); yield* foc('b:2', 0.7); yield* foc('b:3', 0.8);
  yield* tap('Enter', 0.8); yield* foc('p:0', 0.3); yield* tap('Enter', 1.0); yield* tap('Escape', 0.3);
  yield* tap('KeyR', 0.2); B.cap('Map of the region', 2.5); yield wait(0.8);
  yield* foc('m:1', 0.9); yield* foc('m:2', 0.9);
  yield* tap('Tab', 0.4);

  // ---------- Arcanine ----------
  B.mark('Riding Arcanine');
  B.cut(-12, 128, B.yawTo(-12, 128, -90, 140), { time: 11.5 });
  yield wait(0.3); B.key('KeyE'); B.cap('Ride Arcanine across the land'); yield wait(0.9);
  B.go(-90, 140, { sprint: true }); yield wait(2.4); B.key('Space'); yield wait(1.2); B.go(-150, 150, { sprint: true, k: 2 }); yield wait(1.8); B.stop();

  // ---------- Snorlax ----------
  B.mark('Sleeping Snorlax');
  B.cut(-131, 157, B.yawTo(-131, 157, -140, 166), { time: 12, pitch: 0.2 }); B.noBanner = true;
  c = B.spawn('snorlax', -140, 166, 20, { yaw: 2.6, calm: false }); c.fxT = 0; c.wake = () => {};
  B.cap('Snorlax naps by the forest edge', 2.6); B.track(c, 3, -0.25);
  yield* runFor(-133.5, 159.5, 0.8); B.track(c, 3, -0.4); yield wait(1.6);
  B.cap('Sprinting too close wakes it up', 2.4);
  B.go(-138, 164, { sprint: true }); yield wait(0.45); B.stop(); c.once('wake', { dur: 1.2 }); c.aware = true; c.setState('act', 99); c.play('battle'); g.audio.cry('snorlax'); B.track(c, 4, -0.5); yield wait(1.8);

  // ---------- Forest & Lucario ----------
  B.mark('Whisperwood and Lucario');
  B.cut(-252, 55, B.yawTo(-252, 55, -285, 5), { time: 9, clear: 60 });
  B.cap('God rays through Whisperwood forest', 2.6);
  yield* runFor(-285, 5, 2.6);
  B.cut(-308, -20, 4.712, { time: 11 });
  B.lead('squirtle');
  c = B.spawn('lucario', -297, -20, 18, { hold: true, yaw: -1.2 });
  B.cap('Lucario trains alone in the ruins', 2.4);
  c.once('attack', { dur: 1.0 }); yield wait(0.9); c.once('attack2', { dur: 1.0 }); yield wait(0.8);
  c.notice(); yield wait(1.0);
  engage(c, true); B.floor(0.25, 0.5);
  yield wait(1.0); yield* mv(2, 1.8);
  B.euse(0); yield wait(0.6); B.dodge('KeyD'); yield wait(0.9);
  B.cap('Switch partners mid-battle', 2); B.key('KeyR'); yield wait(0.9);
  yield* finish(3, 1.2);

  // ---------- Lake ----------
  B.mark('Mirror Lake');
  B.cut(126, 160, B.yawTo(126, 160, 200, 150), { time: 13 });
  B.lead('pikachu');
  c = sp('psyduck', 6, -2, 12, { hold: true }); c.once('fidget');
  B.cap('Psyduck wanders the shore in a daze', 2.2); B.track(c, 4, -0.35); g.cam.zoom = 0.8; yield wait(2.0); g.cam.zoom = 1;
  B.go(150, 158); B.cap('Wade in and Lapras carries you', 2.6); yield until(() => P.mountKind === 'lapras', 4, 'lapras'); B.stop();
  const karps = [[165, 150], [170, 160], [176, 148], [182, 158]].map(([x, z]) => B.spawn('magikarp', x, z, 8));
  karps.forEach((k, i) => k.timer = 0.3 + i * 0.4);
  const lap = B.spawn('lapras', 200, 140, 20, { yaw: -2.2 }); lap.goal.set(185, 0, 165); lap.moveSpeed = 2.5; lap.setState('move', 20);
  B.go(200, 150, { k: 2 }); yield wait(1.0); B.cap('Magikarp splash all over Mirror Lake', 2.5); karps.forEach((k, i) => { if (!k.leap) k.timer = i * 0.3; }); yield wait(2.2); B.stop();
  B.track(lap, 3); lap.once('roar'); g.audio.cry('lapras'); yield wait(1.3);

  // ---------- Magikarp quirk ----------
  B.mark('Magikarp uses Splash');
  B.cut(14, 150, -0.2, { time: 14 });
  B.give('magikarp', 12); B.lead('magikarp');
  c = sp('bulbasaur', 10, 0, 12, { hold: true });
  B.fight(c); B.floor(0.5, 0.5); yield wait(1.1);
  B.cap('Yes, Magikarp can use Splash', 2.6); yield* mv(0, 2.4);
  B.key('KeyQ'); yield wait(1.3);

  // ---------- Foothills ----------
  B.mark('Ember Foothills');
  B.cut(30, -62, B.yawTo(30, -62, 80, -110), { time: 15 });
  B.team([['pikachu', 18], ['squirtle', 18], ['eevee', 16], ['bulbasaur', 17], ['lucario', 19]], 2);
  c = sp('charmander', 13, 0, 16, { hold: true, calm: false });
  B.cap('Bold Pokémon charge when they spot you', 2.6);
  B.go(c.pos.x, c.pos.z); yield wait(0.5); if (!c.aware) c.notice(); B.stop(); B.track(c, 4);
  yield until(() => g.battle, 4, 'ambush'); engage(c, true); B.free(); B.floor(0.3, 0.5);
  yield wait(0.9);
  B.throwAt(c, false); B.hooks.push(() => { if (g.lastCapture) g.lastCapture.shakes = 1; }); B.cap('Sometimes they break free', 3); yield until(B.broke, 8, 'break'); B.hooks = []; yield wait(0.8);
  g.ally.mon.hp = Math.round(g.ally.mon.maxHp * 0.15); yield wait(0.3);
  g.damageHook = (att, def, d) => def.side === 'ally' ? def.mon.hp : 0; B.euse(1);
  yield until(() => g.ally.mon.hp <= 0, 2.5); if (g.ally.mon.hp > 0) { g.ally.mon.hp = 0; g.battle.faint(g.ally); }
  yield until(() => ui.isOpen, 6, 'faint'); B.floor(0.2, 0.6);
  B.cap('When a partner faints, pick the next one', 2.2); yield wait(1.0); yield* foc('p:1', 0.7); yield* tap('Enter', 1.0);
  yield* finish(2, 1.2);

  // ---------- Charizard ----------
  B.mark('Charizard overhead');
  B.cut(50, -85, B.yawTo(50, -85, 80, -110), { time: 16, clear: 120 }); B.noBanner = true;
  B.lead('lucario');
  c = B.spawn('charizard', ...B.ahead(24, 0), 26, { grounded: false });
  { const [x, z] = B.ahead(22, -14); c.pos.x = x; c.pos.z = z; c.alt = 7; c.sync(0); const [tx, tz] = B.ahead(16, 8);
    c.script = (c, dt) => { c.moveTo(tx, tz, 9, dt, 3); c.play('walk'); c.sync(dt); }; c.yaw = Math.atan2(tx - x, tz - z); }
  g.audio.cry('charizard'); B.cap('Charizard soars over the Ember Foothills', 2.6); B.track(c, 2.5); B.pitch = -0.38; g.cam.pitch = -0.3; yield wait(2.4);
  c.script = null; c.notice(); yield wait(0.5); B.free(); engage(c, true); B.floor(0.3, 0.5);
  yield wait(1.0); B.euse(0); yield wait(0.6); B.dodge('KeyA'); yield wait(1.3);
  yield* mv(0, 1.3);

  // ---------- Weather ----------
  B.mark('Weather');
  B.cut(0, 185, 0.05, { time: 15, weather: 'storm' });
  B.cap('Dynamic weather rolls in', 2.6); sky.boltT = 1.0;
  yield* runFor(-5, 150, 3.0);

  // ---------- Night ----------
  B.mark('Night and Gengar');
  B.cut(-228, 98, B.yawTo(-228, 98, -250, 62), { time: 17.9 }); B.noBanner = true;
  B.team([['pikachu', 24], ['charizard', 26], ['lapras', 24], ['lucario', 24], ['snorlax', 24], ['arcanine', 24], ['eevee', 16], ['squirtle', 18], ['magikarp', 12]], 0);
  yield wait(0.6); B.cap('Skip ahead to nightfall', 2.2); yield* tap('KeyT', 1.6);
  c = sp('gengar', 12, 0, 22, { hold: true }); c.actor.u.uFade.value = 0; g.vfx.fx(0.8, t => { c.actor.u.uFade.value = t; });
  g.audio.cry('gengar'); B.cap('Gengar only appears after dark', 2.6); c.once('fidget'); yield wait(1.8);
  B.fight(c); B.floor(0.25, 0.5); yield wait(1.1);
  B.euse(0); yield wait(1.3); yield* mv(0, 1.8);
  g.setBall('ultra'); B.aim(true); yield wait(0.6); yield* catchIt(c, 1.8);

  // ---------- Full party ----------
  B.mark('Full party and Box');
  yield* tap('Tab', 0.3); B.cap('A full party of six, with extras in the Box', 3); yield wait(1.0);
  yield* foc('p:2', 0.8); yield* foc('x:3', 1.0); yield* tap('Tab', 0.3);

  // ---------- Heal ----------
  B.mark('Healing at camp');
  B.cut(-9, 246, B.yawTo(-9, 246, -14.5, 249.5), { time: 7.2 }); B.noBanner = true;
  for (const m of g.party) m.hp = Math.round(m.maxHp * 0.4);
  yield* run(-12, 248, 1.2); B.cap('Rest at Base Camp to heal and restock', 2.4); yield wait(0.5); B.key('KeyE'); yield wait(2.0);

  // ---------- Ascent ----------
  B.mark('Skyreach Ascent');
  const A = B.ascentPath;
  B.cut(A[62][0], A[62][1], B.yawTo(A[62][0], A[62][1], A[70][0], A[70][1]), { time: 10 });
  B.lead('pikachu');
  c = sp('garchomp', 12, 0, 28, { hold: true });
  B.fight(c); B.floor(0.3, 0.5); yield wait(1.1);
  B.cap('Electric moves do nothing to Garchomp', 2.6); yield* mv(0, 2.0);
  B.swap('lapras'); yield wait(0.9);
  yield* finish(3, 0.8);

  // ---------- Boss ----------
  B.mark('Rayquaza boss fight');
  const e = A[A.length - 1];
  B.cut(e[0], e[1], B.yawTo(e[0], e[1], L.summit.x, L.summit.z), { time: 11, clear: 200 });
  B.team([['lapras', 32], ['pikachu', 32], ['charizard', 32], ['garchomp', 32], ['gengar', 32], ['lucario', 32]], 0);
  g.inv.ultra = 5; g.setBall('ultra'); g.bossDmgMul = 6;
  B.go(L.summit.x, L.summit.z, { sprint: true }); yield until(() => g.cine, 6, 'boss'); B.stop();
  yield until(() => g.battle && g.ally, 9, 'bossfight'); g.passive = true; B.floor(0.7, 0.5);
  B.home = L.summit.clone().lerp(P.pos, 0.6); B.go(B.home.x, B.home.z, { near: 2 }); yield wait(1.0); B.stop();
  yield* mv(0, 1.8);
  B.euse(0); yield wait(0.9); B.dodge('KeyD'); yield wait(1.2);
  B.floor(0.6, 0.5, 3); yield* mv(3, 2.2);
  B.euse(1); yield wait(1.5); B.dodge('KeyA'); yield wait(1.1);
  B.swap('garchomp'); yield wait(0.7); B.floor(0.15, 0.5, 6); yield* mv(3, 2.4);
  B.cap('Catch the weakened Rayquaza', 2); B.aim(true); yield wait(0.7);
  B.brisk = true; B.throwAt(g.boss, true, true); yield wait(0.5); B.aim(false); yield wait(0.6); g.recall(true); yield until(B.caught, 12, 'catch boss'); for (const t of g.timers) { if (t.t > 4) t.t = 3.4; else if (t.t > 1.2 && t.t < 1.6) t.t = 0.6; } yield wait(0.5);
  B.mark('Victory');
  yield until(() => ui._end, 8, 'end'); yield wait(3.0);
}
