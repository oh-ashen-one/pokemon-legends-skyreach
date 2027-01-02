# Converts cries for the staged roster into work/x6r/stage/assets/audio/cries/<id>.mp3.
# A missing or duplicated cry is replaced by a pitch-shifted cry of a relative.
import sys, os, json, hashlib, concurrent.futures as cf
sys.dont_write_bytecode = True
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, 'tools'); import build_audio as A

W = 'work/x6r'; OUT = f'{W}/stage/assets/audio/cries'
ids = list(json.load(open(f'{W}/stage/data/roster6.json'))); DB = json.load(open(f'{W}/db.json'))
os.makedirs(OUT, exist_ok=True)
for f in os.listdir(OUT):
    if f[:-4] not in ids: os.remove(f'{OUT}/{f}')

def src(n):
    for d in (f'{W}/dex', 'work/x4/dex', 'work/x3/evo/dex', 'work/x2/dex'):
        if os.path.exists(f'{d}/{n}.ogg'): return f'{d}/{n}.ogg'

plan, seen = {}, {}
for n in ids:
    p = src(n); h = p and hashlib.md5(open(p, 'rb').read()).hexdigest()
    if p and h not in seen: seen[h] = n; plan[n] = (p, 1.0); continue
    kin = [k for k, d in DB.items() if d['chain'] == DB[n]['chain'] and k != n and src(k)] or [k for k in ids if src(k) and DB[k]['types'][0] == DB[n]['types'][0]]
    k = kin[0]; r = 1.12 if DB[k]['bst'] > DB[n]['bst'] else 0.9
    plan[n] = (src(k), r); print('fallback cry', n, 'from', k)

def one(n):
    p, r = plan[n]
    x = A.trim(A.filt(A.rate(A.load(p), r), 'high', 60), -45, -50)
    A.save(A.fade(A.norm_short(x, -14), 0.002, 0.03), f'{OUT}/{n}.mp3', 80)

with cf.ThreadPoolExecutor(12) as ex: list(ex.map(one, ids))
print(len(ids), 'cries')
