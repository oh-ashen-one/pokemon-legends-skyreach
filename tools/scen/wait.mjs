export const query = '?autoplay=1&wait=1&t=36&loop=0';
export default async ({ ev, page, shot }) => {
  const a = await ev(() => demo.t); await page.waitForTimeout(500); const b = await ev(() => demo.t);
  await page.keyboard.press('Space'); await page.waitForTimeout(3500);
  const c = await ev(() => ({ t: demo.t, music: game.audio._track?.name, muted: game.audio.muted }));
  console.log(a === b && c.t > b + 1 && !c.muted && c.music ? 'PASS' : 'FAIL', 'wait mode', a, JSON.stringify(c)); await shot('wait');
};
