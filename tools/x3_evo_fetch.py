# Fetches source data for the evolution expansion.
#   python3 tools/x3_evo_fetch.py models [id[@game] ...]   -> work/x3/evo/raw + src.json
#   python3 tools/x3_evo_fetch.py dex id ...               -> work/x3/evo/dex (data, art, shiny, icon, cry)
#   python3 tools/x3_evo_fetch.py learn                    -> work/x3/evo/learn (learnsets + chains for every species)
#   python3 tools/x3_evo_fetch.py shiny                    -> work/x3/evo/dex/<id>_shiny.png for the base species
#   python3 tools/x3_evo_fetch.py items                    -> assets/img/<item>.png
import json, os, struct, sys, time, shutil, threading, urllib.request, concurrent.futures as cf

W = 'work/x3/evo'
for d in ('raw', 'dex', 'learn', 'chain'): os.makedirs(f'{W}/{d}', exist_ok=True)

CANDS = """charmeleon ivysaur@legends-za wartortle@legends-za growlithe riolu gastly@legends-za haunter gible gabite dratini dragonair larvitar pupitar
abra kadabra ralts kirlia froakie@legends-za frogadier@legends-za scyther vulpix shinx luxio mareep flaaffy bagon shelgon beldum metang machop machoke
houndour zorua sneasel cyndaquil quilava charcadet slowpoke larvesta""".split()
API = {'giratina': 'giratina-altered', 'mimikyu': 'mimikyu-disguised', 'aegislash': 'aegislash-shield', 'zygarde': 'zygarde-50', 'zacian': 'zacian-crowned',
       'lycanroc': 'lycanroc-midnight', 'toxtricity': 'toxtricity-amped'}
ITEMS = """fire-stone water-stone thunder-stone leaf-stone ice-stone shiny-stone dusk-stone dawn-stone moon-stone nugget pearl stardust
big-mushroom tiny-mushroom pretty-feather honey heart-scale pecha-berry cheri-berry chesto-berry rawst-berry aspear-berry sitrus-berry lum-berry
comet-shard relic-gold exp-candy-m key-stone odd-keystone red-shard blue-shard yellow-shard green-shard everstone rare-bone big-pearl soothe-bell""".split()
SPR = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites'


def get(u, timeout=60):
    for i in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=timeout).read()
        except Exception as e:
            if '404' in str(e) or i == 3: raise
            time.sleep(1 + i)


def save(p, b):
    t = f'{p}.{threading.get_ident()}.part'; open(t, 'wb').write(b); os.replace(t, p)


def api(path): return json.loads(get(path if path.startswith('http') else f'https://pokeapi.co/api/v2/{path}'))


def pool(fn, xs, n=10):
    def safe(x):
        try: return fn(x)
        except Exception as e: print('ERR', x, e, flush=True)
    with cf.ThreadPoolExecutor(n) as ex: return list(ex.map(safe, xs))


# ---------- models ----------
GAMES = (('scarlet-violet', 25), ('legends-za', 25), ('lets-go-eevee', 15))


def models(cands):
    cat = {}
    for l in open('work/x2/cat.txt'):
        g, n = l.split(); cat.setdefault(n, set()).add(g)
    out = f'{W}/src.json'
    res = json.load(open(out)) if os.path.exists(out) else {}

    def fetch(g, n):
        c = 'violet' if g == 'scarlet-violet' else g
        p = f'{W}/raw/{c}.{n}.glb'
        if not os.path.exists(p):
            old = f'work/x2/raw/{c}.{n}.glb'
            if os.path.exists(old): shutil.copyfile(old, p)
            else:
                try: save(p, get(f'https://cdn.nostalgia64.xyz/assets/pokemon-{c}/models/{n}/model.glb', 240))
                except Exception as e: print('miss', g, n, e, flush=True); return None
        return p

    def one(c):
        sid, _, pref = c.partition('@')
        order = sorted(GAMES, key=lambda x: x[0] != pref)
        for g, need in order:
            if g not in cat.get(sid, ()): continue
            p = fetch(g, sid)
            if not p: continue
            with open(p, 'rb') as f:
                h = f.read(20); j = json.loads(f.read(struct.unpack_from('<I', h, 12)[0]))
            n = len(j.get('animations', []))
            if j.get('skins') and n >= need:
                print('ok', sid, g, n, flush=True); return sid, {'src': p, 'game': g, 'slug': sid, 'n': n}
            print('weak', sid, g, n, flush=True)
        return sid, None
    for r in pool(one, cands, 8):
        if r: res[r[0]] = r[1]
    json.dump(res, open(out, 'w'), indent=0)
    print(sum(1 for v in res.values() if v), 'ok; missing:', ' '.join(k for k, v in res.items() if not v))


# ---------- dex ----------
def learnset(p):
    """move -> {vg: level} for level-up moves, plus the list of all learnable moves."""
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


def store_learn(n, p, s):
    lv, allm = learnset(p)
    ch = s['evolution_chain']['url'].rstrip('/').split('/')[-1]
    cp = f'{W}/chain/{ch}.json'
    if not os.path.exists(cp): save(cp, get(s['evolution_chain']['url']))
    json.dump(dict(dex=s['id'], types=[t['type']['name'] for t in p['types']], stats=[x['base_stat'] for x in p['stats']], legendary=s['is_legendary'] or s['is_mythical'],
                   chain=ch, lv=lv, all=allm), open(f'{W}/learn/{n}.json', 'w'))


def dex(n):
    out = f'{W}/dex/{n}.json'
    if os.path.exists(out): return n
    p = api(f'pokemon/{API.get(n, n)}'); s = api(p['species']['url'])
    store_learn(n, p, s)
    fl = [' '.join(f['flavor_text'].replace('\u00ad\n', '').replace('POKéMON', 'Pokémon').split()) for f in s['flavor_text_entries'] if f['language']['name'] == 'en']
    fl = [f for f in fl if 40 < len(f) < 190] or fl
    g = [x['genus'] for x in s['genera'] if x['language']['name'] == 'en'][0]
    name = [x['name'] for x in s['names'] if x['language']['name'] == 'en'][0]
    sp = p['sprites']['other']
    save(f'{W}/dex/{n}.png', get(sp['official-artwork']['front_default']))
    save(f'{W}/dex/{n}_shiny.png', get(sp['official-artwork']['front_shiny']))
    save(f'{W}/dex/{n}_icon.png', get(sp['home']['front_default'] or sp['official-artwork']['front_default']))
    alt = f"https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/{s['id']}.ogg"
    try: b = get(p.get('cries', {}).get('latest') or alt)
    except Exception: b = get(alt)
    save(f'{W}/dex/{n}.ogg', b)
    json.dump(dict(dex=s['id'], name=name, types=[t['type']['name'] for t in p['types']], stats=[x['base_stat'] for x in p['stats']], height=p['height'] / 10, weight=p['weight'] / 10,
                   genus=g, flavor=fl[-1], rate=s['capture_rate'], legendary=s['is_legendary'] or s['is_mythical']), open(out, 'w'))
    return n


def learn(n):
    if os.path.exists(f'{W}/learn/{n}.json'): return n
    p = api(f'pokemon/{API.get(n, n)}'); store_learn(n, p, api(p['species']['url'])); return n


def shiny(kv):
    n, d = kv; p = f'{W}/dex/{n}_shiny.png'
    if not os.path.exists(p): save(p, get(f"{SPR}/pokemon/other/official-artwork/shiny/{d['dex']}.png"))
    return n


ALIAS = {'pretty-feather': 'pretty-wing'}  # older PokeAPI name for the same item


def item(n):
    p = f'assets/img/{n}.png'
    if os.path.exists(p): return n
    try: save(p, get(f'{SPR}/items/{n}.png'))
    except Exception as e:
        if '404' not in str(e): raise
        if n not in ALIAS: print('404', n); return None
        print('404', n, '-> using', ALIAS[n]); save(p, get(f'{SPR}/items/{ALIAS[n]}.png'))
    return n


if __name__ == '__main__':
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == 'models': models(args or CANDS)
    elif cmd == 'dex': print(len([x for x in pool(dex, args or [c.split('@')[0] for c in CANDS] + ['eternatus']) if x]), 'dex')
    elif cmd == 'learn':
        ids = list(json.load(open('src/dexdata.json'))) + list(json.load(open('src/roster.json'))) + args
        print(len([x for x in pool(learn, ids) if x]), '/', len(ids), 'learnsets')
    elif cmd == 'shiny': print(len([x for x in pool(shiny, json.load(open('src/dexdata.json')).items()) if x]), 'shiny')
    elif cmd == 'items':
        r = pool(item, ITEMS); print(len([x for x in r if x]), 'items; skipped:', ' '.join(i for i, x in zip(ITEMS, r) if not x) or 'none')
