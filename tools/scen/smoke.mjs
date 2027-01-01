export default async ({ ev, shot, adv, log, page }) => {
  await page.waitForTimeout(1200);
  await ev(() => { dbg.freeze(); });
  await adv(1.5); await log('dbg.state()'); await shot('01_start', 500);
  await ev(() => { dbg.tp(-20, 215, 0.2); game.player.crouch = true; }); await adv(1); await shot('02_crouch');
  await ev(() => { game.mouse.r = true; }); await adv(1); await log('dbg.state()'); await shot('03_aim');
  await ev(() => { game.forceCatch = true; game.tryThrow(); }); await adv(0.3); await shot('04_throw'); await adv(0.25); await shot('05_fly');
  await ev(() => { game.mouse.r = false; }); await adv(0.5); await shot('06_absorb'); await adv(2.2); await shot('07_wobble');
  await adv(2.6); await shot('08_caught', 300); await adv(1); await shot('09_banner', 800); await log('dbg.state()');
  await ev(() => { game.forceCatch = undefined; game.player.crouch = false; dbg.tp(10, 140, 0); dbg.clearNear(); dbg.fight('charmander', 12); });
  await adv(1.5); await shot('10_battle', 300);
  await ev(() => { game.passive = true; dbg.key('Digit1'); }); await adv(0.6); await shot('11_thunderbolt');
  await adv(1.5); await ev(() => dbg.key('Digit4')); await adv(0.62); await shot('12_thunder'); await log('dbg.state()');
};
