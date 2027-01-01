# Converts cries for the evolution expansion into assets/audio/cries/<id>.mp3.
import sys, json, concurrent.futures as cf
sys.dont_write_bytecode = True
sys.path.insert(0, 'tools'); import build_audio as A
ids = list(json.load(open('src/roster3.json')))
def one(n):
    x = A.trim(A.filt(A.load(f'work/x3/evo/dex/{n}.ogg'), 'high', 60), -45, -50)
    A.save(A.fade(A.norm_short(x, -14), 0.002, 0.03), f'assets/audio/cries/{n}.mp3', 80)
with cf.ThreadPoolExecutor(8) as ex: list(ex.map(one, ids))
print(len(ids), 'cries')
