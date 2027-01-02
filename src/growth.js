// Evolution and move learning.
import * as THREE from 'three';
import { machinesFor, SPECIES, MOVES, EVOS, LEARN, makeMon, learnable, evoText, GOODS, RULES } from './data.js';
import { Creature, groundY } from './creature.js';
import { loadModel } from './models.js';
import { nearCollider } from './foliage.js';
import { getHeight } from './terrain.js';
import { SPR, pal } from './vfx.js';
import { levelUpFx } from './movefx.js';
import { clamp, lerp, rr, smooth, easeOut, easeInOut } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function evoFor(mon, night, stone) {
  for (const e of EVOS[mon.id] || []) {
    if (e.x4 && !RULES.x4 && !SPECIES[mon.id].gen4) continue;
    if (stone) { if (e.stone === stone) return e; continue; }
    if (e.stone || mon.level < e.lv) continue;
    if (e.time && (e.time === 'n') !== !!night) continue;
    return e;
  }
  return null;
}
export function applyEvolution(mon, to) {
  const frac = mon.hp / mon.maxHp; const n = makeMon(to, mon.level, mon.shiny, mon);
  mon.known = [...new Set([...(mon.known || []), ...mon.moves, ...learnable(mon.id, mon.level)])];
  Object.assign(mon, { id: to, name: mon.nick || n.name, maxHp: n.maxHp, hp: Math.max(1, Math.round(n.maxHp * frac)), atk: n.atk, def: n.def, spa: n.spa, spdef: n.spdef, spd: n.spd, types: n.types });
  delete mon.noEvo; return mon;
}
export const movePool = mon => [...new Set([...learnable(mon.id, mon.level), ...(mon.known || [])])].filter(m => MOVES[m]);

export class Growth {
  constructor(g) { this.g = g; this.queue = []; this.busy = false; this.wait = 0; }
  clear() { this.queue = []; this.busy = false; this.cancel = null; this.drop(); }
  drop() { for (const c of this.actors || []) c.remove(); this.actors = []; }
  get night() { return this.g.world.sky.isNight; }

  // Called once per level gained.
  onLevel(mon) {
    if (!this.g.party.includes(mon)) return;
    for (const [l, m] of LEARN[mon.id] || []) if (l === mon.level && MOVES[m] && !mon.moves.includes(m) && !this.queue.some(q => q.mon === mon && q.move === m)) this.queue.push({ mon, move: m });
    const e = evoFor(mon, this.night);
    if (e && !this.queue.some(q => q.mon === mon && q.evo)) { this.queue.push({ mon, evo: e }); loadModel(e.to); }
    this.wait = Math.max(this.wait, 2.2);
  }
  useStone(k, mon) {
    const e = evoFor(mon, this.night, GOODS[k].stone); if (!e) return false;
    this.g.ui.closeMenu(); this.queue.unshift({ mon, evo: e, stone: k }); this.wait = 0; return true;
  }
  request(mon) { const e = evoFor(mon, this.night); if (!e || mon.hp <= 0) return false; this.g.ui.closeMenu(); this.queue.unshift({ mon, evo: e }); this.wait = 0; return true; }
  ready(mon) { return evoFor(mon, this.night); }

  update(dt) {
    const g = this.g; if (this.busy || !this.queue.length) return;
    if (g.mode !== 'play' || g.battle || g.cine || g.ui.isOpen || g.ui3.open || g.captures.length || g.balls.length || g.adv?.busy || g.player.mountFly || g.player.mountWater) return;
    this.wait -= dt; if (this.wait > 0) return;
    const q = this.queue.shift(); if (!g.party.includes(q.mon)) return;
    this.busy = true; const gen = this.gen = (this.gen || 0) + 1;
    (q.evo ? this.evolve(q.mon, q.evo, q.stone) : this.teach(q.mon, q.move)).catch(e => console.error(e)).finally(() => { if (gen === this.gen) { this.busy = false; this.wait = 0.3; g.save(); } });
  }
  async teach(mon, id) {
    const g = this.g; if (mon.moves.includes(id)) return;
    if (mon.moves.length < 4) { mon.moves.push(id); g.ui.toast(`${mon.name} learned ${MOVES[id].name}!`, { icon: SPECIES[mon.id].icon, kind: 'level', label: 'New Move' }); return; }
    const i = await g.ui3.learn(mon, id);
    mon.known = [...new Set([...(mon.known || []), ...mon.moves, id])];
    if (i >= 0) { const old = MOVES[mon.moves[i]].name; mon.moves[i] = id; g.audio.sfx('levelUp'); g.ui.toast(`${mon.name} forgot ${old} and learned ${MOVES[id].name}!`, { icon: SPECIES[mon.id].icon, kind: 'level', label: 'New Move' }); g.adv?.event('learn'); }
    else g.ui.toast(`${mon.name} did not learn ${MOVES[id].name}.`, { icon: SPECIES[mon.id].icon });
  }
  async relearn(i) {
    const g = this.g, mon = g.party[i]; if (!mon) return;
    if (g.battle) return g.ui.toast("Can't do that during battle", { kind: 'warn' });
    g.ui.closeMenu(); this.busy = true;
    const pool = movePool(mon);
    const machines = machinesFor(mon.id, g.flags.adv?.ch || 0).filter(k => !pool.includes(k));
    await g.ui3.relearn(mon, [...pool,...machines], (slot, id) => { mon.known = [...new Set([...(mon.known || []), ...mon.moves])]; mon.moves[slot] = id; g.adv?.event('relearn'); }, machines);
    this.busy = false; g.openMenu('party');
  }

  stage() { // an open patch of ground near the player
    const P = this.g.player.pos; let best = null, bs = -1e9;
    for (let i = 0; i < 16; i++) { const a = this.g.cam.yaw + Math.PI + i * 0.3927; const x = P.x + Math.sin(a) * 4, z = P.z + Math.cos(a) * 4; const h = getHeight(x, z); let s = -Math.abs(h - P.y) * 2 - Math.min(i, 16 - i) * 0.2;
      if (h < 0.3) s -= 50; for (let d = 0; d <= 8; d += 2) { const cx = x + Math.sin(a) * d, cz = z + Math.cos(a) * d; if (nearCollider(cx, cz, 1.5)) s -= 10; s -= Math.max(0, getHeight(cx, cz) - h - 1) * 3; }
      if (s > bs) { bs = s; best = { x, z, a }; } }
    return best;
  }
  async evolve(mon, e, stone) {
    const g = this.g, fx = g.vfx, u = g.ui3; await Promise.all([loadModel(mon.id), loadModel(e.to)]);
    if (g.mode !== 'play' || !g.party.includes(mon) || !EVOS[mon.id]?.includes(e)) { if (stone) g.inv[stone] = (g.inv[stone] || 0) + 1; return false; }
    const P = g.player; if (P.mount) P.dismount(true); g.recall(true); g.ui.clearTransient(); g.resetHud(); g.ui.showHud(false); g.keys = {};
    const S = this.stage(); const from = mon.name, to = SPECIES[e.to].name;
    const mk = m => { const c = new Creature(g, m.id, m, S.x, S.z); g.fitAlly(c); c.sink = 0; c.yaw = S.a; c.sync(0); c.play('idle', 0); c.actor.holdFlash = true; c.actor.u.uFlashC.value.setRGB(2.6, 2.8, 3.4); return c; };
    const A = mk(mon), B = mk({ ...mon, id: e.to }); this.actors = [A, B]; B.actor.root.visible = false;
    P.actor.root.visible = false;
    const H = Math.max(A.height, B.height, 1.2), W = Math.max(H, Math.min(4, Math.max(B.actor.size.x, B.actor.size.z) * 0.8)); const base = V(S.x, A.pos.y, S.z);
    const fast = this.instant; let cancelled = false, swapped = false, phase = 0, acc = 0, flip = 0, showB = false;
    const T0 = 1.6, T1 = 6.2, END = 9.6;
    g.audio.music(null, { fade: 0.4 }); g.audio.cry(mon.id); u.evoShow(true, `What? ${from} is evolving!`, true);
    this.cancel = () => { if (g.cine && g.cine.t < T1 - 0.3) cancelled = true; };
    u.onAnyKey = code => { if (code === 'KeyB' || code === 'Escape' || code === 'Backspace') { this.cancel?.(); return true; } return false; };
    const finish = ok => {
      u.onAnyKey = null; this.cancel = null; this.drop(); u.evoShow(false); g.cam.override = null; g.snapCam = true; P.actor.root.visible = true; g.ui.showHud(true); g.musicHold = ok ? 2.5 : 0.3; g.lockPointer();
      if (!g.ally) g.sendOut(true);
    };
    const commit = () => {
      applyEvolution(mon, e.to); const d = g.dex[e.to] ||= { seen: true, caught: false, count: 0 }; d.seen = d.caught = true; d.count++;
      g.x.onJoin(mon); g.adv?.event('evolve'); g.adv?.onEvolve?.(mon);
      // Showdown encodes on-evolution moves at level zero.
      const candidates = (LEARN[e.to] || []).filter(([l, m]) => l === 0 && MOVES[m] && !mon.moves.includes(m)).sort((a, b) => MOVES[a[1]].power - MOVES[b[1]].power);
      for (const cand of candidates) if (!this.queue.some(q => q.mon === mon && q.move === cand[1])) this.queue.unshift({ mon, move: cand[1] });
    };
    if (fast && !this.watch) { if (this.autoCancel) { if (stone) g.inv[stone]++; finish(false); return false; } commit(); finish(true); return true; }
    return new Promise(res => {
      const done = ok => { g.cine = null; finish(ok); res(ok); };
      const cine = g.cine = { t: 0, dur: END, update: (t, dt) => {
        if (cancelled && phase < 2) { phase = 3; cine.t = Math.max(t, END - 1.8); A.actor.root.visible = true; B.actor.root.visible = false; A.actor.u.uFlashA.value = 0; A.actor.body.scale.setScalar(1); g.audio.music(null, { fade: 0.3 }); u.evoShow(true, `Huh? ${from} stopped evolving!`, false); if (stone) g.inv[stone] = (g.inv[stone] || 0) + 1; mon.noEvo = 1; }
        const ang = S.a + Math.sin(t * 0.35) * 0.35; const R = W * 1.5 + 1.8 - easeInOut(t / T1) * 0.6;
        g.cam.override = { pos: V(S.x + Math.sin(ang) * R, base.y + H * 0.65 + 0.4, S.z + Math.cos(ang) * R), look: V(S.x, base.y + H * 0.38, S.z), fov: 45, k: 6 };
        A.actor.update(dt); B.actor.update(dt);
        if (phase === 3) return;
        if (t > T0 * 0.6 && phase === 0) { phase = 1; g.audio.music('evolve', { fade: 0.5 }); g.audio.sfx('charge'); fx.ringFx(base, 'azure', 6, 1, 2); }
        if (phase === 1) {
          const k = clamp((t - T0 * 0.6) / 0.8); A.actor.u.uFlashA.value = k; B.actor.u.uFlashA.value = 1;
          for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.1, r = W * 0.7 + 0.4; fx.P(fx.add, base, { ox: Math.cos(a) * r, oz: Math.sin(a) * r, oy: (t * 1.5 + i) % (H + 0.5), vy: 2, c0: pal('azure')[2], c1: pal('mystic')[1], k: 3, s0: 0.35, s1: 0, life: 0.7, spr: i ? SPR.glow : SPR.star }); }
          acc += dt; if (acc > 0.5) { acc = 0; fx.ringFx(base, 'azure', W + 2.5, 0.8, 1.5); fx.glow(V(S.x, base.y + H * 0.5, S.z), 'azure', W * 2.4, 0.6, 0.8); }
          const p = clamp((t - T0 - 0.4) / (T1 - T0 - 0.4));
          if (p > 0) { flip += dt * lerp(1.6, 16, p * p); const s = Math.floor(flip) % 2 === 1; const f = flip % 1; const sc = 0.82 + 0.18 * easeOut(f * 2.5);
            if (s !== showB) { showB = s; A.actor.root.visible = !s; B.actor.root.visible = s; }
            (s ? B : A).actor.body.scale.setScalar(sc); }
          if (t > T1 - 0.3 && !cine.locked) { cine.locked = true; u.evoShow(true, '', false); }
          if (t >= T1) { phase = 2; swapped = true; commit(); A.actor.root.visible = false; B.actor.root.visible = true; B.actor.body.scale.setScalar(1);
            fx.flashScreen(1, 0xffffff); fx.shockwave(B.center, 1); fx.burst(B.center, 'gold', 70, { speed: 12, spr: SPR.star, stretch: 0, size: 0.6, life: 1.2 }); fx.burst(B.center, 'azure', 40, { speed: 9, size: 0.5, life: 1 }); fx.ringFx(base, 'gold', 10, 1, 2.5); fx.pillar(base, 'azure', 2.5, 30, 1.2, 1.5);
            g.audio.music(null, { fade: 0.2 }); g.audio.jingle('evolved'); g.audio.cry(e.to); B.once('cheer', { dur: 1.8 }); u.evoShow(true, `Congratulations! Your ${from} evolved into ${to}!`, false); }
        } else if (phase === 2) { B.actor.u.uFlashA.value = 1 - smooth(T1, T1 + 1, t); if (Math.random() < 0.4) fx.P(fx.add, base, { ox: rr(-W, W) * 0.7, oz: rr(-W, W) * 0.7, oy: rr(0, H), vy: 0.6, c0: pal('gold')[2], c1: pal('gold')[1], k: 4, s0: 0.4, s1: 0, life: 0.9, spr: SPR.star }); }
      }, end: () => done(swapped) };
    });
  }
}
