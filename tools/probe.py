import json, struct, sys, urllib.request, concurrent.futures as cf
base = 'https://raw.githubusercontent.com/Pokemon-3D-api/assets/main/'
def get(p, n):
    r = urllib.request.Request(base + urllib.request.quote(p), headers={'Range': f'bytes=0-{n}'})
    return urllib.request.urlopen(r, timeout=60).read()
def probe(line):
    size, p = line.split(' ', 1)
    try:
        b = get(p, 200000)
        n = struct.unpack_from('<I', b, 12)[0]
        if n + 20 > len(b): b = get(p, n + 20)
        g = json.loads(b[20:20+n])
        anims = [a.get('name', '?') for a in g.get('animations', [])]
        verts = sum(g['accessors'][pr['attributes']['POSITION']]['count'] for m in g.get('meshes', []) for pr in m['primitives'])
        return dict(p=p, size=int(size), v=verts, skin=len(g.get('skins', [])), title=g.get('asset', {}).get('extras', {}).get('title', ''), anims=anims)
    except Exception as e:
        return dict(p=p, err=str(e))
lines = [l.strip() for l in sys.stdin if l.strip().endswith('.glb')]
with cf.ThreadPoolExecutor(24) as ex:
    res = list(ex.map(probe, lines))
json.dump(res, open(sys.argv[1], 'w'))
