export const query = '?play=1&story=1&x4=1';
export default async function ({ ev, page }) {
  await page.waitForFunction(() => game.mode === 'play' && game.story);
  const rewards = await ev(() => {
    const g = window.game;
    g.noSave = true;
    g.deep = false;
    return [true, false].map(first => {
      const active = { ...g.party[0], uid: 'active', level: 20, exp: dbg.DATA.expToNext(20) - 1 };
      const reserve = { ...active, uid: 'reserve', exp: 0 };
      g.party = first ? [active, reserve] : [reserve, active];
      g.lead = g.party.indexOf(active);
      g.giveExp(280, active, 1.2, 20);
      return [active.level, reserve.exp];
    });
  });
  if (rewards.some(([level, xp]) => level !== 21 || xp !== 210))
    throw Error('Party order affected XP: ' + JSON.stringify(rewards));
  console.log('XP independent of slot', rewards);
}
