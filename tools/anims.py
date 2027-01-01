import sys,json,struct,os
for p in sys.argv[1:]:
    b=open(p,'rb').read(); n=struct.unpack_from('<I',b,12)[0]; g=json.loads(b[20:20+n])
    print('##',p, g.get('extensionsUsed'), [m.get('name') for m in g['materials']])
    print(' | '.join(a['name'] for a in g.get('animations',[])))
