export default async ({ ev, adv, page }) => {
  await page.waitForTimeout(900); await ev(() => { dbg.freeze(); dbg.time(11); game.manual = true; });
  for (const [n, x, z, y] of [['camp', -8, 242, 0], ['plains', 10, 150, 0], ['forest', -230, 100, 0.8], ['lake', 120, 125, -1.57]]) {
    await ev(([x, z, y]) => dbg.tp(x, z, y), [x, z, y]); await adv(0.3);
    console.log(n, JSON.stringify(await ev(() => { dbg.bench(10); const a = Math.min(dbg.bench(20), dbg.bench(20)); const w = game.world; w.water.reflect = false; const nr = dbg.bench(15); w.water.reflect = true; w.renderer.shadowMap.autoUpdate = false; const ns = dbg.bench(15); w.renderer.shadowMap.autoUpdate = true; const t = performance.now(); for (let i = 0; i < 20; i++) game.step(1 / 60); return { a, nr, ns, cpu: +((performance.now() - t) / 20).toFixed(1), ...w.post.stats }; })));
  }
};
