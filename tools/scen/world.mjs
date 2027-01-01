export default async ({ ev, shot, adv, page }) => {
  await page.waitForTimeout(800);
  await ev(() => { dbg.freeze(); game.timers = []; game.hideSee = true; game.ui.banner.style.display='none'; game.ui.zoneBanner = () => {}; game.ui.toast = () => {}; game.passive = true; game.startBattle = () => {}; game.mode = 'play'; });
  const views = [
    ['w1_plains', [-5, 200, 0.1, 10]], ['w2_golden', [20, 160, 0.5, 18]], ['w3_forest', [-222, 108, 0.9, 9]], ['w4_forest2', [-262, 40, 0.6, 16.5]],
    ['w5_lake', [118, 140, -1.3, 11]], ['w6_foot', [60, -80, -0.6, 15]], ['w7_ascent', [200, -215, 0.2, 14]], ['w8_night', [-200, 125, 1.0, 22.5]],
    ['w9_rain', [0, 180, 0, 13, 'rain']], ['w10_storm', [0, 180, 0.3, 15, 'storm']], ['w11_fog', [-150, 150, 1.2, 8, 'fog']], ['w12_dawn', [100, 150, -1.2, 7]],
  ];
  for (const [n, [x, z, yaw, t, w]] of views) {
    await ev(([x, z, yaw, t, w]) => { dbg.time(t); dbg.weather(w || 'clear'); dbg.tp(x, z, yaw); game.world.sky.w.rain > 0 && (game.forceWet = 1); }, [x, z, yaw, t, w]);
    await adv(0.6); await adv(0.05); await shot(n, 150);
  }
};
