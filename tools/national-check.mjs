import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
import {read,national,speciesData,project,moves} from '../catalog/national.mjs';
import {speciesItems} from '../catalog/species-items.mjs';
import {writeFileSync} from 'node:fs';
const raw=read('version-moves');
const text=buildSync({stdin:{contents:["data","training","experience","balance","world4"].map(s=>"export * from './src/"+s+".js';").join('\n'),resolveDir:process.cwd()},bundle:true,write:false,format:'cjs'}).outputFiles[0].text;
const d=new Function('module',text+';return module.exports')({});
d.RULES.story=true; d.setX4(true);
const active=new Map(d.ALL_IDS.map(id=>[d.SPECIES[id].dex,d.SPECIES[id]]));
const summary={species:0,forms:0,versionRecords:0,active:0,future:0,missingStarter:0,byGen:{},statChecks:0};
const rows=[];
for (const s of Object.values(national.species)) {
  const {form,curve,learn}=speciesData(s.dex);
  assert.equal(speciesData(s.id).species.dex,s.dex);
  assert.equal(speciesItems(s.id).dex,s.dex);
  assert(raw[form.id] && form.xp>0 && form.abilities.length);
  assert(s.capture>=0 && s.capture<=255 && s.friendship>=0 && s.friendship<=255);
  for(const f of s.forms) {
    const a=speciesData(s.dex,f).form;
    assert.equal(a.stats.length,6);
    assert.equal(a.evs.length,6);
    assert(a.evs.every(x=>Number.isInteger(x)&&x>=0&&x<=3));
    assert(a.stats.every(x=>x>0)); summary.forms++;
    for (const group of Object.values(raw[f]||{})) {
      for (const [move,method,lv] of group) assert(move && method && lv>=0 && lv<=100);
      summary.versionRecords+=group.length;
    }
  }
  const live=active.get(s.dex);
  const projection=project(live || {id:s.id,dex:s.dex},d.MOVES);
  assert.deepEqual(projection.stats,live?.stats ?? form.stats);
  assert.equal(projection.capture,s.capture);
  const start=projection.level.filter(([l])=>l<=1);
  if(live) {
    assert(start.length,live.id); summary.active++;
    for(let lv=1;lv<=100;lv++){
      const mon=d.makeMon(live.id,lv), eligible=new Set(projection.level.filter(([n])=>n<=lv).map(([,m])=>m));
      assert(mon.moves.length>=1 && mon.moves.length<=4 && mon.moves.every(k=>eligible.has(k)),live.id+' '+lv);
      assert.equal(d.expToNext(mon),lv>=80?0:curve[lv+1]-curve[lv]);
    }
    const m={evs:Array(6).fill(0)};
    d.train(m,live.id);assert.deepEqual(m.evs,projection.evs);
  } else if(!start.length) summary.missingStarter++; else summary.future++;
  for(const [n,k] of learn.level) assert(n<=100 && moves[k],s.id+' '+k);
  for(let lv=1;lv<=100;lv++){
    const stats=d.statLine(form.stats,lv,Array(6).fill(31),[252,0,0,0,0,252]);
    assert(stats.every(v=>v>0));assert(lv===100 || curve[lv+1]>curve[lv]);summary.statChecks++;
  }
  rows.push({dex:s.dex,name:s.name,id:s.id,game:live?.id,form:projection.form,learnGen:learn.gen,
    supportedLevelOne:start.map(([,m])=>m),sourceOpeningMoves:learn.level.filter(([n])=>n<=1).map(([,m])=>m),
    state:live?'Playable':start.length?'Reference':'Needs a move'});
  summary.species++;summary.byGen[learn.gen]=(summary.byGen[learn.gen]||0)+1;
}
assert.equal(summary.active,d.ALL_IDS.length);
assert.equal(summary.active+summary.future+summary.missingStarter,summary.species);
assert.equal(project({dex:132},{}).level.length,0);
assert.throws(()=>project({dex:25,form:'raichu'},d.MOVES));
assert.equal(project({dex:25},d.MOVES).capture,190);
for(const m of Object.values(d.MOVES)){
  const ref=moves[m.name.toLowerCase().replace(/[^a-z0-9]/g,'')];
  assert(ref,m.id);
  if(m.power && ref.baseCritDenominator) assert.equal(m.crit??1/24,1/ref.baseCritDenominator,m.id);
  if(m.power)assert.equal(d.special.has(m.id),ref.category==='Special',m.id);
}
assert.equal(summary.species,1025);assert.equal(summary.forms,1351);
assert.equal(summary.versionRecords,665810);
assert.equal(summary.statChecks,102500);
assert.throws(()=>speciesData(25,'eevee'));
assert.equal(speciesData(25).learn.machine.includes('thunderpunch'),true);
assert.equal(speciesData(25).learn.level.some(([,m])=>m==='thunderpunch'),false);
assert.deepEqual(d.makeMon('pikachu',5).moves,['quickAttack','thunderShock','thunderWave']);
const counts=d.RAID_ALLIES.map(()=>0),indices=counts.map((_,i)=>i);
let seed=1234;
for(let t=0;t<100000;t++) {
  const chosen=d.shuffled(indices,()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)).slice(0,2);
  assert.notEqual(chosen[0],chosen[1]);for(const i of chosen)counts[i]++;
}
for(const n of counts)assert(Math.abs(n-200000/counts.length)<900);
if(process.argv[2]) writeFileSync(process.argv[2],JSON.stringify({summary,rows}));
console.log('PASS National',summary,'raid draws',counts);
