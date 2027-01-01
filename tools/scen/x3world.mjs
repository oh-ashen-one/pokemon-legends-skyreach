// Villagers, dialogue, nurses, shops, foraging, side quests, trainers and music.
import { suite, setup } from '../x3lib.mjs';
export const query = '?play=1&story=1';
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite(); await setup(ctx);
  const W = await ev(async () => { const { CAST, TRAINERS, SIDES, PLACES } = dbg.STORY, A = game.adv; const bad = [];
    await dbg.loadAll(Object.keys(dbg.NPCS).map(n => '../npc/' + n));
    for (const k in dbg.NPCS) { const M = dbg.MODELS['../npc/' + k]; if (!M.clips.idle || !M.clips.walk) bad.push(k); if (!(await fetch(`assets/img/npc/${k}.webp`, { method: 'HEAD' })).ok) bad.push(k + ':face'); }
    const clip = []; for (const n of A.npcs) { if (n.id === 'rival') continue; const pts = [n.spot.p, ...(n.spot.w || []), ...(n.spot.n ? [n.spot.n] : [])]; for (const [x, z] of pts) if (dbg.nearCollider(x, z, 0.3)) clip.push(n.id);
      for (const w of n.spot.w || []) for (let t = 0; t <= 1; t += 0.1) if (dbg.nearCollider(n.spot.p[0] + (w[0] - n.spot.p[0]) * t, n.spot.p[1] + (w[1] - n.spot.p[1]) * t, 0.2)) { clip.push(n.id + ':path'); break; } }
    const forage = {}; for (const f of A.items) { forage[f.reg] = (forage[f.reg] || 0) + 1; forage[f.k] = (forage[f.k] || 0) + 1; }
    return { cast: CAST.length, placed: A.npcs.length - 1, places: Object.keys(PLACES).filter(p => !PLACES[p].x4).filter(p => CAST.filter(c => c.at === p).length < 3), walkers: CAST.filter(c => dbg.SPOTS[c.id].w?.length).length, timed: CAST.filter(c => c.when).length, sides: Object.keys(SIDES).length, givers: CAST.filter(c => c.quest).length,
      trainers: TRAINERS.length, teams: TRAINERS.every(t => t.team.length >= 2 && t.team.length <= 4), nurses: Object.keys(PLACES).filter(p => !PLACES[p].x4).every(p => CAST.some(c => c.at === p && c.role === 'nurse')), bad, clip, forage }; });
  check('at least 25 villagers spread over every settlement', W.cast >= 25 && !W.places.length && W.placed === W.cast + W.trainers, W.cast);
  check('villagers walk and follow day/night schedules', W.walkers >= 6 && W.timed >= 3, [W.walkers, W.timed]);
  check('every settlement has a nurse', W.nurses);
  check('at least 8 side quests and 20 trainers with 2-4 Pokémon', W.sides >= 8 && W.givers === W.sides && W.trainers >= 20 && W.teams, [W.sides, W.trainers]);
  check('character models and portraits load', !W.bad.length, W.bad);
  check('nobody stands or walks inside scenery', !W.clip.length, W.clip);
  check('forage in every region, including quest items', ['valley', 'coast', 'swamp', 'canyon', 'grave', 'snow', 'volcano'].every(r => W.forage[r] >= 8) && W.forage.honey >= 3 && W.forage.pearl >= 2 && W.forage.bone >= 2, W.forage);

  // opening dialogue with real keys
  await ev(async () => { dbg.freeze(); dbg.weather('clear'); dbg.time(10); await T.near('prof'); });
  await ev(() => T.run(0.2));
  check('talk prompt appears near the professor', await ev(() => game.ui.promptTxt.textContent) === 'Talk to Professor Linden');
  await page.keyboard.press('KeyE'); await ev(() => T.run(0.5)); await page.waitForTimeout(1200);
  check('dialogue shows name, portrait and a close-up camera', await ev(() => document.querySelector('.pk-talk .who').textContent === 'Professor Linden' && document.querySelector('.pk-talk .face img').naturalWidth > 0 && !!game.cam.override));
  await ev(() => game.world.render()); await shot('talk', 200);
  const p0 = await ev(() => game.player.pos.x); await page.keyboard.down('KeyD'); await ev(() => T.run(0.5)); await page.keyboard.up('KeyD');
  check('player stays put during dialogue', await ev(() => game.player.pos.x) === p0);
  for (let i = 0; i < 8 && !(await ev(() => !!game.ui3.modal?.choices)); i++) await page.keyboard.press('Enter');
  check('dialogue offers choices', await page.locator('.pk-choices button').count() === 2);
  await page.keyboard.press('KeyS'); await page.keyboard.press('Enter');
  check('choices branch the conversation', (await ev(() => game.ui3.modal.text)).includes('discover'));
  await ev(() => T.talk('squirtle'));
  check('choosing a starter adds it and advances the story', await ev(() => game.party[1]?.id === 'squirtle' && game.adv.s.st === 1 && game.adv.s.cash === 1500 && !game.cam.override));

  // nurse
  await ev(async () => { T.fast(); game.party[0].hp = 5; const n = await T.near('nurse0'); game.adv.talkTo(n); await T.talk(0); });
  check('nurse heals the team', await ev(() => game.party[0].hp === game.party[0].maxHp && game.adv.s.rest === 'base'));
  // shop through the UI
  await ev(async () => { const n = await T.near('shop0'); game.adv.talkTo(n); await T.talk(0); });
  check('shop opens', await ev(() => game.ui3.modal?.kind) === 'shop');
  const b0 = await ev(() => game.inv.poke); await page.keyboard.press('Enter');
  check('buying costs money and adds the item', await ev(() => [game.inv.poke, game.adv.s.cash]).then(([b, c]) => b === b0 + 1 && c === 1400));
  await ev(() => { game.inv.pearl = 2; }); await page.keyboard.press('KeyR'); await shot('shop_sell', 300); await page.keyboard.press('Enter');
  check('selling pays out', await ev(() => game.inv.pearl === 1 && game.adv.s.cash === 2000));
  await page.keyboard.press('Escape'); await ev(() => T.run(0.2));
  check('stock grows with the story', await ev(() => { const A = game.adv, n0 = A.stock().filter(s => !s.lock).length, locked = !A.buy('st_fire').ok; A.s.ch = 5; const n1 = A.stock().filter(s => !s.lock).length; const st = A.stock().some(s => s.k === 'st_fire' && !s.lock); A.s.ch = 0; return locked && st && n1 > n0 + 10; }));

  // forage + quest
  const q = await ev(async () => { const A = game.adv; const n = await T.near('pip'); A.talkTo(n); await T.talk(0); const st = A.sideState('q_berries');
    const f = A.items.find(f => f.k === 'oran'); dbg.tp(f.x + 1.5, f.z); await T.run(0.6); const lab = A.interactable()?.label; game.onKey('KeyE'); const got = game.inv.oran; const again = A.ripe(f);
    for (const o of A.items.filter(o => dbg.DATA.GOODS[o.k].cat === 'Berries' && A.ripe(o)).slice(0, 3)) A.gather(o);
    const st2 = A.sideState('q_berries'); await T.run(1); const sub = game.ui3.sub.textContent; await T.near('pip'); A.talkTo(n); await T.talk(0);
    return { st, lab, got, again, st2, sub, st3: A.sideState('q_berries'), stone: game.inv.st_leaf }; });
  check('foraging yields berries and bushes regrow later', q.lab?.startsWith('Gather') && q.got === 2 && !q.again, q);
  check('side quests are accepted, tracked and rewarded', q.st === 'active' && q.st2 === 'ready' && q.sub.includes('Pip') && q.st3 === 'done' && q.stone === 1);

  // schedules
  const sch = await ev(async () => { const A = game.adv; dbg.tp(-8, 242); const w = A.byId.pip; w.t = 0; w.goal = null; w.place(w.home.x, w.home.z); await T.run(3); const moved = Math.hypot(w.pos.x - w.home.x, w.pos.z - w.home.z);
    const ivy = A.byId.ivy; dbg.time(23); ivy.t = 0; await T.run(6); const night = Math.hypot(ivy.pos.x - ivy.spot.n[0], ivy.pos.z - ivy.spot.n[1]); const pip = A.present(w), wren = A.present(A.byId.wren);
    const ground = A.npcs.filter(n => n.actor).every(n => Math.abs(n.actor.root.position.y - game.groundAt(n.pos.x, n.pos.z)) < 0.01); dbg.time(10); return { moved, night, pip, wren, ground }; });
  check('strollers walk around', sch.moved > 1, sch); check('villagers react to nightfall', sch.night < 0.5 && !sch.pip && sch.wren); check('characters stand on the ground', sch.ground);

  // trainers
  await ev(async () => { await T.stage(1, 0, ['blastoise', 'venusaur', 'raichu'], 20); T.fast(); game.ui3.learn = async () => -1; dbg.time(11); });
  const tr = await ev(async () => { const A = game.adv, n = A.byId.t7; await dbg.load(n.key); await dbg.loadAll(A.team(n.def.team, n.def.lv).map(m => m.id));
    dbg.tp(n.pos.x + Math.sin(n.yaw) * 11, n.pos.z + Math.cos(n.yaw) * 11); dbg.clearNear(60); await T.until(() => n.state === 'alert', 3); const alert = n.state; const h = n.pos.clone();
    await T.until('game.ui3.open', 6); const walked = h.distanceTo(n.pos); await T.talk(0); await T.until('!!game.battle', 5); return { alert, walked, fight: !!game.battle?.enemy.trainer, music: game.audio.track }; });
  check('trainers spot the player, walk over and battle', tr.alert === 'alert' && tr.walked > 2 && tr.fight && tr.music === 'trainer', tr);
  await ev(() => T.run(1.5)); await ev(() => game.world.render()); await shot('trainer', 1200);
  check('trainer Pokémon cannot be caught', await ev(async () => { const e = game.battle.enemy, n = game.inv.poke; game.inv.master = 1; game.setBall('master'); game.tryThrow(e); await T.run(0.6); return game.catchChance(e) === 0 && game.inv.master === 1 && !game.captures.length && game.inv.poke === n; }));
  const won = await ev(async () => { const c0 = game.adv.s.cash; await T.win(); await T.run(0.5); await T.talk(0); await T.run(1); game.growth.queue = []; return { cash: game.adv.s.cash - c0, beaten: !!game.adv.s.beaten.t7, left: game.creatures.some(c => c.trainer) }; });
  check('beating a trainer pays prize money', won.cash > 0 && won.beaten && !won.left, won);
  const re = await ev(async () => { const A = game.adv, n = A.byId.t7; await T.run(5); await T.near('t7', 5); await T.run(1); const calm = !game.battle && n.state === 'idle'; const early = A.canRematch('t7'); A.s.ch = 2; const later = A.canRematch('t7'); A.talkTo(n); await T.talk(0); await T.until('!!game.battle', 5); const f = !!game.battle?.enemy.trainer?.rematch; game.endBattle('flee'); return { calm, early, later, f, clean: !game.creatures.some(c => c.trainer) }; });
  check('beaten trainers stay beaten and offer rematches later', re.calm && !re.early && re.later && re.f && re.clean, re);

  // music
  const mu = await ev(async () => { const A = game.adv; A.s.free = 1; const out = {}; const at = { coast: [-150, 478], swamp: [-520, 520], canyon: [560, 270], grave: [-540, 140], snow: [-650, -300], volcano: [400, -215], village: [40, 478] };
    for (const k in at) { dbg.tp(...at[k]); await T.run(2.5); out[k] = game.audio.track; }
    const src = await (await fetch('assets/audio/sources.json')).text(); const names = [...Object.keys(dbg.MUSIC3.loops), ...dbg.MUSIC3.jingles]; const miss = [];
    for (const n of names) { if (!src.includes(n)) miss.push(n + ':src'); if (!(await fetch(`assets/audio/music/${n}.mp3`, { method: 'HEAD' })).ok) miss.push(n); }
    return { out, miss, names }; });
  check('each biome and village plays its own music', Object.entries(mu.out).every(([k, v]) => k === v), mu.out);
  check('all new tracks exist and are credited in sources.json', !mu.miss.length && ['village', 'trainer', 'rival', 'alpha', 'final', 'evolve'].every(k => mu.names.includes(k)), mu.miss);
  await page.keyboard.press('ShiftLeft');
  const xf = await ev(async () => { const a = game.audio; a.unlock(); a.music(null); a.music('coast', { fade: 0.1 }); for (let i = 0; i < 100 && a._track?.name !== 'coast'; i++) await new Promise(r => setTimeout(r, 50)); const old = a._track; for (const k of [...a._bufs.keys()]) if (k.endsWith('/swamp.mp3')) a._bufs.delete(k); a.music('swamp', { fade: 2 }); const held = a._track === old; for (let i = 0; i < 100 && a._track?.name !== 'swamp'; i++) await new Promise(r => setTimeout(r, 50)); return { held, now: a._track?.name, loop: a._track?.s.loop && a._track.s.loopStart > 0 }; });
  check('music crossfades and keeps loop points', xf.held && xf.now === 'swamp' && xf.loop, xf);
  done();
};
