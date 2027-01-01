const list = (process.env.MOVES || 'pikachu:0:0.6,charizard:0:0.8,charizard:3:0.9,squirtle:2:0.8,lapras:0:0.8,lapras:2:0.9,lapras:3:1.2,bulbasaur:0:0.45,bulbasaur:2:1.0,gengar:0:0.4,gengar:3:0.5,lucario:1:0.6,snorlax:2:0.8,snorlax:3:1.0,garchomp:2:0.75,psyduck:2:0.75,rayquaza:1:1.0,rayquaza:3:1.3').split(',');
export default async ({ ev, shot, adv, page }) => {
  await page.waitForTimeout(900);
  await ev(() => { dbg.freeze(); dbg.time(+(new URLSearchParams(location.search).get('t') || 16.5)); game.timers = []; document.getElementById('ui').style.display='none'; game.hideSee = true; game.passive = true; game.godMode = true; game.impactFrame = () => {}; game.hitstop = () => {}; });
  for (const it of list) {
    const [id, i, t] = it.split(':');
    await ev(([id, i]) => {
      if (game.battle) { const e = game.battle.enemy; game.endBattle('x'); game.removeCreature(e); }
      game.recall(true); game.vfx.clear(); game.timers = []; game.party = []; game.box = []; dbg.give(id, 30); game.lead = 0;
      dbg.tp(10, 150, 0); dbg.clearNear(100); const e = dbg.spawn('snorlax', 16, 40); e.mon.hp = e.mon.maxHp = 99999;
      game.startBattle(e); game.ui.say = () => {};
      dbg.advance(1.2, 30, false);
      const a = game.ally; a.pos.set(e.pos.x - 2, 0, e.pos.z + 11); a.sync(0); a.busy = 0;
      game.battle.use(a, e, +i);
      const mx = (a.pos.x + e.pos.x) / 2, mz = (a.pos.z + e.pos.z) / 2, my = e.pos.y;
      dbg.view([mx + 13, my + 4, mz + 5], [mx, my + 2.5, mz], 55);
    }, [id, i]);
    await adv(+t); await shot(`fx_${id}_${i}`);
  }
};
