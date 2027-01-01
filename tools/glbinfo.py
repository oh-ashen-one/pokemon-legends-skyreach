import json, struct, sys, os
def info(p):
    b = open(p, 'rb').read()
    n = struct.unpack_from('<I', b, 12)[0]
    return json.loads(b[20:20+n])
for p in sys.argv[1:]:
    g = info(p)
    anims = [a.get('name', '?') for a in g.get('animations', [])]
    verts = sum(g['accessors'][pr['attributes']['POSITION']]['count'] for m in g.get('meshes', []) for pr in m['primitives'])
    extra = g.get('asset', {}).get('extras', {})
    print(f"{os.path.basename(p):10} {os.path.getsize(p)//1024:6}K v={verts:6} mesh={len(g.get('meshes',[]))} skin={len(g.get('skins',[]))} img={len(g.get('images',[]))} {extra.get('title','')[:30]!r} anims={anims[:12]} {len(anims)}")
