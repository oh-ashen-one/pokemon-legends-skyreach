import assert from 'node:assert/strict';
export const query='?play=1&story=1&quality=low';
export default async function({page,ev,shot}){
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.waitForFunction(()=>game.story&&game.mode==='play');
  const result=await ev(()=>{
    game.noLock=true;game.passive=true;
    const {SPECIES,BALLS,makeMon}=dbg.DATA;
    const e=makeMon('eevee',5);
    const c={mon:e,sp:SPECIES.eevee,state:'battle',center:game.player.pos.clone(),radius:1};
    const expected=game.catchChance(c,'poke');
    const mock=Object.create(game);
    mock.ballSel='master';mock.creatures=[c];mock.battle=null;
    mock.balls=[{kind:'poke',mesh:{position:c.center.clone()},vel:c.center.clone().multiplyScalar(0),g:0,t:0}];
    let actual;mock.beginCapture=b=>actual=b.chance;mock.updateBalls(.1);
    const first=game.party[0];
    const out=[expected,actual,game.catchChance({...c,noCatch:true},'master'),game.catchChance({...c,alpha:true},'master'),first.maxHp,first.nature,Object.keys(BALLS).length];
    game.openMenu('party');return out;
  });
  console.log('Thrown ball, actual, trainer, alpha, HP, nature, balls',result);
  assert(result[0]>0&&result[0]<1&&result[0]===result[1]&&!result[2]&&!result[3]&&result[4]>=18&&result[4]<=20&&result[5]&&result[6]===10);
  await page.waitForSelector('.move-note');await shot('lab-moves',500);
  await ev(()=>{game.openMenu('dex');game.ui._focus('d:'+dbg.DATA.DEX_ORDER.indexOf('pikachu'));});
  await page.locator('.pk-matchups summary').click();
  await page.waitForSelector('.pk-defense',{timeout:4000});
  assert.equal(await page.locator('.pk-defense i').count(),18);
  await shot('lab-chart',500);
  assert.deepEqual(errors,[]);
  console.log('PASS catch on collision, trainer and boss restrictions, move notes and defense chart');
}
