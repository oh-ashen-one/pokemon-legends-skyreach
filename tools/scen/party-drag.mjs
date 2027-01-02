import assert from 'node:assert/strict';
export const query = '?play=1&story=1&quality=low';
export default async function ({ page, ev, shot }) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.waitForFunction(() => game.mode === 'play' && game.story);
  await ev(async () => {
    const g = game;
    g.noLock = true; g.passive = true; g.manual = true;
    await dbg.loadAll(['pikachu','eevee','squirtle','bulbasaur']);
    g.adv.act('starter','squirtle');
    g.addMon(dbg.DATA.makeMon('eevee',5)); g.box.push(dbg.DATA.makeMon('bulbasaur',7));
  });
  await ev(() => game.openMenu('party'));
  const drag = async (a,b) => {
    await page.waitForTimeout(600);
    const pos = async s => {const r = await page.locator('[data-nav="'+s+'"]').first().boundingBox();return [r.x+r.width/2,r.y+r.height/2];};
    const from=await pos(a),to=await pos(b);
    await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to,{steps:10}); await page.mouse.up();
  };
  await drag('p:0','p:1');
  assert.deepEqual(await ev(()=>[game.party[0].id,game.party[game.lead].id]),['squirtle' ,'pikachu']);
  await ev(()=>game.openMenu('box'));
  await drag('x:0','p:2');
  assert.deepEqual(await ev(()=>[game.party[2].id,game.box[0].id]),['bulbasaur','eevee']);
  console.log('PASS drag within party and across box, keeping the lead');
  assert.deepEqual(errors,[]);
}
