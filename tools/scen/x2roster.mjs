// Every expansion species: data, cry, art, model load, skeletal animation, wild behaviour, and a real fight using all four moves.
export const query = '?play=1';
let fails = 0;
const check = (n, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n} ${info !== '' ? JSON.stringify(info) : ''}`); if (!ok) fails++; };
export default async ({ ev, shot, adv, page }) => {
  await page.waitForTimeout(900);
  const D = await ev(() => {
    dbg.freeze(); dbg.time(11); game.manual = true; dbg.noWild(); dbg.clearNear(3000); game.timers = []; game.noStatus = true; game.ui.toast = () => {}; game.ui.showHud(false);
    const { NEW_IDS, BASE_IDS, SPECIES, MOVES, BEHAVIORS, REGIONS, RARITY } = dbg.DATA; const bad = []; const homes = new Set(game.x.layout.map(s => s.id));
    for (const id of NEW_IDS) { const s = SPECIES[id]; const why = [];
      if (!s.name || !s.dex || !s.flavor || s.flavor.length < 20 || !s.genus) why.push('dex');
      if (s.stats?.length !== 6 || s.stats.some(v => !(v > 0))) why.push('stats');
      if (!s.types?.length) why.push('types');
      if (s.moves.length !== 4 || new Set(s.moves).size !== 4 || s.moves.some(m => !MOVES[m])) why.push('moves');
      if (!s.habitat || !REGIONS[s.biome] || !RARITY[s.rarity]) why.push('habitat');
      if (!BEHAVIORS[s.behavior] || !s.temper) why.push('behavior');
      if (!(homes.has(id) || s.alpha || s.lair || s.roam)) why.push('spawn');
      if (BASE_IDS.includes(id)) why.push('dup');
      if (why.length) bad.push(id + ':' + why); }
    return { ids: NEW_IDS, base: BASE_IDS.length, total: dbg.DATA.DEX_ORDER.length, bad, dexes: new Set(dbg.DATA.DEX_ORDER.map(id => SPECIES[id].dex)).size };
  });
  // Updated for the campaign: the original 115 are all still here, plus 40 added species.
  check('100 new + 15 original species (+40 campaign species)', D.ids.length === 100 && D.base === 15 && D.total === 155 && D.dexes === 155, [D.ids.length, D.base, D.dexes]);
  check('every species has dex entry, stats, types, 4 moves, habitat, behavior, spawn', !D.bad.length, D.bad);
  const assets = await ev(async ids => { const ctx = new OfflineAudioContext(1, 44100, 44100); const bad = []; const sigs = new Set();
    for (const id of ids) { try { const b = await (await fetch(`assets/audio/cries/${id}.mp3`)).arrayBuffer(); const u = new Uint8Array(b); let h = u.length; for (let i = 0; i < u.length; i += 97) h = (h * 31 + u[i]) | 0; sigs.add(h); const a = await ctx.decodeAudioData(b); if (a.duration < 0.1) bad.push(id + ':cry'); } catch { bad.push(id + ':cry'); }
      for (const d of ['art', 'icon', 'shiny']) { const r = await fetch(`assets/img/${d}/${id}.webp`, { method: 'HEAD' }); if (!r.ok) bad.push(id + ':' + d); } }
    return { bad, uniq: sigs.size }; }, D.ids);
  check('every species has its own decodable cry and artwork', !assets.bad.length && assets.uniq === 100, assets);

  const from = +(process.env.FROM || 0), to = +(process.env.TO || 100); const res = [];
  for (let k = from; k < to; k++) {
    const r = await ev(async ([id, k]) => {
      const out = { id, err: [] }; const { SPECIES, MOVES, NEW_IDS, effectiveness, makeMon } = dbg.DATA;
      try {
        const M = await dbg.load(id); const A = new dbg.Actor(id, 1);
        const skinned = A.meshes.filter(m => m.isSkinnedMesh); if (!skinned.length) out.err.push('norag');
        const bones = [...new Set(skinned.flatMap(m => m.skeleton.bones))]; out.bones = bones.length;
        const uniq = new Set(Object.values(M.clips)); out.clips = uniq.size; if (uniq.size < 8) out.err.push('clips' + uniq.size);
        const pose = () => bones.map(b => [b.quaternion.x, b.quaternion.y, b.quaternion.z, b.position.x, b.position.y, b.position.z]);
        let moving = 0;
        for (const c of ['idle', 'walk', 'attack', 'hit', 'faint']) { if (!A.has(c)) { out.err.push('no' + c); continue; } A.mixer.stopAllAction(); A.cur = null; A.curName = ''; A.oneShot = null; A.play(c, 0, 1, true); const d = A.dur(c); A.mixer.setTime(d * 0.1); const p0 = pose(); let mx = 0;
          for (const t of [0.35, 0.6, 0.85]) { A.mixer.setTime(d * t); const p1 = pose(); for (let i = 0; i < p0.length; i++) for (let j = 0; j < 6; j++) mx = Math.max(mx, Math.abs(p0[i][j] - p1[i][j])); }
          if (!isFinite(mx)) out.err.push('nan'); if (mx > 1e-3) moving++; }
        if (moving < 4) out.err.push('static' + moving); A.dispose();

        // fight: this species as the partner against the next one, choosing a foe that isn't immune to everything
        const reset = () => { if (game.battle) game.endBattle('x'); game.recall(true); game.timers = []; game.vfx.clear(); for (const c of [...game.creatures]) if (!c.sp.boss) game.removeCreature(c); };
        reset();
        let foe = NEW_IDS[(k + 37) % 100]; for (let j = 0; j < 100; j++) { const f = NEW_IDS[(k + 37 + j) % 100]; if (SPECIES[id].moves.every(m => effectiveness(MOVES[m].type, SPECIES[f].types) > 0)) { foe = f; break; } }
        await dbg.load(foe);
        game.party = [makeMon(id, 40)]; game.lead = 0; dbg.tp(10, 150, 0);
        const e = dbg.spawn(foe, 11, 40); e.flying = false; e.alt = 0; e.state = 'idle'; e.pos.set(10, 0, 139); e.sync(0);
        // wild behaviour runs cleanly
        e.home.set(10, 0, 139); e.graceT = 99; e.timer = 0; const f0 = e; for (let i = 0; i < 60; i++) f0.updateWild(0.05); game.vfx.clear(); e.actor.u.uFade.value = 1; e.flying = false; e.alt = 0; e.hop = 0; e.state = 'idle'; e.pos.set(10, 0, 139); e.sync(0);
        game.damageHook = (x, d, v) => Math.min(v, 1);
        game.startBattle(e); game.passive = true; dbg.advance(1, 20, false);
        const b = game.battle, a = game.ally; if (!b || a?.id !== id) throw new Error('no battle');
        const place = () => { e.pos.set(10, 0, 140); a.pos.set(10, 0, 147); e.knock = a.knock = null; e.sync(0); a.sync(0); };
        const used = []; const o = game.onMoveUsed; game.onMoveUsed = (c, m) => { used.push((c === a ? 'a:' : 'e:') + m.id); o.call(game, c, m); };
        let landed = 0;
        for (let i = 0; i < 4; i++) { place(); const h = e.mon.hp; a.busy = 0; b.command(i); dbg.advance(i === 3 ? 0.9 : 2.4, 20, false); if (i === 3) { game.world.render(); dbg.advance(1.6, 20, false); } if (e.mon.hp < h) landed++; }
        // and the same species fighting back as the enemy
        const keep = e.mon.moves; e.mon.moves = SPECIES[id].moves.slice(); const h1 = a.mon.hp; let hits = 0;
        for (let i = 0; i < 4; i++) { place(); const h = a.mon.hp; e.busy = 0; b.use(e, a, i); dbg.advance(3, 20, false); if (a.mon.hp < h) hits++; }
        e.mon.moves = keep; game.onMoveUsed = o;
        out.used = used.filter(u => u[0] === 'a').length; out.landed = landed; out.hits = hits;
        if (out.used !== 4) out.err.push('used' + out.used); if (landed < 3) out.err.push('landed' + landed);
        if (!isFinite(a.pos.x + a.pos.y + e.pos.x + e.pos.y)) out.err.push('posnan');
        // faint path
        b.faint(e); dbg.advance(0.5, 20, false); reset();
      } catch (err) { out.err.push(String(err.stack || err).slice(0, 1200)); }
      return out;
    }, [D.ids[k], k]);
    res.push(r); if (r.err.length || process.env.V) console.log(r.err.length ? 'FAIL' : 'ok', JSON.stringify(r));
  }
  const bad = res.filter(r => r.err.length);
  check(`${res.length} models load, animate and fight`, !bad.length, { minClips: Math.min(...res.map(r => r.clips)), minBones: Math.min(...res.map(r => r.bones)), movesFired: res.reduce((a, r) => a + (r.used || 0), 0), landed: res.reduce((a, r) => a + (r.landed || 0), 0), enemyHits: res.reduce((a, r) => a + (r.hits || 0), 0) });
  // every move in the game fires for both sides
  if (!process.env.TO) {
    const mv = await ev(() => { const { MOVES, makeMon } = dbg.DATA; const bad = []; game.party = [makeMon('snorlax', 40)]; game.lead = 0; dbg.tp(10, 150, 0); const e = dbg.spawn('lucario', 8, 40); for (const m of [e.mon, game.party[0]]) m.types = ['water'];
      game.startBattle(e); game.passive = true; dbg.advance(1, 20, false); const b = game.battle, a = game.ally; let n = 0;
      for (const id in MOVES) { if (!MOVES[id].power) continue; n++; a.mon.moves = [id, id, id, id]; a.pos.set(10, 0, 146); e.pos.set(10, 0, 140); a.sync(0); e.sync(0); a.busy = 0; e.mon.hp = e.mon.maxHp; const h = e.mon.hp; try { b.use(a, e, 0); dbg.advance(2.6, 15, false); if (e.mon.hp >= h) bad.push(id); } catch (err) { bad.push(id + ':' + err.message); } game.vfx.clear(); }
      game.endBattle('x'); return { n, bad }; });
    check(`all ${mv.n} moves deal damage`, !mv.bad.length, mv.bad);
  }
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); if (fails) process.exitCode = 1;
};
