// Game audio: music, jingles, cries, sound effects and ambience on one WebAudio graph.
// Assets live in assets/audio/ and are produced by tools/build_audio.py.

import MUSIC3 from './music3.json';
import MUSIC4 from './music4.json';

const BASE = 'assets/audio/';

// [loopStart, loopEnd] in seconds. Written by tools/build_audio.py.
const MUSIC_LOOPS = /*@MUSIC_LOOPS*/{
  title: [9.59562, 96.41345],
  explore: [5.75256, 78.31068],
  night: [4.26, 76.81812],
  battle: [32.86429, 95.47494],
  boss: [13.9941, 92.6858],
}/*@end*/;
const AMB_LOOPS = /*@AMB_LOOPS*/{
  wind: [0.5, 36.5],
  birds: [0.5, 36.5],
  crickets: [0.5, 30.5],
  rain: [0.5, 25.5],
}/*@end*/;

Object.assign(MUSIC_LOOPS, MUSIC3.loops);
// The newer score replaces tracks under the same names. Capture scripts keep the original set.
let SCORE4 = false;
export function useScore4(on) { SCORE4 = !!on; }
const is4 = n => SCORE4 && Object.prototype.hasOwnProperty.call(MUSIC4.loops, n);
const hasLoop = n => Object.prototype.hasOwnProperty.call(MUSIC_LOOPS, n) || is4(n);
const loopPath = n => `${is4(n) ? 'music4' : 'music'}/${n}.mp3`;
const JINGLES = ['caught', 'victory', ...MUSIC3.jingles];
const CRIES = ['pikachu', 'snorlax', 'charizard', 'magikarp', 'gengar', 'arcanine', 'lapras', 'rayquaza',
  'bulbasaur', 'charmander', 'squirtle', 'eevee', 'lucario', 'psyduck', 'garchomp'];
const MOVES = ['electric', 'fire', 'water', 'grass', 'ice', 'psychic', 'ghost', 'fighting', 'dragon', 'rock',
  'ground', 'flying', 'dark', 'normal', 'steel', 'poison', 'fairy', 'bug'];
const SFX = ['uiMove', 'uiSelect', 'uiBack', 'uiOpen', 'throw', 'ballOpen', 'absorb', 'ballDrop', 'wobble', 'click',
  'caught', 'breakout', 'sendOut', 'recall', 'hit', 'hitSuper', 'hitWeak', 'faint', 'heal', 'levelUp', 'notice',
  'mount', 'bossRoar', 'explosion', 'charge', ...MOVES];
const VARIANTS = { step: 5, splash: 3 };

// Extra names accepted by sfx(): synonyms, plus move ids and effect names mapped to a type.
const ALIAS = {};
const alias = (to, names) => { for (const n of names.split(' ')) ALIAS[n] = to; };
alias('electric', 'thunderbolt thunder electroBall lightning zap');
alias('fire', 'flamethrower ember fireBlast flameWheel flareBlitz fireblast');
alias('water', 'hydroPump waterGun waterPulse aquaTail surf wave');
alias('grass', 'razorLeaf vineWhip solarBeam leaf solar');
alias('ice', 'iceBeam blizzard');
alias('psychic', 'confusion');
alias('ghost', 'shadowBall nightShade pulse');
alias('fighting', 'auraSphere closeCombat fist punch');
alias('dragon', 'dragonClaw dragonPulse dracoMeteor meteor');
alias('rock', 'stoneEdge rocks');
alias('ground', 'earthquake quake');
alias('flying', 'airSlash dragonAscent hurricane slash ascent tornado');
alias('dark', 'bite crunch darkPulse claw');
alias('normal', 'quickAttack extremeSpeed tackle bodySlam hyperBeam swift flail speed impact hyper star');
alias('steel', 'ironTail flashCannon meteorMash');
alias('poison', 'sludgeBomb');
alias('fairy', 'babyDollEyes moonblast');
alias('step', 'footstep footsteps walk');
alias('dodge', 'roll dash evade whoosh');
alias('mount', 'ride dismount jump');
alias('wobble', 'shake ballShake');
alias('ballDrop', 'bounce ballBounce');
alias('click', 'catchClick ballClick');
alias('breakout', 'breakOut escape');
alias('notice', 'alert exclaim');
alias('bossRoar', 'roar');
alias('explosion', 'explode boom');
alias('uiMove', 'hover cursor');
alias('uiSelect', 'select confirm');
alias('uiBack', 'back cancel');
alias('uiOpen', 'open menu');
alias('hitSuper', 'superEffective');
alias('hitWeak', 'notVeryEffective');

const MIX = { master: 0.9, music: 0.5, jingle: 0.62, sfx: 0.8, cry: 0.62, amb: 0.75 };
const AMB_GAIN = { wind: 0.7, birds: 0.8, crickets: 0.6, rain: 0.9 };
const DUCK = 0.12;          // music level while a jingle plays
const MAX_VOICES = 28;
const RESUME = new Set(['explore', 'night', 'snow', 'volcano', 'swamp', 'canyon', 'coast', 'grave', 'village', 'cult']);
const QUICK = new Set(['battle', 'boss', 'trainer', 'rival', 'alpha', 'final', 'cultBattle', 'cultBoss', 'gym', 'league', 'chase', 'raid', 'legend']); // overworld themes pick up where they left off
const JITTER = new Set(['step', 'splash', 'hit', 'hitWeak', 'hitSuper', 'ballDrop', 'wobble', ...MOVES]);

const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const num = (v, d, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const sfxFiles = () => [...SFX, ...Object.keys(VARIANTS).flatMap(k => Array.from({ length: VARIANTS[k] }, (_, i) => k + (i + 1)))];

function readOpts(o) {
  if (typeof o === 'number') return { volume: num(o, 1, 0, 4), rate: 1 };
  o = o || {};
  return { volume: num(o.volume, 1, 0, 4), rate: num(o.rate, 1, 0.1, 6) };
}

// ---------------------------------------------------------------- synthesis
function noiseBuffer(ctx) {
  const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  let s = 22222;
  for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; }
  return b;
}

// One filtered noise layer with a swept cutoff and an attack/decay envelope.
function noiseLayer(ctx, out, buf, t, { type = 'bandpass', f0, f1, f2, q = 1, a = 0.05, d = 0.2, g = 1 }) {
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  const end = t + a + d;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + a);
  f.frequency.exponentialRampToValueAtTime(f2 || f1, end);
  const e = ctx.createGain();
  e.gain.setValueAtTime(0.0001, t);
  e.gain.exponentialRampToValueAtTime(g, t + a);
  e.gain.exponentialRampToValueAtTime(0.0001, end);
  src.connect(f); f.connect(e); e.connect(out);
  src.start(t, Math.random() * 1.5); src.stop(end + 0.02);
  return src;
}

function toneLayer(ctx, out, t, { type = 'sine', f0, f1, a = 0.005, d = 0.15, g = 0.5 }) {
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + a + d);
  const e = ctx.createGain();
  e.gain.setValueAtTime(0.0001, t);
  e.gain.exponentialRampToValueAtTime(g, t + a);
  e.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  o.connect(e); e.connect(out);
  o.start(t); o.stop(t + a + d + 0.02);
  return o;
}

// Each recipe schedules layers into `out` and returns [lastSource, duration].
const SYNTH = {
  // Airy body whoosh: low push, swept mid band, thin high swish and a soft foot scuff.
  dodge(ctx, out, buf, t, r) {
    const k = r * (0.94 + Math.random() * 0.12);
    const last = noiseLayer(ctx, out, buf, t, { f0: 280 * k, f1: 1300 * k, f2: 350 * k, q: 1.1, a: 0.09, d: 0.26, g: 1.5 });
    noiseLayer(ctx, out, buf, t, { type: 'lowpass', f0: 200 * k, f1: 700 * k, f2: 160 * k, q: 0.8, a: 0.07, d: 0.22, g: 0.9 });
    noiseLayer(ctx, out, buf, t + 0.03, { f0: 1800 * k, f1: 4200 * k, f2: 1500 * k, q: 2.5, a: 0.07, d: 0.16, g: 0.45 });
    noiseLayer(ctx, out, buf, t + 0.01, { type: 'highpass', f0: 2500, f1: 3000, q: 0.7, a: 0.01, d: 0.07, g: 0.12 });
    toneLayer(ctx, out, t, { f0: 150 * k, f1: 60 * k, a: 0.01, d: 0.14, g: 0.35 });
    return [last, 0.37];
  },
};

// ---------------------------------------------------------------- engine
export class GameAudio {
  constructor() {
    this.ctx = null;
    this._muted = false;
    this._want = null;        // requested music track
    this._fade = 1;
    this._track = null;       // currently playing track
    this._pos = {};           // saved positions for resumable tracks
    this._jingle = null;
    this._jingleSeq = 0;
    this._bufs = new Map();   // path -> AudioBuffer | null (failed)
    this._pending = new Map();
    this._musicCache = [];
    this.recordings = new Map();
    this.ambienceScale = 0.25;
    this._amb = {};
    for (const k in AMB_LOOPS) this._amb[k] = { level: 0, applied: 0, src: null, gain: null, timer: 0 };
    this._voices = 0;
    this._last = {};
    this._lastVar = {};
  }

  get muted() { return this._muted; }

  unlock() {
    try {
      if (!this.ctx) {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AC) return;
        this._init(new AC({ latencyHint: 'interactive' }));
      }
      this._resume();
    } catch (e) { /* audio unavailable */ }
  }

  _init(ctx) {
    this.ctx = ctx;
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 8; lim.attack.value = 0.004; lim.release.value = 0.2;
    lim.connect(ctx.destination);
    this.master = gain(this._muted ? 0 : MIX.master, lim);
    this.bus = {};
    for (const k of ['music', 'jingle', 'sfx', 'cry', 'amb']) this.bus[k] = gain(MIX[k], this.master);
    this.bus.amb.gain.value = MIX.amb * this.ambienceScale;
    this._duck = gain(1, this.bus.music);
    this._noise = noiseBuffer(ctx);

    // If unlock() ran outside a gesture (autoplay), pick up the next real one.
    if (typeof window !== 'undefined' && window.addEventListener) {
      const kick = () => this._resume();
      for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, kick, { capture: true, passive: true });
    }

    if (this._want) this._startMusic(this._want, this._fade);
    this._applyAmb();
    this._preload();
  }

  _resume() {
    const c = this.ctx;
    if (c && c.state !== 'running' && c.state !== 'closed') {
      this._resumedAt = now();
      try { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    }
  }

  // resume() is asynchronous, so sounds fired in the same gesture are still accepted
  _running() {
    const st = this.ctx.state;
    return st === 'running' || (st === 'suspended' && now() - (this._resumedAt || -1e9) < 1000);
  }

  _preload() {
    const list = [...sfxFiles().map(n => `sfx/${n}.mp3`), ...CRIES.map(n => `cries/${n}.mp3`), ...JINGLES.map(n => `music/${n}.mp3`)];
    let i = 0;
    const next = () => (i < list.length ? this._load(list[i++]).then(next) : null);
    this.ready = Promise.all(Array.from({ length: 6 }, next)).then(() => {});
  }

  registerFile(key, file, buffer) {
    const name = 'local-' + key, path = 'music/' + name + '.mp3';
    this.recordings.set(path, file);
    MUSIC_LOOPS[name] = [0,Infinity];
    RESUME.add(name);
    if (buffer) {
      this._bufs.set(path,buffer);
      this._cacheMusic(path);
      delete this._pos[name];
      if (this._want === name) this.music(null,{fade:0.25});
    }
    return name;
  }

  _load(path) {
    if (this._bufs.has(path)) return Promise.resolve(this._bufs.get(path));
    let p = this._pending.get(path);
    if (p) return p;
    p = (async () => {
      let buf = null;
      try {
        const r = this.recordings.get(path) || await fetch(BASE + path);
        if (r.ok || r instanceof Blob) {
          const ab = await r.arrayBuffer();
          buf = await new Promise((res, rej) => { const q = this.ctx.decodeAudioData(ab, res, rej); if (q && q.catch) q.catch(rej); });
        }
      } catch (e) { buf = null; }
      this._bufs.set(path, buf || null);
      this._pending.delete(path);
      return buf || null;
    })();
    this._pending.set(path, p);
    return p;
  }

  // Run fn(buffer) now, or shortly after if it is still loading. Failed files do nothing.
  _with(path, grace, fn) {
    const b = this._bufs.get(path);
    if (b) return fn(b);
    if (b === null) return;
    const t0 = now();
    this._load(path).then(buf => { if (buf && now() - t0 < grace) { try { fn(buf); } catch (e) {} } });
  }

  _live() { return !!this.ctx && !this._muted && this._running(); }

  _play(buf, bus, volume, rate) {
    if (this._voices >= MAX_VOICES || volume <= 0) return;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain();
    s.buffer = buf; s.playbackRate.value = rate; g.gain.value = volume;
    s.connect(g); g.connect(bus);
    this._voices++;
    s.onended = () => { this._voices--; try { g.disconnect(); } catch (e) {} };
    s.start();
  }

  _throttle(key, ms) {
    const t = now();
    if (t - (this._last[key] || -1e9) < ms) return true;
    this._last[key] = t;
    return false;
  }

  sfx(name, opts) {
    try {
      if (!this._live() || typeof name !== 'string') return;
      const key = SFX_SET.has(name) ? name : has(ALIAS, name) ? ALIAS[name] : SFX_LOWER[name.toLowerCase()];
      if (!key) return;
      let { volume, rate } = readOpts(opts);
      if (volume <= 0 || this._throttle('s:' + key, key === 'step' ? 60 : 35)) return;
      if (has(SYNTH, key)) {
        if (this._voices >= MAX_VOICES) return;
        const g = this.ctx.createGain(); g.gain.value = volume * 0.8; g.connect(this.bus.sfx);
        const [last] = SYNTH[key](this.ctx, g, this._noise, this.ctx.currentTime + 0.005, rate);
        this._voices++;
        last.onended = () => { this._voices--; try { g.disconnect(); } catch (e) {} };
        return;
      }
      let file = key;
      if (has(VARIANTS, key)) {
        const n = VARIANTS[key];
        let v = Math.floor(Math.random() * n);
        if (v === this._lastVar[key]) v = (v + 1) % n;
        this._lastVar[key] = v; file = key + (v + 1);
      }
      if (JITTER.has(key)) rate *= key === 'step' ? 0.9 + Math.random() * 0.2 : 0.97 + Math.random() * 0.06;
      this._with(`sfx/${file}.mp3`, 500, b => this._play(b, this.bus.sfx, volume, rate));
    } catch (e) {}
  }

  cry(species, opts) {
    try {
      if (!this._live()) return;
      if (species && typeof species === 'object') species = species.id || species.species || species.name;
      if (typeof species !== 'string') return;
      const key = species.toLowerCase();
      if (!CRIES.includes(key) && !this.extraCries?.has(key)) return;
      const { volume, rate } = readOpts(opts);
      if (volume <= 0 || this._throttle('c:' + key, 120)) return;
      this._with(`cries/${key}.mp3`, 600, b => this._play(b, this.bus.cry, volume, rate));
    } catch (e) {}
  }

  // ------------------------------------------------------------ music
  music(name, opts) {
    try {
      const fade = num(opts && opts.fade, 1, 0, 20);
      if (name === undefined || name === '') name = null;
      if (name !== null && !hasLoop(name)) {
        if (JINGLES.includes(name)) { this.music(null, { fade: Math.min(fade, 0.5) }); this.jingle(name); }
        return;
      }
      if (name === this._want) return;
      this._want = name; this._fade = fade;
      if (!this.ctx) return;
      // Between overworld themes, hold the old track until the new one is ready so the two truly crossfade.
      if (name && this._track && RESUME.has(name) && RESUME.has(this._track.name) && !this._bufs.has(loopPath(name))) { this._load(loopPath(name)).then(() => { if (this._want === name) { this._stopMusic(fade); this._startMusic(name, fade); } }); return; }
      this._stopMusic(fade);
      if (name) this._startMusic(name, fade);
    } catch (e) {}
  }

  get track() { return this._want; }
  hasMusic(n) { return hasLoop(n) || JINGLES.includes(n); }
  _startMusic(name, fade) {
    const path = loopPath(name);
    this._load(path).then(buf => {
      try {
        if (!buf || this._want !== name || (this._track && this._track.name === name)) return;
        const c = this.ctx, t = c.currentTime;
        const [ls, le0] = is4(name) ? MUSIC4.loops[name] : MUSIC_LOOPS[name], le = Math.min(le0, buf.duration);
        const s = c.createBufferSource(), g = c.createGain();
        s.buffer = buf; s.loop = true; s.loopStart = ls; s.loopEnd = le;
        s.connect(g); g.connect(this._duck);
        const off = RESUME.has(name) && this._pos[name] ? this._pos[name] : 0;
        // battle themes should hit immediately
        const fin = Math.max(0.01, QUICK.has(name) ? Math.min(fade, 0.25) : fade);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(1, t + fin);
        s.start(t, off);
        this._track = { name, s, g, t0: t - off, ls, le };
        this._cacheMusic(path);
      } catch (e) {}
    });
  }

  _cacheMusic(path) {
    // decoded music is large; keep only the two most recent tracks
    this._musicCache = [path, ...this._musicCache.filter(p => p !== path)];
    for (const p of this._musicCache.splice(2)) this._bufs.delete(p);
  }

  _stopMusic(fade) {
    const tr = this._track;
    if (!tr) return;
    this._track = null;
    const t = this.ctx.currentTime, f = Math.max(0.02, fade);
    if (RESUME.has(tr.name)) {
      let p = t - tr.t0;
      if (p > tr.le) p = tr.ls + ((p - tr.ls) % (tr.le - tr.ls));
      this._pos[tr.name] = p;
    }
    ramp(tr.g.gain, t, 0, f);
    try { tr.s.stop(t + f + 0.05); } catch (e) {}
    tr.s.onended = () => { try { tr.g.disconnect(); } catch (e) {} };
  }

  jingle(name) {
    try {
      if (!this.ctx || !JINGLES.includes(name)) return;
      const seq = ++this._jingleSeq;
      this._with(`music/${name}.mp3`, 1500, buf => {
        if (seq !== this._jingleSeq || !this._running()) return;
        const c = this.ctx, t = c.currentTime;
        this._stopJingle();
        const s = c.createBufferSource(), g = c.createGain();
        s.buffer = buf; s.connect(g); g.connect(this.bus.jingle);
        s.start(t);
        const j = this._jingle = { name, s, g };
        const d = this._duck.gain, end = t + buf.duration;
        ramp(d, t, DUCK, 0.15);
        d.setValueAtTime(DUCK, Math.max(t + 0.2, end - Math.min(1.2, buf.duration * 0.25)));
        d.linearRampToValueAtTime(1, end + 0.8);
        s.onended = () => { if (this._jingle === j) this._jingle = null; try { g.disconnect(); } catch (e) {} };
      });
    } catch (e) {}
  }

  _stopJingle() {
    const j = this._jingle;
    if (!j) return;
    this._jingle = null;
    const t = this.ctx.currentTime;
    ramp(j.g.gain, t, 0, 0.08);
    try { j.s.stop(t + 0.1); } catch (e) {}
  }

  // ------------------------------------------------------------ ambience
  setAmbience(level) {
    this.ambienceScale = Number(level) / 100;
    if (this.ctx && this.bus?.amb) this.bus.amb.gain.setTargetAtTime(MIX.amb * this.ambienceScale, this.ctx.currentTime, 0.04);
  }

  ambience(levels) {
    try {
      if (!levels) return;
      let changed = false;
      for (const k in this._amb) {
        const a = this._amb[k], v = num(levels[k], 0, 0, 1);
        a.level = v;
        if (Math.abs(v - a.applied) > 0.01 || (v === 0 && a.applied !== 0) || (v === 1 && a.applied !== 1)) changed = true;
      }
      if (changed && this.ctx) this._applyAmb();
    } catch (e) {}
  }

  _applyAmb() {
    const c = this.ctx;
    for (const k in this._amb) {
      const a = this._amb[k], v = a.level;
      if (v === a.applied && (a.src || v === 0)) continue;
      if (v > 0 && a.src && Math.abs(v - a.applied) <= 0.01 && v !== 1) continue;
      a.applied = v;
      if (a.src) { this._setAmb(k, a); continue; }
      if (v <= 0) continue;
      const path = `amb/${k}.mp3`;
      if (this._bufs.get(path) === null || this._pending.has(path)) continue;
      this._load(path).then(buf => {
        try {
          if (!buf || a.src || a.applied <= 0) return;
          const [ls, le] = AMB_LOOPS[k];
          a.src = c.createBufferSource(); a.gain = c.createGain();
          a.src.buffer = buf; a.src.loop = true; a.src.loopStart = ls; a.src.loopEnd = Math.min(le, buf.duration);
          a.gain.gain.value = 0;
          a.src.connect(a.gain); a.gain.connect(this.bus.amb);
          a.src.start(0, ls + Math.random() * (a.src.loopEnd - ls - 0.1));
          this._setAmb(k, a);
        } catch (e) {}
      });
    }
  }

  _setAmb(k, a) {
    const t = this.ctx.currentTime, v = a.applied;
    a.gain.gain.cancelScheduledValues(t);
    a.gain.gain.setTargetAtTime(v * AMB_GAIN[k], t, 0.5);
    if (v > 0) { if (a.timer) { clearTimeout(a.timer); a.timer = 0; } return; }
    if (!a.timer) a.timer = setTimeout(() => {
      a.timer = 0;
      if (a.applied > 0 || !a.src) return;
      try { a.src.stop(); a.gain.disconnect(); } catch (e) {}
      a.src = a.gain = null;
    }, 3500);
  }

  setMuted(m) {
    this._muted = !!m;
    try { if (this.ctx) ramp(this.master.gain, this.ctx.currentTime, this._muted ? 0 : MIX.master, 0.08); } catch (e) {}
  }
}

const SFX_SET = new Set([...SFX, ...Object.keys(VARIANTS), ...Object.keys(SYNTH)]);
const SFX_LOWER = Object.create(null);
for (const k of SFX_SET) SFX_LOWER[k.toLowerCase()] = k;
for (const k in ALIAS) SFX_LOWER[k.toLowerCase()] = SFX_LOWER[k.toLowerCase()] || ALIAS[k];

function ramp(param, t, to, dur) {
  const v = param.value;
  param.cancelScheduledValues(t);
  param.setValueAtTime(v, t);
  param.linearRampToValueAtTime(to, t + dur);
}
