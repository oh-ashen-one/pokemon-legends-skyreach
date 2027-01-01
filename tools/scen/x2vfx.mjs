// Samples of the new move effects.
export default async ({ ev, shot, adv, page }) => {
  await page.waitForTimeout(800);
  await ev(async () => { dbg.freeze(); dbg.time(17.5); game.manual = true; dbg.noWild(); dbg.clearNear(3000); game.timers = []; game.noStatus = true; document.getElementById('ui').style.display = 'none'; game.damageHook = () => 1; await dbg.loadAll(['gardevoir', 'tyranitar']);
    game.recall(true); game.party = [dbg.DATA.makeMon('gardevoir', 40)]; game.lead = 0; dbg.tp(10, 150, 0); const e = dbg.spawn('tyranitar', 14, 40); game.startBattle(e); game.passive = true; dbg.advance(1.5, 20, false); });
  const list = (process.env.M || 'eruption,leafStorm,psystrike,rockSlide,icicleCrash,precipiceBlades,hex,spacialRend,heatWave,discharge,petalBlizzard,dazzlingGleam,sludgeWave,gigaDrain,roarOfTime,bugBuzz,powerGem,behemothBlade,xScissor,drainingKiss,originPulse').split(',');
  for (const id of list) {
    await ev(id => { const b = game.battle, a = game.ally, e = b.enemy; game.timers = []; game.vfx.clear(); a.lunge = null; a.busy = 0; a.beaming = false; e.pos.set(10, 0, 136); a.pos.set(10, 0, 146); e.sync(0); a.sync(0); b.allySpot = a.pos.clone(); e.busy = 99;
      a.mon.moves[0] = id; const m = dbg.DATA.MOVES[id]; dbg.view([24, a.pos.y + 6, 150], [10, a.pos.y + 2, 140], 55); dbg.advance(0.1, 20, false); b.use(a, e, 0);
      const w = m.power >= 100 ? 0.4 : 0.22; dbg.advance(m.kind === 'strike' ? 0.62 : m.kind === 'beam' ? w + 0.5 : m.kind === 'dash' ? w + 0.3 : m.kind === 'nova' ? w + 0.3 : w + 0.15, 30, true); }, id);
    await shot(id);
  }
};
