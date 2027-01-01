// Expansion gameplay: spawning rules, shinies, status, balls, mounts, flight, collectibles, objectives, saving and every alpha boss.
export const query = '?play=1';
let fails = 0;
const check = (n, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n} ${info !== '' ? JSON.stringify(info) : ''}`); if (!ok) fails++; };
const only = process.env.ONLY;
export default async ({ ev, shot, adv, page }) => {
  await page.waitForTimeout(900);
  await ev(() => { dbg.freeze(); dbg.time(11); game.manual = true; game.timers = []; window.wild = () => game.creatures.filter(c => c.wild2); });

  if (!only || only === 'world') {
    // spawning across every region by day and night
    const seen = new Set(); let maxN = 0; const wrong = []; const per = {};
    const spots = await ev(() => { const o = {}; for (const s of game.x.layout) (o[s.reg] ||= []).push([s.x, s.z]); return Object.entries(o).flatMap(([r, l]) => [l[0], l[Math.floor(l.length / 2)]].map(p => [r, ...p])); });
    for (const t of [11, 22]) for (const [r, x, z] of spots) {
      const o = await ev(async ([x, z, t]) => { dbg.time(t); await game.x.warp(x, z, 0); dbg.advance(0.2, 10, false); const w = wild().filter(c => c.xslot && !c.xslot.route);
        return { ids: w.map(c => c.id), n: w.length, wrong: w.filter(c => !game.x.available(c.id) || (c.xslot.reg && c.sp.biome !== c.xslot.reg && !c.sp.also.includes(c.xslot.reg))).map(c => c.id) }; }, [x, z, t]);
      o.ids.forEach(i => seen.add(i)); maxN = Math.max(maxN, o.n); wrong.push(...o.wrong); per[r] = Math.max(per[r] || 0, o.n);
    }
    check('every region is populated', Object.values(per).every(n => n >= 3), per);
    check('spawns respect habitat and time', !wrong.length, wrong);
    check('population stays capped', maxN <= 16 && seen.size > 50, { maxN, species: seen.size });
    const w = await ev(async () => { const X = game.x; dbg.time(11); dbg.weather('clear'); const a = [X.available('goodra'), X.available('zapdos'), X.available('umbreon'), X.available('jolteon')]; dbg.weather('storm'); const b = [X.available('goodra'), X.available('zapdos')];
      await X.jump('storm'); dbg.advance(0.5, 10, false); const z = wild().some(c => c.id === 'zapdos'); dbg.weather('clear'); return { a, b, z }; });
    check('weather and time gating', w.a.join() === 'false,false,false,true' && w.b.join() === 'true,true' && w.z, w);
    const ro = await ev(async () => { await game.x.jump('koraidon'); const c = wild().find(c => c.id === 'koraidon'); if (!c) return null; c.restT = 0; c.graceT = 99; const p = c.pos.clone(); dbg.advance(3, 10, false); const far = game.x.roamers.find(r => r.id === 'zacian'); let f = 0; for (let i = 0; i < 8; i++) { const q = [far.x, far.z]; game.x.slow(0.5); f += Math.hypot(far.x - q[0], far.z - q[1]); } return { moved: c.pos.distanceTo(p), far: f }; });
    check('roaming legendaries travel', ro && ro.moved > 5 && ro.far > 3, ro);
    await ev(() => { const c = wild().find(c => c.id === 'koraidon'); c.restT = 5; game.ui.clearTransient(); }); await adv(0.5); await shot('w_roamer', 300);
  }

  if (!only || only === 'battle') {
    await ev(async () => { dbg.weather('clear'); dbg.time(11); await dbg.loadAll(['raichu', 'venusaur', 'tyranitar', 'glaceon', 'gardevoir']); dbg.noWild(); dbg.clearNear(3000); game.timers = []; game.inv = { poke: 20, great: 8, ultra: 3, potion: 5, dusk: 5, net: 5, quick: 5, master: 1 };
      window.duel = (a, e) => { if (game.battle) game.endBattle('x'); game.recall(true); game.timers = []; dbg.clearNear(200); game.party = [dbg.DATA.makeMon(a, 30)]; game.lead = 0; dbg.tp(10, 150, 0); const c = dbg.spawn(e, 10, 30); game.startBattle(c); game.passive = true; dbg.advance(1.2, 20, false); return game.battle; }; });
    const st = await ev(() => { const r = {}; let b = duel('raichu', 'tyranitar'); const e = b.enemy, a = game.ally;
      r.immune = !b.inflict(a, 'para'); r.burn = b.inflict(e, 'burn'); const h = e.mon.hp; dbg.advance(3, 20, false); r.dot = h - e.mon.hp; r.one = !b.inflict(e, 'poison');
      b.cure(e); const c0 = game.catchChance(e); b.inflict(e, 'poison'); r.catch = game.catchChance(e) > c0; b.cure(e);
      b.inflict(a, 'freeze'); b.command(0); dbg.advance(0.5, 20, false); r.held = a.cds[0] === 0; dbg.advance(1.5, 20, false); r.thaw = !a.status && a.cds[0] > 0;
      b.inflict(e, 'para'); e.cds[1] = 2; dbg.advance(1, 20, false); r.para = e.cds[1] > 1.3; game.endBattle('x'); r.cleared = !a.status && !e.status;
      b = duel('venusaur', 'tyranitar'); game.ally.mon.hp = 50; game.ally.mon.moves[0] = 'gigaDrain'; b.use(game.ally, b.enemy, 0); dbg.advance(2, 20, false); r.drain = game.ally.mon.hp - 50;
      game.inv.fullheal = 1; b.inflict(game.ally, 'burn'); dbg.advance(1.6, 20, false); r.fullheal = !game.ally.status && game.inv.fullheal === 0;
      let n = 0; for (let i = 0; i < 40; i++) { b.cure(b.enemy); b.enemy.mon.hp = b.enemy.mon.maxHp; b.damage(game.ally, b.enemy, dbg.DATA.MOVES.dynamicPunch, 0.2); if (b.enemy.status) n++; } r.proc = n; return r; });
    check('status effects work', st.immune && st.burn && st.dot > 0 && st.one && st.catch && st.held && st.thaw && st.para && st.cleared && st.drain > 0 && st.fullheal && st.proc > 0, st);
    await ev(() => { const b = duel('glaceon', 'tyranitar'); b.inflict(b.enemy, 'burn'); b.inflict(game.ally, 'poison'); }); await adv(0.8); await shot('b_status', 1500);
    const balls = await ev(() => { const b = duel('raichu', 'squirtle'); const e = b.enemy; const ch = k => { game.setBall(k); return game.catchChance(e); }; b.t = 20; const r = { poke: ch('poke'), net: ch('net'), duskDay: ch('dusk'), quickLate: ch('quick'), master: ch('master') }; b.t = 2; r.quick = ch('quick'); game.world.sky.time = 23; r.duskNight = ch('dusk'); game.world.sky.time = 11;
      game.setBall('poke'); const seq = []; for (let i = 0; i < 7; i++) { game.cycleBall(); seq.push(game.ballSel); } r.seq = seq.join(); game.setBall('master'); game.tryThrow(e); dbg.advance(8, 20, false); r.caught = !!game.dex.squirtle?.caught && game.inv.master === 0; return r; });
    check('specialty balls', balls.net > balls.poke * 2 && balls.quick > balls.quickLate * 2 && balls.duskNight > balls.duskDay * 2 && balls.master === 1 && balls.caught && balls.seq.includes('master'), balls);
    const sh = await ev(() => { game.passive = false; if (game.battle) game.endBattle('x'); dbg.clearNear(200); dbg.tp(10, 150, 0); game.x.shinyRate = 1; const c = game.x.make('gardevoir', 10, 142); game.x.shinyRate = undefined; c.graceT = 99; const hue = c.actor.u.uHue.value; game.forceCatch = true; game.setBall('poke'); game.tryThrow(c); dbg.advance(8, 20, false); game.forceCatch = undefined; const m = game.party.find(m => m.id === 'gardevoir'); return { hue, shiny: !!m?.shiny, name: m?.name }; });
    check('shiny spawns and can be caught', sh.hue !== 0 && sh.shiny, sh);
    await ev(() => { game.x.enabled = true; game.x.tick = 1e9; });
  }

  if (!only || only === 'mount') {
    await ev(async () => { if (game.battle) game.endBattle('x'); game.passive = false; dbg.noWild(); game.x.enabled = true; game.x.tick = 1e9; dbg.clearNear(3000); game.timers = []; game.x.s.mounts = {}; dbg.tp(0, 170, 0); await dbg.loadAll(Object.keys(dbg.MOUNTS)); });
    await page.keyboard.press('KeyB'); await page.keyboard.press('KeyE'); await adv(0.2, false); check('B switches mount, E rides it', await ev('game.player.mountKind') === 'luxray');
    await page.keyboard.press('KeyE'); await adv(0.2, false);
    const y0 = await ev('game.player.pos.y'); await page.keyboard.press('KeyV'); await adv(1.5, false);
    check('V takes flight', await ev('game.player.mountFly') && await ev('game.player.pos.y') > y0 + 8);
    const y1 = await ev('game.player.pos.y'); await page.keyboard.down('Space'); await adv(1.5, false); await page.keyboard.up('Space'); const y2 = await ev('game.player.pos.y');
    await page.keyboard.down('KeyC'); await adv(1, false); await page.keyboard.up('KeyC'); const y3 = await ev('game.player.pos.y'); check('climb and descend', y2 > y1 + 10 && y3 < y2 - 5, [y1, y2, y3]);
    const z0 = await ev('game.player.pos.z'); await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW'); await adv(2); await shot('m_fly', 1200); await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
    check('flying is fast', z0 - await ev('game.player.pos.z') > 50);
    await page.keyboard.press('KeyE'); await adv(6, false); check('E lands', await ev('!game.player.mount && Math.abs(game.player.pos.y - game.groundAt(game.player.pos.x, game.player.pos.z)) < 1'));
    const all = await ev(() => { const P = game.player, bad = []; for (const k in dbg.MOUNTS) { const D = dbg.MOUNTS[k]; P.clearMount(); if (D.kind === 'water') dbg.tp(200, 110, -1.57); else dbg.tp(0, 170, 0); P.toggleMount(k); const p = P.pos.clone(); game.keys.KeyW = true; dbg.advance(2, 20, false); game.keys.KeyW = false; if (P.mountKind !== k || P.pos.distanceTo(p) < 10 || P.actor.root.position.distanceTo(P.mount.root.position) > 8) bad.push(k); } P.clearMount(); return bad; });
    check('every mount can be ridden', !all.length, all);
  }

  if (!only || only === 'quest') {
    const q = await ev(async () => { game.player.clearMount(); game.x.enabled = true; game.x.tick = 0; game.flags.x = null; game.clearWorld(); game.populate(); dbg.tp(10, 150, 0); const X = game.x; const n = X.shards.length; const u0 = game.inv.ultra || 0;
      for (let i = 0; i < 5; i++) { const s = X.shards[0]; dbg.tp(s.x, s.z); dbg.advance(0.1, 10, false); }
      const r = { n, got: game.inv.shard, quest: !!X.s.quests.shard5, reward: game.inv.ultra - u0 };
      const c = X.camps[0]; dbg.tp(c.pos.x, c.pos.z); dbg.advance(0.6, 10, false); game.party[0].hp = 1; game.interact(); r.camp = !!X.s.found[c.id] && game.party[0].hp === game.party[0].maxHp && X.s.camp === c.id;
      game.noSave = false; game.save(); game.noSave = true; game.flags = {}; game.load(); r.saved = Object.keys(X.s.shards).length === 5 && !!X.s.found[c.id]; localStorage.clear(); return r; });
    check('shards, objectives, camps and saving', q.n >= 25 && q.got === 5 && q.quest && q.reward >= 5 && q.camp && q.saved, q);
    await ev(() => { const s = game.x.shards[3]; dbg.tp(s.x + 5, s.z + 5, Math.atan2(5, 5)); game.ui.clearTransient(); }); await adv(0.5); await shot('q_shard', 200);
    // walk every trail with the real controller
    const tr = await ev(() => { dbg.noWild(); dbg.clearNear(3000); const P = game.player, orig = P.update.bind(P), bad = [];
      for (const t of dbg.TER.trails) { const path = t.pts; P.clearMount(); dbg.tp(path[0][0], path[0][1]); P.toggleMount('arcanine'); let i = 1, time = 0, last = 0, best = 0;
        P.update = (dt, y) => { while (i < path.length - 1 && Math.hypot(path[i][0] - P.pos.x, path[i][1] - P.pos.z) < 5) i++; const dx = path[i][0] - P.pos.x, dz = path[i][1] - P.pos.z, d = Math.hypot(dx, dz) || 1; P.input = { x: dx / d, y: dz / d, world: true, sprint: false }; orig(dt, y); };
        while (time < 90) { P.update(0.05, 0); time += 0.05; if (i > best) { best = i; last = time; } if (time - last > 5) break; const e = path[path.length - 1]; if (Math.hypot(e[0] - P.pos.x, e[1] - P.pos.z) < 8) break; }
        const e = path[path.length - 1]; if (Math.hypot(e[0] - P.pos.x, e[1] - P.pos.z) >= 8) bad.push(`${t.id}@${i}/${path.length} (${P.pos.x | 0},${P.pos.z | 0})`); }
      P.update = orig; P.input = { x: 0, y: 0 }; P.clearMount(); return { n: dbg.TER.trails.length, bad }; });
    check(`all ${tr.n} trails rideable end to end`, !tr.bad.length, tr.bad);
  }

  if (!only || only === 'boss') {
    await ev(() => { game.x.enabled = true; game.x.tick = 0; game.flags.x = null; game.clearWorld(); game.populate(); game.mode = 'play'; });
    const ids = process.env.BOSS ? [process.env.BOSS] : await ev('Object.keys(dbg.X.ALPHAS)');
    for (const [k, id] of ids.entries()) {
      await page.waitForTimeout(k ? 3500 : 0); await ev(async id => { dbg.weather('clear'); await game.x.jump(id); game.ui.clearTransient(); }, id);
      await adv(0.5); await shot(`a_${id}_0`, 200);
      await page.keyboard.down('KeyW'); for (let i = 0; i < 30 && !(await ev('!!game.cine')); i++) await adv(0.1, false); await page.keyboard.up('KeyW');
      const intro = await ev('!!game.cine'); await adv(2.6); await shot(`a_${id}_1`, 900); await adv(3, false);
      check(`${id}: intro leads into battle`, intro && await ev('game.battle?.enemy.id') === id);
      let out;
      for (let i = 0; i < 50; i++) {
        out = await ev(catchIt => { for (let s = 0; s < 100; s++) { const b = game.battle; if (!b) break;
            if (game.ui.isOpen) { const i = game.party.findIndex(m => m.hp > 0); game.ui.closeMenu(); game.setLead(i); }
            if (game.ally && s % 10 === 0) { if (catchIt && b.enemy.mon.hp < b.enemy.mon.maxHp * 0.3) { game.forceCatch = true; game.setBall('ultra'); game.tryThrow(b.enemy); } else for (const i of [3, 2, 1, 0]) if (game.ally.cds[i] <= 0) { b.command(i); break; }
              if (Math.random() < 0.25) game.doDodge(); if (game.ally.mon.hp < game.ally.mon.maxHp * 0.3) game.usePotion(game.party.indexOf(game.ally.mon)); }
            game.step(1 / 20); }
          return { mode: game.mode, on: !!game.battle, hp: game.battle?.enemy.mon.hp, ph: game.battle?.phase }; }, k === 1);
        if (i === 1) { await adv(0.05); await shot(`a_${id}_2`, 2500); }
        if (!out.on || out.mode !== 'play') break;
      }
      const r = await ev(id => { game.forceCatch = undefined; return { done: !!game.x.s.alphas[id], caught: !!game.dex[id]?.caught, t: game.lastBossT, fainted: game.party.filter(m => m.hp <= 0).length }; }, id);
      check(`${id}: ${k === 1 ? 'caught' : 'defeated'} by bot`, r.done && r.caught, { ...r, ...out });
      await adv(2, false);
    }
  }
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); if (fails) process.exitCode = 1;
};
