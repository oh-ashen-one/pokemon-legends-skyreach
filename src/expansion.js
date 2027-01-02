// Frontier expansion: biome spawning, shinies, legendaries, alpha bosses, collectibles, objectives and fast travel.
import * as THREE from 'three';
import { SPECIES, NEW_IDS, EVO_IDS, DEX_ORDER, RARITY, REGIONS, BALLS, GOODS, makeMon, levelUp, itemName, itemIcon } from './data.js';
import { CLIFFS, L, getHeight, getNormal, lakeDist, forestMask, foothillMask, biomeAt, lavaAt, nearSite, nearPath, inBounds, trails, ascentPath, PATHS, BOUNDS, SITES, POIS, BIOME_IDS, BIOMES } from './terrain.js';
import { shoreZ } from './biomes.js';
import { nearCollider } from './foliage.js';
import { Creature, groundY } from './creature.js';
import { loadModel, modelReady, MODELS } from './models.js';
import { MOUNTS } from './player.js';
import { makeBall } from './ball.js';
import { NUZ_QUESTS, nuzItems } from './nuzlocke.js';
import { Wild4 } from './wild4.js';
import { X4_IDS, X6_IDS, EXTRA6 } from './data.js';
import { SPR, pal, PAL } from './vfx.js';
import { healFx, splashFx, levelUpFx } from './movefx.js';
import { clamp, lerp, damp, dampAngle, rr, rand, rng, easeOut, easeInOut } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _n = V(), _a = V();
const dist = (a, x, z) => Math.hypot(a.x - x, a.z - z);

// ---------------------------------------------------------------- alpha bosses
export const ALPHAS = {
  groudon: { title: 'Titan of the Cinder Caldera', pal: 'magma', glow: 0xff5010, size: 8.5, haz: 'earthPower', style: 'line', p2: 'Groudon splits the earth!', p3: 'Groudon blazes with primal fury!', weather: 'clear' },
  articuno: { title: 'Warden of the Frozen Crown', pal: 'ice', glow: 0x60c0ff, size: 5.5, hover: 2.5, haz: 'icicleCrash', style: 'spikes', p2: 'Articuno calls down a blizzard!', p3: 'Articuno’s wings freeze the air itself!' },
  giratina: { title: 'Renegade of the Rift', pal: 'ghost', glow: 0xa050ff, size: 8.5, hover: 0.8, haz: 'hex', style: 'pillar', p2: 'Giratina tears open the rift!', p3: 'The Distortion World bleeds through!' },
  mewtwo: { title: 'Mind Above the Mesa', pal: 'psychic', glow: 0xd070ff, size: 6.5, hover: 1.2, haz: 'psyshock', style: 'orb', p2: 'Mewtwo unleashes its psychic power!', p3: 'Mewtwo stops holding back!' },
  zygarde: { title: 'Guardian of the Mire', pal: 'ascent', glow: 0x50ff70, size: 8.5, haz: 'earthPower', style: 'ring', p2: 'Zygarde gathers its cells!', p3: 'Zygarde enforces the order of nature!' },
};

// ---------------------------------------------------------------- roaming routes
const trailPts = (id, rev, step = 5) => { const t = trails.find(t => t.id === id); const p = t.pts.filter((_, i) => i % step === 0 || i === t.pts.length - 1).map(p => [p[0], p[1]]); return rev ? p.reverse() : p; };
const loop = pts => pts.concat(pts.slice(1, -1).reverse());
const ROUTES = {
  zapdos: () => [[100, -150], [-150, -160], [-300, 0], [-150, 200], [60, 200], [300, 100], [300, -80]],
  moltres: () => [[450, -250], [250, -150], [60, -120], [-100, -90], [150, -60], [420, 0], [540, -120]],
  koraidon: () => loop([...trailPts('canyonS'), ...trailPts('gorge').filter(p => p[1] > 272)]),
  miraidon: () => loop([...trailPts('coast').slice(0, -4), ...trailPts('shoreW').slice(8, 50)]),
  zacian: () => loop([[-100, 142], [-150, 150], [-220, 110], ...trailPts('grove').slice(1, 40)]),
  'chien-pao': () => loop([...trailPts('frost').slice(15), ...trailPts('climb').slice(0, 30)]),
};
// Roaming legends of the third expansion, out from chapter 7 like the others.
const ROUTES6 = {
  suicune: () => loop(trailPts('shoreE')), entei: () => loop(trailPts('cinder')), raikou: () => loop(trailPts('canyonN')),
  latias: () => loop(trailPts('circle')), latios: () => loop(trailPts('shore')), victini: () => loop(trailPts('hamlet')),
};

// ---------------------------------------------------------------- side objectives
const count = o => Object.keys(o || {}).length;
export const QUESTS = [
  { id: 'frontier', name: 'Beyond the Valley', desc: 'Visit all six frontier regions.', goal: 6, val: (g, s) => count(s.biomes), reward: { great: 10, hyper: 3 } },
  { id: 'camps', name: 'Wayfarer', desc: 'Discover every frontier camp to unlock fast travel.', goal: 6, val: (g, s) => POIS.filter(p => p.kind === 'camp' && s.found[p.id]).length, reward: { quick: 10, revive: 3 } },
  { id: 'falls', name: 'Chasing Waterfalls', desc: 'Find all five waterfalls.', goal: 5, val: (g, s) => POIS.filter(p => p.kind === 'falls' && s.found[p.id]).length, reward: { net: 10, candy: 2 } },
  { id: 'caves', name: 'Spelunker', desc: 'Explore all five caves.', goal: 5, val: (g, s) => POIS.filter(p => p.kind === 'cave' && s.found[p.id]).length, reward: { dusk: 10, candy: 2 } },
  { id: 'explore', name: 'Cartographer', desc: 'Discover 25 points of interest.', goal: 25, val: (g, s) => count(s.found), reward: { ultra: 10, candy: 3 } },
  { id: 'shard5', name: 'Starlight', desc: 'Collect 5 hidden Star Shards.', goal: 5, val: (g, s) => count(s.shards), reward: { ultra: 5, fullheal: 3 } },
  { id: 'shard15', name: 'Constellation', desc: 'Collect 15 hidden Star Shards.', goal: 15, val: (g, s) => count(s.shards), reward: { candy: 5, hyper: 5 } },
  { id: 'shardAll', name: 'Fallen Sky', desc: 'Collect every hidden Star Shard.', goal: 0, val: (g, s) => count(s.shards), reward: { master: 1 } },
  { id: 'sky', name: 'Take to the Skies', desc: 'Fly on a flying mount (press V).', goal: 1, val: (g, s) => s.ev.fly || 0, reward: { quick: 5 } },
  { id: 'dex15', name: 'Field Researcher', desc: 'Catch 15 different species.', goal: 15, val: g => g.caughtCount, reward: { ultra: 5, candy: 2 } },
  { id: 'dex40', name: 'Seasoned Researcher', desc: 'Catch 40 different species.', goal: 40, val: g => g.caughtCount, reward: { ultra: 15, candy: 5 } },
  { id: 'dex80', name: 'Professor’s Pride', desc: 'Catch 80 different species.', goal: 80, val: g => g.caughtCount, reward: { master: 1, candy: 10 } },
  { id: 'night', name: 'Night Owl', desc: 'Catch 5 Pokémon after dark.', goal: 5, val: (g, s) => s.ev.night || 0, reward: { dusk: 10 } },
  { id: 'storm', name: 'Storm Chaser', desc: 'Catch 3 Pokémon in rain or a storm.', goal: 3, val: (g, s) => s.ev.wet || 0, reward: { net: 8, revive: 3 } },
  { id: 'types', name: 'Type Collector', desc: 'Catch Pokémon covering 12 different types.', goal: 12, val: g => new Set(DEX_ORDER.filter(id => g.dex[id]?.caught).flatMap(id => SPECIES[id].types)).size, reward: { ultra: 8, candy: 2 } },
  { id: 'wins', name: 'Battle Hardened', desc: 'Win 25 battles.', goal: 25, val: g => g.battlesWon, reward: { hyper: 5, revive: 5 } },
  { id: 'shiny', name: 'Glimmer', desc: 'Catch a shiny Pokémon.', goal: 1, val: (g, s) => s.ev.shiny || 0, reward: { candy: 5 } },
  { id: 'alpha1', name: 'Giant Slayer', desc: 'Defeat or catch a frontier alpha boss.', goal: 1, val: (g, s) => count(s.alphas), reward: { ultra: 10, candy: 3 } },
  { id: 'alpha5', name: 'Lord of the Frontier', desc: 'Overcome all five frontier alpha bosses.', goal: 5, val: (g, s) => count(s.alphas), reward: { master: 1, candy: 10 } },
  { id: 'legend', name: 'Living Legend', desc: 'Catch 3 legendary Pokémon.', goal: 3, val: g => DEX_ORDER.filter(id => SPECIES[id].rarity === 'l' && g.dex[id]?.caught).length, reward: { candy: 10, hyper: 10 } },
];

// ---------------------------------------------------------------- jump targets (?jump=name)
export const JUMPS = {
  snow: { poi: 'lodge', t: 10 }, volcano: { poi: 'forge', t: 16.5 }, swamp: { poi: 'stilt', t: 16.8 }, canyon: { poi: 'outpost', t: 16.5 }, coast: { poi: 'harbor', t: 11, a: 2.6 }, grave: { poi: 'crypt', t: 19.2, r: 72 },
  groudon: { boss: 'groudon', t: 17 }, articuno: { boss: 'articuno', t: 17.8 }, giratina: { boss: 'giratina', t: 21 }, mewtwo: { boss: 'mewtwo', t: 17.5 }, zygarde: { boss: 'zygarde', t: 12 },
  fly: { at: [-150, 420], look: [40, 600], t: 16.5, fly: 'salamence' }, storm: { roamer: 'zapdos', t: 14, w: 'storm', leg: 4 }, shiny: { at: [-150, 470], look: [-100, 475], t: 11, shiny: true },
  kyogre: { lair: 'kyogre', t: 12 }, mew: { lair: 'mew', t: 21 }, xerneas: { lair: 'xerneas', t: 9 }, dialga: { lair: 'dialga', t: 12 }, palkia: { lair: 'palkia', t: 12 }, yveltal: { lair: 'yveltal', t: 22 },
  koraidon: { roamer: 'koraidon', t: 12 }, miraidon: { roamer: 'miraidon', t: 12 }, zacian: { roamer: 'zacian', t: 12 }, moltres: { roamer: 'moltres', t: 12 }, 'chien-pao': { roamer: 'chien-pao', t: 22 },
  goodra: { poi: 'stilt', t: 12, w: 'rain' },
};

// Which habitat a point belongs to.
export function regionAt(x, z) {
  const b = biomeAt(x, z); if (b) return b;
  if (dist(L.ruins, x, z) < 75) return 'ruins';
  if (lakeDist(x, z) < 35) return 'lake';
  if (z < -150 && getHeight(x, z) > 45) return 'mountain';
  if (forestMask(x, z) > 0.5) return 'forest';
  if (foothillMask(x, z) > 0.4) return 'foothills';
  return 'meadow';
}
const WEIGHT = { c: 4, u: 2.6, r: 1.6, e: 1 };
const SPAWN_R = 165, DESPAWN_R = 220, MAX_ACTIVE = 10;
export const SHINY_RATE = 1 / 80;

function flat(x, z, r = 4, tol = 2.5) { const h = getHeight(x, z); for (let i = 0; i < 4; i++) { const a = i * 1.5708; if (Math.abs(getHeight(x + Math.cos(a) * r, z + Math.sin(a) * r) - h) > tol) return false; } return true; }
export function standable(x, z, pad = 1.5) {
  if (!inBounds(x, z, 25)) return false; const h = getHeight(x, z);
  if (h < 0.5 && !(h > -0.8 && biomeAt(x, z) === 'swamp')) return false;
  return lavaAt(x, z) < 0.05 && getNormal(x, z, _n).y > 0.82 && !nearCollider(x, z, pad);
}
function freeSpot(x, z, r0 = 0, r1 = 30, a0 = 0, pad = 1.5) {
  for (let r = r0; r <= r1; r += 2) for (let i = 0; i < 16; i++) { const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.39; const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (standable(px, pz, pad)) return [px, pz]; if (r === 0) break; }
  return [x + Math.sin(a0) * r0, z + Math.cos(a0) * r0];
}
// A standing spot with a clear view of (x,z) and room behind for the camera.
function vantage(x, z, r, a0 = 0, skip = 4, spread = 3.2) {
  const ty = Math.max(getHeight(x, z), 0); let best = null, bs = 1e9;
  for (let dr = 0; dr <= 16; dr += 4) for (let i = 0; i < 32; i++) {
    const off = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.2; if (Math.abs(off) > spread) break; const a = a0 + off, R = r + dr, sx = Math.sin(a), sz = Math.cos(a);
    const px = x + sx * R, pz = z + sz * R; if (!standable(px, pz, 2.5)) continue; const h = getHeight(px, pz); if (h < 0.2) continue;
    let cost = Math.abs(off) * 6 + dr * 0.4 + Math.abs(h - ty) * 1.5;
    for (let d = skip; d < R + 7; d += 2) { const qx = x + sx * d, qz = z + sz * d; if (nearCollider(qx, qz, 1.2)) cost += 8; if (getHeight(qx, qz) > lerp(ty, h, Math.min(1, d / R)) + 2.5) cost += 10; }
    if (cost < bs) { bs = cost; best = [px, pz]; }
  }
  return best || freeSpot(x, z, r, r + 30, a0, 1);
}
function waterSpot(x, z, r0 = 0, r1 = 120, depth = -4) {
  for (let r = r0; r <= r1; r += 4) for (let i = 0; i < 20; i++) { const a = Math.PI + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.314; const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (inBounds(px, pz, 15) && getHeight(px, pz) < depth && !nearCollider(px, pz, 6)) return [px, pz]; }
  return [x, z];
}

// Coarse flood fill of ground reachable from Base Camp, so spawns and shards never sit on unreachable ledges.
function reachMap(S = 8) {
  const W = Math.ceil((BOUNDS.x1 - BOUNDS.x0) / S), H = Math.ceil((BOUNDS.z1 - BOUNDS.z0) / S); const h = new Float32Array(W * H), seen = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = BOUNDS.x0 + (i + 0.5) * S, z = BOUNDS.z0 + (j + 0.5) * S; h[j * W + i] = lavaAt(x, z) > 0.5 ? 1e4 : Math.max(0, getHeight(x, z)); }
  const cell = (x, z) => clamp(Math.floor((z - BOUNDS.z0) / S), 0, H - 1) * W + clamp(Math.floor((x - BOUNDS.x0) / S), 0, W - 1);
  const q = [cell(L.camp.x, L.camp.z)]; for (const t of trails) for (let i = 0; i < t.pts.length; i += 3) q.push(cell(t.pts[i][0], t.pts[i][1])); for (const k of q) seen[k] = 1;
  while (q.length) { const k = q.pop(), i = k % W; for (const m of [i > 0 ? k - 1 : -1, i < W - 1 ? k + 1 : -1, k - W, k + W]) { if (m < 0 || m >= h.length || seen[m] || h[m] - h[k] > S * 0.9 || h[k] - h[m] > S * 1.5) continue; seen[m] = 1; q.push(m); } }
  return (x, z) => !!seen[cell(x, z)];
}

let shardGeo, shardMat, beamMat;
function makeShard() {
  shardGeo ||= new THREE.OctahedronGeometry(0.42, 0).scale(0.8, 1.5, 0.8);
  shardMat ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.6, 0.9) });
  beamMat ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'varying float v; void main(){ v=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float v; void main(){ gl_FragColor=vec4(vec3(1.0,0.6,0.35)*(1.-v)*(1.-v)*0.5,1.); }' });
  const g = new THREE.Group(); const c = new THREE.Mesh(shardGeo, shardMat); g.add(c);
  const s2 = new THREE.Mesh(shardGeo, shardMat); s2.scale.setScalar(0.7); s2.rotation.z = 1.57; c.add(s2);
  const beam = new THREE.Mesh(beamGeo ||= new THREE.CylinderGeometry(0.25, 0.5, 7, 10, 1, true).translate(0, 2.5, 0), beamMat); beam.renderOrder = 12; g.add(beam);
  g.userData.core = c; return g;
}
let beamGeo;

export class Expansion {
  constructor(g) {
    this.g = g; this.lm = g.props.lm; this.enabled = true; this.tick = 0; this.loading = new Set(); this.gen = 0;
    g.audio.extraCries = new Set([...NEW_IDS, ...EVO_IDS, ...X4_IDS, ...X6_IDS]);
    this.camps = this.lm.camps.map(p => { const poi = POIS.filter(q => q.kind === 'camp').sort((a, b) => dist(p, a.x, a.z) - dist(p, b.x, b.z))[0]; return { id: poi.id, name: poi.name, pos: p }; });
    this.reach = reachMap();
    this.shardSpots = this.lm.caches.filter((p, i) => i < 6 || this.reach(p.x, p.z)).map((p, i) => { let x = p.x, z = p.z; if (nearCollider(x, z, 0.6)) [x, z] = freeSpot(x, z, 1, 12, 0, 0.8); return { id: 's' + i, x, z }; });
    // a few more shards tucked beside landmarks
    for (const id of ['lighthouse', 'isle', 'witchhut', 'belfry', 'fossil', 'grove', 'shrine']) { const S = SITES[id]; const [x, z] = freeSpot(S.x, S.z, 9, 30, this.lm.entryAngle(S) + Math.PI, 1); this.shardSpots.push({ id: 'p_' + id, x, z }); }
    this.shards = []; this.slots = []; this.roamers = []; this.alphas = []; this.lairs = [];
    this.layout = this.buildLayout();
    this.layout3 = this.buildLayout3();
    this.w4 = new Wild4(this);
  }
  region(x, z) { return regionAt(x, z); }
  ok(x, z) { return !nearSite(x, z, 14) && this.reach(x, z) && standable(x, z, 2.5) && flat(x, z); }
  get s() { return this.g.flags.x ||= { found: {}, biomes: {}, shards: {}, alphas: {}, quests: {}, ev: {}, mounts: {} }; }
  get on() { return this.enabled && !this.g.demo && this.g.params.get('autoplay') !== '1'; }

  // ------------------------------------------------------------ layout
  buildLayout() {
    const r = rng(2027); const cand = {}; for (const k in REGIONS) cand[k] = { land: [], water: [] };
    for (let i = 0; i < 16000; i++) {
      const x = lerp(BOUNDS.x0 + 30, BOUNDS.x1 - 30, r()), z = lerp(BOUNDS.z0 + 30, BOUNDS.z1 - 30, r()); const reg = regionAt(x, z); const h = getHeight(x, z);
      if (h < -4) { if (reg === 'lake' || (reg === 'coast' && z - shoreZ(x) < 70)) cand[reg].water.push([x, z]); continue; }
      if (dist(L.camp, x, z) < 110 || dist({ x: 15, z: 160 }, x, z) < 125 || dist(L.summit, x, z) < 110 || dist(L.dock, x, z) < 30) continue;
      if (nearSite(x, z, 14) || !this.reach(x, z) || !standable(x, z, 2.5) || !flat(x, z)) continue;
      if (reg === 'mountain' && !nearPath(x, z, 30)) continue;
      if (reg === 'meadow' && (Math.abs(x) > 400 || z < -150)) continue;
      cand[reg].land.push([x, z]);
    }
    // narrow regions get extra samples along their trails
    for (const p of ascentPath.slice(40, -30)) for (let k = 0; k < 3; k++) { const x = p[0] + (r() - 0.5) * 30, z = p[1] + (r() - 0.5) * 30; if (regionAt(x, z) === 'mountain' && standable(x, z, 2) && flat(x, z, 3, 3)) cand.mountain.land.push([x, z]); }
    for (let i = 0; i < 400; i++) { const a = r() * 6.283, d = 25 + r() * 50, x = L.ruins.x + Math.cos(a) * d, z = L.ruins.z + Math.sin(a) * d; if (standable(x, z, 2) && flat(x, z)) cand.ruins.land.push([x, z]); }
    for (const t of trails) for (let i = 0; i < t.pts.length; i += 4) { const x = t.pts[i][0] + (r() - 0.5) * 36, z = t.pts[i][1] + (r() - 0.5) * 36; const reg = regionAt(x, z); if (BIOMES[reg] && !nearSite(x, z, 14) && standable(x, z, 2) && flat(x, z, 3, 3)) cand[reg].land.push([x, z]); }
    for (let i = 0; i < 6000; i++) { const x = 340 + r() * 360, z = -540 + r() * 420; if (regionAt(x, z) === 'volcano' && this.reach(x, z) && !nearSite(x, z, 14) && standable(x, z, 2) && flat(x, z, 3, 3)) cand.volcano.land.push([x, z]); }

    const out = [];
    const wild = NEW_IDS.filter(id => SPECIES[id].rarity !== 'l');
    for (const reg in REGIONS) for (const kind of ['land', 'water']) {
      const ids = wild.filter(id => (SPECIES[id].biome === reg || SPECIES[id].also.includes(reg)) && !!SPECIES[id].water === (kind === 'water')).sort((a, b) => (SPECIES[b].biome === reg) - (SPECIES[a].biome === reg)); if (!ids.length) continue;
      const pool = cand[reg][kind]; const want = Math.min(kind === 'water' ? 7 : 24, Math.round(ids.reduce((a, id) => a + WEIGHT[SPECIES[id].rarity], 0) * (BIOMES[reg] ? 1.3 : 0.9)));
      // farthest-point sampling keeps spawns evenly spread
      const pts = []; let gap = reg === 'ruins' ? 22 : 60;
      if (pool.length) pts.push(pool[0]);
      const md = pool.map(p => pts.length ? Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) : 0);
      while (pts.length < Math.max(want, ids.length) && pts.length < pool.length) { let bi = 0; for (let i = 1; i < pool.length; i++) if (md[i] > md[bi]) bi = i; if (md[bi] < 18 && pts.length >= ids.length) break; const p = pool[bi]; pts.push(p); for (let i = 0; i < pool.length; i++) md[i] = Math.min(md[i], Math.hypot(p[0] - pool[i][0], p[1] - pool[i][1])); }
      // every species gets a home; the rest are filled by rarity
      const order = ids.slice(); const bag = ids.flatMap(id => Array(Math.round(WEIGHT[SPECIES[id].rarity] * 2)).fill(id));
      while (order.length < pts.length) order.push(bag[Math.floor(r() * bag.length)]);
      for (let i = ids.length; i < order.length; i++) { const j = ids.length + Math.floor(r() * (order.length - ids.length)); [order[i], order[j]] = [order[j], order[i]]; }
      pts.forEach((p, i) => out.push({ id: order[i], x: p[0], z: p[1], reg, home: i < ids.length, alts: ids.filter(id => !SPECIES[id].weather) }));
    }
    this.cand = cand;
    return out;
  }
  // Homes for the earlier evolution stages, laid out separately so the original spawns stay put.
  buildLayout3() {
    const r = rng(31337), out = [], wild = EVO_IDS.filter(id => !SPECIES[id].final);
    for (const reg in REGIONS) {
      const ids = wild.filter(id => SPECIES[id].biome === reg || SPECIES[id].also.includes(reg)); if (!ids.length) continue;
      const pool = this.cand[reg].land.slice(); if (!pool.length) continue;
      const taken = this.layout.filter(l => l.reg === reg).map(l => [l.x, l.z]);
      const md = pool.map(p => taken.reduce((m, q) => Math.min(m, Math.hypot(p[0] - q[0], p[1] - q[1])), 80) + r() * 10);
      const order = [...ids, ...ids.filter(id => SPECIES[id].biome === reg && SPECIES[id].rarity === 'c')];
      for (let k = 0; k < order.length; k++) { let bi = 0; for (let i = 1; i < pool.length; i++) if (md[i] > md[bi]) bi = i; if (md[bi] < 12 && k >= ids.length) break;
        const p = pool[bi]; out.push({ id: order[k], x: p[0], z: p[1], reg, home: k < ids.length, alts: ids }); for (let i = 0; i < pool.length; i++) md[i] = Math.min(md[i], Math.hypot(p[0] - pool[i][0], p[1] - pool[i][1])); }
    }
    return out;
  }

  // ------------------------------------------------------------ lifecycle
  clear() {
    this.gen++; for (const s of this.shards) s.mesh.removeFromParent(); this.shards = []; this.slots = []; this.roamers = []; this.alphas = []; this.lairs = []; this.loading.clear(); this.waypoint = null;
  }
  populate() {
    this.clear(); if (!this.on) return;
    const g = this.g, s = this.s;
    this.slots = (g.deep ? [...this.layout, ...this.layout3] : this.layout).map(l => ({ ...l, c: null, t: 0 }));
    if (g.x4on) { this.slots = this.slots.filter(sl => SPECIES[sl.id].water); for (const l of this.w4.layout()) this.slots.push({ ...l, c: null, t: 0 }); for (const l of this.w4.legends()) if (!g.dex[l.id]?.caught) this.lairs.push(l); }
    if (g.x4on) for (const id of EXTRA6.roam) if (ROUTES6[id] && !g.dex[id]?.caught) { const route = ROUTES6[id](); const leg = Math.floor(rand() * route.length); this.roamers.push({ id, route, leg, x: route[leg][0], z: route[leg][1], c: null, t: 0, x6: true }); }
    for (const id of NEW_IDS) {
      const sp = SPECIES[id];
      if (sp.alpha && !s.alphas[id]) { const S = SITES[sp.alpha]; this.alphas.push({ id, x: S.x, z: S.z, y: getHeight(S.x, S.z), r: 16, c: null, entry: this.lm.entryAngle(S), ...ALPHAS[id] }); }
      if (sp.lair && !g.dex[id]?.caught) { const S = sp.lair === 'island' ? L.island : SITES[sp.lair]; const a = sp.lair === 'island' ? -1.2 : this.lm.entryAngle(S);
        const [x, z] = sp.water ? waterSpot(S.x, S.z, 36, 120, -3) : sp.lair === 'belfry' ? trailPts('belfry', false, 1).find(p => dist(S, p[0], p[1]) < 24) : freeSpot(S.x, S.z, sp.lair === 'shrine' ? 14 : 7, 34, a + (sp.lair === 'shrine' ? 1.2 : 0), 2.5); this.lairs.push({ id, x, z, c: null, t: 0, yaw: a }); }
      if (sp.roam && !g.dex[id]?.caught) { const route = ROUTES[id](); const leg = Math.floor(rand() * route.length); this.roamers.push({ id, route, leg, x: route[leg][0], z: route[leg][1], c: null, t: 0 }); }
    }
    for (const p of this.shardSpots) if (!s.shards[p.id]) { const m = makeShard(); const y = Math.max(g.groundAt(p.x, p.z), 0) + 1.3; m.position.set(p.x, y, p.z); m.visible = false; g.world.fxScene.add(m); this.shards.push({ ...p, mesh: m, y }); }
    // supply pickups along the new trails
    const kinds = ['great', 'dusk', 'potion', 'net', 'hyper', 'quick', 'ultra', 'revive', 'fullheal', 'great'];
    trails.forEach((t, i) => { for (let k = 0; k < (t.pts.length > 60 ? 2 : 1); k++) { const p = t.pts[Math.floor(t.pts.length * (k ? 0.75 : 0.4))]; const [x, z] = freeSpot(p[0] + 4, p[1] + 3, 0, 14, i, 0.8); const kind = kinds[(i * 2 + k) % kinds.length];
      const m = makeBall(BALLS[kind] ? kind : 'great', 0.2); m.position.set(x, groundY(x, z) + 0.6, z); g.world.scene.add(m); g.pickups.push({ mesh: m, kind, n: BALLS[kind] ? 3 : kind === 'potion' ? 2 : 1, base: m.position.y }); } });
    if (g.adv?.on) { for (const k of this.mounts()) loadModel(k); } else if (!g.stream) for (const k in MOUNTS) if (MOUNTS[k].free) loadModel(k);
    for (const m of g.party) loadModel(m.id);
  }

  available(id) {
    const sp = SPECIES[id], sky = this.g.world.sky; const n = sky.isNight;
    if ((sp.time === 'd' && n) || (sp.time === 'n' && !n)) return false;
    if (sp.weather === 'rain') return sky.weather === 'rain' || sky.weather === 'storm';
    if (sp.weather) return sky.weather === sp.weather;
    return true;
  }
  levelFor(sp) {
    const top = Math.max(1, ...this.g.party.map(p => p.level)); const base = rr(sp.levels[0], sp.levels[1]);
    if (sp.rarity === 'l') return Math.round(Math.max(base, Math.min(top + 2, 60)));
    // soften the gap for under-levelled explorers, and keep early areas relevant later
    return Math.round(clamp(base, Math.min(top - rr(2, 6), sp.levels[1] + 14), Math.max(top + 6 + RARITY[sp.rarity].lv, 16)));
  }
  need(id) { if (modelReady(id)) return true; if (this.g.deferring && !this.burst) return false; if (!this.loading.has(id) && this.loading.size < 3) { this.loading.add(id); loadModel(id).then(() => { this.loading.delete(id); this.tick = 0; }, e => { console.warn('model failed', id); setTimeout(() => this.loading.delete(id), 5000); }); } return false; }
  make(id, x, z, o = {}) {
    const sp = SPECIES[id]; const shiny = o.shiny ?? (sp.rarity !== 'l' && rand() < (this.shinyRate ?? SHINY_RATE));
    const c = new Creature(this.g, id, makeMon(id, o.level || (this.g.story ? this.g.adv.wildLevel(sp, x, z) : this.levelFor(sp)), shiny), x, z, o.scale || 1); c.wild2 = true;
    if (sp.behavior === 'soar' && !o.ground) { c.flying = true; c.setState('soar', 30); c.alt = 28; c.pos.x += Math.cos(c.orbit) * 55; c.pos.z += Math.sin(c.orbit) * 55; c.sync(0); c.flyY = c.pos.y; c.play('walk', 0); }
    if (sp.types[0] === 'ghost') c.actor.setGlow(0x8a3cff, 0.3);
    if (sp.rarity === 'l') { c.legend = true; c.aura = sp.types[0] === 'dark' ? 'red' : sp.types[0]; c.actor.setGlow(PAL[c.aura][1], 0.35); }
    if (sp.behavior === 'lurk') c.actor.u.uFade.value = 0.45;
    this.g.creatures.push(c); return c;
  }
  drop(sl) { if (sl.c) { const c = sl.c; this.g.w6?.remember(sl); c.xslot = null; this.g.removeCreature(c); sl.c = null; } }
  onRemoved(c) { const sl = c.xslot; if (sl) { sl.c = null; sl.t = sl.route || SPECIES[sl.id].lair || (sl.x4 && sl.yaw !== undefined) ? 180 : this.g.story ? 45 : 75; sl.lv = 0; sl.cur = null; if (sl.route) { sl.x = c.pos.x; sl.z = c.pos.z; sl.leg = c.leg; } } }

  // ------------------------------------------------------------ per frame
  update(dt) {
    if (!this.on) return; const g = this.g, P = g.player, cam = g.world.camera.position;
    this.tick -= dt; if (this.tick <= 0 && g.mode === 'play') { this.tick = 0.5; this.slow(0.5); }
    for (const A of this.alphas) if (g.story && A.c && A.c.state !== 'perch' && A.c.state !== 'caught' && A.c.mon.hp > 0 && !g.cine && g.battle?.enemy !== A.c && !g.captures.length) { A.c.state = 'perch'; A.c.mon.hp = A.c.mon.maxHp; }
    for (const A of this.alphas) if (A.c && A.c.state === 'perch') { this.idleAlpha(A, dt); if (g.mode === 'play' && dist(P.pos, A.x, A.z) < (A.trig || 15) && Math.abs(P.pos.y - A.y) < 6 && !g.battle && !g.cine && !P.mountFly && g.time > (A.cool || 0) && !A.rematch && !A.raid && (!g.story || ((A.x4 || g.adv.bossReady(A.id)) && !g.held))) { if (A.onStart) A.onStart(); else this.startAlpha(A); } }
    // shards
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i], m = s.mesh;
      if (g.mode === 'play' && Math.abs(P.pos.x - s.x) < 2.8 && dist(P.pos, s.x, s.z) < 2.8 && Math.abs(P.pos.y + 1 - s.y) < 4) { this.collect(i); continue; }
      const d = m.position.distanceTo(cam); m.visible = d < 110; if (!m.visible) continue;
      m.userData.core.rotation.y += dt * 2; m.position.y = s.y + Math.sin(g.time * 2.5 + i) * 0.15;
      if (d < 50 && rand() < dt * 8) g.vfx.P(g.vfx.add, m.position, { ox: rr(-0.6, 0.6), oy: rr(-0.6, 0.6), oz: rr(-0.6, 0.6), vy: 0.8, c0: pal('gold')[2], c1: pal('red')[1], k: 3, s0: 0.4, s1: 0, life: 0.8, spr: SPR.star });
    }
    this.emit(dt, cam);
  }
  emit(dt, cam) {
    const fx = this.g.vfx;
    for (const e of this.lm.emitters) {
      if (e.kind === 'none' || Math.abs(e.p.x - cam.x) > 130 || Math.abs(e.p.z - cam.z) > 130) continue;
      e.acc = (e.acc || 0) + dt * (e.kind === 'mist' ? 8 : e.kind === 'embers' ? 16 : 5);
      while (e.acc > 1) { e.acc--;
        if (e.kind === 'mist') fx.smoke(_a.set(e.p.x + rr(-e.w, e.w) * 0.5, e.p.y + 0.5, e.p.z + rr(-e.w, e.w) * 0.5), 1, { color: 0xe8f4ff, size: 5, speed: 2.5, up: 1.2, life: 2.2, a: 0.16, spread: 1 });
        else if (e.kind === 'embers') { const R = e.w ? e.w * 0.5 : 20; fx.P(fx.add, e.p, { ox: rr(-R, R), oz: rr(-R, R), oy: 0, vx: rr(-0.5, 0.5), vy: rr(2, 5), c0: pal('fire')[2], c1: pal('fire')[0], k: 3, s0: 0.25, s1: 0, life: 2.5 }); }
        else if (e.kind === 'smoke') fx.smoke(e.p, 1, { color: 0x3a3434, size: 7, speed: 1, up: 4, life: 5, a: 0.35 });
        else if (e.kind === 'brew') fx.P(fx.add, e.p, { ox: rr(-0.6, 0.6), oz: rr(-0.6, 0.6), vy: rr(0.8, 1.6), c0: pal('grass')[2], c1: pal('grass')[1], k: 2, s0: 0.4, s1: 0.1, life: 1.4, spr: SPR.bubble });
      }
    }
  }
  slow(dt) {
    const g = this.g, P = g.player.pos, s = this.s; let active = 0, made = 0;
    const busy = c => c.state === 'battle' || c.state === 'caught' || c.state === 'held' || c.mon.hp <= 0 || g.balls.some(b => b.tgt === c);
    const budget = this.burst ? 99 : 2;
    // discovery
    const b = biomeAt(P.x, P.z, 0.6); if (b && !s.biomes[b]) { s.biomes[b] = 1; if (count(s.biomes) === 1 && !g.story) g.after(3, () => g.ui.toast('You reached the frontier! Press J to see side objectives.', { kind: 'info' })); }
    for (const p of POIS) if (!s.found[p.id] && dist(P, p.x, p.z) < (SITES[p.id]?.r || 14) + 22 && !g.player.mountFly) {
      s.found[p.id] = 1; g.audio.sfx('levelUp', { volume: 0.4 }); g.ui.toast(`Discovered ${p.name}${p.kind === 'camp' ? ' · fast travel unlocked' : ''}`, { kind: 'dex' }); g.giveExp(60, null);
    }
    // alphas
    for (const A of this.alphas) {
      const d = dist(P, A.x, A.z);
      if (A.hideT) { if (g.boss) continue; A.hideT = false; }
      if (A.hold4) continue;
      if (!A.c && (A.x4 || !s.alphas[A.id] || A.rematch) && d < 320 && this.need(A.id)) this.spawnAlpha(A);
      else if (A.c && d > 400 && A.c.state === 'perch') this.drop(A);
      if (A.c && A.c.state === 'perch' && d < 60 && !A.warned && (A.x4 ? !A.raid : !g.story || (g.adv.bossReady(A.id) && !A.rematch && !A.final))) { A.warned = true; g.ui.toast(A.x4 ? `A mighty presence stirs… Approach to challenge ${SPECIES[A.id].name}.` : `A mighty presence stirs… Step onto the dais to challenge ${SPECIES[A.id].name}.`, { kind: 'warn', icon: SPECIES[A.id].icon }); g.cryAt(A.c, 0.8); }
    }
    // lairs
    for (const sl of this.lairs) {
      sl.t -= dt; const d = dist(P, sl.x, sl.z), ok = sl.x4 ? this.available(sl.id) && this.w4.legendOpen(sl.id) : this.available(sl.id) && (!g.story || g.adv.tier >= 6 || g.adv.s.free);
      if (sl.c) { if (!busy(sl.c) && (d > 300 || (!ok && d > 40))) this.drop(sl); continue; }
      if (ok && sl.t <= 0 && d < 240 && !g.dex[sl.id]?.caught && this.need(sl.id)) { sl.c = this.make(sl.id, sl.x, sl.z, { ground: true }); sl.c.xslot = sl; this.g.w6?.restore(sl, sl.c); sl.c.yaw = sl.yaw; if (sl.c.sp.behavior === 'soar') sl.c.sp = { ...sl.c.sp, behavior: 'guard' }; }
    }
    // roamers
    for (const sl of this.roamers) {
      sl.t -= dt; const sp = SPECIES[sl.id];
      if (sl.c) { sl.x = sl.c.flying ? sl.c.home.x : sl.c.pos.x; sl.z = sl.c.flying ? sl.c.home.z : sl.c.pos.z; sl.leg = sl.c.leg; const d = dist(P, sl.x, sl.z); if (!busy(sl.c) && (d > 320 || (!this.available(sl.id) && d > 60))) this.drop(sl); continue; }
      if (g.dex[sl.id]?.caught) continue;
      let step = (sp.behavior === 'soar' ? 9 : sp.speed * 0.7) * dt;
      while (step > 0) { const w = sl.route[sl.leg % sl.route.length]; const d = Math.hypot(w[0] - sl.x, w[1] - sl.z); if (d <= step) { sl.x = w[0]; sl.z = w[1]; sl.leg++; step -= d; } else { sl.x += (w[0] - sl.x) / d * step; sl.z += (w[1] - sl.z) / d * step; step = 0; } }
      const d = dist(P, sl.x, sl.z);
      if (sl.t <= 0 && d < 260 && this.available(sl.id) && (!g.story || g.adv.tier >= 6 || g.adv.s.free) && this.need(sl.id)) {
        const c = sl.c = this.make(sl.id, sl.x, sl.z); c.xslot = sl; this.g.w6?.restore(sl, c); c.route = sl.route; c.leg = sl.leg; if (!c.flying) c.setState('roam');
        if (g.time - (sl.told || -999) > 120) { sl.told = g.time; g.ui.toast(`${sp.name} is roaming nearby!`, { kind: 'level', icon: sp.icon }); }
      }
    }
    // wild slots
    const near = [];
    for (const sl of this.slots) {
      if (sl.t > 0) sl.t -= dt; const d = dist(P, sl.x, sl.z);
      if (sl.c) { if (!busy(sl.c) && (d > (sl.x4 ? 190 : DESPAWN_R) || (!this.available(sl.c.id) && sl.c.distTo(P) > 50))) { this.drop(sl); sl.cur = null; } else active++; continue; }
      if (d < SPAWN_R && sl.t <= 0 && !(g.story && (g.adv.locked(sl.x, sl.z) || (sl.z > 580 && sl.reg === 'coast' && !SPECIES[sl.id].water && !this.mountFor('water'))))) near.push([d, sl]);
    }
    const x4 = g.x4on, cap = g.world.monCap || (x4 ? MAX_ACTIVE + 2 : MAX_ACTIVE), live = x4 ? this.slots.filter(sl => sl.c) : null;
    near.sort((a, b) => a[0] - b[0]);
    for (const [d, sl] of near) {
      if (active >= cap || made >= budget) break;
      if (d < 30 && !this.burst && g.playTime > 2) continue;
      if (x4) { if (d > 150 || g.adv.saga?.quiet(sl.x, sl.z)) continue; if (!sl.pin && live.some(o => Math.hypot(o.x - sl.x, o.z - sl.z) < 26)) continue; }
      if (g.story && (g.battle?.enemy.trainer && d < 60)) continue;
      if (sl.x4) { if (!sl.cur || !this.available(sl.cur)) { sl.cur = this.w4.pick(sl); if (!sl.cur) { sl.t = 20; continue; } sl.lv = g.story ? g.adv.wildLevel(SPECIES[sl.cur], sl.x, sl.z) : 0; } }
      else if (!sl.cur || !this.available(sl.cur)) {
        sl.cur = this.available(sl.id) ? sl.id : null;
        if (!sl.cur) { const alts = sl.alts.filter(id => this.available(id)); if (alts.length && rand() < 0.6) { const live = id => this.slots.filter(o => o.c?.id === id).length; alts.sort((a, b) => live(a) - live(b) + (rand() - 0.5) * 1.5); sl.cur = alts[0]; } else { sl.t = 20; continue; } }
        // weather spawns take over some slots in their region
        const w = NEW_IDS.find(id => SPECIES[id].weather && !SPECIES[id].roam && SPECIES[id].biome === sl.reg && this.available(id)); if (w && !sl.home && rand() < 0.35) sl.cur = w;
        if (g.story) { sl.lv = g.adv.wildLevel(SPECIES[sl.cur], sl.x, sl.z); const f = g.adv.wildForm(sl.cur, sl.lv); if (f !== sl.cur && this.available(f)) sl.cur = f; }
      }
      if (!this.need(sl.cur)) continue;
      const c = sl.c = this.make(sl.cur, sl.x, sl.z, sl.lv ? { level: sl.lv } : {}); c.xslot = sl; active++; made++; if (live) live.push(sl); if (x4 && g.w6) { g.w6.restore(sl, c); if (sl.x4) g.w6.gather(c, sl); }
      if (c.mon.shiny) g.ui.toast('Something is sparkling nearby…', { kind: 'level', icon: c.sp.icon });
    }
    this.checkQuests();
    if (x4 && !g.battle && !g.held && !g.cine && !this.burst) this.w4.sweep(dt);
  }
  // Load and place everything around the player at once (after teleports).
  // With a time limit, whatever hasn't arrived keeps streaming in after the fade.
  async settle(limit = 0) {
    const P = this.g.player.pos; const ids = new Set(this.g.party.map(m => m.id)); const end = limit ? performance.now() + limit : 0;
    const wait = p => limit ? Promise.race([p, new Promise(r => setTimeout(r, Math.max(0, end - performance.now())))]) : p;
    const load = l => wait(Promise.all([...l].map(id => loadModel(id).catch(() => {}))));
    const pop = () => { this.burst = true; try { this.slow(0); } finally { this.burst = false; } };
    let near = [...this.slots, ...this.lairs, ...this.roamers, ...this.alphas].filter(sl => dist(P, sl.x, sl.z) < 260 && !sl.x4);
    if (this.g.x4on) { for (const sl of this.lairs) if (sl.x4 && dist(P, sl.x, sl.z) < 240 && this.w4.legendOpen(sl.id)) ids.add(sl.id);
      for (const sl of this.slots.filter(s => s.x4 && dist(P, s.x, s.z) < SPAWN_R).sort((a, b) => dist(P, a.x, a.z) - dist(P, b.x, b.z)).slice(0, 7)) { if (!sl.cur) { sl.cur = this.w4.pick(sl); if (sl.cur && this.g.story) sl.lv = this.g.adv.wildLevel(SPECIES[sl.cur], sl.x, sl.z); } if (sl.cur) ids.add(sl.cur); } }
    if (limit) near = near.filter(sl => dist(P, sl.x, sl.z) < SPAWN_R).sort((a, b) => dist(P, a.x, a.z) - dist(P, b.x, b.z)).slice(0, MAX_ACTIVE);
    for (const sl of near) ids.add(sl.id);
    await load(ids); if (this.g.story) { await wait(this.g.adv.settle()); for (let i = 0; i < 3; i++) { pop(); const more = this.slots.filter(sl => sl.cur && !sl.c && !modelReady(sl.cur)).map(sl => sl.cur); if (!more.length || (limit && performance.now() > end)) break; await load(more); } return; }
    pop();
  }

  // ------------------------------------------------------------ alphas
  inArena(p, pad = 0) { return this.alphas.find(A => A.c && dist(p, A.x, A.z) < A.r + 4 + pad && Math.abs(p.y - A.y) < 10); }
  spawnAlpha(A) {
    const sp = SPECIES[A.id]; const M = MODELS[sp.id]; const scale = A.size / (M.size.y * sp.scale);
    const top = Math.max(...this.g.party.map(p => p.level)); const c = this.make(A.id, A.x, A.z, { scale, ground: true, level: (A.x4 ? this.g.adv.saga.bossLevel(A) : this.g.adv.bossLevel(A.id)) || clamp(Math.max(top, 30), sp.levels[0] - 6, 55), shiny: false });
    c.mon.maxHp = c.mon.hp = 2000; c.alpha = A; c.state = 'perch'; c.alt = A.hover || 0; c.radius = Math.min(c.radius, 4); c.actor.setGlow(A.glow, 0.5); c.yaw = A.entry; c.fxScale = 1.6; c.sync(0); A.c = c; return c;
  }
  idleAlpha(A, dt) {
    const c = A.c, P = this.g.player.pos; const d = c.distTo(P); if (d > 300) return;
    c.alt = (A.hover || 0) + (A.hover ? Math.sin(this.g.time) * 0.4 : 0); if (d < 60) c.faceTo(P.x, P.z, 2, dt); c.play(d < 35 ? 'battle' : 'idle', 0.4); c.sync(dt); c.ambient(dt, Math.min(d, 60));
  }
  startAlpha(A) {
    const g = this.g, c = A.c, P = g.player; if (!c || g.battle || g.cine) return;
    if (!g.canFight()) { A.cool = g.time + 5; g.ui.toast(`Heal your team before challenging ${c.sp.name}`, { kind: 'warn' }); return; }
    if (P.mount) P.dismount(true); g.recall(true); g.ui.clearTransient(); g.dex[c.id] ||= { seen: true, caught: false, count: 0 };
    c.state = 'intro'; g.bossMoodTarget = A.final ? 1 : 0.45; const K = A.final || A.big4 ? 1.8 : A.x4 ? 1.15 : 1; g.audio.music(null, { fade: 0.8 });
    const dir = V(P.pos.x - A.x, 0, P.pos.z - A.z); if (dir.lengthSq() < 1) dir.set(Math.sin(A.entry), 0, Math.cos(A.entry)); dir.normalize();
    const side = V(-dir.z, 0, dir.x), C = V(A.x, A.y, A.z); const land = C.clone().addScaledVector(dir, -7 * K); if (A.x4) land.y = Math.max(0, getHeight(land.x, land.z)); const from = c.pos.clone(); const H = Math.max(c.height, 5); const W = Math.max(H, c.actor.size.x * 0.75);
    P.place(A.x + dir.x * 13 * K, A.z + dir.z * 13 * K, Math.atan2(-dir.x, -dir.z));
    const cine = g.cine = { t: 0, dur: 5, update: (t, dt) => {
      const k = easeInOut(t / 1.6); c.pos.x = lerp(from.x, land.x, k); c.pos.z = lerp(from.z, land.z, k); c.yaw = dampAngle(c.yaw, Math.atan2(dir.x, dir.z), 6, dt);
      c.alt = (A.hover || 0) + (A.hover ? (1 - easeOut(t / 1.8)) * 14 : 0); c.play(t < 1.6 ? 'walk' : 'battle', 0.3);
      if (t > 1.7 && !cine.roared) { cine.roared = true; c.once('roar', { dur: 2.6 }); g.audio.sfx('bossRoar'); g.audio.cry(c.id, { rate: 0.85 }); g.ui.bossIntro(c.sp.name, A.title); g.shake(1);
        g.vfx.ringFx(land, A.pal, 30, 1.3, 2); g.vfx.ringFx(land, A.pal, 20, 1, 2, 0.3); g.vfx.shockwave(c.center, 1.3); g.vfx.flashScreen(0.4, A.glow); g.vfx.burst(c.center, A.pal, 60, { speed: 18, size: 0.8, life: 1 }); g.audio.music(g.deep ? (A.music || 'alpha') : 'boss', { fade: 0.5 }); }
      if (t > 1.7 && t < 3.6) g.shake(0.3); c.sync(dt);
      const u = easeInOut(t / 5); const cp = land.clone().addScaledVector(dir, Math.min(A.final || A.big4 ? 48 : 25, lerp(W * 2.6 + 6, W * 2.1 + 5, u))).addScaledVector(side, lerp(6, -3, u)); cp.y = A.y + lerp(H * 0.9, H * 0.5, u) + (A.hover || 0); if (A.x4) cp.y = Math.max(cp.y, getHeight(cp.x, cp.z) + 1.5);
      g.cam.override = { pos: cp, look: V(c.pos.x, c.pos.y + H * 0.3, c.pos.z), fov: 60, cut: t < 0.1, k: 10 };
    }, intro: true, end: () => { g.cam.override = null; g.ui.setLetterbox(false); g.ui.showHud(true); g.cam.yaw = Math.atan2(dir.x, dir.z); g.snapCam = true; g.startBattle(c); if (!g.demo && g.battle?.enemy !== c) { c.state = 'perch'; g.bossMoodTarget = 0; A.cool = g.time + 3; } } };
    g.ui.setLetterbox(true); g.ui.showHud(false); g.resetHud();
  }
  onAlphaPhase(b, ph) {
    const g = this.g, c = b.enemy, A = c.alpha; g.ui.say(ph === 2 ? A.p2 : A.p3, 2.5); g.audio.sfx('bossRoar'); g.shake(0.8); g.world.sky.flash = 1.5;
    g.vfx.ringFx(V(c.pos.x, A.y, c.pos.z), A.pal, 28, 1.2, 2); g.vfx.shockwave(c.center, 1.1); c.actor.setGlow(ph === 3 ? 0xffb030 : A.glow, ph === 3 ? 0.9 : 0.7);
    if (ph === 3 && !c.noCatch) { this.give('ultra', 3); g.ui.toast(`${c.sp.name} is weakening! You found 3 Ultra Balls. Catch it or finish it!`, { icon: BALLS.ultra.icon, kind: 'info' }); }
  }
  alphaMon(c) { if (c.alpha?.coop) { this.g.adv.saga.lastBoss = c.alpha; return makeMon(c.id, Math.min(c.mon.level, 60)); } if (c.alpha?.x4) return this.g.adv.saga.bossMon(c); this.s.alphas[c.id] = 1; return makeMon(c.id, Math.min(c.mon.level, 50)); }
  alphaDefeated(b) {
    const g = this.g, c = b.enemy, A = c.alpha; g.vfx.pillar(V(c.pos.x, A.y, c.pos.z), A.pal, 6, 150, 2.5, 0.8); g.vfx.flashScreen(0.5, 0xffffff);
    if (g.story) { g.endBattle('win'); g.audio.jingle('victory'); const mon = g.adv.onBoss(c.id, this.alphaMon(c)); if (A.final) delete this.s.alphas[c.id];
      if (mon) { const isNew = g.addMon(mon); this.onJoin(mon); g.after(1.2, () => g.ui.catchBanner(mon, isNew)); }
      g.vfx.fx(1.5, t => { c.actor.u.uFade.value = 1 - t; }, { end: () => { g.removeCreature(c); A.c = null; } }); A.cool = g.time + 10; g.healAll(); g.save(); return; }
    g.endBattle('win'); g.audio.jingle('victory'); g.giveExp(1500, g.ally?.mon);
    const mon = this.alphaMon(c); const isNew = g.addMon(mon); this.onJoin(mon);
    g.vfx.fx(1.5, t => { c.actor.u.uFade.value = 1 - t; }, { end: () => { g.removeCreature(c); A.c = null; } });
    g.after(1.2, () => g.ui.catchBanner(mon, isNew)); g.healAll(); g.save();
  }
  onBattleEnd(b, why) { const A = b.alpha; if (!A) return; this.g.bossMoodTarget = 0; this.g.lastBossT = Math.round(b.t); if (why === 'flee' && b.enemy.alive) { const c = b.enemy; c.state = 'perch'; if (this.g.story) c.mon.hp = c.mon.maxHp; c.pos.set(A.x, A.y, A.z); c.hop = 0; c.actor.setGlow(A.glow, 0.5); c.sync(0); A.cool = this.g.time + 8; } else if (why === 'caught') A.c = null; }

  // ------------------------------------------------------------ items, rewards, objectives
  give(k, n = 1) { if (k === 'revive' && this.g.nuz) k = 'hyper'; this.g.inv[k] = (this.g.inv[k] || 0) + n; }
  reward(r) { if (this.g.nuz) r = nuzItems(r); if (this.g.story && r.candy) r = { ...r, candy: Math.min(r.candy, 1) }; return Object.entries(r).map(([k, n]) => { this.give(k, n); return `${n} × ${itemName(k)}`; }).join(', '); }
  loot(c) { // extra drops from expansion species
    const R = RARITY[c.sp.rarity].rank; const pool = R >= 3 ? ['ultra', 'hyper', 'revive', 'candy'] : R >= 2 ? ['ultra', 'hyper', 'revive', 'fullheal', 'quick'] : ['great', 'dusk', 'net', 'quick', 'fullheal'];
    let k = pool[Math.floor(rand() * pool.length)]; if (this.g.story && k === 'candy') k = 'hyper'; return [k, BALLS[k] ? (k === 'ultra' ? 2 : 3) : 1];
  }
  useItem(k, i) {
    const g = this.g, m = g.party[i], G = GOODS[k]; if (!m || !G?.use) return false;
    if (k === 'revive' && g.nuz) { g.ui.toast('Revives are disabled in Nuzlocke mode', { kind: 'warn' }); return false; }
    if (!(g.inv[k] > 0)) { g.ui.toast(`No ${G.name} left`, { kind: 'warn' }); return false; }
    if (!G.use(m)) { g.ui.toast(`It won't have any effect on ${m.name}`, { kind: 'info' }); return false; }
    if ((k === 'candy' || G.stone) && g.battle) { g.ui.toast("Can't do that during battle", { kind: 'warn' }); return false; }
    if (k === 'candy' && g.story && m.level >= g.adv.levelCap()) { g.ui.toast(`${m.name} is at this chapter’s level cap (Lv. ${g.adv.levelCap()})`, { kind: 'info' }); return false; }
    if (G.stone) { g.inv[k]--; return g.growth.useStone(k, m); }
    if (g.story && g.battle && (G.heal || k === 'hyper' || k === 'revive') && !g.itemReady()) return false;
    g.inv[k]--; let msg;
    if (G.heal) { const h = Math.min(m.maxHp - m.hp, Math.ceil(m.maxHp * G.heal)); m.hp += h; msg = `${m.name} recovered ${h} HP!`; }
    if (k === 'hyper') { m.hp = m.maxHp; msg = `${m.name} fully recovered!`; }
    if (k === 'revive') { m.hp = Math.ceil(m.maxHp / 2); msg = `${m.name} was revived!`; }
    if (k === 'candy') { const st = m.starter; levelUp(m); if (st) { m.maxHp = Math.round(m.maxHp * 1.2); m.hp = Math.min(m.maxHp, Math.round(m.hp * 1.2)); } msg = `${m.name} grew to Lv. ${m.level}!`; if (g.deep) { g.growth.onLevel(m); g.growth.wait = 0.4; } }
    g.audio.sfx(k === 'candy' ? 'levelUp' : 'heal');
    if (g.ally?.mon === m) (k === 'candy' ? levelUpFx : healFx)(g.vfx, g.ally.pos);
    if (g.ui.isOpen) g.ui.updateMenu(g.menuState()); else g.ui.say(msg, 1.5);
    return true;
  }
  collect(i) {
    const g = this.g, s = this.shards[i]; this.shards.splice(i, 1); this.s.shards[s.id] = 1; this.give('shard');
    g.audio.sfx('caught', { volume: 0.6 }); g.vfx.burst(s.mesh.position, 'gold', 40, { speed: 8, spr: SPR.star, stretch: 0, size: 0.6, life: 0.9 }); g.vfx.ringFx(V(s.x, s.y - 1.2, s.z), 'gold', 5, 0.7, 2);
    s.mesh.removeFromParent(); g.ui.toast(`Star Shard found! (${count(this.s.shards)}/${this.shardSpots.length})`, { icon: GOODS.shard.icon, kind: 'level' }); g.giveExp(80, null); this.checkQuests(); g.save();
  }
  event(k) { if (!this.on) return; this.s.ev[k] = (this.s.ev[k] || 0) + 1; }
  onJoin(mon) { if (!this.on) return; loadModel(mon.id); if (mon.shiny) this.event('shiny'); if (MOUNTS[mon.id] && (this.g.story ? !this.g.adv.s.mounts[mon.id] : !MOUNTS[mon.id].free) && !this.s.ev['m_' + mon.id]) { this.event('m_' + mon.id); this.g.after(3, () => this.g.ui.toast(`New mount unlocked: ${SPECIES[mon.id].name}! Press ${this.g.fmt('{B}')} to switch mounts.`, { icon: SPECIES[mon.id].icon, kind: 'level' })); } }
  onCaught(c, mon) { if (!this.on) return; const sky = this.g.world.sky; if (sky.isNight) this.event('night'); if (sky.weather === 'rain' || sky.weather === 'storm') this.event('wet'); this.onJoin(mon); }
  get Q() { return this.g.nuz ? (this.nq ||= QUESTS.map(q => ({ ...q, ...NUZ_QUESTS[q.id], reward: nuzItems(q.reward) }))) : QUESTS; }
  quests() { return this.Q.map(q => { const goal = q.id === 'shardAll' ? this.shardSpots.length : q.goal; const done = !!this.s.quests[q.id]; return { id: q.id, name: q.name, desc: q.desc, goal, val: done ? goal : Math.min(goal, q.val(this.g, this.s)), done, reward: q.reward, tracked: this.s.track === q.id }; }); }
  checkQuests() {
    if (!this.on) return; const s = this.s;
    for (const q of this.Q) { if (s.quests[q.id]) continue; const goal = q.id === 'shardAll' ? this.shardSpots.length : q.goal; if (q.val(this.g, s) >= goal) {
      s.quests[q.id] = 1; if (s.track === q.id) s.track = null; const txt = this.reward(q.reward); this.g.audio.sfx('levelUp'); this.g.ui.toast(`Objective complete: ${q.name}! +${txt}`, { icon: itemIcon(Object.keys(q.reward)[0]), kind: 'level' }); this.g.giveExp(150, null); } }
  }
  tracked() { const q = this.Q.find(q => q.id === this.s.track); if (!q) return null; const goal = q.id === 'shardAll' ? this.shardSpots.length : q.goal; return `${q.name}: ${q.desc} (${Math.min(goal, q.val(this.g, this.s))}/${goal})`; }

  // ------------------------------------------------------------ mounts
  mounts(kind) { return Object.keys(MOUNTS).filter(k => (!kind || MOUNTS[k].kind === kind) && (this.g.story ? this.g.adv.mountOpen(k) : MOUNTS[k].free || this.s.allMounts || this.g.dex[k]?.caught)); }
  mountFor(kind) { if (!this.on) return null; const l = this.mounts(kind); const k = this.s.mounts[kind]; return l.includes(k) ? k : l[0]; }
  setMount(k) { const D = MOUNTS[k]; if (!D || !this.mounts().includes(k)) return; this.s.mounts[D.kind] = k; loadModel(k); const P = this.g.player; if (P.mount && MOUNTS[P.mountKind].kind === D.kind && P.mountKind !== k) loadModel(k).then(() => { if (P.mount) P.toggleMount(k); }); }
  cycleMount() {
    const P = this.g.player; const kind = P.mount ? MOUNTS[P.mountKind].kind : P.canMountWater() ? 'water' : 'land'; const l = this.mounts(kind);
    if (l.length < 2) { this.g.ui.toast(`Catch more ${kind === 'fly' ? 'flying' : kind === 'water' ? 'water' : ''} Pokémon to unlock new mounts`.replace('  ', ' '), { kind: 'info' }); return; }
    const k = l[(l.indexOf(this.mountFor(kind)) + 1) % l.length]; this.setMount(k); this.g.audio.sfx('uiMove'); this.g.ui.toast(`Mount: ${SPECIES[k].name}`, { icon: SPECIES[k].icon });
  }
  toggleFly() { const P = this.g.player; if (this.g.battle || !this.on) return; if (P.mountFly) return P.dismount(); const k = this.mountFor('fly'); if (!k && this.g.story) return this.g.ui.toast('You haven’t earned a flying mount yet. Keep following the story!', { kind: 'info' }); P.toggleMount(k); }

  // ------------------------------------------------------------ camps & travel
  nearCamp() { if (!this.on) return null; const P = this.g.player; if (P.mountFly) return null; return this.camps.find(c => dist(P.pos, c.pos.x, c.pos.z) < 4.5); }
  respawnPoint() { const c = this.on && this.camps.find(c => c.id === this.s.camp); return c ? [c.pos.x, c.pos.z] : null; }
  async travel(id) {
    const g = this.g; if (this.traveling) return; if (g.battle) return g.ui.toast("Can't travel during battle", { kind: 'warn' });
    let x, z, yaw = 0;
    if (g.story && g.adv.saga.piece) return g.ui.toast('You can’t travel right now', { kind: 'warn' });
    if (id === 'base') { x = L.camp.x + 2; z = L.camp.z - 8; } else if (g.story && g.adv.x4 && g.adv.saga.travelTo(id)) { [x, z] = g.adv.saga.travelTo(id); } else if (id === 'hollow' && g.story && g.adv.s.found?.hollow) { [x, z] = g.adv.hollowSpot(); } else { const c = this.camps.find(c => c.id === id); if (!c || !this.s.found[id]) return; [x, z] = freeSpot(c.pos.x, c.pos.z, 2, 10); yaw = Math.atan2(c.pos.x - x, c.pos.z - z) + Math.PI; }
    if (g.story && g.adv.locked(x, z)) return g.ui.toast('A crimson storm blocks the way there', { kind: 'warn' });
    this.traveling = true; g.ui.closeMenu();
    try { await g.ui.fade(1, g.ui3.fast ? 0 : 300); await this.warp(x, z, yaw, 2500); }
    catch (e) { console.warn('travel failed', e); this.burst = false; }
    finally { this.traveling = false; g.ui.fade(0, 500); g.lockPointer(); }
  }
  async warp(x, z, yaw = 0, limit = 0) {
    const g = this.g, P = g.player; if (g.cine) { g.cine = null; g.cam.override = null; g.ui.setLetterbox(false); g.ui.showHud(true); g.bossMoodTarget = 0; for (const A of this.alphas) this.drop(A); } if (g.battle) g.endBattle('flee'); P.clearMount(); g.recall(true); for (const sl of [...this.slots, ...this.lairs, ...this.roamers]) { this.drop(sl); if (sl.x4) sl.cur = null; }
    P.place(x, z, yaw + Math.PI); g.adv.safe = [x, z]; g.adv.curMusic = null; g.cam.yaw = yaw; g.cam.pitch = 0.13; g.snapCam = true; g.world.forestAmt = undefined; g.zone = '';
    g.world.camera.position.copy(P.pos); await this.settle(limit); g.sendOut(true);
  }
  async jump(name) {
    const g = this.g; if (g.adv.isJump(name)) return g.adv.jump(name); if (g.story) g.adv.leaveJump(); let J = JUMPS[name]; if (!J) { const p = POIS.find(p => p.id === name); const sp = SPECIES[name]; J = p ? { poi: name } : sp && !sp.base ? { species: name, t: sp.time === 'n' ? 22 : 11, w: sp.weather } : JUMPS.coast; }
    const s = this.s; s.allMounts = true; g.timers = []; g.flags.fought = g.flags.noticed = g.flags.rode = 1;
    g.recall(true); g.party = ['greninja', 'tyranitar', 'gardevoir', 'volcarona', 'garchomp', 'dragonite'].map(id => makeMon(id, 45)); g.party.forEach(m => g.dex[m.id] = { seen: true, caught: true, count: 1 }); g.lead = 0;
    Object.assign(g.inv, { poke: 30, great: 20, ultra: 20, dusk: 10, net: 10, quick: 10, master: 1, potion: 10, hyper: 8, revive: 5, fullheal: 5, candy: 5 });
    const sky = g.world.sky; sky.time = J.t ?? 11; sky.envT = -99; if (J.w) { sky.auto = false; sky.setWeather(J.w, true); }
    let tx, tz, x, z; const face = (a, b) => { tx = a; tz = b; };
    const around = (cx, cz, r, a = 0, skip, spread) => { face(cx, cz); [x, z] = vantage(cx, cz, r, a, skip, spread); }; let pitch = 0.1, surf = false;
    if (J.poi) { const S = SITES[J.poi], C = CLIFFS.find(c => c.id === J.poi);
      if (C) { const a = Math.atan2(-Math.cos(C.a), -Math.sin(C.a)); if (C.lava) { face(C.x, C.z); const K = SITES.caldera, ka = Math.atan2(C.x - K.x, C.z - K.z) + 0.9; x = K.x + Math.sin(ka) * 12; z = K.z + Math.cos(ka) * 12; pitch = -0.05; const A = this.alphas.find(A => A.id === 'groudon'); if (A) A.cool = g.time + 20; } else around(C.x, C.z, C.kind === 'falls' ? 34 : 28, a, 16, 0.7); pitch = C.kind === 'falls' ? -0.12 : 0.02; }
      else if (J.poi === 'lighthouse') { face(S.x, S.z); const t = trails.find(t => t.id === 'shore').pts; [x, z] = t[t.length - 8]; pitch = -0.15; }
      else if (J.poi === 'tidepool') { around(S.x + 20, S.z + 50, 55, Math.PI + 0.3, 30, 0.8); pitch = 0.02; }
      else { const big = POIS.find(p => p.id === J.poi).kind === 'camp'; around(S.x, S.z, J.r || (big ? S.r * 0.6 : S.r + 10), J.a ?? this.lm.entryAngle(S), big ? 6 : 12); if (J.poi === 'belfry') pitch = -0.1; } }
    else if (J.boss) { const A = this.alphas.find(a => a.id === J.boss); face(A.x, A.z); x = A.x + Math.sin(A.entry) * 18; z = A.z + Math.cos(A.entry) * 18; }
    else if (J.lair) { const sl = this.lairs.find(l => l.id === J.lair); if (SPECIES[J.lair].water) { face(sl.x, sl.z); [x, z] = waterSpot(sl.x, sl.z, 16, 40, -2.5); surf = true; pitch = 0.35; }
      else if (sl.id === 'yveltal') { face(sl.x, sl.z); [x, z] = trailPts('belfry', false, 1).find(p => dist(SITES.belfry, p[0], p[1]) < 38); } else around(sl.x, sl.z, 13, sl.yaw, 2); }
    else if (J.roamer) { const sl = this.roamers.find(r => r.id === J.roamer); sl.leg = J.leg ?? Math.floor(sl.route.length * 0.3); [sl.x, sl.z] = sl.route[sl.leg]; if (SPECIES[J.roamer].behavior === 'soar') { [x, z] = freeSpot(sl.x, sl.z, 0, 60); face(x, z - 50); pitch = -0.15; } else { face(sl.x, sl.z); const q = sl.route[sl.leg + 4] || sl.route[sl.leg - 4]; [x, z] = q; } }
    else if (J.species) { const sl = this.slots.find(l => l.id === J.species); if (SPECIES[J.species].water) { face(sl.x, sl.z); [x, z] = freeSpot(sl.x, sl.z, 10, 160, Math.PI); } else around(sl.x, sl.z, 16); }
    else { [x, z] = J.at; face(...J.look); if (J.shiny) { for (const sl of this.slots) if (Math.hypot(sl.x - x, sl.z - z) < 80) sl.t = 120; } }
    const yaw = Math.atan2(x - tx, z - tz);
    await this.warp(x, z, yaw); g.cam.pitch = pitch; if (surf) { g.player.toggleMount('lapras'); g.player.yaw = yaw + Math.PI; }
    for (const sl of [...this.lairs, ...this.roamers]) if (sl.c && sl.c.flying && (sl.id === J.lair || sl.id === J.roamer)) { const c = sl.c; const a = Math.atan2(x - tx, z - tz) + (J.lair ? 0.5 : 0); const fx = x - Math.sin(a) * 36, fz = z - Math.cos(a) * 36; c.orbit = 0; c.home.set(fx - 55, 0, fz); c.pos.set(fx, 0, fz); c.alt = 16; c.yaw = a + 1.2; c.sync(0); c.flyY = c.pos.y; g.cam.yaw = a; g.cam.pitch = -0.22; g.player.yaw = a + Math.PI; }
    for (const sl of this.lairs) if (sl.c && sl.id === J.lair && !sl.c.flying) { sl.c.yaw = Math.atan2(x - sl.x, z - sl.z) + (sl.c.sp.water ? 1.1 : 0); sl.c.graceT = 6; sl.c.timer = 5; }
    if (J.roamer) { const sl = this.roamers.find(r => r.id === J.roamer); if (sl.c && !sl.c.flying) sl.c.restT = 6; }
    if (J.fly) { s.mounts.fly = J.fly; await loadModel(J.fly); g.player.toggleMount(J.fly); g.player.pos.y += 45; g.player.takeoff = 0; g.cam.pitch = 0.2; }
    if (J.shiny) { const ids = ['tyranitar', 'gardevoir', 'umbreon', 'lucario', 'ninetales']; await Promise.all(ids.map(loadModel)); ids.forEach((id, i) => { const a = yaw + Math.PI + (i - 2) * 0.32; const c = this.make(id, x + Math.sin(a) * 13, z + Math.cos(a) * 13, { shiny: true, ground: true }); c.yaw = a + Math.PI; c.graceT = 40; c.timer = 8; c.sp = { ...c.sp, temper: 'calm' }; }); }
    return J;
  }

  // ------------------------------------------------------------ map & compass
  markers(mk) {
    if (!this.on) return []; const P = this.g.player.pos, out = [];
    const near = (l, n, max) => l.map(o => [dist(P, o.x, o.z), o]).filter(e => e[0] < max).sort((a, b) => a[0] - b[0]).slice(0, n).map(e => e[1]);
    if (!this.g.story || this.g.adv.s.done) for (const A of near(this.alphas.filter(a => !a.x4 && (!this.s.alphas[a.id] || a.rematch)), 1, 700)) out.push(mk(A, 'boss'));
    for (const c of near(this.camps.map(c => c.pos), 1, 500)) out.push(mk(c, 'camp'));
    for (const r of this.roamers) if (r.c) out.push(mk(r.c.pos, 'target'));
    for (const l of this.lairs) if (l.c) out.push(mk(l.c.pos, 'target'));
    for (const s of near(this.shards, 1, 70)) out.push(mk(s, 'star'));
    if (this.g.story && this.g.adv.x4) out.push(...this.g.adv.saga.compass(mk));
    return out;
  }
  mapPois(uv) {
    const s = this.s, out = [];
    for (const p of POIS) { const A = this.alphas.find(a => SPECIES[a.id].alpha === p.id); const found = !!s.found[p.id];
      out.push({ ...uv(p), id: p.id, label: p.name, kind: p.kind === 'boss' ? (A ? 'boss' : 'pin') : p.kind === 'camp' ? 'camp' : p.kind === 'falls' ? 'lake' : 'pin', minor: p.kind !== 'camp' && p.kind !== 'boss', found, desc: p.kind === 'boss' ? (A ? `${p.desc} Home of ${SPECIES[A.id].name}.` : `${p.desc} Conquered.`) : p.desc, travel: p.kind === 'camp' && found }); }
    for (const r of this.roamers) if (this.available(r.id) && !this.g.dex[r.id]?.caught && r.t <= 0) out.push({ ...uv(r), label: SPECIES[r.id].name, kind: 'target', minor: true, found: true, desc: 'A roaming legendary Pokémon.' });
    return out.sort((a, b) => !!b.travel - !!a.travel);
  }
  menu() {
    return { inv: this.g.inv, quests: this.quests(), mounts: Object.keys(MOUNTS).map(k => ({ id: k, kind: MOUNTS[k].kind, speed: MOUNTS[k].speed[1], open: this.mounts().includes(k), sel: this.mountFor(MOUNTS[k].kind) === k, ...(this.g.story ? { hint: this.g.adv.mountHint(k) } : {}) })),
      travel: [{ id: 'base', name: 'Base Camp', open: true }, ...this.camps.map(c => ({ id: c.id, name: c.name, open: !!this.s.found[c.id] }))], inBattle: !!this.g.battle, shards: [count(this.s.shards), this.shardSpots.length] };
  }
}
