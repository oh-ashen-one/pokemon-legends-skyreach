// Expanded main story: starters, cult interludes, set pieces, choices, allies and endings.
import { suite, setup4, pad, driver } from '../x4lib.mjs';
export const query = '?play=1&story=1&x4=1&save=1';
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite(); await setup4(ctx); await driver(ev);
  await ev(() => { game.adv.saga.noEvents = true; game.adv.noAggro = true; dbg.freeze(); });
  // starters
  await ev(async () => { await T.near('prof'); game.adv.talkTo(game.adv.byId.prof); await T.talk('more'); await T.until('game.ui3.modal?.kind==="starter"', 5); });
  check('starter picker offers many partners', await ev(() => game.ui3.modal.n >= 18)); await shot('starters', 600);
  await pad(ev); await ev(() => G.tap('Down', 'Right', 'A')); await ev(() => { G.off(); return T.talk(); });
  check('a new starter can be chosen with a controller', await ev(() => game.adv.s.starter === 'fennekin' && game.party[1].id === 'fennekin'), await ev(() => game.adv.s.starter));
  check('Kai counters the chosen starter', await ev(() => { const t = game.adv.rivalTeam('r1'); return dbg.DATA.evoRoot(t[t.length - 1].id) === 'froakie'; }));

  const D = await ev(() => { const { INTERLUDES, CHOICES, ENDINGS } = dbg.STORY4, { CHAPTERS } = dbg.STORY; const kinds = INTERLUDES.filter(i => i.ch >= 1 && i.ch <= 7).map(i => i.steps.find(s => s.k === 'piece')?.kind);
    return { placed: INTERLUDES.every(i => i.st >= 0), kinds, hideouts: INTERLUDES.flatMap(i => i.steps).filter(s => s.k === 'raid').length, ends: Object.keys(ENDINGS).length, ch: CHAPTERS.length }; });
  check('every guardian chapter has its own set piece', D.placed && D.kinds.length === 7 && new Set(D.kinds).size === 7 && D.kinds.every(Boolean), D.kinds);
  check('the cult holds several hideouts', D.hideouts >= 6);

  // Play every interlude in order on one save.
  const run = await ev(async () => { const A = game.adv, S = A.saga, errs = []; await T.stage(0, 9, ['charizard', 'blastoise', 'venusaur', 'garchomp'], 60); S.noEvents = true; A.noAggro = true; S.init(); A.s.x4.inter = {};
    const keep = S.s; let fought = 0;
    for (const I of dbg.STORY4.INTERLUDES) { const st = { inter: { ...keep.inter }, ch: { ...keep.ch }, allies: { ...keep.allies } }; Object.assign(S.s, st);
      await T.stage(I.ch, I.st, ['charizard', 'blastoise', 'venusaur', 'garchomp'], 60); S.noEvents = true; A.noAggro = true; Object.assign(S.s, st); S.s.inter[I.id] = 0; if (I.ch === 8) dbg.tp(dbg.L.summit.x + 20, dbg.L.summit.z); A.enterStep(true);
      for (const t of I.steps) { if (A.step !== t) { errs.push('expected ' + t.key + ' got ' + A.step?.key); break; } const e = await T.doStep(t, 0); if (e) { errs.push(e); break; } }
      if (I.ch < 8 && A.step !== A.classic) errs.push('did not return to classic ' + I.id);
      Object.assign(keep, { inter: { ...S.s.inter }, ch: { ...S.s.ch }, allies: { ...S.s.allies }, end: S.s.end }); }
    return { errs, keep, js: T.errs }; });
  check('all nine interludes play through and hand back to the main story', !run.errs.length && !run.js.length, [run.errs, run.js.slice(0, 3)]);
  check('merciful choices earn allies and the Dawn ending', run.keep.end === 'dawn' && ['rook', 'kai', 'morwen'].every(a => run.keep.allies[a]), run.keep);

  const C = await ev(async () => { const A = game.adv, S = A.saga; await T.stage(3, 0); S.noEvents = true; A.noAggro = true; const base = S.team(['houndoom', 'absol', 'gengar'], 30, { cmd: 1 }).length, g0 = S.team(['houndoom', 'absol'], 30, { grunt: 1 }).length;
    S.decide('rook', 'jail'); S.decide('morwen', 'exile'); S.decide('heart', 'keep'); S.decide('kai', 'push'); S.decide('oath', 'listen');
    const line = S.lines(dbg.STORY4.INTERLUDES[2].steps[0].say).map(l => l.who).join(); const react = S.react(A.byId.moss);
    const cut = S.team(['houndoom', 'absol', 'gengar'], 30, { cmd: 1 }).length; S.decide('fate', 'seal'); const w = S.s.end; S.decide('fate', 'claim'); const c = S.s.end;
    game.save(); await game.start('continue'); await T.run(0.5); return { line, react, cut: base - cut, w, c, kept: S.s.ch.rook === 'jail' && !!S.s.allies.jenny }; });
  check('choices change dialogue, allies and villager reactions', /Jenny/.test(C.line) && !/Rook/.test(C.line) && !!C.react && C.cut === 1, C);
  check('other paths lead to the Warden and Crown endings', C.w === 'warden' && C.c === 'crown');
  check('choices survive saving and loading', C.kept);

  // failing and retrying a set piece, and resuming mid-interlude
  const F = await ev(async () => { const A = game.adv, S = A.saga; await game.x.jump('vents'); await T.run(0.5); const R = S.runs.get(A.step.key); await T.at(R.site[0], R.site[1], 2); R.cool = 0; await T.until('game.ui3.open', 5); await T.talk(0); await T.until(() => S.piece, 5); const t0 = S.piece.total; S.piece.left = 0.1; await T.until('game.ui3.open', 5); const failed = !S.piece; await T.talk(0); await T.until(() => S.piece, 5); const retry = !!S.piece && S.piece.total > t0;
    game.noSave = false; game.save(); await game.start('continue'); await T.run(0.5); return { failed, retry, resumed: A.step?.kind === 'rush' && !S.piece }; });
  check('failed set pieces can be retried and resume after loading', F.failed && F.retry && F.resumed, F);

  // endings
  for (const [j, e] of [['ending', 'dawn'], ['ending-crown', 'crown']]) {
    const r = await ev(async j => { const A = game.adv; await game.x.jump(j); await T.until('game.ui3.modal?.kind==="talk"', 20); const said = await T.talk(); await T.until('game.ui3.modal?.kind==="summary"', 10); return { said: said.join(' '), cls: document.querySelector('.pk-sum')?.className }; }, j);
    await shot(j, 900); check(`${e} ending plays its own scene`, r.cls?.includes('end-' + e) && (e === 'dawn' ? /Dawnbringer/ : /Magnificent/).test(r.said), r.cls);
    await ev(async () => { game.ui3.nav('ok'); await T.until('game.ui3.modal?.kind==="credits"', 5); game.ui3.nav('back'); await T.until('!game.adv.busy', 10); });
  }
  check('the postgame campaign follows the ending', await ev(() => game.adv.s.done && game.adv.step?.key === 'p1.0'));
  await ev(async () => { await game.x.jump('choice'); await T.run(1); game.openMenu('journal'); }); await shot('journal', 500);
  check('no script errors', await ev(() => !T.errs.length), await ev(() => T.errs.slice(0, 3)));
  done();
};
