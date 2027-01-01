import json,struct
def info(p):
    b=open(p,'rb').read(); n=struct.unpack_from('<I',b,12)[0]; return json.loads(b[20:20+n])
