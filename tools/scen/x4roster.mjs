// The 250 new species, their evolutions, rotating and spread-out spawns, and model unloading.
import { suite, setup4 } from '../x4lib.mjs';
export const query = '?play=1&story=1&x4=1';
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite(); await setup4(ctx);
  await ev(() => { dbg.freeze(); dbg.weather('clear'); dbg.time(11); game.adv.noAggro = true; if (game.adv.saga) game.adv.saga.noEvents = true; });
  const D = await ev(() => { const { X4_IDS, SPECIES, MOVES, BEHAVIORS, REGIONS, RARITY, LEARN, DEX_ORDER, EVOS4, STONES, GOODS } = dbg.DATA; const bad = [], W = game.x.w4, lay = W.layout(), leg = new Set(W.legends().map(l => l.id));
    for (const id of X4_IDS) { const s = SPECIES[id], why = [];
      if (!s.name || !s.dex || !s.flavor || !s.genus) why.push('dex'); if (s.stats?.length !== 6) why.push('stats'); if (!s.types?.length) why.push('types');
      if (s.moves.length !== 4 || s.moves.some(m => !MOVES[m])) why.push('moves'); if (!s.habitat || !REGIONS[s.biome] || !RARITY[s.rarity] || !BEHAVIORS[s.behavior]) why.push('habitat');
      if (!(LEARN[id]?.some(([lv])=>lv===1) && Array.from({length:80},(_,i)=>dbg.DATA.movesAt(id,i+1)).every(a=>a.length>0 && a.length<=4)) || LEARN[id].some(([, m]) => !MOVES[m])) why.push('learn');
      if (!(leg.has(id) || lay.some(l => l.alts.includes(id)))) why.push('spawn'); if (why.length) bad.push(id + ':' + why); }
    return { ids: X4_IDS, bad, total: DEX_ORDER.length, uniq: new Set(DEX_ORDER.map(i => SPECIES[i].dex)).size, evos: Object.values(EVOS4).flat().length, stones: STONES.every(s => GOODS['st_' + s]), per: Object.fromEntries(Object.keys(REGIONS).map(r => [r, lay.filter(l => l.reg === r).length])) }; });
  check('250 new species join the Pokédex', D.ids.length === 250 && D.total === 405 && D.uniq === 405, [D.ids.length, D.total]);
  check('every new species has data, moves, a learnset and a spawn', !D.bad.length && D.stones, D.bad);
  check('every habitat has spawns', Object.values(D.per).every(n => n >= 8), D.per);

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
  check('every new species has its own cry, art and animated rig', !A.bad.length && A.uniq === 250, A);

  // spread
  const S = await ev(() => { const lay = game.x.w4.layout(); const nn = l => { const d = l.map(a => Math.min(...l.filter(b => b !== a).map(b => Math.hypot(a.x - b.x, a.z - b.z)))).sort((a, b) => a - b); return d[Math.floor(d.length * 0.1)]; };
    const old = [...game.x.layout, ...game.x.layout3, ...game.slots].filter(s => !dbg.DATA.SPECIES[s.id].water);
    const cover = l => new Set(l.map(s => Math.floor(s.x / 100) + ',' + Math.floor(s.z / 100))).size;
    const wrong = lay.filter(l => l.reg !== 'ruins' && l.reg !== 'lake' && game.x.region(l.x, l.z) !== l.reg).length;
    return { nn: nn(lay), oldNN: nn(old), cover: cover(lay), oldCover: cover(old), wrong, n: lay.length, fixed: game.slots.length }; });
  check('spawns are spread evenly inside their own habitats', S.nn >= 14 && S.nn > S.oldNN && S.cover >= S.oldCover && S.wrong === 0, S);

  // rotation
  const R = await ev(() => { const W = game.x.w4, { SPECIES, X4_IDS } = dbg.DATA, { unlockAt } = dbg.WILD; const sl = { ...W.layout().find(l => l.reg === 'forest'), near: null }; const sample = n => { const c = {}; for (let i = 0; i < n; i++) { const id = W.pick(sl); c[id] = (c[id] || 0) + 1; } return c; };
    const diff = (a, b) => { const ks = new Set([...Object.keys(a), ...Object.keys(b)]); let d = 0; for (const k of ks) d += Math.abs((a[k] || 0) - (b[k] || 0)); return d / 3000; };
    const A = game.adv.s; A.ch = 4; dbg.time(12); const day = sample(1500); dbg.time(23); const night = sample(1500); dbg.time(12);
    const wx = X4_IDS.find(i => SPECIES[i].wx === 'rain'); dbg.weather('clear'); const w0 = W.weight(wx); dbg.weather('rain'); const w1 = W.weight(wx); dbg.weather('clear');
    const t0 = game.playTime; game.playTime += 360; const later = sample(1500); game.playTime = t0;
    A.ch = 0; const early = Object.keys(sample(600)); const locked = X4_IDS.filter(i => unlockAt(i) > 0 && SPECIES[i].rarity !== 'l').length; A.ch = 0;
    return { time: diff(day, night), rot: diff(day, later), wx: w1 / w0, leak: early.filter(i => unlockAt(i) > 0), locked }; });
  check('spawns rotate with time of day, weather, clock and story progress', R.time > 0.3 && R.rot > 0.3 && R.wx > 5 && !R.leak.length && R.locked > 20, R);

  // live spawns and unloading
  const L = await ev(async () => { const { SPECIES } = dbg.DATA; game.adv.s.free = 1; let n4 = 0, tot = 0, gap = 1e9; const seen = new Set();
    for (const [x, z] of [[10, 150], [-230, 120], [90, -70], [130, 480], [-450, 460]]) { await game.x.warp(x, z, 0); await T.run(1); const l = game.x.slots.filter(s => s.c && s.x4); tot += l.length; for (const s of l) { seen.add(s.c.id); if (SPECIES[s.c.id].gen4) n4++; for (const o of l) if (o !== s) gap = Math.min(gap, Math.hypot(o.x - s.x, o.z - s.z)); } }
    const before = Object.keys(dbg.MODELS).length; game.x.w4.sweep(0, true); const after = Object.keys(dbg.MODELS).length; const kept = game.creatures.every(c => dbg.MODELS[c.id]) && game.party.every(m => dbg.MODELS[m.id]);
    return { n4, tot, gap: Math.round(gap), seen: seen.size, before, after, kept }; });
  check('new species appear in the world without crowding', L.n4 > 10 && L.gap >= 25 && L.seen > 20, L);
  check('models left behind are unloaded while live ones stay', L.after < L.before && L.kept, L);
  check('an unloaded model loads again', await ev(async () => { await dbg.load('lugia'); dbg.unload('lugia'); const gone = !dbg.MODELS.lugia; await dbg.load('lugia'); return gone && !!dbg.MODELS.lugia; }));
  await ev(async () => { await game.x.warp(10, 150, 0); await T.run(1); T.render(); }); await shot('spawns', 400);

  // every new evolution through the real triggers
  const E = await ev(async () => { dbg.noWild(); dbg.clearNear(3000); game.timers = []; const { EVOS4, makeMon, SPECIES } = dbg.DATA; const bad = []; let n = 0;
    for (const f in EVOS4) for (const e of EVOS4[f]) { n++;
      const m = makeMon(f, e.stone ? 10 : e.lv - 1, n % 2 === 0); game.recall(true); game.party = [m]; game.lead = 0; game.growth.queue = [];
      dbg.time(e.time === 'n' ? 23 : 12);
      if (e.stone) { game.inv['st_' + e.stone] = 1; if (!game.x.useItem('st_' + e.stone, 0)) bad.push(f + ':stone'); }
      else { if (dbg.GROW.evoFor(m, game.world.sky.isNight)) bad.push(f + ':early'); m.exp = dbg.DATA.expToNext(m) - 1; game.giveExp(2, m); }
      await T.until(() => m.id === e.to, 8); await T.until(() => !game.growth.busy && !game.growth.queue.length, 5);
      if (m.id !== e.to || m.types.join() !== SPECIES[e.to].types.join() || !!m.shiny !== (n % 2 === 0) || (e.stone && game.inv['st_' + e.stone] !== 0)) bad.push(`${f}>${e.to}:${m.id}`);
      if (n % 20 === 0) { game.recall(true); game.x.w4.sweep(0, true); } }
    return { n, bad }; });
  check(`all ${E.n} new evolutions trigger correctly`, !E.bad.length && E.n === D.evos, E.bad);
  check('moon and sun stones are sold', await ev(() => { game.adv.s.ch = 5; const k = game.adv.stock().map(s => s.k); return k.includes('st_moon') && k.includes('st_sun'); }));
  await ev(() => { for (const id of dbg.DATA.X4_IDS.slice(0, 60)) game.dex[id] = { seen: true, caught: true, count: 1 }; game.openMenu('dex'); game.ui._focus('d:' + dbg.DATA.DEX_ORDER.indexOf('bayleef')); });
  check('Pokédex lists all 405', await page.locator('.pk-dcell').count() === 405); await shot('dex', 600);
  await ev(() => game.ui.closeMenu());
  check('classic sessions keep the original roster', await ev(() => { game.setX4(false); const n = dbg.DATA.DEX_ORDER.length; game.setX4(true); return n === 155 && dbg.DATA.DEX_ORDER.length === 405; }));
  done();
};
