// Towns, extra trainers, raid battles, giant invasions and Kai's scaling.
import { suite, setup4, driver } from '../x4lib.mjs';
export const query = '?play=1&story=1&x4=1';
export default async (ctx) => {
  const { ev, shot } = ctx; const { check, done } = suite(); await setup4(ctx); await driver(ev);
  await ev(async () => { await T.stage(4, 0, ['charizard', 'garchomp', 'lucario', 'gardevoir'], 34); game.adv.saga.noEvents = true; game.adv.noAggro = true; dbg.freeze(); dbg.time(13); dbg.weather('clear'); });
  const W = await ev(async () => { const A = game.adv, S = A.saga, { TOWNS, TRAINERS4 } = dbg.WORLD4; const bad = [];
    for (const t of TOWNS) { const b = S.built[t.id]; if (b.houses < 3) bad.push(t.id + ':houses'); for (const s of ['_n', '_s', '0', '1', '2']) { const n = A.byId[t.id + s]; if (!n || dbg.nearCollider(n.pos.x, n.pos.z, 0.2)) bad.push(t.id + s); } }
    for (const t of TRAINERS4) { const n = A.byId[t.id]; if (dbg.ADV.regAt(n.pos.x, n.pos.z) !== t.reg) bad.push(t.id + ':reg'); if (n.def.team.some(i => !dbg.DATA.SPECIES[i])) bad.push(t.id); }
    const n = await T.near('w_lake_n'); await T.run(1); game.party[0].hp = 5; A.talkTo(n); await T.talk(0); const healed = game.party[0].hp === game.party[0].maxHp && A.s.rest === 'w_lake';
    dbg.tp(0, 150); const poi = game.menuState().map.pois.find(p => p.id === 'w_lake'); await game.x.travel('w_lake'); const t = TOWNS[0];
    return { bad, n: TOWNS.length, tr: TRAINERS4.length, healed, travel: poi.travel && Math.hypot(game.player.pos.x - t.x, game.player.pos.z - t.z) < 20, rest: !!A.restPoint() }; });
  check('new towns have homes, healers, shops and fast travel', !W.bad.length && W.n >= 5 && W.healed && W.travel && W.rest, W);
  await ev(() => { dbg.advance(0.5); }); await shot('town', 500);
  check('new route trainers battle', W.tr >= 20 && await ev(async () => { const n = await T.near('u3'); game.adv.talkTo(n); await T.talk(); await T.slay(); await T.settle(); return !!game.adv.s.beaten.u3; }));

  const K = await ev(() => { const A = game.adv, set = (n, lv) => { game.party = Array.from({ length: n }, () => dbg.DATA.makeMon('lucario', lv)); }; const f = () => { const t = A.rivalTeam('r2'); return [t.length, t[t.length - 1].level]; };
    set(2, 20); const a = f(); set(5, 28); const b = f(); set(6, 70); const c = A.rivalTeam('r4', A.topLevel()); return { a, b, c: [c.length, c[5].level] }; });
  check('Kai’s team grows in size and level with yours', K.b[0] > K.a[0] && K.b[1] > K.a[1] + 4 && K.c[0] === 6 && K.c[1] >= 70, K);

  // raids
  const R = await ev(async () => { await T.stage(4, 0, ['charizard', 'garchomp', 'lucario', 'gardevoir'], 34); const A = game.adv, S = A.saga; S.noEvents = true; A.noAggro = true; dbg.time(13);
    const [x, z] = dbg.SITES4[dbg.WORLD4.DENS.valley.site]; await T.at(x, z, 3); await T.run(0.6); const it = A.interactable(); it.fn(); await T.talk(0); await T.until('!!game.battle', 15);
    const b = game.battle, X = b.cx.dbl; game.godMode = true; await T.until(() => X.mates.length === 3, 8); await T.run(10); dbg.advance(0.05); window.RB = b;
    return { label: it.label, mates: X.mates.length, hits: X.stats.mateHits, mech: b.cx.mech.name, hud: b.cx.extra(), nocatch: game.catchChance(b.enemy) === 0 }; });
  await shot('raid', 500);
  check('raid battles pit four Pokémon against a legendary', R.mates === 3 && R.hits > 3 && R.mech === 'Raid Barrier' && /Raid/.test(R.hud) && R.nocatch, R);
  const R2 = await ev(async () => { const S = game.adv.saga, id = RB.enemy.id, c0 = game.inv.candy || 0; await T.slay(); await T.run(2); game.godMode = false; return { got: !!game.dex[id]?.caught, loot: game.inv.candy > c0, closed: !S.denOpen('valley') && !game.x.alphas.some(a => a.raid), ev: game.adv.s.ev.raid }; });
  check('winning a raid awards the legendary and loot', R2.got && R2.loot && R2.closed && R2.ev === 1, R2);
  check('a raid ends when time runs out', await ev(async () => { const S = game.adv.saga; const [x, z] = dbg.SITES4.r_coast; await T.at(x, z, 3); await S.startRaid('coast', 'palkia', 35); await T.until('!!game.battle', 12); game.battle.cx.dbl.left = 0.2; await T.run(1); return !game.battle && S.denOpen('coast') && !game.x.alphas.some(a => a.raid) && !game.creatures.some(c => c.id === 'palkia'); }));

  // invasions
  const I = await ev(async () => { const A = game.adv, S = A.saga; await game.x.warp(10, 150, 0); S.noEvents = false; S.evT = 0.5; await T.until(() => S.inv, 5); S.noEvents = true; const I = S.inv; if (!I) return null; await dbg.load(I.id); await T.until(() => I.c, 5);
    const sub = S.subs()[0], poi = game.menuState().map.pois.some(p => /Giant/.test(p.label)); await T.at(I.c.pos.x, I.c.pos.z, 26); dbg.advance(0.5); return { sub, poi, h: I.c.height, id: I.id }; });
  await shot('invasion', 600);
  check('giant invasions start on their own and are marked', I && I.poi && /Invasion/.test(I.sub) && I.h > 4, I);
  check('defeating a giant pays out', await ev(async () => { const S = game.adv.saga, c = S.inv.c, m = game.adv.s.cash; await T.at(c.pos.x, c.pos.z, 8); await T.slay(); await T.run(1); return !S.inv && game.adv.s.cash > m + 1000 && game.adv.s.ev.giant === 1; }));
  check('ignored giants leave', await ev(async () => { const S = game.adv.saga; const I = S.startInvasion('tauros'); I.left = 0.2; await T.run(1); return !S.inv; }));
  await ev(() => game.openMenu('map')); await shot('map', 600); await ev(() => game.ui.closeMenu());
  check('no script errors', await ev(() => !T.errs.length), await ev(() => T.errs.slice(0, 3)));
  done();
};
