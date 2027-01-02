# Builds the candidate database and the 200-species selection for the sixth roster expansion.
#   python3 tools/x6r_pick.py catalog   -> work/x6r/swsh.json (Sword/Shield egg archive index)
#   python3 tools/x6r_pick.py           -> work/x6r/{db,fams,next-200}.json
import csv, json, math, os, re, subprocess, sys, collections, urllib.request

os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
W = 'work/x6r'; os.makedirs(W, exist_ok=True)
REPO = 'rovenmelloul/Pokemon'
MAP = 'https://raw.githubusercontent.com/Gonzalooo/Scarlet-and-Violet-Randomizer/HEAD/Randomizer/StartersGifts/pokemon_to_file.txt'  # line N = internal model id of dex N
REG = set('perrserker sirfetchd mr-rime cursola obstagoon runerigus clodsire overqwil sneasler kleavor basculegion'.split())
TARGET = 200


def catalog():
    tree = json.loads(subprocess.check_output(['gh', 'api', f'repos/{REPO}/git/trees/HEAD?recursive=1']))['tree']
    ids = {}
    for i, l in enumerate(urllib.request.urlopen(MAP).read().decode().split()):
        m = re.match(r'pm(\d{4})', l)
        if m and i: ids.setdefault(int(m[1]), i)
    out = {}
    for t in tree:
        m = re.match(r'models/pokemon/(pm(\d{4})_(\d\d)(?:_\d\d)?)/(.+)', t['path'])
        if not m or t['type'] != 'blob': continue
        d, n, f, rest = m[1], int(m[2]), m[3], m[4]
        if f not in ('00', '11') or d.endswith('_31'): continue
        e = out.setdefault(d, {'dex': n if n <= 649 else ids.get(n, 0), 'a': [], 'f': []})
        a = re.match(rf'anims/{d}_(.+)\.egg$', rest)
        if a: e['a'].append(a[1])
        elif rest.startswith('anims/') and rest.endswith('.uvanim'): e.setdefault('uv', []).append(rest[len(d) + 7:-7])
        elif '/' not in rest and rest.endswith('.png') and not re.search(r'rare|_nor\.|_amb\.|_lta\.', rest): e['f'].append(rest)
    json.dump(out, open(f'{W}/swsh.json', 'w'))
    print(len(out), 'models in catalog')


def swsh_ok(a, allow_gen=False):
    s = ' '.join(a)
    need = ['ba10|kw01|fi01', 'fi2[01]', 'ba2[01]', 'ba30'] + ([] if allow_gen else ['ba41'])
    return all(re.search(r, s) for r in need)


# Hand-chosen families, each named by one member. Order within a group is priority.
LEGENDS = 'ho-oh kyurem reshiram zekrom suicune entei raikou celebi jirachi latias latios zeraora victini solgaleo tapu-koko necrozma marshadow'
STARTERS = 'sceptile blaziken swampert incineroar primarina'
FILL = 'munchlax talonflame scolipede aurorus trevenant politoed abomasnow'
LINES = '''golisopod milotic kommo-o flygon whimsicott crobat togekiss alcremie archaludon porygon-z bewear reuniclus kingdra vikavolt
centiskorch ferrothorn farigiraf boltund ribombee dubwool cinccino mudsdale ludicolo xatu golurk mamoswine tangrowth heliolisk ninjask
pelipper archeops florges electivire conkeldurr gourgeist galvantula magmortar rhyperior vanilluxe exeggutor mienshao
dusknoir walrein mandibuzz honchkrow drapion braviary escavalier crawdaunt houndstone camerupt wyrdeer cofagrigus butterfree
hitmontop sawsbuck tentacruel darmanitan sandaconda scovillain dudunsparce gogoat espathra victreebel weezing stoutland vileplume'''
SINGLES = 'buzzwole kartana iron-moth shuckle falinks dracovish eiscue morpeko cramorant emolga togedemaru pachirisu indeedee slither-wing cyclizar drampa miltank dhelmise'
# Left out on purpose: extra babies and one-off branches.
DROP = set('shedinja elekid magby'.split())
GEN_FAINT = {'porygon', 'swinub'}
API3D = {'archaludon': 'regular/1018.glb', 'flygon': 'regular/330.glb', 'torracat': 'regular/726.glb', 'corphish': 'regular/341.glb',
         'okidogi': 'regular/1014.glb', 'munkidori': 'regular/1015.glb', 'gouging-fire': 'regular/1020.glb', 'iron-crown': 'regular/1023.glb'}
AVOID = set('ditto wobbuffet wynaut shedinja pyukumuku smeargle unown sinistea polteageist rolycoly carkol coalossal'.split())
FAV = set('blaziken sceptile swampert infernape empoleon torterra incineroar primarina serperior flygon milotic crobat golisopod gliscor kommo-o ho-oh darkrai jirachi suicune entei raikou reshiram zekrom kyurem latias latios deoxys zeraora solgaleo lunala ogerpon celebi togekiss'.split())


def score(d):
    v = math.log10(d['votes'] / 2500) * 10 if d['votes'] > 2500 else 0
    return v + min(8, math.log2(1 + d['use']) * 2.2) + max(0, (d['bst'] - 420) / 25)


def main():
    D = json.load(open('work/x4/db.json')); P = json.load(open(f'{W}/probe.json')) if os.path.exists(f'{W}/probe.json') else {}
    S = json.load(open(f'{W}/swsh.json'))
    r4 = json.load(open('backup/v4-2027-01-01/src/roster4.json'))
    shape = {r['identifier']: r['shape_id'] for r in csv.DictReader(open('work/x4/pokemon_species.csv'))}
    sw = {}
    for k in sorted(S):
        if S[k]['dex'] and S[k]['dex'] not in sw: sw[S[k]['dex']] = k
    for k, d in D.items():
        d['have'] = d['have'] or k in r4
        d['score'] = round(score(d), 2); d['fish'] = shape[k] == '3'
        ok = list(d.get('ok') or []); urls = {}
        for g in d.get('games', []):
            p = P.get(f"{g}/{d['src']}", {})
            if p.get('n', 0) >= 25:
                if g not in ok: ok.append(g)
                urls[g] = p['u']
        e = sw.get(d['dex'])
        if e and swsh_ok(S[e]['a'], k in GEN_FAINT): d['swsh'] = e; ok.append('sword-shield')
        if k in API3D: d['api3d'] = API3D[k]; ok.append('pokemon-3d-api')
        d['ok'] = ok; d['urls'] = urls
    fams = collections.defaultdict(list)
    for k, d in D.items():
        if k in REG and not d['have']: continue
        fams[d['chain']].append(k)
    depth = lambda m: 0 if not D[m]['pre'] else 1 + depth(D[m]['pre'])
    F = []
    for c, mem in fams.items():
        mem.sort(key=lambda m: (depth(m), D[m]['dex']))
        new = [m for m in mem if not D[m]['have'] and D[m]['ok'] and m not in DROP]
        if not new: continue
        F.append(dict(s=round(max(D[m]['score'] for m in mem), 1), new=new, old=[m for m in mem if D[m]['have']],
                      miss=[m for m in mem if not D[m]['have'] and not D[m]['ok']], leg=any(D[m]['leg'] for m in mem),
                      avoid=any(m in AVOID or D[m]['fish'] for m in new), g=D[mem[0]]['gen']))
    F.sort(key=lambda f: -f['s'])
    by = {m: f for f in F for m in f['new'] + f['old']}
    groups = [('Legendaries and mythicals', LEGENDS), ('New starter lines', STARTERS), ('Completing lines already in the game', FILL), ('New evolution lines', LINES), ('Single-stage favorites', SINGLES)]
    chosen = [(g, by[k]) for g, ks in groups for k in ks.split()]
    n = sum(len(f['new']) for _, f in chosen)
    print({g: sum(len(f['new']) for gg, f in chosen if gg == g) for g, _ in groups}, 'total', n)
    # Trim from the end of the line and single lists, or top up from the ranking, to land on exactly TARGET.
    turn = 0
    while n > TARGET:
        order = ['New evolution lines', 'Single-stage favorites'][::1 if turn % 3 else -1]; turn += 1
        idx = [i for g0 in order for i in reversed(range(len(chosen))) if chosen[i][0] == g0]
        i = next((i for i in idx if len(chosen[i][1]['new']) <= n - TARGET), idx[0])
        n -= len(chosen.pop(i)[1]['new'])
    used = {f['new'][0] for _, f in chosen}
    for f in F:
        if n >= TARGET: break
        if f['new'][0] in used or f['leg'] or f['avoid'] or any(not D[m]['baby'] for m in f['miss']) or len(f['new']) > TARGET - n: continue
        chosen.append(('New evolution lines' if len(f['new']) > 1 else 'Single-stage favorites', f)); n += len(f['new'])
    out = []
    for g, _ in groups:
        for gg, f in chosen:
            if gg != g: continue
            for m in f['new']:
                d = D[m]; s = d['ok'][0]
                out.append(dict(id=m, name=d['name'], dex=d['dex'], types=d['types'], group=g, game=s, slug=d.get('swsh') if s == 'sword-shield' else d.get('api3d') if s == 'pokemon-3d-api' else d['src'], votes=d['votes'], usage=d['use']))
    assert len(out) == TARGET == len({e['id'] for e in out})
    json.dump(D, open(f'{W}/db.json', 'w')); json.dump(F, open(f'{W}/fams.json', 'w')); json.dump(out, open(f'{W}/next-200.json', 'w'), indent=1, ensure_ascii=False)
    print(collections.Counter(e['game'] for e in out))
    print(collections.Counter(t for e in out for t in e['types']).most_common())
    print(sorted(collections.Counter(D[e['id']]['gen'] for e in out).items()))
    print('favorites missing:', ' '.join(sorted(FAV - {e['id'] for e in out})))


if __name__ == '__main__':
    if sys.argv[1:] == ['catalog'] or not os.path.exists(f'{W}/swsh.json'): catalog()
    if sys.argv[1:] != ['catalog']: main()
