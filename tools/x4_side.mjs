// Has the playtest bot fight every gym, the League, raid dens and giant invasions for real.
// node tools/x4_side.mjs [filter...]   (DIFF=hard SKILL=0.4)
import fs from 'node:fs';
import { withBrowser, waitReady } from './harness.mjs';
const src = fs.readFileSync('tools/bot.js', 'utf8');
const only = process.argv.slice(2), diff = process.env.DIFF || 'medium', skill = +(process.env.SKILL || 0.4);
await withBrowser(async ({ page, url, errors }) => {
  await page.goto(url + '/?play=1&story=1&x4=1&quality=low'); await waitReady(page, errors, 'window.ready && game.mode === "play"', 180000);
  await page.addScriptTag({ content: src });
  const keys = await page.evaluate(skill => { game.x.w4.sweep = () => {}; bot.init({ skill }); bot.world = () => bot.stop();
    return [...dbg.STORY4.GYMS.map(G => 'gym-' + G.id), 'league', ...Object.keys(dbg.WORLD4.DENS).map(r => 'den-' + r), 'giant-snorlax', 'giant-steelix', 'giant-gengar']; }, skill);
  let bad = 0; const out = [];
  for (const k of keys) { if (only.length && !only.some(o => k.includes(o))) continue;
    const r = await page.evaluate(async ([k, diff]) => {
      const g = game, A = g.adv, S = A.saga, W = dbg.WORLD4, J = dbg.SAGA.JUMPS4, [kind, id] = k.split('-');
      const jump = kind === 'gym' || kind === 'league' ? k : kind === 'den' ? '_t' : 'invasion';
      if (kind === 'den') J._t = { ch: W.DENS[id].ch, st: 0, site: W.DENS[id].site, t: 12, lv: dbg.STORY.CHAPTERS[W.DENS[id].ch].lv + 3 };
      await g.x.jump(jump); A.s.diff = diff; g.timers = []; bot.log.fights = []; bot.fb = null; bot.wantCatch = false;
      let won, start;
      const talk = async n => { await dbg.load(n.key); const [x, z] = A.freeNear(n.pos.x + 2, n.pos.z + 2); g.player.place(x, z); n.show(); A.talkTo(n); };
      if (kind === 'gym') { won = () => !!S.s.badges[id]; start = () => talk(A.byId[id]); }
      if (kind === 'league') { won = () => S.s.champ > 0; start = () => talk(A.byId.guide); }
      if (kind === 'den') { const [x, z] = dbg.SITES4[W.DENS[id].site]; won = () => !!A.s.ev.raid; start = async () => { g.player.place(x + 3, z); S.build(W.DENS[id].site); A.run(() => S.enterDen(id)); }; }
      if (kind === 'giant') { won = () => !!A.s.ev.giant; start = async () => { await dbg.load(id); const I = S.inv || S.startInvasion(id); g.player.place(I.x + 10, I.z); }; }
      let tries = 0; const t0 = g.playTime;
      while (tries < 3 && !won()) { tries++; g.healAll(); g.inv.hyper = kind === 'league' ? 15 : 6; g.inv.potion = 0; g.inv.revive = 3; g.inv.oran = 0;
        const n0 = bot.log.fights.length; await start(); bot.finished = () => won() || (bot.log.fights.length > n0 && !g.battle && !g.cine && !A.busy && !S.league && g.mode === 'play');
        for (let i = 0; i < 40 && !bot.finished(); i++) await bot.run(30); if (!bot.finished()) break; }
      return { k, ok: !!won(), tries, secs: Math.round(g.playTime - t0), fights: bot.log.fights.map(f => `${f.foe}:${f.t}s/${f.pots || 0}p/${f.faints || 0}f${f.lost ? '!' : ''}`).join(' ') };
    }, [k, diff]);
    out.push(r); if (!r.ok) bad++; console.log(r.ok ? 'PASS' : 'FAIL', JSON.stringify(r)); }
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify({ diff, skill, out }, null, 1));
  if (errors.length) console.log(errors.slice(0, 5)); console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); if (bad) process.exitCode = 1;
}, { width: 640, height: 360 });
