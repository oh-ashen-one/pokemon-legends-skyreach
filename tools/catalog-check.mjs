import assert from 'node:assert/strict';
import {items,natures,evolutions,lookup,sources} from '../catalog/index.mjs';
assert.equal(Object.keys(items).length,2246);
assert.equal(Object.keys(natures).length,25);
assert.equal(evolutions.length,702);
assert.equal(Object.values(items).filter(i=>i.showdown).length,593);
for(const key of Object.keys(items)){
 const item=lookup(key);
 assert(item.rules.every(e=>e&&(e.hold===key||e.use===key)),key);
 assert(item.wild.every(h=>h.percent>=0 && h.percent<=100),key);
}
assert(lookup('metal-coat').rules.some(e=>e.from==='scyther'&&e.trigger==='trade'&&e.hold));
assert(lookup('metal-coat').rules.some(e=>e.from==='scyther'&&e.use&&e.group==='legends-arceus'));
assert(lookup('thunder-stone').rules.some(e=>e.from==='pikachu'&&e.to==='raichu'));
assert(lookup('tm32').machines.some(x=>x.group==='scarlet-violet'&&x.move==='swift'));
assert(lookup('light-ball').wild.some(h=>h.species==='pikachu'&&h.areas.length));
assert.deepEqual(lookup('cheri-berry').forage,['valley','canyon']);
assert.equal(lookup('cheri-berry').respawnSeconds,600);
console.log('PASS',sources.items,'items,',sources.holders,'wild records, evolution, machine and forage references');
