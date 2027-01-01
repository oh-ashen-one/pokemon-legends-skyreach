// Records the game's audio calls during capture and mixes them offline afterwards.
import MUSIC3 from 'game/music3.json';
const LOOPS = { ...MUSIC3.loops,  title: [9.59562, 96.41345], explore: [5.75256, 78.31068], night: [4.26, 76.81812], battle: [32.86429, 95.47494], boss: [13.9941, 92.6858] };
const AMB = { wind: [0.5, 36.5, 0.7], birds: [0.5, 36.5, 0.8], crickets: [0.5, 30.5, 0.6], rain: [0.5, 25.5, 0.9] };
const MIX = { master: 0.9, music: 0.42, jingle: 0.6, sfx: 0.8, cry: 0.7, amb: 0.6 };
const VAR = { step: 5, splash: 3 };

export function tapAudio(audio, clock) {
  const log = []; const last = {}; let want; let ambT = -1;
  const thr = (k, ms) => { const t = clock(); if (last[k] !== undefined && (t - last[k]) * 1000 < ms) return true; last[k] = t; return false; };
  audio.unlock = () => {};
  audio.sfx = (n, o = {}) => { if ((o.volume ?? 1) <= 0.02 || thr('s' + n, n === 'step' ? 60 : 40)) return; log.push({ k: 'sfx', t: clock(), n, v: o.volume ?? 1, r: o.rate ?? 1 }); };
  audio.cry = (n, o = {}) => { if (thr('c' + n, 150)) return; log.push({ k: 'cry', t: clock(), n, v: o.volume ?? 1, r: o.rate ?? 1 }); };
  // The script scores the video itself, so cuts between scenes keep one continuous soundtrack.
  audio.music = () => {};
  audio.score = (n, o = {}) => { n = n || null; if (n === want) return; want = n; log.push({ k: 'music', t: clock(), n, f: o.fade ?? 0.6, at: o.at }); };
  audio.jingle = n => { if (audio.allowJingle) log.push({ k: 'jingle', t: clock(), n }); };
  audio.ambience = l => { if (clock() - ambT < 0.5) return; ambT = clock(); log.push({ k: 'amb', t: ambT, l: { ...l } }); };
  return log;
}

export async function mixAudio(log, dur) {
  const SR = 44100; const ctx = new OfflineAudioContext(2, Math.ceil(SR * dur), SR);
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 6; lim.connect(ctx.destination);
  const master = gain(MIX.master, lim); master.gain.setValueAtTime(MIX.master, dur - 1.5); master.gain.linearRampToValueAtTime(0, dur);
  const bus = {}; for (const k of ['music', 'jingle', 'sfx', 'cry', 'amb']) bus[k] = gain(MIX[k], master);
  const duck = gain(1, bus.music);
  const cache = {};
  const load = p => cache[p] ||= fetch('assets/audio/' + p + '.mp3').then(r => r.ok ? r.arrayBuffer() : null).then(b => b && ctx.decodeAudioData(b)).catch(() => null);
  const file = e => e.k === 'cry' ? 'cries/' + e.n : e.k === 'music' || e.k === 'jingle' ? 'music/' + e.n : 'sfx/' + (VAR[e.n] ? e.n + (1 + Math.floor(Math.random() * VAR[e.n])) : e.n);
  for (const e of log) if (e.n && e.k !== 'amb' && e.n !== 'dodge') e.f_ = file(e);
  await Promise.all([...new Set(log.filter(e => e.f_).map(e => e.f_)), ...Object.keys(AMB).map(k => 'amb/' + k)].map(load));
  const noise = ctx.createBuffer(1, SR, SR); const nd = noise.getChannelData(0); for (let i = 0; i < SR; i++) nd[i] = Math.random() * 2 - 1;
  let cur = null, jing = null; const pos = {};
  const stopMusic = (t, f) => { if (!cur) return; f = Math.max(0.05, f); let p = t - cur.t0; const [ls, le] = LOOPS[cur.n]; if (p > le) p = ls + ((p - ls) % (le - ls)); pos[cur.n] = p;
    cur.g.gain.cancelScheduledValues(t); cur.g.gain.setValueAtTime(Math.min(1, (t - cur.start) / cur.f), t); cur.g.gain.linearRampToValueAtTime(0, t + f); cur.s.stop(t + f + 0.05); cur = null; };
  for (const e of log) {
    if (e.t >= dur) continue;
    if (e.n === 'dodge') { const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(280, e.t); f.frequency.exponentialRampToValueAtTime(1300, e.t + 0.09); f.frequency.exponentialRampToValueAtTime(350, e.t + 0.35);
      const g = gain(0, bus.sfx); g.gain.setValueAtTime(0.001, e.t); g.gain.exponentialRampToValueAtTime(1.2, e.t + 0.09); g.gain.exponentialRampToValueAtTime(0.001, e.t + 0.35); s.connect(f); f.connect(g); s.start(e.t); s.stop(e.t + 0.4); continue; }
    if (e.k === 'music') { stopMusic(e.t, e.f); if (!e.n) continue; const b = await load(e.f_); if (!b) continue; const s = ctx.createBufferSource(), g = gain(0, duck); s.buffer = b; s.loop = true; [s.loopStart, s.loopEnd] = LOOPS[e.n]; s.connect(g);
      const off = e.at ?? pos[e.n] ?? 0; const f = Math.max(0.02, e.f); g.gain.setValueAtTime(0, e.t); g.gain.linearRampToValueAtTime(1, e.t + f); s.start(e.t, off); cur = { n: e.n, s, g, t0: e.t - off, start: e.t, f }; continue; }
    if (!e.f_) continue; const b = await load(e.f_); if (!b) continue;
    const s = ctx.createBufferSource(); s.buffer = b;
    if (e.k === 'jingle') { if (jing) jing.stop(e.t); const jg = gain(1, bus.jingle); s.connect(jg); s.start(e.t); jing = s; const len = Math.min(b.duration, 4.2); const end = e.t + len; if (b.duration > len) { jg.gain.setValueAtTime(1, end - 1); jg.gain.linearRampToValueAtTime(0, end); s.stop(end + 0.05); } duck.gain.cancelScheduledValues(e.t); duck.gain.setTargetAtTime(0.12, e.t, 0.05); duck.gain.setValueAtTime(0.12, end - 0.8); duck.gain.linearRampToValueAtTime(1, end + 0.6); continue; }
    s.playbackRate.value = e.r; s.connect(gain(e.v, e.k === 'cry' ? bus.cry : bus.sfx)); s.start(e.t);
  }
  for (const k in AMB) { const b = await load('amb/' + k); if (!b) continue; const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; [s.loopStart, s.loopEnd] = AMB[k]; const g = gain(0, bus.amb); s.connect(g); s.start(0, 2);
    for (const e of log) if (e.k === 'amb') g.gain.setTargetAtTime((e.l[k] || 0) * AMB[k][2], e.t, 0.4); }
  const out = await ctx.startRendering();
  const n = out.length, buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf); const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, SR, true); v.setUint32(28, SR * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 4, true);
  const L = out.getChannelData(0), R = out.getChannelData(1);
  for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
  return buf;
}
