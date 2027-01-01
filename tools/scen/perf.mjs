export default async ({ ev, adv, page, log }) => {
  await page.waitForTimeout(900); await ev(() => { dbg.freeze(); dbg.time(11); });
  for (const [n, x, z, y] of [['camp', -8, 242, 0], ['plains', 10, 150, 0], ['forest', -230, 100, 0.8], ['lake', 120, 125, -1.57]]) {
    await ev(([x, z, y]) => dbg.tp(x, z, y), [x, z, y]); await adv(0.3);
    console.log(n, JSON.stringify(await ev(() => { const ms = dbg.bench(30); const w = game.world; w.water.reflect = false; const nr = dbg.bench(15); w.water.reflect = true; game.grass = w.grass; w.grass.visible = false; const ng = dbg.bench(15); w.grass.visible = true; w.veg.visible = false; const nv = dbg.bench(15); w.veg.visible = true; return { ms, nr, ng, nv, ...w.post.stats }; })));
  }
};
