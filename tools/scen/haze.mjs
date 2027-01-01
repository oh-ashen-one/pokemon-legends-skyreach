export default async ({ ev, shot, adv, page, log }) => {
  await page.waitForTimeout(900);
  await ev(() => { dbg.freeze(); game.ui.showHud(false); dbg.tp(10, 150, 0); });
  for (const t of [10, 14, 16.5, 17.8, 18.6]) { await ev(t => { dbg.time(t); dbg.view([22, -4, 145], [9, -2.5, 140]); }, t); await adv(0.1); await log('[game.world.sky.sunDir.toArray(), game.world.post.comp.uniforms.uRay.value]'); await shot('h' + t); }
  await ev(() => { dbg.time(17.8); dbg.view([0, -4, 200], [-60, -8, 120]); }); await adv(0.1); await shot('i1');
  await ev(() => { dbg.view([-250, -3, 60], [-300, -6, 20]); dbg.time(16.8); }); await adv(0.1); await shot('i2');
  await ev(() => { dbg.view([-300, -3, 20], [-250, -6, 60]); dbg.time(8); }); await adv(0.1); await shot('i3');
  await ev(() => { dbg.view([150, 60, 250], [0, 60, -200]); dbg.time(18); }); await adv(0.1); await shot('i4');
};
