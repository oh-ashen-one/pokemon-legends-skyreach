// Visual tour of the frontier through the ?jump= entry points.
export default async ({ ev, shot, adv, page }) => {
  await page.waitForTimeout(900);
  await ev(() => { dbg.freeze(); game.manual = true; if (!window.hud) document.getElementById('ui').style.display = 'none'; });
  if (process.env.HUD) await ev(() => { document.getElementById('ui').style.display = ''; });
  const list = (process.env.J || 'snow,volcano,swamp,canyon,coast,grave,fly,storm,shiny,kyogre,mew,xerneas,dialga,palkia,yveltal,koraidon,veilFalls,lakeFalls,frostFalls,oasisFalls,lavaFalls,mine,grotto,iceCave,catacomb,magmaCave,lighthouse,fossil,witchhut,hamlet,tidepool').split(',');
  for (const j of list) {
    await ev(async j => { dbg.weather('clear'); game.timers = []; await game.x.jump(j); for (const c of game.creatures) c.graceT = 20; }, j);
    await adv(1.2); await shot(j, process.env.HUD ? 800 : 50);
  }
};
