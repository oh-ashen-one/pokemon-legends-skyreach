// Real-time flow from the title screen, audio, save/continue, and every species fighting.
export const query = '';
let fails = 0;
const check = (n, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n} ${info !== '' ? JSON.stringify(info) : ''}`); if (!ok) fails++; };
export default async ({ page, ev, shot, adv }) => {
  await shot('f1_title', 1500);
  await page.keyboard.press('Enter'); await shot('f2_menu', 800);
  check('title music playing', await ev(() => game.audio._track?.name === 'title'), await ev(() => game.audio._track?.name));
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');  await page.keyboard.press('Enter'); await shot('f3_controls', 600);
  await page.keyboard.press('Escape'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp');  await page.keyboard.press('Enter');
  // Updated for difficulty levels: confirm the default setup.
  await page.waitForTimeout(200); await page.keyboard.press('Enter');
  await page.waitForTimeout(2500);
  // Updated for the campaign: a new game now opens with a short establishing shot, which Enter skips.
  if (await ev(() => !!game.cine)) { await page.keyboard.press('Enter'); await page.waitForTimeout(600); }
  check('new game started', await ev(() => game.mode === 'play' && game.ally?.id === 'pikachu'));
  check('explore music', await ev(() => game.audio._track?.name === 'explore'), await ev(() => game.audio._track?.name));
  const z0 = await ev(() => game.player.pos.z);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1200); await page.keyboard.up('KeyW');
  check('real-time walking', z0 - await ev(() => game.player.pos.z) > 3);
  await shot('f4_start');
  // battle in real time
  await ev(() => { dbg.tp(10, 170, 0); dbg.clearNear(60); const c = dbg.spawn('squirtle', 12, 10); c.timer = 99; window.said = []; const s = game.ui.say.bind(game.ui); game.ui.say = (t, d) => { said.push(t); s(t, d); }; });
  await page.waitForTimeout(300); await page.keyboard.press('KeyQ'); await page.waitForTimeout(1500);
  check('battle music', await ev(() => game.audio._track?.name === 'battle'), await ev(() => game.audio._track?.name));
  await page.keyboard.press('Digit1'); await shot('f5_battle', 700); await page.waitForTimeout(4000);
  const said = await ev(() => said); check('no stray Rayquaza callout', !said.some(s => /Rayquaza/.test(s)), said);
  // capture during an in-flight attack
  await ev(() => { game.forceCatch = true; });
  if (await ev(() => !!game.battle && !game.battle.over)) {
    await ev(() => { const b = game.battle; b.enemy.mon.hp = b.enemy.mon.maxHp; b.enemy.busy = 3; game.ally.busy = 0; game.tryThrow(b.enemy); game.after(0.6, () => { b.enemy.mon.hp = 1; game.ally.busy = 0; b.use(game.ally, b.enemy, 3); }); });
    await page.waitForFunction(() => !!game.dex.squirtle?.caught && !game.battle, undefined, {timeout:18000}).catch(() => {});
    check('caught mid-battle', await ev(() => !!game.dex.squirtle?.caught && !game.battle));
  }
  await ev(() => { game.forceCatch = undefined; });
  // settings + quit + continue
  await page.keyboard.press('Tab'); await page.waitForTimeout(400); await page.click('[data-tab=settings]'); await shot('f6_settings', 500);
  await page.click('[data-opt=medium]'); check('quality setting', await ev(() => game.world.quality === 'medium')); await page.click('[data-opt=high]');
  await page.click('[data-tab=bag]'); await shot('f7_bag', 500); await page.click('[data-tab=settings]');
  await page.click('[data-nav="s:quit"]'); await page.click('[data-nav="s:quit"]'); await page.waitForTimeout(1500);
  check('quit to title', await ev(() => game.mode === 'title'));
  await page.keyboard.press('Enter'); await page.waitForTimeout(300); await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  check('continue restores party', await ev(() => game.mode === 'play' && game.party.length === 2), await ev(() => dbg.state().party));
  check('audio decoded', await ev(() => [...game.audio._bufs.values()].filter(v => v === null).length === 0), await ev(() => game.audio._bufs.size));
  // every species fights every other
  const res = await ev(() => {
    game.manual = true; game.noSave = true; game.damageHook = (a, d, v) => Math.min(v, 50); // damage scales with max HP, so cap it to keep both sides alive
    const ids = ['pikachu', 'eevee', 'bulbasaur', 'charmander', 'squirtle', 'psyduck', 'magikarp', 'lapras', 'snorlax', 'arcanine', 'lucario', 'charizard', 'garchomp', 'gengar', 'rayquaza']; const out = [];
    ids.forEach((id, k) => {
      if (game.battle) game.endBattle('x'); game.recall(true); game.timers = []; game.party = []; game.box = []; dbg.give(id, 30); game.lead = 0;
      dbg.tp(10, 150, 0); dbg.clearNear(100); const e = dbg.spawn(ids[(k + 5) % 14], 12, 25); e.mon.hp = e.mon.maxHp = 99999; game.party[0].hp = game.party[0].maxHp = 99999; game.startBattle(e); dbg.advance(1, 20, false);
      const used = new Set(); const o = game.onMoveUsed.bind(game); game.onMoveUsed = (a, m) => { if (a.side === 'ally') used.add(m.id); o(a, m); };
      for (let i = 0; i < 4; i++) { if (!game.battle || !game.ally) break; e.mon.hp = e.mon.maxHp; game.ally.mon.hp = game.ally.mon.maxHp; game.battle.command(i); dbg.advance(2.6, 20, false); }
      delete game.onMoveUsed; out.push(id + ':' + used.size); game.world.render();
    });
    return out;
  });
  check('all 60 moves fire', res.every(r => r.endsWith(':4')), res.join(' '));
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
};
