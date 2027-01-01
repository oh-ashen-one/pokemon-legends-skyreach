#!/usr/bin/env python3
"""Probe and download NPC source models for tools/x3_npc_build.mjs.

  python3 tools/x3_npc_fetch.py probe <game> [slugs...]   # range-request the glTF header only
  python3 tools/x3_npc_fetch.py get <game> [slugs...]     # download into work/x3/npc/raw/
With no slugs, 'probe' reads work/chl_pokemon-<game>_*.txt and 'get' reads the cast in tools/x3_npc_build.mjs.
"""
import concurrent.futures as cf, glob, json, os, re, struct, sys, urllib.request

D = 'work/x3/npc'
RAW = D + '/raw'
HDR = D + '/hdr'


def url(game, slug):
    return f'https://cdn.nostalgia64.xyz/assets/pokemon-{game}/models/{slug}/model.glb'


def fetch(u, rng=None, timeout=120):
    h = {'User-Agent': 'Mozilla/5.0'}
    if rng:
        h['Range'] = f'bytes={rng[0]}-{rng[1]}'
    err = None
    for _ in range(3):
        try:
            return urllib.request.urlopen(urllib.request.Request(u, headers=h), timeout=timeout).read()
        except Exception as e:
            err = e
            if '404' in str(e) or '403' in str(e):
                break
    raise err


def header(game, slug):
    p = f'{HDR}/{game}.{slug}.json'
    if os.path.exists(p):
        return json.load(open(p))
    u = url(game, slug)
    b = fetch(u, (0, 400000))
    total, n = struct.unpack_from('<II', b, 8)
    if len(b) < 20 + n:
        b += fetch(u, (len(b), 20 + n))
    g = json.loads(b[20:20 + n])
    g['_size'] = total
    os.makedirs(HDR, exist_ok=True)
    json.dump(g, open(p, 'w'))
    return g


def probe(game, slug):
    try:
        g = header(game, slug)
    except Exception as e:
        return slug, {'err': str(e)}
    acc = g.get('accessors', [])
    anims = []
    for a in g.get('animations', []):
        d = max((acc[s['input']].get('max', [0])[0] for s in a['samplers']), default=0)
        anims.append([a.get('name', ''), round(d, 2)])
    verts = sum(acc[p['attributes']['POSITION']]['count'] for m in g.get('meshes', []) for p in m['primitives'])
    joints = sorted({g['nodes'][j].get('name', '') for s in g.get('skins', []) for j in s['joints']})
    return slug, {'size': g['_size'], 'verts': verts, 'anims': anims, 'joints': joints}


def get(game, slug):
    p = f'{RAW}/{game}.{slug}.glb'
    if os.path.exists(p):
        return slug, p
    try:
        b = fetch(url(game, slug), timeout=300)
    except Exception as e:
        return slug, 'ERR ' + str(e)
    os.makedirs(RAW, exist_ok=True)
    open(p + '.part', 'wb').write(b)
    os.replace(p + '.part', p)
    return slug, p


def candidates(game):
    name = 'scarlet-violet' if game == 'violet' else game
    out = []
    for f in sorted(glob.glob(f'work/chl_pokemon-{name}_*.txt')):
        for l in open(f):
            s = l.split()
            if len(s) == 2 and s[1] != 'characters':
                out.append(s[1])
    return out


def cast():
    src = open('tools/x3_npc_build.mjs').read()
    return re.findall(r"slug: '([^']+)'", src)


if __name__ == '__main__':
    cmd, game, slugs = sys.argv[1], sys.argv[2], sys.argv[3:]
    os.makedirs(D, exist_ok=True)
    if cmd == 'probe':
        slugs = slugs or candidates(game)
        with cf.ThreadPoolExecutor(12) as ex:
            res = dict(ex.map(lambda s: probe(game, s), slugs))
        p = f'{D}/probe_{game}.json'
        old = json.load(open(p)) if os.path.exists(p) else {}
        old.update(res)
        json.dump(old, open(p, 'w'))
        for s, r in res.items():
            if 'err' in r:
                print(s, 'ERR', r['err'])
            else:
                print(f"{s:32} {r['size'] / 1e6:6.1f}MB v={r['verts']:6} j={len(r['joints']):3} anims={len(r['anims'])}")
    elif cmd == 'get':
        slugs = slugs or cast()
        with cf.ThreadPoolExecutor(8) as ex:
            for s, p in ex.map(lambda s: get(game, s), slugs):
                print(s, p)
