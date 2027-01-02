"""Fetch pinned public reference data, without media or executable imports."""
import concurrent.futures
import pathlib
import sys
import time
import urllib.request

POKE = 'acf7a9d3a061c6865648e8dc6ce970ae664962fc'
SHOW = '0ae46abf310d57d412545410bf0211ee610c6442'
RAW = 'https://raw.githubusercontent.com/'
TABLES = """items item_categories item_pockets item_flag_map item_flags item_names item_prose
item_game_indices item_flavor_text pokemon_items pokemon_evolution pokemon_species pokemon versions version_groups
locations location_names location_areas encounters encounter_slots encounter_methods encounter_condition_value_map move_meta move_meta_ailments
encounter_condition_values regions machines moves types natures stats evolution_triggers berries pokemon_types pokemon_abilities abilities pokemon_stats pokemon_species_names pokemon_move_methods pokemon_moves""".split()
FILES = {name+'.csv':f'PokeAPI/pokeapi/{POKE}/data/v2/csv/{name}.csv' for name in TABLES}
FILES.update({name:f'smogon/pokemon-showdown/{SHOW}/{path}' for name,path in
              [('learnsets.ts','data/learnsets.ts'),('pokedex.ts','data/pokedex.ts'),('moves.ts','data/moves.ts'),('items.ts','data/items.ts'),('item-text.ts','data/text/items.ts'),('showdown-license.txt','LICENSE')]})
FILES['pokeapi-license.txt'] = f'PokeAPI/pokeapi/{POKE}/LICENSE.md'

def download(root):
    root.mkdir(parents=True, exist_ok=True)
    def get(name):
        path = root/name
        if path.is_file() and path.stat().st_size: return
        for n in range(3):
            try:
                with urllib.request.urlopen(RAW+FILES[name],timeout=60) as req:
                    body=req.read()
                if not body: raise ValueError('Empty file')
                path.write_bytes(body)
                return
            except OSError as exc:
                if n==2: return name+' '+str(exc)
                time.sleep(n+1)
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        errors=list(filter(None,pool.map(get,FILES)))
    if errors: raise RuntimeError(errors)
if __name__=='__main__':
    download(pathlib.Path(sys.argv[1]))
