#!/usr/bin/env python3
"""Build assets/audio/** for the game.

  python3 tools/build_audio.py            # download (cached in work/audio/raw) and build everything
  python3 tools/build_audio.py music sfx  # only some groups: music cries sfx amb
  python3 tools/build_audio.py --check    # verify every built file decodes and is non-silent

Needs ffmpeg/ffprobe, curl, numpy, scipy. Loop points are written back into src/audio.js.
"""
import os, re, sys, json, shutil, subprocess, urllib.parse, concurrent.futures as cf
import numpy as np
from scipy.signal import correlate, butter, sosfilt, lfilter, fftconvolve
from scipy.ndimage import maximum_filter1d, uniform_filter1d

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'work/audio/raw')
OUT = os.path.join(ROOT, 'assets/audio')
SR = 44100

# ---------------------------------------------------------------- sources
GH = 'https://raw.githubusercontent.com/'
OST = GH + 'ivymroow/pokemon-music-audio/main/'
LGPE = OST + 'pokemon-lets-go-pikachu-lets-go-eevee-super-music-complete/'
ORAS = OST + 'pokemon-omega-ruby-and-pokemon-alpha-sapphire-super-music-collection-expanded-and-complete/'
BDSP = OST + 'pokemon-brilliant-diamond-and-shining-pearl/'
RPG = GH + 'Underground-Associates-LLC/Pokemon-RPG/main/game/assets/sound/'
RPG_R2 = 'https://pub-dfcaaedee0214c4c9d3110a38de815f8.r2.dev/pokemon/assets/v1/sound/'
PE = GH + 'rh-hideout-chinese/pokemon-engine/main/Audio/'
ROGUE = GH + 'pagefaultgames/pokerogue-assets/beta/audio/'
TIDE = GH + 'dgreenheck/tidewater/main/public/audio/'
TIDE_LOCAL = os.environ.get('TIDE_LOCAL', '')  # optional local copy of tidewater/public/audio/
WIKI = 'https://upload.wikimedia.org/wikipedia/commons/'

# key prefix -> (cache dir, url template)
SRC = {
    'lg': ('mus/lg_', LGPE + '{}.mp3'),
    'or': ('mus/or_', ORAS + '{}.mp3'),
    'bd': ('mus/bd_', BDSP + '{}.mp3'),
    'dp': ('se/seq_se_dp_', RPG + 'se/seq_se_dp_{}.wav'),
    'za': ('za/PLAY_UI_COMMON_', RPG + 'za_ui/PLAY_UI_COMMON_{}.ogg'),
    'lge': ('lge/', RPG_R2 + 'lge_{}.ogg'),
    'pe': ('pe/', PE + 'SE/{}.ogg'),
    'pr': ('pr/', PE + 'SE/Anim/PRSFX- {}.wav'),
    'rg': ('rogue/', ROGUE + 'se/{}.wav'),
    'tw': ('tw/', TIDE + '{}.ogg'),
    'wm': ('amb/', WIKI + '{}'),
}
SRC_URL = {}


def fetch(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return True
    os.makedirs(os.path.dirname(path), exist_ok=True)
    q = urllib.parse.quote(url, safe=':/%')
    r = subprocess.run(['curl', '-sfL', '--retry', '3', '-A', 'poke-audio-build/1.0 (personal project)', '-o', path + '.part', q])
    if r.returncode:
        if os.path.exists(path + '.part'):
            os.remove(path + '.part')
        return False
    os.replace(path + '.part', path)
    return True


def src(key):
    """'pe:Battle throw' -> local cached path."""
    pre, name = key.split(':', 1)
    d, tpl = SRC[pre]
    url = tpl.format(name)
    ext = os.path.splitext(url)[1]
    path = os.path.join(RAW, d + (os.path.basename(name) if pre == 'wm' else name + ext))
    SRC_URL[key] = url
    if pre == 'tw' and TIDE_LOCAL and not os.path.exists(path) and os.path.exists(TIDE_LOCAL + name + ext):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        shutil.copy(TIDE_LOCAL + name + ext, path)
    if not fetch(url, path):
        raise RuntimeError('download failed: ' + url)
    return path


# ---------------------------------------------------------------- dsp helpers
def load(path, ch=1, sr=SR):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vn', '-ac', str(ch), '-ar', str(sr), '-f', 'f32le', '-'],
                       capture_output=True, check=True).stdout
    x = np.frombuffer(b, np.float32).astype(np.float64)
    return x.reshape(-1, ch) if ch > 1 else x


def save(x, path, kbps=112):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    ch = 1 if x.ndim == 1 else x.shape[1]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-',
                    '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-map_metadata', '-1', path],
                   input=np.asarray(x, np.float32).tobytes(), check=True)


def db(v):
    return 20 * np.log10(max(float(v), 1e-10))


def amp(d):
    return 10 ** (d / 20)


def filt(x, kind, f, order=2):
    return sosfilt(butter(order, f, kind, fs=SR, output='sos'), x, axis=0)


def kweight(x):
    # ITU-R BS.1770 K-weighting (coefficients derived for SR)
    G, Q, fc = 3.99984385397, 0.7071752369554193, 1681.9744509555319
    K = np.tan(np.pi * fc / SR); Vh = 10 ** (G / 20); Vb = Vh ** 0.499666774155
    a0 = 1 + K / Q + K * K
    b = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0]
    a = [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]
    y = lfilter(b, a, x, axis=0)
    Q, fc = 0.5003270373253953, 38.13547087613982
    K = np.tan(np.pi * fc / SR); a0 = 1 + K / Q + K * K
    return lfilter([1, -2, 1], [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0], y, axis=0)


def power(x):
    y = kweight(x) ** 2
    # mono plays on both speakers, so count it twice
    return y.sum(1) if y.ndim > 1 else y * 2


def lufs(x):
    p = power(x); w, h = int(0.4 * SR), int(0.1 * SR)
    if len(p) < w:
        return -0.691 + 10 * np.log10(p.mean() + 1e-12)
    cs = np.concatenate([[0], np.cumsum(p)])
    i = np.arange(0, len(p) - w, h)
    z = (cs[i + w] - cs[i]) / w
    z = z[z > amp(-70 + 0.691) ** 2]
    z = z[z > z.mean() * 0.1]
    return -0.691 + 10 * np.log10(z.mean())


def short_loud(x, win=0.15):
    """Loudest short window, suited to one-shots."""
    p = power(x); w = int(win * SR)
    p = np.concatenate([p, np.zeros(w)])
    return -0.691 + 10 * np.log10(uniform_filter1d(p, w).max() + 1e-12)


def limit(x, ceil=-1.5):
    c = amp(ceil)
    pk = np.abs(x) if x.ndim == 1 else np.abs(x).max(1)
    if pk.max() <= c:
        return x
    w = int(0.006 * SR)
    env = maximum_filter1d(pk, 2 * w + 1)
    g = np.minimum(1, c / np.maximum(env, 1e-9))
    g = uniform_filter1d(g, w)
    g = np.minimum(g, c / np.maximum(pk, 1e-9))
    return x * (g if x.ndim == 1 else g[:, None])


def norm_short(x, target, max_gr=4.0):
    g = target - short_loud(x)
    g = min(g, -1.5 + max_gr - db(np.abs(x).max()))
    return limit(x * amp(g))


def norm_long(x, target):
    return limit(x * amp(target - lufs(x)))


def envelope(x, win=0.01):
    m = x if x.ndim == 1 else x.mean(1)
    return np.sqrt(np.maximum(uniform_filter1d(m ** 2, int(win * SR)), 0))


def fade(x, fin=0.003, fout=0.02):
    x = x.copy()
    a, b = min(int(fin * SR), len(x)), min(int(fout * SR), len(x))
    sh = (lambda v: v) if x.ndim == 1 else (lambda v: v[:, None])
    if a: x[:a] *= sh(np.linspace(0, 1, a))
    if b: x[-b:] *= sh(np.linspace(1, 0, b) ** 1.5)
    return x


def trim(x, head=-40, tail=-45, pre=0.004, post=0.03):
    e = envelope(x); m = e.max()
    i = np.argmax(e > m * amp(head))
    j = len(e) - np.argmax(e[::-1] > m * amp(tail))
    return x[max(0, i - int(pre * SR)):min(len(x), j + int(post * SR))]


def rate(x, r):
    if r == 1: return x
    n = int(len(x) / r)
    return np.interp(np.arange(n) * r, np.arange(len(x)), x)


def mix(*parts):
    """parts: (signal, offset_s, gain_db)"""
    n = max(int(o * SR) + len(s) for s, o, g in parts)
    y = np.zeros(n)
    for s, o, g in parts:
        i = int(o * SR); y[i:i + len(s)] += s * amp(g)
    return y


def reverb(x, t=1.5, wet=0.3, lp=4000, seed=1):
    rng = np.random.default_rng(seed); n = int(t * SR)
    ir = rng.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n)
    ir = filt(ir, 'low', lp); ir /= np.sqrt((ir ** 2).sum())
    y = fftconvolve(x, ir)
    y *= wet; y[:len(x)] += x
    return y


def thump(f0=120, f1=40, t=0.4, decay=8):
    tt = np.arange(int(t * SR)) / SR
    f = f1 + (f0 - f1) * np.exp(-tt * 18)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * decay) * np.minimum(1, tt / 0.003)


# ---------------------------------------------------------------- music
# slot: source, approx loop length, a probe time inside the repeated region, passes stored, loudness
MUSIC = {
    'title':   dict(src='lg:1-title-screen', lag=43.409, probe=12, passes=2, lufs=-16,
                    name="Title Screen (Pokémon: Let's Go, Pikachu!/Eevee!)"),
    'explore': dict(src='bd:3-route-209-day', lag=72.558, probe=10, passes=1, lufs=-17,
                    name='Route 209 (Day) (Pokémon Brilliant Diamond/Shining Pearl)'),
    'night':   dict(src='bd:3-route-209-night', lag=72.558, probe=10, passes=1, lufs=-19,
                    name='Route 209 (Night) (Pokémon Brilliant Diamond/Shining Pearl)'),
    'battle':  dict(src='lg:2-battle-wild-pokemon', lag=31.305, probe=36, passes=2, lufs=-16,
                    name="Battle! (Wild Pokémon) (Pokémon: Let's Go, Pikachu!/Eevee!)"),
    'boss':    dict(src='or:4-battle-super-ancient-poke-mon', lag=39.346, probe=16, passes=2, lufs=-16,
                    name='Battle! (Super-Ancient Pokémon / Rayquaza) (Pokémon Omega Ruby/Alpha Sapphire)'),
}
JINGLES = {
    'victory': dict(src='lg:1-successful-catch-wild-pokemon', dur=8.6, fout=2.6, lufs=-16,
                    name="Successful Catch! (Wild Pokémon) (Pokémon: Let's Go, Pikachu!/Eevee!)"),
    'caught':  dict(src='lg:1-caught-a-pokemon', dur=4.2, fout=0.8, lufs=-16,
                    name="Caught a Pokémon! (Pokémon: Let's Go, Pikachu!/Eevee!)"),
}
POSTROLL = 0.3


def find_lag(m, t, lag, win=4.0, search=0.06):
    i, n, L, s = int(t * SR), int(win * SR), int(lag * SR), int(search * SR)
    A, B = m[i:i + n], m[i + L - s:i + L + n + s]
    c = correlate(B, A, 'valid', method='fft')
    cs = np.concatenate([[0], np.cumsum(B ** 2)])
    c = c / (np.sqrt(np.maximum(cs[n:] - cs[:-n], 0)) * np.linalg.norm(A) + 1e-9)
    k = int(np.argmax(c))
    return L - s + k, float(c[k])


def corr(a, b):
    return float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9))


def build_music(slot):
    c = MUSIC[slot]
    x = load(src(c['src']), 2)
    m = x.mean(1)
    L, q = find_lag(m, c['probe'], c['lag'])
    assert q > 0.9, (slot, q)
    # walk back to where the repeat starts matching, then pick the best splice just after it
    w = SR // 2
    i = int(c['probe'] * SR)
    while i - w > w and corr(m[i - w:i], m[i - w + L:i + L]) > 0.93:
        i -= w
    cands = [i + k * (SR // 4) for k in range(2, 14)]
    S = max(cands, key=lambda j: corr(m[j - w // 2:j + w], m[j - w // 2 + L:j + w + L]))
    q2 = corr(m[S:S + SR], m[S + L:S + L + SR])
    body = x[S:S + L].copy()
    # blend the end of the body into what originally preceded S
    n = int(0.25 * SR); r = np.linspace(0, 1, n)[:, None]
    body[-n:] = body[-n:] * (1 - r) + x[S - n:S] * r
    on = max(0, int(np.argmax(np.abs(m) > 0.004)) - int(0.01 * SR))
    head = fade(x[on:S], 0.005, 0)
    full = np.concatenate([head] + [body] * c['passes'])
    g = min(amp(c['lufs'] - lufs(full)), amp(-1.0) / np.abs(full).max())  # linear gain keeps the splice exact
    full *= g
    ls = len(head)
    out = np.concatenate([full, full[ls:ls + int(POSTROLL * SR)]])
    save(out, f'{OUT}/music/{slot}.mp3', 112)
    print(f'music {slot:8} len={len(full)/SR:6.1f}s loop={ls/SR:.2f}-{len(full)/SR:.2f} ({L/SR:.3f}s x{c["passes"]}) corr={q2:.3f} lufs={lufs(full):.1f}')
    return slot, [round(ls / SR, 5), round(len(full) / SR, 5)]


def build_jingle(slot):
    c = JINGLES[slot]
    x = trim(load(src(c['src']), 2), -45, -50, 0.005)[:int(c['dur'] * SR)]
    x = fade(norm_long(x, c['lufs']), 0.004, c['fout'])
    save(x, f'{OUT}/music/{slot}.mp3', 112)
    print(f'jingle {slot:7} len={len(x)/SR:.1f}s')


# ---------------------------------------------------------------- cries
CRIES = dict(pikachu=25, snorlax=143, charizard=6, magikarp=129, gengar=94, arcanine=59, lapras=131, rayquaza=384,
             bulbasaur=1, charmander=4, squirtle=7, eevee=133, lucario=448, psyduck=54, garchomp=445)


def cry_src(name):
    p = f'{RAW}/cries/{name}.ogg'
    if fetch(f'{GH}PokeAPI/cries/main/cries/pokemon/latest/{CRIES[name]}.ogg', p): return p
    p = f'{RAW}/cries/{name}.mp3'
    if fetch(f'https://play.pokemonshowdown.com/audio/cries/{name}.mp3', p): return p
    raise RuntimeError('no cry for ' + name)


def build_cry(name):
    x = trim(filt(load(cry_src(name)), 'high', 60), -45, -50)
    save(fade(norm_short(x, -14), 0.002, 0.03), f'{OUT}/cries/{name}.mp3', 80)


# ---------------------------------------------------------------- sfx
def clip(key, a=None, b=None, r=1.0, tail=-42):
    """Load, clean and trim one mono sample, roughly level-matched for layering."""
    x = load(src(key))
    if a is not None:
        x = x[int(a * SR):int((a + b) * SR)]
    pre = key.split(':')[0]
    if pre == 'pr':
        # 12 kHz / 8-bit rips: drop DC and the end click, soften the top, add a little air back
        x = x[int(0.004 * SR):-int(0.012 * SR)]
        x = filt(filt(x, 'high', 45), 'low', 5600, 4)
        band = filt(x, 'band', [1800, 4500])
        pk = np.abs(band).max() + 1e-9
        x = x + 0.15 * filt(filt(np.abs(band / pk) ** 1.5 * pk, 'high', 5000), 'low', 9000)
    else:
        x = filt(x, 'high', 35)
    x = trim(x, -38, tail)
    x = rate(x, r)
    return norm_short(x, -16)


def cut(x, dur, fout=None):
    n = int(dur * SR)
    if len(x) > n:
        return fade(x[:n], 0, fout or dur * 0.35)
    return fade(x, 0, fout or min(0.08, len(x) / SR * 0.2))


def one(key, dur=1.4, **kw):
    return lambda: cut(clip(key, **kw), dur)


def lay(*parts, dur=1.6):
    """parts: (key, offset, gain[, rate])"""
    return lambda: cut(mix(*[(clip(p[0], r=p[3] if len(p) > 3 else 1.0), p[1], p[2]) for p in parts]), dur)


def boss_roar():
    c = trim(load(cry_src('rayquaza')))
    c = norm_short(c, -14)
    low = filt(rate(c, 0.55), 'low', 1800)
    y = mix((rate(c, 0.82), 0, 0), (low, 0.02, -3), (clip('pr:Roar', r=0.6), 0.05, -9), (thump(90, 32, 1.6, 2.5), 0, -8))
    y = np.tanh(y * 1.6)
    return cut(reverb(y, 2.2, 0.45, 3500), 3.6, 1.2)


def explosion():
    e = clip('pr:Explosion')
    y = mix((e, 0, 0), (filt(rate(e, 0.7), 'low', 900), 0.01, -4), (thump(130, 35, 1.0, 4), 0, -5))
    return cut(reverb(y, 1.2, 0.25, 2500), 2.2, 0.8)


def quake():
    e = clip('pr:Earthquake')[:int(1.9 * SR)]
    t = np.arange(len(e)) / SR
    e = e * np.minimum(1, 0.35 + t / 0.15)
    y = mix((e, 0, 0), (clip('pr:Earthquake2'), 0, -3), (thump(80, 35, 1.2, 3), 0, -8))
    return cut(y, 1.9, 0.7)


def charge():
    c = clip('rg:charge')
    return cut(mix((c, 0, 0), (clip('pr:Charge'), 0, -12)), 1.35, 0.15)


STEPS = [(0.08, 0.304), (0.464, 0.3553), (0.8993, 0.284), (1.2633, 0.254), (1.5973, 0.2473)]
SPLASH = [('tw:splash', 0.08, 1.604), ('tw:fish_splash', 1.612, 1.204), ('tw:fish_splash', 2.896, 1.304)]

# name: (builder, loudness target in LUFS over the loudest 150 ms, source note)
SFX = {
    'throw':    (one('pe:Battle throw'), -17, 'pe:Battle throw'),
    'ballOpen': (one('pe:Battle recall'), -17, 'pe:Battle recall'),
    'absorb':   (one('pe:Battle jump to ball'), -17, 'pe:Battle jump to ball'),
    'ballDrop': (one('pe:Battle ball drop', 0.45), -18, 'pe:Battle ball drop'),
    'wobble':   (one('pe:Battle ball shake'), -16, 'pe:Battle ball shake'),
    'click':    (one('pe:Battle catch click'), -15, 'pe:Battle catch click'),
    'caught':   (lay(('pe:Battle catch click', 0, -2), ('pr:Shiny', 0.06, 0), ('rg:sparkle', 0.12, -5), dur=1.2), -16,
                 'pe:Battle catch click + pr:Shiny + rg:sparkle'),
    'breakout': (lay(('pe:Battle recall', 0, 0, 0.9), ('pe:Battle damage normal', 0.02, -9, 1.1), dur=0.8), -15,
                 'pe:Battle recall + pe:Battle damage normal'),
    'sendOut':  (lay(('pe:Battle recall', 0, 0), ('rg:sparkle', 0.05, -12), dur=0.9), -16, 'pe:Battle recall + rg:sparkle'),
    'recall':   (lay(('dp:suikomu', 0, 0), ('pe:Battle jump to ball', 0, -8, 1.15), dur=0.8), -17,
                 'dp:suikomu + pe:Battle jump to ball'),
    'hit':      (one('pe:Battle damage normal'), -15, 'pe:Battle damage normal'),
    'hitSuper': (one('pe:Battle damage super', 1.2), -13, 'pe:Battle damage super'),
    'hitWeak':  (one('pe:Battle damage weak'), -18, 'pe:Battle damage weak'),
    'faint':    (one('pe:Pkmn faint'), -16, 'pe:Pkmn faint'),
    'heal':     (one('pe:Use item in party'), -19, 'pe:Use item in party'),
    'levelUp':  (one('lg:1-level-up', 1.8, tail=-50), -17, 'lg:1-level-up'),
    'uiMove':   (one('za:SELECT'), -24, 'za:SELECT'),
    'uiSelect': (one('za:DECIDE'), -21, 'za:DECIDE'),
    'uiBack':   (one('za:CANCEL'), -22, 'za:CANCEL'),
    'uiOpen':   (one('za:OPEN'), -22, 'za:OPEN'),
    'notice':   (one('pe:Exclaim'), -19, 'pe:Exclaim'),
    'mount':    (one('lge:jump'), -17, 'lge:jump'),
    'bossRoar': (boss_roar, -12, 'Rayquaza cry (pitched down, layered) + pr:Roar'),
    'explosion': (explosion, -13, 'pr:Explosion'),
    'charge':   (charge, -17, 'rg:charge + pr:Charge'),
    # moves
    'electric': (one('pr:Thunderbolt2', 1.1), -17, 'pr:Thunderbolt2'),
    'fire':     (lay(('pr:Flamethrower', 0, 0), ('pr:Ember', 0, -6), dur=1.0), -16, 'pr:Flamethrower + pr:Ember'),
    'water':    (lay(('pr:Hydro Pump', 0, 0), ('pr:Water Gun', 0, -5), dur=1.1), -16, 'pr:Hydro Pump + pr:Water Gun'),
    'grass':    (one('pr:Razor Leaf1', 0.9), -17, 'pr:Razor Leaf1'),
    'ice':      (lay(('pr:Ice Beam', 0, 0), ('pr:Frozen', 0.1, -7), dur=1.2), -17, 'pr:Ice Beam + pr:Frozen'),
    'psychic':  (lay(('pr:Psywave', 0, 0), ('pr:Psychic', 0, -4), dur=1.0), -17, 'pr:Psywave + pr:Psychic'),
    'ghost':    (lay(('pr:Shadow Ball2', 0, 0), ('pr:Night Shade', 0, -4), dur=1.2), -16, 'pr:Shadow Ball2 + pr:Night Shade'),
    'fighting': (lay(('pr:Karate Chop1', 0, -5), ('pr:Karate Chop2', 0.08, 0), ('pr:Mach Punch', 0.08, -5), dur=0.8), -15,
                 'pr:Karate Chop1/2 + pr:Mach Punch'),
    'dragon':   (lay(('pr:Dragon Rage', 0, 0), ('pr:Dragon Claw', 0, -7), dur=1.2), -16, 'pr:Dragon Rage + pr:Dragon Claw'),
    'rock':     (one('pr:Stone Edge', 1.3), -16, 'pr:Stone Edge'),
    'ground':   (quake, -15, 'pr:Earthquake + pr:Earthquake2'),
    'flying':   (lay(('pr:Aerial Ace', 0, 0), ('pr:Air Slash3', 0, -5), dur=1.0), -17, 'pr:Aerial Ace + pr:Air Slash3'),
    'dark':     (lay(('pr:Dark Pulse1', 0, 0), ('pr:Crunch', 0.05, -5), dur=1.0), -16, 'pr:Dark Pulse1 + pr:Crunch'),
    'normal':   (one('pr:Quick Attack', 0.6), -16, 'pr:Quick Attack'),
    'steel':    (lay(('pr:Iron Tail1', 0, -3), ('pr:Iron Tail2', 0.12, 0), dur=1.0), -16, 'pr:Iron Tail1 + pr:Iron Tail2'),
    'poison':   (lay(('pr:Sludge Bomb1', 0, -4), ('pr:Sludge Bomb2', 0.1, 0), dur=1.1), -16, 'pr:Sludge Bomb1 + pr:Sludge Bomb2'),
    'fairy':    (lay(('pr:Fairy Wind', 0, 0), ('pr:Moonblast2', 0.15, -6), dur=1.3), -17, 'pr:Fairy Wind + pr:Moonblast2'),
    'bug':      (one('pr:Bug Buzz', 1.0), -18, 'pr:Bug Buzz'),
}
# multi-variant sounds: name -> list of (builder, target, note)
VARIANTS = {
    'step': [(one('tw:step_grass', 0.3, a=a, b=b), -27, 'tw:step_grass') for a, b in STEPS],
    'splash': [(one(k, 1.2, a=a, b=b), -17, k) for k, a, b in SPLASH],
}


def build_sfx(item):
    name, (fn, target, _) = item
    x = fn()
    x = fade(norm_short(x, target), 0.002, 0.01)
    save(np.concatenate([x, np.zeros(int(0.02 * SR))]), f'{OUT}/sfx/{name}.mp3', 80)
    return f'sfx {name:10} {len(x)/SR:5.2f}s loud={short_loud(x):6.1f} (target {target}) peak={db(np.abs(x).max()):5.1f}'


def sfx_items():
    items = list(SFX.items())
    for k, vs in VARIANTS.items():
        items += [(f'{k}{i + 1}', v) for i, v in enumerate(vs)]
    return items


# ---------------------------------------------------------------- ambience
def xloop(x, dur, xf=3.0, start=0.0):
    """Seamless loop of `dur` seconds from x[start:], equal-power crossfade."""
    n, f, s = int(dur * SR), int(xf * SR), int(start * SR)
    seg = x[s:s + n + f]
    assert len(seg) == n + f
    t = np.linspace(0, np.pi / 2, f)[:, None]
    y = seg[:n].copy()
    y[:f] = seg[:f] * np.sin(t) + seg[n:] * np.cos(t)
    return y


def amb_wind():
    return xloop(filt(load(src('tw:wind'), 2), 'high', 70), 36)


def amb_crickets():
    return xloop(filt(load(src('tw:crickets'), 2), 'high', 400), 30)


def amb_birds():
    bed = xloop(filt(load(src('tw:birds_dawn'), 2), 'high', 900), 36)
    bed *= amp(-24 - lufs(bed))
    # scatter a few closer songbird calls around the stereo field
    calls = load(src('tw:bird_forest'))
    sl = [(0.08, 1.47), (1.63, 1.45), (3.16, 1.23), (4.47, 1.59), (6.14, 1.55), (7.77, 1.38), (9.23, 1.16),
          (10.47, 1.3), (11.85, 1.12), (13.05, 1.45), (16.65, 1.2), (17.93, 1.06)]
    rng = np.random.default_rng(7)
    t = 1.0
    while t < 35:
        a, b = sl[rng.integers(len(sl))]
        c = norm_short(fade(calls[int(a * SR):int((a + b) * SR)], 0.02, 0.1), -21) * amp(rng.uniform(-5, 0))
        c = reverb(c, 0.9, 0.35, 6000, int(t))
        pan = rng.uniform(0.2, 0.8) * np.pi / 2
        idx = (int(t * SR) + np.arange(len(c))) % len(bed)
        bed[idx, 0] += c * np.cos(pan); bed[idx, 1] += c * np.sin(pan)
        t += rng.uniform(2.5, 5.0)
    return bed


def amb_rain():
    m = filt(load(src('wm:5/55/Garden_rainfall.ogg')), 'high', 150)
    m = limit(m / np.abs(m).max() * 1.6, -3)  # tame stray droplet spikes
    # mono source: decorrelate into stereo with two different stretches
    a, b = m[:int(28 * SR)], m[int(30 * SR):int(58 * SR)]
    return xloop(np.stack([a + 0.3 * b, b + 0.3 * a], 1), 25)


AMB = {'wind': (amb_wind, -24, 'tw:wind'), 'birds': (amb_birds, -24, 'tw:birds_dawn + tw:bird_forest'),
       'crickets': (amb_crickets, -26, 'tw:crickets'), 'rain': (amb_rain, -24, 'wm:5/55/Garden_rainfall.ogg')}


def build_amb(name):
    fn, target, _ = AMB[name]
    x = fn()
    x = x * amp(target - lufs(x))
    n = len(x)
    x = limit(np.concatenate([x[-SR:], x, x[:SR]]))[SR:SR + n]  # wrap-aware limiting
    pre = int(0.5 * SR)  # loop region sits inside wrapped padding on both sides
    out = np.concatenate([x[-pre:], x, x[:int(POSTROLL * SR)]])
    save(out, f'{OUT}/amb/{name}.mp3', 96)
    print(f'amb {name:9} len={n/SR:.1f}s lufs={lufs(x):.1f}')
    return name, [round(pre / SR, 5), round((pre + n) / SR, 5)]


# ---------------------------------------------------------------- driver
def write_table(tag, table):
    p = os.path.join(ROOT, 'src/audio.js')
    if not os.path.exists(p):
        print(f'// {tag}: {json.dumps(table)}'); return
    s = open(p).read()
    body = '{\n' + ''.join(f'  {k}: [{v[0]}, {v[1]}],\n' for k, v in table.items()) + '}'
    s2, n = re.subn(rf'(/\*@{tag}\*/).*?(/\*@end\*/)', lambda m: m.group(1) + body + m.group(2), s, flags=re.S)
    if n: open(p, 'w').write(s2)
    else: print(f'// {tag}: {json.dumps(table)}')


def check():
    files = sorted(os.path.join(d, f) for d, _, fs in os.walk(OUT) for f in fs if f.endswith('.mp3'))

    def one_(f):
        r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration:stream=codec_name', '-of', 'json', f],
                           capture_output=True, text=True)
        j = json.loads(r.stdout or '{}')
        v = subprocess.run(['ffmpeg', '-v', 'info', '-i', f, '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr
        mean = re.search(r'mean_volume: (-?[\d.]+)', v); peak = re.search(r'max_volume: (-?[\d.]+)', v)
        ok = r.returncode == 0 and j.get('streams') and mean and float(mean.group(1)) > -55 and float(peak.group(1)) > -30
        return f, bool(ok), float(j.get('format', {}).get('duration', 0)), mean and mean.group(1), peak and peak.group(1)

    with cf.ThreadPoolExecutor(8) as ex:
        res = list(ex.map(one_, files))
    bad = [r for r in res if not r[1]]
    for r in res:
        print(f'{"ok " if r[1] else "BAD"} {os.path.relpath(r[0], OUT):24} {r[2]:7.2f}s mean {r[3]} dB peak {r[4]} dB')
    total = sum(os.path.getsize(f) for f in files)
    print(f'{len(files)} files, {total/1e6:.2f} MB, {len(bad)} bad')
    return 1 if bad or not files or total > 20e6 else 0


def main():
    args = sys.argv[1:]
    if '--check' in args: sys.exit(check())
    groups = set(args) or {'music', 'cries', 'sfx', 'amb'}
    with cf.ThreadPoolExecutor(6) as ex:
        if 'music' in groups:
            write_table('MUSIC_LOOPS', dict(ex.map(build_music, MUSIC)))
            list(ex.map(build_jingle, JINGLES))
        if 'cries' in groups:
            list(ex.map(build_cry, CRIES)); print(f'cries: {len(CRIES)}')
        if 'sfx' in groups:
            for line in ex.map(build_sfx, sfx_items()): print(line)
        if 'amb' in groups:
            write_table('AMB_LOOPS', dict(ex.map(build_amb, AMB)))
    credits = {f'music/{k}.mp3': v['name'] + ' <' + SRC[v['src'].split(':')[0]][1].format(v['src'].split(':')[1]) + '>'
               for k, v in {**MUSIC, **JINGLES}.items()}
    credits.update({f'sfx/{k}.mp3': v[2] for k, v in sfx_items()})
    credits.update({f'amb/{k}.mp3': v[2] for k, v in AMB.items()})
    credits['cries/*'] = GH + 'PokeAPI/cries/main/cries/pokemon/latest/<dex>.ogg'
    credits['_prefixes'] = {k: v[1] for k, v in SRC.items()}
    credits['_notes'] = 'tw: CC0 Freesound recordings via dgreenheck/tidewater (see its public/audio/CREDITS.md). wm Garden_rainfall.ogg by Lionel Allorge: Wikimedia Commons, Free Art License (https://artlibre.org/licence/lal/en), filtered and looped.'
    os.makedirs(OUT, exist_ok=True)
    json.dump(credits, open(f'{OUT}/sources.json', 'w'), indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main()
