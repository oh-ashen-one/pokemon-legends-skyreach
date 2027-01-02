// Evolution, move learning and the new species.
import { suite, setup } from '../x3lib.mjs';
export const query = '?play=1&story=1';
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite(); await setup(ctx);
  const D = await ev(() => { const { EVO_IDS, SPECIES, MOVES, BEHAVIORS, REGIONS, EVOS, LEARN, evoRoot, DEX_ORDER, STONES } = dbg.DATA; const bad = []; const homes = new Set(game.x.layout3.map(s => s.id));
    for (const id of EVO_IDS) { const s = SPECIES[id]; if (!s.flavor || !s.genus || s.stats.length !== 6 || !s.types.length || s.moves.length !== 4 || s.moves.some(m => !MOVES[m]) || !s.habitat || !REGIONS[s.biome] || !BEHAVIORS[s.behavior] || !s.temper || !(homes.has(id) || s.final)) bad.push(id); }
    const all = Object.values(EVOS).flat();
    return { ids: EVO_IDS, bad, lines: new Set(EVO_IDS.filter(i => !SPECIES[i].final).map(evoRoot)).size, eevee: EVOS.eevee.length, kinds: [all.some(e => e.lv && !e.time), all.some(e => e.stone), all.some(e => e.time)], stones: STONES.every(s => all.some(e => e.stone === s)), learn: DEX_ORDER.filter(i => !(LEARN[i]?.some(([l]) => l <= 1) && Array.from({length:80},(_,j)=>dbg.DATA.movesAt(i,j+1)).every(a=>a.length > 0 && a.length <= 4)) || LEARN[i].some(([, m]) => !MOVES[m])), total: DEX_ORDER.length, uniq: new Set(DEX_ORDER.map(i => SPECIES[i].dex)).size }; });
  check('at least 20 evolution lines gained earlier stages', D.lines >= 20 && ['charmeleon', 'ivysaur', 'wartortle'].every(i => D.ids.includes(i)), D.lines);
  check('Eevee has eight evolutions', D.eevee === 8);
  check('level, stone and time-of-day evolutions exist', D.kinds.every(Boolean) && D.stones);
  check('new species have full data and a habitat', !D.bad.length && D.total === D.uniq, D.bad);
  check('every species has a learnset', !D.learn.length, D.learn);
  const assets = await ev(async ids => { const ac = new OfflineAudioContext(1, 44100, 44100), bad = [], sig = new Set();
    for (const id of ids) { const b = await (await fetch(`assets/audio/cries/${id}.mp3`)).arrayBuffer(); const u = new Uint8Array(b); let h = u.length; for (let i = 0; i < u.length; i += 97) h = (h * 31 + u[i]) | 0; sig.add(h); if ((await ac.decodeAudioData(b)).duration < 0.1) bad.push(id);
      for (const d of ['art', 'icon', 'shiny']) if (!(await fetch(`assets/img/${d}/${id}.webp`, { method: 'HEAD' })).ok) bad.push(id + d);
      const M = await dbg.load(id); const A = new dbg.Actor(id, 1); const sk = A.meshes.find(m => m.isSkinnedMesh); if (!sk) bad.push(id + ':rig');
      if (new Set(Object.values(M.clips)).size < 8) bad.push(id + ':clips');
      const pose = () => sk.skeleton.bones.map(b => b.quaternion.x + b.quaternion.y + b.position.y); let moving = 0;
      for (const c of ['idle', 'walk', 'attack', 'hit', 'faint']) { if (!A.has(c)) { bad.push(id + ':' + c); continue; } A.mixer.stopAllAction(); A.cur = null; A.curName = ''; A.play(c, 0, 1, true); A.mixer.setTime(A.dur(c) * 0.1); const p0 = pose(); let mx = 0; for (const t of [0.4, 0.7]) { A.mixer.setTime(A.dur(c) * t); pose().forEach((v, i) => mx = Math.max(mx, Math.abs(v - p0[i]))); } if (mx > 1e-3) moving++; }
      if (moving < 4) bad.push(id + ':static'); A.dispose(); }
    return { bad, uniq: sig.size }; }, D.ids);
  check('every new species has its own cry, art and animated rig', !assets.bad.length && assets.uniq === D.ids.length, assets);

  // The full sequence, watched in real frames.
  await ev(async () => { dbg.freeze(); dbg.weather('clear'); dbg.time(11); dbg.noWild(); dbg.tp(10, 160); dbg.clearNear(200); game.timers = []; game.recall(true); game.party = [dbg.DATA.makeMon('charmeleon', 35, true), dbg.DATA.makeMon('eevee', 12)]; game.lead = 0; await dbg.load('charizard'); game.sendOut(true); game.inv.candy = 5; });
  await ev(() => { game.x.useItem('candy', 0); game.growth.queue = game.growth.queue.filter(q => q.evo); return T.until('!!game.cine'); });
  await ev(() => T.run(3)); await ev(() => game.world.render()); await shot('evo1', 300);
  check('evolution sequence plays with music and a glowing silhouette', await ev(() => game.audio.track === 'evolve' && game.growth.actors[0].actor.u.uFlashA.value > 0.9 && !game.ui3.evo.hidden));
  await page.keyboard.press('KeyB'); await ev(() => T.until('!game.growth.busy', 6));
  check('player can cancel an evolution', await ev(() => game.party[0].id === 'charmeleon' && !game.cine && game.player.actor.root.visible));
  await ev(() => game.openMenu('party')); await shot('evo_menu', 600);
  await page.click('[data-nav="act:evolve"]'); await ev(() => T.until('!!game.cine')); await ev(() => T.run(7.6)); await ev(() => game.world.render()); await shot('evo2', 300);
  await ev(() => T.until('!game.growth.busy', 6));
  check('evolving from the menu works and shinies stay shiny', await ev(() => { const m = game.party[0]; return m.id === 'charizard' && m.shiny && m.name.includes('★') && game.dex.charizard.caught && game.ally?.id === 'charizard' && game.ally.actor.u.uHue.value !== 0; }));

  // move learning prompt
  await ev(() => { game.growth.queue = []; const m = game.party[0]; const id = dbg.DATA.LEARN.charizard.map(e => e[1]).find(k => !m.moves.includes(k)); window.nm = id; window.old = m.moves[1]; game.growth.queue.push({ mon: m, move: id }); game.growth.wait = 0; return T.until('game.ui3.modal?.kind==="learn"'); });
  await shot('learn', 400); await page.keyboard.press('KeyS'); await page.keyboard.press('Enter'); await ev(() => T.run(0.2));
  check('player chooses which move to replace', await ev(() => game.party[0].moves[1] === nm));
  await ev(() => game.openMenu('party')); await page.click('[data-nav="act:relearn"]'); await page.waitForSelector('.m-learn'); await shot('relearn', 300);
  const idx = await ev(() => dbg.GROW.movePool(game.party[0]).filter(k => !game.party[0].moves.includes(k)).indexOf(old));
  await page.click(`.m-learn [data-i="${idx}"]`); await page.click('.m-learn [data-i="1"]'); await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  check('forgotten moves can be relearned', await ev(() => game.party[0].moves[1] === old && game.ui.isOpen));
  await ev(() => game.ui.closeMenu());
  check('levelling up queues learnset moves', await ev(() => { const [l, id] = dbg.DATA.LEARN.bulbasaur.find(([l]) => l > 10); const m = dbg.DATA.makeMon('bulbasaur', l - 1); m.moves = m.moves.filter(k => k !== id); game.party.push(m); m.exp = dbg.DATA.expToNext(m) - 1; game.giveExp(2, m); const ok = game.growth.queue.some(q => q.mon === m && q.move === id); game.growth.queue = []; game.party.pop(); return ok; }));

  // every evolution through the real triggers
  const R = await ev(async () => { T.fast(); game.ui3.learn = async () => -1; const { EVOS, makeMon, SPECIES } = dbg.DATA; const bad = []; let n = 0;
    for (const f in EVOS) for (const e of EVOS[f]) { n++;
      const m = makeMon(f, e.stone ? 10 : e.lv - 1, n % 2 === 0); game.recall(true); game.party = [m]; game.lead = 0; game.growth.queue = [];
      dbg.time(e.time === 'n' ? 23 : 12);
      if (e.time && EVOS[f].length === 1) { dbg.time(e.time === 'n' ? 12 : 23); if (dbg.GROW.evoFor({ ...m, level: e.lv }, game.world.sky.isNight)) bad.push(f + ':wrongtime'); dbg.time(e.time === 'n' ? 23 : 12); }
      if (e.stone) { game.inv['st_' + e.stone] = 1; if (!game.x.useItem('st_' + e.stone, 0)) bad.push(f + ':stone'); }
      else { if (dbg.GROW.evoFor(m, game.world.sky.isNight)) bad.push(f + ':early'); m.exp = dbg.DATA.expToNext(m) - 1; game.giveExp(2, m); }
      await T.until(() => m.id === e.to, 8); await T.until(() => !game.growth.busy && !game.growth.queue.length, 5);
      if (m.id !== e.to || m.types.join() !== SPECIES[e.to].types.join() || !!m.shiny !== (n % 2 === 0) || (e.stone && game.inv['st_' + e.stone] !== 0)) bad.push(`${f}>${e.to}:${m.id}`); }
    return { n, bad }; });
  check(`all ${R.n} evolutions trigger correctly`, !R.bad.length && R.n > 40, R.bad);
  check('a cancelled stone evolution refunds the stone', await ev(async () => { game.growth.autoCancel = true; game.party = [dbg.DATA.makeMon('eevee', 10)]; game.inv.st_fire = 1; game.x.useItem('st_fire', 0); await T.run(0.5); await T.until('!game.growth.busy'); game.growth.autoCancel = false; return game.inv.st_fire === 1 && game.party[0].id === 'eevee'; }));
  // dex
  await ev(() => { game.openMenu('dex'); game.ui._focus('d:' + dbg.DATA.DEX_ORDER.indexOf('eevee')); });
  await ev(() => { game.dex.eevee = { seen: true, caught: true, count: 1 }; game.ui.updateMenu(game.menuState()); });
  check('Pokédex shows evolution lines', await page.locator('.pk-evo-line .ev').count() === 9); await shot('dex_eevee', 600);
  await page.click('[data-evo="umbreon"]'); check('clicking an evolution opens its entry', await ev(() => dbg.DATA.DEX_ORDER[game.ui._dsel]) === 'umbreon');
  await ev(() => game.ui._focus('d:' + dbg.DATA.DEX_ORDER.indexOf('charmeleon'))); await shot('dex_line', 500);
  check('dex panel content fits', await ev(() => { const b = document.querySelector('.pk-ddetail .dbody'); return b.scrollHeight <= b.clientHeight + 30; }), await ev(() => { const b = document.querySelector('.pk-ddetail .dbody'); return [b.scrollHeight, b.clientHeight]; }));
  done();
};
