// Virtual clock so DOM timers and CSS animations advance in lockstep with captured frames.
export function installClock() {
  const realNow = performance.now.bind(performance);
  let now = realNow() + 1000, id = 1e6; const timers = new Map();
  const realClear = window.clearTimeout.bind(window), realClearI = window.clearInterval.bind(window);
  window.__realTimeout = window.setTimeout.bind(window);
  performance.now = () => now;
  window.setTimeout = (fn, ms = 0, ...a) => { const i = ++id; timers.set(i, { at: now + (+ms || 0), fn: () => fn(...a) }); return i; };
  window.setInterval = (fn, ms = 0, ...a) => { const i = ++id; timers.set(i, { at: now + Math.max(1, ms), every: Math.max(1, ms), fn: () => fn(...a) }); return i; };
  window.clearTimeout = i => { if (!timers.delete(i)) realClear(i); };
  window.clearInterval = i => { if (!timers.delete(i)) realClearI(i); };
  const seen = new WeakMap();
  return {
    get now() { return now; },
    tick(ms) {
      const end = now + ms;
      for (;;) {
        let best = null, bi = 0;
        for (const [i, t] of timers) if (t.at <= end && (!best || t.at < best.at)) { best = t; bi = i; }
        if (!best) break;
        now = Math.max(now, best.at);
        if (best.every) best.at += best.every; else timers.delete(bi);
        try { best.fn(); } catch (e) { console.error(e); }
      }
      now = end;
    },
    anims() {
      for (const a of document.getAnimations()) {
        let s = seen.get(a);
        if (!s) { s = { t0: now - (a.currentTime || 0) }; seen.set(a, s); a.pause(); }
        const t = now - s.t0; const end = a.effect?.getComputedTiming().endTime ?? 0;
        if (t >= end) { try { a.finish(); } catch {} } else a.currentTime = t;
      }
    },
  };
}
