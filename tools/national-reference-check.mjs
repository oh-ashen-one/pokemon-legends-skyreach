import assert from 'node:assert/strict';
import {read,national,speciesData,project,moves} from '../catalog/national.mjs';
import {speciesItems} from '../catalog/species-items.mjs';
const raw=read('version-moves');
const summary={species:0,forms:0,versionRecords:0};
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
  assert(learn.level.length && curve);
  summary.species++;
}
assert.deepEqual(summary,{species:1025,forms:1351,versionRecords:665810});
assert.equal(Object.keys(moves).length,954);
console.log('PASS',summary);
