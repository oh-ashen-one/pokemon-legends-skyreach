const fs=require('node:fs'), path=require('node:path'), cp=require('node:child_process'), assert=require('node:assert/strict');
// Use a scratch directory for the generated test roster. No models or save data are read.
const audit=path.resolve(process.argv[2]);
const root=process.cwd(), temp=fs.mkdtempSync(path.join(path.dirname(audit),'expansion-'));
const {buildSync}=require(root+'/node_modules/esbuild');
fs.cpSync('src',temp+'/src',{recursive:true});
const roster=require(temp+'/src/roster4.json'), rows=require(audit).rows;
const national=require(root+'/catalog/national.json');
const tag=r=>({dex:r.dex,name:r.name,biome:'coast',rarity:'l',time:'a'});
const run=()=>{
 fs.writeFileSync(temp+'/src/roster4.json',JSON.stringify(roster));
 return cp.spawnSync(process.execPath,[root+'/tools/sync-roster.mjs'],{cwd:temp,encoding:'utf8'});
};
let gaps=0;
for(const r of rows.filter(r=>r.state==='Needs a move')){
 roster[r.id]=tag(r);
 const result=run();assert(result.status!==0 && result.stderr.includes('No supported opening move for '+r.id),result.stderr);
 delete roster[r.id];gaps++;
}
const future=rows.filter(r=>r.state==='Reference');
for(const r of future)roster[r.id]=tag(r);
const result=run();assert.equal(result.status,0,result.stderr);console.log(result.stdout);
const text=buildSync({stdin:{contents:['data','training','experience'].map(s=>"export * from './src/"+s+".js';").join('\n'),resolveDir:temp},nodePaths:[root+'/node_modules'],bundle:true,write:false,format:'cjs'}).outputFiles[0].text;
const d=new Function('module',text+';return module.exports')({});d.RULES.story=true;d.setX4(true);
let levels=0;
for(const r of future){
 const s=national.species[r.dex],form=national.forms[s.default],live=d.SPECIES[r.id];
 assert.deepEqual(live.stats,form.stats);assert.deepEqual(live.types,form.types);assert.equal(live.rate,s.capture);
 for(let level=1;level<=100;level++){
  const m=d.makeMon(r.id,level);
  assert(m.moves.length>0 && m.moves.length<=4 && m.moves.every(k=>d.MOVES[k]) && m.maxHp>0,r.id);
  assert.equal(d.expToNext(m),level>=80?0:national.curves[s.growth][level+1]-national.curves[s.growth][level]);
  levels++;
 }
 const m={evs:Array(6).fill(0)};d.train(m,r.id);assert.deepEqual(m.evs,form.evs);
}
assert.equal(levels,future.length*100);
assert.equal(rows.length,d.ALL_IDS.length+gaps);
console.log({levels,added:future.length,gaps,temp});
