// Checks that a hosted copy of the game loads and plays. node tools/x3_live.mjs <url>
import fs from 'node:fs';
import { withBrowser, waitReady } from './harness.mjs';
import { suite } from './x3lib.mjs';
const url = process.argv[2]; const { check, done } = suite(); const out = 'artifacts/test/live'; fs.mkdirSync(out, { recursive: true });
await withBrowser(async ({ page, errors }) => {
  const missing = []; page.on('response', r => { if (r.status() >= 400) missing.push(r.status() + ' ' + r.url()); });
  const t0 = Date.now(); await page.goto(url); await waitReady(page, errors, 'window.ready || !!window.failed', 180000);
  check('title screen loads', await page.evaluate(() => game.mode === 'title'), ((Date.now() - t0) / 1000).toFixed(1) + 's');
  await page.waitForTimeout(1500); await page.screenshot({ path: out + '/title.jpg' });
  check('disclaimer is visible', await page.locator('.pk-tfoot').isVisible());
  await page.keyboard.press('Enter'); await page.waitForTimeout(500); await page.keyboard.press('Enter'); await page.waitForTimeout(200); await page.keyboard.press('Enter'); await waitReady(page, errors, 'game.mode==="play"', 60000);
  await page.waitForTimeout(2500); await page.screenshot({ path: out + '/intro.jpg' }); await page.keyboard.press('Enter'); await page.waitForTimeout(1000);
  const z = await page.evaluate(() => game.player.pos.z); await page.keyboard.down('KeyW'); await page.waitForTimeout(1200); await page.keyboard.up('KeyW');
  check('player walks', z - await page.evaluate(() => game.player.pos.z) > 2);
  await page.evaluate(() => { const n = game.adv.byId.prof; dbg.tp(n.pos.x - 1.5, n.pos.z + 1.8); }); await page.waitForTimeout(500); await page.keyboard.press('KeyE'); await page.waitForTimeout(1500);
  check('professor talks', await page.evaluate(() => game.ui3.open)); await page.screenshot({ path: out + '/talk.jpg' });
  for (let i = 0; i < 40 && await page.evaluate(() => game.ui3.open); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(120); }
  check('starter joins and the game saves', await page.evaluate(() => game.party.length === 2 && !!localStorage.getItem('skyreach-save-v1')));
  await page.goto(url + '?jump=eternatus&lock=0'); await waitReady(page, errors, 'window.jumped', 180000);
  await page.keyboard.down('KeyW'); await page.waitForFunction('!!game.cine', null, { timeout: 15000 }).catch(() => {}); await page.keyboard.up('KeyW');
  await page.waitForFunction('!!game.battle', null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(1500); await page.keyboard.press('Digit1'); await page.waitForTimeout(800);
  check('final boss fight starts from its jump link', await page.evaluate(() => game.battle?.enemy.id === 'eternatus')); await page.screenshot({ path: out + '/boss.jpg' });
  check('no missing files or page errors', !missing.length && !errors.some(e => /Error/.test(e)), [...missing, ...errors].slice(0, 5));
}, { width: 1280, height: 720 });
done();
