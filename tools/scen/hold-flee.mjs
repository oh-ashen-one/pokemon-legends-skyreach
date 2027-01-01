import assert from 'node:assert/strict';
export const query = '?play=1&story=1&x4=1';
export default async function ({ ev, page }) {
  await page.waitForFunction(() => game.mode === 'play' && game.story);
  await ev(async () => {
    game.passive = true;
    await dbg.load('eevee');
    dbg.clearNear();
    dbg.fight('eevee', 5);
    game.battle.enemy.mon.hp = 5;
  });
  await page.keyboard.press('q');
  assert.equal(await ev(() => game.battle?.enemy.mon.hp), 5);
  await ev(() => dbg.IN.bindKey('KeyQ', 'KeyU'));
  await page.keyboard.down('u');
  await page.waitForSelector('.pk-retreat', { timeout: 3000 });
  assert.match(await page.locator('.pk-retreat').textContent(), /Hold U/);
  await page.waitForFunction(() => !game.battle, undefined, { timeout: 6000 });
  await page.keyboard.up('u');
  assert.equal(await page.locator('.pk-retreat').count(), 0);
  console.log('PASS tap preserves HP, holding the remapped key flees');
}
