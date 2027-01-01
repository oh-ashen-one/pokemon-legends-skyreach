// Scripted showcase of the Frontier expansion, driven through the game's own controls.
export const CAST = ('greninja gardevoir tyranitar volcarona ceruledge dragapult tinkaton gholdengo scizor baxcalibur toxtricity meowscarada zacian dialga palkia xerneas mew kyogre zapdos koraidon miraidon chien-pao ' +
  'groudon articuno giratina mewtwo zygarde raichu sylveon ampharos staraptor slowbro starmie sharpedo dondozo inteleon gyarados corviknight salamence altaria luxray great-tusk ursaluna houndoom ' +
  'trevenant feraligatr goodra scolipede krookodile steelix aggron aerodactyl tyrantrum umbreon mimikyu chandelure zoroark froslass glaceon abomasnow aurorus weavile skeledirge hydreigon iron-valiant roaring-moon venusaur gallade alakazam').split(' ');
export const SHINY = ['gardevoir', 'tyrantrum', 'tyranitar', 'ninetales', 'metagross', 'salamence', 'umbreon'];

export function* script(B, only) {
  const { g, P, ui, sky, X, V, SITES, wait, until } = B;
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const G = (x, y, z) => V(x, B.groundY(x, z) + y, z);
  const dexI = id => 'd:' + B.DEX_ORDER.indexOf(id);
  const mv = function* (m, t) { B.use(m); yield wait(t); };
  const emv = function* (m, t, dodge) { B.euse(m); if (dodge) { yield wait(dodge[0]); B.dodge(dodge[1] || 'KeyD'); yield wait(t - dodge[0]); } else yield wait(t); };
  const tap = function* (k, t = 0.5) { B.key(k); yield wait(t); };
  const foc = function* (id, t = 0.6) { B.focus(id); yield wait(t); };
  const catchIt = function* (c, hold = 1.5) { B.brisk = true; B.throwAt(c, true, true); yield wait(0.5); B.aim(false); yield until(B.caught, 12, 'catch ' + c.id); yield wait(hold); };
  const finish = function* (m, hold = 0.2) { B.kill(); B.use(m); yield until(() => !g.battle || g.battle.over, 4, 'ko ' + m); if (g.battle && !g.battle.over) { g.battle.enemy.mon.hp = 0; g.battle.faint(g.battle.enemy); } yield until(() => !g.battle, 7, 'finish'); yield wait(hold); };
  const runFor = function* (x, z, t, o) { B.go(x, z, o); yield wait(t); B.stop(); };
  const fwd = function* (t, o) { yield* runFor(...B.ahead(200), t, o); };
  const roar = (c, d = 1.6) => { c.once('roar', { dur: d }); g.audio.cry(c.id); };
  const type = function* (s) { for (let i = 1; i <= s.length; i++) { B.filter('q', s.slice(0, i)); yield wait(0.07); } };
  const engage = function* (c, f = 0.25, t = 0.8) { B.free(); B.fight(c); B.chunk(f); yield wait(t); };
  // orbit shot around a point
  const orbit = (dur, cx, cy, cz, r, h, a0, a1, o) => B.shot(dur, t => { const a = lerp(a0, a1, t); return [V(cx + Math.sin(a) * r, cy + h, cz + Math.cos(a) * r), V(cx, cy, cz), o?.fov || 50]; }, o);
  const boss = function* (id, o, { skip = 1.6, f = 0.12 } = {}) {
    const c = B.bossCut(id, o); X.startAlpha(c.alpha);
    B.quickIntro = true; g.cine.t = skip; g.cine.dur = 3.6;
    yield until(() => g.battle && g.ally, 8, 'boss ' + id); g.passive = true; B.chunk(f, 0.1, 0.1);
    B.home = V(lerp(c.alpha.x, P.pos.x, 0.75), 0, lerp(c.alpha.z, P.pos.z, 0.75)); return c;
  };
  const hazard = () => g.battle && g.ally && g.battle.alphaHazard(g.ally);
  const hp = (c, f) => { c.mon.hp = Math.round(c.mon.maxHp * f); };

  // setup
  Object.assign(g.flags, { noticed: 1, fought: 1, rode: 1, clipped: 1, flew: 1, lava: 1 });
  X.s.allMounts = true; for (const p of B.POIS) X.s.found[p.id] = 1; for (const b of ['snow', 'volcano', 'swamp', 'canyon', 'coast', 'grave']) X.s.biomes[b] = 1;
  for (const p of g.pickups) p.mesh.removeFromParent(); g.pickups = [];
  g.inv = { poke: 30, great: 20, ultra: 15, dusk: 8, net: 8, quick: 6, master: 1, potion: 10, hyper: 5, revive: 3, fullheal: 4, candy: 3, shard: 4 };
  X.shardSpots.slice(-4).forEach(s => X.s.shards[s.id] = 1);
  B.team(['greninja', 'gardevoir', 'tyranitar', 'volcarona', 'ceruledge', 'scizor'], 40);
  g.playTime = 5400; g.battlesWon = 18;

  const S = {};
  // ------------------------------------------------------------
  S.intro = function* () {
    B.mark('The Frontier expansion');
    B.cut(40, 470, 0, { time: 16.8, ally: false }); g.audio.music('title', { fade: 0.5 }); g.musicHold = 99;
    B.flyBy('salamence', [-100, 665], [20, 610], 58, 22, 40, 2);
    B.shot(5, t => [V(lerp(-120, -40, t), lerp(70, 48, t), lerp(700, 650, t)), V(lerp(40, 80, t), 30, 380), 55]);
    yield wait(0.3); ui.caption('The Frontier Expansion', '6 new biomes  ·  100 new Pokémon  ·  5 alpha bosses'); yield wait(3.9);
  };
  S.meadow = function* () {
    B.mark('100 new Pokémon');
    const path = B.onTrail('coast', 0.12, { time: 10 }); B.follow(path, { sprint: false });
    const a = B.sp('raichu', 12, 6, 18); B.walk(a, ...B.ahead(22, -5), 7);
    const b = B.sp('sylveon', 20, -4, 18); b.once('cheer'); const c = B.sp('ampharos', 26, 5, 18); c.play('eat'); c.setState('act', 99); B.sp('venusaur', 34, -7, 22);
    B.flyBy('staraptor', B.ahead(40, -30), B.ahead(45, 40), 9, 14, 18);
    B.cap('100 new fully evolved Pokémon fill the world', 3.2); yield wait(3.3); B.stop();
  };
  S.battle = function* () {
    B.mark('New moves and status effects');
    B.cut(10, 160, 0.1, { time: 10.5, lead: 'toxtricity' });
    const c = B.sp('tinkaton', 11, 0, 38);
    yield* engage(c, 0.2, 1.0);
    B.cap('126 new moves with brand-new effects', 2.2); yield* mv('overdrive', 1.3);
    B.cap('Moves can burn, poison, paralyze and freeze', 2.6); B.use('zapCannon'); yield wait(0.75); B.status('e', 'para'); yield wait(1.4);
    B.swap('ceruledge'); yield wait(0.7); hp(g.ally, 0.55); B.cap('Draining moves heal your partner', 2.2);
    yield* mv('bitterBlade', 1.2); B.use('flareBlitz'); yield wait(0.6); B.status('e', 'burn'); yield wait(1.3);
  };
  S.coast = function* () {
    B.mark('Sunspire Coast');
    B.team(['greninja', 'gardevoir', 'tyranitar', 'volcarona', 'ceruledge', 'dragapult'], 40);
    const path = B.onTrail('coast', 0.84, { time: 11 }); B.zone('coast'); B.follow(path, { sprint: false }); yield wait(2.6); B.stop();
    B.onTrail('shoreW', 0.3, { time: 11.5 });
    const s = B.sp('slowbro', 11, 3, 20); s.once('fidget'); B.sp('inteleon', 16, 6, 22);
    B.cap('Sunspire Coast: beaches, a harbor and open sea', 2.4); yield* fwd(0.8); B.track(s, 2, 0.25); yield wait(1.6);
    // lighthouse flyover
    B.cut(300, 480, 0, { time: 17.6, ally: false });
    const Lh = SITES.lighthouse; B.shot(3.4, t => { const a = lerp(0.2, 0.9, t); return [V(Lh.x + Math.sin(a) * 95, 34, Lh.z + Math.cos(a) * 95), V(Lh.x, 30, Lh.z), 50]; });
    B.cap('30 landmarks to discover', 2.6); yield wait(2.7);
  };
  S.shiny = function* () {
    B.mark('Shiny Pokémon and new Poké Balls');
    B.onTrail('shore', 0.1, { time: 12, lead: 'scizor' });
    const c = B.sp('tyrantrum', 11, 0, 35, { shiny: true });
    B.toast('Something is sparkling nearby…', { kind: 'level', icon: c.sp.icon });
    B.cap('Rare shiny Pokémon sparkle in the wild', 2.4); roar(c); B.track(c, 3, -0.3); yield wait(2.0);
    g.setBall('ultra'); B.track(c, 6); B.aim(true); yield wait(0.5);
    B.cap('New Dusk, Net, Quick and Master Balls', 2.4); yield* tap('KeyG', 0.45); yield* tap('KeyG', 0.45); yield* tap('KeyG', 0.7);
    yield* catchIt(c);
  };
  S.sea = function* () {
    B.mark('Riding Kyogre');
    B.cutTo(60, 625, 200, 610, { time: 13, ally: false }); B.ride('kyogre');
    B.spawn('dondozo', 115, 645, 30, { yaw: -1.5 }); const sh = B.spawn('sharpedo', 100, 612, 25); B.walk(sh, 80, 615, 6); B.spawn('gyarados', 140, 608, 30);
    B.cap('Surf the open sea on Kyogre', 3); B.go(220, 625, { sprint: true, k: 1.5 }); yield wait(3.0); B.stop();
  };
  S.swamp = function* () {
    B.mark('Mirefen Marsh');
    const path = B.onTrail('shoreW', 0.72, { time: 16.5, lead: 'dragapult' }); B.zone('swamp'); B.follow(path, { sprint: false });
    B.sp('scolipede', 22, 5, 28); yield wait(2.6); B.stop();
    B.onTrail('marsh', 0.25, { time: 15, lead: 'dragapult' });
    const c = B.sp('trevenant', 12, 0, 36); c.actor.u.uFade.value = 0.35;
    B.cap('Lurkers wait in ambush in Mirefen Marsh', 2.6); B.go(c.pos.x, c.pos.z); yield wait(1.0); B.stop(); c.notice(); c.setState('act', 99); B.track(c, 4); yield wait(0.9);
    yield* engage(c, 0.3); yield* mv('dragonDarts', 1.2); yield* finish('phantomForce');
  };
  S.weather = function* () {
    B.mark('Weather spawns');
    B.onTrail('witch', 0.3, { time: 13, lead: 'scizor' });
    const c = B.sp('goodra', 10, 0, 34); B.walk(c, ...B.ahead(8, -1), 1.5);
    B.cap('Goodra only comes out in the rain', 2.5); B.track(c, 3, -0.3); yield wait(0.9); c.once('cheer'); g.audio.cry('goodra'); yield wait(1.6);
    B.cut(10, 200, 0, { time: 14, weather: 'storm', lead: 'scizor', pitch: -0.2 });
    const z = B.flyBy('zapdos', B.ahead(22, -12), B.ahead(20, 20), 6, 9, 40, 2.2); sky.boltT = 0.4; g.audio.cry('zapdos');
    B.cap('Zapdos roams the skies during storms', 2.7); B.track(z, 4); B.pitch = -0.22; yield wait(2.8);
  };
  S.mounts = function* () {
    B.mark('New mounts');
    const path = B.onTrail('circle', 0.05, { time: 14, ally: false }); X.s.mounts.land = 'ursaluna';
    B.key('KeyE'); B.cap('11 new mounts to unlock', 3.2); yield wait(0.9); B.key('KeyB'); yield wait(0.8);
    B.follow(path); yield wait(1.6); B.stop();
    const br = B.bridges[0]; const dx = br.bx - br.ax, dz = br.bz - br.az, l = Math.hypot(dx, dz);
    B.cutTo(br.ax - dx / l * 12, br.az - dz / l * 12, br.bx, br.bz, { time: 14, ally: false }); B.clean = true; B.ride('luxray'); B.clean = false;
    B.cap('Bridges cross the new river', 2.4); B.go(br.bx + dx / l * 30, br.bz + dz / l * 30, { sprint: true }); yield wait(2.5); B.stop();
  };
  S.canyon = function* () {
    B.mark('Redrock Canyon');
    const path = B.onTrail('gorge', 0.12, { time: 16, ally: false }); B.clean = true; B.ride('great-tusk'); B.clean = false; B.zone('canyon'); B.follow(path, { sprint: false });
    B.sp('steelix', 36, 10, 34); B.sp('aggron', 48, -9, 34); B.flyBy('aerodactyl', B.ahead(60, -30), B.ahead(70, 40), 16, 16, 34);
    yield wait(3.0); B.stop();
    B.atSite('fossil', 24, 0.5, { time: 16.3, lead: 'greninja' }); const c = B.sp('krookodile', 12, 2, 38);
    B.cap("Titan's Ribs in Redrock Canyon", 2); roar(c, 1.3); yield wait(1.3);
    yield* engage(c, 0.3); yield* mv('waterShuriken', 1.3); yield* finish('hydroPump');
    B.atCliff('oasisFalls', 36, 0, { time: 15, pitch: -0.1, lead: 'greninja' }); B.cap('Hidden waterfalls and oases', 2.2); yield* fwd(2.2);
  };
  S.shard = function* () {
    B.mark('Caves and Star Shards');
    B.atCliff('mine', 20, 0, { time: 15, lead: 'scizor' }); const s = X.shards[1];
    B.cap('Explore caves for hidden Star Shards', 3); B.toasts = true;
    B.go(s.x, s.z, { near: 0.5, sprint: true }); yield until(() => X.s.shards[s.id], 6, 'shard'); B.stop();
    B.toast('Objective complete: Starlight! +5 × Ultra Ball, 3 × Full Heal', { icon: 'assets/img/ultra-ball.png', kind: 'level' }); g.audio.sfx('levelUp'); X.s.quests.shard5 = 1; g.inv.ultra += 5;
    yield wait(0.6); B.cap('Side objectives pay out rewards', 1.9); yield wait(1.8);
  };
  S.roam = function* () {
    B.mark('Roaming legendaries');
    B.onTrail('gorge', 0.3, { time: 15.5, lead: 'scizor' }); const q = B.ahead(30, 2);
    const c = B.spawn('koraidon', q[0], q[1], 42); c.route = [B.ahead(20, 3), B.ahead(10, 3), B.ahead(0, 3)]; c.leg = 0; c.setState('roam'); c.yaw = Math.atan2(P.pos.x - q[0], P.pos.z - q[1]);
    B.toast('Koraidon is roaming nearby!', { kind: 'level', icon: c.sp.icon });
    B.cap('Six legendaries roam the region', 3); B.track(c, 3); yield until(() => c.distTo(P.pos) < 12, 5, 'koraidon'); c.route = null; c.setState('idle', 999); roar(c, 1.4); yield wait(1.4);
  };
  S.fly = function* () {
    B.mark('Flying mounts');
    B.cutTo(20, 300, 60, 100, { time: 16, ally: false }); X.s.mounts.fly = 'corviknight';
    yield wait(0.2); B.key('KeyV'); B.cap('Press V to take to the skies', 2.4); B.go(60, 100, { up: 1, k: 2 }); yield wait(2.5); B.stop();
    B.cutTo(-470, -200, -600, -440, { time: 10, ally: false, pitch: 0.15 }); B.ride('salamence', 60);
    B.cap('Six flying mounts carry you across the map', 3); B.go(-600, -440, { sprint: true, k: 1.5 }); yield wait(3.2); B.stop();
  };
  S.snow = function* () {
    B.mark('Frostfang Heights');
    const path = B.onTrail('frost', 0.72, { time: 10, lead: 'volcarona' }); B.zone('snow'); B.follow(path, { sprint: false });
    B.sp('abomasnow', 20, 6, 34); B.sp('aurorus', 30, -7, 34); yield wait(2.6); B.stop();
    B.onTrail('climb', 0.12, { time: 10.5, lead: 'baxcalibur' });
    const c = B.sp('weavile', 11, 0, 38);
    yield* engage(c, 0.25, 0.9); B.use('icicleCrash'); yield wait(0.7); B.status('e', 'freeze'); B.cap('Freeze your foes solid', 2); yield wait(1.3);
    B.swap('volcarona'); yield wait(0.6); yield* finish('fieryDance');
  };
  S.night = function* () {
    B.mark('Auroras and Gloomhollow');
    B.cut(-560, -400, 0, { time: 22.5, ally: false }); B.aurora = 2.5;
    { const o = G(-560, 70, -330); B.shot(2.8, t => { const a = lerp(-0.3, 0.05, t); return [o, V(o.x + Math.sin(a) * 100, o.y + 40, o.z - Math.cos(a) * 100), 70]; }); }
    B.cap('Auroras dance over Frostfang at night', 2.7); yield wait(2.8);
    const path = B.onTrail('hollow', 0.62, { time: 19.6, lead: 'ceruledge' }); B.zone('grave'); B.follow(path, { sprint: false });
    B.sp('chandelure', 18, 5, 34); B.sp('mimikyu', 14, -3, 30); yield wait(2.7); B.stop();
    B.onTrail('hollowS', 0.3, { time: 20, lead: 'tinkaton' });
    const c = B.sp('zoroark', 11, 0, 38); c.actor.u.uFade.value = 1;
    yield* engage(c, 0.5); B.cap('Gloomhollow comes alive after dark', 2); yield* mv('gigatonHammer', 1.5); g.vfx.clear();
    g.setBall('dusk'); B.aim(true); B.cap('Dusk Balls work best at night', 1.8); yield wait(0.8); yield* catchIt(c);
  };
  S.volcano = function* () {
    B.mark('Cinder Wastes');
    B.cut(470, -200, 0, { time: 17.2, ally: false });
    B.shot(3, t => [V(lerp(330, 370, t), lerp(150, 165, t), lerp(-110, -140, t)), V(660, 190, -490), 55]);
    B.cap('The Cinder Wastes smoulder beneath a live volcano', 2.8); yield wait(2.9);
    const path = B.onTrail('caldera', 0.1, { time: 17, lead: 'greninja' }); B.zone('volcano'); B.follow(path, { sprint: false });
    B.sp('skeledirge', 20, 6, 38); B.sp('hydreigon', 30, -6, 40); yield wait(2.6); B.stop();
  };
  S.legends = function* () {
    B.mark('Legendary lairs');
    const lair = function* (id, time, text, r = 11, h = 1) {
      const sl = X.lairs.find(l => l.id === id); B.cut(sl.x + 30, sl.z + 30, 0, { time, ally: false });
      const c = B.spawn(id, sl.x, sl.z, 45, { yaw: sl.yaw }); roar(c, 2); const y = c.pos.y + c.height * 0.55;
      orbit(2.3, sl.x, y, sl.z, r, h, sl.yaw - 0.45, sl.yaw + 0.25); B.cap(text, 2.2); yield wait(2.3);
    };
    yield* lair('dialga', 11, 'Dialga guards the Cliffside Shrine', 13, 0.5);
    yield* lair('xerneas', 9, 'Xerneas wanders the Elder Grove', 12, 0.5);
    yield* lair('mew', 21, 'Mew hides in the Moonstone Circle', 5, 0.3);
  };
  S.menus = function* () {
    B.mark('Pokédex, Box, Bag, Journal and Map');
    B.cut(20, 330, 0.3, { time: 12, lead: 'greninja' });
    B.team(['greninja', 'gardevoir', 'tyranitar', 'volcarona', 'ceruledge', 'dragapult'], 42);
    g.box = []; B.NEW_IDS.forEach((id, i) => { if (B.SPECIES[id].rarity === 'l') { if (i % 2) g.dex[id] ||= { seen: true, caught: false, count: 0 }; return; } if (i % 5 === 4) { g.dex[id] ||= { seen: true, caught: false, count: 0 }; return; } B.give(id, 20 + (i * 7) % 25, SHINY.includes(id)); });
    g.party[1].hp = 0; g.party[2].hp = Math.round(g.party[2].maxHp * 0.3);
    yield* tap('Tab', 0.2); B.cap('New items: Revive, Hyper Potion, Rare Candy', 3); yield* foc('p:1', 0.6); B.act('act:use-revive'); yield wait(0.8); yield* foc('p:2', 0.5); B.act('act:use-hyper'); yield wait(0.8);
    yield* tap('KeyR', 0.2); B.cap('A full Box with search, filters and sorting', 3); yield wait(0.4); B.scroll(500, 0.9); yield wait(1.0); B.filter('flag', 'shiny'); yield wait(1.3); B.unfilter();
    yield* tap('KeyR', 0.2); B.cap('Search and filter all 115 Pokédex entries', 4); B.scroll(900, 1.0); yield wait(1.1); for (const id of ['lucario', 'garchomp', 'charizard', 'rayquaza', 'lapras', 'dragonite', 'hydreigon']) g.dex[id] = { seen: true, caught: true, count: 1 }; yield* type('lucario'); yield wait(0.5); yield* tap('KeyC', 0.6); ui._f.dex = { type: 'dragon', sort: 'bst', st: 'caught' }; B.filter('sort', 'bst'); yield wait(1.2); B.unfilter();
    yield* tap('KeyR', 0.2); B.cap('A bigger bag of balls and medicine', 1.9); yield* foc('b:6', 0.9); yield* foc('b:11', 0.9);
    Object.assign(X.s.quests, { frontier: 1, camps: 1, sky: 1, dex15: 1, dex40: 1, explore: 1, types: 1 }); X.s.allMounts = false;
    yield* tap('KeyR', 0.2); B.cap('20 side objectives and your mount stable', 2.6); yield wait(0.5); B.act('q:falls'); yield wait(0.8); B.act('mt:salamence'); yield wait(1.1); X.s.allMounts = true;
    yield* tap('KeyR', 0.2); B.cap('A 46% bigger map with fast travel', 3); yield wait(0.6);
    const pi = id => 'm:' + g.ui._ms.map.pois.findIndex(p => p.id === id); yield* foc(pi('caldera'), 0.7); yield* foc(pi('lodge'), 0.7);
    B.hooks = []; g.audio.sfx('uiSelect'); ui.fade(1, 300); yield wait(0.35); B.onTrail('frost', 0.8, { time: 12 }); ui.fade(0, 400); yield wait(1.0);
  };
  S.bosses = function* () {
    B.mark('Five alpha bosses');
    B.team(['zacian', 'dialga', 'palkia', 'kyogre', 'miraidon', 'baxcalibur'], 48);
    let c = yield* boss('zygarde', { time: 12, lead: 'baxcalibur' });
    B.cap('Five new alpha bosses, each with its own attacks', 2.6); hazard(); yield wait(1.0); B.dodge('KeyD'); yield wait(0.7); yield* mv('glaiveRush', 1.3);
    c = yield* boss('mewtwo', { time: 17.3, lead: 'zacian' });
    yield* emv('auraSphere', 1.6, [1.0, 'KeyD']); yield* mv('behemothBlade', 1.4);
    c = yield* boss('giratina', { time: 21, lead: 'dialga' });
    B.cap('Signature moves like Roar of Time', 2.3); yield* mv('roarOfTime', 2.3);
    c = yield* boss('articuno', { time: 17.8, lead: 'palkia' });
    hp(c, 0.72); B.chunk(0.15); yield* mv('spacialRend', 2.5);
  };
  S.finale = function* () {
    B.mark('Groudon, the final alpha');
    B.team(['kyogre', 'palkia', 'dialga', 'zacian', 'miraidon', 'baxcalibur'], 50);
    const c = B.bossCut('groudon', { time: 17, lead: 'kyogre' }, 18); c.alpha.cool = 0;
    B.go(c.pos.x, c.pos.z); yield until(() => g.cine, 4, 'groudon'); B.stop(); g.cine.t = 0.6;
    yield until(() => g.battle && g.ally, 8, 'groudon fight'); g.passive = true; B.chunk(0.2, 0.1, 0.1); B.home = V(lerp(c.alpha.x, P.pos.x, 0.75), 0, lerp(c.alpha.z, P.pos.z, 0.75));
    yield wait(0.4); yield* mv('originPulse', 1.4);
    hazard(); yield wait(0.9); B.dodge('KeyD'); yield wait(0.9);
    hp(c, 0.72); yield* mv('hydroPump', 1.9); yield wait(0.9);
    B.swap('palkia'); yield wait(0.6); hp(c, 0.4); yield* mv('spacialRend', 2.0);
    g.setBall('master'); B.aim(true); B.cap('Time for the Master Ball', 1.8); yield wait(0.9);
    B.brisk = true; B.throwAt(c, true, true); yield wait(0.5); B.aim(false); yield wait(0.6); g.recall(true); yield until(B.caught, 12, 'catch groudon'); yield wait(2.4);
  };
  S.outro = function* () {
    B.mark('Outro');
    B.cutTo(-200, 380, 100, 560, { time: 17.8, ally: false, pitch: 0.12 }); B.ride('salamence', 60); ui.showHud(false); g.audio.music('title', { fade: 0.8 }); g.musicHold = 99;
    B.go(150, 600, { k: 1 }); yield wait(0.4); ui.caption('Pokémon Legends: Skyreach', 'The Frontier awaits'); yield wait(3.8);
  };

  const list = only ? only.split(',') : Object.keys(S);
  for (const k of list) yield* S[k]();
}
