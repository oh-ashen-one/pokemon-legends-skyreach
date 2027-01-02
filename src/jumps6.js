// ?jump= links for group fights, seasons and the rest of the third expansion.
import { SPECIES, ALL_IDS, X6_IDS, EXTRA6, formAt } from './data.js';
import { HUNTS } from './story4.js';
import { loadModel } from './models.js';
import { SEASONS, SEASON_HOURS, seasonOf, resetSeasons } from './seasons6.js';

const meadow = { ch: 4, st: 0, at: [10, 165, 0], t: 11, lv: 34 };
export const JUMPS6 = {
  pack: { ...meadow, x6: 'pack' },
  catch: { ...meadow, x6: 'catch' },
  seasons: { ...meadow, x6: 'seasons' },
  coop: { ...meadow, x6: 'coop', run: g => g.after(0.5, () => { if (!g.params.get('room')) g.openMenu('coop'); }) },
  'coop-host': { ...meadow, x6: 'coop', run: g => g.coop.connect('host') },
  'coop-quick': { ...meadow, x6: 'coop', run: g => { g.coop.connect('quick'); } },
  controls: { ...meadow, x6: 'controls', run: g => g.after(0.5, () => g.openMenu('help')) },
  rebind: { ...meadow, x6: 'rebind', run: g => g.after(0.5, () => { g.ui3.rebind(); }) },
};
for (const s of SEASONS) JUMPS6[s] = { ...meadow, season: s, x6: 'season' };

// New legends and favorites.
const SHOW = ['blaziken', 'sceptile', 'swampert', 'incineroar', 'primarina', 'flygon', 'milotic', 'togekiss', 'kommo-o', 'golisopod'].filter(id => SPECIES[id]);
JUMPS6.roster6 = { ...meadow, x6: 'roster', run: async g => { await Promise.all(SHOW.map(loadModel)); const P = g.player.pos;
  for (const c of [...g.creatures]) if (!c.sp.boss && !c.alpha && c.distTo(P) < 60) g.removeCreature(c);
  for (const sl of g.x.slots) if (Math.hypot(sl.x - P.x, sl.z - P.z) < 90) sl.t = 120;
  SHOW.forEach((id, i) => { const row = i < 5 ? 0 : 1, k = i % 5, a = (k - 2) * (row ? 0.24 : 0.34) + row * 0.12, d = 15 + row * 10; const [x, z] = g.adv.freeNear(P.x - Math.sin(a) * d, P.z - Math.cos(a) * d);
    const c = g.x.make(id, x, z, { level: 36, shiny: false, ground: true }); c.yaw = Math.atan2(P.x - x, P.z - z); c.graceT = 60; c.timer = 20; c.sp = { ...c.sp, temper: 'calm' }; c.sync(0); }); g.recall(true); } };
JUMPS6.dex6 = { ...meadow, x6: 'dex', run: g => { for (const id of X6_IDS) g.dex[id] = { seen: true, caught: true, count: 1 }; g.after(0.5, () => { g.openMenu('dex'); const i = dbg6('ho-oh'); if (i >= 0) g.ui._focus('d:' + i); }); } };
const dbg6 = id => ALL_IDS.indexOf(id);
for (const h of EXTRA6.hunts) { const q = HUNTS.find(q => q.hunt === h.id); if (q) JUMPS6[h.id] = { ...(q.ch >= 9 ? { done: true } : { ch: q.ch, st: 0 }), tale: q.id, i: 2, t: 16, lv: q.lv + 2, x6: 'hunt' }; }
const raid6 = Object.values(EXTRA6.dens).flat().find(id => id === 'reshiram') || EXTRA6.dens.valley?.[0];
if (raid6) JUMPS6.raid6 = { ch: 4, st: 0, site: 'r_valley', raid: raid6, t: 17, lv: 40, x6: 'raid' };
for (const id of EXTRA6.roam) JUMPS6[id] = { done: true, t: 12, lv: 58, x6: 'roam', run: async g => { const sl = g.x.roamers.find(r => r.id === id); if (!sl) return; await loadModel(id);
  sl.leg = Math.floor(sl.route.length * 0.2); [sl.x, sl.z] = sl.route[sl.leg]; const q = sl.route[sl.leg + 3] || sl.route[sl.leg - 3]; const d = Math.hypot(q[0] - sl.x, q[1] - sl.z) || 1;
  const [x, z] = g.adv.freeNear(sl.x + (q[0] - sl.x) / d * 14, sl.z + (q[1] - sl.z) / d * 14); await g.x.warp(x, z, Math.atan2(x - sl.x, z - sl.z)); g.ui.clearTransient();
  if (sl.c) { sl.c.restT = 8; sl.c.graceT = 8; sl.c.yaw = Math.atan2(x - sl.c.pos.x, z - sl.c.pos.z); sl.c.sync(0); } } };
// Any other new species can be visited by name.
export const jump6 = name => JUMPS6[name] || (SPECIES[name]?.gen6 && SPECIES[name].rarity !== 'l' ? { ch: 5, st: 0, t: SPECIES[name].time === 'n' ? 22 : 11, lv: 40, season: SPECIES[name].season, x6: 'species', run: async g => {
  const h = g.x.w4.homeOf(name); await loadModel(name); const [x, z] = g.adv.freeNear(h.x, h.z + 14); await g.x.warp(x, z, Math.atan2(x - h.x, z - h.z)); g.ui.clearTransient();
  const c = await spawnAhead(g, name, 36, 12); c.graceT = 30; c.timer = 10; c.sp = { ...c.sp, temper: 'calm' }; } } : null);

export function beforeJump6(g, J) {
  g.w6.force = undefined;
  if (J.season) g.flags.season6 = SEASONS.indexOf(J.season) * SEASON_HOURS;
}
async function spawnAhead(g, id, lv, d = 13) {
  await loadModel(id); const P = g.player.pos, y = g.cam.yaw;
  for (const c of [...g.creatures]) if (!c.sp.boss && !c.alpha && c.distTo(P) < 40) g.removeCreature(c);
  const [x, z] = g.adv.freeNear(P.x - Math.sin(y) * d, P.z - Math.cos(y) * d);
  const c = g.x.make(id, x, z, { level: lv, shiny: false, ground: true }); c.yaw = y; c.sync(0); return c;
}
export async function afterJump6(g, J) {
  const W = g.w6, lv = (J.lv || 30) - 4;
  if (J.x6 === 'pack') {
    const id = formAt('luxray', lv + 6); W.force = 3; const c = await spawnAhead(g, id, lv);
    const pk = W.gather(c, null, 2); for (const m of pk.all) { m.pack6go = true; m.graceT = 3; m.yaw = g.cam.yaw; m.sync(0); }
    g.after(1, () => { W.force = 3; g.startBattle(c); W.force = undefined; });
  } else if (J.x6 === 'catch') {
    const c = await spawnAhead(g, formAt('growlithe', lv), lv); c.mon.hp = Math.round(c.mon.maxHp * 0.35); c.graceT = 3;
    g.after(1, () => g.startBattle(c));
  } else if (J.x6 === 'season' || J.x6 === 'seasons') {
    resetSeasons(); const s = W.season; const ids = ALL_IDS.filter(id => seasonOf(id) === s && SPECIES[id].biome === 'meadow' && SPECIES[id].rarity !== 'l' && !SPECIES[id].water && g.x.available(id));
    const id = ids[ids.length >> 1]; if (id) { const c = await spawnAhead(g, formAt(id, lv + 6), lv, 15); const pk = W.gather(c, null, 2); for (const m of pk?.all || [c]) { m.graceT = 20; m.sp = { ...m.sp, temper: 'calm' }; } }
    if (J.x6 === 'seasons') { for (const k of ALL_IDS.filter((_, i) => i % 3 === 0)) g.dex[k] ||= { seen: true, caught: true, count: 1 }; g.after(0.5, () => g.openMenu('dex')); }
  }
  await J.run?.(g, J);
}
