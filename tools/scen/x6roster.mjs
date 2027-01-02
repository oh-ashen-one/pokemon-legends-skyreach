// The 200 species of the third expansion: data, assets, evolutions, starters, raids, hunts and roamers.
import { suite, setup4, driver, pad } from '../x4lib.mjs';
export const query = '?play=1&story=1&x4=1';
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite(); await setup4(ctx); await driver(ev);
  await ev(() => { dbg.freeze(); dbg.weather('clear'); dbg.time(11); game.adv.noAggro = true; game.adv.saga.noEvents = true; });

  // starters
  await ev(async () => { await T.near('prof'); game.adv.talkTo(game.adv.byId.prof); await T.talk('more'); await T.until('game.ui3.modal?.kind==="starter"', 5); });
  const ST = await ev(() => { const m = game.ui3.modal, ids = m.items.map(i => i.v), r = document.querySelector('.pick4').getBoundingClientRect(), last = [...document.querySelectorAll('.pick4 .cells button')].pop().getBoundingClientRect();
    return { miss: dbg.DATA.EXTRA6.starters.filter(([id]) => !ids.includes(id)).map(s => s[0]), n: ids.length, fits: r.top >= 0 && r.bottom <= innerHeight && last.bottom <= r.bottom }; });
  await ev(() => { const m = game.ui3.modal; m.i = m.items.findIndex(i => i.v === 'treecko'); game.ui3.paint(); }); await shot('starters', 600);
  check('new starters are in the picker and it fits', !ST.miss.length && ST.n >= 27 && ST.fits, ST);
  await pad(ev); await ev(() => G.tap('Right', 'A')); await ev(() => { G.off(); return T.talk(); });
  check('a new starter can be picked and Kai counters it', await ev(() => game.adv.s.starter === 'torchic' && game.party.some(m => m.id === 'torchic') && game.adv.saga.kaiStar() === 'swampert'), await ev(() => game.adv.s.starter));

  const D = await ev(() => { const { X6_IDS, SPECIES, MOVES, BEHAVIORS, REGIONS, RARITY, LEARN, DEX_ORDER, EVOS6, EXTRA6 } = dbg.DATA, bad = [], lay = game.x.w4.layout();
    const leg = [...Object.values(EXTRA6.dens).flat(), ...EXTRA6.hunts.map(h => h.id), ...EXTRA6.roam], per = {};
    for (const id of X6_IDS) { const s = SPECIES[id], why = [];
      if (!s.name || !s.dex || !s.flavor || !s.genus) why.push('dex'); if (s.stats?.length !== 6) why.push('stats'); if (!s.types?.length) why.push('types');
      if (s.moves.length !== 4 || s.moves.some(m => !MOVES[m])) why.push('moves'); if (!s.habitat || !REGIONS[s.biome] || !RARITY[s.rarity] || !BEHAVIORS[s.behavior]) why.push('habitat');
      if (!(LEARN[id]?.length >= 4) || LEARN[id].some(([, m]) => !MOVES[m])) why.push('learn');
      if (!dbg.SEA.SEASONS.includes(s.season) || !dbg.SEA.seasonOf(id)) why.push('season'); per[s.season] = (per[s.season] || 0) + 1;
      if (s.rarity === 'l' ? leg.filter(l => l === id).length !== 1 : !lay.some(l => l.alts.includes(id))) why.push('spawn');
      if (!game.audio.extraCries.has(id)) why.push('cry'); if (why.length) bad.push(id + ':' + why); }
    return { ids: X6_IDS, bad, per, total: DEX_ORDER.length, uniq: new Set(DEX_ORDER.map(i => SPECIES[i].dex)).size, evos: Object.values(EVOS6).flat().length, fav: ['blaziken', 'ho-oh'].every(i => SPECIES[i]) }; });
  check('200 more species bring the Pokédex to 605', D.ids.length === 200 && D.total === 605 && D.uniq === 605 && D.fav, [D.ids.length, D.total]);
  check('each has stats, moves, learnset, habitat, season and a way to find it', !D.bad.length && Object.values(D.per).every(n => n > 30), D.bad.length ? D.bad : D.per);
  const A = await ev(async ids => { const ac = new OfflineAudioContext(1, 44100, 44100), bad = [], sig = new Set();
    for (let i = 0; i < ids.length; i += 10) await Promise.all(ids.slice(i, i + 10).map(async id => {
      const b = await (await fetch(`assets/audio/cries/${id}.mp3`)).arrayBuffer(); const u = new Uint8Array(b); let h = u.length; for (let k = 0; k < u.length; k += 97) h = (h * 31 + u[k]) | 0; sig.add(h); if ((await ac.decodeAudioData(b)).duration < 0.1) bad.push(id + ':cry');
      for (const d of ['art', 'icon', 'shiny']) if (!(await fetch(`assets/img/${d}/${id}.webp`, { method: 'HEAD' })).ok) bad.push(id + d);
      const M = await dbg.load(id); const a = new dbg.Actor(id, 1); const sk = a.meshes.find(m => m.isSkinnedMesh); if (!sk) bad.push(id + ':rig');
      if (new Set(Object.values(M.clips)).size < 8) bad.push(id + ':clips');
      if (sk) { const bones = []; a.model.traverse(n => bones.push(n)); const pose = () => bones.flatMap(b => [...b.quaternion.toArray(), ...b.position.toArray(), ...b.scale.toArray()]); let mv = 0;
        for (const c of ['idle', 'walk', 'attack', 'hit', 'faint']) { if (!a.has(c)) { bad.push(id + ':' + c); continue; } a.mixer.stopAllAction(); a.cur = null; a.curName = ''; a.play(c, 0, 1, true); a.mixer.setTime(a.dur(c) * 0.1); const p0 = pose(); let mx = 0; for (const t of [0.25, 0.4, 0.55, 0.7, 0.9]) { a.mixer.setTime(a.dur(c) * t); pose().forEach((v, k) => mx = Math.max(mx, Math.abs(v - p0[k]))); } if (mx > 1e-4) mv++; }
        if (mv < 4) bad.push(id + ':static'); }
      a.dispose(); dbg.unload(id); }));
    return { bad, uniq: sig.size }; }, D.ids);
  check('every new species has its own cry, art and animated rig', !A.bad.length && A.uniq === 200, A);

  check('new species appear in the wild', await ev(async () => { const W = game.x.w4, { SPECIES } = dbg.DATA; game.adv.s.free = 1; let n = 0; for (const sl of W.layout().filter((_, i) => i % 5 === 0)) if (SPECIES[W.pick({ ...sl })]?.gen6) n++; return n > 8; }));
  check('existing families keep their unlock timing', await ev(() => dbg.DATA.famKey('snorlax') === 'snorlax' && dbg.DATA.famKey('munchlax') === 'snorlax' && dbg.DATA.formAt('talonflame', 20) === 'talonflame'));

  const E = await ev(async () => { dbg.noWild(); dbg.clearNear(3000); game.timers = []; const { EVOS6, makeMon, SPECIES } = dbg.DATA; const bad = []; let n = 0;
    for (const f in EVOS6) for (const e of EVOS6[f]) { n++;
      const m = makeMon(f, e.stone ? 10 : e.lv - 1, n % 2 === 0); game.recall(true); game.party = [m]; game.lead = 0; game.growth.queue = [];
      dbg.time(e.time === 'n' ? 23 : 12);
      if (e.stone) { game.inv['st_' + e.stone] = 1; if (!game.x.useItem('st_' + e.stone, 0)) bad.push(f + ':stone'); }
      else { if (dbg.GROW.evoFor(m, game.world.sky.isNight)) bad.push(f + ':early'); game.giveExp(dbg.DATA.expToNext(m.level), m); }
      await T.until(() => m.id === e.to, 8); await T.until(() => !game.growth.busy && !game.growth.queue.length, 5);
      if (m.id !== e.to || m.types.join() !== SPECIES[e.to].types.join() || !!m.shiny !== (n % 2 === 0) || (e.stone && game.inv['st_' + e.stone] !== 0)) bad.push(`${f}>${e.to}:${m.id}`);
      if (n % 20 === 0) { game.recall(true); game.x.w4.sweep(0, true); } }
    return { n, bad }; });
  check(`all ${E.n} new evolutions trigger correctly`, !E.bad.length && E.n === D.evos, E.bad);
  await ev(() => { game.x.enabled = true; });

  // raids, hunts, roamers
  await ev(async () => { await T.stage(8, 0, ['charizard', 'garchomp', 'lucario', 'gardevoir', 'tyranitar', 'greninja'], 68, true); const S = game.adv.saga; S.noEvents = true; game.adv.noAggro = true; S.s.post = { c: 3, s: 0 }; S.sync(); });
  const R = await ev(async () => { const S = game.adv.saga, { EXTRA6 } = dbg.DATA, miss = [];
    for (const r in EXTRA6.dens) { const seen = new Set(), t0 = game.playTime; for (let i = 0; i < 12; i++) { game.playTime = t0 + i * 900; seen.add(S.denBoss(r)); } game.playTime = t0; for (const id of EXTRA6.dens[r]) if (!seen.has(id)) miss.push(id); }
    const id = EXTRA6.dens.volcano[0], [x, z] = dbg.SITES4[dbg.WORLD4.DENS.volcano.site]; await T.at(x, z, 3); await S.startRaid('volcano', id, 65); await T.until('!!game.battle', 15); const fought = game.battle?.enemy.id === id; await T.win(); await T.until('!game.battle', 10); await T.run(2);
    return { miss, fought, got: !!game.dex[id]?.caught }; });
  check('new legendaries rotate through raid dens and can be won', !R.miss.length && R.fought && R.got, R);
  const H = await ev(async () => { const S = game.adv.saga, errs = []; for (const h of dbg.DATA.EXTRA6.hunts) { const q = dbg.STORY4.HUNTS.find(q => q.hunt === h.id); if (!q || !S.taleOpen(q)) { errs.push('closed ' + h.id); continue; }
      const [x, z] = S.loc(q.steps[2].at); if (dbg.ADV.regAt(x, z) !== h.reg) errs.push(h.id + ' site in ' + dbg.ADV.regAt(x, z));
      S.accept(q.id); for (const t of q.steps) { const e = await T.doStep(t); if (e) { errs.push(e); break; } } if (!game.dex[h.id]?.caught) errs.push('unfinished ' + h.id); } return errs; });
  check('every new legendary hunt can be finished', !H.length, H);
  const W = await ev(async () => { const bad = []; for (const id of dbg.DATA.EXTRA6.roam) { const sl = game.x.roamers.find(r => r.id === id); if (!sl) { bad.push(id); continue; }
      const wet = sl.route.filter(p => dbg.TER.getHeight(p[0], p[1]) < 0).length; if (wet > sl.route.length * 0.2) bad.push(id + ' wet ' + wet + '/' + sl.route.length);
      await dbg.load(id); await T.at(sl.x, sl.z, 25); await T.until(() => sl.c, 5); if (!sl.c) { bad.push(id + ' absent'); continue; } sl.c.graceT = 99; const p = sl.c.pos.clone(); await T.run(3); if (sl.c.pos.distanceTo(p) < 3) bad.push(id + ' still'); } return bad; });
  check('new roaming legends travel their routes', !W.length, W);

  // jumps
  const J = await ev(async () => { const bad = []; for (const k of [...Object.keys(dbg.J6.JUMPS6).filter(k => ['roster', 'dex', 'hunt', 'raid', 'roam'].includes(dbg.J6.JUMPS6[k].x6)), 'blaziken']) { if (game.ui.isOpen) game.ui.closeMenu();
      try { await game.x.jump(k); await T.run(1); const J = dbg.J6.jump6(k); if (!game.x4on) bad.push(k);
        if (J.x6 === 'hunt' && !game.adv.saga.tracked()) bad.push(k); if (J.x6 === 'roam' && !game.x.roamers.find(r => r.id === k)?.c) bad.push(k + ' absent'); if (J.x6 === 'raid' && game.adv.saga.denBoss('valley') !== J.raid) bad.push(k);
        if (J.x6 === 'dex' && !game.ui.isOpen) bad.push(k); if (J.x6 === 'species' && !game.creatures.some(c => c.id === k)) bad.push(k); } catch (e) { bad.push(k + ':' + e.message); } } return bad; });
  check('jump links for the new roster work', !J.length, J);
  for (const k of ['roster6', 'suicune', 'ho-oh', 'dex6']) { await ev(async k => { if (game.ui.isOpen) game.ui.closeMenu(); await game.x.jump(k); if (k === 'ho-oh') { const S = game.adv.saga, R = S.runs.get(S.tracked().key); await dbg.load(R.boss.id); R.told = 1; await T.at(R.boss.x, R.boss.z, 10); await T.until('!!game.battle', 15); game.godMode = true; } await T.run(1.5); T.render(); }, k); await shot(k, 1500); }
  check('the Pokédex lists all 605', await page.locator('.pk-dcell').count() === 605);
  check('no script errors', await ev(() => !T.errs.length), await ev(() => T.errs.slice(0, 3)));
  done();
};
