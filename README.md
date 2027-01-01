# Pokémon Legends: Skyreach

A free, fan-made Pokémon game you play in your web browser. Explore a big open world, catch Pokémon, battle in real time, ride and fly on your Pokémon, and take on giant legendary bosses.

![Flying over the world on Salamence](docs/screenshots/hero.jpg)

> **This is a free, fan-made game built just for fun.** It will never involve money in any way. It will never be sold, and it will never have ads, purchases, or donations. All rights to Pokémon belong to Nintendo, Creatures Inc., GAME FREAK inc., and The Pokémon Company. See the [disclaimer](#disclaimer).

## What's in it

- 115 Pokémon and 176 moves
- Sneaking up on wild Pokémon and throwing Poké Balls to catch them
- Real-time battles in the open world
- 13 Pokémon you can ride on land, on water, or in the air
- Six biomes around the starting valley: snow, volcano, swamp, canyon, coast, and a haunted graveyard
- Six legendary boss fights, plus roaming legendaries, shinies, and side quests
- A day and night cycle, weather, and a Pokédex to fill

| | |
|---|---|
| ![Riding Great Tusk](docs/screenshots/riding.jpg) | ![Surfing on Kyogre](docs/screenshots/kyogre.jpg) |
| ![The volcano](docs/screenshots/volcano.jpg) | ![Auroras over the snow](docs/screenshots/aurora.jpg) |
| ![A battle](docs/screenshots/battle.jpg) | ![Groudon boss fight](docs/screenshots/groudon.jpg) |

**Watch it:** [3-minute expansion showcase](https://github.com/oh-ashen-one/pokemon-legends-skyreach/releases/download/v1.0.0/pokemon-expansion-playthrough.mp4) · [3-minute showcase of the first version](https://github.com/oh-ashen-one/pokemon-legends-skyreach/releases/download/v1.0.0/pokemon-skyreach-playthrough.mp4)

## How to play

You need a computer with a keyboard and mouse. Chrome works best.

```bash
git clone https://github.com/oh-ashen-one/pokemon-legends-skyreach.git
cd pokemon-legends-skyreach
./start.sh
```

Then open http://localhost:8765 if it doesn't open on its own. The game comes prebuilt, so there's nothing else to install.

On Windows, or if `./start.sh` doesn't work, run `python -m http.server 8765` or `npx serve -l 8765` in the folder. Opening `index.html` directly from disk won't load the game.

## Controls

| Key | Action |
|---|---|
| W A S D | Move |
| Mouse | Look around |
| Shift / C / Space | Sprint / sneak / jump or dodge |
| Hold right mouse, then left mouse (or Z, X) | Aim and throw a Poké Ball |
| Q | Send out your partner |
| 1 2 3 4 | Use a move |
| F / R | Lock on / switch Pokémon |
| G / H | Change ball / use a potion |
| E | Ride, heal, or interact |
| V / B | Fly / switch mount |
| Space / C / Shift / E while flying | Climb / descend / boost / land |
| Tab / P / M / J | Menu / Pokédex / map / journal |
| T | Skip ahead in time |
| / | Search inside menus |

<details>
<summary>Jump straight to any part of the game</summary>

Add `?jump=<name>` to the address, for example http://localhost:8765/?jump=groudon. You start there with a level 45 team, a stocked bag, and every mount unlocked. These sessions never touch your save.

- Biomes: `snow`, `volcano`, `swamp`, `canyon`, `coast`, `grave`
- Alpha bosses: `groudon`, `articuno`, `giratina`, `mewtwo`, `zygarde`
- Extras: `fly`, `storm`, `shiny`, `goodra`
- Legendaries: `kyogre`, `dialga`, `palkia`, `xerneas`, `yveltal`, `mew`, `koraidon`, `miraidon`, `zacian`, `moltres`, `chien-pao`
- Any landmark id (`veilFalls`, `oasisFalls`, `lighthouse`, `fossil`, `mine`, `iceCave`, ...) or any species id from `src/roster.json` (`tyranitar`, `gyarados`, ...)

</details>

<details>
<summary>Cinematic demo</summary>

- `?autoplay=1` plays a cinematic demo of the original game on a loop
- `&t=18.5` skips ahead that many seconds
- `&wait=1` waits for a key press, which also turns the sound on
- `&loop=0` plays once
- `&hud=0` hides the HUD

</details>

## How it was made

The game was built by Grok 5 in Grok Build. The first version took about an hour, and an expansion followed the next morning. The code, terrain, sky, water, trees, grass, effects, menus, and gameplay were written for this project. The Pokémon themselves come from the sources credited below. [BUILD_STORY.md](BUILD_STORY.md) tells the whole story.

## Credits

Thanks to everyone whose work made this possible.

### Pokémon

Pokémon and all related characters, models, animations, artwork, music, and sounds were created by and belong to **Nintendo**, **Creatures Inc.**, **GAME FREAK inc.**, and **The Pokémon Company**.

### 3D models

- [Nostalgia64](https://www.nostalgia64.com/): Pokémon models, animations, and props from Pokémon Scarlet and Violet, Pokémon Legends: Z-A, and Pokémon: Let's Go, Pikachu! and Let's Go, Eevee!
- [Meshy](https://www.meshy.ai/): used to generate, rig, and animate the trainer

### Data and artwork

- [PokeAPI/pokeapi](https://github.com/PokeAPI/pokeapi): stats, types, movesets, and Pokédex entries
- [PokeAPI/sprites](https://github.com/PokeAPI/sprites): Pokémon artwork, shiny artwork, icons, and item sprites

### Music and sound

- [ivymroow/pokemon-music-audio](https://github.com/ivymroow/pokemon-music-audio): music from Let's Go, Pikachu! and Let's Go, Eevee!, Brilliant Diamond and Shining Pearl, and Omega Ruby and Alpha Sapphire
- [PokeAPI/cries](https://github.com/PokeAPI/cries): Pokémon cries
- [rh-hideout-chinese/pokemon-engine](https://github.com/rh-hideout-chinese/pokemon-engine): battle and Poké Ball sounds from Pokémon Essentials and move sounds from the Pokémon Reborn sound effects pack (PRSFX)
- [pagefaultgames/pokerogue-assets](https://github.com/pagefaultgames/pokerogue-assets): extra sound effects from PokéRogue
- [Underground-Associates-LLC/Pokemon-RPG](https://github.com/Underground-Associates-LLC/Pokemon-RPG): menu, recall, and mount sounds
- [dgreenheck/tidewater](https://github.com/dgreenheck/tidewater): nature sounds, originally CC0 recordings from Freesound (listed below)
- Rain: ["Garden rainfall"](https://commons.wikimedia.org/wiki/File:Garden_rainfall.ogg) by Lionel Allorge, via Wikimedia Commons, under the [Free Art License](https://artlibre.org/licence/lal/en/). It was trimmed, filtered, and looped, and the edited version (`assets/audio/amb/rain.mp3`) is shared under the same license.

The source of every sound file is listed in [assets/audio/sources.json](assets/audio/sources.json).

<details>
<summary>Freesound recordings (CC0)</summary>

- Wind: [bruno.auzet](https://freesound.org/people/bruno.auzet/sounds/706471/)
- Crickets: [hdfreema](https://freesound.org/people/hdfreema/sounds/333221/)
- Footsteps: [SilentStrikeZ](https://freesound.org/people/SilentStrikeZ/sounds/389625/)
- Splashes: [qubodup](https://freesound.org/people/qubodup/sounds/212143/) (from a recording by blaukreuz), [Nox_Sound](https://freesound.org/people/Nox_Sound/sounds/585744/), [paulprit](https://freesound.org/people/paulprit/sounds/507094/) ([and another](https://freesound.org/people/paulprit/sounds/507093/))
- Birds: [SorenF109](https://freesound.org/people/SorenF109/sounds/678859/), [coalcon](https://freesound.org/people/coalcon/sounds/636071/) ([and another](https://freesound.org/people/coalcon/sounds/636072/)), [dubminister](https://freesound.org/people/dubminister/sounds/214676/)

</details>

### Textures and fonts

- [Poly Haven](https://polyhaven.com/) (CC0): [Forest Ground 01](https://polyhaven.com/a/forrest_ground_01), [Aerial Rocks 02](https://polyhaven.com/a/aerial_rocks_02), [Coast Sand 01](https://polyhaven.com/a/coast_sand_01), [Bark Brown 02](https://polyhaven.com/a/bark_brown_02), and [Snow 02](https://polyhaven.com/a/snow_02) by Rob Tuytel; [Forest Ground 04](https://polyhaven.com/a/forest_ground_04) by Rob Tuytel and Rico Cilliers; [Rock Face 03](https://polyhaven.com/a/rock_face_03) by Dario Barresi and Rico Cilliers
- [fontsource/fontsource](https://github.com/fontsource/fontsource): the [Nunito](https://github.com/googlefonts/nunito), [Lilita One](https://fonts.google.com/specimen/Lilita+One), and [Cinzel](https://github.com/NDISCOVER/Cinzel) fonts (SIL Open Font License)

### Libraries and tools

- [mrdoob/three.js](https://github.com/mrdoob/three.js): 3D rendering
- [evanw/esbuild](https://github.com/evanw/esbuild): bundling
- [zeux/meshoptimizer](https://github.com/zeux/meshoptimizer): model compression
- [donmccurdy/glTF-Transform](https://github.com/donmccurdy/glTF-Transform): model processing
- [lovell/sharp](https://github.com/lovell/sharp): image processing
- [microsoft/playwright](https://github.com/microsoft/playwright): automated testing and video capture
- [FFmpeg/FFmpeg](https://github.com/FFmpeg/FFmpeg), [numpy/numpy](https://github.com/numpy/numpy), and [scipy/scipy](https://github.com/scipy/scipy): audio and video processing
- [majidmanzarpour/threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills): guidance on graphics and effects

If you made something used here and weren't credited, or you'd like it removed, please open an issue.

## Disclaimer

Pokémon Legends: Skyreach is an unofficial, non-profit fan project made purely for fun. It is free to play and always will be. This project will never involve money: no sales, no ads, no in-game purchases, no sponsorships, and no donations. Please don't sell it or charge anyone for it either.

Pokémon and Pokémon character names are trademarks of Nintendo. © Nintendo, Creatures Inc., GAME FREAK inc. All rights to Pokémon, including its characters, names, models, artwork, music, and sounds, belong to Nintendo, Creatures Inc., GAME FREAK inc., and The Pokémon Company. This project is not affiliated with, sponsored by, or endorsed by any of them.

If you enjoy this, please support the official Pokémon games.

## License

The original code written for this project is available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md), so you're free to use, change, and share it for non-commercial purposes. That license does not cover any Pokémon content. Bundled libraries and fonts keep their own licenses, listed in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

## Development

```bash
npm install
npm run build   # rebuilds assets/game.js from src/
npm test        # runs the map check and the browser test suites
npm run bench   # measures frame rate at 1920x1080
```

- Edit menu styles in `src/ui.src.css`. The build turns it into `src/ui.css`.
- Tests need Google Chrome. Set `CHROME_PATH` if it's installed somewhere unusual.
- Run one suite with `node tools/shoot.mjs tools/scen/x2play.mjs out`. The others are `play`, `flow`, `bossrun`, `x2ui`, `x2jump`, `x2roster`, `x2tour`, and `demo`.
- The asset scripts in `tools/` (`build_*`, `fetch_*`, `meshy*`, `gen_roster.mjs`) are kept for reference. Most of them expect raw downloads in a `work/` folder that isn't included. The finished assets are in `assets/`.
- `videos/` holds the scripts that recorded the showcase videos. They need ffmpeg. Run `sh videos/expansion/scripts/capture/build.sh` to render one again.
