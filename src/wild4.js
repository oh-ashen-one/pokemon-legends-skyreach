// Rotating wild spawns for the expanded roster, and unloading of models left behind.
import SITES4 from './sites4.json';
import { famKey, SPECIES, X4_IDS, ALL_IDS, BASE_IDS, REGIONS, RARITY, EVOS, PREVO, evoRoot, formAt } from './data.js';
import { MODELS, modelReady, unloadModel } from './models.js';
import { MOUNTS } from './player.js';
import { L, lakeDist, BIOMES } from './terrain.js';
import { rng, rand } from './util.js';

const WEIGHT = { c: 4, u: 2.6, r: 1.5, e: 0.8 };
// Which types favour each kind of weather.
const WX_TYPES = { rain: ['water', 'grass', 'bug'], storm: ['electric', 'dragon', 'water', 'flying'], fog: ['ghost', 'dark', 'psychic', 'poison'], cloudy: ['steel', 'normal', 'fairy', 'ice'], clear: ['fire', 'ground', 'rock', 'grass', 'fighting'] };
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
export const PHASES = ['dawn', 'day', 'dusk', 'night'];
export const phaseOf = t => t >= 5 && t < 8 ? 'dawn' : t >= 8 && t < 17 ? 'day' : t >= 17 && t < 20 ? 'dusk' : 'night';
export const ROTATE_S = 360; // seconds between rotations of the active cast
export const KEEP_MODELS = 28, IDLE_S = 25;

// The chapter (0-based) from which a species starts appearing. 9 = postgame.
export function unlockAt(id) {
  const s = SPECIES[id]; if (s.rarity === 'l') return 9; if (!s.gen4) return 0;
  const r = RARITY[s.rarity].rank, h = hash(famKey(id)) % 10;
  if (r >= 3) return 5 + h % 5 > 8 ? 9 : 5 + h % 3;
  if (r === 2) return h < 4 ? 0 : h < 8 ? 3 : 6;
  return h < 7 ? 0 : h < 9 ? 2 : 4;
}
// Each family keeps a favourite time of day.
export const favPhase = id => { const s = SPECIES[id]; return s.time === 'n' ? 'night' : s.time === 'd' ? (hash(famKey(id)) % 3 ? 'day' : 'dawn') : PHASES[hash(famKey(id) + 'p') % 4]; };

export class Wild4 {
  constructor(X) { this.X = X; this.g = X.g; this.t = 0; this.unloaded = 0; this.pinned = new Set(); }
  get on() { return !!this.g.x4on; }

  // One evenly spaced set of spawn points over every habitat, shared by old and new species.
  layout() {
    if (this._layout) return this._layout;
    const X = this.X, r = rng(4040), out = [], all = ALL_IDS.filter(id => { const s = SPECIES[id]; return s.rarity !== 'l' && !s.water && !s.alpha && !s.final && !s.boss; });
    this.pools = {}; this.cand = {};
    const avoid = Object.entries(SITES4).filter(([k]) => !k.startsWith('q_')).map(([k, p]) => [p[0], p[1], k[0] === 'w' ? 42 : 26]);
    const clear = (x, z) => !avoid.some(a => Math.abs(a[0] - x) < a[2] && Math.hypot(a[0] - x, a[1] - z) < a[2]);
    for (const reg in REGIONS) this.cand[reg] = X.cand[reg].land.filter(p => clear(p[0], p[1]));
    // Open ground the original layout skipped: the central meadow, the outer valley and the whole lakeshore.
    for (let i = 0; i < 9000; i++) { const x = -460 + r() * 920, z = -200 + r() * 660, reg = X.region(x, z); if (BIOMES[reg] || reg === 'mountain') continue;
      if (Math.hypot(x - L.camp.x, z - L.camp.z) < 40 || Math.hypot(x - L.dock.x, z - L.dock.z) < 20 || Math.hypot(x - L.island.x, z - L.island.z) < 30 || !clear(x, z) || !X.ok(x, z)) continue; this.cand[reg].push([x, z]); }
    for (let i = 0; i < 1500; i++) { const a = r() * 6.283, d = 80 + r() * 60, x = L.ruins.x + Math.cos(a) * d, z = L.ruins.z + Math.sin(a) * d; if (!BIOMES[X.region(x, z)] && clear(x, z) && X.ok(x, z)) this.cand.ruins.push([x, z]); }
    for (let i = 0; i < 2500; i++) { const a = r() * 6.283, d = 110 + r() * 110, x = L.lake.x + Math.cos(a) * d, z = L.lake.z + Math.sin(a) * d * 1.2; const k = lakeDist(x, z); if (k > 4 && k < 45 && !BIOMES[X.region(x, z)] && Math.hypot(x - L.dock.x, z - L.dock.z) > 20 && clear(x, z) && X.ok(x, z)) this.cand.lake.push([x, z]); }
    for (const reg in REGIONS) {
      const ids = all.filter(id => SPECIES[id].biome === reg || SPECIES[id].also?.includes(reg)); this.pools[reg] = ids; if (!ids.length) continue;
      let pool = this.cand[reg]; if (!pool.length) continue; if (pool.length > 900) { const st = pool.length / 900; pool = Array.from({ length: 900 }, (_, i) => pool[Math.floor(i * st)]); }
      const want = Math.min(pool.length, Math.max(14, Math.min(BIOMES[reg] ? 56 : reg === "ruins" ? 24 : 44, Math.round(ids.length * 1.1))));
      const gapTo = p => out.reduce((m, o) => Math.abs(o.x - p[0]) < 30 ? Math.min(m, Math.hypot(o.x - p[0], o.z - p[1])) : m, 1e9);
      pool = pool.filter(p => gapTo(p) > 26); if (!pool.length) continue;
      const pts = [pool[Math.floor(r() * pool.length)]], md = pool.map(p => Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]));
      while (pts.length < want) { let bi = 0; for (let i = 1; i < pool.length; i++) if (md[i] > md[bi]) bi = i; if (md[bi] < 26) break; const p = pool[bi]; pts.push(p); for (let i = 0; i < pool.length; i++) md[i] = Math.min(md[i], Math.hypot(p[0] - pool[i][0], p[1] - pool[i][1])); }
      // Each family favours its own corner of the habitat, so walking across it shows different Pokémon.
      const homes = ids.filter(id => SPECIES[id].biome === reg), roots = [...new Set(ids.map(evoRoot))];
      const turf = {}; roots.forEach((f, i) => turf[f] = pts[(i * 7 + hash(f)) % pts.length]);
      const reach = BIOMES[reg] ? 130 : 150;
      pts.forEach((p, i) => { const near = ids.filter(id => { const t = turf[evoRoot(id)]; return Math.hypot(t[0] - p[0], t[1] - p[1]) < reach; });
        out.push({ id: homes[i] || ids[i % ids.length], x: p[0], z: p[1], reg, home: false, alts: ids, near: new Set(near), x4: true, k: i }); });
    }
    return this._layout = out;
  }
  homeOf(id) { const l = this.layout(), s = SPECIES[id]; const c = l.filter(o => o.reg === s.biome); return c.find(o => o.id === id) || c.find(o => o.near.has(id)) || c[hash(id) % Math.max(1, c.length)] || l[0]; }

  get tier() { return this.g.story ? (this.g.adv.s.free ? 9 : this.g.adv.tier) : 9; }
  get epoch() { return Math.floor(this.g.playTime / ROTATE_S); }
  open(id) { return unlockAt(id) <= this.tier; }
  weight(id) {
    const s = SPECIES[id], sky = this.g.world.sky, w = sky.weather || 'clear'; let k = WEIGHT[s.rarity] || 1;
    const ph = phaseOf(sky.time), fav = favPhase(id); if (fav === ph) k *= 4; else if ((fav === 'night') !== (ph === 'night')) k *= 0.5;
    if (!s.gen4) k *= 0.8; else if (s.gen6) k *= 1.25;
    if (s.wx) k *= s.wx === w || (s.wx === 'rain' && w === 'storm') ? 6 : 0.5;
    else if (WX_TYPES[w]?.some(t => s.types.includes(t))) k *= 1.6;
    // A rotating cast: about half of each region's families are out at any one time.
    if ((hash(famKey(id)) + this.epoch + Math.floor(this.tier / 2)) % 2) k *= 0.15; else k *= 1.8;
    if (unlockAt(id) > 0 && this.tier - unlockAt(id) < 2) k *= 2; // newcomers show up often
    if (!this.g.dex[id]?.seen) k *= 1.4;
    if (this.g.w6) k *= this.g.w6.weight(id);
    return k;
  }
  pick(sl) {
    const X = this.X, g = this.g; let lv = g.story ? g.adv.wildLevel(SPECIES[sl.id], sl.x, sl.z) : X.levelFor(SPECIES[sl.id]);
    const live = new Set(); for (const o of X.slots) { const id = o.c?.id || o.cur; if (id && o !== sl) live.add(evoRoot(id)); }
    if (sl.pin) { const id = sl.pin; sl.pin = null; return id; }
    let tot = 0; const opts = [];
    for (const id of sl.alts) {
      if (!this.open(id) || !X.available(id)) continue;
      const p = PREVO[id], S = SPECIES[id]; if (g.story && p && lv + 6 < (p.lv || 24)) continue; // too young for this form
      if (g.story && EVOS[id]?.[0].lv && lv > EVOS[id][0].lv + 8 && !EVOS[id].some(e => e.stone)) continue;
      if (S.base && lv < S.levels[0] - 6) continue;
      let k = this.weight(id) * (S.biome === sl.reg ? 1.5 : 1) * (sl.near?.has(id) ? 4 : 1) * (live.has(evoRoot(id)) ? 0.08 : 1) * (S.weather ? 5 : 1); if (modelReady(id)) k *= 1.3;
      tot += k; opts.push([id, tot]);
    }
    if (!opts.length) { const any = sl.alts.filter(id => this.open(id) && X.available(id) && !SPECIES[id].base); return any.length ? formAt(any[Math.floor(rand() * any.length)], lv + 6) : null; } const v = rand() * tot; return (opts.find(o => v <= o[1]) || opts[0])[0];
  }
  // Legendaries that aren't tied to a quest wander their home region in the postgame.
  legends() {
    const out = [], used = {};
    for (const id of X4_IDS) { const s = SPECIES[id]; if (s.rarity !== 'l') continue; const pool = this.X.cand[s.biome]?.land?.length ? this.X.cand[s.biome].land : this.X.cand.meadow.land; const n = used[s.biome] = (used[s.biome] || 0) + 1;
      const p = pool[(hash(id) + n * 97) % pool.length]; out.push({ id, x: p[0], z: p[1], c: null, t: 0, yaw: 0, x4: true }); }
    return out;
  }
  legendOpen(id) { const g = this.g; if (!g.story) return true; return g.adv.legendOpen ? g.adv.legendOpen(id) : g.adv.s.done; }

  // Free models nobody has used for a while.
  sweep(dt, force) {
    const g = this.g; this.t -= dt; if (this.t > 0 && !force) return; this.t = 4;
    const keep = new Set([...g.party.map(m => m.id), ...Object.keys(MOUNTS), 'rayquaza', ...this.pinned]);
    for (const sl of this.X.slots) if (sl.cur && !sl.c) keep.add(sl.cur);
    const T = g.adv.fight; if (T) for (const m of [...T.team, ...(T.duo?.team || [])]) keep.add(m.id);
    for (const q of g.growth.queue) { keep.add(q.mon.id); if (q.evo) keep.add(q.evo.to); }
    for (const id of g.adv.keepModels?.() || []) keep.add(id);
    const now = performance.now() / 1000, idle = [];
    for (const id in MODELS) { const M = MODELS[id]; if (!SPECIES[id] || SPECIES[id].base || keep.has(id) || M.users > 0) continue; idle.push([M.used || 0, id]); }
    idle.sort((a, b) => a[0] - b[0]);
    const over = idle.length - (force ? 0 : KEEP_MODELS);
    idle.forEach(([t, id], i) => { if (force || (now - t > IDLE_S && (i < over || now - t > IDLE_S * 4))) { unloadModel(id); this.unloaded++; } });
  }
}
