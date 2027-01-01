// Layout and shaping of the six frontier biomes added around the original valley.
import { noise, fbm, ridged, smooth, lerp, clamp } from './util.js';

// Playable rectangle. The original was 1080 x 1120; this is 1420 x 1244 (+46.0%).
export const BOUNDS = { x0: -716, x1: 704, z0: -560, z1: 684 };
export const OLD_BOUNDS = { x0: -540, x1: 540, z0: -560, z1: 560 };
export const inBounds = (x, z, pad = 0) => x > BOUNDS.x0 + pad && x < BOUNDS.x1 - pad && z > BOUNDS.z0 + pad && z < BOUNDS.z1 - pad;

export const BIOMES = {
  snow: { name: 'Frostfang Heights', sub: 'Snow never melts beneath the fang', map: [225, 235, 248], levels: [30, 38] },
  volcano: { name: 'Cinder Wastes', sub: 'The mountain breathes fire', map: [92, 70, 66], levels: [32, 40] },
  swamp: { name: 'Mirefen Marsh', sub: 'Lanterns drift over black water', map: [96, 112, 70], levels: [20, 28] },
  canyon: { name: 'Redrock Canyon', sub: 'Wind-carved mesas of the east', map: [206, 128, 78], levels: [24, 32] },
  coast: { name: 'Sunspire Coast', sub: 'Salt wind and warm sand', map: [232, 214, 160], levels: [16, 24] },
  grave: { name: 'Gloomhollow', sub: 'The restless dead keep watch', map: [112, 104, 128], levels: [26, 34] },
};
export const BIOME_IDS = ['snow', 'volcano', 'swamp', 'canyon', 'coast', 'grave'];

// Key sites. r = flattened radius, y = fixed height (optional).
export const SITES = {
  // coast
  harbor: { x: 40, z: 478, r: 42, y: 5 },
  lighthouse: { x: 372, z: 585, r: 16, y: 16 },
  isle: { x: -70, z: 640, r: 14, y: 4 },
  tidepool: { x: 560, z: 520, r: 22, y: 3 },
  // swamp
  stilt: { x: -430, z: 470, r: 30, y: 1.6 },
  witchhut: { x: -610, z: 560, r: 16, y: 2.2 },
  mireHeart: { x: -560, z: 400, r: 26, y: 2.0 },
  // graveyard
  crypt: { x: -600, z: 40, r: 30, y: 24 },
  belfry: { x: -540, z: -70, r: 14, y: 22 },
  // snow
  lodge: { x: -540, z: -250, r: 32, y: 62 },
  frostTop: { x: -600, z: -440, r: 28, y: 150 },
  // canyon
  mesaTop: { x: 610, z: 150, r: 26, y: 74 },
  outpost: { x: 520, z: 20, r: 24, y: 24 },
  fossil: { x: 600, z: 330, r: 24, y: 20 },
  // volcano
  forge: { x: 470, z: -190, r: 24, y: 40 },
  caldera: { x: 560, z: -330, r: 32, y: 78 },
  // old valley infill
  hamlet: { x: -190, z: 300, r: 34 },
  circle: { x: 120, z: 330, r: 18 },
  grove: { x: -330, z: 200, r: 16 },
  shrine: { x: -190, z: -190, r: 16 },
};
// Cliff features: (x,z) is the foot of the cliff, a is the direction into the rock.
export const CLIFFS = [
  { id: 'veilFalls', kind: 'falls', x: -180, z: -232, a: -1.75, H: 34, w: 12 },
  { id: 'lakeFalls', kind: 'falls', x: 290, z: -108, a: -1.3, H: 30, w: 14 },
  { id: 'frostFalls', kind: 'falls', x: -470, z: -300, a: -0.6, H: 32, w: 12, ice: true },
  { id: 'oasisFalls', kind: 'falls', x: 668, z: 40, a: 1.25, H: 28, w: 10 },
  { id: 'lavaFalls', kind: 'falls', x: 600, z: -345, a: -0.5, H: 34, w: 12, lava: true },
  { id: 'mine', kind: 'cave', x: 505, z: 120, a: 3.3, H: 22 },
  { id: 'grotto', kind: 'cave', x: -330, z: -160, a: -1.3, H: 20 },
  { id: 'iceCave', kind: 'cave', x: -600, z: -215, a: 2.6, H: 22 },
  { id: 'catacomb', kind: 'cave', x: -665, z: 150, a: 3.0, H: 18 },
  { id: 'magmaCave', kind: 'cave', x: 420, z: -160, a: 2.4, H: 20 },
];
export const VOLCANO = { x: 700, z: -520, R: 330, H: 250 };
export const FANG = { x: -820, z: -640, R: 280, H: 360 };

export const shoreZ = x => 556 + Math.sin(x * 0.011 + 1) * 22 + Math.sin(x * 0.027) * 9 + noise(x * 0.006, 3.3) * 30
  + 70 * Math.exp(-(((x - 372) / 55) ** 2)) - 20 * Math.exp(-(((x - 60) / 90) ** 2));
// Open sea spans the south edge between these longitudes.
export const seaSpan = x => smooth(-330, -230, x) * smooth(820, 700, x);

// River from Mirror Lake to the sea.
export const RIVER = [[262, 200], [275, 280], [240, 350], [262, 420], [235, 490], [250, 600]];
export function polyDist(pts, x, z) {
  let best = 1e9, bt = 0, bi = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1]; const dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) { best = d; bt = t; bi = i; }
  }
  return [best, bi + bt];
}
export const riverDist = (x, z) => (x < 150 || x > 360 || z < 150) ? 999 : polyDist(RIVER, x, z)[0] + noise(x * 0.03, z * 0.03) * 3;

// Canyon gorges (the walkable floor) and lava flows.
export const GORGES = [
  [[400, 60], [470, 40], [520, 20], [560, -60], [540, -130], [470, -190]],
  [[520, 20], [545, 110], [530, 200], [560, 270], [600, 330], [580, 420], [560, 500]],
  [[560, 270], [470, 290], [400, 320], [330, 350]],
  [[560, -60], [630, -50], [655, -5], [665, 30]],
  [[530, 200], [650, 240], [670, 200]],
];
export const LAVA = [
  [[660, -450], [630, -400], [650, -330], [625, -260], [650, -190], [620, -140]],
  [[620, -470], [540, -440], [500, -390], [450, -370], [420, -320]],
  [[500, -390], [490, -330], [455, -290]],
];
export const lavaDist = (x, z) => { if (x < 360 || z > -100) return 999; let d = 999; for (const l of LAVA) d = Math.min(d, polyDist(l, x, z)[0]); return d + noise(x * 0.05, z * 0.05) * 3; };
const gorgeDist = (x, z) => { let d = 999; for (const g of GORGES) d = Math.min(d, polyDist(g, x, z)[0]); return d; };

// Per-biome weights in [0,1].
const W = { snow: 0, volcano: 0, swamp: 0, canyon: 0, coast: 0, grave: 0, total: 0 };
export function biomeWeights(x, z, out = W) {
  const wx = x + fbm(x * 0.006 + 31, z * 0.006, 2) * 70, wz = z + fbm(x * 0.006 - 17, z * 0.006 + 5, 2) * 70;
  const west = smooth(-400, -480, wx), east = smooth(400, 470, wx);
  const north = smooth(-120, -190, wz), south = smooth(230, 310, wz);
  out.snow = west * north;
  out.grave = west * (1 - north) * (1 - south);
  const sw = Math.max(west * south, smooth(-250, -330, wx) * smooth(330, 400, wz));
  out.swamp = sw;
  out.coast = (1 - sw) * smooth(395, 455, wz + (x > 400 ? 20 : 0)) ;
  const ne = smooth(330, 410, wx) * smooth(-120, -190, wz);
  out.volcano = Math.max(ne, east * smooth(-90, -150, wz));
  out.canyon = east * (1 - out.volcano) * (1 - out.coast);
  out.total = clamp(out.snow + out.grave + out.swamp + out.coast + out.volcano + out.canyon);
  return out;
}

const terrace = (h, step, sharp = 0.3) => { const f = h / step, i = Math.floor(f), t = f - i; return (i + smooth(0.5 - sharp, 0.5 + sharp, t)) * step; };
function cone(x, z, c, k = 1.5, spurs = 6) {
  const dx = x - c.x, dz = z - c.z; const w = fbm(x * 0.006, z * 0.006, 2) * 50; const d = Math.hypot(dx, dz) + w;
  const t = clamp(1 - d / c.R); if (t <= 0) return 0; const a = Math.atan2(dz, dx);
  const sp = 0.5 + 0.5 * Math.sin(a * spurs + noise(x * 0.01, z * 0.01) * 1.6);
  return Math.pow(t, k) * c.H * (0.85 + 0.3 * sp) + ridged(x * 0.008, z * 0.008, 3) * c.H * 0.16 * Math.sin(t * 3.1);
}

function snowH(x, z) {
  let h = 55 + fbm(x * 0.006 + 5, z * 0.006, 3) * 26 + smooth(-200, -480, z) * 50;
  h += cone(x, z, FANG, 1.25, 5) + cone(x, z, { x: -470, z: -640, R: 180, H: 170 }, 1.4, 5) + cone(x, z, { x: -840, z: -300, R: 160, H: 130 }, 1.4, 4);
  // walkable summit massif under frostTop
  const S = SITES.frostTop; const d = Math.hypot(x - S.x, z - S.z) + fbm(x * 0.02, z * 0.02, 2) * 16;
  const massif = lerp(60, S.y, Math.pow(smooth(190, S.r, d), 1.1)) + ridged(x * 0.02, z * 0.02, 2) * 14 * smooth(S.r, 80, d) * smooth(200, 120, d);
  h = Math.max(Math.min(h, S.y - 10 + Math.max(0, d - 60) * 1.2), massif);
  // keep the approach valley open
  const v = polyDist([[-400, -150], [-470, -200], [-540, -250]], x, z)[0];
  h = lerp(h, Math.min(h, 40 + smooth(-400, -540, x) * 22 + v * 0.5), smooth(90, 20, v));
  return h;
}
function volcanoH(x, z) {
  let h = 38 + fbm(x * 0.008 + 50, z * 0.008, 3) * 16 + smooth(-150, -400, z) * 30;
  h += terrace(fbm(x * 0.012, z * 0.012 + 9, 2) * 30 + 10, 9, 0.25) * 0.5;
  const c = cone(x, z, VOLCANO, 1.35, 9);
  const d = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  const crater = smooth(75, 45, d + noise(x * 0.03, z * 0.03) * 8);
  h += Math.min(c, 175) - crater * 45;
  const S = SITES.caldera; const cd = Math.hypot(x - S.x, z - S.z) + noise(x * 0.03, z * 0.03) * 6;
  h = lerp(h, S.y + smooth(S.r + 4, S.r + 22, cd) * 10 * (0.5 + 0.5 * Math.sin(Math.atan2(z - S.z, x - S.x) * 3)), smooth(S.r + 60, S.r + 10, cd));
  const ld = lavaDist(x, z); if (ld < 16) h -= smooth(14, 3, ld) * 3.5;
  return h;
}
function canyonH(x, z) {
  const floor = 22 + fbm(x * 0.01, z * 0.01, 2) * 5 + smooth(450, 0, z) * 4;
  const g = gorgeDist(x, z) + fbm(x * 0.02, z * 0.02, 3) * 22;
  let open = smooth(24, 42, g);
  for (const k of ['outpost', 'fossil']) { const S = SITES[k]; open = Math.min(open, smooth(S.r + 10, S.r + 28, Math.hypot(x - S.x, z - S.z) + noise(x * 0.04, z * 0.04) * 8)); }
  const m = fbm(x * 0.009 + 80, z * 0.009, 3);
  const top = 30 + smooth(-0.05, 0.05, m) * 18 + smooth(0.25, 0.32, m) * 14;
  let wall = smooth(0.15, 0.5, open) * 0.6 + smooth(44, 52, g) * 0.4;
  wall *= smooth(-0.3, -0.18, m);
  let h = floor + top * wall * smooth(420, 480, x) ;
  const S = SITES.mesaTop; const d = Math.hypot(x - S.x, z - S.z) + noise(x * 0.05, z * 0.05) * 5;
  h = lerp(h, S.y, smooth(S.r + 26, S.r + 14, d));
  return h;
}
function graveH(x, z) {
  let h = 14 + fbm(x * 0.008 + 20, z * 0.008, 3) * 22 + Math.max(0, fbm(x * 0.025, z * 0.025 + 3, 2)) * 14;
  const S = SITES.crypt; const d = Math.hypot(x - S.x, z - S.z);
  h = lerp(h, S.y, smooth(110, S.r, d));
  return h + smooth(-660, -760, x) * 30;
}
function swampH(x, z) {
  const n = fbm(x * 0.014 + 200, z * 0.014, 3);
  let h = n * 6 - 0.2; h = h < 0 ? Math.max(-0.85, h * 1.2) : h * 1.3;
  return h;
}
function coastH(x, z) {
  const s = shoreZ(x) - z; // >0 inland
  let h;
  if (s > 0) {
    h = s * 0.07 + smooth(25, 120, s) * 6 + fbm(x * 0.02, z * 0.02, 2) * 2.5 * smooth(10, 50, s);
    // dunes
    h += Math.max(0, ridged(x * 0.015, z * 0.03, 2) - 0.3) * 6 * smooth(20, 45, s) * smooth(110, 70, s);
  } else h = -16 * (1 - Math.exp(s / 70)) + s * 0.02;
  // headland
  const L_ = SITES.lighthouse; const d = Math.hypot(x - L_.x, (z - L_.z) * 0.8) + noise(x * 0.04, z * 0.04) * 6;
  h = Math.max(h, lerp(-16, L_.y, smooth(46, 26, d)));
  h = Math.max(h, lerp(-16, L_.y, smooth(40, 15, Math.abs(x - L_.x + (z - L_.z) * 0.2)) ) * 1 - Math.max(0, L_.z - z - 20) * 0.12 - (z > L_.z ? 99 : 0));
  // islands
  for (const [ix, iz, ir, ih] of [[SITES.isle.x, SITES.isle.z, 30, 5], [190, 660, 20, 4], [560, 650, 26, 14]]) {
    const q = Math.hypot(x - ix, z - iz) + noise(x * 0.04 + ix, z * 0.04) * ir * 0.3;
    h = Math.max(h, lerp(-16, ih, smooth(ir * 1.9, ir * 0.5, q)));
  }
  return h;
}

// Blend frontier shaping over the original height field.
export function shape(x, z, h0, w) {
  let acc = 0, sum = 0;
  if (w.snow > 0) { acc += snowH(x, z) * w.snow; sum += w.snow; }
  if (w.volcano > 0) { acc += volcanoH(x, z) * w.volcano; sum += w.volcano; }
  if (w.canyon > 0) { acc += canyonH(x, z) * w.canyon; sum += w.canyon; }
  if (w.grave > 0) { acc += graveH(x, z) * w.grave; sum += w.grave; }
  if (w.swamp > 0) { acc += swampH(x, z) * w.swamp; sum += w.swamp; }
  if (w.coast > 0) { acc += coastH(x, z) * w.coast; sum += w.coast; }
  let h = sum > 0 ? lerp(h0, acc / sum, clamp(sum)) : h0;
  // outer rim, open toward the sea
  const warp = fbm(x * 0.004, z * 0.004, 3) * 40;
  const e = Math.max(BOUNDS.x0 - x, x - BOUNDS.x1, BOUNDS.z0 - z, z - BOUNDS.z1) + warp * 0.6;
  const edge = smooth(-50, 150, e) * (1 - (z > 300 ? seaSpan(x) : 0));
  if (edge > 0) h += (edge * edge * 120 + ridged(x * 0.005 + 3, z * 0.005 + 8, 3) * 70 * edge) * (sum > 0 ? clamp(sum * 1.5) : 0);
  // river
  const rd = riverDist(x, z);
  if (rd < 60) { const bed = rd < 9 ? -3.2 * smooth(9, 2, rd) - 0.2 : (rd - 9) * 0.28; h = Math.min(h, lerp(bed, h, smooth(25, 60, rd))); }
  return h;
}

// Trails linking the frontier to the old road network. h: optional explicit heights per node.
export const TRAILS = [
  { id: 'coast', pts: [[-10, 250], [10, 300], [30, 360], [20, 420], [40, 478]] },
  { id: 'shore', pts: [[40, 478], [130, 490], [200, 470], [250, 468], [300, 480], [350, 500], [368, 560]] },
  { id: 'shoreE', pts: [[300, 480], [400, 470], [480, 500], [560, 515]] },
  { id: 'shoreW', pts: [[40, 478], [-60, 490], [-150, 470], [-240, 480], [-330, 460], [-430, 470]] },
  { id: 'hamlet', pts: [[-90, 140], [-120, 200], [-160, 250], [-190, 300], [-260, 370], [-330, 460]] },
  { id: 'circle', pts: [[30, 360], [80, 345], [120, 330], [190, 345], [245, 352], [330, 350]] },
  { id: 'marsh', pts: [[-430, 470], [-500, 440], [-560, 400]] },
  { id: 'witch', pts: [[-430, 470], [-500, 530], [-610, 560]] },
  { id: 'grove', pts: [[-220, 110], [-280, 160], [-330, 200], [-370, 290], [-440, 320], [-500, 350], [-560, 400]] },
  { id: 'hollow', pts: [[-300, -20], [-380, 0], [-450, 30], [-520, 45], [-600, 40]] },
  { id: 'belfry', pts: [[-520, 45], [-530, -20], [-540, -70], [-480, -120], [-400, -150]] },
  { id: 'hollowS', pts: [[-520, 45], [-540, 140], [-520, 240], [-480, 330]] },
  { id: 'frost', pts: [[-300, -20], [-340, -90], [-400, -150], [-470, -200], [-540, -250]] },
  { id: 'shrine', pts: [[-200, -80], [-215, -140], [-190, -190]] },
  { id: 'climb', ramp: true, pts: [[-540, -250, 62], [-600, -262, 70], [-650, -300, 82], [-655, -360, 96], [-600, -372, 108], [-530, -370, 120], [-520, -430, 134], [-555, -455, 146], [-600, -440, 150]] },
  { id: 'canyonN', pts: [[140, -150], [200, -140], [250, -100], [320, -95], [380, -70], [420, -20], [470, 40], [520, 20]] },
  { id: 'canyonS', pts: [[330, 350], [400, 320], [470, 290], [560, 270]] },
  { id: 'gorge', pts: [[520, 20], [545, 110], [530, 200], [560, 270], [600, 330], [580, 420], [560, 515]] },
  { id: 'mesa', ramp: true, pts: [[560, 270, 21], [620, 250, 30], [665, 215, 42], [672, 150, 54], [660, 95, 64], [630, 110, 72], [610, 150, 74]] },
  { id: 'cinder', pts: [[520, 20], [560, -60], [540, -130], [470, -190]] },
  { id: 'cinderW', pts: [[205, -270], [280, -250], [350, -230], [410, -210], [470, -190]] },
  { id: 'caldera', ramp: true, pts: [[470, -190, 40], [530, -195, 50], [575, -225, 60], [565, -265, 70], [560, -300, 77], [560, -330, 78]] },
];

// Named points of interest. kind drives the map icon and the structure built there.
const P = (id, name, kind, biome, desc, extra = {}) => ({ id, name, kind, biome, desc, x: SITES[id]?.x, z: SITES[id]?.z, ...extra });
export const POIS = [
  P('harbor', 'Sunspire Harbor', 'camp', 'coast', 'A fishing village on the southern shore.'),
  P('lighthouse', 'Sunspire Lighthouse', 'landmark', 'coast', 'Its beam has guided sailors for a century.'),
  P('isle', 'Tide Shrine Isle', 'landmark', 'coast', 'An altar to the lord of the sea.', { water: true }),
  P('tidepool', 'Coral Shallows', 'landmark', 'coast', 'Warm pools beneath the eastern cliffs.'),
  P('stilt', 'Stiltwater', 'camp', 'swamp', 'Huts on stilts above the marsh.'),
  P('witchhut', 'Hermit’s Hut', 'landmark', 'swamp', 'Someone still tends the cauldron.'),
  P('mireHeart', 'Heart of the Mire', 'boss', 'swamp', 'An ancient willow rules the bog.'),
  P('crypt', 'Gloomhollow Crypt', 'boss', 'grave', 'A rift hums behind the crypt doors.'),
  P('belfry', 'Broken Belfry', 'landmark', 'grave', 'The bell rings by itself at midnight.'),
  P('lodge', 'Frostpine Lodge', 'camp', 'snow', 'Warm hearths in the high snows.'),
  P('frostTop', 'Frostfang Crown', 'boss', 'snow', 'The frozen throne atop the heights.'),
  P('outpost', 'Redrock Outpost', 'camp', 'canyon', 'A miners’ camp in the gorge.'),
  P('mesaTop', 'Sun Mesa', 'boss', 'canyon', 'A temple crowns the tallest mesa.'),
  P('fossil', 'Titan’s Ribs', 'landmark', 'canyon', 'The bones of something enormous.'),
  P('forge', 'Ember Forge', 'camp', 'volcano', 'Smiths who work with living lava.'),
  P('caldera', 'Cinder Caldera', 'boss', 'volcano', 'The earth itself stirs here.'),
  P('hamlet', 'Clover Hamlet', 'camp', 'meadow', 'Farmsteads south of Whisperwood.'),
  P('circle', 'Moonstone Circle', 'landmark', 'meadow', 'Standing stones that glow after dark.'),
  P('grove', 'Elder Grove', 'landmark', 'forest', 'The oldest tree in Whisperwood.'),
  P('shrine', 'Cliffside Shrine', 'landmark', 'mountain', 'A quiet shrine below the falls.'),
  ...[['veilFalls', 'Veil Falls', 'mountain', 'Meltwater thunders off the massif.'], ['lakeFalls', 'Mirror Falls', 'lake', 'The cascade that feeds Mirror Lake.'], ['frostFalls', 'Frozen Cascade', 'snow', 'A waterfall caught mid-plunge.'], ['oasisFalls', 'Oasis Falls', 'canyon', 'Hidden water in the red desert.'], ['lavaFalls', 'Molten Cascade', 'volcano', 'A river of fire pours from the peak.'],
    ['mine', 'Old Redrock Mine', 'canyon', 'Abandoned diggings glittering with ore.'], ['grotto', 'Mossy Grotto', 'forest', 'A cool hollow under the roots.'], ['iceCave', 'Glacier Hollow', 'snow', 'Blue light seeps from the ice.'], ['catacomb', 'The Catacombs', 'grave', 'Tunnels older than the graves above.'], ['magmaCave', 'Magma Vent', 'volcano', 'Heat rolls out of the dark.']].map(([id, name, biome, desc]) => { const c = CLIFFS.find(c => c.id === id); return P(id, name, c.kind, biome, desc, { x: c.x - Math.cos(c.a) * 16, z: c.z - Math.sin(c.a) * 16 }); }),
];
