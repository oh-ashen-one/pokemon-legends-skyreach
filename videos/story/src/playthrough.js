// Scripted showcase of the story campaign, driven through the game's own systems.
export const CAST = ('pikachu charmander charmeleon charizard squirtle wartortle blastoise bulbasaur ivysaur venusaur raichu eevee vaporeon jolteon flareon espeon umbreon leafeon glaceon sylveon ' +
  'gible gabite garchomp riolu lucario froakie frogadier greninja ralts kirlia gardevoir gallade mareep flaaffy shinx luxio luxray growlithe arcanine dratini dragonair dragonite larvitar pupitar tyranitar ' +
  'cyndaquil quilava typhlosion vulpix ninetales gastly haunter gengar abra kadabra alakazam bagon shelgon salamence beldum metang metagross machop machoke machamp scyther scizor charcadet armarouge ceruledge ' +
  'zygarde mewtwo giratina articuno groudon rayquaza eternatus arcanine lapras corviknight houndoom ursaluna goodra trevenant toxtricity zoroark scolipede krookodile excadrill aggron staraptor starmie').split(' ');
export const SHINY = ['gible', 'gabite', 'garchomp'];

export function* script(B, only) {
  const { g, P, ui, U3, sky, X, A, V, wait, until } = B;
  const lerp = (a, b, t) => a + (b - a) * t;
  const dexI = id => 'd:' + B.DEX_ORDER.indexOf(id);
  const mv = function* (m, t) { B.use(m); yield wait(t); };
  const emv = function* (m, t, dodge) { B.euse(m); if (dodge) { yield wait(dodge[0]); B.dodge(dodge[1] || 'KeyD', true); yield wait(t - dodge[0]); } else yield wait(t); };
  const perfect = function* (m, k = 'KeyD') { B.euse(m); yield until(() => g.battle.cx.incoming(0.3), 2.5, 'incoming'); B.dodge(k); if (!g.battle.cx.counterT) { console.log('forced perfect'); g.battle.cx.perfect(); } };
  const nav = function* (k, t = 0.35) { B.nav(k); yield wait(t); };
  const line = function* (t) { yield until(() => U3.modal?.kind === 'talk', 4, 'talk'); yield wait(t); B.ok(); yield wait(0.05); };
  const runFor = function* (x, z, t, o) { B.go(x, z, o); yield wait(t); B.stop(); };
  const roar = (c, d = 1.5) => { c.once('roar', { dur: d }); g.audio.cry(c.id); };
  const hp = (c, f) => { c.mon.hp = Math.round(c.mon.maxHp * f); };
  const ko = function* (m) { const b = g.battle; B.kill(); B.use(m); yield until(() => !g.battle || b.over, 3, 'ko ' + m); if (g.battle === b && !b.over) { b.enemy.mon.hp = 0; b.faint(b.enemy); } };
  const engage = function* (c, f = 0.2, t = 0.7) { B.free(); B.fight(c, f); yield wait(t); };
  const orbit = (dur, cx, cy, cz, r, h, a0, a1, o) => B.shot(dur, t => { const a = lerp(a0, a1, t); return [V(cx + Math.sin(a) * r, cy + h, cz + Math.cos(a) * r), V(cx, cy, cz), o?.fov || 50]; }, o);
  const inFight = function* (f = 0.2, t = 0.6) { B.f = f; yield until(() => g.battle && g.ally, 6, 'fight'); B.dmg(f); yield wait(t); };
  const teamUp = function* (mate, t = 2.9) { B.mate = mate; g.bond = 1; g.onKey('KeyK'); yield wait(t); };
  const evolve = function* (mon, from = 0.6, hold = 1.8, stone) {
    B.soft = -1;
    g.growth.queue = []; if (stone) { g.inv[stone] = 1; X.useItem(stone, g.party.indexOf(mon)); } else g.growth.request(mon);
    yield until(() => g.cine, 3, 'evolve'); g.cine.t = from; yield until(() => g.cine.t > 6.2, 8, 'evolved'); B.jingle('evolved'); yield wait(hold);
  };
  const boss = function* (id, o, { skip = 1.65, dur = 3.1, f = 0.08, d = 17 } = {}) {
    const c = B.bossCut(id, o, d); B.f = f; B.quickIntro = true; if (!dur) B.noIntro = true;
    if (id === 'rayquaza') { g.startBoss(); g.cine.t = skip; g.cine.dur = dur || skip; } else { X.startAlpha(c.alpha); g.cine.t = skip; g.cine.dur = dur || skip; }
    yield until(() => g.battle && g.ally, 8, 'boss ' + id); B.dmg(f, 0.08); sky.mood = g.bossMoodTarget;
    if (!dur) { g.vfx.clear(); g.flashA = 0; }
    return c;
  };
  // Place mechanic pickups along an arc in front of the player so they read on camera.
  const arc = (M, list, r = 8, spread = 0.9) => {
    const e = M.e.pos, dx = e.x - P.pos.x, dz = e.z - P.pos.z, a0 = Math.atan2(dx, dz);
    list.forEach((o, i) => { const a = a0 + (list.length > 1 ? (i / (list.length - 1) - 0.5) * 2 * spread : 0.5); const p = M.inside(V(P.pos.x + Math.sin(a) * r, M.A.y, P.pos.z + Math.cos(a) * r), 3);
      o.x = p.x; o.z = p.z; o.p?.set(p.x, M.A.y, p.z); for (const m of [o.core, o.col, o.ring, o.m, o.c]) if (m?.position) { m.position.x = p.x; m.position.z = p.z; } });
  };
  const T1 = [['charmander', ['ember', 'fireFang', 'dragonBreath', 'flamethrower']], ['pikachu', ['thunderbolt', 'quickAttack', 'electroBall', 'ironTail']]];
  const T2 = [['charmeleon', ['flamethrower', 'fireFang', 'dragonBreath', 'fireBlast']], ['raichu', ['thunderbolt', 'voltSwitch', 'electroBall', 'thunder']], ['frogadier', ['waterPulse', 'waterShuriken', 'darkPulse', 'iceBeam']], ['kirlia', ['psybeam', 'drainingKiss', 'psychic', 'moonblast']], ['gabite', ['dragonClaw', 'dragonBreath', 'earthPower', 'dragonPulse']]];
  const T3 = [['charizard', ['flamethrower', 'airSlash', 'dragonClaw', 'fireBlast']], ['raichu', ['thunderbolt', 'voltSwitch', 'electroBall', 'thunder']], ['greninja', ['waterShuriken', 'darkPulse', 'iceBeam', 'hydroPump']], ['gardevoir', ['moonblast', 'psychic', 'shadowBall', 'futureSight']], ['garchomp', ['dragonClaw', 'dragonPulse', 'earthPower', 'dracoMeteor']], ['lucario', ['auraSphere', 'closeCombat', 'flashCannon', 'meteorMash']]];
  B.team(T1, 12);

  const S = {};
  // ------------------------------------------------------------
  S.intro = function* () {
    B.mark('A new adventure');
    B.cut(-8, 242, 0, { time: 17.4, ally: false, stage: [0, 0] }); B.music('title', 0, 0.3);
    A.intro(); g.cine.t = 0.8; yield wait(0.1); ui.caption('Pokémon Legends: Skyreach', 'A brand-new story adventure'); yield wait(3.4);
  };
  S.prof = function* () {
    B.mark('Meet Professor Linden');
    g.party = [B.mon('pikachu', 10, T1[1][1])]; g.lead = 0;
    const n = B.atNpc('prof', 8, { time: 9, stage: [0, 0, { cash: 500 }] }); A.s.starter = null;
    B.card('Chapter 1', 'The Fallen Star', 'A crimson light wakes over Skyreach');
    yield* runFor(n.pos.x, n.pos.z, 1.4, { near: 2.6 });
    B.pick(2, 4); B.talk(n); B.cap('A nine-chapter story with dialogue and choices', 3.4);
    yield wait(2.2); B.ok(); yield wait(0.1); B.ok(); yield wait(0.9); yield* nav('down', 0.6); B.ok(); B.jingle('item'); B.toasts = true; yield wait(0.05); A.advance(); yield wait(1.4);
  };
  S.wild = function* () {
    B.mark('40 new Pokémon'); B.music('explore', 5.8);
    B.team(T1, 12); B.cut(10, 175, 0.1, { time: 10, stage: [0, 1] });
    const a = B.sp('gible', 8, 3, 12); B.walk(a, ...B.ahead(11, -2.5), 4);
    const b = B.sp('riolu', 11, -4, 12); b.once('cheer'); B.sp('mareep', 14, 5, 10); B.sp('shinx', 16, -1, 10); B.sp('ralts', 10, 6, 10); B.sp('growlithe', 19, 3, 12); B.sp('bagon', 18, -7, 12);
    B.cap('40 new Pokémon, filling in 26 evolution lines', 2.8); yield* runFor(...B.ahead(100), 2.2);
    const c = B.sp('froakie', 8, -1, 12); c.once('cheer'); g.audio.cry('froakie'); B.track(c, 6); B.aim(true); yield wait(0.7);
    B.throwAt(c); yield wait(0.5); B.aim(false); yield until(B.caught, 10, 'catch'); yield wait(1.1);
  };
  S.trainer = function* () {
    B.mark('Trainer battles');
    B.team([...T1, ['froakie', ['waterPulse', 'waterShuriken', 'darkPulse', 'quickAttack']]], 14);
    const n = B.atNpc('t1', 12, { time: 11, stage: [0, 3] }); B.music('trainer', 0, 0.4);
    B.cap('27 trainers spot you on the trails', 2.6); yield* runFor(n.pos.x, n.pos.z, 0.5, { near: 8 });
    A.alert(n); yield until(() => U3.modal, 5, 'trainer talk'); yield wait(1.5); B.flash = true; B.f = 0.4; B.ok();
    yield* inFight(0.4, 0.7);
    B.cap('They battle with full teams', 2.2); yield* mv('flamethrower', 1.3);
    yield* ko('fireBlast'); yield until(() => !g.battle.over, 5, 'next foe'); B.dmg(0.4); yield wait(0.8);
    yield* ko('fireBlast'); B.toasts = true; yield until(() => !g.battle, 5, 'won'); B.jingle('trainerWin'); yield wait(1.6);
  };
  S.village = function* () {
    B.mark('Villages and side quests'); B.music('village', 0);
    B.team(T1, 14);
    let n = B.atNpc('hana', 13, { time: 11.5, stage: [0, 4], pitch: 0.18 }, 0.5);
    const t = B.npc('tobin'); t.goal = t.spot.w[0];
    B.cap('41 villagers live across eight settlements', 2.4); yield* runFor(n.pos.x, n.pos.z, 2.3, { near: 3 });
    n = B.atNpc('finn', 2.4, { time: 11.5, stage: [1, 2] });
    B.pick(1, 3); B.talk(n); B.cap('Villagers hand out 10 side quests', 3); yield* line(1.8); yield wait(1.3); B.toasts = true; B.ok(); yield wait(1.1);
    const f = A.items.find(f => Math.hypot(f.x - 9.5, f.z - 162.5) < 2); const [fx, fz] = B.view(f.x, f.z, 7, 0.6);
    B.cutTo(fx, fz, f.x, f.z, { time: 11.5, ally: false, pitch: 0.25 }); f.mesh.scale.setScalar(1.5); A.s.q.q_berries = { base: -4 }; A.subT = 0;
    B.cap('Forage berries and treasures in the wild', 2.4); B.go(...B.ahead(5.2, 1.6), { near: 0.5 }); yield until(() => !B.goal, 4, 'bush'); yield wait(0.4); B.toasts = true; B.key('KeyE'); yield wait(1.2);
  };
  S.coast = function* () {
    B.mark('Shops and nurses'); B.music('coast', 3.6);
    B.team(T2, 20);
    const path = B.onTrail('coast', 0.8, { time: 10.5, ally: false, stage: [1, 0] }); B.ride('arcanine'); B.follow(path, { sprint: true });
    B.card('Chapter 2', 'Tidings on the Tide', 'Sunspire Coast'); yield wait(2.3); B.stop();
    B.music('village', 24.3);
    let n = B.atNpc('shop2', 2.4, { time: 11, stage: [3, 2, { cash: 9800 }] }); Object.assign(g.inv, { pearl: 2, nugget: 1, razz: 4, honey: 2 });
    A.openShop(n); B.cap('Shops sell balls, potions and evolution stones', 3.4);
    const row = k => U3.modal.rows.findIndex(r => r.k === k);
    yield wait(0.4); B.sel(row('ultra')); yield wait(0.4); B.ok(); yield wait(0.3); B.sel(row('st_fire')); yield wait(0.5); B.ok(); yield wait(0.5);
    B.nav('next'); B.sel(row('nugget')); B.cap('Sell your finds for prize money', 1.8); yield wait(0.6); B.ok(); yield wait(0.8); B.nav('back');
    n = B.atNpc('nurse2', 2.4, { time: 11, stage: [1, 2] }); g.party.forEach(m => m.hp = Math.round(m.maxHp * 0.3));
    B.talk(n); B.cap('Nurses heal your team', 2.4); yield wait(1.2); B.ok(); yield wait(1.2);
  };
  S.evolve = function* () {
    B.mark('Evolution'); B.music('evolve', 0, 0.3);
    B.team([['charmander', ['ember', 'fireFang', 'dragonBreath', 'bite']], ...T2.slice(1, 4)], 16);
    B.cut(10, 160, 0, { time: 11, stage: [1, 4] });
    B.cap('Pokémon evolve as they level up', 3.2); yield* evolve(g.party[0], 1.2, 1.8);
    g.cine.t = 9.6; g.growth.queue = [{ mon: g.party[0], move: 'flamethrower' }]; g.party[0].moves = ['ember', 'fireFang', 'dragonBreath', 'bite'];
    yield until(() => U3.modal?.kind === 'learn', 3, 'learn'); B.cap('Learn new moves from real learnsets', 2.6); yield wait(0.9); yield* nav('down', 0.3); yield* nav('up', 0.4); B.toasts = true; B.ok(); yield wait(0.7);
  };
  S.eevee = function* () {
    B.mark('Stones, shinies and Eevee'); B.music('evolve', 5.9, 0.3);
    B.team(['eevee', 'gabite', 'charmeleon', 'raichu'], 22); g.party[1] = B.mon('gabite', 40, null, true); g.party[0].level = 20;
    for (const k of ['fire', 'water', 'thunder', 'leaf', 'ice', 'shiny']) g.inv['st_' + k] = 1;
    B.cut(10, 160, 0.4, { time: 12, stage: [3, 2] });
    g.openMenu('party'); yield wait(0.3); B.cap('Use stones to choose an evolution', 2.2); yield wait(0.5); B.focus('act:use-st_shiny'); yield wait(0.7);
    B.soft = -1; B.act('act:use-st_shiny'); yield until(() => g.cine, 3, 'stone'); g.cine.t = 4.0; yield until(() => g.cine.t > 6.2, 6); B.jingle('evolved'); yield wait(1.6);
    B.cut(10, 160, -0.3, { time: 12, lead: 'gabite' }); B.cap('Shiny Pokémon stay shiny', 3); yield* evolve(g.party[1], 4.4, 1.9);
    // all eight
    B.cut(10, 160, 0, { time: 16.5, ally: false }); const cx = 10, cz = 150, y = B.groundY(cx, cz);
    const ids = ['vaporeon', 'jolteon', 'flareon', 'espeon', 'umbreon', 'leafeon', 'glaceon', 'sylveon'];
    B.spawn('eevee', cx, cz + 1.2, 20, { yaw: 0, scale: 1.5 });
    ids.forEach((id, i) => { const a = (i / 7 - 0.5) * 2.8; const c = B.spawn(id, cx + Math.sin(a) * 4.4, cz - Math.cos(a) * 3 + (i % 2) * 0.6, 25, { yaw: -a * 0.3, scale: 1.4 }); g.after(0.3 + i * 0.18, () => c.once('cheer')); });
    g.audio.cry('eevee'); orbit(3, cx, y + 0.9, cz - 0.6, 9, 2.6, -0.2, 0.2, { fov: 50 }); B.cap('Eevee can evolve into all eight forms', 2.9); yield wait(3);
    for (const id of ['eevee', ...ids, 'charmander', 'charmeleon', 'charizard']) g.dex[id] = { seen: true, caught: true, count: 1 };
    g.openMenu('dex'); B.focus(dexI('charmeleon')); B.cap('Every evolution line is in the Pokédex', 3); yield wait(1.1); B.focus(dexI('eevee')); g.audio.sfx('uiMove'); yield wait(1.5); ui.closeMenu();
  };
  S.combat = function* () {
    B.mark('Perfect dodges and team-up attacks'); B.music('battle', 32.9, 0.3);
    B.team(T3, 42); B.cut(10, 160, 0.1, { time: 12, stage: [6, 2, { free: 1 }] }); g.bond = 0.8;
    const c = B.sp('tyranitar', 12, 0, 42, { moves: ['stoneEdge', 'crunch', 'darkPulse', 'rockSlide'] });
    yield* engage(c, 0.12, 0.5); B.cap('Dodge at the last instant to slow time', 2.6); yield wait(0.3);
    yield* perfect('darkPulse'); yield wait(1.2); B.cap('Then strike back with a counter', 1.6); yield* mv('fireBlast', 1.5);
    g.bond = 1; B.mate = 'greninja'; B.cap('Charge up a team-up attack', 1.1); yield wait(1.1); B.uncap(); B.dmg(0.3); B.soft = 0.5; yield* teamUp('greninja', 2.8);
    B.cut(10, 160, 0.6, { time: 16.8, lead: 'raichu' }); const d = B.sp('metagross', 12, 0, 42); yield* engage(d, 0.25, 0.4); B.soft = 0.5; yield* teamUp('charizard', 2.6);
  };
  S.styles = function* () {
    B.mark('Fighting styles');
    B.team(T3, 42);
    B.cut(10, 160, -0.2, { time: 13, lead: 'lucario', stage: [6, 2, { free: 1 }] }); let c = B.sp('alakazam', 9, 0, 42); yield* engage(c, 0.15, 0.5); B.anchor = null;
    B.cap('Psychic types teleport away from you', 2.2); g.ally.pos.lerp(c.pos, 0.5); g.ally.sync(0); yield wait(0.6);
    const [bx, bz] = B.ahead(16, 5); g.battle.cx.blink(c, bx, bz, 'psychic'); yield wait(1.2);
    B.cut(10, 160, 0.3, { time: 13, lead: 'greninja' }); c = B.sp('tyranitar', 11, 0, 42); yield* engage(c, 0.2, 0.4);
    B.cap('Rock types brace against big hits', 2.2); g.battle.cx.brace(c); yield wait(0.5); yield* mv('hydroPump', 1.5);
  };
  S.field = function* () {
    B.mark('Storm Cores, rifts and rampages'); B.music('coast', 3.6);
    B.team(T2, 24);
    const at = (ch, pred, i, r, o, off = 0.6) => { B.reset(); B.stage(ch, pred); const q = A.cores[i]; const [x, z] = B.view(q.x, q.z, r, off); B.cutTo(x, z, q.x, q.z, o); B.block = true; return A.cores[i]; };
    let o = at(1, s => s.k === 'cores' && !s.mode, 1, 16, { time: 11 }); A.s.cores[o.id] = 1; if (o.c) { g.removeCreature(o.c); o.c = null; }
    B.cap('Hunt down Storm Cores across each region', 2.6); B.toasts = true; B.go(o.x, o.z, { sprint: true, near: 2 }); yield until(() => A.s.cores[o.id] === 2, 5, 'core'); B.stop(); B.jingle('item'); yield wait(0.9);
    B.music('canyon', 4.6);
    o = at(3, s => s.mode === 'rift', 0, 22, { time: 15.5 }); B.cap('Seal storm rifts spilling waves of enemies', 2.8);
    o.c.setState('idle', 999); yield* runFor(o.x, o.z, 1.0, { near: 12 }); roar(o.c); yield wait(0.6);
    B.block = false; yield* engage(o.c, 0.4, 0.4); yield* ko('fireBlast'); yield until(() => !g.battle, 5, 'rift ko'); o.next = 0; A.tickT = 0; B.block = true; yield wait(0.2); if (o.c) { o.c.setState('idle', 999); roar(o.c); } yield wait(1.0);
    o = at(3, s => s.mode === 'rampage', 0, 15, { time: 16.5 }); o.c.setState('idle', 999);
    B.cap('Stop rampaging giants', 2.4); roar(o.c, 1.6); yield wait(1.2); B.block = false; yield* engage(o.c, 0.15, 0.2); yield* mv('fireBlast', 1.4);
  };
  S.rival = function* () {
    B.mark('Rival battles'); B.music('rival', 0, 0.3);
    B.team(T3, 50);
    const ap = B.ascentPath; const i = ap.findIndex(p => Math.hypot(p[0] - 110.2, p[1] + 250.1) < 1); const q = ap[i - 4];
    B.cutTo(q[0], q[1], 110.2, -250.1, { time: 17.2, ally: false, stage: [7, s => s.k === 'rival'] }); A.rival.cool = 1e9;
    B.cap('Your rival Kai challenges you four times', 3); yield* runFor(110.2, -250.1, 0.6, { near: 11 });
    B.pick(2); A.alert(A.rival); yield* line(1.8); yield* inFight(0.25, 0.7);
    const cx = g.battle.cx; yield* mv('flamethrower', 1.1);
    B.cap('Trainers switch out to counter your type', 2.6); cx.switchCd = 0; g.battle.enemy.busy = 0; cx.maybeSwitch(0.1);
    if (!cx.switches) { const m = cx.nextFoe(); cx.switches++; g.audio.sfx('recall'); const old = g.battle.enemy.mon.name; cx.swapFoe(m); ui.say(`Kai withdrew ${old} and sent out ${m.name} to counter you!`, 2.2); }
    yield wait(1.5); yield* perfect('hydroPump', 'KeyA'); yield wait(0.9); yield* ko('fireBlast'); yield wait(1.1);
  };
  S.bosses = function* () {
    B.mark('Boss mechanics'); B.music('alpha', 0, 0.3);
    B.team(T3, 40);
    yield* boss('zygarde', { time: 12, lead: 'garchomp' });
    let M = B.mech(); arc(M, M.cells, 8, 1.0); B.cap('Every boss has its own mechanic', 2.6); yield wait(0.9); B.chase(); yield wait(1.8); B.stop();
    yield* boss('mewtwo', { time: 17.3, lead: 'greninja' }, { dur: 0 }); yield wait(0.4);
    M = B.mech(); { const a0 = Math.atan2(M.A.z - P.pos.z, M.A.x - P.pos.x); const order = [M.list.find(o => o.real), ...M.list.filter(o => !o.real)]; order.forEach((o, i) => { const a = a0 + [0.15, 1.5, -1.4][i]; o.x = M.A.x + Math.cos(a) * 10; o.z = M.A.z + Math.sin(a) * 10; o.c.pos.x = o.x; o.c.pos.z = o.z; o.c.sync(0); for (const m of [o.ring, o.glint]) if (m) { m.position.x = o.x; m.position.z = o.z; } }); }
    B.cap('Mewtwo hides among decoys', 2.6); yield wait(1.6); B.chase(); yield until(() => M.state === 'idle', 4, 'decoy'); B.stop(); yield* mv('darkPulse', 1.0);
    yield* boss('giratina', { time: 21, lead: 'gardevoir' }, { dur: 0 }); yield wait(0.5);
    M = B.mech(); arc(M, M.anchors, 9, 0.8); B.cap('Giratina drags you into the Distortion World', 3); yield wait(1.5); B.chase(); yield wait(1.8); B.stop();
    yield* boss('articuno', { time: 17.8, lead: 'charizard' }, { dur: 0 }); yield wait(0.4);
    M = B.mech(); arc(M, M.warm, 9, 0.7); M.st = 2.2; B.cap('Survive Articuno’s whiteout', 2.8); yield wait(1.6); B.chase(); yield wait(1.5); B.stop();
    yield* boss('groudon', { time: 17, lead: 'greninja' }, { dur: 0 }); yield wait(0.4);
    M = B.mech(); arc(M, M.safe, 9, 1.1); M.st = 1.8; B.cap('Groudon floods the arena with lava', 3); yield wait(0.5); B.chase(); yield wait(2.6); B.stop(); yield* mv('hydroPump', 1.1);
  };
  S.unlock = function* () {
    B.mark('Unlocking the world'); B.music('canyon', 4.6);
    B.team(T3, 34);
    const n = B.atNpc('dune', 2.4, { time: 15, stage: [3, B.CHAPTERS[3].steps.length - 1] });
    B.pick(0); B.talk(n); B.cap('Each victory opens a new region or mount', 3); yield wait(2.4); B.toasts = true; B.ok(); yield wait(1.2);
    const pts = B.trails.find(t => t.id === 'hollow').pts; const i = pts.findIndex(p => B.biomeAt(p[0], p[1], 0.5) === 'grave');
    const a = pts[Math.max(0, i - 7)], b = pts[i + 6]; B.cutTo(a[0], a[1], b[0], b[1], { time: 15, stage: [3, 0], ally: false });
    B.cap('Crimson storms seal off later regions', 1.6); yield* runFor(b[0], b[1], 1.5); B.banners = true; A.give({ open: 'grave' }); g.timers.forEach(t => t.t = 0.05); yield wait(0.5); B.follow(pts.slice(i), { sprint: true }); yield wait(1.5); B.stop();
    B.cutTo(20, 300, 60, 100, { time: 16, ally: false, stage: [4, 0] });
    yield wait(0.1); B.key('KeyV'); B.cap('Earn mounts to ride, surf and fly', 2.3); B.go(60, 100, { up: 1, k: 2 }); yield wait(2.3); B.stop();
  };
  S.menus = function* () {
    B.mark('Journal and map'); B.music('snow', 45.9);
    B.team(T3, 38);
    B.atNpc('bjorn', 10, { time: 11, ally: false, stage: [5, 3] }); Object.assign(A.s.q, { q_dodge: { base: -3 }, q_trainers: { base: 0 }, q_research: { done: 1 } }); for (let i = 1; i <= 8; i++) A.s.beaten['t' + i] = { ch: 1, t: 0 };
    g.openMenu('journal'); B.cap('Track the story and side quests in the Journal', 2.2); yield wait(2.2);
    ui._setTab('map'); g.audio.sfx('uiMove'); B.cap('Your objective is always on the map', 2.2); yield wait(2.2); ui.closeMenu();
  };
  S.rayquaza = function* () {
    B.mark('Rayquaza'); B.music('boss', 14, 0.3);
    B.team(T3, 51);
    yield* boss('rayquaza', { time: 17, lead: 'garchomp' }, { skip: 3.25, dur: 5.0, d: 26 });
    yield wait(0.3); const M = B.mech(); M.wT = 0.4; M.left = 1; B.cap('Slip through Rayquaza’s walls of wind', 3); yield wait(1.0); B.chase(); yield wait(2.2); B.stop();
  };
  S.final = function* () {
    B.mark('Eternatus, the final boss'); B.music('final', 0, 0.3);
    B.team(T3, 53); const S_ = B.L.summit, e = B.ascentPath.at(-1), a = Math.atan2(e[0] - S_.x, e[1] - S_.z);
    B.cutTo(S_.x + Math.sin(a) * 34, S_.z + Math.cos(a) * 34, S_.x, S_.z, { time: 18, ally: false, stage: [8, 0] });
    g.timers.forEach(t => t.t = 0); yield until(() => g.cine, 3, 'awaken'); g.cine.t = 1.8; sky.mood = 1; yield wait(4.0);
    const c = yield* boss('eternatus', { time: 18, lead: 'garchomp' }, { dur: 0, d: 24, f: 0.1 }); yield wait(0.5);
    yield* emv('dragonPulse', 1.4, [0.9, 'KeyD']);
    let M = B.mech(1); M.st = 1.1; B.cap('Outrun the Eternabeam', 3); yield wait(1.2); B.chase(); yield wait(3.0); B.stop(); M.st = 6.1; g.vfx.clear(); yield wait(0.2);
    M = B.mech(2); arc(M, M.orbs, 7, 0.7); B.cap('Break its barrier with the guardians’ light', 2.6); yield wait(0.5); B.chase(); yield until(() => M.state === 'idle', 6, 'barrier'); B.stop();
    { c.pos.x = S_.x - Math.sin(a) * 6; c.pos.z = S_.z - Math.cos(a) * 6; c.sync(0); P.pos.x = S_.x + Math.sin(a) * 16; P.pos.z = S_.z + Math.cos(a) * 16; g.cam.yaw = a; g.snapCam = true; g.recall(true); g.sendOut(true); }
    B.uncap(); yield wait(0.4); hp(c, 0.15); B.D = { f: 1, af: 0, spare: true }; B.soft = 0.5; yield* teamUp('charizard', 1.5); B.kill(); yield until(() => !g.battle || g.battle.over, 3, 'final ko'); if (g.battle && !g.battle.over) { c.mon.hp = 0; g.battle.faint(c); }
    A.busy = true; g.slowT = 1.0; g.timers.forEach(t => t.t = Math.min(t.t, 1.4)); yield until(() => !g.battle, 8, 'final end'); g.recall(true); B.jingle('victory'); yield wait(0.8);
  };
  S.finale = function* () {
    B.mark('Finale and credits'); B.music('credits', 18, 0.6);
    B.team(T3, 54); const S_ = B.L.summit;
    B.cut(S_.x, S_.z, 0, { time: 17, ally: false, stage: [8, 2] }); g.timers.forEach(t => t.t = 0); yield until(() => g.cine, 3, 'finale');
    g.cine.t = 5.0; yield wait(3.6); g.cine.t = 10.6; yield wait(2.3);
    g.cine.t = 16; yield until(() => U3.modal, 3, 'fin talk'); for (let i = 0; i < 27; i++) A.s.beaten['t' + (i + 1)] = { ch: 1, t: 0 }; g.playTime = 11400;
    B.ok(); B.ok(); B.ok(); yield until(() => U3.modal?.kind === 'credits', 3, 'credits');
    const an = U3.modal.anim, r = U3.layer.querySelector('.roll'), tm = r.querySelector('.team'); const tot = innerHeight + r.scrollHeight - innerHeight * 0.6; const t0 = (innerHeight + tm.offsetTop - innerHeight * 0.12) / tot * 60000;
    an.currentTime = t0; yield wait(2.6);
  };
  S.outro = function* () {
    B.mark('Outro'); B.music('title', 9.6, 0.8);
    B.cutTo(-200, 380, 100, 560, { time: 17.6, ally: false, pitch: 0.12, stage: [8, 0, { done: true }] }); B.ride('salamence', 60); ui.showHud(false);
    B.go(150, 600, { k: 1 }); yield wait(0.3); ui.caption('Pokémon Legends: Skyreach', 'Play free in your browser'); yield wait(3.5);
  };

  const list = only ? only.split(',') : Object.keys(S);
  for (const k of list) yield* S[k]();
}
