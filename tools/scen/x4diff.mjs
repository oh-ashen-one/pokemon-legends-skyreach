// Difficulty levels: setup screen, settings, and every effect.
import { suite, setup4, pad } from '../x4lib.mjs';
export const query = '';
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite();
  await page.keyboard.press('Enter'); await page.waitForTimeout(300); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  check('new game opens the setup screen on Medium', await ev(() => game.ui3.modal?.kind === 'setup' && game.ui3.modal.o.diff === 'medium' && game.mode === 'title'));
  await shot('setup', 400);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  check('backing out returns to the title menu', await ev(() => !game.ui3.open && game.ui._tstage === 'menu'));
  await pad(ev); await ev(() => G.tap('A')); await ev(() => G.tap('Down', 'Right', 'Right'));
  check('controller picks Extremely Hard', await ev(() => game.ui3.modal?.o.diff === 'extreme')); await shot('setup_extreme', 300);
  await ev(() => G.tap('Up', 'A')); await setup4(ctx); await ev(() => G.off());
  check('the run starts on the chosen difficulty', await ev(() => game.adv.s.diff === 'extreme'));
  await ev(async () => { if (game.cine) game.cine.t = 99; await T.run(0.5); game.openMenu('settings'); }); await pad(ev);
  await ev(() => { game.ui._focus('s:diff'); return G.tap('Left'); });
  check('difficulty changes in Settings with a controller', await ev(() => game.adv.s.diff === 'hard')); await shot('settings', 500);
  await ev(() => { G.off(); game.ui.closeMenu(); game.save(); });
  check('difficulty is saved', await ev(() => JSON.parse(localStorage.getItem('skyreach-save-v1-classic')).flags.adv.diff === 'hard'));
  await ev(async () => { const s = JSON.parse(localStorage.getItem('skyreach-save-v1-classic')); delete s.flags.adv.diff; localStorage.setItem('skyreach-save-v1-classic', JSON.stringify(s)); await game.start('continue','classic'); });
  check('older saves load on Medium', await ev(() => game.adv.s.diff === 'medium' && game.adv.diff === dbg.DIFF.DIFFS.medium));

  const R = await ev(async () => {
    await T.stage(3, 0, ['blastoise', 'charizard', 'venusaur'], 30); game.adv.noAggro = true; game.passive = true; game.noStatus = true; const out = {};
    for (const d of dbg.DIFF.DIFF_IDS) { game.adv.s.diff = d; const b = await T.duel('snorlax'), cx = b.cx, a = game.ally, e = b.enemy, mv = dbg.DATA.MOVES.tackle;
      const o = out[d] = { dmg: cx.mod(e, a, mv, 100, 1), taken: cx.mod(a, e, mv, 100, 1) };
      const tm = game.adv.team(['tyranitar', 'krookodile', 'excadrill'], 28); o.lv = tm.at(-1).level; o.team = tm.length;
      cx.threats = []; cx.threat(0.45, null, 0); cx.onDodge(); o.dodge45 = cx.perfects; cx.lastPerfect = -9; cx.perfects = 0; cx.threats = []; cx.threat(0.6, null, 0); cx.onDodge(); o.dodge60 = cx.perfects; cx.threats = []; cx.threat(0.36, null, 0); cx.lastPerfect = -9; cx.perfects = 0; cx.onDodge(); o.dodge36 = cx.perfects;
      game.inv.potion = 50; let n = 0; for (let i = 0; i < 20; i++) { game.potionAt = 0; a.mon.hp = 5; game.usePotion(0); if (a.mon.hp > 5) n++; } o.items = n; game.inv.hyper = 5; game.potionAt = 0; a.mon.hp = 5; o.hyper = game.x.useItem('hyper', 0);
      o.cap = game.adv.levelCap(); o.boss = game.adv.bossLevel('mewtwo');
      game.endBattle('x'); game.timers = [];
      const t = await T.trainer(['tyranitar', 'krookodile', 'excadrill'], 30); o.sw = t.enemy.trainer.maxSwitch; game.passive = false; t.enemy.busy = 0; t.enemy.mon.hp = Math.round(t.enemy.mon.maxHp * 0.2); const h = t.enemy.mon.hp; t.cx.maybeSwitch(0.1); o.pot = t.enemy.mon.hp > h; game.passive = true; game.endBattle('x'); }
    return out; });
  const L = ['easy', 'medium', 'hard', 'extreme'].map(k => R[k]), up = k => L.every((o, i) => !i || o[k] > L[i - 1][k]), dn = k => L.every((o, i) => !i || o[k] < L[i - 1][k]);
  check('Medium is unchanged', R.medium.dmg === 100 && R.medium.taken === 100 && R.medium.lv === 29 && R.medium.team === 3 && R.medium.items === 20 && R.medium.sw === 1 && R.medium.boss === 31, R.medium);
  check('enemy damage rises with difficulty', up('dmg'), L.map(o => o.dmg)); check('enemy toughness rises with difficulty', dn('taken'), L.map(o => o.taken));
  check('trainer levels rise with difficulty', up('lv'), L.map(o => o.lv)); check('trainer teams grow with difficulty', up('team'), L.map(o => o.team));
  check('healing items are limited on harder settings', R.hard.items < 20 && R.extreme.items < R.hard.items && !R.hard.hyper && R.medium.hyper, L.map(o => o.items));
  check('perfect dodge window narrows', R.easy.dodge60 && !R.medium.dodge60 && R.medium.dodge45 && !R.hard.dodge45 && R.hard.dodge36 && !R.extreme.dodge36);
  check('Hard and above: more switching and trainer potions', !R.medium.pot && R.hard.pot && R.extreme.pot && R.hard.sw > R.medium.sw);
  check('only Extremely Hard caps levels', R.hard.cap === 80 && R.extreme.cap < 40, R.extreme.cap);
  const cap = await ev(() => { const m = game.party[0]; game.giveExp(1e6, m); game.inv.candy = 1; const c = game.x.useItem('candy', 0); return { lv: m.level, cap: game.adv.levelCap(), c }; });
  check('experience and Rare Candy stop at the cap', cap.lv === cap.cap && !cap.c, cap);
  const boss = await ev(async () => { await game.adv.jump('mewtwo-story'); game.adv.s.diff = 'extreme'; await T.run(0.5); game.x.startAlpha(game.x.alphas.find(a => a.id === 'mewtwo')); await T.until('!!game.battle && !!game.ally', 12); game.godMode = true; game.passive = false; const b = game.battle; b.cx.mech.cd = 999; b.cx.mech.rest(10); const rest = b.cx.mech.cd; b.cx.mech.cd = 999; await T.until(() => b.cx.stats.chain > 0, 60); return { rest, chains: b.cx.stats.chain || 0 }; });
  check('bosses chain attacks faster', boss.rest < 10 && boss.chains > 0, boss);
  await ev(() => { game.world.render(); }); await shot('boss_hud', 300);
  done();
};
