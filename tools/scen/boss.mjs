export default async ({ ev, shot, adv, page, log }) => {
  await page.waitForTimeout(900);
  await ev(() => { if (location.hash) document.getElementById('ui').style.display='none'; dbg.freeze(); dbg.time(17.5); game.timers = []; game.godMode = true; for (const id of ['lapras', 'garchomp', 'charizard']) dbg.give(id, 40); game.party[0].maxHp = game.party[0].hp = 600; dbg.tp(20, -325, 0); });
  await adv(0.5); await adv(1.5); await shot('b1'); await adv(2.6); await shot('b2', 700); await adv(3.5); await shot('b3', 800); await log('dbg.state()');
  await ev(() => { game.bossScript = [0, 1, 3, 2]; game.battle.aiT = 0; dbg.key('Digit1'); }); await adv(0.7); await shot('b4'); await adv(0.9); await shot('b5');
  await adv(2.5); await ev(() => { game.battle.aiT = 0; }); await adv(1.2); await shot('b6'); await adv(0.8); await shot('b7');
  await adv(3); await ev(() => { game.battle.aiT = 0; }); await adv(2.4); await shot('b8');
  await adv(3); await ev(() => { game.battle.aiT = 0; }); await adv(1.0); await shot('b9');
  await log('dbg.state()'); await log('dbg.bench(20)');
};
export const query='?play=1#x';
