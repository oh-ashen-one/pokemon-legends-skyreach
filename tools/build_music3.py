#!/usr/bin/env python3
"""Build the extra music set: biome, battle, evolution and credits loops plus three jingles.

  python3 tools/build_music3.py              # download (cached in work/x3/music/raw), build, verify
  python3 tools/build_music3.py snow grave   # rebuild only some slots
  python3 tools/build_music3.py --check      # verify the built files and their loop splices
  python3 tools/build_music3.py --probe FILE # print the loop the detector finds in any audio file

Run from the project root. Loop points are detected automatically and written to src/music3.json.
"""
import sys, os, re, json, math, subprocess, concurrent.futures as cf
sys.path.insert(0, 'tools'); import build_audio as A
import numpy as np
from scipy.signal import stft, find_peaks, resample_poly, correlate
from scipy.ndimage import uniform_filter1d

SR = A.SR
RAW = 'work/x3/music/raw'
OUT = 'assets/audio'
TABLE = 'src/music3.json'
KBPS = 96
XF = 0.25          # crossfade used for a clean repeat
POSTROLL = A.POSTROLL
MIN_LOOP, MAX_LOOP = 50.0, 105.0

GAMES = {
    'lg': ('pokemon-lets-go-pikachu-lets-go-eevee-super-music-complete', "Pokémon: Let's Go, Pikachu!/Eevee!"),
    'or': ('pokemon-omega-ruby-and-pokemon-alpha-sapphire-super-music-collection-expanded-and-complete',
           'Pokémon Omega Ruby/Alpha Sapphire'),
    'bd': ('pokemon-brilliant-diamond-and-shining-pearl', 'Pokémon Brilliant Diamond/Shining Pearl'),
    'sw': ('pokemon-sword-shield-expansion-pass-super-music-collection', 'Pokémon Sword/Shield'),
    'la': ('pokemon-legends-arceus-super-music-collection', 'Pokémon Legends: Arceus'),
}

# slot: source, title, loudness. Optional: xfade=True allows a crossfaded loop when no clean repeat exists.
MUSIC = {
    'snow':    dict(src='bd:3-route-216-day', name='Route 216 (Day)', lufs=-17.5),
    'volcano': dict(src='or:2-mt.-chimney', name='Mt. Chimney', lufs=-17.5),
    'swamp':   dict(src='bd:3-great-marsh', name='Great Marsh', lufs=-17.5),
    'canyon':  dict(src='or:2-route-111', name='Route 111', lufs=-17),
    'coast':   dict(src='or:2-dewford-town', name='Dewford Town', lufs=-17),
    'grave':   dict(src='lg:2-pokemon-tower', name='Pokémon Tower', lufs=-18),
    'village': dict(src='lg:1-pallet-town-theme', name='Pallet Town Theme', lufs=-17.5),
    'trainer': dict(src='lg:1-battle-trainer-battle', name='Battle! (Trainer Battle)', lufs=-16),
    'rival':   dict(src='bd:1-battle-rival', name='Battle! (Rival)', lufs=-16),
    'alpha':   dict(src='la:1-battle-boss', name='Battle! (Alpha Pokémon)', lufs=-16),
    'final':   dict(src='sw:3-battle-eternatus', name='Battle! (Eternatus)', lufs=-16),
    'evolve':  dict(src='lg:1-evolution', name='Evolution', lufs=-17),
    'credits': dict(src='sw:4-staff-credits', name='Staff Credits', lufs=-17),
}
JINGLES = {
    'evolved':    dict(src='lg:1-congratulations-your-pokemon-evolved', name='Congratulations! Your Pokémon Evolved!',
                       dur=5.0, fout=1.2, lufs=-16),
    'item':       dict(src='lg:2-obtained-a-key-item', name='Obtained a Key Item!', dur=3.5, fout=0.5, lufs=-16),
    'trainerWin': dict(src='lg:1-victory-trainer-battle', name='Victory! (Trainer Battle)', dur=7.5, fout=2.4, lufs=-16),
}


def url_of(key):
    g, n = key.split(':')
    return f'{A.OST}{GAMES[g][0]}/{n}.mp3'


def credit(c):
    return f'{c["name"]} ({GAMES[c["src"].split(":")[0]][1]}) <{url_of(c["src"])}>'


def src(key):
    g, n = key.split(':')
    p = f'{RAW}/{g}_{n}.mp3'
    if not A.fetch(url_of(key), p):
        raise RuntimeError('download failed: ' + url_of(key))
    return p


# ---------------------------------------------------------------- features
FPS, HOP, NFFT = 50, 441, 2048


def unit(F):
    F = F - F.mean(0)
    F = F - F.mean(1, keepdims=True)
    return F / (np.linalg.norm(F, axis=1, keepdims=True) + 1e-9)


def features(m):
    """Per-frame (50 fps) log semitone spectrum, chroma and onset strength."""
    y = resample_poly(m, 1, 2)
    f, _, Z = stft(y, SR / 2, nperseg=NFFT, noverlap=NFFT - HOP, boundary='even', padded=True)
    P = (np.abs(Z) ** 2).astype(np.float32)
    sel = (f > 90) & (f < 7000)
    midi = np.round(69 + 12 * np.log2(f[sel] / 440)).astype(int)
    notes, inv = np.unique(midi, return_inverse=True)
    M = np.zeros((len(notes), sel.sum()), np.float32); M[inv, np.arange(sel.sum())] = 1
    S = M @ P[sel]
    top = S.max() + 1e-12
    S = np.maximum(np.log10(S / top + 1e-10), -7)
    C = np.zeros((12, S.shape[1]), np.float32)
    lin = np.maximum(S + 5, 0)
    for i, n in enumerate(notes):
        if n < 96: C[n % 12] += lin[i]
    on = np.maximum(np.diff(S, axis=1, prepend=S[:, :1]), 0).mean(0)
    on = np.maximum(on - uniform_filter1d(on, FPS), 0)
    energy = 10 * np.log10(P.sum(0) + 1e-12)
    return S.T, C.T, on, energy


def lagsim(F, L):
    return np.einsum('ij,ij->i', F[:-L], F[L:])


def coarse(F, k=5):
    n = len(F) // k
    return F[:n * k].reshape(n, k, -1).mean(1)


def longest_run(mask, gap=0):
    """(start, end) of the longest True run, bridging gaps up to `gap` frames."""
    idx = np.flatnonzero(mask)
    if not len(idx): return 0, 0
    br = np.flatnonzero(np.diff(idx) > gap + 1)
    a = np.concatenate([[idx[0]], idx[br + 1]]); b = np.concatenate([idx[br], [idx[-1]]]) + 1
    k = int(np.argmax(b - a))
    return int(a[k]), int(b[k])


class Analysis:
    def __init__(self, m):
        self.m = m
        self.dur = len(m) / SR
        S, C, self.on, self.energy = features(m)
        self.live = self.energy > np.percentile(self.energy, 90) - 35
        self.F = np.hstack([unit(S) * np.sqrt(0.7), unit(C) * np.sqrt(0.3)]).astype(np.float32)
        self.F[~self.live] = 0
        self.G = (lambda G: G @ G.T)(coarse(self.F))
        self.Gc = (lambda G: G @ G.T)(unit(coarse(C)).astype(np.float32))
        self.win = 4.0 if self.dur > 60 else 2.0

    def candidates(self, lo, hi, k=8):
        """Lag autocorrelation: score every lag by its best sustained similarity and the length of that stretch."""
        n = len(self.G); w = int(self.win * 10)
        lo, hi = max(int(lo * 10), w), min(int(hi * 10), n - w - 2)
        if hi <= lo: return []
        peak = np.zeros(n); run = np.zeros(n)
        for L in range(lo, hi):
            d = uniform_filter1d(np.diagonal(self.G, L), w, mode='constant')
            peak[L] = d.max()
            a, b = longest_run(d > 0.8, 5)
            run[L] = (b - a) / 10
        score = peak + 0.006 * np.minimum(run, 60)
        score[:lo] = 0
        pk, _ = find_peaks(np.concatenate([[0], score, [0]]), distance=10)
        pk = [p - 1 for p in pk if lo <= p - 1 < hi]
        return [p / 10 for p in sorted(pk, key=lambda p: -score[p])[:k]]

    def fine(self, lag):
        L0 = int(round(lag * FPS)); w = int(self.win * FPS)
        best = max(range(L0 - 6, L0 + 7),
                   key=lambda L: np.sort(uniform_filter1d(lagsim(self.F, L), w, mode='constant'))[-w:].mean())
        return best, uniform_filter1d(lagsim(self.F, best), w // 2)

    def onset_lag(self, t, lag, win, search):
        i, n, L, s = (int(v * FPS) for v in (t, win, lag, search))
        a = self.on[i:i + n]; b = self.on[i + L - s:i + L + n + s]
        c = correlate(b - b.mean(), a - a.mean(), 'valid')
        return (L - s + int(np.argmax(c))) / FPS


def refine(m, t, lag, win, search=0.05):
    t = min(max(t, 0.0), len(m) / SR - lag - win - search - 0.01)
    return A.find_lag(m, t, lag, win, search)


def wave_profile(m, L, hop):
    """Waveform correlation between m[t] and m[t+L] in consecutive blocks."""
    n = (len(m) - L) // hop
    a = m[:n * hop].reshape(n, hop); b = m[L:L + n * hop].reshape(n, hop)
    ea, eb = (a ** 2).sum(1), (b ** 2).sum(1)
    c = (a * b).sum(1) / (np.sqrt(ea * eb) + 1e-9)
    loud = np.minimum(ea, eb) > np.percentile(ea, 90) * 1e-3
    return np.where(loud, c, 0.0)


def evaluate(an, lag):
    m = an.m
    Lf, d = an.fine(lag)
    w = int(an.win * FPS)
    core = d[w // 2:-w // 2] if len(d) > 2 * w else d
    top = float(core.max())
    a, b = longest_run(d > max(0.6, top - 0.2), FPS // 2)
    if b - a < w // 2: return None
    win = min(3.0, an.win)
    # probe a few strong spots inside the stretch and keep the best sample-exact lag
    spots = np.linspace(a, max(a, b - win * FPS), 5).astype(int)
    spots = list(spots) + [int(np.clip(np.argmax(d) - win * FPS / 2, 0, len(d) - 1))]
    tries = [refine(m, s / FPS, Lf / FPS, win) for s in spots]
    L, q = max(tries, key=lambda r: r[1])
    hop = SR // 4
    prof = wave_profile(m, L, hop)
    sm = uniform_filter1d(prof, 4)
    thr = min(0.9, max(0.7, np.percentile(sm, 95) - 0.15))
    ra, rb = longest_run(sm > thr, 4)
    return dict(L=L, q=q, sim=top, run=(rb - ra) / 4, r0=ra / 4, r1=rb / 4, prof=prof, frun=(b - a) / FPS)


def find_loop(an, lo=None, hi=MAX_LOOP):
    """Return the detected repeat {S, L, q, ...} in samples, or None."""
    m = an.m
    lo = lo or (12.0 if an.dur > 60 else 4.0)
    res = [r for r in (evaluate(an, c) for c in an.candidates(lo, min(200, an.dur))) if r]
    need = lambda r: min(max(4.0, 0.25 * r['L'] / SR), 15.0)
    # in a long piece a brief repeated phrase is not the loop, unless the repeat fills most of what follows
    whole = lambda r: an.dur <= 60 or (r['run'] >= 0.5 * min(r['L'] / SR, an.dur - r['L'] / SR)
                                       and (r['L'] / SR >= 25 or r['run'] >= 0.3 * an.dur))
    good = [r for r in res if r['q'] > 0.9 and r['run'] >= need(r) and whole(r)]
    if not good: return None
    # the true loop has the longest matching stretch; among multiples prefer the shortest
    best = max(good, key=lambda r: r['run'])
    for r in sorted(good, key=lambda r: r['L']):
        k = best['L'] / r['L']
        if r['L'] < best['L'] and abs(k - round(k)) < 0.01 and r['run'] > 0.8 * best['run']:
            best = r; break
    if best['L'] / SR > hi:
        inner = [r for r in good if MIN_LOOP * 0.9 <= r['L'] / SR <= hi]
        if not inner: return None
        best = max(inner, key=lambda r: r['run'])
    L = best['L']
    # splice a little after the repeat starts matching, where the two passes agree best
    hop = SR // 4
    i0 = int(best['r0'] * 4)
    span = max(2, min(20, int(best['run'] * 4) - 10))
    cands = [(i0 + 4) * hop + k * (hop // 2) for k in range(2 * span)]
    cands = [j for j in cands if j > SR and j + L + 2 * SR < len(m)] or [max(i0 * hop, SR)]
    pre, post = SR // 2, SR

    def fit(j):
        # both passes agree around the cut, and the cut avoids a sudden change in level
        c = min(A.corr(m[j - SR:j], m[j - SR + L:j + L]), A.corr(m[j:j + post], m[j + L:j + post + L]))
        jump = abs(rms_db(m[j - hop:j]) - rms_db(m[j:j + hop]))
        return c - 0.004 * jump - 0.002 * (j - cands[0]) / SR
    S = max(cands, key=fit)
    L2, _ = A.find_lag(m, (S - pre) / SR, L / SR, 2.0, 0.002)
    if A.corr(m[S - pre:S + post], m[S - pre + L2:S + post + L2]) > A.corr(m[S - pre:S + post], m[S - pre + L:S + post + L]):
        L = L2
    q = A.corr(m[S:S + SR], m[S + L:S + L + SR])
    return dict(S=int(S), L=int(L), q=q, xf=XF, kind='repeat', run=best['run'])


def find_xloop(an, lo=MIN_LOOP, hi=MAX_LOOP - 5, xf=2.0):
    """Fallback for through-composed music: the pair of points whose harmony, timbre and level agree best."""
    m = an.m; n = len(an.G)
    e = coarse(an.energy[:, None])[:, 0][:n]
    live = coarse(an.live[:, None].astype(float))[:, 0][:n] > 0.99
    w, margin = 40, int((xf + 1) * 10)
    best = (-9, 0, 0)
    for L in range(int(lo * 10), min(int(hi * 10), n - 2 * margin)):
        d = 0.5 * np.diagonal(an.G, L) + 0.5 * np.diagonal(an.Gc, L) - 0.04 * np.abs(e[:-L] - e[L:])
        d = np.where(live[:-L] & live[L:], d, -2)
        s = uniform_filter1d(d, w, mode='constant', cval=-2)
        s[:margin] = -9; s[len(s) - margin:] = -9
        s = s - 0.001 * np.arange(len(s)) / 10  # mild preference for an early start
        i = int(np.argmax(s))
        if s[i] > best[0]: best = (float(s[i]), i, L)
    sc, i, L = best
    if sc < -5: return None
    t, lag = i / 10, L / 10
    a = max(0.0, t - 3)
    lag = an.onset_lag(a, lag, 6.0, 0.15)
    Ls, q = refine(m, max(0.0, t - 1.5), lag, 3.0, 0.03)
    if q < 0.3: Ls = int(lag * SR)
    return dict(S=int(t * SR), L=int(Ls), q=q, xf=xf, kind='crossfade', run=sc)


# ---------------------------------------------------------------- build
def splice(x, S, L, xf, q):
    body = x[S:S + L].copy()
    n = int(xf * SR)
    r = np.linspace(0, 1, n)[:, None]
    # gains that keep the power constant for the measured correlation (linear when q ~ 1)
    rho = float(np.clip(q, 0, 1))
    g = 1 / np.sqrt((1 - r) ** 2 + r ** 2 + 2 * rho * r * (1 - r))
    body[-n:] = (body[-n:] * (1 - r) + x[S - n:S] * r) * g
    return body


def build_music(slot):
    c = MUSIC[slot]
    x = A.load(src(c['src']), 2)
    m = x.mean(1)
    an = Analysis(m)
    lp = find_loop(an)
    if lp is None and c.get('xfade'): lp = find_xloop(an)
    if lp is None: raise RuntimeError(f'{slot}: no clean loop in {c["src"]}')
    S, L = lp['S'], lp['L']
    body = splice(x, S, L, lp['xf'], lp['q'])
    passes = 1 if L / SR > MIN_LOOP else math.ceil(MIN_LOOP / (L / SR))
    on = max(0, int(np.argmax(np.abs(m) > 0.004)) - int(0.01 * SR))
    head = A.fade(x[on:S], 0.005, 0)
    loop = np.concatenate([body] * passes)
    full = np.concatenate([head, loop])
    full *= min(A.amp(c['lufs'] - A.lufs(loop)), A.amp(-1.0) / np.abs(full).max())  # linear gain keeps the splice exact
    ls = len(head)
    out = np.concatenate([full, full[ls:ls + int(POSTROLL * SR)]])
    A.save(out, f'{OUT}/music/{slot}.mp3', KBPS)
    print(f'music {slot:10} loop={ls/SR:.2f}-{len(full)/SR:.2f} ({L/SR:.3f}s x{passes}, {lp["kind"]}) '
          f'corr={lp["q"]:.3f} lufs={A.lufs(full[ls:]):.1f}', flush=True)
    return slot, [round(ls / SR, 5), round(len(full) / SR, 5)]


def build_jingle(slot):
    c = JINGLES[slot]
    x = A.trim(A.load(src(c['src']), 2), -45, -50, 0.005)[:int(c['dur'] * SR)]
    x = A.fade(A.norm_long(x, c['lufs']), 0.004, c['fout'])
    A.save(x, f'{OUT}/music/{slot}.mp3', KBPS)
    print(f'jingle {slot:10} len={len(x)/SR:.1f}s', flush=True)
    return slot


# ---------------------------------------------------------------- verify
def rms_db(v):
    return A.db(np.sqrt(np.mean(v ** 2)))


def flux_at(m, i, w=2048):
    win = np.hanning(w)
    sp = lambda j: np.log1p(100 * np.abs(np.fft.rfft(m[j:j + w] * win)))
    return float(np.mean(np.abs(sp(i - w) - sp(i))))


def check_splice(m, ls, le):
    S, E = int(round(ls * SR)), int(round(le * SR))
    post = min(int((POSTROLL - 0.05) * SR), len(m) - E)
    pre = int((XF - 0.05) * SR)
    # audio after the loop end must continue exactly like audio after the loop start
    after = A.corr(m[E:E + post], m[S:S + post])
    k = 200
    c = correlate(m[E - k:E + post + k] if E + post + k <= len(m) else m[E - k:E + post], m[S:S + post], 'valid')
    shift = int(np.argmax(c)) - k
    # audio leading into the loop end compared with audio leading into the loop start
    before = A.corr(m[E - pre:E], m[S - pre:S])
    wide = min(SR, S)
    context = A.corr(m[E - wide:E], m[S - wide:S])
    # the signal a listener hears across the jump
    j = np.concatenate([m[E - SR:E], m[S:S + SR]])
    step = abs(j[SR] - j[SR - 1])
    click = step / (np.percentile(np.abs(np.diff(j)), 99) + 1e-9)
    # level and spectral change across the jump, against the same measure elsewhere in the loop
    h = SR // 4
    jump = abs(rms_db(j[SR - h:SR]) - rms_db(j[SR:SR + h]))
    ref = np.linspace(S + SR, E - SR, 120).astype(int)
    jref = np.array([abs(rms_db(m[i - h:i]) - rms_db(m[i:i + h])) for i in ref])
    fref = np.array([flux_at(m, i) for i in ref])
    fl = flux_at(j, SR) / (np.percentile(fref, 99) + 1e-9)
    ok = after > 0.8 and abs(shift) <= 2 and before > 0.6 and click < 2.0 and fl < 1.5 and jump < max(6, np.percentile(jref, 99) + 2)
    return bool(ok), f'after={after:.3f} before={before:.3f} ctx1s={context:.2f} shift={shift} click={click:.2f} flux={fl:.2f} jump={jump:.1f}dB'


def check_one(item):
    slot, loop = item
    p = f'{OUT}/music/{slot}.mp3'
    r = subprocess.run(['ffmpeg', '-v', 'error', '-xerror', '-i', p, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                       capture_output=True)
    if r.returncode or r.stderr.strip() or not r.stdout:
        return False, 0, f'BAD {slot:10} decode failed {r.stderr.decode()[:200]}'
    x = np.frombuffer(r.stdout, np.float32).astype(np.float64).reshape(-1, 2)
    m = x.mean(1); size = os.path.getsize(p)
    mean, peak = rms_db(m), A.db(np.abs(x).max())
    ok = mean > -40 and peak > -20
    msg = f'{slot:10} {len(m)/SR:6.1f}s {size/1e6:5.2f}MB mean={mean:.1f}dB peak={peak:.1f}dB'
    if loop:
        ls, le = loop
        S, E = int(ls * SR), int(le * SR)
        ld = A.lufs(x[S:E])
        good, s = check_splice(m, ls, le)
        ok = ok and good and abs(ld - MUSIC[slot]['lufs']) < 1.0 and 45 <= le - ls <= MAX_LOOP + 1
        msg += f' lufs={ld:.1f} loop={le-ls:.1f}s {s}'
    else:
        msg += f' lufs={A.lufs(x):.1f}'
    return ok, size, ('ok  ' if ok else 'BAD ') + msg


def check():
    t = json.load(open(TABLE))
    items = list(t['loops'].items()) + [(j, None) for j in t['jingles']]
    with cf.ThreadPoolExecutor(8) as ex: res = list(ex.map(check_one, items))
    for _, _, s in res: print(s)
    bad = sum(not r[0] for r in res)
    missing = set(MUSIC) - set(t['loops'])
    print(f'{len(res)} files, {sum(r[1] for r in res)/1e6:.2f} MB, {bad} bad' + (f', missing {sorted(missing)}' if missing else ''))
    return 1 if bad or missing else 0


# ---------------------------------------------------------------- driver
def write_sources():
    p = f'{OUT}/sources.json'
    cur = json.load(open(p, encoding='utf-8'))
    new = {f'music/{k}.mp3': credit(v) for k, v in {**MUSIC, **JINGLES}.items()}
    out, done = {}, False
    for k, v in cur.items():
        if not done and not k.startswith('music/'):
            out.update(new); done = True
        if k not in new: out[k] = v
    if not done: out.update(new)
    tmp = p + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f: json.dump(out, f, indent=1, ensure_ascii=False)
    os.replace(tmp, p)


def assert_unused():
    cur = json.load(open(f'{OUT}/sources.json', encoding='utf-8'))
    mine = {f'music/{k}.mp3': url_of(v['src']) for k, v in {**MUSIC, **JINGLES}.items()}
    used = {u for k, v in cur.items() if k not in mine and isinstance(v, str) for u in re.findall(r'<(http[^>]+)>', v)}
    clash = [k for k, u in mine.items() if u in used]
    assert not clash and len(set(mine.values())) == len(mine), f'reused tracks: {clash}'


def main():
    args = sys.argv[1:]
    if '--check' in args: sys.exit(check())
    if '--probe' in args:
        an = Analysis(A.load(args[args.index('--probe') + 1]))
        lp = find_loop(an) or find_xloop(an)
        print({k: (round(v / SR, 3) if k in 'SL' else v) for k, v in lp.items()} if lp else 'no loop'); return
    assert_unused()
    only = set(args) or set(MUSIC) | set(JINGLES)
    loops = json.load(open(TABLE))['loops'] if args and os.path.exists(TABLE) else {}
    with cf.ThreadPoolExecutor(8) as ex:
        list(ex.map(src, [c['src'] for k, c in {**MUSIC, **JINGLES}.items() if k in only]))
    with cf.ProcessPoolExecutor(6) as ex:
        loops.update(ex.map(build_music, [k for k in MUSIC if k in only]))
        list(ex.map(build_jingle, [k for k in JINGLES if k in only]))
    with open(TABLE, 'w') as f:
        f.write('{\n "loops": {\n' + ',\n'.join(f'  "{k}": [{loops[k][0]}, {loops[k][1]}]' for k in MUSIC if k in loops)
                + '\n },\n "jingles": ' + json.dumps(list(JINGLES)) + '\n}\n')
    write_sources()
    sys.exit(check())


if __name__ == '__main__':
    main()
