// Compares the High / Medium / Low graphics presets at 1920x1080.
// Usage: node tools/x3_quality.mjs
// Env: BUNDLE=path (serve this file instead of assets/game.js)  ONLY=forest,lake  OUT=dir  FRAMES=n  ROUNDS=n  METRIC=gpu|frame
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, waitReady } from './harness.mjs';

const OUT = process.env.OUT || 'artifacts/x3';
const SHOTS = path.join(OUT, 'quality');
const FRAMES = +(process.env.FRAMES || 24), ROUNDS = +(process.env.ROUNDS || 5);
const NEED = 0.5;
const PRESETS = ['high', 'medium', 'low'];
const SCENES = [
  { id: 'forest', name: 'Dense forest', at: [-215, 112, 1.0] },
  { id: 'meadow', name: 'Meadow start', at: null },
  { id: 'lake', name: 'Mirror Lake', at: [120, 125, -1.57] },
  { id: 'swamp', name: 'Mirefen Marsh', at: [-470, 452, 1.0] },
  { id: 'coast', name: 'Sunspire coast', at: [30, 430, Math.PI] },
  { id: 'snow', name: 'Frostfang Heights', at: [-480, -207, -2.2] },
].filter(s => !process.env.ONLY || process.env.ONLY.split(',').includes(s.id));
fs.mkdirSync(SHOTS, { recursive: true });

const median = a => { const s = a.filter(v => v != null).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
const r2 = v => v == null ? null : +v.toFixed(2);
const pct = v => (v * 100).toFixed(1) + '%';
let fails = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); if (!ok) fails++; };

await withBrowser(async ({ page, url, errors }) => {
  if (process.env.BUNDLE) { const body = fs.readFileSync(process.env.BUNDLE); await page.route(/\/assets\/game\.js(\?.*)?$/, r => r.fulfill({ body, contentType: 'text/javascript' })); }
  await page.goto(url + '/?play=1&fixedres=1&quality=high');
  await waitReady(page, errors, '(window.ready && game.mode === "play") || !!window.failed', 180000);
  const failed = await page.evaluate('window.failed'); if (failed) throw new Error(failed);
  await page.waitForTimeout(800);

  const info = await page.evaluate(() => {
    const g = game, w = g.world, gl = w.renderer.getContext();
    const e = gl.getExtension('WEBGL_debug_renderer_info'), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    g.manual = true; g.godMode = true; g.timers = [];
    if (g.adv?.on && g.adv.s) { g.adv.s.free = true; g.adv.buildWalls?.(); } // story seals must not block the test sites dbg.freeze(); dbg.weather('clear'); dbg.time(11);
    document.getElementById('ui').style.visibility = 'hidden';
    const px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const T = window.__q = {
      start: [g.player.pos.x, g.player.pos.z, g.cam.yaw],
      async go(at) {
        const [x, z, yaw] = at || T.start;
        w.setQuality('high'); dbg.weather('clear'); w.sky.time = 11; w.sky.envT = -99;
        if (g.x?.warp) await g.x.warp(x, z, yaw); else dbg.tp(x, z, yaw);
        g.timers = []; for (const c of g.creatures) c.graceT = 999;
        dbg.advance(1.5, 30, false); w.render();
        return [x, z, yaw].map(v => +v.toFixed(2));
      },
      set(q) { w.setQuality(q); w.update(0); w.render(); w.render(); sync(); },
      // One batch: wall time bounded by readPixels, plus GPU time from a timer query when supported.
      async batch(n) {
        for (let i = 0; i < 4; i++) w.render(); sync();
        let q = null; if (ext) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); }
        const t0 = performance.now(); for (let i = 0; i < n; i++) w.render();
        const cpu = (performance.now() - t0) / n;
        if (q) gl.endQuery(ext.TIME_ELAPSED_EXT);
        sync(); const ms = (performance.now() - t0) / n;
        let gpu = null;
        if (q) {
          for (let i = 0; i < 200 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); i++) await new Promise(r => setTimeout(r, 4));
          if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) && !gl.getParameter(ext.GPU_DISJOINT_EXT)) gpu = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 / n || null;
          gl.deleteQuery(q);
        }
        return { ms, cpu, gpu };
      },
      stats() { const s = w.post.stats; return { tris: s.tris, calls: s.calls, res: `${g.canvas.width}x${g.canvas.height}`, msaa: w.post.sceneRT.samples, shadowMap: w.sky.sun.shadow.mapSize.x, lodScale: w.lodScale }; },
      grab() { w.render(); w.post.frame = 0; w.water.fc = 0; w.water.lastP = null; w.render(); const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, b = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; },
      diff(a, b) { if (a.length !== b.length) return 255; let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4 * 3); },
    };
    return { gpu: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), timerQuery: !!ext, width: innerWidth, height: innerHeight };
  });
  console.log(JSON.stringify(info));
  const save = (name, data) => fs.writeFileSync(path.join(SHOTS, name), Buffer.from(data.split(',')[1], 'base64'));
  const shot = async name => { await page.evaluate(() => game.world.render()); await page.screenshot({ path: path.join(SHOTS, name), type: 'jpeg', quality: 88 }); };

  const out = [];
  for (const S of SCENES) {
    const at = await page.evaluate(at => __q.go(at), S.at);
    const res = {};
    for (const q of PRESETS) { // warm up and capture
      res[q] = { ...(await page.evaluate(q => { __q.set(q); return __q.stats(); }, q)), s: [] };
      await shot(`${S.id}-${q}.jpg`);
    }
    for (let r = 0; r < ROUNDS; r++) for (const q of (r % 2 ? [...PRESETS].reverse() : PRESETS)) // interleave to cancel drift
      res[q].s.push(await page.evaluate(async ([q, n]) => { __q.set(q); return __q.batch(n); }, [q, FRAMES]));
    for (const q of PRESETS) { const o = res[q]; o.frameMs = r2(median(o.s.map(s => s.ms))); o.cpuMs = r2(median(o.s.map(s => s.cpu))); o.gpuMs = r2(median(o.s.map(s => s.gpu))); delete o.s; }
    const useGpu = process.env.METRIC !== 'frame' && PRESETS.every(q => res[q].gpuMs);
    const key = useGpu ? 'gpuMs' : 'frameMs';
    const red = { tris: 1 - res.low.tris / res.high.tris, time: 1 - res.low[key] / res.high[key], metric: key, frame: 1 - res.low.frameMs / res.high.frameMs, gpu: res.high.gpuMs && res.low.gpuMs ? 1 - res.low.gpuMs / res.high.gpuMs : null };
    const pass = red.tris >= NEED && red.time >= NEED;
    console.log(`\n${S.name} @ ${at.join(', ')}`);
    for (const q of PRESETS) { const o = res[q]; console.log(`  ${q.padEnd(6)} ${(o.tris / 1e6).toFixed(2)}M tris  ${String(o.calls).padStart(4)} calls  gpu ${o.gpuMs ?? 'n/a'} ms  frame ${o.frameMs} ms  ${o.res}  msaa ${o.msaa}  shadow ${o.shadowMap}`); }
    check(`${S.id}: triangles -${pct(red.tris)}, ${key} -${pct(red.time)} (need >= ${pct(NEED)})`, pass);
    // side-by-side comparison sheet
    save(`${S.id}-compare.jpg`, await page.evaluate(async ([imgs, labels]) => {
      const c = document.createElement('canvas'); c.width = 1920; c.height = 540; const x = c.getContext('2d');
      for (let i = 0; i < 2; i++) { const im = new Image(); im.src = imgs[i]; await im.decode(); x.drawImage(im, i * 960, 0, 960, 540); x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(i * 960 + 10, 10, 430, 34); x.fillStyle = '#fff'; x.font = 'bold 20px sans-serif'; x.fillText(labels[i], i * 960 + 20, 34); }
      return c.toDataURL('image/jpeg', 0.88);
    }, [['high', 'low'].map(q => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(SHOTS, `${S.id}-${q}.jpg`)).toString('base64')), ['high', 'low'].map(q => `${q.toUpperCase()}  ${(res[q].tris / 1e6).toFixed(2)}M tris  ${res[q][key]} ms`)]));
    for (const k of ['tris', 'time', 'frame', 'gpu']) if (red[k] != null) red[k] = +red[k].toFixed(3);
    out.push({ id: S.id, name: S.name, at, presets: res, reduction: red, pass });
  }

  // Round trip through every transition, without stepping the game (as when switching from the pause menu).
  console.log('');
  const rt = await page.evaluate(() => {
    const w = game.world, ref = {};
    for (const q of ['high', 'medium', 'low']) { __q.set(q); ref[q] = { img: __q.grab(), tris: w.post.stats.tris }; }
    const rows = [];
    for (const [a, b] of [['high', 'low'], ['low', 'high'], ['high', 'medium'], ['medium', 'low'], ['low', 'medium'], ['medium', 'high']]) {
      w.setQuality(a); w.render(); w.setQuality(b); const img = __q.grab();
      rows.push({ from: a, to: b, diff: +__q.diff(img, ref[b].img).toFixed(3), tris: w.post.stats.tris === ref[b].tris, lodScale: w.lodScale });
    }
    return rows;
  });
  check('runtime switching between all presets', rt.every(r => r.diff < 0.5 && r.tris), rt.map(r => `${r.from}>${r.to}:${r.diff}`).join(' '));
  const ls = Object.fromEntries(rt.map(r => [r.to, r.lodScale]));
  check('world.lodScale', ls.high === 1 && Math.abs(ls.medium - 0.8) < 0.06 && Math.abs(ls.low - 0.6) < 0.06, JSON.stringify(ls));

  // Distortion effect
  const dist = {}; await page.evaluate(() => __q.go(null));
  for (const q of ['high', 'low']) {
    dist[q] = await page.evaluate(q => {
      const w = game.world, fx = w.post.fx; __q.set(q); const def = fx.distort; const a = __q.grab();
      fx.distort = 1; const b = __q.grab(); fx.distort = 0.5; const half = __q.diff(a, __q.grab()); fx.distort = 0; const c = __q.grab(); fx.distort = 1;
      return { def, on: +__q.diff(a, b).toFixed(2), half: +half.toFixed(2), off: +__q.diff(a, c).toFixed(3) };
    }, q);
    await shot(`distort-${q}.jpg`); await page.evaluate(() => { game.world.post.fx.distort = 0; });
    check(`post.fx.distort (${q})`, dist[q].def === 0 && dist[q].on > 5 && dist[q].half > 1 && dist[q].half < dist[q].on && dist[q].off < 0.5, JSON.stringify(dist[q]));
  }
  await page.evaluate(() => game.world.setQuality('high'));
  const errs = errors.filter(e => /error|shader/i.test(e));
  check('no page or shader errors', !errs.length, errs.slice(0, 3).join(' | ').slice(0, 600));
  fs.writeFileSync(path.join(OUT, 'quality.json'), JSON.stringify({ date: new Date().toISOString(), ...info, bundle: process.env.BUNDLE || 'assets/game.js', frames: FRAMES, rounds: ROUNDS, required: NEED, pass: !fails, scenes: out, switching: rt, distort: dist }, null, 1));
}, { width: 1920, height: 1080 });
console.log(fails ? `\nFAIL (${fails})` : '\nALL PASSED');
process.exitCode = fails ? 1 : 0;
