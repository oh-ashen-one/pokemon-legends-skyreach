export default async ({ ev, shot, page }) => {
  await page.waitForTimeout(900);
  await ev(() => { dbg.freeze(); dbg.time(11); game.manual = true; game.timers = []; document.getElementById('ui').style.display = 'none'; game.startBattle = () => {}; game.recall(true); game.hideSee = true;
    window.pose = (name, t = 0.6, ang = 0.8) => {
      const P = game.player; if (P.mount) P.dismount(); game.keys = {}; game.keyAim = false; P.crouch = false; P.actor.stopOnce(); P.onGround = true; P.dodgeCd = 0; P.lockT = 0; P.stamina = 1;
      P.dodgeT = 0; P.throwT = -1; dbg.tp(-2, 200, 0); P.place(-2, 200, Math.PI); dbg.clearNear(60); dbg.advance(0.3, 30, false);
      const K = game.keys;
      if (name === 'run') K.KeyW = true; if (name === 'sprint') { K.KeyW = K.ShiftLeft = true; }
      if (name === 'sneak') { P.crouch = true; K.KeyW = true; } if (name === 'crouch') P.crouch = true;
      if (name === 'aim') game.keyAim = true; if (name === 'caim') { P.crouch = true; game.keyAim = true; } if (name === 'aimwalk') { game.keyAim = true; K.KeyD = true; }
      if (name === 'throw') { game.keyAim = true; dbg.advance(0.4, 30, false); game.tryThrow(); }
      if (name === 'cthrow') { P.crouch = true; game.keyAim = true; dbg.advance(0.4, 30, false); game.tryThrow(); }
      if (name === 'jump') P.jump(); if (name === 'roll') P.dodge(0, -1);
      if (['order', 'happy', 'cheer', 'hit'].includes(name)) P.gesture(name);
      if (name === 'ride' || name === 'gallop') { P.toggleMount('arcanine'); game.vfx.clear(); dbg.advance(0.5, 30, false); if (name === 'gallop') K.KeyW = true; }
      if (name === 'surf') { dbg.tp(200, 130, 0); P.toggleMount('lapras'); game.vfx.clear(); }
      if (name === 'battle') P.idleAnim = 'battle'; else P.idleAnim = null; if (name === 'caimwalk') { P.crouch = true; game.keyAim = true; K.KeyA = true; } if (name === 'aimback') { game.keyAim = true; K.KeyS = true; } if (name === 'land') { P.jump(); }
      dbg.advance(t, 30, false); 
      const a = P.yaw + ang, d = P.mount ? 6.5 : 3.2, h = P.mount ? 1.8 : 0.95;
      dbg.view([P.pos.x + Math.sin(a) * d, Math.max(0.1, P.pos.y) + h + 0.3, P.pos.z + Math.cos(a) * d], [P.pos.x, Math.max(0.1, P.pos.y) + h, P.pos.z], 45);
      game.updateCamera(0.01, 0.01); game.world.update(0.001); game.world.render(); return P.actor.curName;
    }; });
  const list = (process.env.P || 'idle:1,run:0.8,sprint:1,sneak:1,crouch:1,aim:0.8,caim:0.8,aimwalk:0.8,throw:0.2,throw:0.3,cthrow:0.25,jump:0.3,roll:0.25,order:0.4,happy:0.7,cheer:0.8,ride:0.5,gallop:1.2,surf:0.8,battle:1').split(',');
  let i = 0;
  for (const it of list) { const [n, t, a] = it.split(':'); const r = await ev(([n, t, a]) => pose(n, t, a), [n, +t, a ? +a : 0.8]); await shot(String(i++).padStart(2, '0') + '_' + n); console.log(n, r); }
};
