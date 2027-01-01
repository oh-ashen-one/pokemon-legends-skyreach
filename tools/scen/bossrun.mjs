// Traversal of the ascent and a bot-played boss fight with normal rules.
export default async ({ ev, shot, adv, page, log }) => {
  await page.waitForTimeout(900);
  await ev(() => { dbg.freeze(); dbg.time(15); game.manual = true; });
  // ride up the ascent following the path
  const res = await ev(() => {
    const path = dbg.ascent; dbg.clearNear(2000);
    dbg.tp(path[0][0], path[0][1], 0); game.player.toggleMount('arcanine');
    let i = 1, t = 0; const P = game.player; const orig = P.update.bind(P);
    P.update = (dt, y) => { while (i < path.length - 1 && Math.hypot(path[i][0] - P.pos.x, path[i][1] - P.pos.z) < 6) i++; const dx = path[i][0] - P.pos.x, dz = path[i][1] - P.pos.z, d = Math.hypot(dx, dz) || 1; if (d < 8 && i === path.length - 1) { const c = dbg.L.summit; const ex = c.x - P.pos.x, ez = c.z - P.pos.z, e = Math.hypot(ex, ez); P.input = { x: ex / e, y: ez / e, world: true, sprint: true }; } else P.input = { x: dx / d, y: dz / d, world: true, sprint: true }; orig(dt, y); };
    while (t < 120 && !game.cine) { game.step(1 / 20); t += 0.05; }
    P.update = orig; P.input = { x: 0, y: 0 };
    return { reached: !!game.cine, t: Math.round(t), i, n: path.length, pos: P.pos.toArray().map(Math.round) };
  });
  console.log(res.reached ? 'PASS' : 'FAIL', 'ascend to summit', JSON.stringify(res));
  await ev(() => { game.party = []; game.box = []; for (const id of ['pikachu', 'lapras', 'charizard', 'garchomp', 'lucario', 'arcanine']) dbg.give(id, +(new URLSearchParams(location.search).get('lv')||30)); game.lead = 1; });
  await adv(4.5); await shot('boss_intro', 900); await adv(3, false);
  let out;
  for (let k = 0; k < 60; k++) {
    out = await ev(() => {
      for (let s = 0; s < 100; s++) {
        const b = game.battle; if (!b) break;
        if (game.ui.isOpen) { const i = game.party.findIndex(m => m.hp > 0); game.ui.closeMenu(); game.setLead(i); }
        if (game.ally && s % 10 === 0) { for (const i of [3, 0, 1, 2]) if (game.ally.cds[i] <= 0) { b.command(i); break; } if (Math.random() < 0.25) game.doDodge(); if (game.ally.mon.hp < game.ally.mon.maxHp * 0.3 && game.inv.potion) game.usePotion(game.party.indexOf(game.ally.mon)); }
        game.step(1 / 20);
      }
      return { mode: game.mode, done: game.bossDone, hp: game.boss?.mon.hp, t: game.battle?.t, alive: game.party.filter(m => m.hp > 0).length, php: game.player.hp };
    });
    if (k === 3) { await adv(0.05); await shot('boss_fight', 500); }
    if (out.done || out.mode !== 'play') break;
  }
  out.secs = await ev('game.lastBossT'); out.fainted = await ev('game.party.filter(m=>m.hp<=0).length'); console.log(out.done ? 'PASS' : 'FAIL', 'boss defeated by bot', JSON.stringify(out));
  await adv(6, false); await ev('game.world.render()'); await shot('victory', 1500);
  console.log(await ev("game.mode === 'dead' && !!game.ui._end") ? 'PASS victory screen' : 'FAIL victory screen');
};
export const query='?play=1&lv='+(process.env.LV||30);
