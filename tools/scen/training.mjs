import assert from 'node:assert/strict';
export const query = '?play=1&story=1&quality=low';
export default async function ({ page, ev, shot }) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.waitForFunction(() => game.mode === 'play' && game.story);
  const ids = await ev(async () => {
    const g = game;
    g.noLock = true; g.passive = true; g.manual = true;
    g.training.slot = 'veteran';
    await dbg.loadAll(['pikachu','eevee','squirtle','bulbasaur']);
    g.adv.act('starter','squirtle');
    g.addMon(dbg.DATA.makeMon('eevee',5)); g.box.push(dbg.DATA.makeMon('bulbasaur',7));
    return g.party.map(m => [m.id,m.level,m.ivs.length]);
  });
  assert.deepEqual(ids, [['pikachu',5,6],['squirtle',5,6],['eevee',5,6]]);
  const rewards = await ev(() => {
    const g = game;
    const results = [];
    for (const [mode, unlocked] of [['casual',false],['classic',false],['classic',true],['veteran',false]]) {
      for (const m of g.party) { m.exp = 0; m.evs.fill(0); }
      Object.assign(g.training,{ mode, unlocked, holder: mode === 'veteran' ? g.party[2].uid : null });
      g.awardEncounter({ id:'pikachu', mon:{level:2} });
      results.push(g.party.map(m => [m.exp,m.evs[5]]));
    }
    return results;
  });
  assert.deepEqual(rewards, [[[32,2],[24,2],[24,2]],[[28,2],[0,0],[0,0]],[[28,2],[14,2],[14,2]],[[25,2],[0,0],[13,2]]]);
  console.log('PASS starter levels, XP and EV eligibility',rewards);
  await ev(() => game.openMenu('party'));
  await page.locator('[data-nav="act:share"]').click({timeout:5000});
  assert(await ev(() => game.training.holder === game.party[0].uid));
  await shot('training',350);
  assert.deepEqual(errors,[]);
}
