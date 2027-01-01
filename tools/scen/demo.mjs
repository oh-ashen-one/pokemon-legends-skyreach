export const query = '?autoplay=1&loop=0' + (process.env.Q || '');
export default async ({ ev, shot, adv, page, log }) => {
  const from = +(process.env.FROM || 0), to = +(process.env.TO || 80), step = +(process.env.STEP || 3);
  await ev(() => { game.manual = true; }); if (process.env.CLEAN) await ev(() => { game.ui.bossIntro = () => {}; game.ui.catchBanner = () => {}; game.ui.say = () => {}; });
  if (from) await ev(f => demo.seek(f), from);
  let t = from + (from ? 0.5 : 1.5); await ev(t => { while (demo.t < t) game.step(1 / 30); }, t);
  while (t < to) {
    await ev(() => game.world.render()); await shot('d' + t.toFixed(1).padStart(5, '0'), +(process.env.WAIT || 250));
    if (await ev('!!window.demoDone')) break;
    t += step; await ev(t => { let n = 0; while (demo.t < t && n++ < 2000) game.step(1 / 30); }, t);
  }
  await log('({...dbg.state(), boss: demo.markBoss, t: demo.t})');
};
