import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
export const query = '?quality=low';
export default async function ({page,ev,shot}) {
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  const title = async () => {
    await page.waitForFunction(()=>game.mode==='title' && window.ready);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.pk-tbtn.campaign',{timeout:5000});
    await page.waitForTimeout(600);
  };
  const start = async () => {
    await page.locator('[data-t="1"]').click();
    await page.locator('.pk-sheet.setup .go').click();
    await page.waitForFunction(()=>game.mode==='play' && game.story);
    if (await ev(()=>!!game.cine)) await page.keyboard.press('Enter');
    await page.waitForFunction(()=>!game.cine && !game.adv.busy);
    await ev(()=>{game.noLock=true;game.passive=true;});
    await page.waitForTimeout(1200);
  };
  const slot = 'skyreach-save-v1-classic';
  await title(); await shot('campaign-start'); await start();
  assert.equal(await ev(key=>JSON.parse(localStorage.getItem(key)).training.mode,slot),'classic');

  await page.waitForTimeout(4400);
  await shot('field');
  const ranges = await ev(()=>[55,100].map(d=>{
    const vals = Array.from({length:100},()=>game.adv.wildLevel(dbg.DATA.SPECIES.eevee,dbg.L.camp.x,dbg.L.camp.z-d));
    return [Math.min(...vals),Math.max(...vals)];
  }));
  assert.deepEqual(ranges,[[3,5],[5,6]]);
  console.log('PASS new checkpoint and 200 Eevee samples',ranges);
  await ev(()=>{game.playTime+=16;});
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).playTime>15,slot,{timeout:4000});
  await page.reload(); await title();
  await page.getByText('Save files',{exact:true}).click();
  await shot('files',350);
  const download = page.waitForEvent('download',{timeout:5000});
  await page.locator('.pk-files section button:enabled').first().click();
  const bytes = await readFile(await (await download).path());
  console.log('PASS checkpoint timer and export', bytes.length);
  const second = await page.context().browser()?.newContext();
  const receive = second ? await second.newPage() : page;
  if (second) {
    await receive.goto(page.url());
    await receive.waitForFunction(()=>window.ready && game.mode==='title');
    await receive.keyboard.press('Enter');
    await receive.getByText('Save files',{exact:true}).click();
  } else await ev(()=>localStorage.clear());
  const input = receive.locator('.pk-files input');
  await input.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"bad":1}')});
  await receive.waitForSelector('.pk-files [role=status]:has-text("Invalid")',{timeout:4000});
  assert.equal(await receive.evaluate(k=>localStorage.getItem(k),slot),null);
  await input.setInputFiles({name:'game.json',mimeType:'application/json',buffer:bytes});
  await receive.getByText('Restore Classic',{exact:true}).click({timeout:4000});
  await receive.waitForTimeout(600);
  await receive.locator('[data-t="1"]').click();
  await receive.waitForFunction(()=>game.mode==='play' && game.story);
  assert.equal(await receive.evaluate(()=>game.party[0].uid),JSON.parse(bytes).data.party[0].uid);
  console.log('PASS import, continuation and identity',second?'fresh context':'cleared test storage');
  await second?.close();
  assert.deepEqual(errors,[]);
}
