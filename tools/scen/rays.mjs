export default async ({ ev, shot, adv, page }) => {
  await page.waitForTimeout(800);
  await ev(() => { dbg.freeze(); document.getElementById('ui').style.display = 'none'; });
  let i = 0;
  for (const [x, z, t] of [[-240, 80, 8.5], [-240, 80, 16.5], [-280, 120, 9.5], [-250, 0, 15.5], [-60, 60, 17.8], [-200, 150, 7.5]]) {
    await ev(([x, z, t]) => { dbg.time(t); dbg.advance(0.05, 30, false); const s = game.world.sky.sunDir; dbg.view([x, -2.5, z], [x + s.x * 40, -9, z + s.z * 40], 60); }, [x, z, t]);
    await adv(0.1); await shot('ray' + i++);
  }
};
