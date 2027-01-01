export default async ({ ev, shot, adv, page }) => {
  await page.waitForTimeout(900); await ev(() => { dbg.freeze(); game.manual = true; });
  await page.keyboard.down('KeyW'); await adv(1.2); await shot('a_walk', 300); await page.keyboard.up('KeyW');
  await ev(() => { dbg.tp(10, 170, 0); dbg.clearNear(60); dbg.fight('squirtle', 10); game.passive = true; });
  await adv(2.5); await shot('b_fight', 1200);
  await ev(() => { game.endBattle('x'); dbg.tp(-8, 250, 3.14); dbg.time(22); }); await adv(1); await shot('c_camp', 500);
};
