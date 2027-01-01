export default async ({ ev, shot, adv, log, page }) => {
  await page.waitForTimeout(1000);
  await ev(() => { dbg.freeze(); game.timers = []; });
  // catch
  await ev(() => { dbg.tp(-28, 212, 0); dbg.clearNear(); const c = dbg.spawn('eevee', 13, 10); c.yaw = Math.PI; c.timer = 99; c.script = (c, dt) => { c.play('idle'); c.sync(dt); }; game.player.crouch = true; game.mouse.r = true; });
  await adv(1); await log('dbg.state()'); await shot('01_aim', 600);
  await ev(() => { game.forceCatch = true; game.tryThrow(); }); await adv(0.25); await shot('02_throw'); await adv(0.3); await shot('03_fly');
  await ev(() => { game.mouse.r = false; }); await adv(0.75); await shot('04_absorb'); await adv(2.0); await shot('05_wobble');
  for (let i = 0; i < 40; i++) { await adv(0.1, false); if (await ev('game.lastCapture && game.lastCapture.done')) break; }
  await adv(0.25); await shot('06_click'); await adv(0.6); await shot('07_banner', 900); await log('dbg.state()');
  await ev(() => { game.forceCatch = undefined; game.player.crouch = false; });
  // ride
  await ev(() => { dbg.tp(0, 180, 0); game.player.toggleMount(); game.keys.KeyW = true; game.keys.ShiftLeft = true; }); await adv(1.5); await shot('08_ride');
  await ev(() => { const p = game.player.pos; dbg.view([p.x + 6, p.y + 2, p.z - 3], [p.x, p.y + 1.5, p.z]); game.keys.KeyW = false; }); await adv(1); await shot('09_ride_side');
  await ev(() => { dbg.view(null); game.keys.ShiftLeft = false; game.player.dismount(); dbg.tp(128, 125, -1.57); }); await adv(0.2);
  await ev(() => { game.player.toggleMount('lapras'); game.keys.KeyW = true; }); await adv(2); await shot('10_surf');
  await ev(() => { const p = game.player.pos; game.keys.KeyW = false; dbg.view([p.x + 5, 3, p.z + 7], [p.x, 1.5, p.z]); }); await adv(1); await shot('11_surf_side');
  await ev(() => { dbg.view(null); game.player.mount.dispose(); game.player.mount = null; game.player.mountKind = null; });
  // wildlife
  const look = async (id, name, off = [4, 1.5, 5]) => { await ev(([id, off]) => { const c = game.creatures.find(c => c.id === id); dbg.tp(c.pos.x + 30, c.pos.z + 30); game.mode = 'play'; dbg.view([c.pos.x + off[0], c.pos.y + off[1], c.pos.z + off[2]], [c.pos.x, c.pos.y + c.height * 0.5, c.pos.z]); }, [id, off]); await adv(0.5); await shot(name); };
  await ev(() => game.ui.showHud(false));
  await look('snorlax', '12_snorlax', [5, 2.5, 6]);
  await look('magikarp', '13_karp', [6, 2, 6]);
  await look('lucario', '14_ruins', [14, 5, 14]);
  await ev(() => { dbg.view([-10, -6, 275], [-10, -1, 245]); }); await adv(0.2); await shot('15_camp');
  await ev(() => dbg.time(22.5)); await adv(1.2); await shot('16_camp_night');
  await look('gengar', '17_gengar', [4, 1.5, 5]);
  await ev(() => { dbg.time(13); dbg.weather('rain'); dbg.view([0, -3, 200], [0, -5, 100]); }); await adv(0.5); await shot('18_rain');
  await ev(() => { dbg.weather('fog'); }); await adv(0.3); await shot('19_fog');
  await ev(() => { dbg.weather('clear'); dbg.view([90, 175, -290], [20, 160, -360]); }); await adv(0.5); await shot('20_summit');
};
