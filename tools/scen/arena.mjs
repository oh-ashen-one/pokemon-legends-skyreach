export default async ({ ev, shot, adv, page }) => {
  await page.waitForTimeout(800);
  await ev(() => { dbg.freeze(); dbg.time(17.9); document.getElementById('ui').style.display = 'none'; game.bossMoodTarget = 1; game.world.sky.mood = 1; });
  for (let i = 0; i < 8; i++) { const r = i * Math.PI / 4; await ev(r => { const c = dbg.L.summit, cr = Math.cos(r), sr = Math.sin(r); const at = (x, z, y) => [c.x + x * cr + z * sr, c.y + y, c.z - x * sr + z * cr]; dbg.view(at(4, 25, 3), at(0, -14, 10), 60); }, r); await adv(0.1); await shot('r' + i); }
};
