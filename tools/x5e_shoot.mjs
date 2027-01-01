// node tools/x5e_shoot.mjs <tag>   env: ONLY=a,b BUNDLE=file ORIG=1 Q=high SIZE=1600x900 BENCH=1
import fs from 'node:fs';
import { W, bundle, open } from './x5e_lib.mjs';

const tag = process.argv[2] || 'cur';
const out = `${W}/${tag}`; fs.mkdirSync(out, { recursive: true });
const file = process.env.BUNDLE || await bundle(process.env.ORIG ? { out: `${W}/before.js`, orig: true } : {});
const [width, height] = (process.env.SIZE || (process.env.BENCH ? '1920x1080' : '1600x900')).split('x').map(Number);

// [id, {at:[x,z,yaw], jump, view:[pos,look], t, w, pitch}]
const VIEWS = [
  ['meadow', { at: [10, 150, 0.35], t: 10.5 }],
  ['meadow2', { at: [-6, 196, -0.5], t: 13 }],
  ['meadow_gold', { at: [20, 165, 1.2], t: 17.6 }],
  ['closeup', { at: [4, 176, 0], view: [[8, -1.3, 178], [14, -0.3, 170]], t: 10.5 }],
  ['path', { at: [-2, 196, 0], view: [[-1, -1.8, 196], [-6, -0.2, 186]], t: 11 }],
  ['aerial', { at: [10, 150, 0], view: [[-10, 70, 250], [0, 20, 0]], t: 11 }],
  ['forest', { at: [-215, 112, 1.0], t: 10 }],
  ['forest2', { at: [-300, 150, 0.644], t: 10 }],
  ['foothills', { at: [90, -70, -0.5], t: 14 }],
  ['foothills2', { at: [60, -80, -0.896], t: 14 }],
  ['lake', { at: [108, 190, -0.92], t: 11 }],
  ['lake2', { at: [130, 70, -1.064], t: 11 }],
  ['swamp', { jump: 'swamp' }],
  ['swamp2', { at: [-470, 452, 1.0], t: 11 }],
  ['swamp3', { at: [-500, 470, 1.736], t: 11 }],
  ['snow', { jump: 'snow' }],
  ['snow2', { at: [-598, -261, 0.969], t: 11 }],
  ['volcano', { jump: 'volcano' }],
  ['volcano2', { at: [528, -194, -0.973], t: 14 }],
  ['canyon', { jump: 'canyon' }],
  ['canyon2', { at: [570, 196, -2.168], t: 12 }],
  ['coast', { jump: 'coast' }],
  ['coast2', { at: [-128, 505, -2.046], t: 12 }],
  ['beach', { at: [130, 500, -1.976], t: 12 }],
  ['grave', { jump: 'grave' }],
  ['grave2', { at: [-535, 102, 3.091], t: 12 }],
  ['night', { at: [10, 150, 0.35], t: 22.5 }],
  ['rain', { at: [10, 150, 0.35], t: 13, w: 'rain' }],
];
const BENCH = ['meadow', 'forest', 'foothills', 'lake', 'swamp2', 'canyon2', 'coast2'];
const only = process.env.ONLY ? process.env.ONLY.split(',') : process.env.BENCH ? BENCH : null;
const cacheF = `${W}/views.json`; const cache = fs.existsSync(cacheF) ? JSON.parse(fs.readFileSync(cacheF, 'utf8')) : {};

await open(async ({ page, errors }) => {
  const res = {};
  for (const [id, V] of process.env.VIEWS ? JSON.parse(fs.readFileSync(process.env.VIEWS, 'utf8')) : VIEWS) {
    if (only && !only.includes(id)) continue;
    const r = await page.evaluate(async ([V, C]) => {
      const g = game, w = g.world; dbg.view(null); dbg.weather('clear'); g.timers = [];
      let at = V.at, t = V.t, pitch = V.pitch ?? 0.13;
      if (V.jump && !C) { await g.x.jump(V.jump); at = [g.player.pos.x, g.player.pos.z, g.cam.yaw]; t = w.sky.time; pitch = g.cam.pitch; }
      if (C) ({ at, t, pitch } = C);
      await g.x.warp(...at); g.cam.pitch = pitch; g.recall(true); dbg.time(t); dbg.weather(V.w || 'clear');
      dbg.advance(0.3, 30, false); dbg.clearNear(120);
      dbg.UTIL.U.uTime.value = 100; w.forestAmt = undefined; w.tlT = 0;
      if (V.view) dbg.view(...V.view);
      dbg.advance(1.0, 30, false); dbg.clearNear(120); w.tlT = 0; w.sky.envT = -99; w.post.fx.fade = 0;
      dbg.advance(0.1, 30, false); w.veg.userData.update(w.camera.position, true); w.render(); w.render();
      return { at, t, pitch, zone: dbg.TER.zoneAt(at[0], at[1])[0], h: +dbg.TER.getHeight(at[0], at[1]).toFixed(1) };
    }, [V, cache[id] || null]);
    if (V.jump && !cache[id]) { cache[id] = { at: r.at, t: r.t, pitch: r.pitch }; fs.writeFileSync(cacheF, JSON.stringify(cache, null, 1)); }
    if (process.env.BENCH) {
      res[id] = await page.evaluate(() => { dbg.bench(20); const a = [0, 1, 2, 3, 4].map(() => dbg.bench(30)).sort((x, y) => x - y); return { ms: a[2], min: a[0], ...game.world.post.stats }; });
      console.log(id, JSON.stringify(res[id]));
    } else {
      await page.evaluate(() => game.world.render());
      await page.screenshot({ path: `${out}/${id}.jpg`, quality: 90 });
      console.log(id, r.zone, r.h);
    }
  }
  if (process.env.BENCH) fs.writeFileSync(`${out}/bench.json`, JSON.stringify(res, null, 1));
  if (errors.length) { console.log('errors:', errors.length); process.exitCode = 1; }
}, { file, width, height, q: process.env.Q || 'high' });
