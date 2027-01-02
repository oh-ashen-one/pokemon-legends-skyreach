# Probes model headers (without downloading whole files) and records rig and animation info in work/x6r/probe.json.
#   python3 tools/x6r_probe.py game/slug ...      (or keys on stdin)
#   python3 tools/x6r_probe.py scan               probes every alternate form of species that lack full animations
# Keys: <nostalgia64 game>/<slug>, 3d/<path under models/opt>, or url:<https url>.
import json, os, re, struct, sys, urllib.request, urllib.parse, concurrent.futures as cf

os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
W = 'work/x6r'; OUT = f'{W}/probe.json'
os.makedirs(W, exist_ok=True)


def get(u, rng=None):
    h = {'User-Agent': 'Mozilla/5.0'}
    if rng: h['Range'] = f'bytes={rng[0]}-{rng[1]}'
    r = urllib.request.urlopen(urllib.request.Request(u, headers=h), timeout=60)
    return r.read(rng[1] - rng[0] + 1) if rng else r.read()


def resolve(key):
    if key.startswith('url:'): return key[4:]
    g, _, n = key.partition('/')
    if g == '3d': return 'https://raw.githubusercontent.com/Pokemon-3D-api/assets/main/models/opt/' + urllib.parse.quote(n)
    return f"https://cdn.nostalgia64.xyz/assets/pokemon-{'violet' if g == 'scarlet-violet' else g}/models/{n}/model.glb"


def from_page(key):
    g, _, n = key.partition('/')
    t = get(f'https://www.nostalgia64.com/assets/pokemon-{g}/models/{n}/').decode('utf8', 'replace')
    m = re.search(r'https://cdn\.nostalgia64\.xyz/assets/[^"\'\s<]+/model\.glb', t)
    if not m: raise Exception('no download link')
    return m[0]


def header(u):
    b = get(u, (0, 300000))
    if b[:4] != b'glTF': raise Exception('not a glb')
    tot, L = struct.unpack_from('<I', b, 8)[0], struct.unpack_from('<I', b, 12)[0]
    if len(b) < 20 + L: b += get(u, (len(b), 19 + L))
    return json.loads(b[20:20 + L]), tot


def probe(key):
    err = ''
    for t in range(3):
        try:
            u = resolve(key)
            if key.startswith(('champions/', 'stadium')): u = from_page(key)
            try: j, tot = header(u)
            except Exception as e:
                if '404' not in str(e) or key.startswith(('3d/', 'url:')): raise
                u = from_page(key); j, tot = header(u)
            A = j.get('animations', [])
            a = [x.get('name', '') for x in A]
            c = [(x.get('extras') or {}).get('sourceClip', '') for x in A]
            nodes = j.get('nodes', [])
            bones = sorted({nodes[i].get('name', '') for s in j.get('skins', []) for i in s['joints']})
            ex = (j.get('asset') or {}).get('extras') or {}
            return key, dict(u=u, n=len(a), skin=bool(j.get('skins')), mb=round(tot / 1e6, 2), a=a, c=c if any(c) else [], b=bones,
                             credit={k: ex[k] for k in ('author', 'license', 'source', 'title') if k in ex})
        except Exception as e:
            err = str(e)
            if '404' in err or 'no download' in err: break
    return key, {'err': err}


def run(keys):
    out = json.load(open(OUT)) if os.path.exists(OUT) else {}
    ks = [k for k in dict.fromkeys(keys) if k not in out or 'err' in out[k]]
    with cf.ThreadPoolExecutor(16) as ex:
        for k, v in ex.map(probe, ks): out[k] = v
    json.dump(out, open(OUT, 'w'))
    return out


def scan_keys():
    D = json.load(open('work/x4/db.json')); P = json.load(open('work/x4/probe.json'))
    have = {k for k, d in D.items() if d['have']} | set(json.load(open('backup/v4-2027-01-01/src/roster4.json')))
    miss = [k for k, d in D.items() if k not in have and not d.get('ok')]
    keys = []
    for l in open('work/x2/cat.txt'):
        g, n = l.split(); key = f'{g}/{n}'
        if g == 'stadium' or 'gigantamax' in n or 'costume' in n or 'rotom-phone' in n or 'picnic' in n: continue
        base = re.sub(r'^(shiny-|mega-|terastallized-)+', '', n)
        hit = next((k for k in miss if base == k or base.startswith(k + '-')), None)
        if not hit: continue
        if g == 'champions':
            if n.endswith('-shiny') or n.endswith('-female'): continue
            keys.append(key)
        elif key in P:
            if 'err' in P[key] or g == 'scarlet-violet': keys.append(key)
        elif not (n.endswith('-shiny') and f'{g}/{n[:-6]}' in P and 'err' not in P[f'{g}/{n[:-6]}']):
            keys.append(key)
    return keys


if __name__ == '__main__':
    args = sys.argv[1:]
    keys = scan_keys() if args == ['scan'] else (args or sys.stdin.read().split())
    out = run(keys)
    for k in keys:
        v = out[k]
        if args == ['scan'] and (k.startswith('champions/') or v.get('n', 0) <= 6): continue
        print(k, v.get('err') or f"{v['n']} clips {len(v['b'])} bones {v['mb']}MB " + ' | '.join(v['a'][:24])[:400])
    print(len(keys), 'keys', sum('err' in out[k] for k in keys), 'errors')
