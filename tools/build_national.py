"""Compile PokéAPI CSVs into an offline mechanics reference. Run from game root."""
import csv, json, sys
from collections import Counter, defaultdict
from pathlib import Path

root = Path(sys.argv[1])
def rows(key):
    with (root/(key+'.csv')).open(encoding='utf-8-sig', newline='') as f:
        yield from csv.DictReader(f)
def names(key):
    return {r['id']: r['identifier'] for r in rows(key)}
def save(key, data):
    Path('catalog', key+'.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',',':'))+'\n', encoding='utf8')

types, abilities = names('types'), names('abilities')
moves, methods = names('moves'), names('pokemon_move_methods')
versions = names('version_groups')
english = {r['pokemon_species_id']:r['name'] for r in rows('pokemon_species_names') if r['local_language_id']=='9'}
species, forms = {}, {}
for r in rows('pokemon_species'):
    i=r['id']
    species[i]=dict(id=r['identifier'],name=english[i],dex=int(i),generation=int(r['generation_id']),
        capture=int(r['capture_rate']),friendship=int(r['base_happiness']),growth=int(r['growth_rate_id']),
        genderRate=int(r['gender_rate']),chain=int(r['evolution_chain_id']),baby=r['is_baby']=='1',
        legendary=r['is_legendary']=='1',mythical=r['is_mythical']=='1',forms=[])
for r in rows('pokemon'):
    sp=species[r['species_id']]
    form=dict(id=r['identifier'],number=int(r['id']),dex=sp['dex'],heightDm=int(r['height']),weightHg=int(r['weight']),
        xp=int(r['base_experience']) if r['base_experience'] else None,stats=[None]*6,evs=[None]*6,types=[],abilities=[])
    forms[r['id']]=form
    sp['forms'].append(form['id'])
    if r['is_default']=='1':
        assert 'default' not in sp
        sp['default']=form['id']
for r in rows('pokemon_stats'):
    f=forms[r['pokemon_id']]
    j=int(r['stat_id'])-1
    assert f['stats'][j] is None
    f['stats'][j]=int(r['base_stat'])
    f['evs'][j]=int(r['effort'])
for r in rows('pokemon_types'):
    forms[r['pokemon_id']]['types'].append(types[r['type_id']])
for r in rows('pokemon_abilities'):
    forms[r['pokemon_id']]['abilities'].append(dict(id=abilities[r['ability_id']],hidden=r['is_hidden']=='1',slot=int(r['slot'])))
curves=defaultdict(lambda:[0]*101)
for r in rows('experience'):
    curves[r['growth_rate_id']][int(r['level'])]=int(r['experience'])
assert all(all(a<b for a,b in zip(v[1:],v[2:])) for v in curves.values())
assert all('default' in s and str(s['growth']) in curves for s in species.values())
assert all(all(f['stats']) and None not in f['evs'] and f['types'] for f in forms.values())
byform={v['id']:v for v in forms.values()}
assert len(forms)==len(byform)
assert all(byform[s['default']]['xp'] and byform[s['default']]['abilities'] for s in species.values())
save('national',dict(species=species,forms=byform,curves=curves,statOrder=['hp','attack','defense','specialAttack','specialDefense','speed']))
# Preserve version differences and all move methods without adding them to the browser bundle.
sets=defaultdict(lambda:defaultdict(list))
counts=Counter()
for r in rows('pokemon_moves'):
    k=forms[r['pokemon_id']]['id']
    v=versions[r['version_group_id']]
    method=methods[r['pokemon_move_method_id']]
    sets[k][v].append([moves[r['move_id']],method,int(r['level']),int(r['order'] or 0),int(r['enhancement_level'] or 0)])
    counts[method]+=1
save('version-moves',sets)
print(len(species),'species',len(forms),'forms',len(sets),'forms with version tables',sum(counts.values()),'source rows',counts)
print('No default moves:',[s['id'] for s in species.values() if not sets.get(s['default'])])
print('No form XP:',sum(f['xp'] is None for f in forms.values()))
