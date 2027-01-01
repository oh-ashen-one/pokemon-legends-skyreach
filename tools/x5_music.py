#!/usr/bin/env python3
"""Build the weightier music set (assets/audio/music4/*.mp3 and src/music4.json).

  python3 tools/x5_music.py              # download, build, verify, then drop the raw downloads
  python3 tools/x5_music.py snow grave   # rebuild only some slots
  python3 tools/x5_music.py --check      # verify the built files and their loop splices
  python3 tools/x5_music.py --keep       # keep raw downloads in work/x5/music/raw
  python3 tools/x5_music.py --stage      # build into work/x5/music only

Reuses the loop detector, splicer and checks of tools/build_music3.py. Slots missing from
src/music4.json (final) keep their earlier track in assets/audio/music/.
"""
import sys, os, re, json, math, shutil, urllib.parse, concurrent.futures as cf
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import build_music3 as B, build_audio as A
import numpy as np
from scipy.ndimage import uniform_filter1d

SR = A.SR
WORK = 'work/x5/music'
DEST = 'assets/audio/music4'
BUDGET = 35e6
KEEP = ('final',)  # already a mature pick (Eternatus); stays on assets/audio/music/

GAMES = {
    **B.GAMES,
    'za': ('pokemon-legends-z-a-mega-dimension-dlc', 'Pokémon Legends: Z-A'),
    'sv': ('pokemon-scarlet-violet-the-hidden-treasure-of-area-zero-super-music-collection', 'Pokémon Scarlet/Violet'),
    'xy': ('pokemon-x-and-pokemon-y-super-music-collection-expanded-and-complete', 'Pokémon X/Y'),
    'sm': ('pokemon-sun-and-pokemon-moon-super-music-collection-expanded-and-complete', 'Pokémon Sun/Moon'),
    'mx': ('pokemon-masters-ex-jukebox-plus-soundtrack', 'Pokémon Masters EX, from Black/White'),
    'ns': ('new-pokemon-snap', 'New Pokémon Snap'),
}
MX = ' (Pokémon Masters EX Version)'

# slot: source, title, loudness. Optional:
#   loop=(start, length, span)  guide the detector to a known repeat; the splice is searched in [start, start+span]
#   xf=seconds                  crossfade length for repeats that are not sample-identical
#   head=seconds                keep at most this much lead-in before the loop
MUSIC = {
    'title':      dict(src='mx:6 - Route 10 (Unova)' + MX, name='Route 10 (Unova)', lufs=-16),
    'explore':    dict(src='sw:2-wild-area-north', name='Wild Area (North)', lufs=-17, loop=(56, 158.955, 10), head=22),
    'night':      dict(src='la:2-night', name='Night', lufs=-19, loop=(4, 68.211, 8)),
    'battle':     dict(src='la:1-battle-wild-pokemon', name='Battle! (Wild Pokémon)', lufs=-16),
    'boss':       dict(src='za:31.-battle-rogue-mega-rayquaza', name='Battle! (Rogue Mega Rayquaza)', lufs=-16),
    'snow':       dict(src='sw:4-crown-tundra', name='Crown Tundra', lufs=-17.5, loop=(25, 112.893, 6), xf=1.5, head=16),
    'volcano':    dict(src='ns:23. - Volcano', name='Fireflow Volcano', lufs=-17.5),
    'swamp':      dict(src='sw:1-slumbering-weald', name='Slumbering Weald', lufs=-17.5),
    'canyon':     dict(src='sv:2-east-province-area-three', name='East Province (Area Three)', lufs=-17, loop=(11, 75.75, 7)),
    'coast':      dict(src='xy:3-surf', name='Surf', lufs=-17),
    'grave':      dict(src='or:3-mt.-pyre', name='Mt. Pyre', lufs=-18),
    'village':    dict(src='la:1-jubilife-village', name='Jubilife Village', lufs=-17.5),
    'trainer':    dict(src='la:1-battle-hisuian', name='Battle! (People of Hisui)', lufs=-16),
    'rival':      dict(src='sw:3-decisive-battle-hop', name='Decisive Battle! (Hop)', lufs=-16),
    # the earlier alpha theme shares its arrangement with the wild battle theme above
    'alpha':      dict(src='la:1-battle-king-kleavorqueen-lilligant', name='Battle! (Noble Pokémon)', lufs=-16, loop=(62, 57.143, 10)),
    'credits':    dict(src='ns:34. - Staff Credits', name='Staff Credits', lufs=-17, loop=(124, 81.491, 4), xf=1.5, head=30),
    'cult':       dict(src='la:4-volos-goal', name="Volo's Goal", lufs=-18, head=14),
    'cultBattle': dict(src='or:1-battle-team-aqua-team-magma', name='Battle! (Team Aqua/Team Magma)', lufs=-16),
    'cultBoss':   dict(src='sw:3-battle-rose', name='Battle! (Rose)', lufs=-16),
    'gym':        dict(src='la:2-battle-hisuian-2', name='Battle! (People of Hisui 2)', lufs=-16),
    'league':     dict(src='sm:4-battle-battle-tree-boss', name='Battle! (Battle Tree Boss / Red)', lufs=-16, loop=(52, 74.182, 16)),
    'chase':      dict(src='sm:3-infiltration', name='Infiltration', lufs=-16, head=8),
    'raid':       dict(src='sw:4-battle-dynamax-adventure', name='Battle! (Dynamax Adventure)', lufs=-16),
    'legend':     dict(src='la:3-battle-dialga-and-palkia', name='Battle! (Dialga/Palkia)', lufs=-16, head=20),
}

# ---------------------------------------------------------------- reuse build_music3
B.RAW = f'{WORK}/raw'
B.OUT = f'{WORK}/out'          # build_music3 writes to OUT/music/
TABLE = 'src/music4.json'
B.TABLE = f'{WORK}/music4.json'  # staged here, published once every check passes
B.GAMES, B.MUSIC, B.JINGLES = GAMES, MUSIC, {}
B.KBPS = 96
B.MIN_LOOP, B.MAX_LOOP = 45.0, 170.0
FIND_LOOP = B.find_loop


def credit(c):
    g = c['src'].split(':')[0]
    return f'{c["name"]} ({GAMES[g][1]}) <{urllib.parse.quote(B.url_of(c["src"]), safe=":/%")}>'


B.credit = credit


def guided(an, start, length, span, xf=B.XF):
    """Loop on a known repeat that the automatic detector rejects (short overlap or a varied reprise)."""
    m = an.m
    L0 = int(round(length * B.FPS))
    a, b = int(start * B.FPS), int((start + span) * B.FPS)
    Lf = max(range(L0 - 5, L0 + 6), key=lambda L: np.einsum('ij,ij->i', an.F[a:b], an.F[a + L:b + L]).mean())
    d = uniform_filter1d(B.lagsim(an.F, Lf), B.FPS)
    tries = [B.refine(m, t, Lf / B.FPS, 3.0, 0.04) for t in np.linspace(start, start + span, 7)]
    L, _ = max(tries, key=lambda r: r[1])
    n = int(xf * SR)
    pre = max(n, SR // 2)
    cands = [j for j in range(int(start * SR), int((start + span) * SR), SR // 8)
             if j > pre + SR // 2 and j + L + 2 * SR < len(m)]

    def fit(j):
        i = j * B.FPS // SR
        f = d[i - int(pre / SR * B.FPS):i + B.FPS].mean()
        c = A.corr(m[j - pre:j + SR // 2], m[j - pre + L:j + SR // 2 + L])
        h = SR // 2
        jump = abs(B.rms_db(m[j - h + L:j + L]) - B.rms_db(m[j - h:j])) + abs(B.rms_db(m[j - h:j]) - B.rms_db(m[j:j + h]))
        return f + 0.5 * c - 0.02 * jump - 0.003 * (j - cands[0]) / SR
    S = max(cands, key=fit)
    L2, _ = A.find_lag(m, (S - pre) / SR, L / SR, pre / SR + 0.5, 0.003)
    if A.corr(m[S - pre:S + SR // 2], m[S - pre + L2:S + SR // 2 + L2]) > A.corr(m[S - pre:S + SR // 2], m[S - pre + L:S + SR // 2 + L]):
        L = L2
    q = A.corr(m[S - n:S], m[S - n + L:S + L])
    return dict(S=int(S), L=int(L), q=q, xf=xf, kind='repeat' if xf <= B.XF else 'reprise',
                run=float(d[S * B.FPS // SR]))


def normalize(head, loop, target):
    """Gain to the target loudness; tame stray peaks with a wrap-aware limiter so the splice stays exact."""
    g = A.amp(target - A.lufs(loop))
    ceil = A.amp(-1.5)
    for _ in range(3):
        h, l = head * g, loop * g
        if max(np.abs(l).max(), np.abs(h).max() if len(h) else 0) <= ceil: break
        pad = SR
        y = A.limit(np.concatenate([h, l, l[:pad]]) if len(h) >= pad else np.concatenate([l[-pad:], l, l[:pad]]), -1.5)
        l = y[-pad - len(loop):-pad]
        h = y[:len(head)] if len(h) >= pad else A.limit(h, -1.5)
        err = target - A.lufs(l)
        if abs(err) < 0.2: break
        g *= A.amp(err)
    return np.concatenate([h, l])


def build(slot):
    c = MUSIC[slot]
    x = A.load(B.src(c['src']), 2)
    m = x.mean(1)
    an = B.Analysis(m)
    lp = guided(an, *c['loop'], xf=c.get('xf', B.XF)) if 'loop' in c else FIND_LOOP(an, hi=B.MAX_LOOP)
    if lp is None: raise RuntimeError(f'{slot}: no clean loop in {c["src"]}')
    S, L = lp['S'], lp['L']
    body = B.splice(x, S, L, lp['xf'], lp['q'])
    passes = 1 if L / SR >= B.MIN_LOOP else math.ceil(B.MIN_LOOP / (L / SR))
    on = max(0, int(np.argmax(np.abs(m) > 0.004)) - int(0.01 * SR))
    fin = 0.005
    if 'head' in c and S - on > c['head'] * SR:
        on, fin = S - int(c['head'] * SR), min(1.5, c['head'] / 3)
    head = A.fade(x[on:S], fin, 0)
    full = normalize(head, np.concatenate([body] * passes), c['lufs'])
    ls = len(head)
    A.save(np.concatenate([full, full[ls:ls + int(B.POSTROLL * SR)]]), f'{B.OUT}/music/{slot}.mp3', B.KBPS)
    print(f'music {slot:10} src@{S/SR:.1f}s loop={ls/SR:.2f}-{len(full)/SR:.2f} ({L/SR:.3f}s x{passes}, {lp["kind"]}) '
          f'corr={lp["q"]:.3f} lufs={A.lufs(full[ls:]):.1f}', flush=True)
    return slot, [round(ls / SR, 5), round(len(full) / SR, 5)]


# ---------------------------------------------------------------- verify
def check_one(item):
    slot, (ls, le) = item
    p = f'{B.OUT}/music/{slot}.mp3'
    ok, size, msg = B.check_one(item)
    if size:
        m = A.load(p)
        S, E = int(round(ls * SR)), int(round(le * SR))
        # musical continuity: the 3 s leading into the jump against the 3 s after it, relative to the rest of the loop
        w = 3 * SR
        lvl = lambda v: B.rms_db(v)
        step = abs(lvl(m[E - w:E]) - lvl(m[S:S + w]))
        ref = [abs(lvl(m[i - w:i]) - lvl(m[i:i + w])) for i in np.linspace(S + w, E - w, 60).astype(int)]
        good = step <= max(6.0, max(ref) + 1.5) and len(m) >= E + int(0.2 * SR)
        msg += f' step3s={step:.1f}dB'
        if not good and ok: ok, msg = False, 'BAD ' + msg[4:]
    return ok, size, msg


def check(table=TABLE, folder=DEST):
    t = json.load(open(table, encoding='utf-8'))
    # build_music3.check_one reads OUT/music/, so expose the folder under that name
    link = f'{WORK}/view'
    os.makedirs(link, exist_ok=True)
    if os.path.islink(f'{link}/music'): os.remove(f'{link}/music')
    os.symlink(os.path.abspath(folder), f'{link}/music')
    out, B.OUT = B.OUT, link
    with cf.ThreadPoolExecutor(8) as ex: res = list(ex.map(check_one, t['loops'].items()))
    B.OUT = out
    os.remove(f'{link}/music'); os.rmdir(link)
    for _, _, s in res: print(s)
    bad = sum(not r[0] for r in res)
    total = sum(r[1] for r in res)
    missing = set(MUSIC) ^ set(t['loops']) | set(MUSIC) ^ set(t['sources'])
    urls = [u for v in t['sources'].values() for u in re.findall(r'<(http[^>]+)>', v)]
    dup = len(urls) != len(set(urls)) or len(urls) != len(t['sources'])
    print(f'{len(res)} files, {total/1e6:.2f} MB, {bad} bad' + (f', mismatched {sorted(missing)}' if missing else '')
          + (', duplicate sources' if dup else ''))
    return 1 if bad or missing or dup or total > BUDGET else 0


# ---------------------------------------------------------------- driver
def assert_unused():
    old = json.load(open('assets/audio/sources.json', encoding='utf-8'))
    kept = {u for k in KEEP for u in re.findall(r'<(http[^>]+)>', old[f'music/{k}.mp3'])}
    mine = [B.url_of(c['src']) for c in MUSIC.values()]
    assert len(set(mine)) == len(mine) and not kept & set(mine), 'duplicate track'


def write_table(loops):
    keys = [k for k in MUSIC if k in loops]
    body = ('{\n "loops": {\n' + ',\n'.join(f'  "{k}": [{loops[k][0]}, {loops[k][1]}]' for k in keys)
            + '\n },\n "sources": {\n' + ',\n'.join(f'  "{k}": {json.dumps(credit(MUSIC[k]), ensure_ascii=False)}' for k in keys)
            + '\n }\n}\n')
    json.loads(body)
    with open(B.TABLE, 'w', encoding='utf-8') as f: f.write(body)


def main():
    args = sys.argv[1:]
    if '--check' in args: sys.exit(check())
    only = [a for a in args if not a.startswith('--')]
    loops = {}
    os.makedirs(f'{B.OUT}/music', exist_ok=True)
    if only:
        prev = B.TABLE if os.path.exists(B.TABLE) else TABLE
        loops = json.load(open(prev, encoding='utf-8'))['loops']
        for k in loops:
            if not os.path.exists(f'{B.OUT}/music/{k}.mp3'): shutil.copyfile(f'{DEST}/{k}.mp3', f'{B.OUT}/music/{k}.mp3')
    todo = only or list(MUSIC)
    assert_unused()
    with cf.ThreadPoolExecutor(8) as ex: list(ex.map(B.src, [MUSIC[k]['src'] for k in todo]))
    with cf.ProcessPoolExecutor(8) as ex: loops.update(ex.map(build, todo))
    write_table(loops)
    rc = check(B.TABLE, f'{B.OUT}/music')
    if rc == 0 and '--stage' not in args:
        os.makedirs(DEST, exist_ok=True)
        for k in MUSIC: shutil.copyfile(f'{B.OUT}/music/{k}.mp3', f'{DEST}/{k}.mp3')
        shutil.copyfile(B.TABLE, TABLE)
        rc = check()
    if rc == 0 and '--keep' not in args and '--stage' not in args:
        shutil.rmtree(B.RAW, ignore_errors=True)
        shutil.rmtree(B.OUT, ignore_errors=True)
        os.remove(B.TABLE)
    sys.exit(rc)


if __name__ == '__main__':
    main()
