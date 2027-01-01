// Download size before play, loading progress, background streaming, preset detection,
// and the messages shown on phones and browsers without WebGL.
import fs from 'node:fs';
import { withBrowser, waitReady } from './harness.mjs';
import { suite } from './x3lib.mjs';
const { check, done } = suite();
fs.mkdirSync('artifacts/x3', { recursive: true });
await withBrowser(async ({ page, url, errors, ctx }) => {
  let bytes = 0; const files = [];
  const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const urls = {}; cdp.on('Network.responseReceived', e => urls[e.requestId] = e.response.url); cdp.on('Network.loadingFinished', e => { if (!urls[e.requestId]?.startsWith('http')) return; bytes += e.encodedDataLength; files.push([urls[e.requestId], e.encodedDataLength]); });
  await page.addInitScript(() => { window.prog = []; new MutationObserver(() => { const t = document.querySelector('.lp')?.textContent; if (t && prog[prog.length - 1] !== t) prog.push(t); }).observe(document, { subtree: true, childList: true, characterData: true }); });
  await page.goto(url + '/'); await waitReady(page, errors);
  await page.keyboard.press('Enter'); await page.waitForTimeout(300); await page.keyboard.press('Enter'); await page.waitForTimeout(200); await page.keyboard.press('Enter'); await waitReady(page, errors, 'game.mode==="play"'); await page.waitForTimeout(1300); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  const z = await page.evaluate(() => game.player.pos.z); await page.keyboard.down('KeyW'); await page.waitForTimeout(800); await page.keyboard.up('KeyW');
  const moved = z - await page.evaluate(() => game.player.pos.z); const mb = +(bytes / 1048576).toFixed(1);
  const early = await page.evaluate(() => Object.keys(dbg.MODELS).length);
  check(`download before the player can move is under 40 MB`, moved > 1 && mb < 40, mb + ' MB');
  const prog = (await page.evaluate(() => prog)).map(p => parseInt(p));
  check('loading bar shows real, rising progress', prog.length >= 6 && prog.every((p, i) => !i || p >= prog[i - 1]) && prog.at(-1) === 100, prog);
  await page.waitForFunction('game.streamed', null, { timeout: 60000 }).catch(() => {});
  const late = await page.evaluate(() => ({ n: Object.keys(dbg.MODELS).length, boss: !!game.boss, c: game.creatures.length, x4: !!game.x4on }));
  check('remaining models stream in afterwards', late.n > early && late.boss && late.c > (late.x4 ? 15 : 40), // the expanded world keeps only nearby Pokémon live
    { early, ...late });
  fs.writeFileSync('artifacts/x3/load.json', JSON.stringify({ mb, files: files.length, top: files.sort((a, b) => b[1] - a[1]).slice(0, 8).map(([u, b]) => [u.replace(url, ''), b]) }, null, 1));
  const q = await page.evaluate(() => { const d = (gpu, cores, memory) => dbg.Q.detectQuality(null, { gpu, cores, memory, ua: 'Mozilla/5.0 (Windows NT 10.0)', width: 1920, height: 1080, dpr: 1, touch: 0, maxTex: 16384 });
    return { strong: d('ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 Direct3D11 vs_5_0 ps_5_0, D3D11)', 16, 8), weak: d('ANGLE (Intel, Intel(R) HD Graphics 520 Direct3D11 vs_5_0 ps_5_0, D3D11)', 4, 4), soft: d('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)', 8, 8) }; });
  check('preset detection separates strong and weak GPUs', q.strong === 'high' && q.weak === 'low' && q.soft === 'low', q);
  await page.evaluate(() => game.setting('quality', 'low')); await page.reload(); await waitReady(page, errors);
  check('a chosen preset is remembered', await page.evaluate(() => game.world.quality === 'low'));

  const b = ctx.browser();
  const phone = await b.newContext({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p2 = await phone.newPage(); await p2.goto(url + '/'); await p2.screenshot({ path: 'artifacts/x3/gate_phone.jpg' });
  check('phones get a clear message', await p2.locator('#gate h1').isVisible() && /computer/.test(await p2.locator('#gate').textContent()) && await p2.evaluate(() => !window.game?.world)); await phone.close();
  const nogl = await b.newContext({ viewport: { width: 1280, height: 720 } }); await nogl.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  const p3 = await nogl.newPage(); await p3.goto(url + '/'); await p3.screenshot({ path: 'artifacts/x3/gate_webgl.jpg' });
  check('browsers without WebGL get a clear message', await p3.locator('#gate h1').isVisible() && /WebGL/.test(await p3.locator('#gate').textContent())); await nogl.close();
}, { width: 1280, height: 720 });
done();
