// Nuzlocke mode.
import { suite, setup4, pad } from '../x4lib.mjs';
export const query = '';
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite();
  await pad(ev); await ev(() => G.tap('A', 'A')); await ev(() => G.tap('Down', 'Right', 'Down', 'A'));
  check('Nuzlocke toggles separately from difficulty', await ev(() => { const o = game.ui3.modal.o; return o.nuz && o.diff === 'hard' && game.ui3.modal.rows.length === 6; }));
  await ev(() => G.tap('Down', 'Down', 'Down', 'A')); await shot('setup_nuz', 300); await ev(() => G.tap('Down', 'A')); await setup4(ctx);
  check('run starts with the chosen rules', await ev(() => { const n = game.adv.s.nuz; return game.adv.s.diff === 'hard' && n.dupes && n.shiny && n.nick; }));
  check('no Revives at the start or in the world', await ev(() => !game.inv.revive && !game.pickups.some(p => p.kind === 'revive')));
  await ev(async () => { if (game.cine) game.cine.t = 99; await T.until('game.ui3.modal?.kind === "naming"', 5); });
  await ev(() => G.tap('Down', 'A', 'Right', 'A')); await shot('naming', 300); await ev(() => G.tap('RB')); await ev(() => T.run(0.3));
  check('nicknames can be typed with a controller', await ev(() => game.party[0].name === 'Bc' && game.party[0].nick === 'Bc'), await ev(() => game.party[0].name));
  await ev(() => { G.off(); game.nuz.queue.push(game.party[0]); game.party[0].nick = null; return T.until('game.ui3.modal?.kind === "naming"', 5); });
  await page.keyboard.type('Wasd'); await page.keyboard.press('Enter'); await ev(() => T.run(0.3));
  check('nicknames can be typed on a keyboard', await ev(() => game.party[0].name === 'Wasd'));
  check('nicknames survive evolution', await ev(() => dbg.GROW.applyEvolution({ ...game.party[0] }, 'raichu').name === 'Wasd'));

  const areas = await ev(() => { const n = {}; for (const s of [...game.slots, ...game.x.slots]) { const a = dbg.NUZ.areaAt(s.x, s.z).id; n[a] = (n[a] || 0) + 1; } return { n, empty: dbg.NUZ.AREAS.filter(a => !(n[a.id] >= 2)).map(a => a.id), wrong: dbg.NUZ.AREAS.filter(a => dbg.NUZ.areaAt(a.x, a.z) !== a).map(a => a.id) }; });
  check('every named area has wild Pokémon', !areas.empty.length && !areas.wrong.length, areas);

  const st = await ev(() => { const A = game.adv, out = []; dbg.STORY.CHAPTERS.forEach((c, i) => c.steps.forEach((t, j) => { A.s.ch = i; A.s.st = j; if (A.step.k === 'catch' || /catch/i.test(A.step.text)) out.push(A.step.text); })); A.s.ch = 0; A.s.st = 1; return { out, q: game.x.quests().filter(q => /catch/i.test(q.desc) && !/legendary|alpha/.test(q.desc)).map(q => q.desc), side: A.side('q_research').desc }; });
  check('no objective requires catching', !st.out.length && !st.q.length && !/catch/i.test(st.side), st);

  await ev(() => { game.adv.s.nuz.nick = false; game.passive = true; game.noStatus = true; game.fastCatch = true; });
  const enc = await ev(async () => { const N = game.nuz; let b = await T.duel('raichu', 10); const dupe = !b.enemy.nuzOk && !Object.keys(N.s.areas).length && game.catchChance(b.enemy) === 0; game.endBattle('x');
    b = await T.duel('eevee', 10); const first = b.enemy.nuzOk; const a = N.s.areas[first]; game.forceCatch = true; game.tryThrow(b.enemy); await T.until('game.party.length === 2 && !game.battle', 15); await T.run(3);
    b = await T.duel('bulbasaur', 10); const balls = game.inv.poke; game.tryThrow(b.enemy); const blocked = game.inv.poke === balls && game.catchChance(b.enemy) === 0; game.endBattle('x');
    const c = game.x.make('bulbasaur', 10, 140, { shiny: true, level: 10 }); const shiny = N.can(c) && N.meet(c); N.s.shiny = false; const c2 = game.x.make('bulbasaur', 12, 140, { shiny: true, level: 10 }); const noShiny = !N.can(c2); N.s.shiny = true; game.removeCreature(c); game.removeCreature(c2);
    N.s.dupes = false; const c3 = game.spawn('pikachu', 100, -70, 10); const noDupes = N.can(c3); N.s.dupes = true; game.removeCreature(c3);
    return { dupe, first, got: a?.got, met: game.party[1]?.met, blocked, shiny, noShiny, noDupes, adv: game.adv.s.n === 1 || game.adv.s.st > 1 }; });
  check('duplicates are skipped when that rule is on', enc.dupe && enc.noDupes, enc);
  check('the first encounter in an area can be caught', enc.first && enc.got === 1 && enc.met, enc);
  check('later encounters in that area cannot', enc.blocked);
  check('shiny bonus follows its rule', enc.shiny && enc.noShiny);
  await ev(async () => { game.forceCatch = undefined; await T.duel('squirtle', 10); game.world.render(); }); await shot('fight_tag', 300);
  await ev(async () => { await T.win(); await T.run(1); game.world.render(); }); await shot('hud', 300);

  const death = await ev(async () => { game.inv.revive = 2; game.adv.give({ items: { revive: 1 } }); const b = await T.duel('squirtle', 10); const m = game.ally.mon; m.hp = 0; b.faint(game.ally); await T.until('game.ui.isOpen', 5); game.ui.closeMenu(); game.setLead(0);
    const gone = !game.party.includes(m) && game.nuz.s.dead.length === 1; game.endBattle('x'); game.healAll(); await T.run(0.2); game.inv.revive = 1; const rev = game.x.useItem('revive', 0); game.adv.s.ch = 2; const stock = game.adv.stock().some(s => s.k === 'revive'); game.adv.s.ch = 0; await T.run(0.2);
    return { gone, still: !game.party.includes(m), rev, stock, left: game.inv.revive || 0, d: game.nuz.s.dead[0] }; });
  check('fainted Pokémon are gone for good', death.gone && death.still && death.d.by === 'Squirtle', death);
  check('Revives are disabled everywhere', !death.rev && !death.stock && !death.left, death);
  await ev(() => { game.nuz.s.dead.push({ id: 'charmander', name: 'Blaze', lv: 14, from: 10, by: 'Kai’s Squirtle', at: 'Clover Fields', met: 'Base Camp', ch: 'Ch. 1' }); game.openMenu('journal'); }); await shot('memorial', 600);
  await pad(ev); await ev(() => G.tap('Down', 'A')); check('memorial is browsable with a controller', await ev(() => game.ui._fid?.startsWith('n4:') && document.querySelectorAll('.pk-mem .grave').length === 2));
  await ev(() => { game.ui._focus('n4:camp'); }); await shot('areas', 300);
  await ev(() => game.ui._setTab('map')); await shot('map', 600); await ev(() => { game.ui.closeMenu(); G.off(); });

  const resc = await ev(async () => { game.box.push(dbg.DATA.makeMon('bulbasaur', 12)); await dbg.load('bulbasaur'); const b = await T.duel('squirtle', 10); game.ally.mon.hp = 0; b.faint(game.ally); await T.until('game.mode === "dead"', 5); game.ui._end.at = 0; game.ui._endDone(); await new Promise(r => setTimeout(r, 900)); return game.party.map(m => m.id).join(); });
  check('Box reserves step in after a wipe', resc === 'bulbasaur', resc);
  await ev(async () => { game.ui3.fast = false; const b = await T.duel('squirtle', 10); game.ally.mon.hp = 0; b.faint(game.ally); await T.until('game.ui3.modal?.kind === "summary"', 5); });
  await shot('run_over', 1500);
  check('wiped slot cannot recover a stale backup', await ev(()=>game.training.slot==='classic' && !localStorage.getItem('skyreach-save-v1-classic-backup')));
  check('losing everyone ends the run with a summary', await ev(() => game.mode === 'dead' && /Run Over/.test(game.ui3.layer.textContent) && !localStorage.getItem('skyreach-save-v1-classic')));
  await pad(ev); await ev(() => G.tap('A')); await page.waitForFunction('game.mode === "play"');
  check('New Run restarts with the same rules', await ev(() => game.party.length === 1 && game.adv.s.diff === 'hard' && game.nuz && !game.nuz.s.dead.length && game.nuz.s.dupes));
  await ev(async () => { const s = { party: game.party, box: [], inv: game.inv, dex: game.dex, flags: { adv: { ...game.adv.s } } }; delete s.flags.adv.nuz; delete s.flags.adv.diff; localStorage.setItem('skyreach-save-v1-classic', JSON.stringify(s)); await game.start('continue','classic'); });
  check('older saves load with Nuzlocke off', await ev(() => !game.nuz && game.adv.s.nuz === null));
  done();
};
