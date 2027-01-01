export const query = '?autoplay=1&loop=0';
export default async ({ ev, shot }) => {
  const ts = (process.env.TS || '2.5,15.8,17.8,19.8,21.3,26.8,29,31.5,38.5,44.2,47.2,51,54,57.4,60.3,68').split(',').map(Number);
  await ev(() => { game.manual = true; });
  for (const t of ts) {
    await ev(t => { if (t - demo.t > 1.2) demo.seek(t - 1.0); while (demo.t < t) game.step(1 / 30); game.world.render(); }, t);
    await shot('m' + t.toFixed(1).padStart(5, '0'), 700);
  }
};
