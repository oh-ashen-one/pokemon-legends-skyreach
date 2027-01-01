# Fetches source data for the fourth roster expansion into work/x4.
#   python3 tools/x4_fetch.py dex [id ...]     -> work/x4/{dex,learn,chain} (data, art, shiny, icon, cry, learnset, chain)
#   python3 tools/x4_fetch.py models id[@game] -> work/x4/raw/<game>.<slug>.glb (prints id<TAB>game<TAB>path)
#   python3 tools/x4_fetch.py items            -> work/x4/stage/assets/img/{moon,sun}-stone.png
import csv, json, os, re, sys, time, threading, urllib.request, concurrent.futures as cf

W = 'work/x4'
for d in ('raw', 'dex', 'learn', 'chain', 'stage/assets/img'): os.makedirs(f'{W}/{d}', exist_ok=True)
DB = json.load(open(f'{W}/db.json'))
SPR = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites'
CRY = 'https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon'
API3D = 'https://raw.githubusercontent.com/Pokemon-3D-api/assets/main/models/opt/regular'
# Forms whose model differs from the PokeAPI default.
FORM = {'zamazenta': 'zamazenta-crowned', 'palafin': 'palafin-hero'}
ITEMS = ['moon-stone', 'sun-stone']

PK = list(csv.DictReader(open(f'{W}/pokemon.csv')))
DEFAULT = {int(r['species_id']): r['identifier'] for r in PK if r['is_default'] == '1'}


def form(n):
    if n in FORM: return FORM[n]
    dex = DB[n]['dex']; dflt = DEFAULT[dex]; slug = DB[n].get('src') or n
    if slug != n:
        for r in PK:
            if int(r['species_id']) == dex and r['identifier'] != n and slug.startswith(r['identifier']): return r['identifier']
    return dflt


def get(u, timeout=60):
    for i in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=timeout).read()
        except Exception as e:
            if '404' in str(e) or i == 4: raise
            time.sleep(1 + 2 * i)


def first(urls):
    for u in urls:
        if not u: continue
        try:
            b = get(u)
            if len(b) > 100: return b, u
        except Exception: pass
    return None, None


def save(p, b):
    t = f'{p}.{os.getpid()}.{threading.get_ident()}.part'; open(t, 'wb').write(b); os.replace(t, p)


def api(path): return json.loads(get(path if path.startswith('http') else f'https://pokeapi.co/api/v2/{path}'))


def pool(fn, xs, n=10):
    def safe(x):
        try: return fn(x)
        except Exception as e: print('ERR', x, repr(e), flush=True)
    with cf.ThreadPoolExecutor(n) as ex: return list(ex.map(safe, xs))


def learnset(p):
    lv, allm = {}, {}
    for m in p['moves']:
        k = m['move']['name']; meth = set()
        for d in m['version_group_details']:
            how = d['move_learn_method']['name']; meth.add(how)
            if how == 'level-up':
                vg = d['version_group']; i = int(vg['url'].rstrip('/').split('/')[-1])
                e = lv.setdefault(k, {}); key = f"{i}:{vg['name']}"
                e[key] = max(e.get(key, 0), d['level_learned_at'])
        allm[k] = sorted(meth)
    return lv, allm


def dex(n):
    out = f'{W}/dex/{n}.json'
    if os.path.exists(out): return n
    d = DB[n]['dex']
    s = api(f'pokemon-species/{d}'); p = api(f'pokemon/{form(n)}')
    base = p
    if not p['is_default']: base = api(f'pokemon/{DEFAULT[d]}')
    lv, allm = learnset(p)
    if len(allm) < 10 and base is not p: lv, allm = learnset(base)
    ch = s['evolution_chain']['url'].rstrip('/').split('/')[-1]
    cp = f'{W}/chain/{ch}.json'
    if not os.path.exists(cp):
        old = f'work/x3/evo/chain/{ch}.json'
        save(cp, open(old, 'rb').read() if os.path.exists(old) else get(s['evolution_chain']['url']))
    types = [t['type']['name'] for t in p['types']]; stats = [x['base_stat'] for x in p['stats']]
    leg = s['is_legendary'] or s['is_mythical']
    json.dump(dict(dex=d, types=types, stats=stats, legendary=leg, chain=ch, lv=lv, all=allm), open(f'{W}/learn/{n}.json', 'w'))

    fl = [' '.join(f['flavor_text'].replace('­\n', '').replace('­', '').replace('POKéMON', 'Pokémon').replace('POKÉMON', 'Pokémon').split()) for f in s['flavor_text_entries'] if f['language']['name'] == 'en']
    fl = [f for f in fl if 40 < len(f) < 190] or fl or ['']
    g = ([x['genus'] for x in s['genera'] if x['language']['name'] == 'en'] or [''])[0]
    name = [x['name'] for x in s['names'] if x['language']['name'] == 'en'][0]

    def spr(q, grp, key): return ((q['sprites'].get('other') or {}).get(grp) or {}).get(key)
    notes = {}
    pid = p['id']
    art, u = first([spr(p, 'official-artwork', 'front_default'), f'{SPR}/pokemon/other/official-artwork/{pid}.png', spr(p, 'home', 'front_default'),
                    spr(base, 'official-artwork', 'front_default'), f'{SPR}/pokemon/other/official-artwork/{d}.png'])
    if not art: raise Exception('no art')
    save(f'{W}/dex/{n}.png', art)
    if 'official-artwork' not in u or f'/{pid}.' not in u: notes['art'] = u
    shiny, u = first([spr(p, 'official-artwork', 'front_shiny'), f'{SPR}/pokemon/other/official-artwork/shiny/{pid}.png', spr(p, 'home', 'front_shiny')])
    if shiny:
        save(f'{W}/dex/{n}_shiny.png', shiny)
        if 'official-artwork' not in u: notes['shiny'] = u
    else: notes['shiny'] = 'hue-shift'
    icon, u = first([spr(p, 'home', 'front_default'), f'{SPR}/pokemon/other/home/{pid}.png'])
    if icon: save(f'{W}/dex/{n}_icon.png', icon)
    else: notes['icon'] = 'from art'
    c = p.get('cries') or {}; cb = base.get('cries') or {}
    cry, u = first([c.get('latest'), f'{CRY}/latest/{pid}.ogg', cb.get('latest'), f'{CRY}/latest/{d}.ogg', c.get('legacy'), cb.get('legacy'), f'{CRY}/legacy/{d}.ogg'])
    if cry:
        save(f'{W}/dex/{n}.ogg', cry)
        if 'legacy' in u: notes['cry'] = u
    else: notes['cry'] = 'missing'
    json.dump(dict(dex=d, name=name, types=types, stats=stats, height=p['height'] / 10, weight=p['weight'] / 10, genus=g, flavor=fl[-1], rate=s['capture_rate'],
                   legendary=leg, form=p['name'], habitat=(s.get('habitat') or {}).get('name'), shape=(s.get('shape') or {}).get('name'),
                   color=(s.get('color') or {}).get('name'), text=' '.join(dict.fromkeys(fl))[:3000], notes=notes), open(out, 'w'))
    if notes: print('note', n, notes, flush=True)
    return n


def model_src(n, game=None, slug=None):
    game = game or (DB[n].get('ok') or ['pokemon-3d-api'])[0]
    if game == 'pokemon-3d-api': return game, f'3dapi.{DB[n]["dex"]}.glb', f'{API3D}/{DB[n]["dex"]}.glb'
    slug = slug or DB[n]['src']; c = 'violet' if game == 'scarlet-violet' else game
    return game, f'{c}.{slug}.glb', f'https://cdn.nostalgia64.xyz/assets/pokemon-{c}/models/{slug}/model.glb'


def model(arg):
    n, _, rest = arg.partition('@'); game, _, slug = rest.partition(':')
    game, fn, url = model_src(n, game or None, slug or None)
    for d in ('work/x2/raw', 'work/x3/evo/raw', f'{W}/raw'):
        if os.path.exists(f'{d}/{fn}'): print(f'{n}\t{game}\t{d}/{fn}', flush=True); return n
    b = get(url, 300)
    if b[:4] != b'glTF': raise Exception('not a glb')
    save(f'{W}/raw/{fn}', b); print(f'{n}\t{game}\t{W}/raw/{fn}', flush=True); return n


def item(n):
    p = f'{W}/stage/assets/img/{n}.png'
    if not os.path.exists(p): save(p, get(f'{SPR}/items/{n}.png'))
    return n


if __name__ == '__main__':
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == 'dex':
        ids = args or [e['id'] for e in json.load(open(f'{W}/next-250.json'))]
        print(len([x for x in pool(dex, ids, 12) if x]), '/', len(ids), 'dex')
    elif cmd == 'models': pool(model, args, 8)
    elif cmd == 'items': print(pool(item, ITEMS))
