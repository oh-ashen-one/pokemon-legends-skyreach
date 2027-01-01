// Runs the demo in real time and samples frames.
export const query = '?autoplay=1&loop=0' + (process.env.Q || '');
export default async ({ ev, shot, page, log }) => {
  const until = +(process.env.TO || 90); let i = 0; const fps = [];
  while (true) {
    const s = await ev(() => ({ t: demo.t, done: !!window.demoDone, fps: game.fps, b: demo.markBoss, f: demo.markFight }));
    fps.push(s.fps);
    await shot(`l${String(i++).padStart(3, '0')}_${s.t.toFixed(1)}`);
    if (s.done || s.t > until) { console.log(JSON.stringify(s)); break; }
    await page.waitForTimeout(+(process.env.GAP || 1500));
  }
  console.log('avg fps', (fps.reduce((a, b) => a + b) / fps.length).toFixed(1), 'min', Math.min(...fps.slice(2)).toFixed(1));
};
