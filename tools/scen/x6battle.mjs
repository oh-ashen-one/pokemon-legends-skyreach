// Lingering wounds, the catch prompt, wild packs, group fights and seasons.
import { suite, setup4, pad } from '../x4lib.mjs';
export const query = '?play=1&story=1&x4=1';
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite(); await setup4(ctx);
  await ev(async () => { dbg.freeze(); dbg.weather('clear'); dbg.time(11); await T.stage(4, 0, ['charizard', 'blastoise', 'venusaur', 'lucario'], 36); game.adv.noAggro = true; game.adv.saga.noEvents = true; game.flags.fought = 1;
    T.errs = []; const ce = console.error; console.error = (...a) => { T.errs.push(String(a[0]?.stack || a[0])); ce(...a); };
    await dbg.loadAll(['luxio', 'growlithe', 'machoke']);
    T.arena = () => { if (game.battle) game.endBattle('x'); game.timers = []; game.vfx.clear(); game.healAll(); game.recall(true); game.lead = 0; dbg.tp(10, 150, 0); dbg.clearNear(150); game.w6.tickPacks(); };
    T.pack = (n = 2, lv = 30, id = 'luxio') => { const c = game.x.make(id, 10, 138, { level: lv, shiny: false, ground: true }); const pk = game.w6.gather(c, null, n); for (const m of pk.all) m.pack6go = true; return pk; };
    T.fight = async c => { game.startBattle(c); await T.until('!!game.ally'); await T.run(0.5); return game.battle; };
  });

  // wounds
  const W = await ev(async () => { T.arena(); const c = game.x.make('growlithe', 10, 138, { level: 30, shiny: false }); await T.fight(c); c.mon.hp = Math.round(c.mon.maxHp * 0.4); const hp = c.mon.hp;
    game.onKey('KeyQ'); await T.run(1); const after = c.mon.hp, state = c.state; game.startBattle(c); await T.run(0.2); const again = game.battle.enemy.mon.hp; game.endBattle('flee');
    // remembered across despawn
    const sl = game.x.slots.find(s => s.x4 && s.reg === 'meadow'); sl.t = 0; dbg.tp(sl.x + 40, sl.z); sl.cur = 'growlithe'; sl.lv = 30; sl.pin = null; game.x.burst = true; game.x.slow(0); game.x.burst = false;
    let kept = false; if (sl.c) { sl.c.mon.hp = 7; sl.c.hurt = true; const uid = sl.c.mon.uid; game.x.drop(sl); game.x.burst = true; game.x.slow(0); game.x.burst = false; kept = sl.c?.mon.uid === uid && sl.c.mon.hp === 7; }
    const g = game.adv.saga.foe('machoke', 30, sl.x + 40, sl.z - 10); g.mon.hp = 5; const scripted = !game.w6.keeps(g); game.removeCreature(g);
    return { hp, after, again, state, kept, scripted }; });
  check('wild Pokémon keep lost HP after fleeing', W.after === W.hp && W.again === W.hp && W.state !== 'battle', W);
  check('wounds survive despawning; scripted foes still reset', W.kept && W.scripted, W);

  // catch prompt
  const C = await ev(async () => { T.arena(); game.inv.poke = 5; game.setBall('poke'); const c = game.x.make('growlithe', 10, 138, { level: 30, shiny: false }); await T.fight(c); game.passive = true;
    const el = document.querySelector('.pk-catch6'), r = {}; const read = async () => { await T.run(0.1); return el.textContent; };
    r.shown = !el.hidden; r.t0 = await read(); r.p0 = game.w6.catchInfo().pct; r.match = r.p0 === Math.round(game.catchChance(c) * 100);
    c.mon.hp = Math.round(c.mon.maxHp * 0.15); r.t1 = await read(); r.p1 = game.w6.catchInfo().pct;
    const inv = { ...game.inv }; for (const k in dbg.DATA.BALLS) game.inv[k] = 0; r.none = await read(); Object.assign(game.inv, inv);
    c.noCatch = true; c.noCatchMsg = 'Too frenzied to catch!'; r.no = await read(); c.noCatch = false;
    const box = el.getBoundingClientRect(); r.inView = box.width > 100 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight; T.render(); return r; });
  await shot('catch', 1500);
  check('catch prompt is visible in battle with the live chance', C.shown && C.inView && C.match && C.t0.includes(C.p0 + '%') && C.p1 > C.p0 && C.t1.includes(C.p1 + '%'), C);
  check('catch prompt explains when a catch is impossible', /Out of Poké Balls/.test(C.none) && /Can’t catch/.test(C.no) && /frenzied/.test(C.no), [C.none, C.no]);
  await ev(() => { game.forceCatch = true; game.fastCatch = true; window.n0 = game.party.length + game.box.length; }); await page.keyboard.press('KeyX');
  check('the prompted key throws and catches', await ev(async () => { const n = n0; await T.until('game.captures.length', 3); await T.run(0.1); const mid = document.querySelector('.pk-catch6').textContent; await T.until('!game.battle', 12); await T.run(0.2); game.forceCatch = undefined; game.passive = false; return /Catching/.test(mid) && game.party.length + game.box.length === n + 1 && document.querySelector('.pk-catch6').hidden; }));
  check('trainer Pokémon are marked uncatchable', await ev(async () => { await T.trainer(['growlithe']); await T.run(0.2); const t = document.querySelector('.pk-catch6').textContent; game.endBattle('flee'); return /another trainer/.test(t); }));

  // packs in the world
  const P = await ev(async () => { T.arena(); game.adv.s.free = 1; for (const s of game.x.slots) s.t = 0; let packs = 0, far = 0, tot = 0;
    for (const [x, z] of [[10, 150], [-230, 120], [90, -70]]) { await game.x.warp(x, z, 0); await T.run(1); game.w6.tickPacks(); tot = Math.max(tot, game.w6.mates.length);
      for (const m of game.w6.mates) { packs++; far = Math.max(far, m.distTo(m.pack.lead.pos)); } }
    await game.x.warp(10, 150, 0); await T.run(2); T.render(); return { packs, far: Math.round(far), tot }; });
  await shot('packs', 300);
  check('wild Pokémon spawn in small, close groups', P.packs >= 5 && P.far < 20 && P.tot <= 10, P);

  // group fight
  const G = await ev(async () => { T.arena(); const pk = T.pack(3); const extra = game.x.make('growlithe', 14, 138, { level: 30, shiny: false }); extra.pack = pk; extra.pack6go = true;
    game.godMode = true; const b = await T.fight(pk.lead); const F = b.cx.pack; await T.run(4); const r = { n: F.count, share: F.share, hud: document.querySelectorAll('.pk-pack6 > div').length };
    await T.until(() => F.stats.foeHits > 0, 15); r.hits = F.stats.foeHits; T.render(); return r; });
  await shot('group', 1500);
  check('nearby Pokémon join, up to three at once', G.n === 3 && G.hud === 3 && G.share < 0.7 && G.hits > 0, G);
  await ev(() => { game.passive = true; window.f0 = game.battle.enemy; }); await page.keyboard.press('KeyF');
  check('F switches the target', await ev(() => game.battle.enemy !== f0 && f0.dbl === game.battle.cx.pack && !game.battle.enemy.dbl));
  await pad(ev);
  check('controller switches the target and throws', await ev(async () => { const f1 = game.battle.enemy; await G.tap('R3'); const sw = game.battle.enemy !== f1; await T.run(0.2); const glyph = !!document.querySelector('.pk-catch6 .pk-key.pad');
    game.forceCatch = true; await G.tap('RT'); await T.until(() => !f1.alive || game.battle?.enemy !== f1 && game.battle.cx.pack.down6 > 0, 12); await T.until(() => game.battle && !game.battle.over, 5); game.forceCatch = undefined; G.off();
    return sw && glyph && game.battle?.cx.pack.count === 2; }));
  const R = await ev(async () => { const b = game.battle, F = b.cx.pack, cash = game.adv.s.cash, won = game.battlesWon; const h = F.helpers[0]; h.pos.set(b.enemy.pos.x + 2, 0, b.enemy.pos.z); const hp = h.mon.hp; b.enemy.invuln = 0; h.invuln = 0;
    b.damage(game.ally, b.enemy, { ...dbg.DATA.MOVES.tackle, type: 'dragon', kind: 'strike' }, 0.5); const splash = h.mon.hp < hp;
    await T.win(); await T.until('!game.battle', 10); await T.run(2); game.passive = false; game.godMode = false;
    return { splash, paid: F.paid, mul: F.expMul, cash: game.adv.s.cash - cash, won: game.battlesWon - won, left: F.order.filter(c => c.alive).length }; });
  check('group fights continue through every foe and pay scaled rewards', R.splash && R.paid?.n === 3 && R.mul > 1.3 && R.cash > R.paid.cash && R.won === 2 && R.left === 0, R);
  check('fleeing a group fight releases every member wounded', await ev(async () => { T.arena(); const pk = T.pack(2); game.passive = true; const b = await T.fight(pk.lead); await T.run(3); const h = b.cx.pack.helpers[0]; h.mon.hp = 9; game.endBattle('flee'); game.passive = false; await T.run(0.5); return h.mon.hp === 9 && !h.dbl && h.state !== 'battle' && h.alive; }));

  // fairness
  const E = await ev(async () => { const out = {}; const W = game.w6, s = game.adv.s, keep = [game.party, s.ch, s.free, game.battlesWon];
    delete s.free; s.ch = 0; game.battlesWon = 0; game.party = [dbg.DATA.makeMon('pikachu', 10)]; out.start = W.maxFoes;
    game.battlesWon = 5; game.party = [dbg.DATA.makeMon('pikachu', 13), dbg.DATA.makeMon('eevee', 12)]; out.early = W.maxFoes;
    s.ch = 2; game.party = [1, 2, 3].map(() => dbg.DATA.makeMon('pikachu', 22)); out.mid = W.maxFoes;
    [game.party, s.ch, s.free, game.battlesWon] = keep; out.late = W.maxFoes;
    // damage taken over 20 s, one foe against three
    const soak = async n => { let tot = 0; for (let i = 0; i < 3; i++) { T.arena(); const pk = T.pack(n, 34); const b = await T.fight(pk.lead); game.damageHook = (a, d, v) => { if (d.side === 'ally') { tot += v / d.mon.maxHp; return 0; } return v; }; await T.run(15, 15); game.damageHook = null; game.endBattle('x'); } return tot / 3; };
    out.one = await soak(0); out.three = await soak(2); return out; });
  check('group size grows with progress', E.start === 1 && E.early === 2 && E.mid === 2 && E.late === 3, E);
  check('three attackers stay within a fair margin of one', E.three < E.one * 2.2 + 0.1, E);

  // seasons
  const S = await ev(async () => { T.arena(); const W = game.w6, { SEASONS, seasonOf, SEASON_HOURS } = dbg.SEA, { ALL_IDS, SPECIES } = dbg.DATA; W.setSeason('spring');
    const per = {}; for (const id of ALL_IDS) per[seasonOf(id)] = (per[seasonOf(id)] || 0) + 1;
    const seen = []; for (let i = 0; i < 4; i++) { dbg.time((game.world.sky.time + SEASON_HOURS) % 24); await T.run(0.1); seen.push(W.season); }
    dbg.time(11); W.setSeason('summer'); const Wd = game.x.w4, sl = { ...Wd.layout().find(l => l.reg === 'meadow'), near: null };
    const share = s => { W.setSeason(s); let k = 0; for (let i = 0; i < 800; i++) if (seasonOf(Wd.pick(sl)) === 'summer') k++; return k / 800; };
    const inS = share('summer'), outS = share('winter'); await T.run(0.1);
    return { per, seen, inS, outS, hud: document.querySelector('.pk-season6').textContent, tint: W.tint.toArray(), saved: game.flags.season6, fam: seasonOf('charmander') === seasonOf('charizard') }; });
  check('four seasons rotate with in-game time', S.seen.join() === 'summer,autumn,winter,spring' && Object.keys(S.per).length === 4 && Math.min(...Object.values(S.per)) > 50 && S.fam, S);
  check('each season changes which Pokémon appear', S.inS > S.outS * 4 && S.inS > 0.4, [S.inS, S.outS]);
  check('the HUD shows the season and the tint stays subtle', /Winter/.test(S.hud) && S.tint[2] > S.tint[0] && S.tint.every(v => v > 0.75 && v < 1.2), S);
  for (const s of ['spring', 'summer', 'autumn', 'winter']) { await ev(async s => { game.w6.setSeason(s); await T.run(4); T.render(); }, s); await shot('season-' + s, 200); }
  await ev(() => { game.openMenu('dex'); game.ui._focus('d:' + dbg.DATA.DEX_ORDER.indexOf('charizard')); });
  await shot('dex', 500);
  const D = await ev(() => ({ now: document.querySelector('.s6dex')?.textContent, fact: document.querySelector('.s6fact')?.textContent }));
  await page.selectOption('select[data-f=season]', 'autumn'); await page.waitForTimeout(300);
  const n = await page.locator('.pk-dcell').count();
  check('the Pokédex shows and filters by season', /Winter/.test(D.now) && /Season/.test(D.fact) && n === S.per.autumn, [D, n]);
  await ev(() => game.ui.closeMenu());

  // jumps
  const J = await ev(async () => { const bad = []; for (const k of ['pack', 'catch', 'seasons', 'spring', 'summer', 'autumn', 'winter']) { if (game.ui.isOpen) game.ui.closeMenu(); await game.x.jump(k); await T.run(4.5);
      if (!game.x4on) bad.push(k); if (k === 'pack' && game.battle?.cx.pack?.count !== 3) bad.push('pack:' + game.battle?.cx.pack?.count); if (k === 'catch' && !game.w6.catchInfo()?.ok) bad.push('catch');
      if (k === 'seasons' && !game.ui.isOpen) bad.push('seasons'); if (dbg.SEA.SEASONS.includes(k) && game.w6.season !== k) bad.push(k); }
    game.params.delete('x4'); await game.x.jump('village'); await T.run(0.5); if (game.w6.tinted || !document.querySelector('.pk-season6').hidden) bad.push('classic'); return bad; });
  check('new jump links work and classic links stay untouched', !J.length, J);
  check('no script errors', await ev(() => !T.errs.length), await ev(() => T.errs.slice(0, 3)));
  done();
};
