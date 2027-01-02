"""Build offline move facts from a pinned Showdown data file.

python tools/build_move_reference.py CACHE/moves.ts catalog/moves.json
Fetches only that text file if absent. Never evaluates TypeScript or copies code.
The companion showdown-license.txt in the catalog covers this reference.
"""
import hashlib
import json
from pathlib import Path
import re
import sys
import urllib.request
from collections import Counter

SHOW = "0ae46abf310d57d412545410bf0211ee610c6442"
SOURCE = f"https://raw.githubusercontent.com/smogon/pokemon-showdown/{SHOW}/data/moves.ts"
DIGEST = "36f73047ad72c4faed866cd5ea86f9faf780c515f45ca97510ede06248689204"
BLOCK = re.compile(r'^\t"?(\w+)"?: \{\n(.*?)^\t\},', re.M | re.S)
METHOD = re.compile(r'^(\t{2,})\w+\([^\n]*\) \{\n.*?^\1\},', re.M | re.S)
# Literal data fields, including secondary effects, inherently variable powers,
# switching and immunities. Keep the simulator-specific condition hooks out.
FIELDS = set("""num name type category target priority pp accuracy basePower flags
isNonstandard isZ isMax maxMove zMove critRatio willCrit multihit multiaccuracy
drain recoil heal damage ohko boosts status volatileStatus self selfBoost
sideCondition slotCondition pseudoWeather selfSwitch forceSwitch selfdestruct
weather terrain overrideOffensiveStat overrideDefensiveStat overrideOffensivePokemon
ignoreDefensive ignoreEvasion ignoreAbility ignoreImmunity thawsTarget
breaksProtect noPPBoosts sleepUsable hasCrashDamage tracksTarget stealsBoosts
struggleRecoil mindBlownRecoil chloroblastRecoil stallingMove callsMove
smartTarget placeholderFor tags""".split())


def parse_block(key, block):
    # Methods end at the matching indentation in this exact snapshot.
    # json.loads rejects any unrecognized expressions left behind.
    literals, hooks = METHOD.subn("", block)
    literals, noops = re.subn(r'\bonRestart: \(\) => null,?', '', literals)
    hooks += noops
    literals = re.sub(r'//[^\n]*', '', literals)
    literals = re.sub(r"'(\w+)'", r'"\1"', literals)
    literals = re.sub(r'(?<![\w"])(\w+): ', r'"\1": ', literals)
    literals = re.sub(r',\s*(?=[}\]])', '', '{' + literals + '}')
    try:
        row = json.loads(literals)
    except ValueError as e:
        raise ValueError(f"{key} has unexpected nonliteral syntax") from e
    obj = {k: v for k, v in row.items() if k in FIELDS}
    if hooks:
        obj['hasScriptedBehavior'] = True
    effects = row.get('secondaries', [row['secondary']] if row.get('secondary') else [])
    # These two move effects select a status uniformly after one chance roll.
    if key in ('direclaw', 'triattack'):
        effects[0]['chooseOneStatus'] = (['psn', 'par', 'slp'] if key == 'direclaw'
                                          else ['brn', 'par', 'frz'])
    for e in effects:
        if set(e) == {'chance'}:
            e['scriptedEffect'] = True
    if effects:
        obj['secondaries'] = effects
    # Base chances only. Null means status, fixed damage, or no ordinary damage.
    stage = obj.get('critRatio', 1)
    obj['baseCritDenominator'] = (None if obj['category'] == 'Status' or 'damage' in obj
                                  or '\n\t\tdamageCallback(' in block or key == 'bide'
                                  or obj.get('ohko') else 1 if obj.get('willCrit')
                                  else {1: 24, 2: 8, 3: 2, 4: 1}[stage])
    for e in effects:
        if 'chance' in e:
            assert 0 <= e['chance'] <= 100, key
    return obj


def main(src, dst):
    if not src.is_file():
        with urllib.request.urlopen(SOURCE, timeout=30) as response:
            data = response.read()
    else:
        data = src.read_bytes()
    data = data.replace(b'\r\n', b'\n')
    if hashlib.sha256(data).hexdigest() != DIGEST:
        raise ValueError("Expected Showdown moves.ts at " + SHOW)
    if not src.is_file():
        src.parent.mkdir(parents=True, exist_ok=True)
        src.write_bytes(data)
    text = data.decode('utf-8')
    rows = {k: parse_block(k, block) for k, block in BLOCK.findall(text)}
    assert len(rows) == text.count('\n\t\tbasePower: ') == 954
    assert rows['flowertrick']['baseCritDenominator'] == 1
    assert rows['razorleaf']['baseCritDenominator'] == 8
    assert rows['thunderbolt']['secondaries'] == [{'chance': 10, 'status': 'par'}]
    assert len(rows['firefang']['secondaries']) == 2
    assert rows['direclaw']['secondaries'][0]['chance'] == 50
    assert rows['glaiverush']['type'] == 'Dragon'
    assert rows['10000000voltthunderbolt']['num'] == 719
    payload = json.dumps(rows, ensure_ascii=False, separators=(',', ':'))
    if any(x in payload for x in ['=>', 'function(', 'this.', '/*', '//', '{return']):
        raise ValueError("unexpected executable content")
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(payload + '\n', encoding='utf8')
    assert json.loads(dst.read_text(encoding='utf8')) == rows
    print(len(rows), Counter(r.get('isNonstandard','unflagged') for r in rows.values()))
    print('by category', Counter(r['category'] for r in rows.values()))
    print('with secondaries', sum('secondaries' in r for r in rows.values()),
          'with scripted behavior', sum('hasScriptedBehavior' in r for r in rows.values()))


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
