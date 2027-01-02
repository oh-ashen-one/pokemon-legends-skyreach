// Full playthroughs by bots, from a new save to the credits, under the real rules.
// node tools/x3_playthrough.mjs [bot names...]   (MAXH=8 caps simulated hours)
import fs from 'node:fs';
import { withBrowser, waitReady } from './harness.mjs';
const BOTS = {
  ember: { starter: 'charmander', likes: ['water', 'electric', 'rock', 'dragon'], skill: 0.45, lead: 'starter', seed: 11 },
  tide: { starter: 'squirtle', likes: ['grass', 'fighting', 'fire', 'ghost'], skill: 0.3, lead: 'starter', legends: true, seed: 22, stone: 'fire' },
  leaf: { starter: 'bulbasaur', likes: ['psychic', 'dark', 'ground', 'ice', 'steel'], skill: 0.2, seed: 33, stone: 'water' },
};
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(BOTS);
const OUT = process.env.OUT || 'artifacts/x3/playthrough'; fs.mkdirSync(OUT, { recursive: true });
const MAXH = +(process.env.MAXH || 8);
const src = fs.readFileSync(new URL('./bot.js', import.meta.url), 'utf8');

async function play(name) {
  return withBrowser(async ({ page, url, errors }) => {
    await page.goto(url + '/?play=1&story=1&quality=low' + (process.env.Q || '')); await waitReady(page, errors, 'window.ready && game.mode === "play"', 180000);
    await page.addScriptTag({ content: src });
    if (process.env.TRAINING) {
      const mode = process.env.TRAINING === 'all' ? { ember:'classic', tide:'casual', leaf:'veteran' }[name] : process.env.TRAINING;
      await page.evaluate(mode => { game.training.mode = mode; }, mode);
      console.log(name, mode);
    }
        await page.evaluate(async ([cfg, tune, xk, dt]) => { Object.assign(dbg.ADV.TUNE, tune); for (const k in dt) Object.assign(dbg.DIFF.DIFFS[k], dt[k]); if (xk) dbg.DATA.RULES.xk = xk; if (game.x4on) { game.x.w4.sweep = () => {}; game.adv.saga.noEvents = !cfg.events; await dbg.loadAll(dbg.DATA.ALL_IDS.filter(i => !dbg.DATA.SPECIES[i].gen4)); } else await dbg.loadAll(dbg.DATA.DEX_ORDER); await dbg.loadAll(Object.keys(dbg.NPCS).map(n => '../npc/' + n)); bot.init(cfg); }, [{ ...BOTS[name], ...JSON.parse(process.env.CFG || '{}'), ...(JSON.parse(process.env.PER || '{}')[name] || {}) }, JSON.parse(process.env.TUNE || '{}'), +(process.env.XK || 0), JSON.parse(process.env.DT || '{}')]);
    let s, last = '', same = 0; const t0 = Date.now();
    for (;;) {
      s = await page.evaluate(() => bot.run(300));
      console.log(`[${name}] ${(s.t / 60).toFixed(0)}m ch${s.ch}.${s.st} lv${s.lv} L${s.losses}${s.dead != null ? ' D' + s.dead : ''} ₽${s.cash} @${s.pos} ${s.obj}${s.errand ? ' (' + s.errand + ')' : ''} | ${s.party}`);
      if (s.done || s.over || s.t > MAXH * 3600) break;
      const key = s.ch + '.' + s.st + s.obj; same = key === last ? same + 1 : 0; last = key;
      if (same >= 8) { s.softlock = true; console.log(JSON.stringify(s.dbg)); break; }
    }
    const R = await page.evaluate(() => ({ steps: game.adv.log, ...bot.log, talk: bot.talkT, team: game.party.map(m => ({ id: m.id, lv: m.level, moves: m.moves })), dex: game.caughtCount, ev: game.adv.s.ev, beaten: Object.keys(game.adv.s.beaten).length, nopath: bot.nopath || 0, nuz: game.adv.s.nuz, diff: game.adv.s.diff, x4: game.adv.s.x4, fails: game.adv.saga.fails || [] }));
    const chapters = []; let prev = { time: 0, losses: 0 };
    for (let c = 1; c <= 12; c++) { const st = R.steps.filter(x => x.ch === c); if (!st.length) continue; const e = st[st.length - 1]; chapters.push({ ch: c, mins: +((e.time - prev.time) / 60).toFixed(1), lv: e.lv, losses: e.losses - prev.losses }); prev = e; }
    const bosses = {}; for (const f of R.fights.filter(f => f.kind === 'boss' || f.kind === 'rival')) { const b = bosses[f.kind === 'rival' ? 'rival@ch' + f.ch : f.foe] ||= { lv: f.lv, tries: 0, losses: 0, secs: 0 }; b.tries++; if (f.lost) b.losses++; b.secs += f.t || 0; b.my = f.my; b.mech = (b.mech || 0) + (f.mech || 0); }
    const out = { name, cfg: BOTS[name], finished: !!s.done, hours: +(s.t / 3600).toFixed(2), talkMins: Math.round(R.talk / 60), losses: s.losses, final: s, chapters, bosses, ...R, wall: Math.round((Date.now() - t0) / 1000), errors: errors.slice(0, 10) };
    fs.writeFileSync(`${OUT}/${name}.json`, JSON.stringify(out, null, 1));
    console.log(`${s.done ? 'PASS' : 'FAIL'}  [${name}] ${s.done ? 'finished' : 'stopped'} in ${out.hours}h (+${out.talkMins}m reading), ${s.losses} losses, ${R.stuck.length} stuck spots`);
    console.table(chapters); console.table(bosses); if (R.stuck.length) console.log(JSON.stringify(R.stuck.slice(0, 15)));
    return out;
  }, { width: 640, height: 360 });
}
const res = await Promise.all(names.map(play));
if (res.some(r => !r.finished)) process.exitCode = 1; else console.log('ALL PASSED');
