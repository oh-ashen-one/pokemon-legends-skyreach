// Stutter benchmark: 1% lows and frame spikes on the Medium preset at 1920x1080.
//   node tools/x6g_bench.mjs before     record the baseline into artifacts/x6/gfx.json
//   node tools/x6g_bench.mjs after      record the current build next to the baseline
//   node tools/x6g_bench.mjs compare    interleave before/after runs (needs BUNDLE_BEFORE)
// Env: RUNS=3  BUNDLE=file (serve this instead of assets/game.js)  BUNDLE_BEFORE=file  OUT=file  CPU=1 (CPU throttle)
//      TRACE=1 (print the slowest frames)  ONLY=traversal,battle
//
// Every run starts in a fresh browser profile, so shaders, textures and models are cold.
// The game's own animation loop is driven with a fixed 1/60 s step. Each frame's cost is
//   work done by async tasks since the previous frame + game.frame() + waiting for the GPU (1px readPixels),
// so hitches show up even on machines that would otherwise sit at the display's refresh cap.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { withBrowser, waitReady } from './harness.mjs';

const mode = process.argv[2] || 'after';
const RUNS = +(process.env.RUNS || 3), CPU = +(process.env.CPU || 1);
const OUT = process.env.OUT || 'artifacts/x6/gfx.json';
const ONLY = process.env.ONLY?.split(',');
const QUERY = '?play=1&story=1&x4=1&fixedres=1&quality=medium';
const PHASES = [
  { id: 'traversal', name: 'Cold traversal (Whisperwood to Mirefen, models streaming in)', secs: 24 },
  { id: 'battle', name: 'Battle start (first fight of the session, cold opponent models)', secs: 16 },
].filter(p => !ONLY || ONLY.includes(p.id));

const r1 = v => +v.toFixed(1), r2 = v => +v.toFixed(2);
const median = a => { const s = a.slice().sort((x, y) => x - y); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };

export function summarize(ts) {
  const s = ts.slice().sort((a, b) => a - b), n = s.length, tot = s.reduce((a, b) => a + b, 0);
  const k = Math.max(1, Math.round(n / 100)), worst = s.slice(n - k).reduce((a, b) => a + b, 0) / k;
  const med = s[n >> 1], thr = Math.max(med * 2, med + 8);
  const spikes = s.filter(t => t > thr);
  return {
    frames: n, avgFps: r1(1000 * n / tot), low1Fps: r1(1000 / worst), low1Ms: r1(worst),
    medianMs: r2(med), p99Ms: r1(s[Math.min(n - 1, Math.floor(n * 0.99))]), worstMs: r1(s[n - 1]),
    spikes: spikes.length, spikeExcessMs: r1(spikes.reduce((a, t) => a + t - med, 0)),
    over33: s.filter(t => t > 33.3).length, over50: s.filter(t => t > 50).length,
  };
}

// Runs inside the page before any game code.
function install() {
  const raf = window.requestAnimationFrame.bind(window); let q = null;
  window.requestAnimationFrame = cb => { if (q) { q.push(cb); return 0; } return raf(cb); };
  window.__x6 = { take() { q = []; }, pump(t) { const c = q; q = []; for (const f of c) f(t); }, give() { const c = q; q = null; for (const f of c) raf(f); } };
  // repeatable Math.random
  let s = 20270101; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

async function prepare() {
  const g = game, A = g.adv, X = g.x, W = g.world;
  g.manual = true; g.noSave = true; g.godMode = true; g.ui3.learn = async () => -1;
  // Same state a ?jump= link builds, without preloading the destination.
  dbg.SAGA.JUMPS4._x6 = { ch: 4, st: 0, at: [-8, 242, 0], t: 11, lv: 40, team: [['charizard', 40], ['blastoise', 40], ['venusaur', 40], ['gengar', 40]] };
  await X.jump('_x6'); delete dbg.SAGA.JUMPS4._x6;
  g.streaming = true; g.streamed = true; // background streaming of the opening area is treated as finished
  dbg.freeze(); dbg.weather('clear'); g.timers = []; X.shinyRate = 0;
  g.damageHook = (a, d, v) => Math.min(v, d.mon.maxHp * 0.02);

  // Fixed cast: every spawn slot always gets the same species.
  const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  X.w4.pick = sl => { const l = [...(sl.near?.size ? sl.near : sl.alts)].filter(id => X.available(id) && !dbg.DATA.SPECIES[id].base && X.w4.open(id)); return l.length ? l[hash(sl.reg + sl.k) % l.length] : null; };

  // Route along the grove trail.
  const pts = ['grove', 'marsh'].flatMap(id => dbg.TER.trails.find(t => t.id === id).pts.map(p => [p[0], p[1]])); const acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const at = d => { d = Math.max(0, Math.min(acc.at(-1), d)); let i = 1; while (i < acc.length - 1 && acc[i] < d) i++; const f = (d - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1]); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]; };
  const yawAt = d => { const a = at(d), b = at(d + 14); return Math.atan2(a[0] - b[0], a[1] - b[1]); };

  const gl = W.renderer.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const ch = new MessageChannel(); let wake; ch.port1.onmessage = () => wake(); const turn = () => new Promise(r => { wake = r; ch.port2.postMessage(0); });
  const P = g.player, orig = P.update.bind(P), B = window.B = { d: 20, on: false, clock: performance.now(), allow: false };
  const sb = g.startBattle.bind(g); g.startBattle = (e, amb) => { if (B.allow) return sb(e, amb); e.calm?.(); e.graceT = 5; };
  P.update = (dt, y) => {
    if (B.on) { B.d += 22 * dt; const [x, z] = at(B.d), yaw = yawAt(B.d); P.input = { x: -Math.sin(yaw), y: -Math.cos(yaw), world: true, sprint: false, speed: 22 }; g.cam.yaw = yaw + Math.sin(B.d * 0.02) * 0.5; orig(dt, y); P.pos.x = x; P.pos.z = z; P.pos.y = g.groundAt(x, z); P.sync?.(0); A.safe = [x, z]; return; }
    orig(dt, y);
  };
  const place = (x, z, yaw) => { g.recall(true); for (const sl of [...X.slots, ...X.lairs, ...X.roamers]) { X.drop(sl); if (sl.x4) sl.cur = null; } dbg.tp(x, z, yaw); g.zone = ''; g.sendOut(true); };

  // Arrive at the start of the route the way fast travel does; everything further along is still cold.
  { const [x, z] = at(B.d); await X.warp(x, z, yawAt(B.d)); }
  for (let i = 0; i < 30; i++) g.step(1 / 30);
  for (let i = 0; i < 5; i++) { W.render(); sync(); }

  window.__x6.take(); await new Promise(r => setTimeout(r, 100)); g.manual = false; B.clock = g.last;
  const step = () => { B.clock += 1000 / 60; g.last = B.clock - 1000 / 60; window.__x6.pump(B.clock); };
  B.idle = async n => { for (let i = 0; i < n; i++) { await new Promise(r => setTimeout(r, 16)); step(); } };
  B.run = async (secs, hook) => {
    const n = Math.round(secs * 60), ts = [], info = [], m0 = Object.keys(dbg.MODELS).length, p0 = W.renderer.info.programs.length; let spawned = 0; const seen = new Set(g.creatures);
    dbg.UTIL.reseed(4242); sync();
    for (let i = 0; i < n; i++) {
      const t0 = performance.now(), pa = W.renderer.info.programs.length, known = B.trace ? new Set(W.renderer.info.programs) : null, ta = W.renderer.info.memory.textures, ma = Object.keys(dbg.MODELS).length;
      // Give async loading a fixed slice of wall time; count only the turns in which something actually ran.
      let busy = 0, last = t0, turns = 0;
      do { await turn(); const t = performance.now(), dt = t - last; if (dt > 0.25) busy += dt; last = t; turns++; } while (t0 + (B.gap ?? 4) > last || turns < 2);
      const t1 = performance.now(); hook(i, i / 60); step(); const t2 = performance.now(); sync(); const t3 = performance.now();
      const cost = busy + (t3 - t1); ts.push(cost);
      let born = 0; for (const c of g.creatures) if (!seen.has(c)) { seen.add(c); born++; } spawned += born;
      if (cost > 18) info.push({ i, ms: +cost.toFixed(1), async: +busy.toFixed(1), cpu: +(t2 - t1).toFixed(1), gpu: +(t3 - t2).toFixed(1), prog: W.renderer.info.programs.length - pa, tex: W.renderer.info.memory.textures - ta, models: Object.keys(dbg.MODELS).length - ma, born, ...(known ? { newProg: W.renderer.info.programs.filter(q => !known.has(q)).map(q => q.name + ':' + q.cacheKey.slice(-60)), who: g.creatures.slice(-born || g.creatures.length).map(c => c.id) } : {}) });
    }
    info.sort((a, b) => b.ms - a.ms);
    return { ts, models: Object.keys(dbg.MODELS).length - m0, programs: W.renderer.info.programs.length - p0, spawned, slow: info.slice(0, 12) };
  };
  B.traversal = async secs => { X.tick = 0; A.tickT = 0; B.on = true; const r = await B.run(secs, () => { for (const c of g.creatures) c.graceT = 99; }); B.on = false; P.input = { x: 0, y: 0, world: false }; return r; };
  B.battle = async secs => {
    const foes = [['ceruledge', 'garchomp', 'tyranitar'], ['chandelure', 'metagross', 'hydreigon']];
    place(10, 150, 0); dbg.clearNear(120); const n = A.byId.t14; await dbg.load(n.key); n.place(10, 138); n.show();
    for (const id of foes.flat()) dbg.unload(id);
    await B.idle(60); g.recall(true); await B.idle(20);
    let k = 0, started = -1, fights = 0; const half = Math.round(secs * 30);
    const r = await B.run(secs, i => {
      const f = Math.floor(i / half), j = i % half;
      if (j === 0 && g.battle) { g.endBattle('x'); g.timers = []; g.vfx.clear(); g.recall(true); g.healAll(); g.lead = 1; n.state = 'idle'; n.place(10, 138); dbg.tp(10, 150, 0); started = -1; }
      if (j === 30) { B.allow = true; A.startTrainer(n, foes[f % 2].map(id => dbg.DATA.makeMon(id, 40)), {}); }
      const b = g.battle; if (!b) return; if (started < 0) { started = i; fights++; }
      if (g.ally && i > started + 50 && (i - started) % 50 === 0) { g.ally.cds[k % 4] = 0; b.command(k++ % 4); }
    });
    r.fights = fights; return r;
  };
  await B.idle(120);
  const e = gl.getExtension('WEBGL_debug_renderer_info');
  return { gpu: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '', res: g.canvas.width + 'x' + g.canvas.height, quality: W.quality };
}

async function runOnce(bundle) {
  return withBrowser(async ({ page, url, errors, ctx }) => {
    if (bundle) { const body = fs.readFileSync(bundle); await page.route(/\/assets\/game\.js(\?.*)?$/, r => r.fulfill({ body, contentType: 'text/javascript' })); }
    await page.addInitScript(install);
    await page.goto(url + '/' + QUERY); await waitReady(page, errors, '(window.ready && game.mode === "play") || !!window.failed', 180000);
    const f = await page.evaluate('window.failed'); if (f) throw new Error(f);
    const info = await page.evaluate(prepare); if (process.env.TRACE) await page.evaluate(() => { B.trace = true; });
    if (CPU > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU }); }
    const out = { info, load: r1(os.loadavg()[0]), phases: {} };
    for (const p of PHASES) {
      const r = await page.evaluate(([id, s]) => B[id](s), [p.id, p.secs]);
      const { ts, slow, ...extra } = r; out.phases[p.id] = { ...summarize(ts), ...extra };
      const s = out.phases[p.id];
      console.log(`  ${p.id.padEnd(10)} avg ${s.avgFps}  1%low ${s.low1Fps} fps (${s.low1Ms} ms)  med ${s.medianMs}  worst ${s.worstMs}  spikes ${s.spikes} (+${s.spikeExcessMs} ms)  >33ms ${s.over33}  models ${s.models} spawned ${s.spawned} progs ${s.programs}`);
      if (process.env.TRACE) for (const x of slow) console.log('    ', JSON.stringify(x));
    }
    if (errors.length) out.errors = errors.slice(0, 5);
    return out;
  }, { width: 1920, height: 1080 });
}

function aggregate(runs) {
  const phases = {};
  for (const p of PHASES) { const o = phases[p.id] = { name: p.name, secs: p.secs }; for (const k of Object.keys(runs[0].phases[p.id])) o[k] = r2(median(runs.map(r => r.phases[p.id][k]))); }
  return { date: new Date().toISOString(), ...runs[0].info, cpuThrottle: CPU, runs: runs.length, phases, each: runs.map(({ info, ...r }) => r) };
}

async function collect(label, bundle, into = []) {
  for (let i = 0; i < RUNS; i++) { console.log(`${label} run ${i + 1}/${RUNS}`); into.push(await runOnce(bundle)); }
  // One more pair of runs when the 1% low disagrees between runs.
  const noisy = PHASES.some(p => { const v = into.map(r => r.phases[p.id].low1Ms); return into.length > 1 && Math.max(...v) > Math.min(...v) * 1.5; });
  if (noisy && !process.env.NORETRY) for (let i = 0; i < 2; i++) { console.log(`${label} extra run ${i + 1} (noisy)`); into.push(await runOnce(bundle)); }
  return into;
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
const doc = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
doc.method = {
  script: 'tools/x6g_bench.mjs', query: QUERY, viewport: '1920x1080',
  frameCost: 'async main-thread work since the previous frame + game.frame() + GPU completion, fixed 1/60 s step, fresh browser profile per run',
  low1: 'average of the slowest 1% of frames', spike: 'a frame costing more than max(2x median, median + 8 ms)', aggregate: 'median across runs',
};
if (mode === 'compare') {
  const a = [], b = [];
  for (let i = 0; i < RUNS; i++) for (const k of i % 2 ? ['after', 'before'] : ['before', 'after']) { console.log(`${k} run ${i + 1}/${RUNS}`); (k === 'before' ? a : b).push(await runOnce(k === 'before' ? process.env.BUNDLE_BEFORE : process.env.BUNDLE)); }
  doc.interleaved = { before: aggregate(a), after: aggregate(b) };
} else doc[mode] = aggregate(await collect(mode, process.env.BUNDLE));
const delta = (a, b) => Object.fromEntries(Object.keys(a.phases).filter(k => b.phases[k]).map(k => [k, Object.fromEntries(['avgFps', 'low1Fps', 'low1Ms', 'medianMs', 'p99Ms', 'worstMs', 'spikes', 'spikeExcessMs', 'over33', 'over50'].map(m => [m, [a.phases[k][m], b.phases[k][m]]]))]));
if (doc.before && doc.after) doc.delta = delta(doc.before, doc.after);
if (doc.interleaved) doc.interleaved.delta = delta(doc.interleaved.before, doc.interleaved.after);
fs.writeFileSync(OUT, JSON.stringify(doc, null, 1));
for (const k of ['before', 'after']) if (doc[k]) for (const [id, s] of Object.entries(doc[k].phases)) console.log(`${k.padEnd(7)} ${id.padEnd(10)} avg ${s.avgFps}  1%low ${s.low1Fps} fps  med ${s.medianMs} ms  p99 ${s.p99Ms}  worst ${s.worstMs}  spikes ${s.spikes}  excess ${s.spikeExcessMs} ms  >33 ${s.over33}`);
if (doc.interleaved) console.log(JSON.stringify(doc.interleaved.delta));
