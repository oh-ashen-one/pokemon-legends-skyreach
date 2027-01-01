// Jump links into the campaign content.
import { suite, setup } from '../x3lib.mjs';
export const query = '?jump=evolve&lock=0';
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite();
  await page.waitForFunction('window.jumped', null, { timeout: 40000 });
  await page.waitForFunction('!!game.cine', null, { timeout: 8000 }).catch(() => {}); await shot('j_evolve', 2500);
  check('?jump=evolve plays an evolution in real time', await ev(() => !!game.cine && game.story));
  await setup(ctx);
  const r = await ev(async () => { const out = {}; T.fast(); game.ui3.learn = async () => -1;
    for (const k of Object.keys(dbg.ADV.JUMPS3)) { try { if (game.ui.isOpen) game.ui.closeMenu(); await game.x.jump(k); const A = game.adv; let ok = game.story && (k === 'story' || dbg.STORY.REGION_ORDER.every(r => A.isOpen(r)));
        if (k === 'evolve') ok &&= await T.until('game.party[0].id==="charizard"', 6);
        if (k === 'eevee') ok &&= await T.until('game.ui.isOpen', 4);
        if (k === 'shop') { await T.until('game.ui3.open', 4); await T.talk(); ok &&= game.ui3.modal?.kind === 'shop'; }
        if (k === 'trainer' || k === 'rival') { if (k === 'rival') { const n = A.rival; dbg.tp(n.pos.x + 8, n.pos.z); } await T.until('game.ui3.open', 10); await T.talk(); ok &&= await T.until('!!game.battle?.enemy.trainer', 6); }
        if (k === 'teamup') ok &&= await T.until('!!game.battle && game.bond===1', 5);
        if (k === 'cores' || k === 'rampage') ok &&= await T.until(() => A.cores.some(o => o.c), 8);
        if (k === 'awaken') { await T.until('game.ui3.open', 10); await T.talk(); ok &&= await T.until(() => A.finalA?.c, 8); }
        if (k === 'finale') { await T.until('game.ui3.open', 10); await T.talk(); await T.until('game.ui3.modal?.kind==="credits"', 5); game.ui3.nav('back'); ok &&= await T.until(() => A.s.done && !A.busy, 10); }
        if (k === 'eternatus' || k.endsWith('-story')) { const id = k.split('-')[0]; ok &&= await T.until(() => game.creatures.some(c => c.id === id), 8); }
        if (k === 'village') { await T.run(0.6); ok &&= A.npcs.filter(n => n.actor).length >= 5; }
        if (k === 'postgame') ok &&= A.s.done && game.x.alphas.length === 6;
        out[k] = !!ok; } catch (e) { out[k] = String(e.stack || e); } }
    await game.x.jump('groudon'); out.classic = !game.story && !game.adv.npcs.length && !game.cine;
    out.nosave = localStorage.length === 0; return out; });
  check('every campaign jump link works', Object.values(r).every(v => v === true), Object.fromEntries(Object.entries(r).filter(([, v]) => v !== true)));
  console.log(Object.keys(r).length - 2, 'jump links');
  done();
};
