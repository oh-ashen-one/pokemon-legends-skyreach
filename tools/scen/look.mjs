export default async ({ ev, shot, page }) => {
  await page.waitForTimeout(900);
  await ev(() => { dbg.freeze(); game.manual = true; game.timers = []; document.getElementById('ui').style.display = 'none'; game.startBattle = () => {}; game.hideSee = true; });
  const V = [
    ['a_over', 10, [-10, 70, 230], [0, 110, -330]],
    ['b_peak', 16.5, [60, 170, -300], [-120, 260, -590]],
    ['c_south', 11, [20, 175, -330], [100, 150, 900]],
    ['d_east', 17.8, [60, 180, -350], [900, 160, -200]],
    ['e_foot', 14, [60, -12, -40], [100, 90, -300]],
    ['f_asc', 12, [200, -5, -205], [150, 110, -320]],
    ['g_path', 10, [-5, -2.5, 200], [-5, 20, 120]],
    ['h_west', 9, [-100, 60, 200], [-900, 150, 100]],
    ['i_gold', 18, [-10, 70, 230], [0, 110, -330]],
  ];
  for (const [n, t, p, l] of V) {
    if (process.env.ONLY && !process.env.ONLY.includes(n[0])) continue;
    await ev(([t, p, l]) => { dbg.time(t); dbg.view(p, l, 55); dbg.advance(0.1, 10); game.world.render(); }, [t, p, l]);
    await shot(n);
  }
};
