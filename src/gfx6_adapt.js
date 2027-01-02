// Dynamic resolution and frame pacing.
import { blur } from './relief.js';

// Asynchronous GPU frame timing, where the browser offers it.
export class GpuTimer {
  constructor(renderer) {
    this.gl = renderer.getContext(); this.ext = null; this.q = []; this.free = []; this.cur = null; this.ms = 0; this.n = 0;
    try { this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2'); } catch {}
  }
  get ok() { return !!this.ext; }
  begin() {
    if (!this.ext || this.cur) return; this.poll(); if (this.q.length > 4) return;
    this.cur = this.free.pop() || this.gl.createQuery(); this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.cur);
  }
  end() { if (!this.cur) return; this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.q.push(this.cur); this.cur = null; }
  poll() {
    const gl = this.gl;
    while (this.q.length && gl.getQueryParameter(this.q[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = this.q.shift(), ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      if (!gl.getParameter(this.ext.GPU_DISJOINT_EXT) && ms > 0 && ms < 500) { this.ms = this.n ? this.ms + (Math.min(ms, this.ms * 2 + 4) - this.ms) * 0.12 : ms; this.n++; this.at = performance.now(); }
      this.free.push(q);
    }
  }
  get fresh() { return this.n > 10 && performance.now() - this.at < 1000; }
}

const MIN = 0.65, STEP = 0.05;

// Holds a target frame rate by nudging world.dynScale in small steps.
// GPU load (when measurable) triggers a step down before frames are missed; otherwise the
// share of late frames in a short window does. Single hitches are ignored.
export class DynRes {
  constructor(world) { this.w = world; this.on = true; this.target = 60; this.cap = 0; this.refresh = 0; this.fast = []; this.reset(); }
  reset() { this.buf = []; this.t = 0; this.cool = 1; this.good = 0; this.hold = 4; this.lastUp = -99; this.clock = 0; this.trial = null; this.distrust = 0; }
  get goal() { let g = this.target; if (this.cap) g = Math.min(g, this.cap); if (this.refresh && g > 60 && !this.noClamp) g = Math.min(g, Math.max(60, this.refresh)); return g; }
  // Called for every animation callback with the raw interval, to learn the display's refresh rate.
  tick(ms) { if (ms < 3 || ms > 50) return; this.fast.push(ms); if (this.fast.length >= 120) { this.fast.sort((a, b) => a - b); const hz = 1000 / this.fast[12]; this.refresh = Math.max(this.refresh, Math.round(hz)); this.fast.length = 0; } }
  set(v) { const w = this.w; v = Math.round(Math.max(MIN, Math.min(1, v)) * 1000) / 1000; if (v === w.dynScale) return false; const before = w.pixelRatio; w.dynScale = v; w.resize(); return w.pixelRatio !== before; }
  update(dt, gpu = 0, cpu = 0) {
    if (!this.on || !(dt > 0)) return;
    const w = this.w, budget = 1 / this.goal; this.clock += dt; this.cool -= dt;
    if (dt > 0.25) return; // tab switch or a long stall
    this.buf.push(Math.min(dt, budget * 3)); this.t += dt;
    if (this.t < 0.4 || this.buf.length < 8) return;
    const s = this.buf.sort((a, b) => a - b), n = s.length, span = this.t; this.buf = []; this.t = 0;
    // trimmed mean: drop the slowest tenth so one hitch can't drag the resolution down
    const m = Math.max(1, Math.floor(n * 0.9)); let sum = 0; for (let i = 0; i < m; i++) sum += s[i];
    let avg = sum / m; if (this.cap && this.cap < 60 && this.cap !== 30) { for (let i = m; i < n; i++) sum += Math.min(s[i], budget * 2); avg = sum / n; }
    this.distrust -= span;
    const load = avg / budget, g = gpu && this.distrust <= 0 ? gpu / 1000 / budget : 0, c = cpu ? cpu / 1000 / budget : 0;
    // A cap that doesn't divide the refresh rate (40 on 60 Hz) alternates short and long frames by design.
    const uneven = this.cap && this.cap < 60 && this.cap !== 30;
    let late = 0; if (!uneven) for (const v of s) if (v > budget * 1.3) late++;
    this.load = load; this.gpuLoad = g;
    const slow = load > 1.07 || (late / n > 0.2 && late >= 3);
    // Some drivers report inflated GPU times. If pre-emptive steps don't lower them, stop trusting the timer for a while.
    if (this.trial && (this.trial.t -= span) <= 0) { const T = this.trial; this.trial = null; if (!slow && g > T.g * 0.97) { this.distrust = 60; this.set(T.from); this.cool = 1; return; } }
    const over = slow || g > 0.95;
    // Resolution can't fix a CPU-bound frame or a browser that throttles its own refresh.
    const cpuBound = g ? g < 0.55 && load > 1.07 : c > 0.9 && c > load * 0.85;
    if (over) {
      this.good = 0;
      if (this.cool > 0 || cpuBound || w.dynScale <= MIN) return;
      if (this.clock - this.lastUp < 6) this.hold = Math.min(40, this.hold * 2); // that step up didn't hold; wait longer next time
      const sev = Math.max(load, g / 0.85), want = w.dynScale * Math.sqrt(1 / Math.max(1.05, sev));
      const d = Math.max(STEP, Math.min(0.1, Math.round((w.dynScale - want) / STEP) * STEP));
      if (!slow && !this.trial) this.trial = { from: w.dynScale, g, t: 2 };
      if (slow) this.trial = null;
      this.set(w.dynScale - d); this.cool = 0.6; return;
    }
    if (w.dynScale >= 1) { if (this.clock - this.lastUp > 30) this.hold = 4; return; }
    const next = Math.min(1, w.dynScale + STEP), grow = (next / w.dynScale) ** 2;
    const room = load < 1.04 && late / n < 0.08 && (!g || g * grow < 0.82);
    this.good = room ? this.good + span : 0;
    const wait = g ? (g * grow < 0.6 ? 1.5 : 3) + (this.hold - 4) / 2 : this.hold;
    if (this.good >= wait && this.cool <= 0) { this.set(next); this.lastUp = this.clock; this.good = g && g * grow < 0.6 ? wait - 1 : 0; this.cool = 1; }
  }
}

// Frame limiter for the animation loop. Returns the elapsed seconds for this frame, or -1 to skip it.
export class Pacer {
  constructor() { this.cap = 0; this.next = 0; this.last = 0; }
  frame(now) {
    if (!this.cap) { const dt = this.last ? now - this.last : 0; this.last = now; this.next = 0; return dt; }
    const iv = 1000 / this.cap, slack = Math.min(2, iv * 0.1);
    if (this.next && now < this.next - slack) return -1;
    this.next = !this.next || now - this.next > iv ? now + iv : this.next + iv;
    const dt = this.last ? now - this.last : iv; this.last = now; return dt;
  }
}

// The same long-range terrain shadow as TerrainLight.update, computed a few rows per frame.
export class LightSlicer {
  constructor(T) { this.T = T; this.job = null; }
  start(dir) {
    const T = this.T; if (this.job || T.dir.dot(dir) > 0.9997) return;
    const hl = Math.hypot(dir.x, dir.z) || 1;
    this.job = { dir: dir.clone(), dx: dir.x / hl, dz: dir.z / hl, rise: dir.y / hl * T.cell, j: 0, sh: this.sh ||= new Float32Array(T.W * T.W) };
  }
  step(ms = 1) {
    const J = this.job, T = this.T; if (!J) return; const W = T.W, H = T.h, { dx, dz, rise, sh } = J, t0 = performance.now();
    if (J.j >= W) { const bl = blur(sh, W, 1); for (let k = 0; k < bl.length; k++) T.data[k * 4 + 2] = bl[k] * 255; T.tex.needsUpdate = true; T.dir.copy(J.dir); this.job = null; return; }
    while (J.j < W && performance.now() - t0 < ms) {
      const j = J.j++;
      for (let i = 0; i < W; i++) {
        const k = j * W + i, h0 = H[k] + 1.5; let vis = 1;
        for (let s = 1.5; s < 160; s += 1 + s * 0.08) {
          const a = (i + dx * s + 0.5) | 0, b = (j + dz * s + 0.5) | 0; if (a < 0 || b < 0 || a >= W || b >= W || i + dx * s < 0 || j + dz * s < 0) break;
          const y = h0 + rise * s; if (y > 480) break;
          const c = (y - H[b * W + a]) / (s * T.cell); const v = c * 14 + 0.5; if (v < vis) { vis = v; if (vis <= 0) { vis = 0; break; } }
        }
        sh[k] = vis;
      }
    }
  }
}
