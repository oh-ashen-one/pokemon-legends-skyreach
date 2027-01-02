# Skyreach national reference

These offline tables are independent of the game build. The snapshot contains all 1,025 National Dex species through #1025, 1,351 records including alternate forms, 954 move references, 665,810 version-specific move-learning rows and 2,246 item entries. See [PokéAPI](https://github.com/PokeAPI/pokeapi/tree/acf7a9d3a061c6865648e8dc6ce970ae664962fc/data/v2/csv) and [Showdown](https://github.com/smogon/pokemon-showdown/tree/0ae46abf310d57d412545410bf0211ee610c6442/data) for the pinned sources.

node tools/catalog-check.mjs
node tools/species-items-check.mjs
node tools/national-reference-check.mjs
node tools/guide.mjs item-guide.html
```

Open item-guide.html locally to search the item data. Keep the generated guide outside version control.

## Item reference

Use `speciesItems('pikachu')` from species-items.mjs for the item links. See sources.json for pinned revisions and the two license files for attribution.

Use lookup('metal-coat') from index.mjs for the item, linked rules and wild holders. Use evolutionsFor('scyther') for rules involving that species. Natures are indexed by lowercase name.

- Items are keyed by slug. A Skyreach key indicates an inventory mapping in the local 405-species build. It does not imply every effect is implemented.
- An item can be held, consumed or used for evolution in different games. Use tags combine source flags and text matches. Check the individual rule before implementing it.
- Game lists indicate item text coverage. Evolution groups identify rule context. Neither gives an exhaustive list of supported games.
- Wild holder percentages are conditional on encountering that species in that game. Locations are joined by species and version. Some pairs lack mapped areas. Forage and respawn times refer only to local Skyreach.
- Missing effects and locations remain unknown. Nothing here unlocks items or distributes game assets.
