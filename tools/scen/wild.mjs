export default async ({ ev, shot, adv, page }) => {
  await page.waitForTimeout(800);
  await ev(() => { dbg.freeze(); dbg.time(10.5); game.timers = []; document.getElementById('ui').style.display = 'none'; game.startBattle = () => {}; game.player.actor.root.visible = false; game.recall(true); });
  const ids = ['pikachu', 'eevee', 'bulbasaur', 'charmander', 'squirtle', 'psyduck', 'magikarp', 'lapras', 'snorlax', 'arcanine', 'lucario', 'charizard', 'garchomp', 'gengar'];
  for (const id of ids) {
    await ev(id => {
      if (id === 'gengar') dbg.time(22.5);
      const c = game.creatures.find(c => c.id === id); dbg.cur = c; game.player.place(c.pos.x + 40, c.pos.z + 40); game.mode = 'watch';
      if (id === 'magikarp') { c.startLeap(); }
      dbg.view([c.pos.x, c.pos.y + 5, c.pos.z + 5], [c.pos.x, c.pos.y, c.pos.z]); if (id === 'magikarp') c.startLeap(); dbg.advance(id === 'magikarp' ? 0.45 : 1.0, 30, false); if (!c.leap && !c.flying) c.script = (c, dt) => c.sync(dt);
      const d = Math.max(3, c.height * 2.3) + (id === 'charizard' ? 5 : 0); const a = c.yaw + 0.6;
      const y = c.pos.y + c.height * 0.55;
      dbg.view([c.pos.x + Math.sin(a) * d, Math.max(0.5, y + d * 0.25), c.pos.z + Math.cos(a) * d], [c.pos.x, y, c.pos.z], 50);
    }, id);
    await adv(0.03); await shot('m_' + id);
  }
};
