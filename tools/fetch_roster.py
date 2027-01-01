# Downloads the first fully animated model for each candidate species.
import json, os, struct, sys, urllib.request, concurrent.futures as cf
CANDS = """mewtwo dragonite greninja umbreon tyranitar gyarados venusaur blastoise scizor gardevoir metagross salamence dialga palkia
giratina=giratina-altered-forme groudon kyogre zoroark hydreigon volcarona dragapult ceruledge mimikyu=mimikyu-disguised-form articuno zapdos moltres
alakazam machamp ninetales aerodactyl espeon heracross houndoom steelix tyranitar feraligatr typhlosion gallade absol aggron luxray weavile froslass
haxorus chandelure krookodile excadrill sylveon aegislash=aegislash-shield-forme noivern goodra talonflame xerneas yveltal zygarde=zygarde-50-forme
decidueye corviknight cinderace baxcalibur kingambit meowscarada skeledirge iron-valiant roaring-moon koraidon miraidon zacian=zacian-crowned-sword
arceus vaporeon jolteon flareon glaceon leafeon samurott delphox rillaboom inteleon quaquaval chesnaught emboar armarouge annihilape tinkaton
gholdengo urshifu=urshifu-single-strike-style eternatus chien-pao great-tusk flutter-mane lycanroc=lycanroc-midnight-form toxtricity=toxtricity-amped-form
tyrantrum skarmory staraptor honchkrow altaria ampharos breloom hawlucha grimmsnarl abomasnow heatran cresselia diancie
hisuian-zoroark hisuian-arcanine alolan-ninetales hisuian-typhlosion kleavor ursaluna sneasler landorus=landorus-therian-forme thundurus=thundurus-therian-forme
raichu pidgeot beedrill rapidash nidoking golem tentacruel kabutops slowbro starmie tauros manectric sharpedo camerupt hippowdon spiritomb mismagius
banette trevenant aurorus scolipede salazzle braviary eelektross glimmora coalossal hatterene dondozo spectrier glastrier chi-yu regieleki
flygon blaziken sceptile swampert infernape empoleon torterra milotic latios latias incineroar kommo-o mamoswine gliscor rhyperior golurk
lugia ho-oh suicune entei raikou reshiram zekrom darkrai kyurem=kyurem-normal-form solgaleo lunala mew primarina golisopod archaludon
ogerpon=ogerpon-teal-mask walking-wake gouging-fire raging-bolt electivire magmortar dusknoir kingdra
zangoose seviper cacturne slaking hariyama donphan forretress avalugg malamar pangoro drampa tsareena toxapex cetitan iron-hands iron-jugulis iron-moth
slither-wing brute-bonnet iron-treads iron-bundle iron-thorns ting-lu wo-chien garganacl clodsire toxicroak glalie torkoal roserade beartic mudsdale
mew zamazenta=zamazenta-crowned-shield calyrex=calyrex-shadow-rider sandaconda palossand magnezone pinsir kangaskhan lurantis tropius mabosstiff cyclizar pawmot kilowattrel""".split()
cat = {}
for l in open('work/x2/cat.txt'):
    g, n = l.split(); cat.setdefault(n, set()).add(g)
D = 'work/x2/raw'; os.makedirs(D, exist_ok=True)
def cdn(g): return 'violet' if g == 'scarlet-violet' else g
def fetch(g, n):
    p = f'{D}/{cdn(g)}.{n}.glb'
    if not os.path.exists(p):
        u = f'https://cdn.nostalgia64.xyz/assets/pokemon-{cdn(g)}/models/{n}/model.glb'
        b = None
        for _ in range(3):
            try:
                b = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=180).read(); break
            except Exception as e:
                if '404' in str(e): return None
        if b is None: return None
        open(p, 'wb').write(b)
    return p
def clips(p):
    with open(p, 'rb') as f:
        h = f.read(20); n = struct.unpack_from('<I', h, 12)[0]; g = json.loads(f.read(n))
    return [a.get('name', '') for a in g.get('animations', [])], bool(g.get('skins'))
def one(c):
    sid, _, slug = c.partition('='); slug = slug or sid
    gs = cat.get(slug, set())
    for g, need in (('scarlet-violet', 25), ('legends-za', 25), ('lets-go-eevee', 15), ('champions', 10)):
        if g not in gs: continue
        p = fetch(g, slug)
        if not p: continue
        a, sk = clips(p)
        if sk and len(a) >= need: return sid, {'src': p, 'game': g, 'slug': slug, 'n': len(a)}
        os.remove(p)
    return sid, None
seen = []; 
for c in CANDS:
    if c.split('=')[0] not in [s.split('=')[0] for s in seen]: seen.append(c)
with cf.ThreadPoolExecutor(10) as ex: res = dict(ex.map(one, seen))
json.dump(res, open('work/x2/roster_src.json', 'w'), indent=0)
ok = [k for k, v in res.items() if v]
print(len(ok), 'ok'); print('missing:', ' '.join(k for k, v in res.items() if not v))
for g in ('legends-za', 'lets-go-eevee', 'champions'): print(g, ' '.join(k for k in ok if res[k]['game'] == g))
