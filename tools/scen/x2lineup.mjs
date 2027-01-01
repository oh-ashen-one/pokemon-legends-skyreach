// Contact-sheet portraits of every expansion species in the game world.
export default async ({ ev, adv, page }) => {
  await page.waitForTimeout(800);
  await ev(() => { dbg.freeze(); dbg.time(11); game.manual = true; dbg.noWild(); dbg.clearNear(3000); game.timers = []; document.getElementById('ui').style.display = 'none'; game.recall(true); game.player.actor.root.visible = false; dbg.tp(20, 200, 0); game.mode = 'watch'; });
  const ids = process.env.IDS ? process.env.IDS.split(',') : await ev('dbg.DATA.NEW_IDS'); const out = process.argv[3];
  for (const id of ids) {
    await ev(async id => { await dbg.load(id); if (dbg.cur) game.removeCreature(dbg.cur); const w = dbg.DATA.SPECIES[id].water; const x = w ? 200 : 20, z = w ? 110 : 190;
      const c = dbg.cur = game.x.make(id, x, z, { ground: true, shiny: false }); c.aura = null; c.actor.u.uFade.value = 1; c.yaw = 0.5; c.script = (c, dt) => { c.play('battle', 0.1); c.sync(dt); }; c.sync(0);
      const s = c.actor.size; const R = Math.max(c.height, Math.max(s.x, s.z) * 0.75, 1.6); const d = R * 1.9 + 1; const y = Math.max(c.pos.y, 0) + c.height * 0.5;
      dbg.view([x + d * 0.15, y + d * 0.22, z + d], [x, y, z], 45); }, id);
    await adv(0.6); await page.screenshot({ path: `${out}/${id}.jpg`, quality: 80 });
  }
};
