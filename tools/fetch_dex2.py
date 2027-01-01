# Fetches Pokédex data, learnsets, artwork and cries for the expansion roster.
import json, urllib.request, concurrent.futures as cf, os, sys, time
sys.path.insert(0, 'tools')
API = {'giratina': 'giratina-altered', 'mimikyu': 'mimikyu-disguised', 'aegislash': 'aegislash-shield', 'zygarde': 'zygarde-50', 'zacian': 'zacian-crowned',
       'urshifu': 'urshifu-single-strike', 'lycanroc': 'lycanroc-midnight', 'toxtricity': 'toxtricity-amped', 'landorus': 'landorus-therian',
       'thundurus': 'thundurus-therian', 'zamazenta': 'zamazenta-crowned', 'calyrex': 'calyrex-shadow'}
os.makedirs('work/x2/dex', exist_ok=True)
def get(u):
    for i in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60).read()
        except Exception as e:
            if '404' in str(e) or i == 3: raise
            time.sleep(1 + i)
def one(n):
    out = f'work/x2/dex/{n}.json'
    if os.path.exists(out): return n
    p = json.loads(get(f'https://pokeapi.co/api/v2/pokemon/{API.get(n, n)}'))
    s = json.loads(get(p['species']['url']))
    fl = [' '.join(f['flavor_text'].replace('\u00ad\n', '').replace('POKéMON', 'Pokémon').split()) for f in s['flavor_text_entries'] if f['language']['name'] == 'en']
    fl = [f for f in fl if 40 < len(f) < 190] or fl
    g = [x['genus'] for x in s['genera'] if x['language']['name'] == 'en'][0]
    name = [x['name'] for x in s['names'] if x['language']['name'] == 'en'][0]
    sp = p['sprites']['other']
    open(f'work/x2/dex/{n}.png', 'wb').write(get(sp['official-artwork']['front_default']))
    try: open(f'work/x2/dex/{n}_shiny.png', 'wb').write(get(sp['official-artwork']['front_shiny']))
    except Exception: pass
    icon = sp['home']['front_default'] or sp['official-artwork']['front_default']
    open(f'work/x2/dex/{n}_icon.png', 'wb').write(get(icon))
    cry = p.get('cries', {}).get('latest') or f"https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/{s['id']}.ogg"
    try: b = get(cry)
    except Exception: b = get(f"https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/{s['id']}.ogg")
    open(f'work/x2/dex/{n}.ogg', 'wb').write(b)
    moves = {}
    for m in p['moves']:
        lv = [d['level_learned_at'] for d in m['version_group_details'] if d['move_learn_method']['name'] == 'level-up']
        moves[m['move']['name']] = max(lv) if lv else -1
    json.dump(dict(dex=s['id'], name=name, types=[t['type']['name'] for t in p['types']], stats=[x['base_stat'] for x in p['stats']], height=p['height'] / 10, weight=p['weight'] / 10,
                   genus=g, flavor=fl[-1], rate=s['capture_rate'], legendary=s['is_legendary'] or s['is_mythical'], learn=moves), open(out, 'w'))
    return n
ids = open('work/x2/pick.txt').read().split()
def safe(n):
    try: return one(n)
    except Exception as e: print('ERR', n, e)
with cf.ThreadPoolExecutor(12) as ex: print(len([x for x in ex.map(safe, ids) if x]))
