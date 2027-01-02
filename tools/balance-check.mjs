import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
const text = buildSync({stdin:{contents:["data","training","balance","move-notes"].map(s=>"export * from './src/"+s+".js';").join('\n'),resolveDir:process.cwd()},bundle:true,write:false,format:'esm'}).outputFiles[0].text;
const d=await import('data:text/javascript;base64,'+Buffer.from(text).toString('base64'));
d.RULES.story=true; d.setX4(true); assert(d.DEX_ORDER.length>=405);
const genes={ivs:Array(6).fill(15),evs:Array(6).fill(0),nature:'hardy'};
const mon=(id,lv)=>d.makeMon(id,lv,false,genes);
const p=mon('pikachu',5),e=mon('eevee',5),moves=d.MOVES;
assert.equal(p.maxHp,19);
assert.deepEqual(d.movesAt('pikachu',10),['quickAttack','thunderShock','thunderWave']);
assert.equal(d.effectiveness('poison',['fairy']),2);
assert.equal(d.effectiveness('poison',['fairy','steel']),0);
assert.equal(d.effectiveness('ice',['dragon','flying']),4);
assert.equal(d.typeFactor(2),1.6);
assert.equal(moves.thunderPunch.st[1],0.1);
assert.equal(moves.extremeSpeed.priority,2);
assert.equal(moves.quickAttack.priority,1);
for(const m of Object.values(moves))assert(d.describeMove(m)?.length>10,m.id);
const six=n=>Array(6).fill(n);
assert.deepEqual(d.statLine(six(100),50,six(31),six(0),'adamant'),[175,132,120,108,120,120]);
assert.equal(d.natureNames.length,25);
const old={...p,hp:30,maxHp:60,nature:undefined};d.refreshStats(old);
assert.equal(old.nature,'hardy');assert.equal(old.hp,10);
const a=mon('pikachu',50),b=mon('eevee',50),hit=x=>d.baseDamage(a,x,moves.thunderbolt);
assert.equal(hit(b),hit({...b,maxHp:b.maxHp*2}));
assert(hit(b)>hit({...b,spdef:b.spdef*2}));
assert.equal(hit(b),hit({...b,def:b.def*2}));
const move={delivered:0};assert.equal(Array.from({length:5},()=>d.partialHit(move,3,.2)).reduce((a,b)=>a+b),3);
const odds=(x,k,s,seconds=0)=>{const B=d.BALLS[k], sp=d.SPECIES[x.id];
 return d.captureProbability(x,sp.rate,B.mul*(B.bonus?.({mon:x,sp},{battle:{t:seconds},world:{sky:{}}})??1),s)};
for(const id of d.DEX_ORDER){
 for(let lv=1;lv<=100;lv++){
  const x=mon(id,lv),low={...x,hp:1};
  const basic=odds(x,'poke');
  assert(basic>0&&basic<=1&&odds(low,'poke')>=basic&&odds(x,'great')>=basic&&odds(x,'ultra')>=odds(x,'great')&&odds(low,'poke','para')>=odds(low,'poke'));
 }
}
assert.equal(odds(e,'quick',null,6),odds(e,'poke'));
assert.equal(odds(e,'timer',null,60),odds(e,'timer',null,90));
assert.equal(odds(e,'premier'),odds(e,'poke'));
const pct=x=>+(100*x).toFixed(1);
console.log('Lv5 Eevee',Object.fromEntries(['poke','great','ultra','quick','timer'].map(k=>[k,[pct(odds(e,k)),pct(odds({...e,hp:1},k)),pct(odds({...e,hp:1},k,'para'))]])));
console.log('PASS',d.DEX_ORDER.length*100,'species levels,',Object.keys(moves).length,'move notes, HP, nature, types, damage and captures');
