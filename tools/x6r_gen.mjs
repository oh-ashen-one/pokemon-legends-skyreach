// Generates work/x6r/stage/data/roster6.json and stages models, art, shiny art and icons.
// node tools/x6r_gen.mjs   (NOASSETS=1 to only rewrite the JSON, SHOW=1 to print a table)
import fs from 'node:fs'; import sharp from 'sharp';
import { W, SA, SD, BASE, DB, SIG, WEATHERS, readJSON, loadGame, clamp, hash, kebab, isLegend, isStarter, learnPath, OLD_EVOS, SEASONS } from './x6r_lib.mjs';

const { MOVES: M, SPECIES, REGIONS, BEHAVIORS } = await loadGame();
const st = readJSON(`${W}/state.json`); const IDS = st.sel.filter(id => st.src[id]);
const OLD = OLD_EVOS, NEWEV = readJSON(`${SD}/evos6.json`);
const EV = {}; for (const src of [OLD, NEWEV]) for (const f in src) EV[f] = [...(EV[f] || []), ...src[f]];
const PARENT = {}; for (const f in EV) for (const e of EV[f]) PARENT[e.to] = f;
const rootOf = id => { while (PARENT[id]) id = PARENT[id]; return id; };
const depth = id => PARENT[id] ? 1 + depth(PARENT[id]) : 0;
const line = id => [id, ...(EV[id] || []).flatMap(e => line(e.to))];
const D = {}, L = {}, Q = {};
for (const id of IDS) { D[id] = readJSON(`${W}/dex/${id}.json`); L[id] = readJSON(learnPath(id)); Q[id] = readJSON(`${W}/qa/${id}.json`); }
const info = id => D[id] || SPECIES[id];
const bst = id => info(id).stats.reduce((a, b) => a + b, 0);
const oldDims = { ...readJSON('work/x2/pv.json', {}), ...readJSON('work/x3/evo/sheet.json', {}) };
for (const id in SPECIES) if (!oldDims[id] && fs.existsSync(`work/x4/qa/${id}.json`)) oldDims[id] = readJSON(`work/x4/qa/${id}.json`);

// ---------- stage ----------
function stage(id) { // 'base' | 'mid' | 'final' | 'single'
  const up = !!EV[id], down = !!PARENT[id];
  if (up && down) return DB[PARENT[id]].baby ? 'base' : 'mid';
  if (up) return 'base'; if (down) return DB[PARENT[id]].baby && bst(id) < 400 ? 'base' : 'final';
  return 'single';
}
const young = id => ['base', 'mid'].includes(stage(id)) && !isLegend(id);
const lineTop = id => Math.max(...line(rootOf(id)).map(bst));

// ---------- rarity ----------
const R = ['c', 'u', 'r', 'e'];
function rarity(id) {
  if (isLegend(id)) return 'l';
  const d = D[id], b = bst(id), top = lineTop(id), s = stage(id);
  const scarce = clamp((Math.log(255) - Math.log(Math.max(3, d.rate))) / Math.log(255 / 25), 0, 1.3); // 0 common .. 1 rare
  let v;
  const rootRate = info(rootOf(id)).rate || d.rate; const sc0 = clamp(Math.log(255 / Math.max(3, rootRate)) / Math.log(255 / 25), 0, 1.3);
  if (s === 'base') v = scarce * 0.7 + (top - 500) / 90 + (b - 310) / 200 - 0.1 + (isStarter(id) ? -0.8 : 0);
  else if (s === 'mid') v = 0.85 + sc0 * 0.4 + (top - 520) / 120 + (b - 400) / 250;
  else v = 1.0 + (b - 480) / 55 + (s === 'single' ? scarce : sc0) * 0.8 + (s === 'single' ? 0.2 : 0) + (hash(id + 'rar') - 0.5) * 0.5;
  if (s === 'base' || s === 'mid') v = Math.min(v, s === 'base' ? 1.4 : top >= 590 ? 2 : 1.4);
  else if (b < 545) v = Math.min(v, 2.3);
  let r = clamp(Math.round(v), 0, 3);
  if (s !== 'base' && s !== 'mid' && b >= 570) r = 3;
  const p = PARENT[id]; if (p && OUT[p]) r = Math.max(r, R.indexOf(OUT[p].rarity));
  return R[r];
}

// ---------- habitat ----------
const AFF = {
  normal: { meadow: 5, forest: 2.5, foothills: 1.6, ruins: 1.5, mountain: 1, coast: 1, snow: 1.6 },
  fire: { foothills: 5, volcano: 5.5, canyon: 1.5 },
  water: { lake: 5.5, coast: 5, swamp: 2 },
  electric: { meadow: 4, ruins: 3, mountain: 2.5, coast: 1.5, foothills: 1.5 },
  grass: { forest: 5, meadow: 4, swamp: 1.2 },
  ice: { snow: 9 },
  fighting: { foothills: 3.5, mountain: 4, ruins: 3, canyon: 2, snow: 1.5 },
  poison: { swamp: 5, forest: 2, grave: 2, ruins: 1.5, volcano: 1.2 },
  ground: { canyon: 5, foothills: 3, volcano: 2.5, mountain: 1.5, swamp: 0.8 },
  flying: { meadow: 3, mountain: 3.5, coast: 3, foothills: 2, forest: 1.5 },
  psychic: { ruins: 5, meadow: 2.5, forest: 2.5, grave: 1 },
  bug: { forest: 5, meadow: 3, swamp: 2.5 },
  rock: { canyon: 5, mountain: 4, foothills: 2.5, volcano: 2.8 },
  ghost: { grave: 6, ruins: 3.5, forest: 1.5, swamp: 1.2 },
  dragon: { mountain: 4.5, canyon: 3, volcano: 3.8, foothills: 1.5 },
  dark: { grave: 4, forest: 2.5, canyon: 2.5, swamp: 2, ruins: 2, volcano: 1.5, foothills: 1.5 },
  steel: { mountain: 4, ruins: 3.5, canyon: 3, volcano: 3, snow: 2.2 },
  fairy: { meadow: 4.5, forest: 3.5, ruins: 2.5, mountain: 1 },
};
const HAB = { grassland: { meadow: 3, foothills: 1 }, forest: { forest: 3.5 }, 'waters-edge': { lake: 3, swamp: 1 }, sea: { coast: 4 }, cave: { ruins: 2, canyon: 2, mountain: 1.5 }, mountain: { mountain: 3, foothills: 2 }, 'rough-terrain': { canyon: 3, foothills: 1.5, volcano: 1 }, urban: { ruins: 3, meadow: 1 }, rare: { ruins: 1.5 } };
const WORDS = [[/volcan|magma|lava|crater|scorch/i, { volcano: 3 }], [/mushroom|fungus|fungi/i, { swamp: 2, forest: 2 }], [/\brain/i, { swamp: 2, lake: 1 }], [/guardian of the sea|bottom of the sea|deep sea|seafloor|ocean floor/i, { coast: 5 }], [/desert|sand(storm|y| dune)|arid|canyon/i, { canyon: 3 }], [/swamp|marsh|\bbog|\bmud|sludge|filth|sewage|pollut|\bdamp|slimy|gooey|mucus|mucous/i, { swamp: 3 }],
  [/\b(seas?|ocean|beach|seashore|coast|coral|seaside)\b/i, { coast: 3 }], [/\b(lake|river|pond|stream|fresh ?water)/i, { lake: 2.5 }], [/forest|woods|jungle|tree/i, { forest: 1.5 }],
  [/meadow|field|plain|prairie|grassland|flower/i, { meadow: 1.5 }], [/ruins|abandoned|mansion|tower|temple|treasure|power plant/i, { ruins: 2 }], [/grave|cemeter|spirit|soul|curse/i, { grave: 1.5 }],
  [/mountain|cliff|summit|crag/i, { mountain: 1.5 }], [/snow|glacier|freez|frigid|blizzard/i, { snow: 2.5 }], [/\b(caves?|caverns?|underground|tunnels?)\b/i, { canyon: 1.2, ruins: 1 }]];
const BIOMES = Object.keys(REGIONS);
function affinity(id) {
  const d = info(id), a = Object.fromEntries(BIOMES.map(b => [b, 0]));
  d.types.forEach((t, i) => { for (const [b, v] of Object.entries(AFF[t] || {})) a[b] += v * (i ? 0.8 : 1); });
  if (d.types.includes('ice')) for (const b of BIOMES) if (b !== 'snow') a[b] *= b === 'mountain' ? 0.8 : 0.25;
  if (d.types.includes('ice')) a.mountain += 2;
  for (const [b, v] of Object.entries(HAB[d.habitat] || {})) a[b] += v;
  const text = d.text || d.flavor || ''; for (const [re, o] of WORDS) { const n = (text.match(new RegExp(re.source, 'gi')) || []).length; if (n) for (const [b, v] of Object.entries(o)) a[b] += v * Math.min(1.3, 0.5 + n * 0.25); }
  if (isLegend(id)) { a.ruins += 2; a.mountain += 2; a.meadow -= 1.5; a.foothills -= 1.5; }
  if (d.shape === 'fish' && !d.types.includes('fire')) { a.coast += 2; a.lake += 2; }
  if (d.types.includes('fire')) { a.snow = a.lake = a.coast = -5; }
  else if (d.types.some(t => ['grass', 'bug', 'fairy', 'ice'].includes(t))) a.volcano = Math.min(a.volcano, 0) - 3;
  if (d.types.includes('grass')) a.canyon -= 2;
  if (d.types.includes('water') && !d.types.includes('fire')) a.volcano = -5;
  return a;
}
const load = Object.fromEntries(BIOMES.map(b => [b, 0])); for (const id in SPECIES) load[SPECIES[id].biome] += 0.6;
const quota = (IDS.length + Object.keys(SPECIES).length * 0.6) / BIOMES.length;
const crowd = b => 5 * (load[b] / quota) ** 2;
const fams = {}; for (const id of IDS) (fams[rootOf(id)] ||= []).push(id);
const BIOME = {}, ALSO = {};
const PIN_BIOME = { minccino: 'meadow', marshadow: 'grave', 'tapu-koko': 'coast', lunala: 'grave', necrozma: 'snow', zekrom: 'swamp', jirachi: 'meadow', latios: 'coast', kartana: 'forest', ferroseed: 'ruins' };
const PIN_SEASON = { celebi: 'spring', deerling: 'spring', popplio: 'summer', 'tapu-koko': 'summer', suicune: 'winter', kyurem: 'winter', pumpkaboo: 'autumn', jirachi: 'summer' };
const famAff = {};
for (const [r, mem] of Object.entries(fams)) { const a = Object.fromEntries(BIOMES.map(b => [b, 0])); const all = line(r); for (const m of all) { const x = affinity(m); for (const b of BIOMES) a[b] += x[b] / all.length; } famAff[r] = a; }
const spread = r => { const v = Object.values(famAff[r]).sort((a, b) => b - a); return v[0] - v[2]; };
for (const r of Object.keys(fams).sort((a, b) => spread(b) - spread(a) || (a < b ? -1 : 1))) {
  const mem = fams[r].sort((a, b) => depth(a) - depth(b)); const all = line(r); const anchor = all.find(m => SPECIES[m]);
  const pick = (id, near, w) => { const own = affinity(id), fa = famAff[r]; const lvl = young(id) ? 0 : 1;
    return BIOMES.map(b => { let s = own[b] * 0.5 + fa[b] * 0.6 - crowd(b) * (near === b ? 0.5 : 1) + hash(r + b) * 0.8;
      if (own[b] < 1.5 && fa[b] < 1.5 && near !== b) s -= 6; if (own[b] < 0) s -= 6;
      if (near === b) s += w; const g = REGIONS[b].lv[0];
      if (!isLegend(id)) s += lvl ? (g - 20) * 0.08 : (20 - g) * (isStarter(id) ? 0.25 : 0.12);
      return [b, s]; }).sort((x, y) => y[1] - x[1]); };
  let home = anchor ? SPECIES[anchor].biome : null;
  for (const id of mem) {
    const near = BIOME[PARENT[id]] || SPECIES[PARENT[id]]?.biome || home;
    const ranked = pick(id, near, anchor && !BIOME[PARENT[id]] ? 6 : 4.5);
    BIOME[id] = PIN_BIOME[id] || PIN_BIOME[r] || ranked[0][0]; home ||= BIOME[id]; load[BIOME[id]]++;
  }
}
// secondary habitats
const load2 = { ...load };
for (const id of IDS) {
  if (isLegend(id)) continue; const a = affinity(id), r = rootOf(id); const n = hash(r + 'also') < 0.3 ? 0 : hash(id + 'also2') < 0.7 ? 1 : 2;
  const c = BIOMES.filter(b => b !== BIOME[id] && a[b] >= 2.5 && (!D[id].types.includes('ice') || b === 'snow' || b === 'mountain')).map(b => [b, a[b] - 4 * (load2[b] / (quota * 1.6)) + hash(r + b + 'x')]).sort((x, y) => y[1] - x[1]).slice(0, n).map(x => x[0]);
  for (const b of c) load2[b]++; if (c.length) ALSO[id] = c;
}

// ---------- behaviour ----------
const BEH = { normal: { wander: 2.5, play: 2, scurry: 1.5, graze: 1.5, herd: 1.5, daze: 0.5 }, fire: { prowl: 3, wander: 2, patrol: 1 }, water: { wander: 3, play: 2.5, guard: 1 }, electric: { scurry: 3.5, play: 2, patrol: 1 }, grass: { graze: 4, wander: 1.5, play: 1 }, ice: { wander: 3, guard: 2, prowl: 1.5 },
  fighting: { train: 6, guard: 1 }, poison: { lurk: 3.5, prowl: 2, wander: 1.5 }, ground: { wander: 2.5, lurk: 2, guard: 2, prowl: 1.5 }, flying: { patrol: 3, wander: 2.5, scurry: 1 }, psychic: { meditate: 4.5, wander: 1.5, daze: 1 }, bug: { scurry: 3, wander: 2, guard: 1.5, lurk: 1 },
  rock: { guard: 4, wander: 2, prowl: 1 }, ghost: { haunt: 6, lurk: 1 }, dragon: { prowl: 4, guard: 2, wander: 1 }, dark: { prowl: 4, lurk: 3 }, steel: { guard: 4, patrol: 2.5 }, fairy: { play: 4, wander: 2, meditate: 1 } };
const argmax = o => Object.entries(o).sort((a, b) => b[1] - a[1])[0][0];
function behavior(id) {
  const d = D[id], [hp, at, df, sa, sd, sp] = d.stats, b = bst(id), y = young(id), leg = isLegend(id), t = d.text || d.flavor;
  const s = {}; const add = (k, v) => s[k] = (s[k] || 0) + v;
  d.types.forEach((ty, i) => { for (const [k, v] of Object.entries(BEH[ty])) add(k, v * (i ? 0.7 : 1)); });
  const small = d.height <= 0.7, quad = d.shape === 'quadruped', rel = v => v / (b / 6);
  if (small) { add('scurry', 1.5); add('play', 1); add('patrol', -2); add('guard', -1); }
  if (y) { add('play', 1); add('wander', 1); add('scurry', 0.8); add('patrol', -2); add('prowl', -1); add('guard', -0.8); }
  if (rel(sp) > 1.25) { add('scurry', small ? 1.5 : 0.3); add('patrol', 1.2); add('prowl', 0.6); }
  if (rel(sp) < 0.7) { add('guard', 1.2); add('daze', 1.8); add('scurry', -3); add('patrol', -2); add('prowl', -1.5); }
  if (!small) add('scurry', d.height > 1.2 ? -3 : -1); if (!y && !small) { add('play', -1.2); add('patrol', 1); }
  if (rel(df) > 1.3) add('guard', 1.8);
  if (rel(at) > 1.25) add('prowl', 1.5);
  if (quad) { add('prowl', 0.6); add('herd', 1); add('graze', 0.5); add('meditate', -2); } else add('herd', -8);
  if (d.shape === 'humanoid') { add('train', 0.8); add('graze', -1.5); }
  if (['squiggle', 'tentacles'].includes(d.shape)) add('lurk', 1.2);
  if (d.shape === 'heads' || /\b(pair|family) of\b/i.test(d.flavor)) add('herd', 12);
  if (/herd|flock|pack|in groups|troops/i.test(t)) add('herd', quad ? 3 : 0.5);
  if (/playful|plays|mischie|prank|cheer|danc/i.test(t)) add('play', 1.5);
  if (/timid|coward|flee|runs away|skittish/i.test(t)) add('scurry', 1.5);
  if (/ambush|lies in wait|lurk|hides|burrow|waits for/i.test(t)) add('lurk', 2.5);
  if (/hunt|prey|predator|stalk/i.test(t)) add('prowl', 1.5);
  if (/guard|protect|defend/i.test(t)) add('guard', 1.5);
  if (rel(at) < 1.3 && /\blazy|laziness|laziest|lolls|loaf around|sprawled|sleeps (all day|virtually)|absent-minded|vacant|dim-witted|dimwitted|slow-witted|dopey|carefree|spaces out|dazed|oblivious|laid-back|easygoing/i.test(t)) add('daze', 4.5);
  if (/train|martial|discipline|wrestl/i.test(t)) add('train', 2);
  if (/meditat|levitat|float/i.test(t) && d.types.includes('psychic')) add('meditate', 1.5);
  if (leg) { add('guard', 3); add('patrol', quad || sp > 100 ? 3 : 0.5); add('scurry', -5); add('herd', -5); add('daze', -5); add('graze', -3); if (small) add('play', 2); }
  if (PARENT[id] && OUT[PARENT[id]]) add(OUT[PARENT[id]].behavior, 1);
  if (s.meditate > 0 && !d.types.includes('psychic') && !d.types.includes('fairy')) s.meditate = -9;
  for (const k in s) s[k] += hash(rootOf(id) + k) * 1.6;
  return argmax(s);
}
function temper(id, beh) {
  const d = D[id], [, at, df, sa, sd, sp] = d.stats, t = d.text || d.flavor, y = young(id);
  let v = (Math.max(at, sa) - (df + sd) / 2) / 40 - 0.3 + (bst(id) - 420) / 200; if (d.weight > 150) v += 0.8;
  for (const ty of d.types) v += (d.types.length > 1 ? 0.7 : 1) * ({ fighting: 1.2, dark: 1, dragon: 1, fire: 0.6, rock: 0.3, ground: 0.3, steel: 0.4, poison: 0.2, fairy: -0.8, normal: -0.4, psychic: -0.3, grass: -0.5, water: -0.3, bug: -0.2 }[ty] || 0);
  v += { prowl: 0.8, train: 0.8, guard: 0.4, patrol: 0.5, lurk: 0.3, play: -0.4, graze: -0.8, daze: -0.6, scurry: -0.6, meditate: -0.3 }[beh] || 0;
  if (/aggress|feroc|violen|savage|vicious|brutal|short temper|quick to anger|fierce|brutal|territorial|rampag|brutish|ill-tempered|short-tempered|quick-tempered|hot-tempered|ill temper/i.test(t)) v += 1;
  if (/timid|coward|shy|flee|docile|gentle|kind|meek|skittish|nervous|cries easily/i.test(t)) v -= 1;
  if (y) v -= 0.4; if (sp > 90 && d.height < 1) v -= 0.4;
  v += (hash(rootOf(id) + 'temper') - 0.5) * 0.8;
  if (isLegend(id)) return bst(id) < 450 ? 'calm' : v > 0.2 || (bst(id) >= 660) ? 'bold' : 'calm';
  if (d.weight > 150 && v < 0) v = 0;
  return v > 0.9 ? 'bold' : v < -1.2 ? 'shy' : 'calm';
}
function time(id) {
  const d = D[id], t = d.text || d.flavor, r = rootOf(id);
  for (const e of (EV[PARENT[id]] || []).filter(e => e.to === id)) if (e.time) return e.time;
  if (PARENT[id] && OUT[PARENT[id]] && D[PARENT[id]].types.join() === d.types.join()) return OUT[PARENT[id]].time;
  let n = 0, dy = 0;
  for (const ty of d.types) { n += { ghost: 2, dark: 2, poison: 0.6, psychic: 0.3 }[ty] || 0; dy += { grass: 1.6, flying: 1.2, bug: 0.8, fire: 0.6, normal: 0.5, fairy: 0.4 }[ty] || 0; }
  const cnt = re => Math.min(3, (t.match(re) || []).length);
  n += cnt(/\bnight|nocturnal|moonlight|full moon|crescent|after dark/gi) * 0.8; dy += cnt(/sunlight|sunshine|daytime|during the day|solar|bask/gi) * 0.8;
  const h = hash(r + 'time');
  if (n >= 2 && n - dy > 0.5 && h < 0.35 + n * 0.12) return 'n';
  if (dy >= 1.5 && dy - n > 0.5 && h < 0.2 + dy * 0.12) return 'd';
  return 'a';
}

// ---------- weather ----------
const WX = {};
{
  const sc = [];
  for (const id of IDS) {
    const d = D[id], t = d.text || d.flavor, has = x => d.types.includes(x); const o = { rain: 0, storm: 0, fog: 0, cloudy: 0, clear: 0 };
    if (has('water')) o.rain += 2; if (has('electric')) o.storm += 2.2; if (has('ghost')) o.fog += 2; if (has('ice')) o.fog += 1.2; if (has('psychic')) o.fog += 0.8;
    if (has('dark')) o.cloudy += 1.5; if (has('poison')) o.cloudy += 1; if (has('flying')) { o.storm += 0.8; o.cloudy += 0.8; } if (has('dragon')) o.storm += 1;
    if (has('grass')) o.clear += 1.6; if (has('fire')) o.clear += 1.3; if (has('ground')) o.clear += 0.8; if (has('bug')) o.rain += 0.6; if (has('steel')) o.cloudy += 1.6; if (has('fairy')) o.cloudy += 1; if (has('normal')) o.cloudy += 0.8; if (has('rock')) o.clear += 0.8; if (has('dark')) o.fog += 0.8;
    const cnt = re => Math.min(4, (t.match(re) || []).length);
    if (!has('fire') && !has('ground') && !has('rock')) o.rain += cnt(/\brain(s|y|fall|storms?)?\b|drizzle|downpour/gi) * 1.5;
    o.storm += cnt(/\bstorms?\b|thunderstorm|lightning|typhoon|hurricane|tornado|\bgales?\b/gi) * 1.2; o.fog += cnt(/\bfog(gy)?\b|\bmist(y|s)?\b/gi) * 1.5;
    o.cloudy += cnt(/\bclouds?\b|cloudy|overcast/gi) * 1.2; o.clear += cnt(/sunlight|sunshine|sunny|clear (day|sk)|sunbath|bask/gi) * 1.3;
    if (L[id].all['rain-dance'] && has('water')) o.rain += 0.3;
    for (const k in o) { if (!WEATHERS.includes(k)) delete o[k]; else if (o[k] > 0) o[k] += hash(rootOf(id) + k) * 1.5; }
    const k = argmax(o); if (o[k] > 0) sc.push([id, k, o[k] + (isLegend(id) ? 1 : 0)]);
  }
  sc.sort((a, b) => b[2] - a[2]); const want = Math.round(IDS.length * 0.15), cap = Math.ceil(want / 4), cnt = {};
  for (const [id, k] of sc) { if (Object.keys(WX).length >= want) break; if ((cnt[k] || 0) >= cap) continue; WX[id] = k; cnt[k] = (cnt[k] || 0) + 1; }
}

// ---------- seasons ----------
// One season per family, chosen by type and flavour text and balanced across the roster.
const SEASON = {};
{
  const SA_ = { grass: { spring: 4, summer: 1.5 }, fairy: { spring: 4, winter: 1 }, bug: { summer: 3, spring: 2.5 }, normal: { spring: 2, autumn: 2, summer: 1 }, flying: { spring: 2, autumn: 2.5, summer: 1 },
    fire: { summer: 4, autumn: 1.5 }, water: { summer: 3.5, winter: 1.5, spring: 1 }, electric: { summer: 3.5, winter: 1 }, ground: { summer: 2.5, autumn: 2.5 }, rock: { autumn: 3, summer: 1.5, winter: 1 },
    fighting: { summer: 2.5, autumn: 2.5 }, dragon: { summer: 2, autumn: 2, winter: 1.5 }, ghost: { autumn: 5, winter: 1.5 }, dark: { autumn: 3.5, winter: 2.5 }, poison: { autumn: 3.5, summer: 1.5 },
    psychic: { winter: 2.5, autumn: 2, spring: 1.5 }, steel: { winter: 4, autumn: 1.5 }, ice: { winter: 12 } };
  const SW_ = [[/\bspring(time)?\b|blossom|bloom|flower|petal|nectar|pollen|sprout|hatch/i, 'spring', 2], [/\bsummer|tropical|sunlight|sunshine|solar|\bsun\b|beach|heat|cicada/i, 'summer', 2],
    [/\bautumn|fallen leaves|harvest|mushroom|acorn|\bnuts?\b|pumpkin|fallen|dusk|wither/i, 'autumn', 2.5], [/\bwinter|snow|frost|freez|\bice\b|icy|cold|hibernat|blizzard|gift/i, 'winter', 2.5]];
  const aff = {};
  for (const [r, mem] of Object.entries(fams)) {
    const a = Object.fromEntries(SEASONS.map(s => [s, hash(r + s) * 1.2])); const all = line(r);
    for (const m of all) { const d = info(m); d.types.forEach((t, i) => { for (const [s, v] of Object.entries(SA_[t] || {})) a[s] += v * (i ? 0.7 : 1) / all.length; });
      for (const [re, s, v] of SW_) if (re.test(d.text || d.flavor || '')) a[s] += v / all.length; }
    if (all.some(m => info(m).types.includes('ice'))) a.summer -= 8;
    if (all.some(m => info(m).types.includes('fire'))) a.winter -= 3;
    aff[r] = a;
  }
  const cnt = Object.fromEntries(SEASONS.map(s => [s, 0])), q = IDS.length / 4;
  const gap = r => { const v = Object.values(aff[r]).sort((a, b) => b - a); return v[0] - v[1]; };
  const order = Object.keys(fams).sort((a, b) => gap(b) - gap(a) || (a < b ? -1 : 1));
  for (const r of order) if (PIN_SEASON[r]) { SEASON[r] = PIN_SEASON[r]; cnt[SEASON[r]] += fams[r].length; }
  for (const r of order) { if (SEASON[r]) continue; const s = SEASONS.map(s => [s, aff[r][s] - 6 * (cnt[s] / q) ** 2]).sort((a, b) => b[1] - a[1])[0][0]; SEASON[r] = s; cnt[s] += fams[r].length; }
  // even out the remainder by moving the families that mind least
  for (let it = 0; it < 200; it++) {
    const hi = SEASONS.reduce((a, b) => cnt[b] > cnt[a] ? b : a), lo = SEASONS.reduce((a, b) => cnt[b] < cnt[a] ? b : a);
    if (cnt[hi] - cnt[lo] <= 2) break;
    const c = order.filter(r => !PIN_SEASON[r] && SEASON[r] === hi && fams[r].length < cnt[hi] - cnt[lo]).sort((a, b) => (aff[a][hi] - aff[a][lo]) - (aff[b][hi] - aff[b][lo]))[0];
    if (!c) break; SEASON[c] = lo; cnt[hi] -= fams[c].length; cnt[lo] += fams[c].length;
  }
}

// ---------- moves ----------
const PHYS = new Set('quickAttack ironTail flameWheel flareBlitz extremeSpeed dragonClaw aquaTail vineWhip tackle bodySlam earthquake bite crunch closeCombat meteorMash dragonAscent stoneEdge flail bounce'.split(' '));
const cat = m => m.cat || (PHYS.has(m.id) ? 'p' : 's');
const ODD = new Set('splash flail bounce babyDollEyes mistyExplosion zapCannon boomburst'.split(' '));
const WEAK = new Set('tackle quickAttack vineWhip waterGun ember confusion bite swift'.split(' '));
const LATE = new Set(['hyperBeam', 'gigaImpact']);
const NICHE = new Set('dynamicPunch headSmash waveCrash signalBeam overheat leafStorm focusBlast futureSight surf outrage eruption megahorn highJumpKick poltergeist'.split(' '));
const learns = (id, m) => { const h = L[id]?.all[kebab(m)]; return h && !h.every(x => /stadium|purification/.test(x)); };
const VG = [25, 20, 23, 18, 17, 16, 15, 14, 11, 10, 9, 8, 6, 5, 7, 4, 3, 30, 24, 19, 2, 1];
const mainVG = id => { const c = {}; for (const m in L[id].lv) for (const k in L[id].lv[m]) c[k] = (c[k] || 0) + 1; return Object.keys(c).filter(k => c[k] >= 3 && VG.includes(parseInt(k))).sort((a, b) => VG.indexOf(parseInt(a)) - VG.indexOf(parseInt(b)))[0]; };
const COVER = { normal: 'fighting ground dark ghost', fire: 'ground rock fighting grass electric dragon', water: 'ice ground dark psychic', electric: 'normal fire steel grass ice', grass: 'poison ground fighting bug normal', ice: 'water ground fighting rock', fighting: 'rock dark ground steel poison', poison: 'dark ground bug fire', ground: 'rock steel fire dark fighting', flying: 'normal fighting steel bug', psychic: 'fairy ghost fighting electric grass', bug: 'poison fighting flying dark rock', rock: 'ground fighting steel fire', ghost: 'dark poison psychic electric', dragon: 'fire ground flying dark steel', dark: 'fighting poison ghost bug fire', steel: 'ground rock fighting electric', fairy: 'psychic normal fighting grass' };
function pickMoves(id) {
  const d = D[id], leg = isLegend(id) && bst(id) > 450, s = stage(id), tier = leg ? 3 : s === 'base' || (isLegend(id) && !leg) ? 0 : s === 'mid' ? 1 : 2;
  const phys = d.stats[1] >= d.stats[3], gap = Math.abs(d.stats[1] - d.stats[3]);
  const stab = m => d.types.includes(m.type);
  const all = Object.values(M).filter(m => m.power > 0 && !ODD.has(m.id));
  const vg = mainVG(id), real = m => L[id].lv[kebab(m.id)]?.[vg] !== undefined || (PARENT[id] && L[PARENT[id]]?.lv[kebab(m.id)]?.[vg] !== undefined);
  const cover = new Set(d.types.flatMap(t => COVER[t].split(' ')));
  let pool = all.filter(m => learns(id, m.id) && (!SIG.has(m.id) || (L[id].lv[kebab(m.id)] && tier >= 1)));
  const own = new Set(pool.map(m => m.id));
  if (pool.length < 10) for (const k of line(rootOf(id))) { if (k === id) continue; L[k] ||= readJSON(learnPath(k)); for (const m of all) if (!pool.includes(m) && learns(k, m.id) && !SIG.has(m.id) && m.power <= 100 && (stab(m) || m.type === 'normal') && !['steelWing', 'extremeSpeed', 'ironTail'].includes(m.id)) pool.push(m); }
  if (pool.length < 8) for (const m of all) if (!pool.includes(m) && !SIG.has(m.id) && !LATE.has(m.id) && m.power <= 95 && ((stab(m) && m.type !== 'steel') || ['tackle', 'swift', 'bodySlam', 'quickAttack', 'ironHead', 'bulletPunch'].includes(m.id)) && (m.type !== 'steel' || stab(m))) pool.push(m);
  const cap = [90, 105, 130, 145][tier], lo = [0, 50, 60, 75][tier];
  const moves = []; const r = rootOf(id);
  const score = m => {
    const same = moves.filter(k => M[k].type === m.type).length, kinds = moves.filter(k => M[k].kind === m.kind).length;
    const off = moves.filter(k => !stab(M[k])).length;
    let v = stab(m) ? [7, 4.5, 1.5, -2][same] : same ? -4 : off ? -3 : 1;
    if (!stab(m)) { if (!real(m)) v -= cover.has(m.type) ? 0.5 : 3; else if (!cover.has(m.type)) v -= 1; if (L[id].all[kebab(m.id)]?.every(x => x === 'egg')) v -= 3; if (m.type === 'normal' && tier < 2) v += 1.5; if (tier === 0 && m.power > 80 && m.type !== 'normal') v -= 2; }
    v += (cat(m) === 'p') === phys ? 2 : -(1 + Math.min(gap, 80) / 15);
    v -= kinds * 1.1; if (m.kind === 'nova') v -= 0.8; if (m.kind === 'dash' && kinds >= 3) v -= 3;
    if (real(m)) v += 3; else if (L[id].lv[kebab(m.id)]) v += 0.8; if (!own.has(m.id)) v -= 2;
    if (SIG.has(m.id)) v += 6;
    if (NICHE.has(m.id) && !L[id].lv[kebab(m.id)]) v -= stab(m) ? 1 : 3.5;
    if (LATE.has(m.id)) v -= tier === 3 && stab(m) && !moves.some(k => LATE.has(k)) ? 0 : 12;
    if (m.power > cap) v -= 3 + (m.power - cap) * 0.3; if (m.power < lo) v -= 2 + (lo - m.power) * 0.2;
    if (tier >= 2 && WEAK.has(m.id)) v -= 4;
    const target = [[50, 65, 75, 85], [60, 75, 85, 95], [75, 85, 95, 115], [85, 95, 110, 125]][tier][moves.length];
    v -= Math.abs(m.power - target) * 0.1;
    if (PARENT[id] && OUT[PARENT[id]]?.moves.includes(m.id)) v += 1;
    return v + hash(r + m.id) * 1.8 - (tier === 3 && m.power < 90 ? 2 : 0);
  };
  const sig = pool.filter(m => SIG.has(m.id)); if (sig[0] && tier >= 2) moves.push(sig[0].id);
  if (tier === 3) for (const t of d.types) if (!moves.some(k => M[k].type === t)) { const c = pool.filter(m => m.type === t && !LATE.has(m.id) && m.power >= 85).sort((a, b) => score(b) - score(a)); if (c[0]) moves.push(c[0].id); }
  while (moves.length < 4) { const c = pool.filter(m => !moves.includes(m.id)).map(m => [m.id, score(m)]).sort((a, b) => b[1] - a[1]); moves.push(c.length ? c[0][0] : ['tackle', 'swift', 'bodySlam', 'quickAttack'].find(k => !moves.includes(k))); }
  return moves.sort((a, b) => M[a].power - M[b].power);
}

// ---------- size ----------
const SIZE = {};
function sizing(id) {
  const q = Q[id]; const [sx, sy, sz] = q.size; const ext = Math.max(sx, sz);
  const h = Math.max(sy, ext * 0.55); // same effective height as tools/gen_roster.mjs
  const s = stage(id), leg = isLegend(id);
  let target, scale, radius;
  if (young(id) || (leg && EV[id])) {
    // fitted to the hand-set heights in tools/x3_evo_roster.txt
    target = s === 'mid' ? clamp(0.95 + h * 0.62, 1.3, 2.0) : clamp(0.72 + h * 0.6, 0.9, 1.6);
    if (h > 2) target = Math.max(target, Math.min(h * 0.85, 3.4)); // giants such as Onix
    scale = Math.min(target / h, 4);
  } else {
    target = clamp(1.1 + h * 0.8, leg ? 1.6 : 1.4, 5.2); scale = clamp(target / h, 0.7, leg ? 2.6 : 2.4);
    if (h * scale < 1.15) scale = 1.15 / h;
    if (leg && bst(id) >= 660) scale = Math.max(scale, Math.min(1.3, 5.2 / h));
  }
  // keep each evolution at least as large as the stage before it and no larger than the one after
  const p = PARENT[id]; if (p && SIZE[p]) scale = Math.max(scale, Math.min(SIZE[p] * 1.08, SIZE[p] + 0.3) / h);
  for (const e of EV[id] || []) if (SPECIES[e.to] && oldDims[e.to]) { const [a, b, c] = oldDims[e.to].size; const oh = Math.max(b, Math.max(a, c) * 0.55) * SPECIES[e.to].scale; if (h * scale > oh * 0.92) scale = Math.max(oh * 0.92, 0.85) / h; }
  if (ext * scale > 7) scale = Math.max(scale * 0.8, 7 / ext);
  scale = +scale.toFixed(3); SIZE[id] = h * scale;
  if (young(id)) radius = clamp(Math.max(Math.min(sx, sy * 1.2) * 0.8, sz * 0.6, sy * 0.6) * scale * 0.55, 0.45, h > 2 ? 1.6 : 1.2);
  else { const c = q.core; radius = clamp(Math.max(Math.min(c[0], sy * 1.2), c[2] * 0.7, sy * 0.4) * scale * 0.55, 0.55, 3.2); }
  return { scale, radius: +radius.toFixed(2) };
}

// ---------- art ----------
async function hue(file) {
  const { data } = await sharp(file).resize(64, 64).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); let x = 0, y = 0;
  for (let i = 0; i < data.length; i += 4) { if (data[i + 3] < 200) continue; const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < 0.12) continue;
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= Math.PI / 3; x += Math.cos(h) * d; y += Math.sin(h) * d; }
  return Math.atan2(y, x);
}
async function shinyHue(a, b) { if (!fs.existsSync(b)) return 2.2; let d = await hue(b) - await hue(a); d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 0.9) d = (d < 0 ? -1 : 1) * 1.9; return +d.toFixed(2); }
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };
const art = (src, dst, rot = 0) => { let im = sharp(src).resize(320, 320, { fit: 'contain', background: CLEAR }); if (rot) im = im.modulate({ hue: Math.round(rot * 180 / Math.PI) }); return im.webp({ quality: 82 }).toFile(dst); };

const OUT = {};
for (const id of [...IDS].sort((a, b) => depth(a) - depth(b))) {
  const d = D[id], q = Q[id]; const beh = behavior(id);
  if (!REGIONS[BIOME[id]] || !BEHAVIORS[beh]) throw new Error(id + ' bad biome/behavior');
  const e = { name: d.name, dex: d.dex, types: d.types, stats: d.stats, height: d.height, weight: d.weight, genus: d.genus || 'Unknown Pokémon', flavor: d.flavor || `${d.name} is rarely seen in the wild.`, rate: d.rate,
    biome: BIOME[id], rarity: rarity(id), behavior: beh, temper: temper(id, beh), time: time(id), moves: pickMoves(id), ...sizing(id), speed: +clamp(3.5 + d.stats[5] / 16, 4, 12).toFixed(1) };
  if (q.air) e.air = true;
  e.hue = await shinyHue(`${W}/dex/${id}.png`, `${W}/dex/${id}_shiny.png`);
  if (ALSO[id]) e.also = ALSO[id];
  if (WX[id]) e.wx = WX[id];
  e.season = SEASON[rootOf(id)];
  OUT[id] = e;
}
const roster = Object.fromEntries(IDS.map(id => [id, OUT[id]]));
fs.writeFileSync(`${SD}/roster6.json`, JSON.stringify(roster).replace(/\},"/g, '},\n"'));

if (!process.env.NOASSETS) {
  for (const d of ['models', 'img/art', 'img/shiny', 'img/icon']) { fs.mkdirSync(`${SA}/${d}`, { recursive: true }); for (const f of fs.readdirSync(`${SA}/${d}`)) if (!roster[f.replace(/\.\w+$/, '')]) fs.rmSync(`${SA}/${d}/${f}`); }
  const todo = [...IDS];
  await Promise.all(Array.from({ length: 8 }, async () => { while (todo.length) { const id = todo.pop(), src = `${W}/dex/${id}`;
    fs.copyFileSync(`${W}/out/${id}.glb`, `${SA}/models/${id}.glb`);
    await art(`${src}.png`, `${SA}/img/art/${id}.webp`);
    if (fs.existsSync(`${src}_shiny.png`)) await art(`${src}_shiny.png`, `${SA}/img/shiny/${id}.webp`); else await art(`${src}.png`, `${SA}/img/shiny/${id}.webp`, OUT[id].hue);
    const icon = fs.existsSync(`${src}_icon.png`) ? `${src}_icon.png` : `${src}.png`;
    await sharp(icon).trim().resize(160, 160, { fit: 'contain', background: CLEAR }).webp({ quality: 82 }).toFile(`${SA}/img/icon/${id}.webp`); } }));
}

const tally = f => { const c = {}; for (const id of IDS) { const k = f(OUT[id]); if (k !== undefined) c[k] = (c[k] || 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1]).map(e => e.join(':')).join(' '); };
if (process.env.SHOW) for (const id of [...IDS].sort((a, b) => DB[rootOf(a)].dex - DB[rootOf(b)].dex || depth(a) - depth(b))) { const e = OUT[id]; console.log(id.padEnd(12), e.types.join('/').padEnd(16), String(bst(id)), e.biome.padEnd(9), (e.also || []).join(',').padEnd(16), e.rarity, e.behavior.padEnd(8), e.temper, e.time, e.season.padEnd(6), (e.wx || '').padEnd(6), 'h' + (e.scale * Q[id].size[1]).toFixed(2), 's' + e.scale, 'r' + e.radius, e.moves.join(' ')); }
for (const k of ['biome', 'rarity', 'behavior', 'temper', 'time', 'wx', 'season']) console.log(k.padEnd(9), tally(e => e[k]));
console.log('also     ', tally(e => (e.also || []).length));
