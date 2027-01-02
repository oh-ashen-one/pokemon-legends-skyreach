"""Convert pinned Showdown records without running external code.

python -I tools/build_dex_moves.py <directory with learnsets.ts and pokedex.ts> <dex-moves.json>
Source: https://github.com/smogon/pokemon-showdown/tree/0ae46abf310d57d412545410bf0211ee610c6442/data
Use its MIT license alongside the generated data. The game does not have to ship this reference file.
learnset holds all directly attached raw tags. For a form with no level data,
inherit names the source of level, machine, egg and tutor lists. These are
direct tags, not a legality checker for breeding, transfer or form changes.
Restricted moves remain separate. Event arrays retain their original indexes.
"""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re

ap = argparse.ArgumentParser(description=__doc__)
ap.add_argument('directory', type=Path)
ap.add_argument('out', type=Path)
args = ap.parse_args()

def load(stem, digest):
    files = [args.directory / (prefix + stem+'.ts') for prefix in ('', 'showdown-', 'pinned-')]
    raw = next(p for p in files if p.is_file()).read_bytes().replace(b'\r\n',b'\n')
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError('Unexpected '+stem+' input. Review the new release before updating the pin.')
    txt = raw.decode('utf8')
    blocks = dict(re.findall(r'^\t(\w+): \{ *\n(.*?)^\t\},', txt, re.M|re.S))
    assert len(blocks) == len(re.findall(r'^\t\w+: \{', txt, re.M))
    return blocks

def key(name):
    return re.sub('[^a-z0-9]', '', name.lower())

dex = load('pokedex','5b0364fc3fd3b2dc678b295868f0c32007a8bb58dc1b81c8080c600796f71c3e')
learn = load('learnsets','e258851ceb42b55fe9836dbfa6c161c3b881e540c49edbca59a1eeb7438a69de')
records = {}
aliases = {}
for id,b in dex.items():
    rec = {}
    for k,v in re.findall(r'^\t\t(num|name|forme|baseSpecies|changesFrom|prevo|battleOnly|cosmeticFormes|isCosmeticForme|requiredItem|requiredAbility|requiredMove): (.*),$', b, re.M):
        val = json.loads(v)
        if k == 'cosmeticFormes':
            for name in val:
                aliases[key(name)] = (id,name)
        elif k in ('baseSpecies','changesFrom','prevo','battleOnly'):
            rec[k] = [key(n) for n in val] if isinstance(val,list) else key(val)
        else:
            rec[k]=val
    records[id]=rec

for id,(base,name) in aliases.items():
    if id not in records:
        records[id]={'name':name,'baseSpecies':base,'isCosmeticForme':True}
for id,block in learn.items():
    rec=records.setdefault(id,{'num':None,'name':id})
    if 'eventOnly: true' in block:
        rec['eventOnly']=True
    for kind in ('eventData','encounters'):
        found = re.search(r'^\t\t'+kind+r': \[\n(.*?)^\t\t\],',block,re.M|re.S)
        if not found:
            continue
        events=[]
        for ln in found[1].splitlines():
            ln=ln.split('//')[0].strip().rstrip(',')
            if not ln:
                continue
            ln=re.sub(r'(\w+):',r'"\1":',ln).replace("'",'"')
            events.append(json.loads(ln))
        rec[kind]=events
    tags={}
    for m,arr in re.findall(r'^\t\t\t(\w+): (\[.*?\])',block,re.M):
        assert m not in tags
        tags[m]=json.loads(arr)
        assert all(re.fullmatch(r'[1-9][MTLREDSVC]\d*',t) for t in tags[m])
    assert len(tags)==len(re.findall(r'^\t\t\t\w+: ',block,re.M))
    rec['learnset']=tags

def levels(id):
    return [(int(t[0]),int(t[2:]),m) for m,tt in records[id]['learnset'].items() for t in tt if t[1]=='L']

for id,r in records.items():
    r.setdefault('learnset',{})
    if 'num' not in r:
        r['num']=records[r['baseSpecies']]['num']

# Prefer explicit form relationships over the base species ID. An inherited
# reference does not duplicate the raw tags or misstate their provenance.
def parent(id,seen):
    if id not in records or id in seen:
        return None
    if levels(id):
        return id
    r=records[id]
    for field in ('changesFrom','battleOnly','baseSpecies'):
        if field not in r: continue
        targets = r[field] if isinstance(r[field],list) else [r[field]]
        for target in targets:
            source=parent(target,seen|{id})
            if source:
                return source

for id,r in records.items():
    src = parent(id,set())
    if src and src!=id: r['inherit']=src
    ls = levels(src) if src else []
    gen = max((g for g,l,m in ls),default=None)
    r['gen']=gen
    r['level']=sorted([l,m] for g,l,m in ls if g==gen)
    for k,t in [('machine','M'),('egg','E'),('tutor','T'),('restricted','R')]:
        table = r['learnset'] if t=='R' or not src else records[src]['learnset']
        r[k]=[m for m,tags in table.items() if f'{gen}{t}' in tags]
    # Restrictions often belong to a single older game. Retain every tag,
    # even if none apply to the newest generation used for level-up moves.
    if any(t[1]=='R' for tags in r['learnset'].values() for t in tags):
        r['restrictions']={m:[t for t in tags if t[1]=='R'] for m,tags in r['learnset'].items() if any(t[1]=='R' for t in tags)}

official={k:r for k,r in records.items() if 0<(r['num'] or 0)<=1025}
numbers={r['num'] for r in official.values()}
assert numbers==set(range(1,1026))
print('ids',len(records),'official ids',len(official),'dex numbers',len(numbers),'forms',len(official)-len(numbers))
print('No levels', [k for k,r in official.items() if not r['level']])
print('Direct/Inherited',Counter(('inherit' in r) for r in official.values()),'gens',Counter(r['gen'] for r in official.values()))
print('raw entries',len(learn),'rows',sum(len(r['learnset']) for r in records.values()),'tags',sum(len(tags) for r in records.values() for tags in r['learnset'].values()))
print('events',sum(len(r.get('eventData',[])) for r in records.values()),'encounters',sum(len(r.get('encounters',[])) for r in records.values()))
for id,r in official.items():
    assert r['level'],id
    ref=records[r.get('inherit',id)]
    assert r['num']==ref['num']
    assert all(f"{r['gen']}L{l}" in ref['learnset'][m] for l,m in r['level'])
    for k,t in [('machine','M'),('egg','E'),('tutor','T')]:
        assert all(f"{r['gen']}{t}" in ref['learnset'][m] for m in r[k])
args.out.write_text('{\n'+',\n'.join(json.dumps(k)+':'+json.dumps(v,separators=(',',':'),ensure_ascii=False) for k,v in sorted(records.items()))+'\n}\n',encoding='utf8')
assert json.loads(args.out.read_text(encoding='utf8'))==records
