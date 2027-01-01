// Postgame campaign, double battles, gyms, league, multi-part quests and legendary hunts.
import { suite, setup4, pad, driver } from '../x4lib.mjs';
export const query = '?play=1&story=1&x4=1';
const TEAM = ['charizard', 'garchomp', 'lucario', 'gardevoir', 'tyranitar', 'greninja'];
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite(); await setup4(ctx); await driver(ev);
  await ev(async team => { T.post = async (lv = 65) => { await T.stage(8, 0, team, lv, true); game.adv.saga.noEvents = true; game.adv.noAggro = true; game.adv.saga.sync(); }; await T.post(); }, TEAM);
  check('three postgame chapters follow the ending', await ev(() => dbg.STORY4.POST.length >= 3 && game.adv.step.key === 'p1.0' && /Postgame 1/.test(game.adv.saga.head())));

  // double battle
  const D = await ev(async () => { const A = game.adv, S = A.saga; await game.x.jump('doubles'); S.decide('kai', 'trust'); const R = S.runs.get(A.step.key); await T.at(R.n.pos.x, R.n.pos.z, 2.5); await dbg.load(R.n.key); R.n.show(); if (!A.busy) A.talkTo(R.n); await T.talk(); await T.until('!!game.battle', 10);
    const b = game.battle, X = b.cx.dbl; game.godMode = true; await T.until(() => X.mate && X.foe, 6); const four = !!(X.mate && X.foe && b.ally && b.enemy); await T.run(12); dbg.advance(0.05);
    window.X4 = X; return { four, hits: X.stats.mateHits, foe: X.stats.foeHits, power: X.D.power, hud: b.cx.extra(), distinct: X.foe?.mon !== b.enemy.mon }; });
  await shot('doubles', 500);
  check('Kai fights beside you in a two-on-two battle', D.four && D.distinct && D.hits > 0 && D.foe > 0 && D.power > 1, D);
  const D2 = await ev(async () => { const b = game.battle, X = X4; const m = X.mate; m.mon.hp = 0; b.faint(m); const down = !X.mate && !b.over; await T.until(() => X.mate, 8); const back = !!X.mate;
    for (const q of b.cx.trainer.team) if (q !== b.enemy.mon && q !== X.foe?.mon) q.hp = 0; if (!X.foe) X.sendFoe(); const f = X.foe.mon; await T.kill(); await T.until(() => !b.over, 5); const promoted = b.enemy.mon === f; const mate = X.mate; await T.slay(); await T.settle(); game.godMode = false; return { down, back, promoted, clean: !mate.alive && !game.adv.saga.kai }; });
  check('partners are replaced, the last foe is promoted, and the field clears', Object.values(D2).every(Boolean), D2);

  // whole postgame
  const P = await ev(async () => { await T.post(); const A = game.adv, S = A.saga, errs = []; for (const c of dbg.STORY4.POST) for (const t of c.steps) { if (A.step !== t) { errs.push('expected ' + t.key); break; } const e = await T.doStep(t); if (e) { errs.push(e); break; } } if (errs.length) return { errs };
    return { errs, got: ['lugia', 'zamazenta', 'arceus'].every(i => game.dex[i]?.caught), fin: !A.step && !game.x.alphas.some(a => a.x4), etern: !A.finalA.hold4, js: T.errs }; });
  check('the Lugia, Zamazenta and Arceus chapters can be completed', !P.errs.length && P.got && P.fin && P.etern && !P.js.length, P);
  check('other legends roam after the story', await ev(() => game.adv.legendOpen('meloetta') && !game.adv.legendOpen('lugia') && game.x.lairs.some(l => l.id === 'meloetta')));

  // gyms and league
  const G = await ev(async team => { const A = game.adv, S = A.saga; await T.stage(1, 0, team, 60); S.noEvents = true; A.noAggro = true; const regs = new Set(dbg.STORY4.GYMS.map(g => g.reg));
    const locked = !S.gymOpen(dbg.STORY4.GYMS[6]); let n = await T.near('guide'); A.talkTo(n); const no = (await T.talk()).join();
    n = await T.near('erika'); A.talkTo(n); await T.talk(0); await T.until('!!game.battle', 10); const music = game.audio.track; await T.slay(); await T.settle();
    return { regs: regs.size, locked, no: /badges/.test(no), badge: !!S.s.badges.erika, music }; }, TEAM);
  check('each region has a gym and beating its leader earns a badge', G.regs === 7 && G.locked && G.no && G.badge, G);
  await ev(() => game.openMenu('journal')); check('badges show in the journal', await page.locator('.pk-badges .on').count() === 1); await ev(() => { document.querySelector('.pk-badges').scrollIntoView(); }); await shot('badges', 500); await ev(() => game.ui.closeMenu());
  const L = await ev(async () => { const A = game.adv, S = A.saga; await game.x.jump('league'); const n = await T.near('guide'); A.talkTo(n); await T.talk(0); const seen = [];
    for (let i = 0; i < 4; i++) { for (let k = 0; k < 50 && !game.battle; k++) { await T.talk(); await T.run(0.2); } if (!game.battle) break; seen.push(game.battle.enemy.trainer.name); if (i === 0) game.party[5].hp = 10; await T.slay(); }
    for (let k = 0; k < 50 && game.ui3.modal?.kind !== 'summary'; k++) { await T.talk(); await T.run(0.2); } return seen; });
  await shot('league', 900); await ev(() => T.settle());
  check('the League runs four rounds and crowns a champion', L.length === 4 && await ev(() => game.adv.saga.s.champ === 1 && !game.adv.saga.league), L);
  check('losing in the League ends the attempt', await ev(async () => { const A = game.adv, n = await T.near('guide'); A.talkTo(n); await T.talk(0); for (let k = 0; k < 50 && !game.battle; k++) { await T.talk(); await T.run(0.2); } game.endBattle('flee'); return !A.saga.league && !A.npcs.some(n => n.def.who === 'bruno'); }));

  // quests
  const Q = await ev(async () => { const A = game.adv, S = A.saga; await T.post(); S.s.post = { c: 3, s: 0 }; S.sync(); const errs = [];
    let n = await T.near('poppy'); A.talkTo(n); await T.talk(0); const acc = !!S.s.tales.t_ranch && S.s.track === 't_ranch';
    for (const q of [...dbg.STORY4.TALES, ...dbg.STORY4.HUNTS]) { if (!S.s.tales[q.id]) S.accept(q.id); for (const t of q.steps) { const e = await T.doStep(t); if (e) { errs.push(e); break; } } if (!S.s.tales[q.id].done) errs.push('unfinished ' + q.id); }
    return { acc, errs, gift: !!game.dex.ponyta?.caught, hunts: dbg.STORY4.HUNTS.every(h => game.dex[h.hunt]?.caught), js: T.errs.slice(0, 3) }; });
  check('every multi-part quest and legendary hunt can be finished', Q.acc && !Q.errs.length && Q.gift && Q.hunts && !Q.js.length, Q);
  await ev(async () => { await T.post(); game.adv.saga.s.post = { c: 3, s: 0 }; game.adv.saga.sync(); const n = await T.near('fuji'); game.adv.talkTo(n); await T.talk(); await T.until('game.ui3.modal?.kind==="list"', 5); }); await shot('hunts', 500);
  await pad(ev); await ev(() => G.tap('Down', 'A')); await ev(() => { G.off(); return T.talk(0); });
  check('hunts can be accepted with a controller and tracked from the journal', await ev(() => { const S = game.adv.saga; if (!S.s.tales.h_diancie) return false; game.openMenu('journal'); game.ui._activate('q:tale_h_diancie'); const off = !S.s.track; game.ui._activate('q:tale_h_diancie'); game.ui.closeMenu(); return off && S.s.track === 'h_diancie'; }));
  check('no script errors', await ev(() => !T.errs.length), await ev(() => T.errs.slice(0, 3)));
  done();
};
