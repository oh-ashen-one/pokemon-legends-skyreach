import assert from 'node:assert/strict';
export const query = '?play=1&story=1&quality=low';
export default async function ({ page, ev, shot }) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.waitForFunction(() => game.mode === 'play' && game.story);
  await ev(()=>{game.noLock=true;game.passive=true;game.openMenu('settings')});
  await page.locator('[data-nav="s:ambience"] [data-opt="10"]').click({timeout:5000});
  assert.equal(await ev(()=>game.audio.ambienceScale),0.1);
  const file=page.waitForEvent('filechooser',{timeout:5000});
  await page.locator('[data-nav="s:soundtrack"] [data-opt=file]').click({timeout:5000});
  await (await file).setFiles('assets/audio/amb/birds.mp3');
  await page.waitForFunction(()=>game.soundPrefs.music['Base Camp']==='local',undefined,{timeout:7000});
  await ev(()=>game.ui.closeMenu());
  await page.waitForFunction(()=>game.fieldMusic()==='local-area-Base Camp');
  await page.reload();
  await page.waitForFunction(()=>game.mode==='play' && game.fieldMusic()==='local-area-Base Camp');
  assert.equal(await ev(()=>game.audio.ambienceScale),0.1);
  console.log('PASS ambience and local recording after reload');
  assert.deepEqual(errors,[]);
}
