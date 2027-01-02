# Campaign training tables

The checked-in tables cover the 405-species campaign. Normal builds run offline without the full reference.

The generated tables use [PokéAPI data](https://github.com/PokeAPI/pokeapi/tree/acf7a9d3a061c6865648e8dc6ce970ae664962fc/data/v2/csv) and [Pokémon Showdown data](https://github.com/smogon/pokemon-showdown/tree/0ae46abf310d57d412545410bf0211ee610c6442/data). See the two license files in this directory.

Run these checks from the project root after installing dependencies.

~~~
node tools/training-check.mjs
node tools/balance-check.mjs
node tools/progression-check.mjs
~~~

## Adding species

To regenerate the tables, put the [optional reference from PR #7](https://github.com/davidadrianparker/pokemon-legends-skyreach/tree/3715b29/catalog) at catalog/ in the project root. Add a unique key and numeric dex number in src/roster4.json. Specify a form slug when needed. Add graphics and spawn rules separately. The compiler stops if the engine lacks a supported opening move.

Run the following commands after editing the roster. The first command overwrites learnsets.json, training-data.json, experience-data.json, move-odds.json and move-sources.json in src/. Run the checks above again after building.

~~~
node tools/sync-roster.mjs
node tools/sync-roster.mjs --check
npm run build
~~~

To audit possible additions across the National Dex, run these optional checks with the same reference. Keep the generated reports outside the repo.

~~~
node tools/national-check.mjs ../national-audit.json
node tools/expansion-check.cjs ../national-audit.json
node tools/field-guide.mjs ../national-audit.json ../field-guide.html
~~~

The audit checks numerical coverage. It cannot tell whether a species has a working model, habitat or quest.
