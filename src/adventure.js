// The story campaign: villagers, trainers, shops, side quests, region seals and chapter flow.
import { profiles } from './training.js';
import * as THREE from 'three';
import { SPECIES, BALLS, GOODS, RULES, makeMon, formAt, itemName, itemIcon } from './data.js';
import { CAST, TRAINERS, RIVAL_FIGHTS, COUNTER, SIDES, STOCK, FORAGE, CHAPTERS, PLACES, REGION_ORDER, BOSS_LV, CREDITS, PROF, RIVAL } from './story.js';
import SPOTS from './spots.json';
import NPCS from './npcs.json';
import NPCS4 from './npcs4.json';
import { Saga, JUMPS4 } from './saga.js';
Object.assign(NPCS, NPCS4);
import { Actor, loadModel, modelReady, MODELS } from './models.js';
import { Creature, groundY } from './creature.js';
import { MAP_SIZE, MAP_C, L, getHeight, biomeAt, SITES, trails, PATHS, ascentPath, nearSite, BIOMES, BOUNDS } from './terrain.js';
import { nearCollider } from './foliage.js';
import { standable, ALPHAS, QUESTS } from './expansion.js';
import { MOUNTS } from './player.js';
import { SPR, pal } from './vfx.js';
import { healFx, sendOutFx } from './movefx.js';
import { money } from './ui3.js';
import { Nuzlocke, NUZ_ROWS, nuzStep, NUZ_SIDES, nuzItems, areaAt } from './nuzlocke.js';
import { DIFFS, diffOf, RESERVES } from './difficulty.js';
import { U, clamp, lerp, dampAngle, rr, rand, rng, easeOut, easeInOut, wrapAngle } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V();
const dist = (p, x, z) => Math.hypot(p.x - x, p.z - z);
export const regAt = (x, z) => biomeAt(x, z, 0.5) || 'valley';
const REG_NAME = r => r === 'summit' ? 'Skyreach Summit' : r === 'valley' ? 'the valley' : BIOMES[r].name;
const SUMMIT_SEAL = 62, ARENA_SEAL = 24;
const sp = id => SPECIES[id] ? id : 'lucario';
// ?jump= links for campaign content. Every seal is lifted in these sessions.
export const JUMPS3 = {
  story: { ch: 0, st: 0, t: 8.6, fresh: true },
  evolve: { ch: 3, at: [10, 160, 0], t: 11, team: [['charmeleon', 36], ['wartortle', 36], ['ivysaur', 32], ['eevee', 24]], go: 'evolve' },
  eevee: { ch: 3, at: [10, 160, 0], t: 11, team: Array(6).fill(['eevee', 20]), go: 'eevee' },
  village: { ch: 1, st: 0, near: 'marlow', t: 10.5 },
  shop: { ch: 5, near: 'shop2', t: 11, go: 'shop' },
  trainer: { ch: 1, near: 't9', r: 16, t: 15, go: 'trainer' },
  rival: { ch: 7, st: 4, near: 'rival', r: 16, along: 0, t: 17.3 },
  cores: { ch: 2, st: 3, core: true, t: 15 },
  rampage: { ch: 3, st: 5, core: true, t: 16 },
  teamup: { ch: 5, at: [10, 160, 0], t: 12, team: [['charizard', 40], ['blastoise', 40], ['raichu', 40]], go: 'teamup' },
  eternatus: { ch: 8, st: 1, summit: true, t: 18 },
  awaken: { ch: 8, st: 0, summit: true, t: 18 },
  finale: { ch: 8, st: 2, summit: true, t: 17 },
  postgame: { done: true, at: [-8, 242, 0], t: 11 },
};
for (const [id, t] of [['zygarde', 12], ['mewtwo', 17.5], ['giratina', 21], ['articuno', 17.8], ['groudon', 17], ['rayquaza', 17]]) { const ch = CHAPTERS.findIndex(c => c.steps.some(s => s.id === id)); JUMPS3[id + '-story'] = { ch, st: CHAPTERS[ch].steps.findIndex(s => s.id === id), boss: id, t }; }
const npcKey = m => '../npc/' + (NPCS[m] ? m : 'ace-m');
export const faceOf = f => !f ? '' : f.startsWith('mon:') ? SPECIES[f.slice(4)].icon : `assets/img/npc/${CAST.find(c => c.id === f)?.model || f}.webp`;
const BERRIES = new Set(Object.keys(GOODS).filter(k => GOODS[k].cat === 'Berries'));
const DESC = { poke: 'A ball for catching wild Pokémon.', great: 'A good ball with a higher catch rate.', ultra: 'A high-performance ball with a very high catch rate.', potion: 'Restores 60% of one Pokémon’s HP.' };
const descOf = k => BALLS[k]?.desc || DESC[k] || GOODS[k]?.desc;
const priceOf = k => STOCK.find(s => s[0] === k)?.[1] || 0;
const sellOf = k => GOODS[k]?.sell ?? Math.floor(priceOf(k) / 2);

// Tuning for campaign balance.
// Damage is a share of max HP, so toughness values divide the damage an enemy takes.
export const TUNE = { wildOut: 0.78, trainerOut: 1.1, trainerHp: 1.35, rivalHp: 2.1, rivalOut: 1.15, duelHp: 1.4, bossIn: 0.03, bossOut: 1.4, rayIn: 0.032, rayOut: 1.35, finalIn: 0.024, finalOut: 1.45, guardHp: 2.2, riftHp: 1.6, rampHp: 6.5, allyOut: 0.48, itemCd: 4 };
// Per-boss [toughness, strength] so each guardian fight lasts about as long as the others.
const BOSS_K = { zygarde: [0.8, 0.85], mewtwo: [1.1, 1], giratina: [1, 1], articuno: [1.35, 1.05], groudon: [1.15, 1] };
export const FINAL = { id: 'eternatus', title: 'The Darkest Night', pal: 'red', glow: 0xff2050, size: 13, hover: 2, haz: 'dragonPulse', style: 'orb', p2: 'Eternatus draws power from the broken sky!', p3: 'Eternatus is going berserk! The Darkest Night deepens!', final: true, music: 'final' };
function fresh() { return { v: 1, diff: 'medium', nuz: null, ch: 0, st: 0, n: 0, cash: 500, beaten: {}, open: {}, mounts: {}, q: {}, ev: {}, cores: {}, starter: null, done: false, forage: {}, bosses: {}, losses: 0, seen: {} }; }

// ---------------------------------------------------------------- props
let ringGeo, riftGeo, riftMat;
function riftMesh() {
  riftGeo ||= new THREE.PlaneGeometry(7, 8);
  riftMat ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uNoise: U.uNoise }, vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 vUv; uniform float uTime; uniform sampler2D uNoise; void main(){ vec2 q=vUv*2.-1.; float n=texture2D(uNoise,vec2(q.y*.6+uTime*.1,uTime*.05)).r; float w=(1.-q.y*q.y)*.55+(n-.5)*.35; float d=abs(q.x+(n-.5)*.3)/max(w,.001);
      float a=atan(q.y,q.x); float s=texture2D(uNoise,vec2(a*.3+length(q)*.8-uTime*.3,length(q)*.5)).g; vec3 c=mix(vec3(.05,0.,.12)+vec3(.5,.1,.9)*s, vec3(3.,.6,2.4), smoothstep(.6,1.,d)); float al=(1.-smoothstep(.95,1.5,d))*step(abs(q.y),.98); gl_FragColor=vec4(c,al); }` });
  const m = new THREE.Mesh(riftGeo, riftMat); m.renderOrder = 13; return m;
}
// A small lantern-lit rest stop for the one settlement without buildings.
function makeRest(g, cx, cz, avoid) {
  const grp = new THREE.Group(); const wood = new THREE.MeshStandardMaterial({ color: 0x4a3628, roughness: 0.9 }), cloth = new THREE.MeshStandardMaterial({ color: 0x5a4a78, roughness: 1, side: THREE.DoubleSide, flatShading: true }), stone = new THREE.MeshStandardMaterial({ color: 0x6a6670, roughness: 1, flatShading: true }), lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.1, 0.35) });
  const add = (geo, mat, x, y, z, p = grp) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = mat !== lamp; m.receiveShadow = true; p.add(m); return m; };
  const placed = []; const free = (x, z, r) => standable(x, z, r) && [...avoid, ...placed].every(a => Math.hypot(a[0] - x, a[1] - z) > r + (a[2] || 2.5));
  const find = (r, d0) => { for (let k = 0; k < 80; k++) { const a = k * 2.4 + placed.length, d = d0 + (k >> 3) * 1.5, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (free(x, z, r)) { placed.push([x, z, r + 0.5]); const o = new THREE.Group(); o.position.set(x, g.groundAt(x, z), z); o.rotation.y = Math.atan2(cx - x, cz - z); grp.add(o); return o; } } };
  const post = new THREE.CylinderGeometry(0.08, 0.11, 3, 6), box = new THREE.BoxGeometry(0.3, 0.4, 0.3), cap = new THREE.ConeGeometry(0.3, 0.25, 4);
  for (let i = 0; i < 2; i++) { const t = find(2.6, 9); if (!t) break; const tent = add(new THREE.ConeGeometry(2.6, 3, 4, 1, true), cloth, 0, 1.5, 0, t); tent.rotation.y = Math.PI / 4; tent.scale.z = 1.2; add(post, wood, 0, 1.6, 0, t); }
  const f = find(1.6, 3); if (f) { for (let i = 0; i < 8; i++) add(new THREE.DodecahedronGeometry(0.3), stone, Math.cos(i * 0.785) * 0.9, 0.1, Math.sin(i * 0.785) * 0.9, f); for (let i = 0; i < 3; i++) { const l = add(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 6), wood, 0, 0.3, 0, f); l.rotation.set(1.1, i * 2.1, 0); } add(new THREE.ConeGeometry(0.35, 0.8, 6), lamp, 0, 0.6, 0, f); grp.userData.fire = f.position; }
  for (let i = 0; i < 6; i++) { const p = find(0.5, 6 + i); if (!p) break; add(post, wood, 0, 1.5, 0, p); add(new THREE.BoxGeometry(0.7, 0.08, 0.08), wood, 0.3, 2.9, 0, p); add(box, lamp, 0.6, 2.55, 0, p); add(cap, wood, 0.6, 2.87, 0, p); }
  g.world.scene.add(grp); return grp;
}
let coreGeo, beamGeo, bushGeo, berryGeo, bushMat; const mats = {};
const glowM = c => mats['g' + c] ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(3) });
function glowThing(color, big) {
  coreGeo ||= new THREE.OctahedronGeometry(0.5, 0).scale(0.8, 1.5, 0.8); beamGeo ||= new THREE.CylinderGeometry(0.5, 0.9, 60, 12, 1, true).translate(0, 30, 0);
  const g = new THREE.Group(); const c = new THREE.Mesh(coreGeo, glowM(color)); g.add(c); g.userData.core = c;
  if (big) { c.scale.setScalar(1.6); const b = new THREE.Mesh(beamGeo, mats['beam' + color] ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(color) } }, vertexShader: 'varying float v; void main(){v=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v; uniform vec3 c; void main(){ gl_FragColor=vec4(c*(1.-v)*(1.-v)*.8,1.); }' })); b.position.y = -1.5; b.renderOrder = 12; g.add(b); g.userData.beam = b;
    ringGeo ||= new THREE.RingGeometry(2.6, 3, 48).rotateX(-Math.PI / 2); const r = new THREE.Mesh(ringGeo, mats['r' + color] ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); r.position.y = -1.3; r.renderOrder = 12; g.add(r); }
  return g;
}
const BERRY_COL = { oran: 0x3a6ae0, sitrus: 0xe8c030, razz: 0xe03a4a, pecha: 0xf08ab0, cheri: 0xd02020, aspear: 0xd8d040, rawst: 0x60b060, lum: 0x40c080 };
function makeBush(color) {
  bushGeo ||= new THREE.IcosahedronGeometry(0.8, 1); berryGeo ||= new THREE.SphereGeometry(0.11, 8, 6); bushMat ||= new THREE.MeshStandardMaterial({ color: 0x4c8a3a, roughness: 0.9, flatShading: true });
  const g = new THREE.Group(); const L5 = [[0, 0.75, 0, 0.8], [0.5, 0.5, 0.2, 0.6], [-0.45, 0.5, 0.3, 0.62], [0.1, 0.5, -0.5, 0.62], [-0.2, 1.05, 0.1, 0.5]];
  for (const [x, y, z, s] of L5) { const b = new THREE.Mesh(bushGeo, bushMat); b.position.set(x, y, z); b.scale.set(s, s * 0.85, s); b.rotation.y = x * 5; b.castShadow = true; g.add(b); }
  const bm = mats['b' + color] ||= new THREE.MeshStandardMaterial({ color, roughness: 0.35, emissive: color, emissiveIntensity: 0.3 }); const f = new THREE.Group(); g.add(f);
  for (let i = 0; i < 14; i++) { const [x, y, z, s] = L5[1 + i % 4]; const a = Math.atan2(z, x) + ((i >> 2) - 1.5) * 0.7, e = 0.1 + (i % 3) * 0.35, r = s * 0.8; const m = new THREE.Mesh(berryGeo, bm); m.position.set(x + Math.cos(a) * r * Math.cos(e), y + Math.sin(e) * r * 0.85, z + Math.sin(a) * r * Math.cos(e)); f.add(m); }
  g.userData.fruit = f; return g;
}
function wallMat(color) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uNoise: U.uNoise, c: { value: new THREE.Color(color) }, uP: { value: new THREE.Vector3() }, uR: { value: 170 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec2 vUv; varying vec3 vW; uniform float uTime,uR; uniform vec3 c,uP; uniform sampler2D uNoise;
    void main(){ float near=1.-smoothstep(uR*.3,uR,distance(vW.xz,uP.xz)); if(near<=0.) discard;
      float u=vW.x*.7+vW.z*.7;
      float n=texture2D(uNoise,vec2(u*.012+uTime*.02,vW.y*.008-uTime*.06)).r; float n2=texture2D(uNoise,vec2(u*.05-uTime*.03,vW.y*.01-uTime*.12)).g;
      float streak=smoothstep(.5,.85,n2)*smoothstep(.3,.7,n);
      float fade=(1.-smoothstep(.05,.8,vUv.y))*smoothstep(0.,.06,vUv.y);
      float touch=1.-smoothstep(4.,30.,distance(vW,uP));
      float a=(.12+n*.3+streak*.6+touch*(.15+streak*.5))*fade*near; gl_FragColor=vec4(c*a*1.3,1.); }` });
}

class Npc {
  constructor(A, def, spot) {
    this.A = A; this.def = def; this.id = def.id; this.spot = spot; this.home = V(spot.p[0], 0, spot.p[1]); this.pos = this.home.clone(); this.yaw = this.homeYaw = spot.p[2] || 0;
    this.actor = null; this.state = 'idle'; this.t = rr(2, 6); this.goal = null; this.cool = 0; this.pos.y = A.g.groundAt(this.pos.x, this.pos.z); this.i = A.npcs.length;
  }
  get key() { return npcKey(this.def.model); }
  get name() { return this.def.name; }
  show() { if (this.actor) return true; if (!modelReady(this.key)) { loadModel(this.key).catch(() => {}); return false; }
    const h = MODELS[this.key].size.y; this.actor = new Actor(this.key, h < 1.2 ? 1.2 : 1.08); this.h = this.actor.height; this._sh = null; this.A.g.world.scene.add(this.actor.root); this.sync(); return true; }
  hide() { if (this.actor) { this.actor.dispose(); this.actor = null; } }
  sync() { this.pos.y = this.A.g.groundAt(this.pos.x, this.pos.z); if (this.actor) { this.actor.root.position.copy(this.pos); this.actor.root.rotation.y = this.yaw; } }
  place(x, z, yaw = this.yaw) { this.pos.x = x; this.pos.z = z; this.yaw = yaw; this.goal = null; this.sync(); }
  walk(x, z, speed, dt) { const dx = x - this.pos.x, dz = z - this.pos.z, d = Math.hypot(dx, dz); if (d < 0.15) return true; const s = Math.min(d, speed * dt); this.pos.x += dx / d * s; this.pos.z += dz / d * s; this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 8, dt); this.actor?.play(speed > 3 ? 'run' : 'walk', 0.2, speed > 3 ? clamp(speed / 5, 0.8, 1.4) : clamp(speed / 1.5, 0.7, 1.6)); return d - s < 0.15; }
  face(p, dt, k = 6) { this.yaw = dampAngle(this.yaw, Math.atan2(p.x - this.pos.x, p.z - this.pos.z), k, dt); }
  anim(n, o) { if (!this.actor) return; const real = NPCS[this.def.model]?.clips || []; if (!real.includes(n)) n = real.includes('order') ? 'order' : null; if (n) this.actor.once(n, o); }
}

export class Adventure {
  constructor(g) { this.g = g; this.on = false; this.npcs = []; this.byId = {}; this.items = []; this.cores = []; this.walls = []; this.busy = false; this.gen = 0; this.nuz = new Nuzlocke(this); this.saga = new Saga(this); this.Npc = Npc; this.TUNE = TUNE; }
  get s() { return this.g.flags.adv; }
  get ch() { return this.saga.postCh || CHAPTERS[this.s.ch]; }
  get x4() { return this.saga.on; }
  legendOpen(id) { return this.x4 ? this.saga.legendOpen(id) : !!this.s?.done; }
  get classic() { const t = !this.s || this.s.done ? null : this.ch?.steps[this.s.st]; return this.s?.nuz ? nuzStep(t) : t; }
  get step() { if (this.x4) { const m = this.saga.main(); if (m) return m; } const t = !this.s || this.s.done ? null : this.ch?.steps[this.s.st]; return this.s?.nuz ? nuzStep(t) : t; }
  get tier() { return this.s.done ? CHAPTERS.length : this.s.ch; }

  // ------------------------------------------------------------ lifecycle
  enable(on) { this.on = on; this.g.ui.el.classList.toggle('story', on); RULES.story = on; this.g.deep = on || !!this.g.deepSandbox; }
  get diff() { return diffOf(this.on && this.s?.diff); }
  setupRows() { return NUZ_ROWS; }
  urlOpts() { const q = this.g.params, o = { diff: q.get('diff') }; if (q.get('nuz')) { o.nuz = true; for (const r of NUZ_ROWS.slice(1)) o[r.k] = q.has(r.k) ? q.get(r.k) === '1' : r.def; } return o; }
  setDiff(id) { if (!DIFFS[id] || !this.s) return; this.s.diff = id; this.g.ui.toast(`Difficulty: ${DIFFS[id].name}${this.g.battle ? ' (applies from the next fight)' : ''}`, { kind: 'info' }); if (this.g.boss && !this.g.battle && this.g.boss.state === 'perch') this.g.boss.mon.level = this.bossLevel('rayquaza'); for (const A of this.g.x.alphas) if (A.c?.state === 'perch') this.g.x.drop(A); this.g.save(); }
  // Highest level a Pokémon may reach right now.
  levelCap() { if (!this.diff.cap || this.s.done) return 80; const b = this.ch.steps.find(t => t.k === 'boss'); return (b ? BOSS_LV[b.id] : this.ch.lv + 6) + (this.diff.capBy ?? 2); }
  capNote(m, cap) { const g = this.g; if (this.capTold === cap) return; this.capTold = cap; g.ui.toast(`${m.name} reached the level cap for this chapter (Lv. ${cap})`, { kind: 'info', icon: SPECIES[m.id].icon }); }
  fightKey(b) { const e = b.enemy; return e.trainer ? 't:' + (e.trainer.key || e.trainer.step?.id || e.trainer.npc.id) + this.s.ch : b.big ? e.id : null; }
  relief(b) { const k = this.fightKey(b), n = k && this.s.tries?.[k] || 0; return Math.max(0.6, 1 - n * this.diff.relief); }
  onFight(b) { this.subT = 0; this.lastKey = this.fightKey(b); if (this.nuz.on) this.nuz.meet(b.enemy); }
  newGame(o = {}) {
    const g = this.g; g.flags.adv = fresh(); if (DIFFS[o.diff]) g.flags.adv.diff = o.diff; if (o.nuz) g.flags.adv.nuz = Nuzlocke.make(o);
    const p = makeMon('pikachu', 5); p.starter = true; g.party = [p];
    g.inv = { poke: 10, great: 0, ultra: 0, potion: 3, revive: 1, fullheal: 1 };
  }
  // Bring a save from before the campaign into the story without losing progress.
  migrate() {
    const g = this.g, x = g.x.s, s = g.flags.adv = fresh(); s.legacy = 1; s.cash = 3000 + Math.min(20000, (g.battlesWon || 0) * 50);
    for (const k in MOUNTS) if (MOUNTS[k].free) s.mounts[k] = 1;
    const beaten = Object.keys(ALPHAS).filter(id => x.alphas?.[id]); for (const id of beaten) s.bosses[id] = 1; if (g.bossDone) s.bosses.rayquaza = 1;
    if (g.bossDone || beaten.length || g.caughtCount >= 6) {
      // Veterans skip the tutorial and keep every region they have already visited.
      s.starter = 'charmander'; this.skipChapter();
      for (const r in x.biomes || {}) s.open[r] = 1;
      for (const id of beaten) { const c = CHAPTERS.find(c => c.steps.some(t => t.id === id)); if (c) s.open[c.reg] = 1; }
      const here = regAt(g.player.pos.x, g.player.pos.z); if (here !== 'valley') s.open[here] = 1;
      if (g.bossDone) s.open.summit = 1;
      if (beaten.length || g.bossDone) this.skipChapter();
      while (CHAPTERS[s.ch].steps.some(t => t.k === 'boss' && s.bosses[t.id])) this.skipChapter();
    }
    for (const m of [...g.party, ...g.box]) m.known = [...new Set([...(m.known || []), ...m.moves])];
  }
  skipChapter() { const s = this.s; for (const t of CHAPTERS[s.ch].steps) { if (t.give?.open) s.open[t.give.open] = 1; if (t.give?.mount) s.mounts[t.give.mount] = 1; if (t.k === 'boss') s.bosses[t.id] = 1; } s.ch++; s.st = 0; s.n = 0; }

  clear() {
    const g = this.g; this.gen++; this.saga.clear(); for (const n of this.npcs) n.hide(); this.npcs = []; this.byId = {};
    for (const o of [...this.items, ...this.cores]) o.mesh?.removeFromParent(); this.items = []; this.cores = [];
    this.dropWalls(); this.dropCut(); if (this.rest) this.rest.visible = false;
    this.busy = false; this.fight = null; this.talking = null; this.hold = null; this.creditsOn = false; this.music = null; this.curMusic = null; this.finalA = null; g.talkFace = null;
    g.ui3.clear(); g.growth.clear(); g.player.actor.root.visible = true; g.ui.caption(null);
    g.ui3.setWallet(null); g.ui3.setSub(null); g.ui3.setHead(null);
  }
  populate() {
    this.clear(); if (!this.on) return;
    const g = this.g; if (!g.flags.adv) this.migrate();
    const s = this.s, F = fresh(); for (const k in F) if (s[k] === undefined) s[k] = F[k];
    for (const c of CAST) if (SPOTS[c.id]) this.addNpc(new Npc(this, c, SPOTS[c.id]));
    for (const t of TRAINERS) if (SPOTS[t.id]) this.addNpc(new Npc(this, { ...t, role: 'trainer' }, SPOTS[t.id]));
    this.rival = this.addNpc(new Npc(this, { id: 'rival', name: RIVAL, model: 'rival', role: 'rival' }, { p: [0, 0, 0] })); this.rival.off = true;
    this.buildForage(); this.nuz.setup(); this.saga.setup();
    if (!this.rest) { const av = []; for (const c of CAST) if (c.at === 'hollow') { const s = SPOTS[c.id]; for (const q of [s.n, ...(s.w || [])].filter(Boolean)) for (let t = 0; t <= 1; t += 0.2) av.push([lerp(s.p[0], q[0], t), lerp(s.p[1], q[1], t), 1.5]); av.push([s.p[0], s.p[1], 3]); } av.push([...SPOTS.r3.p.slice(0, 2), 8]); this.rest = makeRest(g, PLACES.hollow.x, PLACES.hollow.z, av); }
    this.rest.visible = true;
    const P = g.player.pos; const r = this.locked(P.x, P.z);
    if (r) { if (s.legacy) s.open[r] = 1; else g.player.place(L.camp.x + 2, L.camp.z - 8, Math.PI); }
    if (s.won && (this.classic?.id === s.won || (s.won === 'duel' && this.classic?.k === 'duel'))) { s.won = null; this.give(this.step.give); this.advance(); } else this.enterStep(true);
    if (s.done) this.spawnRematches();
    this.saga.sync();
    this.safe = [P.x, P.z];
    if (s.legacy && !s.welcomed) { s.welcomed = 1; g.after(2.5, () => g.ui.toast('Welcome back! A new story has begun. Your Pokémon, mounts and victories are all kept.', { kind: 'level', label: 'New Story' })); }
  }
  // Models needed right where the player starts.
  async preload() {
    const g = this.g, P = g.player.pos, keys = new Set();
    for (const c of CAST) { const p = SPOTS[c.id]?.p; if (p && dist(P, p[0], p[1]) < 120) keys.add(npcKey(c.model)); }
    const s = g.flags.adv, t = s && !s.done ? CHAPTERS[s.ch]?.steps[s.st] : null;
    if (t?.k === 'boss') keys.add(t.id);
    await Promise.all([...keys].map(k => loadModel(k).catch(() => {})));
  }
  async settle() {
    if (!this.on || !this.s) return; const P = this.g.player.pos; const near = this.npcs.filter(n => this.present(n) && dist(P, n.pos.x, n.pos.z) < 120);
    await Promise.all([...new Set(near.map(n => n.key))].map(k => loadModel(k).catch(() => {}))); this.tickT = 0;
  }
  // Red tint over sealed regions on the map.
  overlay() {
    if (this.s.free || this.s.done) return null; const sig = REGION_ORDER.filter(r => !this.isOpen(r)).join();
    if (!sig) return null; if (this.ovSig === sig) return this.ov;
    const N = 192, c = this.ov ||= Object.assign(document.createElement('canvas'), { width: N, height: N }); const x = c.getContext('2d'), im = x.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const wx = MAP_C.x + ((i + 0.5) / N - 0.5) * MAP_SIZE, wz = MAP_C.z + ((j + 0.5) / N - 0.5) * MAP_SIZE;
      if (wx < BOUNDS.x0 || wx > BOUNDS.x1 || wz < BOUNDS.z0 || wz > BOUNDS.z1 || !this.locked(wx, wz)) continue; const o = (j * N + i) * 4; im.data[o] = 200; im.data[o + 1] = 20; im.data[o + 2] = 50; im.data[o + 3] = (i + j) % 8 < 2 ? 150 : 95; }
    x.putImageData(im, 0, 0); this.ovSig = sig; return c;
  }
  isJump(name) { return !!JUMPS3[name] || !!JUMPS4[name] || name === 'eternatus'; }
  leaveJump() { const g = this.g; g.clearWorld(); this.enable(false); g.setX4(false); g.resetState(); g.populate(); g.mode = 'play'; g.ui.setLetterbox(false); g.ui.showHud(true); }
  // Put the campaign at a given chapter and step, granting everything earned before it.
  setStage(ch, st = 0, done = false) {
    const g = this.g, s = g.flags.adv = fresh(); s.starter = 'charmander'; s.cash = 20000;
    while (s.ch < ch || (done && s.ch < CHAPTERS.length - 1)) this.skipChapter();
    const take = t => { if (t.give?.open) s.open[t.give.open] = 1; if (t.give?.mount) s.mounts[t.give.mount] = 1; if (t.k === 'boss') { s.bosses[t.id] = 1; } };
    for (const t of CHAPTERS[s.ch].steps.slice(0, done ? 99 : st)) take(t);
    s.st = done ? 0 : st; s.done = done;
    for (const id in s.bosses) if (id === 'rayquaza') g.bossDone = true; else if (ALPHAS[id]) g.x.s.alphas[id] = 1;
    return s;
  }
  async jump(name) {
    const g = this.g, X = g.x, J4 = !JUMPS3[name] && JUMPS4[name], J = J4 || JUMPS3[name];
    g.clearWorld(); g.resetState(); g.resetHud(); this.enable(true); g.setX4(!!J4 || g.params.get('x4') === '1'); g.timers = []; g.flags.fought = g.flags.noticed = g.flags.rode = g.flags.flew = 1; g.ui.showHud(true); g.ui.setLetterbox(false);
    const sky = g.world.sky; sky.time = J.t; sky.envT = -99; sky.setWeather('clear', true);
    let s;
    if (J.fresh) { this.newGame(); s = this.s; g.flags.rode = g.flags.flew = g.flags.fought = 0; }
    else {
      s = this.setStage(J.ch || 0, J.st || 0, !!J.done); s.free = 1; X.s.allMounts = true; for (const c of CHAPTERS) s.seen[c.id] = 1;
      const lv = J.lv || (J.done ? 55 : Math.max(16, CHAPTERS[s.ch].lv + 4)); if (J4) { this.saga.stage(J); this.saga.noEvents = true; this.saga.forceRaid = J.raid; this.noAggro = true; }
      g.party = (J.team || ['charizard', 'greninja', 'gardevoir', 'tyranitar', 'garchomp', 'lucario'].map(id => [formAt(id, lv), lv])).map(([id, l]) => makeMon(id, l));
      Object.assign(g.inv, { poke: 30, great: 20, ultra: 20, potion: 10, hyper: 8, revive: 5, fullheal: 5, candy: 5, master: 1 });
      for (const k of ['fire', 'water', 'thunder', 'leaf', 'ice', 'shiny']) g.inv['st_' + k] = 2;
      Object.assign(g.inv, { oran: 4, pearl: 2, honey: 3, nugget: 1 });
    }
    g.party.forEach(m => g.dex[m.id] = { seen: true, caught: true, count: 1 }); g.lead = 0; g.bond = J.go === 'teamup' ? 1 : 0.5;
    if (J.boss === 'rayquaza' || J.done) await loadModel('rayquaza');
    g.populate();
    let x = L.camp.x + 2, z = L.camp.z - 8, yaw = 0; const face = (tx, tz) => yaw = Math.atan2(x - tx, z - tz);
    if (J.at) [x, z, yaw] = J.at;
    if (J4 && !J.summit) { const q = this.saga.jumpSpot(J); if (q) { [x, z] = this.freeNear(q[2], q[3]); face(q[0], q[1]); } }
    if (J.near) { const n = this.byId[J.near], r = J.r || 7; let a = n.yaw; if (J.along !== undefined) { const i = ascentPath.findIndex(p => Math.hypot(p[0] - n.pos.x, p[1] - n.pos.z) < 1); const q = ascentPath[Math.max(0, i - 4)]; if (i > 0) a = Math.atan2(q[0] - n.pos.x, q[1] - n.pos.z); } [x, z] = this.freeNear(n.pos.x + Math.sin(a) * r, n.pos.z + Math.cos(a) * r); face(n.pos.x, n.pos.z); }
    if (J.core) { const o = this.cores[0]; [x, z] = this.freeNear(o.x + 18, o.z + 10); face(o.x, o.z); }
    if (J.summit || J.boss === 'rayquaza') { const a = Math.atan2(ascentPath[ascentPath.length - 1][0] - L.summit.x, ascentPath[ascentPath.length - 1][1] - L.summit.z); const r = J.boss ? 36 : 34; x = L.summit.x + Math.sin(a) * r; z = L.summit.z + Math.cos(a) * r; face(L.summit.x, L.summit.z); }
    else if (J.boss) { const A = X.alphas.find(a => a.id === J.boss); x = A.x + Math.sin(A.entry) * 18; z = A.z + Math.cos(A.entry) * 18; face(A.x, A.z); }
    if (!J.fresh) for (const q of QUESTS) X.s.quests[q.id] = 1;
    await X.warp(x, z, yaw); g.ui.clearTransient();
    if (J.go === 'starter') { g.timers = []; const n = this.byId.prof; await loadModel(n.key); n.show(); g.player.place(n.pos.x + 1, n.pos.z - 2.5); this.run(async () => { this.beginTalk(n); await this.saga.pickStarter(); this.give(this.step.give); this.advance(); }); }
    else if (J.fresh) { g.timers = []; this.intro(); }
    if (J.go === 'invasion') g.after(1, () => { const I = this.saga.startInvasion('snorlax'); if (I) g.cam.yaw = Math.atan2(g.player.pos.x - I.x, g.player.pos.z - I.z); });
    if (J.go === 'evolve') g.after(1.2, () => g.growth.request(g.party[0]));
    if (J.go === 'eevee') g.after(1, () => g.openMenu('bag'));
    if (J.go === 'shop') g.after(0.8, () => this.talkTo(this.byId[J.near]));
    if (J.go === 'trainer') g.after(1, () => { if (!this.busy && !g.battle) this.alert(this.byId[J.near]); });
    if (J.go === 'teamup') { await loadModel('tyranitar'); const c = X.make('tyranitar', x, z - 12, { level: 42, shiny: false }); c.mon.maxHp = c.mon.hp *= 4; g.after(0.8, () => { g.startBattle(c); g.ui.toast(g.fmt('Press {K@battle} for a team-up attack!'), { kind: 'level', label: 'Team-Up' }); }); }
    return J;
  }
  addNpc(n) { this.npcs.push(n); this.byId[n.id] = n; return n; }

  // ------------------------------------------------------------ seals
  isOpen(r) { return !r || r === 'valley' || !!this.s.free || !!this.s.open[r] || this.s.done; }
  bossReady(id) { if (!this.on || !this.s || this.s.done) return true; const t = this.step; return !!t && t.k === 'boss' && t.id === id; }
  locked(x, z) {
    const r = biomeAt(x, z, 0.5); if (r && !this.isOpen(r)) return r;
    if (!this.isOpen('summit') && Math.hypot(x - L.summit.x, z - L.summit.z) < SUMMIT_SEAL) return 'summit';
    return null;
  }
  sealedArena(x, z) {
    if (this.s.free || this.s.done) return null;
    for (const id in ALPHAS) { const S = SITES[SPECIES[id].alpha]; if (Math.abs(x - S.x) < ARENA_SEAL && Math.abs(z - S.z) < ARENA_SEAL && Math.hypot(x - S.x, z - S.z) < ARENA_SEAL && !this.s.bosses[id] && !this.g.x.s.alphas[id] && !this.bossReady(id)) return id; }
    return null;
  }
  blocks(x, z) {
    if (!this.on || !this.s) return false; const P = this.g.player.pos;
    const r = this.locked(x, z); if (r && this.locked(P.x, P.z) !== r) { this.warn(`A crimson storm seals off ${REG_NAME(r)}. ${this.hintFor(r)}`); return true; }
    const a = this.sealedArena(x, z); if (a && this.sealedArena(P.x, P.z) !== a) { this.warn(`A seal of red light bars the way to ${SPECIES[a].name}. Follow the story to break it.`); return true; }
    return false;
  }
  hintFor(r) { for (const c of CHAPTERS) for (const t of c.steps) if (t.give?.open === r) { const b = c.steps.find(q => q.k === 'boss'); return b ? `Calm ${SPECIES[b.id].name} to break it.` : 'Follow the main story to open the way.'; } return ''; }
  warn(t) { if (this.g.time - (this.warnT ?? -9) < 4) return; this.warnT = this.g.time; this.g.ui.toast(t, { kind: 'warn' }); this.g.audio.sfx('uiBack'); }
  dropWalls() { for (const w of this.walls) { w.removeFromParent(); w.geometry.dispose(); w.material.dispose(); } this.walls = []; }
  buildWalls() {
    this.dropWalls();
    if (!this.edge) { // outline of every frontier region
      this.edge = {}; const S = 8, B = BOUNDS; const W = Math.ceil((B.x1 - B.x0) / S), H = Math.ceil((B.z1 - B.z0) / S); const cells = new Array(W * H);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) cells[j * W + i] = biomeAt(B.x0 + (i + 0.5) * S, B.z0 + (j + 0.5) * S, 0.5);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const c = cells[j * W + i]; if (!c) continue; const x = B.x0 + i * S, z = B.z0 + j * S; const E = this.edge[c] ||= [];
        if (i > 0 && cells[j * W + i - 1] !== c) E.push([x, z, x, z + S, cells[j * W + i - 1]]); if (i < W - 1 && cells[j * W + i + 1] !== c) E.push([x + S, z, x + S, z + S, cells[j * W + i + 1]]);
        if (j > 0 && cells[(j - 1) * W + i] !== c) E.push([x, z, x + S, z, cells[(j - 1) * W + i]]); if (j < H - 1 && cells[(j + 1) * W + i] !== c) E.push([x, z + S, x + S, z + S, cells[(j + 1) * W + i]]); }
    }
    const pos = [], uv = [];
    for (const r in this.edge) { if (this.isOpen(r)) continue; for (const [ax, az, bx, bz, o] of this.edge[r]) { if (o && !this.isOpen(o)) continue; const ya = Math.max(0, getHeight(ax, az)) - 6, yb = Math.max(0, getHeight(bx, bz)) - 6, h = 140, u0 = ax + az, u1 = bx + bz;
      pos.push(ax, ya, az, bx, yb, bz, bx, yb + h, bz, ax, ya, az, bx, yb + h, bz, ax, ya + h, az); uv.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1); } }
    const add = m => { m.frustumCulled = false; m.renderOrder = 11; this.g.world.fxScene.add(m); this.walls.push(m); };
    if (pos.length) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); add(new THREE.Mesh(geo, wallMat(0xff2848))); }
    const dome = (x, y, z, r, h) => { const geo = new THREE.CylinderGeometry(r, r, h, 48, 1, true).translate(0, h / 2 - 4, 0); const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * r * 6.28); const m = new THREE.Mesh(geo, wallMat(0xff3050)); m.material.uniforms.uR.value = 500; m.position.set(x, y, z); add(m); };
    if (!this.isOpen('summit')) dome(L.summit.x, L.summit.y - 20, L.summit.z, SUMMIT_SEAL, 180);
    for (const id in ALPHAS) { const S = SITES[SPECIES[id].alpha]; if (this.sealedArena(S.x, S.z)) dome(S.x, getHeight(S.x, S.z), S.z, ARENA_SEAL, 45); }
  }

  // ------------------------------------------------------------ mounts & economy
  mountOpen(k) { const s = this.s; return !!(s.free || s.mounts[k] || this.g.x.s.allMounts || this.g.dex[k]?.caught || (s.done && MOUNTS[k].free)); }
  mountHint(k) { for (const c of CHAPTERS) for (const t of c.steps) if (t.give?.mount === k) return `Story · Ch. ${CHAPTERS.indexOf(c) + 1}`; return 'Catch to ride'; }
  earn(n, quiet) { this.s.cash = Math.max(0, Math.round(this.s.cash + n)); if (!quiet && n > 0) this.g.ui.toast(`Earned ${money(n)}`, { kind: 'info' }); }
  give(G) {
    if (!G) return; const g = this.g, s = this.s, got = []; if (s.nuz && G.items) G = { ...G, items: nuzItems(G.items) };
    if (G.take) g.inv[G.take] = 0;
    if (G.heal) g.healAll();
    if (G.cash) { this.earn(G.cash, true); got.push(money(G.cash)); }
    for (const k in G.items || {}) { g.x.give(k, G.items[k]); got.push(`${G.items[k]} × ${itemName(k)}`); }
    if (got.length) { g.ui.toast('Received ' + got.join(', '), { icon: G.items ? itemIcon(Object.keys(G.items)[0]) : undefined, kind: 'level', label: 'Reward' }); g.audio.sfx('levelUp', { volume: 0.6 }); }
    if (G.mount) { s.mounts[G.mount] = 1; const kind = MOUNTS[G.mount].kind; g.x.s.mounts[kind] = G.mount; loadModel(G.mount); g.audio.jingle('item');
      g.ui.toast(`New mount: ${SPECIES[G.mount].name}! ${g.fmt(kind === 'fly' ? 'Press {V} to fly.' : kind === 'water' ? 'Walk into deep water to ride.' : 'Press {E} to ride.')}`, { icon: SPECIES[G.mount].icon, kind: 'level', label: 'New Mount' }); }
    if (G.open) { s.open[G.open] = 1; this.buildWalls(); g.after(1.5, () => { g.ui.zoneBanner('The Storm Lifts', `The way to ${REG_NAME(G.open)} is open`); g.audio.sfx('caught'); }); }
  }
  stock() { const t = this.tier; return STOCK.filter(([k, , c, x]) => c <= t + 1 && (!x || (this.g.x4on && GOODS[k])) && !(k === 'revive' && this.s.nuz)).map(([k, price, c]) => ({ k, price, name: itemName(k), have: this.g.inv[k] || 0, desc: descOf(k), lock: c > t ? `Arrives in Chapter ${c + 1}` : null })).sort((a, b) => !!a.lock - !!b.lock); }
  goods() { return Object.keys(this.g.inv).filter(k => this.g.inv[k] > 0 && sellOf(k) > 0).sort((a, b) => !!GOODS[b]?.sell - !!GOODS[a]?.sell).map(k => ({ k, price: sellOf(k), name: itemName(k), have: this.g.inv[k], desc: descOf(k) })); }
  buy(k) { if (k === 'revive' && this.s.nuz) return { ok: false, msg: 'Revives are disabled in Nuzlocke mode.' }; const r = STOCK.find(s => s[0] === k); if (!r || r[2] > this.tier) return { ok: false, msg: 'That isn’t in stock yet.' }; if (this.s.cash < r[1]) return { ok: false, msg: 'You don’t have enough money.' }; this.s.cash -= r[1]; this.g.x.give(k, 1); this.event('buy'); return { ok: true, msg: `Bought ${itemName(k)}.` }; }
  sell(k) { const p = sellOf(k); if (!(this.g.inv[k] > 0) || !p) return { ok: false, msg: 'You can’t sell that.' }; this.g.inv[k]--; this.s.cash += p; this.event('sell'); return { ok: true, msg: `Sold ${itemName(k)} for ${money(p)}.` }; }

  // ------------------------------------------------------------ foraging
  buildForage() {
    if (!this.forageSpots) {
      const r = rng(99), out = [], per = {};
      const paths = [...PATHS.map(P => { const o = []; for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < 20; k++) o.push([lerp(P[i][0], P[i + 1][0], k / 20), lerp(P[i][1], P[i + 1][1], k / 20)]); return o; }), ...trails.filter(t => !t.ramp).map(t => t.pts)];
      paths.forEach((pts, pi) => { for (let i = 6; i < pts.length - 4; i += 11) { const [x, z] = pts[i]; const a = r() * 6.283, d = 7 + r() * 10, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        if (!standable(px, pz, 1.5) || getHeight(px, pz) < 0.3 || nearSite(px, pz, 6) || Math.abs(getHeight(px, pz) - getHeight(x, z)) > 4 || !this.g.x.reach(px, pz)) continue;
        const reg = regAt(px, pz), list = FORAGE[reg]; const n = per[reg] = (per[reg] || 0) + 1;
        out.push({ id: 'f' + pi + '_' + i, x: px, z: pz, k: list[n % list.length], reg }); } });
      // Thin regions get extra finds beside wild habitats.
      for (const reg in FORAGE) { const need = 12 - (per[reg] || 0); if (need <= 0) continue; const cand = this.g.x.cand[reg]?.land || []; let k = 0;
        for (let i = 0; i < cand.length && k < need; i += 3) { const [x, z] = cand[i]; if (out.some(o => Math.hypot(o.x - x, o.z - z) < 30) || getHeight(x, z) < 0.3) continue; const list = FORAGE[reg]; const n = per[reg] = (per[reg] || 0) + 1; out.push({ id: 'g' + reg + i, x: x + 1, z, k: list[n % list.length], reg }); k++; } }
      this.forageSpots = out;
    }
    this.items = this.forageSpots.map(f => ({ ...f, mesh: null }));
  }
  ripe(f) { const t = this.s.forage[f.id]; return t === undefined || this.g.playTime - t > (BERRIES.has(f.k) ? 600 : 1200); }
  gather(f) {
    const g = this.g, n = BERRIES.has(f.k) ? 2 : 1; this.s.forage[f.id] = g.playTime; g.x.give(f.k, n); this.tickT = 0;
    g.audio.sfx('levelUp', { volume: 0.4 }); g.ui.toast(`Gathered ${n > 1 ? n + ' × ' : ''}${itemName(f.k)}`, { icon: itemIcon(f.k) });
    g.vfx.burst(V(f.x, groundY(f.x, f.z) + 1, f.z), 'gold', 16, { speed: 4, spr: SPR.star, stretch: 0, size: 0.4 });
    if (BERRIES.has(f.k)) this.event('berry', n); this.event('forage');
  }

  // ------------------------------------------------------------ events & quests
  event(k, n = 1) { if (!this.on || !this.s) return; this.s.ev[k] = (this.s.ev[k] || 0) + n; }
  side(id) { const Q = SIDES[id]; return this.s.nuz ? { ...Q, ...NUZ_SIDES[id], items: nuzItems(Q.items) } : Q; }
  sideVal(id) { const Q = this.side(id), st = this.s.q[id]; if (Q.kind === 'seen') return Object.keys(this.g.dex).filter(k => SPECIES[k] && this.g.dex[k].seen).length; if (Q.kind === 'dex') return this.g.caughtCount; if (Q.kind === 'item') return this.g.inv[Q.item] || 0; if (Q.kind === 'trainers') return Object.keys(this.s.beaten).length; return (this.s.ev[Q.ev] || 0) - (st?.base || 0); }
  sideState(id) { const st = this.s.q[id]; if (!st) return 'new'; if (st.done) return 'done'; return this.sideVal(id) >= SIDES[id].goal ? 'ready' : 'active'; }
  count(kind, reg) { const t = this.step; if (!t || t.k !== kind) return; if (this.ch.reg !== 'valley' && reg !== this.ch.reg) return; this.s.n++; if (this.s.n >= t.n) this.advance(); else this.g.ui.toast(`${t.text} (${this.s.n}/${t.n})`, { kind: 'info' }); }
  onCaught(c) { if (!this.on || !this.s) return; this.event('catch'); if (c.x4down) c.x4down(c); else if (c.guard) this.guardDown(c); this.count(this.step?.alt ? 'wins' : 'catch', regAt(c.home.x, c.home.z)); }
  onWin(c) { if (!this.on || !this.s) return; const reg = regAt(c.home.x, c.home.z); this.event('win'); this.event('win_' + reg); if (this.s.nuz) { const sky = this.g.world.sky; if (sky.isNight) this.event('win_night'); if (sky.weather === 'rain' || sky.weather === 'storm') this.event('win_wet'); } this.earn(10 + c.mon.level * 3, true); if (c.x4down) c.x4down(c); else if (c.guard) this.guardDown(c); this.count('wins', reg); }
  trainerKO(c) { this.g.awardEncounter(c); }

  // ------------------------------------------------------------ world scaling
  topLevel() { return Math.max(1, ...this.g.party.map(p => p.level)); }
  wildLevel(spc, x, z) {
    const reg = regAt(x, z); const top = this.topLevel();
    if (spc.rarity === 'l') return Math.round(clamp(top + 2, 45, 70));
    const base = reg === 'valley' ? clamp(8 + Math.max(0, 230 - z) * 0.02 + Math.max(0, -x - 150) * 0.02, 8, 20) : CHAPTERS.find(c => c.reg === reg).lv - 1;
    let lv = base + rr(0, 4) + ({ c: 0, u: 1, r: 2, e: 3 })[spc.rarity || 'c'];
    if (this.s.done) lv = Math.max(lv, top - rr(4, 8)); else if (reg === 'valley' && z < -150) lv = Math.max(lv, Math.min(top - 3, 44));
    if (this.x4 && !this.s.done && !this.s.free && reg === 'valley') lv = Math.min(lv, this.ch.lv + 4 + rr(0, 2) + (this.s.ch ? 6 : 0));
    // Let players train a Lv. 5 starter before they can replace it with a much stronger catch.
    if (!this.s.free && !this.s.done && this.s.ch === 0 && reg === 'valley') {
      const distance = Math.hypot(x - L.camp.x, z - L.camp.z);
      if (distance <= 85) return Math.round(rr(3,5));
      if (distance <= 140) return Math.round(rr(5,6));
      lv = Math.min(lv, 6 + (distance-140)/50 + rr(0, 1), top + 2);
    }
    if (!this.s.free && !this.s.done && this.g.training.mode !== 'casual' && this.s.ch < 3) {
      const ceiling = [10, 14, 18][this.s.ch];
      lv = Math.min(lv, top + 2, ceiling - rr(0, 2));
    }
    return Math.round(lv);
  }
  wildForm(id, lv) { return SPECIES[id].rarity !== 'l' && !SPECIES[id].water ? formAt(id, lv + 6) : id; }

  // ------------------------------------------------------------ story flow
  enterStep(resumed) {
    const s = this.s, t = this.x4 ? this.classic : this.step, g = this.g;
    for (const o of this.cores) { o.mesh.removeFromParent(); if (o.c?.alive && o.c.state !== 'battle' && o.c.mon.hp > 0) g.removeCreature(o.c); } this.cores = [];
    this.rival.off = true; this.rival.hide(); this.rival.state = 'idle';
    this.buildWalls(); this.tickT = 0;
    if (!t) { const p = SPOTS.prof.p; const q = this.freeNear(p[0] + 4, p[1] - 2); this.rival.off = false; this.rival.home.set(q[0], 0, q[1]); this.rival.place(q[0], q[1], Math.PI); this.saga.sync(); return; }
    if (!resumed) s.n = 0;
    if (this.x4 && this.saga.main()) { if (!s.seen[this.ch.id]) { s.seen[this.ch.id] = 1; const c = this.ch, i = s.ch; g.after(0.6, () => g.ui3.chapterCard(`Chapter ${i + 1}`, c.title, c.sub)); } this.saga.sync(); return; }
    if (!s.seen[this.ch.id]) { s.seen[this.ch.id] = 1; const c = this.ch, i = s.ch; g.after(resumed ? 1.0 : 0.6, () => g.ui3.chapterCard(`Chapter ${i + 1}`, c.title, c.sub)); }
    if (t.k === 'cores') { for (const id of t.guards) if (id) loadModel(this.guardForm(t, id)).catch(() => {}); for (const w of t.waves || []) for (const id of w) loadModel(this.guardForm(t, id)).catch(() => {}); t.spots.forEach((_, i) => { const id = this.ch.id + (t.tag || '') + '_' + i; if (s.cores[id] === 2) return; const [x, z] = SPOTS[id].p; const m = glowThing(t.mode === 'scout' ? 0x40c0ff : t.mode === 'rift' ? 0xc040ff : t.mode === 'rampage' ? 0xff8020 : 0xff2040, true); m.position.set(x, groundY(x, z) + 1.6, z); g.world.fxScene.add(m);
      if (!t.guards[i]) s.cores[id] = 1; if (t.mode === 'rampage') m.userData.core.visible = false;
      this.cores.push({ id, i, x, z, mesh: m, guard: t.guards[i] && sp(t.guards[i]), c: null, mode: t.mode, wave: 0 }); if (t.mode === 'rift') { if (s.cores[id] === 1) delete s.cores[id]; m.userData.core.visible = false; const r = m.userData.rift = riftMesh(); r.position.y = 2.2; m.add(r); m.userData.beam.position.y = 4; } });
      s.n = t.n - this.cores.length; if (!this.cores.length) return this.advance(); }
    if (t.k === 'rival') { const p = SPOTS[t.id].p; this.rival.off = false; this.rival.home.set(p[0], 0, p[1]); this.rival.place(p[0], p[1], 0); this.rival.cool = g.time + 2; }
    if (t.k === 'trainers' && (this.trainerCount(t) >= t.n || !this.pool(t).some(q => !s.beaten[q.id]))) return this.advance();
    if (t.k === 'boss') {
      if (s.bosses[t.id] || (t.id === 'rayquaza' ? g.bossDone : g.x.s.alphas[t.id])) { s.bosses[t.id] = 1; return this.advance(); }
      if (t.id === 'eternatus') this.spawnFinal();
      if (t.id === 'rayquaza' && !g.boss) g.spawnBoss();
    }
  }
  freeNear(x, z) { for (let r = 0; r < 24; r += 1) for (let i = 0; i < 12; i++) { const a = i * 0.5236, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (standable(px, pz, 1.2)) return [px, pz]; if (!r) break; } return [x, z]; }
  pool(t) { return TRAINERS.filter(q => t.ids ? t.ids.includes(q.id) : q.reg === this.ch.reg && q.at[0] !== 'asc'); }
  trainerCount(t) { return this.pool(t).filter(q => this.s.beaten[q.id]).length; }
  advance() {
    const s = this.s, g = this.g; if (s.done) return; const t = this.step, lv = this.ch.lv;
    this.log?.push({ ch: s.ch + 1, st: s.st, k: t.k, id: t.id, text: t.text, time: Math.round(g.playTime), lv: this.topLevel(), losses: s.losses });
    s.st++; s.n = 0; s.won = null;
    if (s.st >= this.ch.steps.length) { s.ch++; s.st = 0;
      if (s.ch === 1 && g.training.mode === 'classic') {
        g.training.unlocked = true;
        g.after(1, () => g.ui.toast('EXP Share earned! Your conscious party now shares EXP.', { kind: 'level' }));
      }
      if (s.ch >= CHAPTERS.length) { s.ch = CHAPTERS.length - 1; s.done = true; for (const r of REGION_ORDER) s.open[r] = 1; } }
    if (['wins', 'catch', 'trainers', 'cores', 'goto'].includes(t.k)) { g.audio.sfx('levelUp', { volume: 0.5 }); g.ui.toast(t.text, { kind: 'level', label: 'Objective Complete' }); g.giveExp({ quest: 'objective', level: lv + 2 }, null); }
    this.enterStep(false); g.save();
  }
  progress() { const t = this.step; if (!t?.n || t.n === 1) return ''; return ` (${Math.min(t.n, t.k === 'trainers' ? this.trainerCount(t) : this.s.n)}/${t.n})`; }
  objective() {
    const t = this.step; if (t?.x4) return this.saga.text(t);
    if (!t) return this.g.x.tracked() || 'Free roam: rematch guardians, fill the Pokédex, explore';
    let extra = ''; if (t.k === 'boss' && this.topLevel() < BOSS_LV[t.id] - 4) extra = ` (Lv. ${BOSS_LV[t.id] - 4}+ advised)`;
    return t.text + this.progress() + extra;
  }
  target() {
    const t = this.step, P = this.g.player.pos; if (!t) return null; if (t.x4) return this.saga.target(t);
    const near = l => l.reduce((b, o) => !b || dist(P, o.x, o.z) < dist(P, b.x, b.z) ? o : b, null);
    switch (t.k) {
      case 'talk': case 'duel': return this.byId[t.who].pos;
      case 'rival': return this.rival.pos;
      case 'goto': return { x: t.at[0], z: t.at[1] };
      case 'cores': { const o = near(this.cores); return o?.mode === 'rampage' && o.c ? o.c.pos : o; }
      case 'trainers': return near(this.pool(t).filter(q => !this.s.beaten[q.id]).map(q => this.byId[q.id].pos));
      case 'boss': return SPECIES[t.id].alpha ? SITES[SPECIES[t.id].alpha] : L.summit;
      case 'scene': return L.summit;
    }
    if (t.at) return { x: t.at[0], z: t.at[1] };
    const c = this.ch.steps[0]; return this.byId[c.who]?.home || null;
  }
  roaming() { const t = this.step; return t && (t.k === 'wins' || t.k === 'catch'); }

  // ------------------------------------------------------------ conversation
  lines(list) { if (this.x4) { list = this.saga.starterLines(list); } if (this.s?.nuz) list = list.map(l => typeof l === 'string' && l.includes('catch three wild Pokémon') ? 'Now, some practice. Head down into Sunmeadow Plains and train against wild Pokémon. Remember, only the first Pokémon you meet in each area can join you.' : l); return list.map(l => { const o = typeof l === 'string' ? { text: l } : { ...l }; if (o.face) o.face = faceOf(o.face); else if (o.who) o.face = ''; if (o.act) o.choices = o.choices.map(c => ({ ...c, fn: () => this.act(o.act, c.v) })); return o; }); }
  act(a, v) { if (a === 'starter' && v === 'more') { this.moreStarters = true; return; } if (a === 'starter' && !this.s.starter) { const g = this.g; this.s.starter = v; const m = makeMon(v, 5); m.starter = true; g.addMon(m); loadModel(v); g.audio.cry(v); g.audio.jingle('item'); g.after(1, () => g.ui.toast(`${m.name} joined your team!`, { icon: SPECIES[v].icon, kind: 'catch' })); } }
  async run(fn) { if (this.busy) return; this.busy = true; const gen = this.gen; try { await fn(); } catch (e) { console.error(e); } finally { if (gen === this.gen) { this.busy = false; this.endTalk(); } } }
  say(list, n) { return this.g.ui3.talk(this.lines(list), n ? { name: n.name, face: faceOf(n.def.model) } : {}); }
  ask(text, yes, no, n, pre = []) { return this.say([...pre, { text, choices: [{ t: yes, v: 1 }, { t: no, v: 0, cancel: 1 }] }], n); }
  delay(t) { return new Promise(r => this.g.after(this.g.ui3.fast ? 0.05 : t, r)); }
  beginTalk(n) {
    const g = this.g, P = g.player; if (P.mount) P.dismount(true); g.keys = {}; P.crouch = false; this.talking = n; n.state = 'talk'; n.goal = null; n.actor?.stopOnce();
    let dx = P.pos.x - n.pos.x, dz = P.pos.z - n.pos.z, d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    if (d < 1.8 || d > 3.2) { const x = n.pos.x + dx * 2.4, z = n.pos.z + dz * 2.4; if (!nearCollider(x, z, 0.4) && Math.abs(getHeight(x, z) - n.pos.y) < 1.5) P.place(x, z); }
    P.yaw = Math.atan2(-dx, -dz); n.yaw = Math.atan2(dx, dz); n.sync(); g.talkFace = P.yaw;
    const mx = (P.pos.x + n.pos.x) / 2, mz = (P.pos.z + n.pos.z) / 2, my = (P.pos.y + n.pos.y) / 2;
    const camAt = sd => V(mx - dz * 3.0 * sd + dx * 2.6, my + 1.7, mz + dx * 3.0 * sd + dz * 2.6);
    let cp = camAt(1), bs = 1e9; for (const sd of [1, -1]) { const c = camAt(sd); const sc = (nearCollider(c.x, c.z, 0.8) ? 10 : 0) + Math.max(0, getHeight(c.x, c.z) - my) * 3 + (sd < 0 ? 0.1 : 0); if (sc < bs) { bs = sc; cp = c; } } cp.y = Math.max(cp.y, getHeight(cp.x, cp.z) + 1.4);
    g.cam.override = { pos: cp, look: V(lerp(mx, n.pos.x, 0.6) , n.pos.y + (n.h || 1.6) * 0.42, lerp(mz, n.pos.z, 0.6)), fov: 42, k: 5 };
  }
  endTalk() { const g = this.g, n = this.talking; g.talkFace = null; if (!n) return; if (n.state === 'talk') n.state = 'idle'; n.t = 3; this.talking = null; if (!g.cine) g.cam.override = null; }
  stageLine(def) { const l = def.lines; if (l.length === 1) return l[0]; return l[this.s.done ? 3 : this.s.ch >= 6 ? 2 : this.s.ch >= 3 ? 1 : 0]; }

  talkTo(n) {
    return this.run(async () => {
      const g = this.g, s = this.s, d = n.def, t = this.step; this.beginTalk(n); g.audio.sfx('uiSelect'); this.event('talk');
      if (d.role === 'x4') return this.saga.talk(n);
      if (t?.k === 'talk' && t.who === n.id) { if (this.x4 && t.say.some(l => l.act === 'starter')) { const i = t.say.findIndex(l => l.act === 'starter'); await this.say(t.say.slice(0, i + 1), n); if (this.moreStarters) { this.moreStarters = false; await this.saga.pickStarter(); } await this.say(t.say.slice(i + 1), n); } else await this.say(t.say, n); this.give(t.give); this.advance(); return; }
      if (t?.k === 'duel' && t.who === n.id) { if (await this.ask('Are you ready?', 'I’m ready!', 'Not yet', n, t.say)) await this.startTrainer(n, this.team(t.team, t.lv), { step: t }); return; }
      switch (d.role) {
        case 'trainer': return this.talkTrainer(n);
        case 'rival': if (t?.k === 'rival') return this.rivalFight(t);
          if (await this.ask('Champion! Up for a friendly rematch? My team’s stronger than ever.', 'Let’s battle!', 'Maybe later', n)) await this.startTrainer(n, this.rivalTeam('r4', clamp(this.topLevel(), 50, 80)), { rival: true, rematch: true }); return;
        case 'nurse': if (await this.ask(d.lines[0] + ' Shall I restore your Pokémon to full health?', 'Yes, please', 'No, thanks', n)) { this.heal(n); await this.say(['There! Your Pokémon are fighting fit. Take care out there!'], n); } return;
        case 'shop': if (await this.ask(d.lines[0] + ' What can I get you?', 'Browse wares', 'Just looking', n)) await this.openShop(n); return;
      }
      if (d.role === 'prof') { if (await this.ask(this.stageLine(d), 'What should I do next?', 'Goodbye', n)) await this.say([s.done ? `You’ve caught ${g.caughtCount} species and beaten ${Object.keys(s.beaten).length} trainers. The guardians welcome rematches at their lairs.` : `Your next step: ${this.objective()}. Check the map any time with {M}.`], n); return; }
      if (d.quest && this.sideState(d.quest) !== 'done') return this.talkQuest(n);
      const line = this.stageLine(d), re = this.x4 && this.saga.react(n);
      await this.say([...(g.world.sky.isNight ? [d.night || 'Bit late to be wandering about, isn’t it?', line] : [line]), ...(re ? [re] : [])], n);
    });
  }
  heal(n) { const g = this.g; g.healAll(); g.inv.poke = Math.max(g.inv.poke || 0, 5); g.audio.sfx('heal'); healFx(g.vfx, g.player.pos); if (n?.def.at) this.s.rest = n.def.at; this.event('heal'); g.save(); }
  openShop(n) { const nx = STOCK.filter(s => s[2] > this.tier && (!s[3] || this.g.x4on)).sort((a, b) => a[2] - b[2])[0]; return this.g.ui3.shop({ title: n ? n.name + '’s Shop' : 'Shop', note: nx ? `New stock arrives in Chapter ${nx[2] + 1}.` : 'Every item is in stock!', cash: () => this.s.cash, stock: () => this.stock(), goods: () => this.goods(), buy: k => this.buy(k), sell: k => this.sell(k) }); }
  async talkQuest(n) {
    const id = n.def.quest, Q = this.side(id), st = this.sideState(id), g = this.g;
    if (st === 'new') { if (await this.ask(`${Q.name}: ${Q.desc}. Reward ${money(Q.cash)}.`, 'I’ll do it!', 'Not now', n, [this.stageLine(n.def), ...Q.ask])) { this.s.q[id] = { base: Q.kind === 'ev' ? this.s.ev[Q.ev] || 0 : 0 }; g.audio.sfx('levelUp'); g.ui.toast(Q.name, { kind: 'level', label: 'New Quest' }); g.save(); } return; }
    if (st === 'active') return this.say([`${Q.desc}. You’re at ${Math.min(Q.goal, this.sideVal(id))} of ${Q.goal}. Keep it up!`], n);
    await this.say([Q.done], n); if (Q.kind === 'item') g.inv[Q.item] -= Q.goal; this.s.q[id].done = 1; g.audio.jingle('item'); this.give({ cash: Q.cash, items: Q.items }); g.giveExp({ quest: 'side', level: this.ch.lv }, null); this.event('side'); g.save();
  }

  // ------------------------------------------------------------ trainers
  get itemCd() { return TUNE.itemCd; }
  team(ids, lv) {
    const D = this.diff;
    if (D.lv || D.team) { lv = Math.max(5, lv + D.lv); ids = ids.slice();
      if (D.team < 0 && ids.length > 1) ids.splice(0, Math.min(ids.length - 1, -D.team));
      if (D.team > 0) { const pool = (RESERVES[this.ch.reg] || RESERVES.valley).filter(id => SPECIES[id] && !ids.includes(id)); let h = [...ids.join('')].reduce((a, c) => a + c.charCodeAt(0), 0);
        const n = Math.min(D.team, 6 - ids.length, this.tier === 0 ? 1 : 9); for (let i = 0; i < n && pool.length; i++) ids.unshift(pool.splice((h + i * 3) % pool.length, 1)[0]); } }
    return ids.map((id, i) => { const l = lv + (i === ids.length - 1 ? 1 : 0) - (i === 0 && ids.length > 2 ? 1 : 0); return makeMon(formAt(sp(id), l), l); }); }
  rivalTeam(id, lv) { if (this.x4) return this.saga.kaiTeam(id, lv); const R = RIVAL_FIGHTS[id]; const ids = R.team.map(k => k === 'star' ? COUNTER[this.s.starter] || 'charizard' : k); ids.push(ids.shift()); return this.team(ids, lv || R.lv); }
  canRematch(id) { const b = this.s.beaten[id]; return !!b && (this.s.done || this.s.free ? this.g.playTime - b.t > 300 : this.s.ch > b.ch); }
  async talkTrainer(n) {
    const d = n.def;
    if (!this.s.beaten[d.id]) { await this.say([d.hi], n); return this.startTrainer(n, this.team(d.team, d.lv)); }
    if (!this.canRematch(d.id)) return this.say([d.after, this.s.done ? 'Give us a few minutes before the next rematch.' : 'Come find me later in your journey for a rematch!'], n);
    if (await this.ask('We’ve been training hard. Up for a rematch?', 'Rematch!', 'Not today', n, [d.after])) await this.startTrainer(n, this.team(d.team, clamp(this.topLevel(), d.lv + 3, 80)), { rematch: true });
  }
  async rivalFight(t) { await this.say(t.say, this.rival); await this.startTrainer(this.rival, this.rivalTeam(t.id), { rival: true, step: t }); }
  async startTrainer(n, team, o = {}) {
    const g = this.g, gen = this.gen; if (!g.canFight()) { await this.say(['Your Pokémon look worn out. Go rest up first!'], n); n.cool = g.time + 15; return; }
    await Promise.all(team.map(m => loadModel(m.id))); if (gen !== this.gen) return;
    this.endTalk(); const P = g.player; if (P.mount) P.dismount(true);
    let dx = n.pos.x - P.pos.x, dz = n.pos.z - P.pos.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    // find open ground for the bout
    let best = null, bs = -1e9;
    for (let i = 0; i < 16; i++) { const a = Math.atan2(dx, dz) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.39, ux = Math.sin(a), uz = Math.cos(a); let sc = -Math.ceil(i / 2) * 0.6;
      for (let r = 3; r <= 13; r += 2.5) { const x = P.pos.x + ux * r, z = P.pos.z + uz * r; if (!standable(x, z, 1)) sc -= 6; if (nearCollider(x, z, 3)) sc -= 3; sc -= Math.abs(getHeight(x, z) - P.pos.y) * 1.5; if (this.locked(x, z)) sc -= 20; }
      // keep trees out of the battle camera's line of sight
      const cy = Math.atan2(-ux, -uz) + 0.38, kx = P.pos.x + Math.sin(cy) * 8 + Math.cos(cy) * 1.9, kz = P.pos.z + Math.cos(cy) * 8 - Math.sin(cy) * 1.9;
      for (let f = 0; f < 0.9; f += 0.15) if (nearCollider(lerp(kx, P.pos.x + ux * 9, f), lerp(kz, P.pos.z + uz * 9, f), 3.2)) sc -= 4;
      sc -= Math.max(0, getHeight(kx, kz) - P.pos.y - 2) * 2;
      for (const o of [-5, 5]) for (const r of [5, 9]) if (nearCollider(P.pos.x + ux * r - uz * o, P.pos.z + uz * r + ux * o, 2.5)) sc -= 3;
      if (sc > bs) { bs = sc; best = [ux, uz]; } }
    [dx, dz] = best;
    for (const c of [...g.creatures]) if (!c.sp.boss && !c.alpha && !c.guard && c.distTo(P.pos) < 45) g.removeCreature(c);
    const T = this.fight = { name: n.name, npc: n, team, ...o, maxSwitch: (o.rival ? 2 : 1) + this.diff.smart, pots: this.diff.pots + (this.diff.smart > 1 && (o.rival || o.boss) ? 1 : 0), onSend: () => n.anim('throw', { dur: 0.9 }) };
    const c = new Creature(g, team[0].id, team[0], P.pos.x + dx * 9, P.pos.z + dz * 9); c.trainer = T; c.noCatch = true; const early = this.tier === 0 ? 0.75 : this.tier === 1 && o.rival ? 0.85 : 1, tough = TUNE.trainerHp * (o.rival ? TUNE.rivalHp : o.step ? TUNE.duelHp : o.hp || 1) * early * (this.diff.share || 1);
    c.tune = { out: TUNE.trainerOut * (o.rival ? TUNE.rivalOut : o.out || 1) * (this.tier === 0 ? 0.85 : 1), hit: TUNE.allyOut * 0.8 / tough, pace: o.rival ? 0.85 : 1 }; c.yaw = Math.atan2(-dx, -dz); c.sync(0); g.creatures.push(c);
    n.state = 'fight'; n.goal = [P.pos.x + dx * 14 - dz * 2.5, P.pos.z + dz * 14 + dx * 2.5]; T.onSend(); sendOutFx(g.vfx, c.pos, 1.2);
    g.startBattle(c);
  }
  onFoeDown(b) {
    const e = b.enemy, g = this.g, T = e.trainer; if (!T) return false;
    g.battlesWon++; this.trainerKO(e); g.ally?.once('cheer');
    const n = T.npc, lv = Math.max(...T.team.map(m => m.level)), prize = Math.round(lv * (T.rival ? 60 : 22) * (T.prize || 1) * (n.def.x4 ? 0.4 : 1) * (T.rematch ? 0.6 : 1) / 10) * 10;
    if (n.def.role === 'trainer') this.s.beaten[n.id] = { ch: this.s.ch, t: g.playTime, n: (this.s.beaten[n.id]?.n || 0) + 1 };
    if (T.x4?.key && this.saga.runs.has(T.x4.key)) this.saga.s.pend = T.x4.key;
    if (T.step) this.s.won = T.step.id || 'duel'; // remembered in case the game is saved before the farewell ends
    this.earn(prize, true); this.event(T.rival ? 'rival' : 'trainer'); if (T.step && !T.rival) this.earn(prize, true);
    g.endBattle('win'); g.audio.jingle('trainerWin'); g.musicHold = 5; g.removeCreature(e); this.fight = null; n.state = 'idle'; n.goal = null;
    g.ui.toast(`You defeated ${T.name} and got ${money(prize)}!`, { kind: 'level', label: 'Victory' });
    this.run(async () => {
      if (T.x4) { await this.delay(1.0); n.anim('lose', { dur: 1.5 }); await this.saga.won(T); g.save(); return; }
      await this.delay(1.0); n.anim('lose', { dur: 1.5 });
      await this.say(T.step ? T.step.win : T.rival ? ['Good battle! You never let up, do you?'] : [n.def.lose], n);
      if (T.step && this.step === T.step) { this.give(T.step.give); this.advance(); }
      else if (this.step?.k === 'trainers' && this.trainerCount(this.step) >= this.step.n) this.advance();
      g.save();
    });
    return true;
  }
  onBattleEnd(b, why) {
    const e = b.enemy; if (!this.on || !e.trainer || why === 'win') return;
    const n = e.trainer.npc; this.g.removeCreature(e); n.state = 'idle'; n.cool = this.g.time + 12; n.place(n.home.x, n.home.z, n.homeYaw); this.fight = null; if (e.trainer.x4) this.saga.lost(e.trainer);
  }
  onDefeat() { if (!this.on) return; this.s.losses++; if (this.lastKey && this.diff.relief) (this.s.tries ||= {})[this.lastKey] = (this.s.tries[this.lastKey] || 0) + 1; const lost = Math.min(2000, Math.floor(this.s.cash * 0.05)); this.s.cash -= lost; }
  restPoint() { if (!this.on || !this.s) return null; let at = this.s.rest;
    if (!at) { const P = this.g.player.pos; let bd = dist(P, L.camp.x, L.camp.z); for (const n of this.npcs) if (n.def.role === 'nurse' && n.def.at !== 'base' && (this.g.x.s.found[n.def.at] || this.s.found?.[n.def.at]) && this.isOpen(PLACES[n.def.at].reg)) { const d = dist(P, n.home.x, n.home.z); if (d < bd) { bd = d; at = n.def.at; } } }
    if (!at) return null; if (at === 'base') return [L.camp.x + 2, L.camp.z - 8]; const n = this.npcs.find(n => n.def.at === at && n.def.role === 'nurse'); return n ? this.freeNear(n.home.x + Math.sin(n.homeYaw) * 2.5, n.home.z + Math.cos(n.homeYaw) * 2.5) : null; }

  // ------------------------------------------------------------ guardians & bosses
  guardDown(c) { const o = this.cores.find(o => o.id === c.guard); if (!o) return;
    if (o.mode === 'rift') { const W = this.step.waves[o.i]; o.c = null; o.wave++;
      if (o.wave < W.length) { o.guard = sp(W[o.wave]); o.told = 0; o.next = this.g.time + 2.5; this.g.ui.toast(`Another Pokémon stirs inside the rift! (${o.wave}/${W.length})`, { kind: 'warn' }); return; }
      this.s.cores[o.id] = 2; this.g.vfx.burst(o.mesh.position, 'mystic', 60, { speed: 12, spr: SPR.star, stretch: 0, size: 0.7, life: 1.2 }); this.g.vfx.shockwave(o.mesh.position, 1); o.mesh.removeFromParent(); this.cores.splice(this.cores.indexOf(o), 1);
      this.s.n = this.step.n - this.cores.length; this.earn(800, true); this.g.audio.sfx('caught'); this.g.ui.toast(`Rift sealed (${this.s.n}/${this.step.n})`, { kind: 'level', label: 'Rift Sealed' }); if (!this.cores.length) this.advance(); else this.g.save(); return; }
    this.s.cores[o.id] = 1; o.c = null;
    if (o.mode === 'rampage') { this.s.cores[o.id] = 2; o.mesh.removeFromParent(); this.cores.splice(this.cores.indexOf(o), 1); this.earn(1500); this.g.giveExp({ quest: 'rampage', level: c.mon.level }, null); this.advance(); return; }
    this.g.ui.toast(o.mode ? 'The way is clear. Take a closer look!' : 'The guardian is calmed. Collect the Storm Core!', { icon: o.mode ? undefined : GOODS.core.icon, kind: 'info' }); }
  guardForm(t, id) { return t.mode === 'rampage' ? sp(id) : formAt(sp(id), this.ch.lv + 10); }
  spawnGuard(o) {
    const big = o.mode === 'rampage', lv = this.ch.lv + (big ? 3 : 2), id = this.guardForm(this.step, o.guard); if (!modelReady(id)) { loadModel(id).catch(() => { if (this.cores.includes(o)) this.guardDown({ guard: o.id, mon: { level: lv } }); }); return; }
    const [x, z] = this.freeNear(o.x + 4, o.z + 3); const c = this.g.x.make(id, x, z, { level: lv, shiny: false, ground: true, scale: big ? clamp(3.4 / Math.max(1, MODELS[id].size.y * SPECIES[id].scale), 1.3, 2.2) : 1.25 });
    c.guard = o.id; c.tune = big ? { out: TUNE.wildOut * 1.3, hit: TUNE.allyOut / TUNE.rampHp, pace: 0.85 } : { out: TUNE.wildOut * 1.15, hit: TUNE.allyOut / (o.mode === 'rift' ? TUNE.riftHp : TUNE.guardHp) }; c.aura = 'red'; c.actor.setGlow(0xff2040, 0.8);
    c.sp = { ...c.sp, temper: 'bold', behavior: 'guard' }; c.captureScale = big ? 0.35 : 0.6; o.c = c;
  }
  tuneFoe(c) {
    if (c.sp.boss || c.alpha) { const k = !this.on ? 1.3 : 1; c.tune = c.id === 'rayquaza' ? { in: TUNE.rayIn * k, out: TUNE.rayOut } : c.id === 'eternatus' ? { in: TUNE.finalIn * k, out: TUNE.finalOut } : { in: TUNE.bossIn * k / (BOSS_K[c.id]?.[0] || 1), out: TUNE.bossOut * (BOSS_K[c.id]?.[1] || 1) }; if (this.on) c.tune.out *= profiles[this.g.training.mode].boss; }
    else if (this.on && !c.tune) c.tune = c.legend ? { out: 0.85 } : { out: TUNE.wildOut, hit: TUNE.allyOut };
    if (this.x4) this.saga.tune(c);
  }
  bossLevel(id) { if (!this.on || !this.s) return null; const b = BOSS_LV[id], o = this.diff.lv; return this.s.done ? clamp(this.topLevel() + 2 + o, b, 80) : b + o; }
  spawnFinal() {
    const X = this.g.x; this.finalA = X.alphas.find(a => a.id === 'eternatus'); if (this.finalA) return this.finalA;
    const e = ascentPath[ascentPath.length - 1];
    this.finalA = { ...FINAL, x: L.summit.x, z: L.summit.z, y: L.summit.y + 0.06, r: 32, trig: 26, c: null, entry: Math.atan2(e[0] - L.summit.x, e[1] - L.summit.z) }; X.alphas.push(this.finalA); loadModel('eternatus'); return this.finalA;
  }
  // Returns the Pokémon awarded, or null for a rematch.
  onBoss(id, mon, battle) {
    if (this.x4 && this.saga.lastBoss) return this.saga.onBoss(id, mon, battle);
    const g = this.g, s = this.s, again = !!s.bosses[id] && !!g.dex[id]?.caught; s.bosses[id] = 1; this.event('boss');
    g.giveExp({ species: id, level: battle?.enemy.mon.level ?? this.bossLevel(id), participants: battle?.participants.get(battle.enemy.mon) }, null);
    if (again) { this.earn(5000, true); g.x.give('candy', 2); g.ui.toast(`Rematch won! ${money(5000)} and 2 × Rare Candy`, { kind: 'level', label: 'Reward', icon: GOODS.candy.icon }); } else this.earn(2000 + BOSS_LV[id] * 60);
    if (this.step?.k === 'boss' && this.step.id === id) this.advance();
    if (s.done) this.spawnRematches();
    g.healAll(); return again ? null : mon;
  }
  spawnRematches() {
    const g = this.g, X = g.x;
    for (const id in ALPHAS) if (!X.alphas.some(a => a.id === id)) { const S = SITES[SPECIES[id].alpha]; X.alphas.push({ id, x: S.x, z: S.z, y: getHeight(S.x, S.z), r: 16, c: null, entry: X.lm.entryAngle(S), ...ALPHAS[id] }); }
    this.spawnFinal(); for (const a of X.alphas) { if (a.x4) continue; a.rematch = true; a.cool = g.time + 20; }
  }
  rematchTarget() { // postgame bosses wait to be challenged
    if (!this.s?.done) return null; const P = this.g.player.pos;
    for (const A of this.g.x.alphas) if (A.rematch && A.c?.state === 'perch' && dist(P, A.x, A.z) < (A.trig || 15) && Math.abs(P.y - A.y) < 6) return A;
    return null;
  }

  // ------------------------------------------------------------ cutscenes
  dropCut() { this.cut?.remove(); this.cut = null; for (const c of this.cutList || []) c.remove(); this.cutList = null; }
  cutscene(dur, update, keep) {
    const g = this.g, C = {}; g.ui.clearTransient(); g.resetHud(); g.ui.showHud(false); g.ui.setLetterbox(true);
    return new Promise(res => { const end = () => { g.ui.caption(null); if (!keep) { this.dropCut(); g.cam.override = null; g.ui.setLetterbox(false); g.ui.showHud(true); g.snapCam = true; } res(); };
      if (g.ui3.fast && !this.watch) { update(0.1, 0.1, C); update(dur - 0.1, 0.1, C); return end(); }
      g.ui3.skipHint(true); g.ui3.onAnyKey = code => { if ((code === 'Escape' || code === 'Enter' || code === 'KeyB') && g.cine && g.cine.t > 1) { g.cine.t = dur; return true; } return false; };
      g.cine = { t: 0, dur, update: (t, dt) => update(t, dt, C), end: () => { g.ui3.onAnyKey = null; g.ui3.skipHint(false); end(); } }; });
  }
  actor(id, h, x, z) { const c = new Creature(this.g, id, makeMon(id, 50), x, z, h / (MODELS[id].size.y * SPECIES[id].scale)); c.actor.blob.visible = false; return c; }
  // Establishing shot for a brand new game.
  intro() {
    const g = this.g, P = g.player.pos.clone(), S = L.summit;
    return this.run(async () => {
      await this.cutscene(9, (tt, dt, C) => {
        const k = tt < 4.5 ? 0 : 1, cut = C.k !== k; C.k = k;
        if (!C.a) { C.a = 1; C.star = glowThing(0xff1838, false); C.star.scale.setScalar(22); C.star.position.set(S.x - 20, S.y + 95, S.z - 60); g.world.fxScene.add(C.star); this.introStar = C.star; g.ui.caption('Three nights ago', 'A crimson star fell behind Skyreach Summit'); }
        if (k && !C.b) { C.b = 1; C.star.removeFromParent(); g.ui.caption('Base Camp', 'Your journey begins here'); }
        if (!k) { const u = tt / 4.5; C.star.rotation.y += dt; if (rand() < dt * 6) g.vfx.glow(C.star.position, 'red', 90, 0.6, 2); g.cam.override = { pos: V(S.x + 150 - u * 40, S.y + 40 - u * 10, S.z + 230 - u * 50), look: V(S.x, S.y + 40, S.z), fov: 55, cut, k: 8 };
          if (Math.random() < dt * 2.5) { const x = S.x + rr(-40, 40), z = S.z + rr(-40, 40); g.vfx.lightning(V(x, S.y + 160, z), V(x + rr(-15, 15), S.y + 5, z), { pk: 'red', width: 3, dur: 0.35, n: 2 }); } }
        else { const u = easeInOut((tt - 4.5) / 4.5); g.cam.override = { pos: V(P.x + lerp(30, 0.5, u), P.y + lerp(28, 2.3, u), P.z + lerp(40, 5.2, u)), look: V(P.x, P.y + lerp(6, 1.6, u), P.z - lerp(20, 10, u)), fov: 55, cut, k: 8 }; }
      });
      this.introStar?.removeFromParent(); this.introStar = null;
      g.ui3.chapterCard('Chapter 1', this.ch.title, this.ch.sub);
    });
  }
  scene(t) {
    const g = this.g, P = g.player, S = L.summit;
    return this.run(async () => {
      if (t.id === 'awaken') {
        await this.delay(5); await loadModel('eternatus'); if (P.mount) P.dismount(true);
        if (dist(P.pos, S.x, S.z) > 70) { const e = ascentPath[ascentPath.length - 1]; await g.x.warp(e[0], e[1], Math.atan2(e[0] - S.x, e[1] - S.z)); }
        await this.cutscene(7.5, (tt, dt, C) => {
          if (!C.a) { C.a = 1; g.bossMoodTarget = 1; this.music = 'final'; g.audio.music('final', { fade: 2 }); g.audio.sfx('explosion'); g.ui.caption('The Darkest Night', 'Something ancient rises beneath the summit'); this.cut = this.actor('eternatus', FINAL.size, S.x, S.z); this.cut.actor.setGlow(0xff2050, 1); this.cut.yaw = Math.atan2(P.pos.x - S.x, P.pos.z - S.z); }
          const c = this.cut; c.alt = lerp(70, 6, easeOut(tt / 5)); c.sync(dt); c.actor.update(dt); g.shake(0.2);
          if (Math.random() < dt * 5) { g.world.sky.flash = 1.5; const x = S.x + rr(-35, 35), z = S.z + rr(-35, 35); g.vfx.lightning(V(x, S.y + 90, z), V(x + rr(-8, 8), S.y, z), { pk: 'red', width: 1.5, dur: 0.3, n: 2 }); }
          if (tt > 4 && !C.b) { C.b = 1; c.once('roar', { dur: 2.5 }); g.audio.sfx('bossRoar'); g.audio.cry('eternatus', { rate: 0.8 }); g.vfx.shockwave(c.center, 1.5); g.ui.caption(null); }
          const a = c.yaw + 0.6 - tt * 0.07; g.cam.override = { pos: V(S.x + Math.sin(a) * 46, S.y + 5 + tt, S.z + Math.cos(a) * 46), look: V(S.x, c.pos.y + 7, S.z), fov: 60, k: 8 };
        });
        g.bossMoodTarget = 0.4; await this.say(t.say); this.music = null; this.give(t.give);
        const a = Math.atan2(P.pos.x - S.x, P.pos.z - S.z); if (dist(P.pos, S.x, S.z) < 32) { P.place(S.x + Math.sin(a) * 36, S.z + Math.cos(a) * 36, a + Math.PI); g.cam.yaw = a; g.snapCam = true; }
        this.advance(); g.ui.toast('Step toward the center of the summit to face Eternatus', { kind: 'warn', icon: SPECIES.eternatus.icon });
        return;
      }
      await this.delay(4.5);
      const ids = ['zygarde', 'mewtwo', 'giratina', 'articuno', 'groudon', 'rayquaza']; await Promise.all(ids.map(loadModel));
      const E4 = this.x4 ? this.saga.endingDef() : null, glow = E4?.glow || 'gold';
      g.recall(true); P.clearMount(); P.place(S.x, S.z, 0); g.bossMoodTarget = E4?.glow === 'red' ? 0.8 : 0; const sky = g.world.sky; sky.time = E4 ? E4.sky : 17.2; sky.setWeather('clear', true); sky.envT = -99; this.music = 'credits'; g.audio.music('credits', { fade: 2 });
      const ring = this.cutList = ids.map((id, i) => { const a = i / 6 * 6.283 + 0.52; const c = this.actor(id, id === 'rayquaza' ? 11 : 6.5, S.x + Math.sin(a) * 22, S.z + Math.cos(a) * 22); c.yaw = a + Math.PI; c.alt = id === 'articuno' || id === 'giratina' ? 2.5 : 0; c.sync(0); return c; });
      if (glow === 'red') for (const c of ring) c.actor.setGlow(0xff2040, 0.9);
      const caps = E4 ? E4.caps : [[0.3, 'The crimson storm breaks apart', ''], [5, 'The six guardians gather', 'Their long vigil is finally over'], [10.5, 'Clear skies over Skyreach', 'Thanks to one trainer and their Pokémon']];
      let shot = -1;
      await this.cutscene(16, (tt, dt, C) => {
        caps.forEach(([at, a, b], i) => { if (tt >= at && (C.i ?? -1) < i) { C.i = i; g.ui.caption(a, b); } });
        ring.forEach((c, i) => { c.actor.update(dt); if (tt > 5.3 + i * 1.7 && !c.bowed) { c.bowed = 1; c.once('roar', { dur: 2 }); g.vfx.ringFx(V(c.pos.x, S.y + 0.2, c.pos.z), glow, 14, 1.2, 2); g.vfx.burst(c.center, glow, 40, { speed: 9, spr: SPR.star, stretch: 0, size: 0.7, life: 1.2 }); g.audio.cry(c.id, { volume: 0.4 }); } });
        const k = tt < 5 ? 0 : tt < 10.5 ? 1 : 2, cut = k !== shot; shot = k; let pos, look;
        if (k === 0) { const a = 0.4 + tt * 0.08; pos = V(S.x + Math.sin(a) * 75, S.y + 45 - tt * 4, S.z + Math.cos(a) * 75); look = V(S.x, S.y + 4, S.z); }
        else if (k === 1) { const a = 0.52 + 0.25 + (tt - 5) * 0.6; pos = V(S.x + Math.sin(a) * 3, S.y + 6.5, S.z + Math.cos(a) * 3); look = V(S.x + Math.sin(a) * 22, S.y + 2.2, S.z + Math.cos(a) * 22); }
        else { const u = tt - 10.5; if (cut) { P.gesture('cheer', 2.5); g.vfx.burst(V(S.x, S.y + 3, S.z), glow, 80, { speed: 14, spr: SPR.star, stretch: 0, size: 0.8, life: 1.5 }); } pos = V(S.x + 1.5, S.y + 1.6 + u * 1.6, S.z + 4.5 + u * 2.5); look = V(S.x, S.y + 1.3 + u * 0.8, S.z); }
        g.cam.override = { pos, look, fov: 58, cut, k: 6 };
      }, true);
      this.creditsOn = 'hold';
      if (E4) await this.saga.say(E4.say); else await this.say([{ who: RIVAL, face: 'rival', text: 'You did it! You actually did it! I knew you would. Mostly.' }, { who: PROF, face: 'prof', text: '(Radio) Eternatus is calm and the guardians stand watch once more. All of Skyreach owes you its thanks.' }, { who: PROF, face: 'prof', text: 'From this day forward, you are the Champion of Skyreach!' }]);
      this.advance(); g.inv.master = (g.inv.master || 0) + 1; g.save();
      const mins = Math.round(g.playTime / 60); g.ui.setLetterbox(false); this.creditsOn = true;
      if (E4) await this.saga.endingCard();
      await g.ui3.credits(CREDITS, { team: g.party.map(m => ({ name: m.name, level: m.level, art: m.shiny && !SPECIES[m.id].base ? `assets/img/shiny/${m.id}.webp` : SPECIES[m.id].art })), line: `${g.caughtCount} species caught · ${Object.keys(this.s.beaten).length} trainers defeated · ${Math.floor(mins / 60)}h ${mins % 60}m played` });
      await g.ui.fade(1, g.ui3.fast ? 0 : 500); this.creditsOn = false; g.bossMoodTarget = 0; this.dropCut(); this.music = null; g.cam.override = null;
      this.spawnRematches(); sky.time = 10; await g.x.warp(L.camp.x + 2, L.camp.z - 8, 0); this.safe = [P.pos.x, P.pos.z]; g.ui.showHud(true); g.ui.fade(0, 600); g.lockPointer(); g.save();
      this.saga.sync();
      g.ui3.chapterCard('Postgame', E4 ? E4.name : 'Champion of Skyreach', E4 ? 'You received a Master Ball · A new story is about to begin' : 'Rematch the guardians and explore freely · You received a Master Ball');
    });
  }

  // ------------------------------------------------------------ per frame
  present(n) {
    if (n.off) return false; const w = n.def.when; if (!w) return true;
    if (this.step?.who === n.id || (n.def.quest && ['ready', 'active'].includes(this.sideState(n.def.quest)))) return true;
    return (w === 'n') === this.g.world.sky.isNight;
  }
  interactable() {
    const g = this.g, P = g.player; if (!this.on || !this.s || g.battle || P.mountFly || P.mountWater || this.busy) return null; let best = null, bd = P.mount ? 4 : 3.3;
    for (const n of this.npcs) { if (!n.actor || n.state !== 'idle' || (n.def.role === 'x4' && !this.saga.canTalk(n))) continue; const d = dist(P.pos, n.pos.x, n.pos.z) - (this.step?.who === n.id ? 0.8 : 0); if (d < bd && Math.abs(P.pos.y - n.pos.y) < 3) { bd = d; best = n; } }
    if (best?.def.role === 'x4') return { npc: best, label: this.saga.label(best), fn: () => this.talkTo(best) };
    if (best) return { npc: best, label: (best.def.role === 'trainer' && !this.s.beaten[best.id] ? 'Challenge ' : 'Talk to ') + best.name, fn: () => this.talkTo(best) };
    if (this.x4) { const it = this.saga.interact(); if (it) return it; }
    if (P.mount) return null;
    const A = this.rematchTarget(); if (A) return { label: A.final ? 'Challenge a guardian' : `Rematch ${SPECIES[A.id].name}`, fn: () => this.challenge(A) };
    for (const f of this.items) if (f.mesh && Math.abs(f.x - P.pos.x) < 3 && dist(P.pos, f.x, f.z) < 3 && this.ripe(f)) return { label: 'Gather ' + itemName(f.k), fn: () => this.gather(f) };
    return null;
  }
  challenge(A) {
    const g = this.g; if (!A.final) return g.x.startAlpha(A);
    this.run(async () => { const v = await g.ui3.list({ title: 'Challenge a guardian', items: ['rayquaza', 'eternatus'].map(id => ({ t: SPECIES[id].name, sub: `Lv. ${this.bossLevel(id)} rematch`, icon: SPECIES[id].icon, v: id })) });
      if (v === 'rayquaza') { await loadModel('rayquaza'); g.x.drop(A); A.cool = g.time + 30; A.hideT = true; if (!g.boss) g.spawnBoss(); g.startBoss(); } else if (v) { if (g.boss) { g.removeCreature(g.boss); g.boss = null; } g.x.startAlpha(A); } });
  }
  update(dt) {
    if (!this.on || !this.s || !this.safe) return; const g = this.g, P = g.player, cam = g.world.camera.position;
    if (this.creditsOn) { for (const c of this.cutList || []) c.actor.update(dt); if (this.creditsOn === true) { const a = g.time * 0.05; g.cam.override = { pos: V(L.summit.x + Math.sin(a) * 60, L.summit.y + 22, L.summit.z + Math.cos(a) * 60), look: V(L.summit.x, L.summit.y + 5, L.summit.z), fov: 55, k: 2 }; } return; }
    for (const w of this.walls) w.material.uniforms.uP.value.copy(P.pos);
    let idle = g.mode === 'play' && !g.battle && !g.cine && !this.busy && !g.ui3.open && !g.ui.isOpen && !g.growth.busy && !g.captures.length && !g.throwing;
    if (g.mode === 'play' && !g.cine && !g.battle) { // safety net behind the movement checks
      if (this.locked(P.pos.x, P.pos.z) || this.sealedArena(P.pos.x, P.pos.z)) { if (!this.locked(this.safe[0], this.safe[1])) { P.pos.x = this.safe[0]; P.pos.z = this.safe[1]; P.vel.x = P.vel.z = 0; if (!P.mountFly && !P.mountWater) P.pos.y = Math.max(g.groundAt(P.pos.x, P.pos.z), -1); } }
      else { this.safe[0] = P.pos.x; this.safe[1] = P.pos.z; } }
    this.tickT = (this.tickT || 0) - dt; const slow = this.tickT <= 0; if (slow) this.tickT = 0.4;
    const range = 120 * (g.world.lodScale || 1);
    for (const n of this.npcs) {
      const d = dist(P.pos, n.pos.x, n.pos.z);
      if (slow || (n === this.rival && !n.off && !n.actor && d < range)) { if (!n.actor) { if (d < range && this.present(n)) { if (n.spot.n) { const p = g.world.sky.isNight ? n.spot.n : n.spot.p; n.place(p[0], p[1], n.homeYaw); } n.show(); } } else if (n.state === 'idle' && (d > range + 25 || (!this.present(n) && d > 25))) n.hide(); }
      if (n.actor) this.tickNpc(n, dt, d, idle);
    }
    if (this.s.nuz) this.nuz.update(idle && !g.balls.length);
    if (this.x4) { this.saga.update(dt, idle, slow); if (this.busy) idle = false; }
    const t = this.step;
    if (idle && t) {
      if (t.k === 'goto' && dist(P.pos, t.at[0], t.at[1]) < t.r) this.run(async () => { g.audio.jingle('item'); if (t.say) await this.say(t.say); this.give(t.give); this.advance(); });
      else if (t.k === 'scene') this.scene(t);
      else if (t.k === 'rival' && this.rival.actor && !P.mountFly && g.time > this.rival.cool && dist(P.pos, this.rival.pos.x, this.rival.pos.z) < 13 && Math.abs(P.pos.y - this.rival.pos.y) < 8) { if (g.canFight()) this.alert(this.rival); }
    }
    for (let i = this.cores.length - 1; i >= 0; i--) {
      const o = this.cores[i], d = dist(P.pos, o.x, o.z), st = this.s.cores[o.id]; o.mesh.userData.core.rotation.y += dt * 2; o.mesh.userData.core.position.y = Math.sin(g.time * 2 + i) * 0.2; if (o.mesh.userData.rift) o.mesh.userData.rift.rotation.y = Math.atan2(cam.x - o.x, cam.z - o.z);
      if (o.c && !o.c.alive) o.c = null;
      if (d < 130 && !o.c && !st && slow && g.time > (o.next || 0)) this.spawnGuard(o);
      if (o.c && d > 220 && o.c.state !== 'battle') { g.removeCreature(o.c); o.c = null; }
      if (d > (o.mode === 'rampage' ? 120 : 60)) continue;
      const pk = o.mode === 'scout' ? 'azure' : o.mode === 'rift' ? 'mystic' : o.mode ? 'fire' : 'red'; if (rand() < dt * 15) g.vfx.P(g.vfx.add, o.mesh.position, { ox: rr(-1, 1), oy: rr(-1, 1), oz: rr(-1, 1), vy: 1.5, c0: pal(pk)[2], c1: pal(pk)[1], k: 3, s0: 0.5, s1: 0, life: 0.8 });
      if (!idle) continue;
      if (o.c && (o.mode === 'rampage' || o.wave ? o.c.distTo(P.pos) : d) < (o.mode === 'rampage' || o.wave ? 22 : 14) && !P.mountFly && g.canFight() && o.c.state !== 'chase' && o.c.mon.hp > 0) { o.c.aware = true; o.c.actor.u.uFade.value = 1; o.c.setState('chase', 10); if (!o.told) { o.told = 1; g.ui.toast(o.mode === 'rampage' ? `The rampaging ${o.c.sp.name} has spotted you!` : o.mode === 'rift' ? `${o.c.sp.name} bursts out of the rift!` : o.mode ? `A frenzied ${o.c.sp.name} leaps out!` : `A frenzied ${o.c.sp.name} guards the Storm Core!`, { kind: 'warn', icon: o.c.sp.icon }); } }
      if (o.mode === 'scout') { if (d < 5 && st === 1 && !P.mountFly) { this.s.cores[o.id] = 2; o.mesh.removeFromParent(); this.cores.splice(i, 1); this.s.n = t.n - this.cores.length; g.audio.sfx('levelUp', { volume: 0.5 }); g.giveExp({ quest: 'scout', level: this.ch.lv }, null);
          this.run(async () => { await this.say([{ who: 'Discovery', text: t.clues[o.i] }]); if (!this.cores.length) this.advance(); else g.save(); }); break; } continue; }
      if (d < 3.5 && st === 1 && !P.mountFly) { this.s.cores[o.id] = 2; o.mesh.removeFromParent(); this.cores.splice(i, 1); g.x.give('core'); g.audio.jingle('item'); g.vfx.burst(o.mesh.position, 'red', 50, { speed: 9, spr: SPR.star, stretch: 0, size: 0.6, life: 1 }); g.giveExp({ quest: 'core', level: this.ch.lv }, null);
        this.s.n = t.n - this.cores.length; g.ui.toast(`Storm Core obtained (${this.s.n}/${t.n})`, { icon: GOODS.core.icon, kind: 'level', label: 'Key Item' }); if (!this.cores.length) { this.advance(); break; } g.save(); }
    }
    if (slow && !this.s.found?.hollow && dist(P.pos, PLACES.hollow.x, PLACES.hollow.z) < 30 && !P.mountFly) { (this.s.found ||= {}).hollow = 1; g.audio.sfx('levelUp', { volume: 0.4 }); g.ui.toast('Discovered Lantern Rest · fast travel unlocked', { kind: 'dex' }); g.ui.zoneBanner('Lantern Rest', 'A flicker of warmth in Gloomhollow'); }
    if (slow) for (const f of this.items) {
      const d = Math.abs(f.x - P.pos.x) + Math.abs(f.z - P.pos.z), berry = BERRIES.has(f.k);
      if (d < 140) { const ripe = this.ripe(f);
        if (!f.mesh && (ripe || berry)) { const y = groundY(f.x, f.z); if (berry) { f.mesh = makeBush(BERRY_COL[f.k]); f.mesh.position.set(f.x, y - 0.1, f.z); g.world.scene.add(f.mesh); } else { f.mesh = glowThing(0xffc040, false); f.mesh.position.set(f.x, y + 0.9, f.z); f.mesh.scale.setScalar(0.55); g.world.fxScene.add(f.mesh); } }
        if (f.mesh && berry) f.mesh.userData.fruit.visible = ripe; else if (f.mesh && !ripe) { f.mesh.removeFromParent(); f.mesh = null; } }
      else if (f.mesh && d > 170) { f.mesh.removeFromParent(); f.mesh = null; }
    }
    for (const f of this.items) if (f.mesh?.userData.core) { f.mesh.rotation.y += dt * 2; if (rand() < dt * 3) g.vfx.P(g.vfx.add, f.mesh.position, { ox: rr(-0.5, 0.5), oy: rr(-0.3, 0.6), oz: rr(-0.5, 0.5), c0: pal('gold')[2], c1: pal('gold')[1], k: 3, s0: 0.5, s1: 0, life: 0.6, spr: SPR.star }); }
  }
  alert(n) { n.state = 'alert'; n.t = 0.9; n.alertT = 1.5; this.g.audio.sfx('notice'); n.anim('order', { dur: 0.8 }); this.busy = true; this.hold = n; this.g.keys = {}; }
  allows(def) { if (def.at[0] === 'asc') return this.tier >= 7; return !(this.s.ch === 0 && this.s.st < 3); }
  tickNpc(n, dt, d, idle) {
    const g = this.g, P = g.player, A = n.actor, def = n.def, night = g.world.sky.isNight; if (n.alertT > 0) n.alertT -= dt;
    switch (n.state) {
      case 'alert': n.face(P.pos, dt, 12); A.play('idle'); n.t -= dt; g.talkFace = Math.atan2(n.pos.x - P.pos.x, n.pos.z - P.pos.z); if (n.t <= 0) { n.state = 'approach'; n.t = 3.5; } break;
      case 'approach': n.t -= dt; g.talkFace = Math.atan2(n.pos.x - P.pos.x, n.pos.z - P.pos.z);
        if (d < 3 || n.t <= 0 || n.walk(P.pos.x, P.pos.z, 6.5, dt)) { n.state = 'idle'; A.play('idle'); this.busy = false; this.hold = null; g.talkFace = null; if (g.battle || g.mode !== 'play') break;
          if (def.role === 'rival') { const t = this.step; if (t?.k === 'rival') this.run(async () => { this.beginTalk(n); await this.rivalFight(t); }); } else this.talkTo(n); }
        break;
      case 'talk': n.face(P.pos, dt); A.play('talk', 0.3); break;
      case 'fight': if (n.goal) { if (n.walk(n.goal[0], n.goal[1], 6, dt)) n.goal = null; } else { n.face(g.ally?.pos || P.pos, dt, 4); A.play('battle', 0.3); if (rand() < dt * 0.2) n.anim('order', { dur: 1 }); } break;
      default:
        if (n.ctl) break;
        if (def.tmp) { if (!this.busy && dist(n.pos, n.home.x, n.home.z) > 1) { n.walk(n.home.x, n.home.z, 3, dt); break; } if (d < 30) n.face(P.pos, dt, 4); A.play('idle'); break; }
        if (def.role === 'trainer') {
          if (dist(n.pos, n.home.x, n.home.z) > 0.3) { if (this.busy) { A.play('idle'); n.face(P.pos, dt); } else if (d > 60) n.place(n.home.x, n.home.z, n.homeYaw); else n.walk(n.home.x, n.home.z, 2.2, dt); break; }
          A.play('idle'); n.yaw = dampAngle(n.yaw, n.homeYaw + Math.sin(g.time * 0.4 + n.i) * 0.5, 2, dt);
          if (idle && d < 14 && !this.s.beaten[n.id] && !this.noAggro && !this.saga.piece && g.time > n.cool && !P.mountFly && !P.mountWater && Math.abs(P.pos.y - n.pos.y) < 5 && g.canFight() && this.allows(def)) {
            if (d < 7 || Math.abs(wrapAngle(Math.atan2(P.pos.x - n.pos.x, P.pos.z - n.pos.z) - n.yaw)) < 1.4) this.alert(n); }
          break;
        }
        if (def.role === 'rival') { if (d < 40) n.face(P.pos, dt, 3); if (!this.busy && dist(n.pos, n.home.x, n.home.z) > 6) n.walk(n.home.x, n.home.z, 2, dt); else A.play('idle'); break; }
        if (n.goal) { if (d < 2.2 && !night) { A.play('idle'); n.face(P.pos, dt); break; } if (n.walk(n.goal[0], n.goal[1], 1.4, dt)) { n.goal = null; n.t = rr(3, 8); } break; }
        n.t -= dt; A.play('idle', 0.4, night ? 0.7 : 1);
        if (d < 5) { n.face(P.pos, dt, 4); break; }
        if (n.t <= 0) { n.t = rr(4, 8); const away = dist(n.pos, n.home.x, n.home.z) > 0.5;
          if (n.spot.w?.length) { if (away) n.goal = [n.home.x, n.home.z]; else if (!night || def.when === 'n') n.goal = n.spot.w[Math.floor(rand() * n.spot.w.length)]; } // strollers rest at home after dark
          else if (n.spot.n) { const p = night ? n.spot.n : n.spot.p; if (dist(n.pos, p[0], p[1]) > 0.5) n.goal = [p[0], p[1]]; } }
        if (!n.spot.w) n.yaw = dampAngle(n.yaw, n.homeYaw, 1.5, dt);
    }
    n.sync();
    if (d < 0.7 && d > 0.01 && !P.mount && n.state === 'idle') { P.pos.x = n.pos.x + (P.pos.x - n.pos.x) / d * 0.7; P.pos.z = n.pos.z + (P.pos.z - n.pos.z) / d * 0.7; }
    const cd = n.pos.distanceTo(g.world.camera.position);
    if (cd < 45) A.update(dt); else if ((g.tick + n.i) % 3 === 0) A.update(dt * 3);
    const sh = cd < 35; if (sh !== n._sh) { n._sh = sh; A.setShadow(sh); }
  }

  hollowSpot() { const n = this.byId.nurse5; return this.freeNear(n.home.x + Math.sin(n.homeYaw) * 3, n.home.z + Math.cos(n.homeYaw) * 3); }
  // ------------------------------------------------------------ presentation
  musicFor() {
    if (this.music) return this.music; const g = this.g, P = g.player.pos; let want = null; if (this.x4) { const m = this.saga.musicHere(); if (m) return m; }
    for (const id in PLACES) { const S = SITES[PLACES[id].site] || (id === 'hollow' ? PLACES[id] : null); if (S && dist(P, S.x, S.z) < S.r + (this.curMusic === 'village' ? 25 : 10)) { want = 'village'; break; } }
    if (!want) want = (BIOMES[this.curMusic] && biomeAt(P.x, P.z, 0.3) === this.curMusic ? this.curMusic : biomeAt(P.x, P.z, 0.6)) || (g.world.sky.isNight ? 'night' : 'explore');
    if (want === this.curMusic) { this.wantM = null; return want; }
    if (!this.curMusic || (!BIOMES[want] && !BIOMES[this.curMusic] && want !== 'village' && this.curMusic !== 'village')) return this.curMusic = want;
    if (this.wantM !== want) { this.wantM = want; this.wantT = g.time; } else if (g.time - this.wantT > 1) { this.curMusic = want; this.wantM = null; }
    return this.curMusic;
  }
  hud() {
    const g = this.g, u = g.ui3, P = g.player, t = this.step;
    u.setWallet(this.s.cash); u.setHead((this.x4 && this.saga.head()) || (this.s.done ? 'Postgame' : `Ch. ${this.s.ch + 1} · ${this.ch.title}`));
    let tip = g.battle ? null : t?.tip; if (t?.k === 'goto' && P.mountWater) tip = null;
    if (!tip && !g.battle && !P.mount && this.s.mounts.arcanine && !g.flags.rode) tip = 'Press [E] to ride Arcanine and hold [Shift] to gallop.';
    if (!tip && !g.battle && !P.mount && this.s.mounts.corviknight && !g.flags.flew) tip = 'Press [V] to take flight on Corviknight!';
    u.setTip(u.chapter.hidden ? tip : null);
    if ((this.subT = (this.subT || 0) - 1) <= 0) { this.subT = 20; const l = this.x4 ? this.saga.subs() : []; const tr = t && g.x.tracked(); if (tr) l.push(tr);
      for (const id in this.s.q) { const st = this.sideState(id), Q = this.side(id); if (st === 'done' || l.length >= 3) continue; l.push(st === 'ready' ? `Return to ${CAST.find(c => c.quest === id).name}` : `${Q.desc} (${Math.min(Q.goal, this.sideVal(id))}/${Q.goal})`); } u.setSub(l); if (this.s.nuz) u.setChip(this.nuz.chip()); }
    const marks = [];
    if (!g.battle) {
      for (const n of this.npcs) { if (!n.actor) continue; const d = dist(P.pos, n.pos.x, n.pos.z); let k = 'none', gl = '';
        if (n.alertT > 0) { k = 'alert'; gl = '!'; }
        else if (n.def.role === 'x4') { const m = this.saga.markFor(n, d); if (m) [k, gl] = m; }
        else if (((t?.k === 'talk' || t?.k === 'duel') && t.who === n.id) || (t?.k === 'rival' && n === this.rival)) { k = 'main'; gl = '!'; }
        else if (d < 40) { const q = n.def.quest && this.sideState(n.def.quest); if (q === 'new') { k = 'side'; gl = '!'; } else if (q === 'ready') { k = 'side'; gl = '?'; } else if (n.def.role === 'nurse') { k = 'heal'; gl = '+'; } else if (n.def.role === 'shop') { k = 'shop'; gl = '₽'; } else if (n.def.role === 'trainer' && d < 20 && this.canRematch(n.id)) { k = 'foe'; gl = 'VS'; } }
        if (!gl && d > 8) continue;
        const s = g.toScreen(_a.set(n.pos.x, n.pos.y + n.h + 0.3, n.pos.z)); if (s.vis) marks.push({ x: s.x, y: s.y, k, g: gl, t: d < 10 ? n.name : k === 'main' && d > 25 ? Math.round(d) + 'm' : '' }); }
      if (this.x4) this.saga.marks(marks);
      const tg = this.guide(); if (tg && !(t.who && this.byId[t.who]?.actor) && !(t.x4 && this.saga.runs.get(t.key)?.n?.actor) && !(t.k === 'rival' && this.rival.actor)) { const d = dist(P.pos, tg.x, tg.z); if (d > 10) { const s = g.toScreen(_a.set(tg.x, groundY(tg.x, tg.z) + 4 + d * 0.04, tg.z)); if (s.vis) marks.push({ x: s.x, y: clamp(s.y, 90, innerHeight - 120), k: 'goal', g: '!', t: Math.round(d) + 'm' }); } }
    }
    u.setMarks(marks);
  }
  guide() { const t = this.step; if (!t) return null; if (this.roaming()) { const P = this.g.player.pos; if (t.at ? dist(P, t.at[0], t.at[1]) < 70 : regAt(P.x, P.z) === this.ch.reg) return null; } return this.target(); }
  mapPois(uv) {
    const out = [], t = this.step, tg = this.target(); if (this.x4) out.push(...this.saga.pois(uv));
    if (t && tg) out.push({ ...uv(tg), label: (this.roaming() ? 'Hunting grounds' : 'Current objective'), kind: 'goal', found: true, desc: this.objective() });
    if (t?.k === 'cores') for (const o of this.cores) if (o !== tg) out.push({ ...uv(o), label: t.mode === 'scout' ? 'Clue' : t.mode === 'rift' ? 'Storm Rift' : 'Storm Core', kind: 'goal', found: true, desc: this.objective() });
    if (this.s.found?.hollow) out.push({ ...uv(PLACES.hollow), id: 'hollow', label: 'Lantern Rest', kind: 'camp', found: true, travel: true, desc: 'A lantern-lit refuge among the graves of Gloomhollow.' });
    for (const c of CAST) if (c.quest) { const st = this.sideState(c.quest), n = this.byId[c.id]; if ((st === 'ready' || (st === 'new' && (c.at === 'base' || this.g.x.s.found[c.at] || dist(this.g.player.pos, n.pos.x, n.pos.z) < 150))) && this.isOpen(PLACES[c.at].reg)) out.push({ ...uv(n.pos), label: c.name, kind: 'side', minor: true, found: true, desc: (st === 'ready' ? 'Quest complete: ' : 'Has a request: ') + SIDES[c.quest].name }); }
    return out;
  }
  journal() { const J = this.journal3(); return this.x4 ? this.saga.journal(J) : J; }
  journal3() {
    const s = this.s, c = this.ch;
    return { cash: s.cash, x4: s.nuz ? this.nuz.journal() : null, diffNote: this.diff.cap && !s.done ? `Level cap Lv. ${this.levelCap()} · ${this.diff.items} heals per fight` : this.diff.items ? `${this.diff.items} heals per fight · clever trainers` : this.diff === DIFFS.easy ? 'Gentler foes, smaller teams' : 'The standard adventure', story: { head: s.done ? 'Postgame' : `Chapter ${s.ch + 1} of ${CHAPTERS.length}`, title: s.done ? 'Champion of Skyreach' : c.title, text: s.done ? 'Skyreach is at peace. Visit any guardian’s lair for a rematch, challenge trainers again, or finish your Pokédex.' : c.intro, now: this.objective(), n: CHAPTERS.length, at: s.done ? CHAPTERS.length : s.ch },
      sides: Object.keys(s.q).map(id => { const Q = this.side(id), st = this.sideState(id), who = CAST.find(c => c.quest === id); return { id: 'side_' + id, side: true, name: Q.name, desc: st === 'ready' ? `Done! Return to ${who.name} in ${PLACES[who.at].name}.` : `${Q.desc} · ${who.name}, ${PLACES[who.at].name} · ${money(Q.cash)}`, goal: Q.goal, val: st === 'done' ? Q.goal : Math.max(0, Math.min(Q.goal, this.sideVal(id))), done: st === 'done', reward: Q.items }; }) };
  }
}
