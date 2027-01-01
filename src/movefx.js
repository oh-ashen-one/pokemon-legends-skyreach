import * as THREE from 'three';
import { SPR, pal } from './vfx.js';
import { rng, clamp, lerp, smooth, easeOut } from './util.js';
import { L } from './terrain.js';

const R = rng(777); const rnd = (a = 0, b = 1) => a + (b - a) * R();
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V(), _b = V(), _c = V(), _d = V();
const rdir = (o = V()) => { const u = rnd(-1, 1), t = rnd(0, 6.283), s = Math.sqrt(1 - u * u); return o.set(s * Math.cos(t), u, s * Math.sin(t)); };
import { getHeight } from './terrain.js';
const gy = (x, z) => (Math.abs(z - L.summit.z) < 47 && Math.hypot(x - L.summit.x, z - L.summit.z) < 47) ? L.summit.y + 0.06 : Math.max(getHeight(x, z), 0);
const ground = p => V(p.x, gy(p.x, p.z), p.z);

export function palFor(move) {
  if (move.pal) return move.pal;
  if (move.fx === 'ascent') return 'ascent';
  if (move.fx === 'hyper') return 'gold';
  if (move.fx === 'solar') return 'grass';
  if (move.fx === 'star') return 'gold';
  if (move.fx === 'fist') return 'fire';
  return move.type;
}

function placeBeam(m, a, b, r) { m.position.copy(a); m.lookAt(b); m.scale.set(r, r, Math.max(0.01, a.distanceTo(b))); }

// Sustained beam from getA() to getB(). Returns effect.
export function beamFx(fx, move, getA, getB, dur, S = 1) {
  const pk = palFor(move), p = pal(pk); const kind = move.fx; const small = move.small ? 0.5 : 1; S *= small;
  const A = V(), B = V(); let acc = 0, tick = 0;
  const meshes = [], ribbons = [];
  const isStream = kind === 'fire' || kind === 'water' || kind === 'venom';
  let core, outer, helix;
  if (kind === 'lightning') { for (let i = 0; i < 5; i++) ribbons.push(fx.ribbon(pk, 6)); core = fx.mesh('beam', 'tube', pk, 1.0); meshes.push(core); }
  else if (isStream) {
    if (kind === 'fire') { outer = fx.mesh('fire:0', 'cone', pk, 1.0); core = fx.mesh('fire:1', 'cone', pk, 1.0); }
    else { outer = fx.mesh('stream:0', 'tube', pk, 1.0); core = fx.mesh('stream:1', 'tube', pk, 0.7); }
    if (kind === 'venom') { helix = fx.mesh('helix', 'helix', pk, 1.2); meshes.push(helix); }
    meshes.push(outer, core);
    if (kind === 'water') { helix = fx.mesh('helix', 'helix', pk, 1.6); meshes.push(helix); }
  } else {
    outer = fx.mesh('beam', 'tube', pk, 0.9); core = fx.mesh('beam', 'tube', pk, 1.8); helix = fx.mesh('helix', 'helix', pk, 2.0); meshes.push(outer, core, helix);
    if (kind === 'dark' || kind === 'dragon') { const sh = fx.mesh('stream:0', 'tube', pk, 1); sh.userData.dark = true; meshes.push(sh); }
  }
  const L = fx.light(getA(A), p[1], 40 * S, dur, 35);
  const rad = (move.big ? 1.4 : kind === 'hyper' ? 0.95 : kind === 'solar' ? 0.8 : kind === 'fire' ? 1.25 : kind === 'water' ? 0.7 : kind === 'lightning' ? 0.9 : 0.6) * S;
  const end = V();
  return fx.fx(dur, (t, dt, e) => {
    getA(A); getB(B);
    const grow = easeOut(e.t / 0.15); end.lerpVectors(A, B, Math.max(0.02, grow));
    const env = Math.min(1, e.t / 0.08) * (1 - smooth(0.8, 1, t)); const len = A.distanceTo(end);
    const r = rad * env * (1 + Math.sin(e.t * 50) * 0.06);
    for (const m of meshes) { m.material.uniforms.uP.value.x = len; m.material.uniforms.uA.value = env; }
    if (kind === 'lightning') {
      placeBeam(core, A, end, r * 0.22);
      tick -= dt; if (tick <= 0) { tick = 0.045; ribbons.forEach((rb, i) => { rb.bolt(A, end, 2.2 + i * 0.9, (i ? 0.35 : 0.75) * S); }); if (R() < 0.5) fx.lightning(_a.lerpVectors(A, end, R()), _b.copy(_a).add(rdir(_c).multiplyScalar(3)), { width: 0.15, dur: 0.1, n: 1 }); }
      for (const rb of ribbons) { rb.mat.uniforms.uA.value = env; rb.build(fx.cam.position); }
    } else if (isStream) {
      placeBeam(outer, A, end, r * (kind === 'fire' ? 1.25 : 1)); placeBeam(core, A, end, r * (kind === 'fire' ? 0.8 : 0.6));
      if (helix) { placeBeam(helix, A, end, r * 1.5); helix.rotateZ(e.t * 14); }
    } else {
      placeBeam(outer, A, end, r * 1.25); placeBeam(core, A, end, r * 0.5); placeBeam(helix, A, end, r * 1.6); helix.rotateZ(e.t * 12);
      if (meshes[3]) placeBeam(meshes[3], A, end, r * 1.1);
    }
    L.l.position.lerpVectors(A, end, 0.6); L.l.position.y += 1;
    _d.subVectors(end, A).normalize();
    acc += dt * 90 * Math.min(1.5, S + 0.3);
    while (acc > 1) {
      acc--;
      if (R() < 0.3) fx.P(fx.add, A, { c0: p[2], c1: p[1], k: 1.5, s0: 1.2 * S + 0.3, s1: 1.6 * S, life: 0.08, spr: SPR.glow });
      const q = R(); _a.lerpVectors(A, end, q); rdir(_b);
      if (kind === 'fire') {
        const sp = len * 2.0; if (R() < 0.6) fx.P(fx.add, A, { vx: _d.x * sp + _b.x * 3, vy: _d.y * sp + _b.y * 3 + 1, vz: _d.z * sp + _b.z * 3, c0: p[1], c1: p[0], k: 1.6, k1: 0.8, s0: 0.6 * S, s1: 3.0 * S, life: 0.45, spr: SPR.smoke, vr: rnd(-4, 4) });
        if (R() < 0.3) fx.P(fx.add, _a, { vx: _b.x * 4, vy: rnd(2, 6), vz: _b.z * 4, c0: p[2], c1: p[1], k: 4, s0: 0.15, s1: 0.05, life: 0.7, spr: SPR.glow });
        if (R() < 0.12) fx.smoke(end, 1, { color: 0x302820, size: 2.5 * S, up: 3, life: 1.4, a: 0.35 });
      } else if (kind === 'water') {
        fx.P(fx.add, _a, { vx: _d.x * 20 + _b.x * 4, vy: _d.y * 20 + _b.y * 4 + 2, vz: _d.z * 20 + _b.z * 4, c0: p[2], c1: p[1], k: 1.5, s0: 0.18 * S + 0.05, s1: 0.1, life: 0.5, spr: SPR.drop, grav: 14, stretch: 0.03 });
        if (R() < 0.12) fx.P(fx.alpha, end, { vx: _b.x * 6, vy: rnd(1, 6), vz: _b.z * 6, c0: p[2], c1: p[2], s0: 0.8 * S, s1: 2.5 * S, life: 0.6, spr: SPR.smoke, a: 0.3, drag: 3 });
      } else if (kind === 'ice') {
        fx.P(fx.add, _a, { vx: _b.x * 3, vy: _b.y * 3, vz: _b.z * 3, c0: p[2], c1: p[1], k: 2.5, s0: 0.5 * S, s1: 0.1, life: 0.6, spr: R() < 0.5 ? SPR.flake : SPR.shard, vr: 5 });
      } else if (kind === 'drain') {
        fx.P(fx.add, _a, { vx: -_d.x * 18 + _b.x * 3, vy: -_d.y * 18 + _b.y * 3, vz: -_d.z * 18 + _b.z * 3, c0: p[2], c1: p[1], k: 3, s0: 0.45 * S, s1: 0.15, life: 0.5, spr: SPR.glow });
      } else if (kind === 'buzz' || kind === 'psy') {
        if (R() < 0.35) fx.P(fx.add, A, { vx: _d.x * len * 2.5, vy: _d.y * len * 2.5, vz: _d.z * len * 2.5, c0: p[2], c1: p[1], k: 2.5, s0: 1.2 * S + 0.5, s1: 3.5 * S + 1, life: 0.4, spr: SPR.ring });
        fx.P(fx.add, _a, { vx: _b.x * 4, vy: _b.y * 4, vz: _b.z * 4, c0: p[2], c1: p[1], k: 3, s0: 0.4, s1: 0, life: 0.4, spr: SPR.star });
      } else if (kind === 'gem') {
        fx.P(fx.add, _a, { vx: _b.x * 5, vy: _b.y * 5, vz: _b.z * 5, c0: p[2], c1: p[1], k: 3, s0: 0.6 * S, s1: 0.1, life: 0.5, spr: SPR.shard, vr: 8 });
      } else if (kind === 'venom') {
        fx.P(fx.alpha, _a, { vx: _d.x * 14 + _b.x * 3, vy: _d.y * 14 + _b.y * 3, vz: _d.z * 14 + _b.z * 3, c0: p[1], c1: p[0], k: 1.5, s0: 0.5, s1: 0.2, life: 0.5, spr: SPR.bubble, grav: 8 });
      } else {
        fx.P(fx.add, _a, { vx: _d.x * 25 + _b.x * 5, vy: _d.y * 25 + _b.y * 5, vz: _d.z * 25 + _b.z * 5, c0: p[2], c1: p[1], k: 3, s0: 0.3 * S, s1: 0.1, life: 0.35, spr: SPR.spark, stretch: 0.05 });
      }
      if (grow >= 1 && R() < 0.2) { fx.P(fx.add, end, { c0: p[1], c1: p[0], k: 2.5, s0: 2.5 * S, s1: 4 * S, life: 0.12, spr: R() < 0.3 ? SPR.burst : SPR.glow }); fx.burst(end, pk, 1, { speed: 12 * S, size: 0.3 * S, grav: 8 }); }
    }
    if (!isStream && kind !== 'lightning' && Math.floor(e.t * 8) !== Math.floor((e.t - dt) * 8)) fx.P(fx.add, _a.lerpVectors(A, end, 0.1), { vx: _d.x * 30, vy: _d.y * 30, vz: _d.z * 30, c0: p[2], c1: p[1], k: 2, s0: r * 2, s1: r * 4, life: 0.3, spr: SPR.ring, a: 0.6 });
  }, { meshes, ribbons, start: () => { fx.ringFx(ground(getA(A)), pk, 4 * S, 0.5); }, end: () => {
    const g = ground(B);
    if (kind === 'ice') fx.spikes(g, 'ice', 7, 2.2 * S, 2.4 * S, { glowK: 1.5, dur: 1.6 });
    if (kind === 'fire' || kind === 'hyper' || kind === 'lightning' || kind === 'dragon') fx.decal(g, pk, 3 * S);
    if (kind === 'hyper' || kind === 'solar') { fx.shellFx(B, pk, 1, 6 * S, 0.5); fx.impact(B, pk, 2 * S, g); }
  } });
}

// Projectile visual following a mutable position. Call .kill().
export function projectileFx(fx, move, pos, S = 1) {
  const pk = palFor(move), p = pal(pk); const kind = move.fx;
  const dark = pk === 'ghost' || pk === 'dark' || pk === 'poison';
  const meshes = []; let orb, halo;
  const sprite = { leaf: SPR.leaf, star: SPR.star5, slash: SPR.wisp, shard: SPR.shard, heart: SPR.heart }[kind];
  if (move.id === 'babyDollEyes') S *= 0.8;
  if (!sprite) {
    orb = fx.mesh(dark ? 'orb:0' : 'orb:1', 'sphere', pk, dark ? 1.2 : 1.4); meshes.push(orb);
    halo = fx.mesh('shell', 'sphere', pk, 1.5); meshes.push(halo);
  }
  const spr = move.id === 'babyDollEyes' ? SPR.heart : sprite;
  const size = (move.kind === 'volley' ? 0.4 : 0.85) * S * (move.power > 90 ? 1.4 : 1);
  const tr = fx.trail(o => o.copy(pos), pk, 3, size * 0.9, 2.5);
  const prev = pos.clone(); let acc = 0;
  const e = fx.fx(3, (t, dt, e) => {
    if (orb) { orb.position.copy(pos); orb.scale.setScalar(size * (1 + Math.sin(e.t * 40) * 0.08)); orb.rotation.y += dt * 10; halo.position.copy(pos); halo.scale.setScalar(size * 1.5); halo.material.uniforms.uT.value = 0.2; }
    if (spr !== undefined) for (let i = 0; i < (kind === 'slash' ? 1 : 2); i++) fx.P(kind === 'leaf' ? fx.alpha : fx.add, pos, { ox: rnd(-0.2, 0.2), oy: rnd(-0.2, 0.2), c0: kind === 'leaf' ? p[1] : p[2], c1: p[1], k: kind === 'leaf' ? 1.6 : 3, s0: (kind === 'slash' ? 3.6 : kind === 'heart' ? 2.2 : kind === 'shard' && move.kind === 'shot' ? 2.6 : 1.4) * S, life: 0.05, spr, rot: kind === 'slash' ? 0.6 : kind === 'heart' ? 0 : e.t * 20 + i * 2, fin: 0.01 });
    fx.P(fx.add, pos, { c0: p[1], k: dark ? 1.2 : 1.8, s0: size * 5, life: 0.05, spr: SPR.glow, fin: 0.01 });
    acc += dt * 60; while (acc > 1) { acc--; rdir(_b); _a.lerpVectors(prev, pos, R());
      fx.P(dark ? fx.alpha : fx.add, _a, { vx: _b.x * 1.5, vy: _b.y * 1.5 + (pk === 'fire' ? 2 : 0), vz: _b.z * 1.5, c0: dark ? p[0] : p[2], c1: p[1], k: dark ? 1.5 : 2.5, a: dark ? 0.6 : 1, s0: size * 1.4, s1: 0.05, life: 0.35, spr: pk === 'water' ? SPR.bubble : pk === 'fire' || dark ? SPR.smoke : SPR.star }); }
    prev.copy(pos);
  }, { meshes });
  return { kill() { e.dead = true; tr.t = Math.max(tr.t, tr.dur * 0.72); tr.dur = tr.t + 0.15; fx.impact(pos, pk, move.kind === 'volley' ? 0.6 * S : 1.2 * S, move.kind === 'volley' ? null : ground(pos)); if (pk === 'poison') fx.smoke(pos, 6, { color: 0x8030a0, size: 1.8 }); if (move.power >= 110 && move.kind === 'shot') { fx.shellFx(pos, pk, 1, 5 * S, 0.45, 2); fx.shockwave(pos, 0.6); fx.decal(ground(pos), pk, 3.5 * S); } } };
}

// Targeted strike. delay = time until impact. onHit called at impact (possibly multiple times with fraction).
export function strikeFx(fx, move, target, delay, S, onHit) {
  const pk = palFor(move), p = pal(pk); const g = ground(target); const c = g.clone().setY(g.y + 1 * S); const kind = move.fx;
  const R0 = 3.5 * S;
  switch (kind) {
    case 'thunder': {
      for (let i = 0; i < 10; i++) fx.after(i * delay / 10, () => fx.smoke(_a.copy(g).add(V(rnd(-3, 3), 16, rnd(-3, 3))), 2, { color: 0x25252e, size: 7, life: 1.6, a: 0.7, up: 0 }));
      fx.after(delay, () => {
        const top = g.clone().add(V(rnd(-3, 3), 40, rnd(-3, 3)));
        fx.lightning(top, g, { width: 1.6 * S, dur: 0.45, n: 4, jag: 1.2, k: 6 });
        fx.after(0.12, () => fx.lightning(top, g, { width: 1.0 * S, dur: 0.3, n: 3, k: 5 }));
        fx.pillar(g, pk, 2.5 * S, 30, 0.5, 2); fx.impact(c, pk, 2.5 * S, g); fx.ringFx(g, pk, 9 * S, 0.6, 2); fx.shellFx(c, pk, 1, 6 * S, 0.4);
        fx.decal(g, pk, 5 * S, 3); fx.light(c, p[1], 200, 0.6, 60); fx.shockwave(c, 1); fx.kick(0.6); fx.flashScreen?.(0.35, 0xfff6c0);
        for (let i = 0; i < 6; i++) { const a = i * 1.047; fx.lightning(c, V(g.x + Math.cos(a) * 6, g.y + 0.2, g.z + Math.sin(a) * 6), { width: 0.3, dur: 0.35, n: 1 }); }
        onHit(1);
      });
      break;
    }
    case 'fireblast': {
      fx.after(delay, () => {
        // the iconic 大 shape
        const right = V().setFromMatrixColumn(fx.cam.matrixWorld, 0); right.y = 0; right.normalize();
        const arms = [[0, 1], [-1, 0.25], [1, 0.25], [-0.75, -0.8], [0.75, -0.8]]; const ctr = c.clone(); ctr.y += 2.5 * S;
        fx.fx(1.1, (t, dt) => {
          const ext = easeOut(t * 3);
          for (const [ax, ay] of arms) for (let i = 0; i < 4; i++) {
            const d = R() * 5.5 * S * ext; _a.copy(ctr).addScaledVector(right, ax * d); _a.y += ay * d;
            if (i < 2) fx.P(fx.alpha, _a, { vx: rnd(-1, 1), vy: rnd(0.5, 3), vz: rnd(-1, 1), c0: p[1], c1: p[0], k: 3.2, k1: 2.5, a: 0.9 * (1 - t * 0.5), s0: 1.8 * S, s1: 2.6 * S, life: 0.4, spr: SPR.smoke, vr: 3 }); else if (i < 3) fx.P(fx.add, _a, { vx: rnd(-1, 1), vy: rnd(0.5, 3), vz: rnd(-1, 1), c0: p[1], c1: p[0], k: 2.0 * (1 - t * 0.6), k1: 0.8, s0: 1.2 * S, s1: 2.0 * S, life: 0.35, spr: SPR.smoke, vr: 3 });
          }
        });
        fx.impact(ctr, pk, 2.5 * S, g); fx.shellFx(ctr, pk, 1, 7 * S, 0.5, 2); fx.ringFx(g, pk, 9 * S, 0.7, 2); fx.decal(g, pk, 6 * S, 3.5);
        fx.burst(ctr, pk, 50, { speed: 18, size: 0.25, life: 1.2, spr: SPR.glow, stretch: 0, grav: -2 }); fx.smoke(ctr, 10, { color: 0x2a2220, size: 4, speed: 5, up: 3, life: 2 });
        fx.light(ctr, p[1], 150, 1, 50); fx.shockwave(ctr, 1); fx.kick(0.6); onHit(1);
      });
      break;
    }
    case 'meteor': {
      const n = 7;
      for (let i = 0; i < n; i++) {
        const a = rnd(0, 6.28), d = i === 0 ? 0 : rnd(1.5, R0 * 1.3); const hit = ground(V(g.x + Math.cos(a) * d, 0, g.z + Math.sin(a) * d));
        const from = hit.clone().add(V(-14, 45, -8)); const pos = from.clone(); const fall = 0.55; const t0 = Math.max(0, delay - fall) + i * 0.13;
        const m = fx.mesh('orb', 'sphere', 'dragon', 1.6); const rock = fx.mesh('solid', 'rock', 'dragon', 3);
        fx.fx(fall, (t) => { pos.lerpVectors(from, hit, t * t * 0.5 + t * 0.5); m.position.copy(pos); m.scale.setScalar(1.3 * S); rock.position.copy(pos); rock.scale.setScalar(0.8 * S); rock.rotation.x += 0.2;
          for (let k = 0; k < 3; k++) fx.P(fx.add, pos, { ox: rnd(-0.5, 0.5), oy: rnd(0, 1.5), vx: -8, vy: 22, vz: -4, c0: p[2], c1: palC2, k: 2.5, k1: 1, s0: 2.2 * S, s1: 0.3, life: 0.35, spr: SPR.smoke }); },
          { meshes: [m, rock], delay: t0, end: () => { const hc = hit.clone(); hc.y += 0.8; fx.impact(hc, 'dragon', 1.6 * S, hit); fx.decal(hit, 'fire', 3.5 * S, 3); fx.smoke(hit, 5, { color: 0x4a4050, size: 3 * S, speed: 5 }); fx.burst(hc, 'fire', 12, { speed: 14, up: 6, grav: 20, life: 0.8 }); fx.kick(0.3); if (i === 0) fx.shockwave(hc, 0.8); onHit(1 / n, hit); } });
      }
      break;
    }
    case 'blizzard': case 'tornado': {
      const ice = kind === 'blizzard'; const dur = 1.6; const H = (ice ? 9 : 14) * S;
      const f1 = fx.mesh('funnel', 'funnel', pk, 1.3), f2 = fx.mesh('funnel', 'funnel', pk, 1.6); f1.position.copy(g); f2.position.copy(g);
      let ticks = 0;
      fx.fx(dur, (t, dt, e) => {
        const env = easeOut(t * 4) * (1 - smooth(0.75, 1, t));
        f1.scale.set(R0 * (ice ? 1.3 : 1.1) * env + 0.01, H * env + 0.01, R0 * (ice ? 1.3 : 1.1) * env + 0.01); f2.scale.set(R0 * 0.7 * env + 0.01, H * 1.1 * env + 0.01, R0 * 0.7 * env + 0.01); f2.rotation.y += dt * 5;
        f1.material.uniforms.uA.value = f2.material.uniforms.uA.value = env * (ice ? 0.6 : 1);
        for (let i = 0; i < 6; i++) { const h = R(), a = rnd(0, 6.28), r = R0 * (0.3 + h); const sp = 14;
          fx.P(fx.add, g, { ox: Math.cos(a) * r, oy: h * H, oz: Math.sin(a) * r, vx: -Math.sin(a) * sp, vy: 5, vz: Math.cos(a) * sp, c0: p[2], c1: p[1], k: 2, s0: ice ? 0.6 : 0.35, s1: 0.2, life: 0.4, spr: ice ? (R() < 0.5 ? SPR.flake : SPR.shard) : SPR.spark, stretch: ice ? 0 : 0.12, vr: 6 }); }
        if (R() < 0.3) fx.smoke(g, 1, { color: ice ? 0xddeeff : 0xa09888, size: 3 * S, speed: 7, spread: 2, ring: true, a: 0.35 });
        while (ticks < 4 && t >= ticks * 0.22) { ticks++; onHit(0.25); }
      }, { meshes: [f1, f2], delay, start: () => { fx.ringFx(g, pk, R0 * 2, 0.6); if (ice) fx.spikes(g, 'ice', 10, R0, 3 * S, { glowK: 1.5, dur: 2 }); fx.kick(0.3); } });
      break;
    }
    case 'psychic': {
      for (let i = 0; i < 4; i++) fx.after(delay + i * 0.12, () => { fx.shellFx(c, pk, 5 * S, 0.5, 0.35, 2); fx.P(fx.add, c, { c0: p[2], c1: p[1], k: 3, s0: 8 * S, s1: 1, life: 0.35, spr: SPR.ring }); });
      fx.after(delay, () => { fx.pillar(g, pk, 2.5 * S, 10, 0.9, 1.5); fx.shockwave(c, 1.2); });
      fx.after(delay + 0.45, () => { fx.impact(c, pk, 2.2 * S, g); fx.shellFx(c, pk, 0.5, 7 * S, 0.5, 2); fx.burst(c, pk, 30, { speed: 12, spr: SPR.star, stretch: 0, size: 0.6, life: 0.8 }); fx.kick(0.4); onHit(1); });
      break;
    }
    case 'eruption': {
      fx.ringFx(g, pk, R0, delay, 1.5); fx.decal(g, pk, 4 * S, delay + 2.5);
      fx.after(delay, () => {
        fx.pillar(g, pk, 2.6 * S, 22 * S, 1.1, 2.2); fx.pillar(g, pk, 1.4 * S, 30 * S, 0.8, 2.5); fx.impact(c, pk, 2.4 * S, g); fx.ringFx(g, pk, 9 * S, 0.7, 2);
        fx.burst(c, pk, 60, { speed: 9, up: 16, grav: 22, size: 0.45, life: 1.5, spr: SPR.glow, stretch: 0.04 });
        for (let i = 0; i < 14; i++) fx.P(fx.alpha, c, { vx: rnd(-3, 3), vy: rnd(8, 18), vz: rnd(-3, 3), c0: p[1], c1: p[0], k: 2, s0: 1.5 * S, s1: 4 * S, life: 1, spr: SPR.smoke, a: 0.7, drag: 1.5 });
        fx.smoke(g, 10, { color: 0x3a302a, size: 3.5, speed: 6, ring: true }); fx.light(c, p[1], 160, 1, 50); fx.shockwave(c, 0.8); fx.kick(0.6); onHit(1);
      });
      break;
    }
    case 'vortex': {
      const dur = 1.5, H = 10 * S, spr = SPR[move.spr] ?? SPR.spark; const f1 = fx.mesh('funnel', 'funnel', pk, 1.5); f1.position.copy(g); let ticks = 0;
      const sys = spr === SPR.leaf ? fx.alpha : fx.add;
      fx.fx(dur, (t, dt) => {
        const env = easeOut(t * 4) * (1 - smooth(0.75, 1, t)); f1.scale.set(R0 * 1.1 * env + 0.01, H * env + 0.01, R0 * 1.1 * env + 0.01); f1.material.uniforms.uA.value = env * 0.8;
        for (let i = 0; i < 7; i++) { const h = R(), a = rnd(0, 6.28), r = R0 * (0.4 + h * 0.9); fx.P(sys, g, { ox: Math.cos(a) * r, oy: h * H, oz: Math.sin(a) * r, vx: -Math.sin(a) * 14, vy: 5, vz: Math.cos(a) * 14, c0: sys === fx.alpha ? p[1] : p[2], c1: p[1], k: sys === fx.alpha ? 1.4 : 2.2, s0: (spr === SPR.smoke || spr === SPR.flame ? 1.6 : 0.7) * S, s1: 0.2, life: 0.45, spr, vr: 8 }); }
        while (ticks < 4 && t >= ticks * 0.22) { ticks++; onHit(0.25); }
      }, { meshes: [f1], delay, start: () => { fx.ringFx(g, pk, R0 * 2, 0.6); fx.light(c, p[1], 80, dur); fx.kick(0.3); } });
      break;
    }
    case 'judgment': {
      for (let i = 0; i < 6; i++) { const a = i * 1.047; const q = V(g.x + Math.cos(a) * R0, g.y, g.z + Math.sin(a) * R0); fx.after(delay * 0.5 + i * 0.06, () => fx.pillar(q, pk, 0.6 * S, 40, 0.7, 2)); }
      fx.P(fx.add, g, { oy: 0.2, c0: p[1], c1: p[2], k: 2, s0: 2, s1: R0 * 3, life: delay + 0.3, spr: SPR.ring, flat: true });
      fx.after(delay, () => { fx.pillar(g, pk, 3.2 * S, 60, 1.0, 2.4); fx.pillar(g, 'normal', 1.4 * S, 60, 0.7, 2); fx.impact(c, pk, 2.6 * S, g); fx.shellFx(c, pk, 1, 8 * S, 0.6, 2); fx.ringFx(g, pk, 11 * S, 0.8, 2); fx.ringFx(g, pk, 7 * S, 0.6, 2, 0.15);
        fx.burst(c, pk, 50, { speed: 16, size: 0.7, life: 1, spr: SPR.star, stretch: 0 }); fx.decal(g, pk, 5 * S, 3, 0.4); fx.light(c, p[1], 200, 0.9, 60); fx.shockwave(c, 1.1); fx.kick(0.6); fx.flashScreen?.(0.25, p[2]); onHit(1); });
      break;
    }
    case 'rockfall': case 'icicle': {
      const ice = kind === 'icicle', n = 6;
      for (let i = 0; i < n; i++) {
        const a = rnd(0, 6.28), d = i === 0 ? 0 : rnd(1, R0); const hit = ground(V(g.x + Math.cos(a) * d, 0, g.z + Math.sin(a) * d)); const from = hit.clone().add(V(rnd(-2, 2), 22, rnd(-2, 2))); const fall = 0.4;
        const m = fx.mesh('solid', ice ? 'spike' : 'rock', pk, ice || pk !== 'rock' ? 2 : 0.5); if (ice) { m.rotation.x = Math.PI; m.scale.set(2.2 * S, 4 * S, 2.2 * S); } else m.scale.setScalar((i ? 0.7 : 1.2) * S);
        fx.fx(fall, t => { m.position.lerpVectors(from, hit, t * t); if (ice) m.position.y += 3 * S; else m.rotation.x += 0.15; fx.P(fx.add, m.position, { c0: p[2], c1: p[1], k: 1.5, s0: 1.2 * S, s1: 0.2, life: 0.25, spr: SPR.glow }); },
          { meshes: [m], delay: Math.max(0, delay - fall) + i * 0.09, end: () => { const hc = hit.clone(); hc.y += 0.6; fx.impact(hc, pk, 1.1 * S, hit); fx.burst(hc, pk, 10, { speed: 10, up: 6, grav: 24, spr: SPR.shard, stretch: 0, size: 0.5, life: 0.8, k: 1.5 }); if (!ice) fx.smoke(hit, 3, { color: 0x9a8468, size: 2.5, speed: 4 }); else fx.spikes(hit, 'ice', 3, 1.2, 1.8 * S, { glowK: 1.5, dur: 1.2 }); fx.kick(0.25); onHit(1 / n, hit); } });
      }
      break;
    }
    case 'spikes': {
      const k = move.big ? 1.8 : 1;
      fx.after(delay, () => { fx.spikes(g, pk, move.big ? 12 : 8, R0 * k, 3.4 * S * k, { glowK: 1.6, dur: 1.7 }); fx.decal(g, pk, 5 * S * k, 2.5); fx.impact(c, pk, 2 * S * k, g); fx.ringFx(g, pk, 8 * S * k, 0.6, 1.6);
        fx.burst(c, pk, 30, { speed: 12, up: 10, grav: 24, spr: SPR.shard, stretch: 0, size: 0.5, life: 1 }); if (move.big) { fx.pillar(g, pk, 3 * S, 18, 0.8, 1.5); fx.shockwave(c, 1); fx.smoke(g, 12, { color: 0x3a2a20, size: 4, speed: 8, ring: true }); } fx.kick(0.5 * k); onHit(1); });
      break;
    }
    case 'hex': {
      for (let i = 0; i < 5; i++) fx.fx(delay + 0.2, t => { const a = i * 1.2566 + t * 8, r = R0 * 1.3 * (1 - t); _a.set(c.x + Math.cos(a) * r, c.y + 0.5 + Math.sin(t * 9 + i), c.z + Math.sin(a) * r); fx.P(fx.add, _a, { c0: p[2], c1: p[1], k: 3, s0: 1.1 * S, s1: 0.2, life: 0.35, spr: SPR.glow }); });
      fx.after(delay, () => { fx.impact(c, pk, 2 * S, g); fx.shellFx(c, pk, 0.5, 5 * S, 0.5, 1.8); fx.pillar(g, pk, 2 * S, 8, 0.7, 1.5); fx.smoke(c, 10, { color: 0x2a1040, size: 3, speed: 5 }); onHit(1); });
      break;
    }
    case 'rend': {
      fx.after(Math.max(0, delay - 0.15), () => { const ctr = c.clone(); ctr.y += 2 * S; const d = V().subVectors(ctr, fx.cam.position).setY(0).normalize();
        for (let i = 0; i < 4; i++) fx.slash(ctr, d, pk, (6 + i) * S, i * 1.3 + 0.4, i * 0.07);
        fx.after(0.15, () => { fx.impact(ctr, pk, 3 * S, g); fx.shellFx(ctr, pk, 8 * S, 0.5, 0.3, 2); fx.after(0.25, () => { fx.shellFx(ctr, pk, 0.5, 10 * S, 0.6, 2); fx.shockwave(ctr, 1.4); }); fx.burst(ctr, pk, 50, { speed: 20, size: 0.8, life: 0.9, spr: SPR.shard, stretch: 0 }); fx.light(ctr, p[1], 200, 0.8, 60); fx.flashScreen?.(0.3, p[2]); fx.kick(0.7); onHit(1); }); });
      break;
    }
    case 'rocks': default: {
      fx.after(delay, () => {
        fx.spikes(g, 'rock', 8, R0 * 0.9, 3.2 * S, { glowK: 0.4, dur: 1.5 }); fx.decal(g, 'ground', 5 * S, 2.5);
        fx.impact(c, 'rock', 1.8 * S, g); fx.smoke(g, 12, { color: 0x9a8468, size: 3, speed: 7, ring: true, spread: 2 });
        fx.burst(c, 'rock', 20, { speed: 12, up: 8, grav: 25, spr: SPR.shard, stretch: 0, size: 0.5, life: 1, k: 1.2, sys: fx.alpha }); fx.kick(0.5); onHit(1);
      });
    }
  }
}
const palC2 = new THREE.Color(0xff5020);

export function novaFx(fx, move, center, S, onHit) {
  const pk = palFor(move), p = pal(pk); const g = ground(center); const R0 = move.range * Math.max(1, S * 0.8);
  if (move.fx === 'splash') { splashFx(fx, g, 0.8); onHit(1); return; }
  if (move.fx === 'quake') {
    fx.decal(g, 'ground', R0, 3, 0.6); fx.kick(0.9); fx.shockwave(g, 0.8);
    for (let i = 0; i < 3; i++) fx.after(i * 0.18, () => {
      fx.ringFx(g, 'ground', R0 * (0.5 + i * 0.3), 0.6, 1.2); fx.spikes(g, 'rock', 8 + i * 3, R0 * (0.35 + i * 0.3), 2.2 + i * 0.5, { dur: 1.3, glowK: 0.2 });
      fx.smoke(g, 14, { color: 0x9a8468, size: 3.5, speed: 10 + i * 5, ring: true, spread: 2 + i * 3, life: 1.5 });
      fx.burst(g, 'rock', 16, { speed: 10 + i * 4, up: 10, grav: 28, spr: SPR.shard, stretch: 0, size: 0.6, life: 1.1, k: 1.2, sys: fx.alpha });
    });
    fx.after(0.2, () => onHit(1)); return;
  }
  if (move.fx === 'wave') {
    const w = fx.mesh('wave', 'wave', 'water', 1.1), w2 = fx.mesh('wave', 'wave', 'water', 1.3); w.position.copy(g); w2.position.copy(g); let hit = false;
    fx.fx(1.1, (t) => {
      const r = lerp(1, R0, easeOut(t)); const h = 3.2 * Math.sin(Math.min(1, t * 1.1) * Math.PI) + 0.01;
      w.scale.set(r, h, r); w2.scale.set(r * 0.75, h * 0.6, r * 0.75); w.material.uniforms.uA.value = w2.material.uniforms.uA.value = 1 - smooth(0.7, 1, t);
      for (let i = 0; i < 8; i++) { const a = rnd(0, 6.28); fx.P(fx.add, g, { ox: Math.cos(a) * r * 1.2, oy: h, oz: Math.sin(a) * r * 1.2, vx: Math.cos(a) * 8, vy: rnd(3, 8), vz: Math.sin(a) * 8, c0: p[2], c1: p[1], k: 1.3, s0: 0.25, s1: 0.1, life: 0.7, spr: SPR.drop, grav: 18, stretch: 0.03 }); }
      if (R() < 0.6) { const a = rnd(0, 6.28); if (R() < 0.4) fx.smoke(_a.set(g.x + Math.cos(a) * r, g.y + h * 0.8, g.z + Math.sin(a) * r), 1, { color: 0xffffff, size: 1.6, a: 0.3, life: 0.6 }); }
      if (!hit && t > 0.3) { hit = true; onHit(1); }
    }, { meshes: [w, w2] });
    fx.kick(0.3); return;
  }
  const c = g.clone(); c.y += 1;
  const ring = (n, o) => { for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), sp = R0 * rnd(1.6, 2.6); fx.P(o.sys || fx.add, g, { ox: Math.cos(a), oy: rnd(0.3, 1.5), oz: Math.sin(a), vx: Math.cos(a) * sp, vy: o.up ?? 1, vz: Math.sin(a) * sp, c0: o.c0 || p[2], c1: p[1], k: o.k ?? 2.2, s0: o.s0 ?? 0.6, s1: o.s1 ?? 0.2, life: o.life ?? 0.7, spr: o.spr ?? SPR.glow, drag: 2.2, vr: 5, a: o.a ?? 1 }); } };
  switch (move.fx) {
    case 'blaze': fx.ringFx(g, pk, R0 * 1.1, 0.7, 2); ring(70, { spr: SPR.smoke, s0: 1.5, s1: 3.5, c0: p[1], k: 1.6, up: 3, life: 0.8 }); ring(40, { spr: SPR.flame, s0: 1.4, s1: 0.4, up: 5 }); fx.decal(g, pk, R0 * 0.7, 2.5); fx.light(c, p[1], 120, 0.8); fx.after(0.2, () => onHit(1)); return;
    case 'shock': for (let i = 0; i < 10; i++) { const a = i * 0.628; fx.after(i * 0.02, () => fx.lightning(c, V(g.x + Math.cos(a) * R0, g.y + rnd(0.2, 2), g.z + Math.sin(a) * R0), { pk, width: 0.4, dur: 0.35, n: 1 })); } fx.shellFx(c, pk, 0.5, R0, 0.5, 1.4); fx.ringFx(g, pk, R0, 0.5, 2); fx.light(c, p[1], 120, 0.5); fx.after(0.12, () => onHit(1)); return;
    case 'sonic': for (let i = 0; i < 5; i++) fx.after(i * 0.09, () => { fx.P(fx.add, c, { c0: p[2], c1: p[1], k: 2, s0: 1, s1: R0 * 2.2, life: 0.5, spr: SPR.ring }); fx.ringFx(g, pk, R0, 0.5, 1.2); }); fx.smoke(g, 10, { color: 0xc8bca8, size: 2.5, speed: 12, ring: true, a: 0.3 }); fx.shockwave(c, 0.6); fx.after(0.15, () => onHit(1)); return;
    case 'petals': fx.ringFx(g, pk, R0, 0.7, 1.5); ring(90, { sys: fx.alpha, spr: SPR.leaf, c0: p[1], k: 1.5, s0: 0.7, s1: 0.5, up: 3, life: 1.1 }); ring(30, { spr: SPR.star, s0: 0.6 }); fx.after(0.2, () => onHit(1)); return;
    case 'frostnova': fx.ringFx(g, pk, R0, 0.7, 1.6); ring(60, { spr: SPR.flake, s0: 0.8, s1: 0.3, life: 0.9 }); fx.smoke(g, 14, { color: 0xddeeff, size: 3, speed: 12, ring: true, a: 0.4 }); fx.spikes(g, 'ice', 10, R0 * 0.8, 1.6, { glowK: 1.4, dur: 1.4 }); fx.after(0.2, () => onHit(1)); return;
    case 'gleam': fx.glow(c, pk, R0 * 1.5, 0.6, 2); fx.shellFx(c, pk, 0.5, R0, 0.6, 1.5); fx.ringFx(g, pk, R0, 0.6, 2); ring(60, { spr: SPR.star, s0: 1.1, s1: 0.2, up: 3, life: 0.9, k: 3 }); fx.light(c, p[1], 120, 0.6); fx.after(0.15, () => onHit(1)); return;
    case 'venomwave': { const w = fx.mesh('wave', 'wave', pk, 1.1); w.position.copy(g); let hit = false; fx.fx(1.0, t => { const r = lerp(1, R0, easeOut(t)); w.scale.set(r, 2.4 * Math.sin(Math.min(1, t * 1.1) * Math.PI) + 0.01, r); w.material.uniforms.uA.value = 1 - smooth(0.7, 1, t); if (!hit && t > 0.3) { hit = true; onHit(1); } }, { meshes: [w] }); ring(40, { sys: fx.alpha, spr: SPR.bubble, c0: p[1], k: 1.4, s0: 0.7, up: 4 }); return; }
  }
  // pulse
  for (let i = 0; i < 3; i++) fx.after(i * 0.13, () => { fx.shellFx(c, pk, 0.5, R0, 0.6, 1.0); fx.ringFx(g, pk, R0 * 1.1, 0.6, 2); });
  fx.smoke(c, 14, { color: pk === 'ghost' || pk === 'dark' ? 0x30104a : p[0], size: 3, speed: 12, ring: true, a: 0.5 }); fx.burst(c, pk, 40, { speed: 16, size: 0.4, life: 0.7 });
  fx.light(c, p[1], 80, 0.6); fx.shockwave(c, 0.7); fx.after(0.15, () => onHit(1));
}

export function meleeFx(fx, move, pos, dir, S, gpos) {
  const pk = palFor(move), p = pal(pk);
  switch (move.fx) {
    case 'claw': for (let i = -1; i <= 1; i++) { _a.crossVectors(dir, V(0, 1, 0)).normalize(); const o = pos.clone().addScaledVector(_a, i * 0.45 * S); o.y += i * 0.3; fx.slash(o, dir, pk, 2.2 * S, 0.9, (i + 1) * 0.04); } fx.slash(pos, dir, pk, 2.4 * S, -0.9 + Math.PI, 0.14); break;
    case 'steel': fx.slash(pos, dir, pk, 2.6 * S, 1.3); fx.burst(pos, 'gold', 20, { speed: 16, grav: 15 }); break;
    case 'fist': for (let i = 0; i < 6; i++) fx.after(i * 0.05, () => fx.impact(_c.copy(pos).add(rdir(_b).multiplyScalar(0.9)), move.pal ? pk : move.type === 'fire' ? 'fire' : i % 2 ? 'fighting' : 'fire', 0.7)); break;
    case 'blade': { const big = move.power >= 110 ? 1.7 : 1.2; fx.slash(pos, dir, pk, 2.8 * S * big, 0.7); fx.slash(pos, dir, 'normal', 2.4 * S * big, 0.75, 0.03); fx.burst(pos, pk, 24, { speed: 16, grav: 10 }); if (big > 1.5) { fx.pillar(gpos, pk, 1.5 * S, 16, 0.6, 1.6); fx.ringFx(gpos, pk, 8 * S, 0.6, 1.6); fx.shockwave(pos, 0.8); } break; }
    case 'cross': fx.slash(pos, dir, pk, 3 * S, 0.8); fx.slash(pos, dir, pk, 3 * S, -0.8 + Math.PI, 0.08); fx.slash(pos, dir, pk, 2.6 * S, 2.35, 0.08); break;
    case 'zap': for (let i = 0; i < 6; i++) fx.lightning(pos, pos.clone().add(rdir().multiplyScalar(3.5 * S)), { pk, width: 0.3, dur: 0.3, n: 1 }); fx.shellFx(pos, pk, 0.5, 3.5 * S, 0.35, 1.6); if (move.power >= 110) { fx.lightning(pos.clone().setY(pos.y + 30), pos, { pk, width: 1.2, dur: 0.4, n: 3 }); fx.shockwave(pos, 0.8); } break;
    case 'frost': fx.spikes(gpos, 'ice', move.power >= 110 ? 10 : 5, 2.2 * S, (move.power >= 110 ? 3.6 : 2) * S, { glowK: 1.5, dur: 1.3 }); fx.burst(pos, pk, 24, { speed: 10, spr: SPR.shard, stretch: 0, size: 0.5, grav: 12, life: 0.7 }); break;
    case 'venom': fx.burst(pos, pk, 20, { speed: 8, spr: SPR.bubble, stretch: 0, size: 0.6, life: 0.7, k: 1.6, sys: fx.alpha }); fx.smoke(pos, 5, { color: 0x8030a0, size: 1.8 }); break;
    case 'hearts': fx.burst(pos, pk, 16, { speed: 7, spr: SPR.heart, stretch: 0, size: 0.7, life: 0.9, up: 2 }); fx.smoke(pos, 8, { color: 0xffe0f0, size: 2, speed: 4 }); break;
    case 'fire': fx.burst(pos, pk, 30, { speed: 8, spr: SPR.smoke, stretch: 0, size: 1.6, life: 0.6, up: 3, k: 2 }); fx.shellFx(pos, pk, 0.5, 3.5 * S, 0.4); break;
    case 'water': splashFx(fx, gpos, 1.3); fx.slash(pos, dir, pk, 2.4 * S, 0.3); break;
    case 'leaf': fx.slash(pos, dir, pk, 2.2 * S, 0.5); fx.slash(pos, dir, pk, 2.2 * S, 2.6, 0.1); fx.burst(pos, pk, 14, { speed: 8, spr: SPR.leaf, stretch: 0, size: 0.5, grav: 5, life: 0.9, k: 1.5, sys: fx.alpha }); break;
    case 'ascent': fx.pillar(gpos, pk, 2.2 * S, 40, 0.8, 0.8); fx.shellFx(pos, pk, 1, 8 * S, 0.6, 0.6); fx.ringFx(gpos, pk, 14 * S, 0.8, 1.2); fx.ringFx(gpos, pk, 9 * S, 0.6, 1.0, 0.12); fx.shockwave(pos, 1.2); break;
    default: fx.P(fx.add, pos, { c0: p[2], k: 3, s0: 3 * S, s1: 5 * S, life: 0.15, spr: SPR.burst });
  }
  fx.impact(pos, pk, (move.power > 80 ? 1.5 : 1) * S, gpos);
}

export function splashFx(fx, pos, s = 1) {
  const p = pal('water'); const g = V(pos.x, Math.max(pos.y, 0), pos.z);
  for (let i = 0; i < 26 * s; i++) { const a = rnd(0, 6.28), sp = rnd(1, 4) * s; fx.P(fx.add, g, { vx: Math.cos(a) * sp, vy: rnd(4, 9) * s, vz: Math.sin(a) * sp, c0: p[2], c1: p[1], k: 1.1, s0: 0.16 * s + 0.05, s1: 0.08, life: rnd(0.5, 0.9), spr: SPR.drop, grav: 20, stretch: 0.03 }); }
  fx.smoke(g, Math.ceil(4 * s), { color: 0xf0f8ff, size: 1.3 * s, speed: 2 * s, up: 2.5, life: 0.7, a: 0.55 });
  fx.P(fx.add, g, { oy: 0.08, c0: p[2], c1: p[1], k: 0.35, s0: 0.5 * s, s1: 4 * s, life: 0.8, spr: SPR.ring, flat: true, soft: 0.01 });
  fx.world.water?.ripple(g.x, g.z, s);
}

// ---------- capture & utility fx ----------
export function sendOutFx(fx, pos, s = 1) {
  const c = pos.clone(); c.y += 0.8 * s; const g = ground(pos);
  fx.glow(c, 'normal', 5 * s, 0.4, 4); fx.P(fx.add, c, { c0: fx.white, c1: pal('water')[1], k: 4, s0: 3 * s, s1: 6 * s, life: 0.25, spr: SPR.star });
  fx.burst(c, 'water', 30, { speed: 10 * s, size: 0.3, life: 0.6 }); fx.burst(c, 'normal', 12, { speed: 6, spr: SPR.star, stretch: 0, size: 0.5, life: 0.7 });
  fx.ringFx(g, 'water', 4 * s, 0.5, 2); fx.pillar(g, 'water', 1.2 * s, 5 * s, 0.5, 1.5); fx.light(c, 0xaaddff, 60, 0.5);
}
export function absorbFx(fx, from, to, dur = 0.45) {
  const p = pal('red'); const A = from.clone(), B = to.clone();
  const m = fx.mesh('beam', 'cone', 'red', 1.6); m.position.copy(B); m.lookAt(A); const len = A.distanceTo(B);
  fx.fx(dur, (t) => { const r = 0.9 * Math.sin(t * Math.PI) + 0.01; m.scale.set(r, r, len); m.material.uniforms.uP.value.x = len;
    for (let i = 0; i < 4; i++) { rdir(_b).multiplyScalar(1.2); _a.copy(A).add(_b); _c.subVectors(B, _a).multiplyScalar(4); fx.P(fx.add, _a, { vx: _c.x, vy: _c.y, vz: _c.z, c0: p[2], c1: p[1], k: 3, s0: 0.3, s1: 0.1, life: 0.25, spr: SPR.spark, stretch: 0.05 }); } }, { meshes: [m] });
  fx.glow(B, 'red', 3, dur, 3); fx.light(B, 0xff4040, 40, dur);
}
export function caughtFx(fx, pos) {
  const p = pal('gold'); const c = pos.clone(); c.y += 0.2;
  for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.5; fx.P(fx.add, c, { vx: Math.cos(a) * 2.2, vy: 4.5, vz: Math.sin(a) * 2.2, c0: p[2], c1: p[1], k: 3.5, s0: 0.55, s1: 0.35, life: 0.9, spr: SPR.star5, grav: 9, vr: 4 }); }
  fx.burst(c, 'gold', 36, { speed: 5, spr: SPR.star, stretch: 0, size: 0.35, life: 1.2, up: 2, grav: 2, k: 4 });
  fx.burst(c, 'gold', 24, { speed: 8, size: 0.15, life: 0.5 });
  fx.glow(c, 'gold', 1.6, 0.4, 2); fx.ringFx(ground(pos), 'gold', 1.4, 0.7, 1.2); fx.light(c, 0xffcc44, 20, 0.8, 12);
  fx.fx(1.0, () => { if (R() < 0.7) fx.P(fx.add, c, { ox: rnd(-1, 1), oy: rnd(0, 2), oz: rnd(-1, 1), vy: 0.5, c0: p[2], c1: p[1], k: 4, s0: 0.4, s1: 0, life: 0.5, spr: SPR.star }); });
}
export function levelUpFx(fx, pos, s = 1) {
  const g = ground(pos); fx.pillar(g, 'gold', 1.2 * s, 6, 1.2, 1.5); fx.ringFx(g, 'gold', 3.5, 0.8, 2);
  for (let i = 0; i < 30; i++) { const a = rnd(0, 6.28); fx.P(fx.add, g, { ox: Math.cos(a) * s, oz: Math.sin(a) * s, oy: rnd(0, 1), vy: rnd(2, 6), c0: pal('gold')[2], c1: pal('gold')[1], k: 3, s0: 0.25, s1: 0.05, life: 1, spr: SPR.spark, stretch: 0.1 }); }
}
export function healFx(fx, pos) { const g = ground(pos); fx.ringFx(g, 'grass', 3, 0.8, 1.5); for (let i = 0; i < 24; i++) fx.P(fx.add, g, { ox: rnd(-1, 1), oz: rnd(-1, 1), oy: rnd(0, 1.5), vy: rnd(1, 3), c0: pal('grass')[2], c1: pal('grass')[1], k: 3, s0: 0.35, s1: 0, life: 1, spr: SPR.star }); }
