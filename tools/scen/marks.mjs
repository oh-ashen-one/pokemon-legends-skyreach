export const query = '?autoplay=1&loop=0';
export default async ({ ev, page }) => {
  const r = await ev(() => new Promise(res => { const t0 = performance.now(); const out = {}; const fps = [];
    const marks = { sneak: 14.5, aim: 18.7, throw: 20.6 };
    const iv = setInterval(() => { const s = +((performance.now() - t0) / 1000).toFixed(1); fps.push(game.fps);
      for (const k in marks) if (demo.t >= marks[k] && !out[k]) out[k] = s;
      if (game.lastCapture?.done && !out.caught) out.caught = s;
      if (demo.markBoss && demo.t >= demo.markBoss && !out.boss) out.boss = s;
      if (demo.markFight) for (const f of [0, 3, 5.6, 8.8, 12, 15.8, 19.2, 21.1, 25.2, 31]) if (demo.t >= demo.markFight + f && !out['f' + f]) out['f' + f] = s;
      if (window.demoDone) { clearInterval(iv); out.end = s; out.avg = fps.reduce((a, b) => a + b) / fps.length; out.min = Math.min(...fps.slice(20)); res(out); } }, 100); }));
  console.log(JSON.stringify(r));
};
