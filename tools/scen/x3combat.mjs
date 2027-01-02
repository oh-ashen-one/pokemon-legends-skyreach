// Perfect dodge, team-up attacks, fighting styles, trainer switching and every boss mechanic.
import { suite, setup } from '../x3lib.mjs';
export const query = '?play=1&story=1';
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite(); await setup(ctx);
  await ev(async () => { await T.stage(3, 0, ['blastoise', 'charizard', 'venusaur'], 30); T.fast(); game.adv.noAggro = true; dbg.freeze(); dbg.weather('clear'); dbg.time(12); game.noStatus = false;
    T.duel = async (id, lv = 30) => { if (game.battle) game.endBattle('x'); game.timers = []; game.vfx.clear(); game.healAll(); game.recall(true); game.lead = 0; dbg.tp(10, 150, 0); dbg.clearNear(150); await dbg.load(id); const e = dbg.spawn(id, 10, lv, 0); e.flying = false; e.alt = 0; e.state = 'idle'; e.pos.set(10, 0, 140); e.sync(0); game.startBattle(e); await T.until('!!game.ally'); await T.run(1); return game.battle; }; });

  const pd = await ev(async () => { const b = await T.duel('snorlax'); game.passive = true; const a = game.ally, e = b.enemy; e.mon.moves = ['bodySlam', 'bodySlam', 'bodySlam', 'bodySlam'];
    b.dodge(1, 0); const early = b.cx.perfects; await T.run(1.5);
    a.pos.set(10, 0, 146); e.pos.set(10, 0, 140); a.sync(0); e.sync(0); a.cds = [5, 5, 5, 5]; e.busy = 0; b.use(e, a, 0); await T.until(() => b.cx.incoming(0.3), 2); game.slowT = 0; game.onKey('Space');
    return { early, n: b.cx.perfects, slow: game.slowT > 0 && game.slowS < 1, counter: b.cx.counterT > 0, reset: a.cds.every(c => c === 0) }; });
  check('dodging just before a hit is a perfect dodge that slows time', pd.early === 0 && pd.n === 1 && pd.slow && pd.counter && pd.reset, pd);
  await ev(() => { dbg.advance(0.05); }); await shot('counter', 300);
  const ct = await ev(async () => { const b = game.battle, a = game.ally, e = b.enemy; const mv = dbg.DATA.MOVES.waterGun; await T.run(0.4); b.command(0); await T.until(() => b.cx.stats.counter, 3); const boosted = b.cx.mod(a, e, mv, 100, 1); b.cx.counterHit = 0; return [boosted, b.cx.mod(a, e, mv, 100, 1)]; });
  check('a counterattack deals bonus damage', ct[0] > ct[1] * 1.5, ct);
  const ic = await ev(async () => { const m = game.party[0]; game.inv.potion = 5; game.inv.hyper = 2; game.potionAt = 0; m.hp = m.maxHp * 0.5; game.usePotion(0); const a = game.inv.potion; m.hp = 1; game.usePotion(0); const bag = game.x.useItem('hyper', 0); const b = game.inv.potion + game.inv.hyper; await T.run(4.5); m.hp = m.maxHp * 0.5; game.usePotion(0); return [a, bag, b, game.inv.potion]; });
  check('healing items share a cooldown in battle', ic[0] === 4 && !ic[1] && ic[2] === 6 && ic[3] === 3, ic);

  const tu = await ev(async () => { const b = await T.duel('snorlax'); game.passive = true; game.bond = 0; const refused = !b.cx.teamUp(); for (let i = 0; i < 30; i++) { b.enemy.mon.hp = b.enemy.mon.maxHp; b.damage(game.ally, b.enemy, dbg.DATA.MOVES.tackle, 1); } b.enemy.mon.hp = b.enemy.mon.maxHp; const full = game.bond;
    const h = b.enemy.mon.hp; game.onKey('KeyK'); const duo = b.cx.duo?.id; await T.run(1.3); game.world.render(); window.tuH = h; return { refused, full, duo, name: b.cx.lastCombo?.name, left: game.bond }; });
  await shot('teamup', 500);
  const tu2 = await ev(async () => { const b = game.battle; await T.run(2.5); return { dmg: (tuH - b.enemy.mon.hp) / b.enemy.mon.maxHp, gone: !b.cx.duo }; });
  check('fighting charges the team-up meter', tu.refused && tu.full === 1, tu);
  check('team-up calls in a partner for a combined attack', tu.duo && tu.left < 0.2 && tu2.dmg > 0.15 && tu2.gone, tu2);
  const combos = await ev(async () => { const types = Object.keys(dbg.DATA.TYPE_COLORS), names = new Set(), fx = new Set(); const b = game.battle; let bad = 0;
    for (const x of types) for (const y of types) { const c = dbg.CX.comboFor(x, y); names.add(c.name); fx.add(c.fx); if (!c.name || c.name.includes('undefined')) bad++; }
    // fire one combo per type pair family for real
    for (let i = 0; i < types.length; i += 1) { game.ally.mon.types = [types[i]]; game.party[1].types = [types[(i + 5) % 18]]; game.party[2].types = game.party[1].types; b.enemy.mon.hp = b.enemy.mon.maxHp = 99999; game.bond = 1; game.ally.busy = 0; if (!b.cx.teamUp()) bad++; await T.run(3, 15); if (b.enemy.mon.hp >= 99999) bad++; game.vfx.clear(); }
    return { n: names.size, fx: fx.size, bad }; });
  check('team-up attacks vary with the pair of types', combos.n > 250 && combos.fx >= 10 && !combos.bad, combos);

  const st = await ev(async () => { await T.stage(3, 0, ['blastoise', 'charizard'], 30); game.adv.noAggro = true; game.passive = false; game.damageHook = (a, d, v) => Math.min(v, 2); game.inv.fullheal = 0; const out = {};
    const covered = Object.keys(dbg.DATA.TYPE_COLORS).every(t => dbg.CX.STYLES[dbg.CX.TYPE_STYLE[t]]);
    const trial = async (id, fn) => { const b = await T.duel(id); b.cx.sT = 0; await fn(b, b.enemy, game.ally); out[b.cx.styleId] = b.cx.stats; };
    const close = (e, a, d = 3) => { a.pos.set(e.pos.x, 0, e.pos.z + d); a.sync(0); e.busy = 0; };
    await trial('alakazam', async (b, e, a) => { close(e, a); await T.run(0.5); out.kiteD = e.distTo(a.pos); });
    await trial('gengar', async (b, e, a) => { e.busy = 0; await T.run(0.5); });
    await trial('tyranitar', async (b, e, a) => { e.busy = 0; a.mon.moves[0] = 'hydroPump'; b.use(a, e, 0); out.braced = b.cx.mod(a, e, dbg.DATA.MOVES.tackle, 100, 1); });
    await trial('raichu', async (b, e, a) => { e.busy = 0; b.use(a, e, 0); });
    await trial('absol', async (b, e, a) => { e.busy = 0; await T.run(0.5); });
    await trial('krookodile', async (b, e, a) => { e.busy = 0; await T.run(0.5); });
    await trial('venusaur', async (b, e, a) => { e.mon.hp = e.mon.maxHp / 2; await T.run(5); });
    await trial('garchomp', async (b, e, a) => { e.mon.hp = e.mon.maxHp / 3; await T.run(0.3); });
    await trial('sylveon', async (b, e, a) => { e.mon.hp = e.mon.maxHp / 4; await T.run(0.3); });
    await trial('vaporeon', async (b, e, a) => { b.inflict(e, 'burn', true); await T.run(0.3); });
    await trial('glaceon', async (b, e, a) => { a.invuln = 0; b.damage(e, a, dbg.DATA.MOVES.tackle, 1); });
    await trial('arcanine', async (b, e, a) => { e.pos.set(a.pos.x, 0, a.pos.z - 14); e.busy = 0; b.aiT = 5; b.allySpot = a.pos.clone(); await T.run(1); out.rushD = e.distTo(a.pos); });
    await trial('machamp', async (b, e, a) => { for (let i = 0; i < 40 && !b.cx.stats.combo; i++) { e.busy = 0; e.cds = [0, 0, 0, 0]; b.aiT = 0; close(e, a, 4); b.cx.ai(0.05, a); } });
    game.damageHook = null; return { covered, out }; });
  const o = st.out;
  check('every type has a fighting style', st.covered);
  check('Fire types rush in', o.rushD < 9, o.rushD);
  check('Psychic types teleport away and keep their distance', o.kite?.blink && o.kiteD > 8, o.kiteD);
  check('Rock types brace against hits', o.brace?.brace && o.braced === 40);
  check('other styles use their own tricks', o.phase?.blink && o.skirmish?.evade && o.ambush?.flank && o.quake?.quake && o.root?.regen && o.fury?.fury && o.charm?.mend && o.tide?.cleanse && o.frost?.chill && o.brawl?.combo, o);

  const sw = await ev(async () => { game.endBattle('x'); await T.stage(3, 0, ['charizard', 'venusaur'], 30); const n = await T.near('t4'); const { makeMon } = dbg.DATA;
    const team = [makeMon('venusaur', 30), makeMon('blastoise', 30)]; team[0].moves = ['razorLeaf', 'vineWhip', 'seedBomb', 'sludgeBomb']; team[1].moves = ['hydroPump', 'surf', 'waterGun', 'iceBeam']; game.party[0].moves = ['flamethrower', 'fireBlast', 'ember', 'airSlash'];
    game.adv.startTrainer(n, team); await T.until('!!game.battle'); game.passive = true; await T.until(() => game.battle.enemy.id === 'blastoise', 12); const r = game.battle.enemy.id; game.endBattle('flee'); game.passive = false; return r; });
  check('trainers switch to counter the player’s type', sw === 'blastoise', sw);

  // boss mechanics
  for (const id of ['zygarde', 'mewtwo', 'giratina', 'articuno', 'groudon', 'rayquaza', 'eternatus']) {
    await ev(async id => { game.damageHook = null; await game.adv.jump(id === 'eternatus' ? id : id + '-story'); game.godMode = false; await T.run(0.5);
      if (id === 'rayquaza') game.startBoss(); else game.x.startAlpha(game.x.alphas.find(a => a.id === id)); await T.until('!!game.battle && !!game.ally', 12); game.passive = true; const M = game.battle.cx.mech; // Stay clear of the random decoy positions until the test deliberately enters one.
      if (id === 'mewtwo') { game.player.pos.x = M.A.x; game.player.pos.z = M.A.z; game.player.vel.set(0, 0, 0); }
      M.force = true; M.cd = 0; await T.run(0.3); }, id);
    const r1 = await ev(() => { const b = game.battle, M = b.cx.mech; return { name: M.name, state: M.state, hint: M.hint, music: game.audio.track, goal: !!M.goal() || M.state === 'rise' }; });
    await ev(async id => { await T.run({ groudon: 3.5, articuno: 3.3, rayquaza: 2.5, eternatus: 3 }[id] || 1.2); game.cam.lock = false; game.cam.pitch = 0.35; dbg.advance(0.05); }, id);
    await shot('boss_' + id, 400);
    const r2 = await ev(async id => { const b = game.battle, M = b.cx.mech, P = game.player, a = game.ally; const res = {}; const mv = dbg.DATA.MOVES.tackle;
      const put = (x, z) => { P.pos.x = x; P.pos.z = z; P.vel.set(0, 0, 0); };
      const away = () => { for (let k = 0; k < 40; k++) { const an = k * 0.7, x = M.A.x + Math.cos(an) * 8, z = M.A.z + Math.sin(an) * 8; if (!(M.inSafe?.(x, z, 1) || M.inWarm?.(x, z, 1))) return put(x, z); } };
      const follow = async (max = 30) => { for (let t = 0; t < max && M.state !== 'idle'; t += 0.1) { const g = M.goal(); if (g) put(g.x, g.z); await T.run(0.1); } };
      const restart = async () => { await T.run(0.2); M.cd = 0; await T.run(0.2); };
      game.healAll();
      if (id === 'groudon') { away(); const h = a.mon.hp; await T.run(1.6); res.hurt = a.mon.hp < h; await follow(); await restart(); await follow(); res.ok = M.exposeT > 0; }
      if (id === 'articuno') { away(); await T.run(4); res.hurt = M.froze; await follow(); await restart(); await follow(); res.ok = M.exposeT > 0; }
      if (id === 'giratina') { res.hurt = game.world.post.fx.distort > 0.5 && M.taken(mv) < 0.5; await follow(); res.ok = M.exposeT > 0; await T.run(3); res.ok = res.ok && game.world.post.fx.distort < 0.05; }
      if (id === 'mewtwo') { const f = M.list.find(o => !o.real); const n = M.list.length; a.invuln = 0; const h = a.mon.hp; put(f.x, f.z); await T.run(0.2); res.hurt = n >= 3 && a.mon.hp < h && M.list.length === n - 1; await follow(); res.ok = M.exposeT > 0 && !b.hold; }
      if (id === 'zygarde') { b.enemy.mon.hp = 1500; put(M.A.x, M.A.z); const keep = M.taken(mv) < 1; for (let t = 0; t < 26 && M.state !== 'idle'; t += 0.5) { for (const c of M.cells) if (Math.hypot(c.x - P.pos.x, c.z - P.pos.z) < 4) put(M.A.x - (c.x - M.A.x), M.A.z - (c.z - M.A.z)); await T.run(0.5); } res.hurt = keep && b.enemy.mon.hp > 1500; await restart(); await follow(); res.ok = M.exposeT > 0; }
      if (id === 'rayquaza') { const h = a.mon.hp; a.invuln = 0; const w = M.walls[0]; const p = M.inside(w.o.clone().addScaledVector(w.dir, 26).addScaledVector(w.side, w.gap > 0 ? -8 : 8), 1); put(p.x, p.z); w.s = Math.max(0, p.clone().sub(w.o).dot(w.dir) - 3); await T.run(0.6); res.hurt = M.hits > 0 && a.mon.hp < h; await follow(); await restart(); await follow(); res.ok = M.exposeT > 0; }
      if (id === 'eternatus') { a.invuln = 0; const h = a.mon.hp; const an = M.ang + M.spin * 0.05; put(M.c.x + Math.sin(an) * 12, M.c.z + Math.cos(an) * 12); await T.run(0.4); res.hurt = a.mon.hp < h; await follow(); await restart(); res.barrier = M.state === 'barrier' && M.taken(mv) < 0.5; await follow(); res.ok = res.barrier && M.exposeT > 0; }
      // ending mid-mechanic cleans up
      await restart(); await T.run(0.5); const objs = M.objs.slice(); game.endBattle('flee'); game.passive = false; res.clean = objs.every(o => !o.parent) && game.world.post.fx.distort === 0 && game.player.slowMul === 1;
      return res; }, id);
    check(`${id}: ${r1.name} starts with a clear warning`, r1.state !== 'idle' && r1.hint && r1.goal && r1.music === (id === 'eternatus' ? 'final' : id === 'rayquaza' ? 'boss' : 'alpha'), r1);
    check(`${id}: ignoring the mechanic is punished, answering it exposes the boss`, r2.hurt && r2.ok && r2.clean, r2);
  }
  done();
};
