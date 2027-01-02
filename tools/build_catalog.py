"""Regenerate the offline reference. Run from a Skyreach checkout with python tools/build_catalog.py CACHE."""
import csv, json, re, shutil, sys, unicodedata
from collections import defaultdict
from pathlib import Path
from catalog_sources import POKE, SHOW, download

cache = Path(sys.argv[1])
download(cache)
out = Path(__file__).resolve().parents[1] / 'catalog'
out.mkdir(exist_ok=True)
def save(name, rows):
    (out/(name+'.json')).write_text(json.dumps(rows,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
def rows(name):
    with (cache/(name+'.csv')).open(encoding='utf-8-sig',newline='') as f:
        yield from csv.DictReader(f)
def table(name):
    return {r['id']:r for r in rows(name)}
def names(name):
    return {r['id']:r['identifier'] for r in rows(name)}
def english(name,key,col='name'):
    return {r[key]:r[col] for r in rows(name) if r['local_language_id']=='9' and r[col]}
def norm(s):
    return re.sub('[^a-z0-9]','',unicodedata.normalize('NFKD',s.lower()))
def blocks(name):
    # Parse literal metadata only. Never execute battle callbacks.
    return dict(re.findall(r'^\t(\w+): \{\n(.*?)^\t\},?',(cache/name).read_text(encoding='utf8'),re.M|re.S))
def field(s,k):
    m=re.search(r'^\t\t'+k+r': ("(?:\\.|[^"\\])*"|-?\d+|true|false),',s,re.M)
    return json.loads(m[1]) if m else None
def pretty(s):
    return s.replace('-',' ').title()
def number(s):
    return int(s) if s else None
for f in ['showdown-license.txt','pokeapi-license.txt']:
    shutil.copyfile(cache/f,out/f)

gens=names('version_groups')
versions=table('versions')
sp=table('pokemon_species')
pk=table('pokemon')
species=names('pokemon_species')
regions=names('regions')
locations=table('locations')
place=english('location_names','location_id')
areas=table('location_areas')
slots=table('encounter_slots')
methods=names('encounter_methods')
conds=names('encounter_condition_values')
stats=names('stats')
moves=names('moves')
natures={}
for r in rows('natures'):
    up=stats[r['increased_stat_id']]
    down=stats[r['decreased_stat_id']]
    natures[r['identifier']]={'up':up if up!=down else None,'down':down if up!=down else None}
save('natures',natures)

ident=names('items')
items={}
labels=english('item_names','item_id')
notes=english('item_prose','item_id','short_effect')
pockets=names('item_pockets')
cats=table('item_categories')
flags=names('item_flags')
index=defaultdict(set)
for row in rows('items'):
    i=row['id']
    slug=row['identifier']
    if slug in items:  # PokéAPI has two distinct game records for Roseli Berry.
        slug=slug+'-'+i
        ident[i]=slug
    cat=cats[row['category_id']]
    name=labels.get(i,pretty(slug))
    items[slug]=dict(id=slug,name=name,pokeId=int(i),category=cat['identifier'],pocket=pockets[cat['pocket_id']],
        effect=notes.get(i),cost=int(row['cost']),flingPower=number(row['fling_power']),flags=[],generations=[],games=[],
        machines=[],holders=[],evolutions=[])
    for value in [slug,name]: index[norm(value)].add(slug)
def item(r):
    return items[ident[r['item_id']]]
for r in rows('item_flag_map'): item(r)['flags'].append(flags[r['item_flag_id']])
for r in rows('item_game_indices'):
    a=item(r)['generations']
    n=int(r['generation_id'])
    if n not in a: a.append(n)
for r in rows('item_flavor_text'):
    g=gens[r['version_group_id']]
    if g not in item(r)['games']: item(r)['games'].append(g)
for r in rows('machines'):
    item(r)['machines'].append(dict(group=gens[r['version_group_id']],move=moves[r['move_id']]))
for r in rows('berries'):
    item(r)['berry']={'hoursPerStage':number(r['growth_time']),'maxHarvest':number(r['max_harvest'])}

texts=blocks('item-text.ts')
battle=blocks('items.ts')
assert len(battle)==len(texts)==593
for key,b in battle.items():
    label=field(b,'name')
    assert label, key
    matches=index[norm(label)] or index[key]
    if len(matches)>1:
        base={s for s in matches if norm(s)==key or s.endswith('--held')}
        if len(base)==1: matches=base
    slug=next(iter(matches)) if len(matches)==1 else 'showdown-'+key
    # Historical names can denote separate battle records, e.g. Stick and Leek.
    if slug in items and 'showdown' in items[slug]: slug='showdown-'+key
    if slug not in items:
        items[slug]=dict(id=slug,name=label,pokeId=None,category='battle-reference',pocket=None,effect=None,
            flags=[],generations=[],games=[],machines=[],holders=[],evolutions=[])
    obj=items[slug]
    assert 'showdown' not in obj, key
    obj['showdown']=dict(id=key,gen=field(b,'gen'),num=field(b,'num'),format=field(b,'isNonstandard'),
        effect=field(texts[key],'shortDesc'),berry=bool(field(b,'isBerry')),users=re.findall(r'"([^"]+)"',(re.findall(r'^\t\titemUser: \[(.*?)\]',b,re.M) or [''])[0]))

triggers=names('evolution_triggers')
types=names('types')
rules=[]
for r in rows('pokemon_evolution'):
    to=r['evolved_species_id']
    ev={'id':int(r['id']),'from':species.get(sp[to]['evolves_from_species_id']),'to':species[to],
        'trigger':triggers[r['evolution_trigger_id']],'group':gens.get(r['version_group_id']),
        'default':r['is_default']=='1','use':ident.get(r['trigger_item_id']),'hold':ident.get(r['held_item_id'])}
    for k,v in r.items():
        if not v or k in ('evolved_species_id','evolution_trigger_id','version_group_id','is_default','trigger_item_id','held_item_id','id'): continue
        if k.startswith(('needs_','turn_','near_')) and v=='0':continue
        nameset={'location_id':place,'known_move_id':moves,'used_move_id':moves,'known_move_type_id':types,
            'party_species_id':species,'party_type_id':types,'trade_species_id':species,'region_id':regions}.get(k)
        ev[k]=nameset.get(v,v) if nameset else v
    rules.append(ev)
    for s in {ev['use'],ev['hold']}-{None}: items[s]['evolutions'].append(ev['id'])
save('evolutions',rules)

wanted=set()
for r in rows('pokemon_items'):
    v=versions[r['version_id']]
    k=pk[r['pokemon_id']]['identifier']+'@'+v['identifier']
    item(r)['holders'].append(dict(key=k,species=pk[r['pokemon_id']]['identifier'],version=v['identifier'],percent=int(r['rarity'])))
    wanted.add(k)
conditional=defaultdict(list)
for r in rows('encounter_condition_value_map'): conditional[r['encounter_id']].append(conds[r['encounter_condition_value_id']])
wild=defaultdict(dict)
for r in rows('encounters'):
    key=pk[r['pokemon_id']]['identifier']+'@'+versions[r['version_id']]['identifier']
    if key not in wanted: continue
    a=areas[r['location_area_id']]
    loc=locations[a['location_id']]
    attr=(regions.get(loc['region_id']),place.get(a['location_id'],loc['identifier']),a['identifier'],
        methods[slots[r['encounter_slot_id']]['encounter_method_id']],tuple(sorted(conditional[r['id']])))
    lo,hi=int(r['min_level']),int(r['max_level'])
    entry=wild[key].setdefault(attr,dict(zip(['region','location','area','method','conditions'],attr),min=lo,max=hi))
    entry['min']=min(lo,entry['min'])
    entry['max']=max(hi,entry['max'])
encounters={k:list(v.values()) for k,v in wild.items()}
save('encounters',encounters)

sky={'premier-ball':'premier','fast-ball':'fast','timer-ball':'timer','poke-ball':'poke','great-ball':'great','ultra-ball':'ultra','net-ball':'net','quick-ball':'quick','dusk-ball':'dusk','master-ball':'master',
    'potion':'potion','hyper-potion':'hyper','revive':'revive','full-heal':'fullheal','rare-candy':'candy','tiny-mushroom':'mushroom',
    'pretty-wing':'feather','rare-bone':'bone','honey':'honey','pearl':'pearl','stardust':'stardust','nugget':'nugget'}
for berry in 'oran sitrus razz pecha cheri aspear rawst lum'.split(): sky[berry+'-berry']=berry
for stone in 'fire water thunder leaf ice shiny dusk dawn moon sun'.split(): sky[stone+'-stone']='st_'+stone
assert not set(sky)-items.keys()
src=out.parent/'src'
story=(src/'story.js').read_text(encoding='utf8')
forage=re.search(r'export const FORAGE = \{(.*?)\};',story,re.S)[1]
zones={z:re.findall(r"'([^']+)'",ls) for z,ls in re.findall(r'(\w+): \[(.*?)\]',forage)}
assert len(zones)==7
for k,v in sky.items():
    items[k]['skyreach']=v
    items[k]['forage']=[zone for zone,ls in zones.items() if v in ls]
    if items[k]['forage']: items[k]['respawnSeconds']=600 if v in 'oran sitrus razz pecha cheri aspear rawst lum'.split() else 1200
links=[]
for file in ('evos','evos4'):
    for start,targets in json.loads((src/(file+'.json')).read_text(encoding='utf8')).items():
        for target in targets: links.append({'from':start,**target})
save('skyreach-evolutions',links)

for k,v in items.items():
    f=v['flags']
    modes=[]
    if 'usable-overworld' in f: modes.append('field')
    if 'usable-in-battle' in f: modes.append('battle')
    if 'holdable' in f: modes.append('carry')
    desc=v.get('showdown',{}).get('effect','')
    if 'showdown' in v: modes.append('showdown')
    if any(x in f for x in ['holdable-passive','holdable-active']) or (re.search(r'\b(holder|held by|holding|holds)\b',desc,re.I) and 'no effect' not in desc.lower()):
        modes.append('held-effect')
    if any(ev['hold']==k for ev in rules if ev['id'] in v['evolutions']): modes.append('hold-to-evolve')
    if any(ev['use']==k for ev in rules if ev['id'] in v['evolutions']): modes.append('use-to-evolve')
    if v['machines']: modes.append('teach')
    if v['holders']: modes.append('wild-holder')
    if v['evolutions']: modes.append('evolve')
    if 'consumable' in f: modes.append('consumable')
    if 'underground' in f: modes.append('underground')
    if v.get('forage'): modes.append('forage')
    if v['category']=='nature-mints':
        nature=k.removesuffix('-mint')
        if nature in natures: v['nature']=natures[nature]
    v['uses']=modes
    v['generations'].sort()
assert len({v['pokeId'] for v in items.values() if v['pokeId']})==len(ident)
save('items',items)
meta=dict(pokeapi=POKE,showdown=SHOW,items=len(items),pokeItems=len(ident),showdownItems=len(battle),
    shared=len(ident)+len(battle)-len(items),skyreach=len(sky),evolutions=len(rules),natures=len(natures),
    holders=sum(len(v['holders']) for v in items.values()),encounterGroups=sum(len(v) for v in encounters.values()),
    holderPairs=len(wanted),holderPairsWithLocations=len(encounters))
save('sources',meta)
print(meta)
