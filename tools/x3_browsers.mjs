// Cross-browser smoke test: chromium, firefox and webkit, each in a fresh throwaway profile.
// Usage: node tools/x3_browsers.mjs [baseUrl]
//   Without baseUrl a local server is started. Env: ONLY=firefox,webkit  BUNDLE=path/to/main.js  HEADED=1  OUT=dir  TIMEOUT=ms
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pw from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.OUT || path.join(root, 'artifacts/x3/browsers');
const TIMEOUT = +(process.env.TIMEOUT || 180000);
const ONLY = process.env.ONLY?.split(',');
const BUNDLE = process.env.BUNDLE ? fs.readFileSync(process.env.BUNDLE) : null;
const VIEW = { width: 1280, height: 720 };

// Launch configurations tried in order until one gives a working WebGL2 context.
const mac = process.platform === 'darwin';
const LAUNCH = {
  chromium: [
    { name: 'headless', headless: true, args: [...(mac ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] },
    { name: 'headless (new)', headless: true, channel: 'chromium', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] },
    { name: 'headed', headless: false, args: ['--ignore-gpu-blocklist', '--mute-audio'] },
    { name: 'headless swiftshader', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] },
  ],
  firefox: [
    { name: 'headless', headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0', 'webgl.force-enabled': true } },
    { name: 'headed', headless: false, firefoxUserPrefs: { 'media.volume_scale': '0.0', 'webgl.force-enabled': true } },
  ],
  webkit: [
    { name: 'headless', headless: true },
    { name: 'headed', headless: false },
  ],
};

const live = new Set();
async function shutdown(s) {
  live.delete(s);
  try { await s.ctx?.close(); } catch {}
  fs.rmSync(s.dir, { recursive: true, force: true, maxRetries: 3 });
}
let server;
for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, async () => { for (const s of [...live]) await shutdown(s); process.exit(130); });

async function launch(kind, cfg) {
  const s = { dir: fs.mkdtempSync(path.join(os.tmpdir(), `poke-${kind}-`)), cfg }; live.add(s);
  const { name, ...opts } = cfg;
  if (kind === 'firefox') { // keep Firefox's app-data folder inside the throwaway profile too
    const app = path.join(s.dir, 'appdata'); fs.mkdirSync(app);
    opts.env = { ...process.env, MOZ_APP_DATA: app, MOZ_LOCAL_APP_DATA: app };
  }
  try {
    s.ctx = await pw[kind].launchPersistentContext(s.dir, { viewport: VIEW, deviceScaleFactor: 1, timeout: 60000, ...opts });
    s.page = s.ctx.pages()[0] || await s.ctx.newPage();
    s.gl = await s.page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return null;
      const e = gl.getExtension('WEBGL_debug_renderer_info');
      const info = { gpu: String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE), units: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS), floatRT: !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')) };
      gl.getExtension('WEBGL_lose_context')?.loseContext(); return info;
    });
    if (!s.gl) throw new Error('no WebGL2 context');
    return s;
  } catch (e) { await shutdown(s); throw e; }
}

// Runs before any page script: records shader compile/link failures and context loss straight from WebGL.
function instrument(noLock) {
  const X = window.__x3 = { shader: [], gl: [], rejections: [], lost: false };
  addEventListener('unhandledrejection', e => X.rejections.push(String(e.reason?.stack || e.reason)));
  addEventListener('webglcontextlost', () => { X.lost = true; }, true);
  const P = window.WebGL2RenderingContext?.prototype; if (!P) return;
  const src = new WeakMap(), sh = new WeakMap();
  const wrap = (k, f) => { const o = P[k]; P[k] = function (...a) { const r = o.apply(this, a); f.call(this, a, r); return r; }; };
  wrap('shaderSource', ([s, t]) => src.set(s, t));
  wrap('attachShader', ([p, s]) => sh.set(p, [...(sh.get(p) || []), s]));
  // Checked lazily so loading keeps its parallel shader compilation.
  let pending = [];
  const inspect = (gl, p) => {
    if (gl.isContextLost() || !gl.isProgram(p) || gl.getProgramParameter(p, gl.LINK_STATUS)) return;
    const logs = (sh.get(p) || []).map(s => gl.getShaderParameter(s, gl.COMPILE_STATUS) ? '' : (gl.getShaderInfoLog(s) || 'compile failed') + '\n' + (src.get(s) || '').slice(0, 300)).filter(Boolean);
    X.shader.push(((gl.getProgramInfoLog(p) || 'link failed') + '\n' + logs.join('\n')).trim().slice(0, 2000));
  };
  X.flush = () => { for (const [gl, p] of pending) inspect(gl, p); pending = []; };
  wrap('linkProgram', function ([p]) { pending.push([this, p]); });
  const del = P.deleteProgram; P.deleteProgram = function (p) { if (pending.length) { const i = pending.findIndex(e => e[1] === p); if (i >= 0) { inspect(this, p); pending.splice(i, 1); } } return del.call(this, p); };
  // A headed run must not capture the real mouse.
  if (noLock) Element.prototype.requestPointerLock = function () { return Promise.resolve(); };
}

// Samples the WebGL canvas right after a render, in the same task, so no preserveDrawingBuffer is needed.
function canvasStats() {
  const w = window.game.world, c = w.renderer.domElement;
  w.render();
  // Downscale through a 2D canvas; a full-frame readPixels leaves Chrome's compositor slow afterwards.
  const W = 96, H = 54, t = document.createElement('canvas'); t.width = W; t.height = H;
  const x2 = t.getContext('2d', { willReadFrequently: true }); x2.drawImage(c, 0, 0, W, H); const buf = x2.getImageData(0, 0, W, H).data;
  let n = 0, sum = 0, sq = 0, lit = 0; const colors = new Set();
  for (let i = 0; i < buf.length; i += 4) {
    const l = 0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2];
    n++; sum += l; sq += l * l; if (l > 12) lit++; colors.add((buf[i] >> 4) << 8 | (buf[i + 1] >> 4) << 4 | buf[i + 2] >> 4);
  }
  const mean = sum / n, sd = Math.sqrt(Math.max(0, sq / n - mean * mean));
  return { w: c.width, h: c.height, mean: +mean.toFixed(1), sd: +sd.toFixed(1), lit: +(lit / n).toFixed(3), colors: colors.size, ok: mean > 12 && lit / n > 0.3 && sd > 4 && colors.size > 8 };
}

async function run(kind, base) {
  const res = { browser: kind, checks: [], pageErrors: [], shaderErrors: [], consoleErrors: [], warnings: [], httpErrors: [], attempts: [] };
  const check = (name, ok, info) => { res.checks.push({ name, ok: !!ok, ...(info !== undefined ? { info } : {}) }); console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${info !== undefined ? '  ' + JSON.stringify(info) : ''}`); return !!ok; };
  console.log(`== ${kind}`);
  let s;
  const cfgs = process.env.HEADED ? LAUNCH[kind].filter(c => !c.headless) : LAUNCH[kind];
  for (const cfg of cfgs) {
    try { s = await launch(kind, cfg); res.attempts.push({ mode: cfg.name, ok: true }); break; }
    catch (e) { const msg = String(e.message || e).split('\n').filter(l => l.trim()).slice(0, 12).join(' | ').slice(0, 900); res.attempts.push({ mode: cfg.name, ok: false, error: msg }); console.log(`  launch '${cfg.name}' failed: ${msg}`); }
  }
  if (!check('WebGL2 available', s, s && { mode: s.cfg.name, ...s.gl })) { res.ok = false; return res; }
  res.mode = s.cfg.name; res.gpu = s.gl.gpu; res.version = s.ctx.browser()?.version();
  const page = s.page;
  const shot = name => page.screenshot({ path: path.join(OUT, `${kind}-${name}.jpg`), type: 'jpeg', quality: 85, timeout: 60000 }).catch(e => res.warnings.push('screenshot failed: ' + e.message));
  const until = (expr, ms = 20000) => page.waitForFunction(expr, null, { timeout: ms, polling: 100 }).then(() => true, () => false);
  try {
    await s.ctx.addInitScript(instrument, !s.cfg.headless);
    if (BUNDLE) await page.route(/\/assets\/game\.js(\?.*)?$/, r => r.fulfill({ body: BUNDLE, contentType: 'text/javascript' }));
    page.on('pageerror', e => res.pageErrors.push(String(e.stack || e).slice(0, 1500)));
    page.on('crash', () => res.pageErrors.push('page crashed'));
    page.on('console', m => {
      const t = m.text().slice(0, 1500);
      if (/Shader Error|Program Info Log|VALIDATE_STATUS|shader.*(fail|error)|error.*compil/i.test(t)) res.shaderErrors.push(t);
      else if (m.type() === 'error') { if (!/favicon/.test(t + m.location().url)) res.consoleErrors.push(t); }
      else if (m.type() === 'warning' && res.warnings.length < 40 && !res.warnings.includes(t) && !/lazy initialization|GPU stall due to ReadPixels|Glyph bbox was incorrect/.test(t)) res.warnings.push(t);
    });
    page.on('response', r => { if (r.status() >= 400 && !r.url().includes('favicon')) res.httpErrors.push(`${r.status()} ${r.url()}`); });
    page.on('requestfailed', r => { const f = r.failure()?.errorText || ''; if (!/abort|cancel|NS_BINDING_ABORTED/i.test(f)) res.httpErrors.push(`${f} ${r.url()}`); });

    const t0 = Date.now();
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await until('window.ready || !!window.failed', TIMEOUT);
    const st = await page.evaluate(() => ({ ready: !!window.ready, failed: window.failed || null, mode: window.game?.mode, err: document.getElementById('err')?.textContent || '' }));
    res.loadMs = Date.now() - t0;
    if (!check('game loads', st.ready, st.ready ? { loadMs: res.loadMs } : { ...st, errors: res.pageErrors.slice(0, 3) })) { await shot('failed'); throw new Error('load failed'); }
    check('title screen', await until('game.mode === "title" && !!game.ui._tstage'));
    await page.waitForTimeout(1500); await shot('1-title');
    let px = await page.evaluate(canvasStats); check('title canvas not black', px.ok, px);
    res.quality = await page.evaluate(() => game.world.quality);

    await page.keyboard.press('Enter');
    check('title menu opens', await until('game.ui._tstage === "menu"', 8000));
    await page.waitForTimeout(700); await shot('2-titlemenu');
    await page.keyboard.press('Enter');
    // Step through any intro dialogue or picker that a new game may open.
    const modal = () => page.evaluate(() => !!document.querySelector('.x3-open'));
    const clearModals = async () => { let quiet = 0; for (let i = 0; i < 120 && quiet < 4; i++) { if (await modal()) { quiet = 0; await page.keyboard.press('Enter'); } else quiet++; await page.waitForTimeout(250); } };
    let started = await until('game.mode === "play" || !!document.querySelector(".x3-open")', 15000);
    for (let i = 0; i < 5 && !await page.evaluate('game.mode === "play"'); i++) { if (await modal()) await clearModals(); else await page.keyboard.press('Enter'); await until('game.mode === "play"', 5000); }
    started = await page.evaluate('game.mode === "play"');
    if (!check('new game starts', started)) { await shot('failed'); throw new Error('start failed'); }
    await page.waitForTimeout(2000);
    await clearModals(); await until('!game.cine', 10000);

    const pos = () => page.evaluate(() => game.player.pos.toArray());
    const a = await pos(); let moved = 0;
    for (const key of ['KeyW', 'KeyD', 'KeyS']) {
      await page.keyboard.down(key);
      await until(`Math.hypot(game.player.pos.x - ${a[0]}, game.player.pos.z - ${a[2]}) > 4 || !!document.querySelector('.x3-open')`, key === 'KeyW' ? 12000 : 5000);
      await page.keyboard.up(key); const b = await pos();
      moved = +Math.hypot(b[0] - a[0], b[2] - a[2]).toFixed(2);
      if (moved > 1.5) break;
      await clearModals();
    }
    await clearModals();
    check('player walks', moved > 1.5, { moved });
    res.fps = await page.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(); const f = () => { n++; const d = performance.now() - t; if (d < 1500) requestAnimationFrame(f); else r(+(n * 1000 / d).toFixed(1)); }; requestAnimationFrame(f); }));
    await shot('3-play');
    px = await page.evaluate(canvasStats); check('play canvas not black', px.ok, px);

    await page.keyboard.press('Tab');
    check('Tab opens menu', await until('game.ui.isOpen', 8000));
    await page.waitForTimeout(800); await shot('4-menu');
    await page.keyboard.press('Tab');
    if (!await until('!game.ui.isOpen', 4000)) { await page.keyboard.press('Escape'); }
    check('menu closes', await until('!game.ui.isOpen', 4000));

    // Exercise the other presets and the distortion pass so their shaders compile here too.
    const extra = await page.evaluate(async () => {
      const w = game.world, q0 = w.quality, out = {};
      const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      for (const q of ['low', 'medium', 'high']) { w.setQuality(q); await frame(); out[q] = w.post.stats.tris; }
      w.setQuality(q0); w.post.fx.distort = 1; await frame(); w.post.fx.distort = 0; await frame();
      const A = game.audio, bufs = A?._bufs ? [...A._bufs.values()] : [];
      return { tris: out, audio: { state: A?.ctx?.state || 'none', decoded: bufs.filter(Boolean).length, failed: bufs.filter(v => v === null).length } };
    });
    res.audio = extra.audio; res.tris = extra.tris;
    px = await page.evaluate(canvasStats); check('canvas ok after quality switch', px.ok, px);
    if (extra.audio.failed) res.warnings.push(`${extra.audio.failed} audio buffers failed to decode`);

    // Campaign content: dialogue, a rift, and boss mechanics.
    if (await page.evaluate(() => !!game.adv)) {
      await page.evaluate(() => { game.noSave = true; game.adv.talkTo(game.adv.byId.prof); });
      check('dialogue opens', await until('game.ui3.open', 5000)); await page.waitForTimeout(1500); await shot('5-talk');
      const camp = await page.evaluate(async () => {
        const g = game, A = g.adv, wait = ms => new Promise(r => setTimeout(r, ms)); g.noSave = true; g.godMode = true; g.manual = true;
        const run = async s => { for (let i = 0; i < s * 10; i++) { g.step(0.05); g.step(0.05); await wait(0); } g.world.render(); };
        const out = [];
        g.clearWorld(); g.resetState(); A.enable(true); A.setStage(2, 8); g.populate(); const o = A.cores[0]; await g.x.warp(o.x + 20, o.z, 1.57); await run(1); out.push(!!o.mesh.userData.rift);
        for (const id of ['groudon-story', 'giratina-story', 'eternatus']) { await A.jump(id); const B = g.x.alphas.find(a => a.id === id.split('-')[0]); g.x.startAlpha(B); await run(6.5); if (!g.battle) { out.push(false); continue; } g.battle.cx.mech.cd = 0; await run(4); out.push(g.battle.cx.mech.state !== 'idle'); }
        return out;
      });
      check('campaign scenes and boss mechanics render', camp.every(Boolean), camp); await shot('6-boss');
      px = await page.evaluate(canvasStats); check('boss canvas not black', px.ok, px);
    }
  } catch (e) {
    if (!res.checks.some(c => !c.ok)) check('run completed', false, String(e.message || e).slice(0, 500));
    await shot('failed');
  } finally {
    try {
      const x = await page.evaluate(() => {
        const X = window.__x3 || { shader: [], rejections: [] }; X.flush?.();
        const progs = window.game?.world?.renderer?.info?.programs || [];
        for (const p of progs) if (p.diagnostics && !p.diagnostics.runnable) X.shader.push(`${p.name}: ${p.diagnostics.programLog} ${p.diagnostics.vertexShader?.log} ${p.diagnostics.fragmentShader?.log}`);
        return { shader: X.shader, rejections: X.rejections, lost: X.lost, programs: progs.length };
      });
      res.shaderErrors.push(...x.shader); res.pageErrors.push(...x.rejections.map(r => 'unhandled rejection: ' + r)); res.programs = x.programs;
      if (x.lost) res.pageErrors.push('WebGL context lost');
    } catch {}
    await shutdown(s);
  }
  check('no page errors', !res.pageErrors.length, res.pageErrors.length ? res.pageErrors.slice(0, 5) : undefined);
  check('no shader errors', !res.shaderErrors.length, res.shaderErrors.length ? res.shaderErrors.slice(0, 3) : undefined);
  check('no console errors', !res.consoleErrors.length, res.consoleErrors.length ? res.consoleErrors.slice(0, 5) : undefined);
  if (res.httpErrors.length) console.log('  HTTP errors:', res.httpErrors.slice(0, 8).join(', '));
  for (const w of res.warnings.slice(0, 8)) console.log('  warn:', w.slice(0, 300));
  res.ok = res.checks.every(c => c.ok);
  console.log(`${res.ok ? 'PASS' : 'FAIL'}  ${kind} ${res.version || ''} [${res.mode}] ${res.fps ?? '?'} fps, quality=${res.quality}, audio=${JSON.stringify(res.audio)}`);
  return res;
}

fs.mkdirSync(OUT, { recursive: true });
let base = process.argv[2] || process.env.BASE_URL;
if (!base) { const { serve } = await import('./serve.mjs'); server = await serve(0); base = server.url + '/'; }
const results = [];
try {
  for (const kind of ['chromium', 'firefox', 'webkit']) if (!ONLY || ONLY.includes(kind)) results.push(await run(kind, base));
} finally {
  for (const s of [...live]) await shutdown(s);
  if (server) { server.srv.closeAllConnections?.(); server.srv.close(); }
}
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ url: process.argv[2] || 'local', date: new Date().toISOString(), results }, null, 1));
const bad = results.filter(r => !r.ok);
console.log(bad.length ? `FAIL: ${bad.map(r => r.browser).join(', ')}` : 'ALL BROWSERS PASSED');
process.exit(bad.length ? 1 : 0);
