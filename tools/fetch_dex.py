import json, urllib.request, concurrent.futures as cf, os, subprocess
S=dict(pikachu=25,bulbasaur=1,charmander=4,squirtle=7,psyduck=54,arcanine=59,gengar=94,magikarp=129,lapras=131,eevee=133,snorlax=143,charizard=6,lucario=448,garchomp=445,rayquaza=384)
def get(u):
    return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'}),timeout=60).read()
def one(kv):
    n,i=kv
    p=json.loads(get(f'https://pokeapi.co/api/v2/pokemon/{i}'))
    s=json.loads(get(f'https://pokeapi.co/api/v2/pokemon-species/{i}'))
    fl=[f['flavor_text'] for f in s['flavor_text_entries'] if f['language']['name']=='en']
    fl=' '.join(fl[-1].replace('\u00ad\n','').split())
    g=[x['genus'] for x in s['genera'] if x['language']['name']=='en'][0]
    open(f'work/dex/{n}.png','wb').write(get(f'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/{i}.png'))
    try: open(f'work/dex/{n}_icon.png','wb').write(get(f'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/{i}.png'))
    except Exception as e: print(e)
    return n,dict(dex=i,types=[t['type']['name'] for t in p['types']],stats=[x['base_stat'] for x in p['stats']],height=p['height']/10,weight=p['weight']/10,genus=g,flavor=fl,rate=s['capture_rate'])
with cf.ThreadPoolExecutor(8) as ex: d=dict(ex.map(one,S.items()))
json.dump(d,open('src/dexdata.json','w'),indent=0)
for k in ['poke-ball','great-ball','ultra-ball','master-ball','potion','super-potion','revive','razz-berry','oran-berry']:
    open(f'assets/img/{k}.png','wb').write(get(f'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/{k}.png'))
