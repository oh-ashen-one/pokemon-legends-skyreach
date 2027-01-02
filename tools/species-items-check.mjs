import assert from 'node:assert/strict';
import { species, summary, familyPaths, speciesItems, itemsForUsage } from '../catalog/species-items.mjs';
import { items, evolutions, sources, encounters } from '../catalog/index.mjs';

assert.equal(Object.keys(species).length, summary.species);
assert(summary.species >= 1025);
assert.equal(new Set(Object.values(species).map(s => s.dex)).size, summary.species);
const forms = new Set(), incoming = new Set(), outgoing = new Set();
let holders = 0, users = 0, located = 0;
for (const slug of Object.keys(species)) {
  const row = speciesItems(slug);
  assert(row.forms.includes(row.defaultForm));
  for (const form of row.forms) {
    assert(!forms.has(form));
    forms.add(form);
  }
  assert(new Set(row.incoming.map(e => e.from)).size <= 1);
  for (const e of row.incoming) { assert.equal(e.to, slug); incoming.add(e.id); }
  for (const e of row.outgoing) { assert.equal(e.from, slug); outgoing.add(e.id); }
  for (const e of row.wild) {
    assert(row.forms.includes(e.form) && items[e.item] && e.generation > 0);
    assert.equal(e.areas, encounters[e.form+'@'+e.version] ?? null);
    assert(e.percent >= 0 && e.percent <= 100);
    if (e.areas) located++;
    holders++;
  }
  for (const u of row.users) {
    assert(u.form === null || row.forms.includes(u.form));
    assert(items[u.item].showdown.users.includes(u.label));
    users++;
  }
  assert(familyPaths(slug).some(path => path.chain.includes(slug)));
}
assert.equal(forms.size, summary.forms);
assert.equal(holders, sources.holders);
assert.equal(users + summary.unmatchedUsers.length, Object.values(items).reduce((n, i) => n + (i.showdown?.users.length ?? 0), 0));
assert.deepEqual(incoming, outgoing);
assert.equal(incoming.size, evolutions.length);
assert.equal(familyPaths('eevee').length, 8);
assert(familyPaths('scizor').some(p => p.steps.some(s => s.choices.some(e => e.hold === 'metal-coat'))));
assert(speciesItems('pikachu').wild.some(h => h.item === 'light-ball' && h.areas));
const sample = speciesItems('rattata', { form:'rattata-alola', version:'sun' });
assert(sample.wild.length && sample.wild.every(h => h.form === 'rattata-alola' && h.version === 'sun'));
assert.throws(() => speciesItems('rattata', { form:'pikachu' }), RangeError);
assert.equal(speciesItems('constructor'), null);
assert(itemsForUsage('hold-to-evolve').some(i => i.id === 'metal-coat'));
const power = Object.values(items).filter(i => i.training);
assert.equal(power.length, 6);
for (const i of power) {
  assert(i.sourceEffect && i.effect.includes('8 '));
  assert.deepEqual(i.training.bonusByGeneration, { 4:4, 7:8 });
  assert.equal(i.training.speedMultiplier, 0.5);
}
console.log('PASS', summary, { located });
