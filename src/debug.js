import * as THREE from 'three';
import { makeMon, SPECIES, MOVES } from './data.js';
import { L, getHeight, ascentPath } from './terrain.js';
import { groundY } from './creature.js';
import { loadModel, loadModels, MODELS, Actor, unloadModel } from './models.js'; import * as WILD from './wild4.js'; import * as SAGA from './saga.js'; import * as STORY4 from './story4.js'; import * as WORLD4 from './world4.js'; import SITES4 from './sites4.json'; import MUSIC4 from './music4.json';
import * as DATA from './data.js'; import * as TER from './terrain.js'; import * as X from './expansion.js'; import { MOUNTS } from './player.js';
import * as DIFF from './difficulty.js'; import * as W6 from './world6.js'; import * as COOP from './coop6.js'; import * as NET from './net6.js'; import * as SEA from './seasons6.js'; import * as J6 from './jumps6.js'; import * as NUZ from './nuzlocke.js';
import * as ADV from './adventure.js'; import * as STORY from './story.js'; import * as GROW from './growth.js'; import * as CX from './combat.js'; import * as MECH from './bossmech.js'; import * as Q from './quality.js'; import * as IN from './input.js'; import * as UTIL from './util.js'; import { nearCollider, collide } from './foliage.js'; import SPOTS from './spots.json'; import NPCS from './npcs.json'; import MUSIC3 from './music3.json';

// Test & inspection hooks (used by the automated playtests in tools/).
export function installDebug(g) {
  const D = window.dbg = {
    L, g, COOP, NET, W6, SEA, J6, DIFF, NUZ, ADV, STORY, GROW, CX, MECH, Q, IN, UTIL, nearCollider, collide, SPOTS, NPCS, MUSIC3, ascent: ascentPath, load: loadModel, unload: unloadModel, WILD, SAGA, STORY4, WORLD4, SITES4, MUSIC4, loadAll: loadModels, MODELS, Actor, DATA, TER, X, MOUNTS,
    noWild() { g.x.clear(); g.x.enabled = false; for (const c of [...g.creatures]) if (c.wild2) g.removeCreature(c); },
    advance(sec, fps = 30, render = true) { g.manual = true; const n = Math.round(sec * fps); for (let i = 0; i < n; i++) g.step(1 / fps, 1 / fps); if (render) g.world.render(); },
    resume() { g.manual = false; g.last = performance.now(); },
    tp(x, z, yaw = 0) { g.player.place(x, z, yaw + Math.PI); g.adv.safe = [x, z]; g.cam.yaw = yaw; g.snapCam = true; if (g.ally) { g.ally.pos.set(x + 1.5, 0, z); g.ally.sync(0); } g.world.forestAmt = undefined; },
    time(h) { g.skipTo(h); },
    weather(w) { g.world.sky.auto = false; g.world.sky.setWeather(w, true); },
    freeze() { g.world.sky.speed = 0; g.world.sky.auto = false; },
    view(p, l, fov = 55) { const f = a => new THREE.Vector3(a[0], a[1] < 0 ? groundY(a[0], a[2]) - a[1] : a[1], a[2]); g.cam.override = p ? { pos: f(p), look: f(l), fov, snap: true } : null; g.world.forestAmt = undefined; },
    give(id, lvl = 20) { const m = makeMon(id, lvl); g.addMon(m); return m; },
    spawn(id, dist = 10, lvl, side = 0) { const P = g.player; const y = g.cam.yaw + Math.PI; const x = P.pos.x + Math.sin(y) * dist + Math.cos(y) * side, z = P.pos.z + Math.cos(y) * dist - Math.sin(y) * side; const c = g.spawn(id, x, z, lvl); c.yaw = y + Math.PI; c.sync(0); D.last = c; return c; },
    clearNear(r = 80) { for (const c of [...g.creatures]) if (!c.sp.boss && !c.alpha && c.distTo(g.player.pos) < r) g.removeCreature(c); for (const sl of [...g.x.slots, ...g.x.lairs, ...g.x.roamers]) if (Math.hypot(sl.x - g.player.pos.x, sl.z - g.player.pos.z) < r + 60) sl.t = 600; },
    fight(id, lvl) { const c = typeof id === 'string' ? D.spawn(id, 12, lvl) : id; g.startBattle(c); return true; },
    key(k) { g.onKey(k); },
    state() { const P = g.player; return { mode: g.mode, pos: P.pos.toArray().map(v => +v.toFixed(1)), mount: P.mountKind, crouch: P.crouch, hidden: P.hidden, party: g.party.map(m => `${m.id}:${m.level}:${m.hp}/${m.maxHp}`), inv: g.inv, dex: g.caughtCount, battle: g.battle ? { enemy: g.battle.enemy.id, hp: g.battle.enemy.mon.hp, ally: g.ally?.id, over: g.battle.over, phase: g.battle.phase } : null, target: g.target?.id, creatures: g.creatures.length, time: g.world.sky.time, stats: g.world.post.stats, fps: g.fps, anim: P.actor.curName }; },
    bench(n = 20) { const gl = g.world.renderer.getContext(); const px = new Uint8Array(4); g.world.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < n; i++) { g.step(1 / 60); g.world.render(); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return +((performance.now() - t) / n).toFixed(1); },
  };
}
