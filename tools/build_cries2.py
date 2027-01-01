import sys, json, concurrent.futures as cf, os
sys.path.insert(0, 'tools'); import build_audio as A
ids = list(json.load(open('src/roster.json')))
def one(n):
    x = A.trim(A.filt(A.load(f'work/x2/dex/{n}.ogg'), 'high', 60), -45, -50)
    A.save(A.fade(A.norm_short(x, -14), 0.002, 0.03), f'{A.OUT}/cries/{n}.mp3', 80)
with cf.ThreadPoolExecutor(8) as ex: list(ex.map(one, ids))
print(len(ids))
