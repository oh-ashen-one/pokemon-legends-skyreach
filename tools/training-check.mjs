// Run with node tools/training-check.mjs from the repository root.
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
const bundle = buildSync({entryPoints:['src/training.js'], bundle:true, write:false, format:'esm'});
const {statLine, train, combatRatio, trainerScore, campaignXP} =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

const six = value => Array(6).fill(value);
assert.deepEqual(statLine(six(100),50,six(31),six(0)), [175,120,120,120,120,120]);
assert.deepEqual(statLine(six(100),50,six(31),[252,252,0,0,0,4]), [207,152,120,120,120,121]);
const mon = {evs:six(0)};
for (let n = 0; n < 150; n++) train(mon,'pikachu');
assert.deepEqual(mon.evs,[0,0,0,0,0,252]);
mon.evs = [252,6,0,0,0,251];
assert.equal(train(mon,'pikachu'),true);
assert.equal(mon.evs[5],252);
assert.equal(train(mon,'bulbasaur'),false);
const att = {atk:50,spa:100,types:['electric']}, def = {def:100,spdef:50,hp:50,maxHp:100};
const move = {id:'thunderbolt',type:'electric',power:90};
assert.equal(combatRatio(att,def,move),2);
assert.equal(combatRatio(att,def,{id:'quickAttack'}),0.5);
const score = (mode,hp) => trainerScore(mode,att,{...def,hp},move,1,0.5);
assert(score('veteran',10) > score('veteran',50));
assert.equal(score('classic',10),score('classic',50));
for (const [mode,expected] of [['casual',76],['classic',66],['veteran',59]]) {
  const active = {level:5};
  assert.equal(campaignXP({species:'eevee',level:5},{mode},active,active,10),expected);
}
console.log('PASS neutral stats, EV caps, damage classes, trainer decisions, level-based XP');
