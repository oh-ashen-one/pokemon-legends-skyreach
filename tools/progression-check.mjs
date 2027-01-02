// Run from the Lab root with node tools/progression-check.mjs
import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
const contents=['data','experience','training','story'].map(s=>"export * from './src/"+s+".js';").join('\n');
const code=buildSync({stdin:{contents,resolveDir:process.cwd()},bundle:true,write:false,format:'esm'}).outputFiles[0].text;
const d=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
d.RULES.story=true; d.setX4(true); assert(d.DEX_ORDER.length>=405);
for(const id of d.DEX_ORDER) {
  for(let level=1;level<=d.CAMPAIGN_CAP;level++) {
    const cost=d.expToNext({id,level});
    assert(level===80?cost===0:cost>0,id);
    assert(d.encounterXP(id,level,level)>0,id);
    const mon={id,level,exp:Math.floor(Math.round((40+level*12)*11*(level<15 ? .6 : 1))/2)};
    d.restoreProgress(mon);
    assert(Math.abs(mon.exp-cost/2)<=1);
    const same=mon.exp;d.restoreProgress(mon,d.XP_VERSION);assert.equal(mon.exp,same);
  }
}
assert.equal(d.expToNext({id:'pikachu',level:5}),91);
assert.equal(d.expToNext({id:'squirtle',level:5}),44);
assert.equal(d.encounterXP('eevee',5,5),66);
assert.equal(d.encounterXP('magikarp',5,5),41);
assert(d.encounterXP('eevee',5,10)<66);
assert(d.encounterXP('eevee',5,3)>66);
const next=(m,source,mode,chapter)=>{
  m.exp+=d.campaignXP(source,{mode},m,m,chapter);
  while(d.expToNext(m)&&m.exp>=d.expToNext(m)){m.exp-=d.expToNext(m);m.level++;}
};
// Single lead. The story supplies the objectives and trainers. Wild species and
// encounter levels are a fixed scenario, not a prediction of random spawn counts.
function route(mode,id='pikachu',extra=0) {
  const m={id,level:5,exp:0}, ends=[],before=[];
  let chapter;
  const add=source=>next(m,source,mode,chapter);
  const fight=(species,level)=>add({species,level});
  const team=(ids,lv)=>ids.forEach((k,i)=>{
    const level=lv+(i===ids.length-1?1:0)-(i===0&&ids.length>2?1:0);
    fight(d.formAt(d.SPECIES[k]?k:'lucario',level),level);
  });
  const pools=[['eevee','shinx','mareep'],['psyduck','magikarp','slowpoke'],['gastly','froakie','ivysaur'],['machop','gible','larvitar'],['haunter','houndour','zorua'],['gabite','luxio','riolu'],['charmeleon','quilava','machoke'],['dragonair','luxio','haunter']];
  for(const [j,c] of d.CHAPTERS.entries()){
    chapter=c.lv;
    const quest=(kind,level=c.lv)=>add({quest:kind,level});
    let idx=0;
    const wild=()=>{const k=idx++;fight(pools[j][k%3],j===0?[4,4,5,5,6,6][k%6]:c.lv-1+k%4)};
    for(let i=0;i<extra&&j<8;i++)wild();
    for(const t of c.steps){
      if(t.k==='catch'||t.k==='wins')for(let i=0;i<t.n;i++)wild();
      if(t.k==='trainers')for(const trainer of d.TRAINERS.filter(x=>x.reg===c.reg&&x.lv>=c.lv-1).slice(0,t.n))team(trainer.team,trainer.lv);
      if(t.k==='cores'){
        for(const k of (t.waves?.flat()||t.guards||[]).filter(Boolean)){
          const key=d.SPECIES[k]?k:'lucario';
          fight(t.mode==='rampage'?key:d.formAt(key,c.lv+10),c.lv+(t.mode==='rampage'?3:2));
        }
        if(t.mode==='rampage')quest('rampage',c.lv+3);
        else if(t.mode!=='rift')for(let i=0;i<t.n;i++)quest(t.mode==='scout'?'scout':'core');
      }
      if(['catch','wins','trainers','cores','goto'].includes(t.k))quest('objective',c.lv+2);
      if(t.k==='duel')team(t.team,t.lv);
      if(t.k==='rival'){
        const r=d.RIVAL_FIGHTS[t.id],ids=r.team.map(x=>x==='star'?'venusaur':x);
        ids.push(ids.shift());if(t.id==='r1')before.push(m.level);team(ids,r.lv);
      }
      if(t.k==='boss'){before.push(m.level);fight(t.id,d.BOSS_LV[t.id]);}
    }
    ends.push(m.level);
  }
  return {ends,before};
}
for(const mode of Object.keys(d.profiles)){
  const m={id:'pikachu',level:5,exp:0};
  let wins=0,first;
  while(m.level<25&&wins<500){
    next(m,{species:'eevee',level:m.level},mode);wins++;
    if(!first&&m.level>5)first=wins;
  }
  const {ends,before}=route(mode);
  assert.equal(first,2);
  assert(wins>=60 && wins<=85);
  const targets=[14,...Object.values(d.BOSS_LV)];
  assert.equal(before.length,targets.length);
  for(const [i,level] of before.entries()) assert(Math.abs(level-targets[i])<=3,mode+' encounter '+i);
  console.log(mode,'equal-level Eevee wins to 6 and 25',first,wins,'chapter ends',ends.join(' '),'pre-rival then pre-boss',before.join(' '));
  console.log(' +5 wild per chapter',route(mode,'pikachu',5).ends.join(' '),'Squirtle line',route(mode,'squirtle').ends.join(' '));
}
console.log('PASS curves, yields and save migration for',d.DEX_ORDER.length,'species');
