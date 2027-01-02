# Pokémon Legends: Skyreach

> [!IMPORTANT]
> **Build officially given up by creator.**
>
> I am no longer developing or maintaining this project. It stays up as is, with no further updates, fixes, or support from me, and I won't be reviewing or merging pull requests.
>
> If you want to build on it, you're welcome to fork it and carry on in your own repository. You can freely use, change, and share the original code written for this project for non-commercial purposes under the [PolyForm Noncommercial License](LICENSE.md).
>
> Please be careful with the legal side. That permission covers only my original code. I don't own Pokémon or any of the third-party assets here, and I can't give anyone rights to them. All rights to Pokémon belong to Nintendo, Creatures Inc., GAME FREAK inc., and The Pokémon Company. Keep anything you build free and non-commercial, with no sales, ads, in-game purchases, sponsorships, or donations. Keep the credits and disclaimers, don't present your version as official, and respect any request from the rights holders. You are responsible for what you build and share. See the [Disclaimer](#disclaimer) and [Credits](#credits).

A free, fan-made Pokémon adventure you play in your web browser. Follow a nine-chapter story and a three-chapter postgame across a big open world, catch and evolve Pokémon, battle trainers in real time, ride and fly on your Pokémon, and take on giant legendary bosses.

![Flying over the world on Salamence](docs/screenshots/hero.jpg)

> **This is a free, fan-made game built just for fun.** It will never involve money in any way. It will never be sold, and it will never have ads, purchases, or donations. All rights to Pokémon belong to Nintendo, Creatures Inc., GAME FREAK inc., and The Pokémon Company. See the [disclaimer](#disclaimer).

## What's in it

- A nine-chapter story with a rival, a professor, a finale, and free roam afterward
- The Order of the Falling Star, a cult with six commanders and seven hideouts to raid. Every guardian chapter has its own set piece: a chase, stealth, an escort, a defense, an avalanche escape, a timed rush, and a gauntlet
- Six choices that change dialogue and allies and lead to one of three endings
- Online co-op for up to four trainers, who explore together and join each other's battles, raids, invasions, and boss fights
- 29 starters to choose from
- Four difficulty levels and an optional Nuzlocke mode
- A three-chapter postgame built around Lugia, Zamazenta, and Arceus, with double battles alongside Kai
- Seven gym leaders and badges, a four-round championship league, eight multi-part side quests, and twelve legendary hunts
- Legendary raids where four Pokémon fight together, random giant Pokémon invasions, and a rival whose team grows with yours
- 605 Pokémon and 176 moves. Pokémon evolve by level, with stones, or at certain times of day, and learn new moves as they grow. Eevee can become all eight of its evolutions
- Villagers across fourteen settlements, 53 trainers on the trails, shops, and 10 more side quests
- Sneaking up on wild Pokémon and throwing Poké Balls to catch them. Wild Pokémon gather in small groups, and up to three can fight you at once
- Real-time battles with perfect dodges, counterattacks, team-up attacks, and a fighting style for every type
- Thirteen legendary story bosses with their own mechanics, plus roaming legendaries and shinies
- 13 Pokémon you can ride on land, on water, or in the air
- Six biomes around the starting valley, each with its own music: snow, volcano, swamp, canyon, coast, and a haunted graveyard
- A day and night cycle, weather, four seasons, and a Pokédex to fill. Wild Pokémon rotate with the time of day, the weather, the season, and your story progress

| | |
|---|---|
| ![Facing Arceus](docs/screenshots/arceus.jpg) | ![A legendary raid](docs/screenshots/raid.jpg) |
| ![A cult hideout](docs/screenshots/hideout.jpg) | ![The town of Mirrorvale](docs/screenshots/town.jpg) |
| ![A story choice](docs/screenshots/choice.jpg) | ![Lugia](docs/screenshots/lugia.jpg) |

<details>
<summary>Screenshots from earlier versions</summary>


| | |
|---|---|
| ![Talking to Captain Marlow](docs/screenshots/talk.jpg) | ![Charmeleon evolving](docs/screenshots/evolve.jpg) |
| ![A team-up attack](docs/screenshots/teamup.jpg) | ![Groudon floods the arena](docs/screenshots/lava.jpg) |
| ![Sunspire Harbor](docs/screenshots/village.jpg) | ![The final boss](docs/screenshots/eternatus.jpg) |
| ![Riding Great Tusk](docs/screenshots/riding.jpg) | ![Surfing on Kyogre](docs/screenshots/kyogre.jpg) |
| ![The volcano](docs/screenshots/volcano.jpg) | ![Auroras over the snow](docs/screenshots/aurora.jpg) |
| ![A battle](docs/screenshots/battle.jpg) | ![Groudon boss fight](docs/screenshots/groudon.jpg) |

</details>

**Watch it:** [3-minute story showcase](https://github.com/oh-ashen-one/pokemon-legends-skyreach/releases/download/v2.0.0/pokemon-story-playthrough.mp4) · [3-minute expansion showcase](https://github.com/oh-ashen-one/pokemon-legends-skyreach/releases/download/v1.0.0/pokemon-expansion-playthrough.mp4) · [3-minute showcase of the first version](https://github.com/oh-ashen-one/pokemon-legends-skyreach/releases/download/v1.0.0/pokemon-skyreach-playthrough.mp4)

## How to play

Run the game on your own computer and open it in Chrome, Firefox, Safari, or Edge. You can play with a keyboard and mouse or a controller. Progress saves automatically in your browser.

Download or clone the repository, unzip it if needed, and start it:

- **Mac:** double-click `Play (Mac).command`. If macOS blocks it, right-click it and choose Open.
- **Windows:** double-click `Play (Windows).bat`.
- **Linux or any terminal:** run `./start.sh`.

```bash
git clone https://github.com/oh-ashen-one/pokemon-legends-skyreach.git
cd pokemon-legends-skyreach
./start.sh
```

Then open http://localhost:8765 if it doesn't open on its own, and keep the launcher window open while you play. The game comes prebuilt and the launchers use tools your computer already has, so you don't need to install Python or anything else. Opening `index.html` directly from disk won't load the game.

If the game hits an error it can't get past, a recovery screen offers to reload, start in safe mode with lighter graphics, or go back to an earlier save.

## Difficulty and Nuzlocke

Pick a difficulty when you start. You can change it later in Settings. Saves from earlier versions load on Medium with Nuzlocke off.

| | Easy | Medium | Hard | Extremely Hard |
|---|---|---|---|---|
| Enemy damage | −30% | Normal | +20% (bosses +35%) | +25% (bosses +40%) |
| Enemy toughness | −20% | Normal | +10% | +12% |
| Trainer levels | −3 | Normal | +1 | +2 |
| Trainer team size | −1 | Normal | +1 | +2 |
| Healing items per fight | Unlimited | Unlimited | 6 | 5 |
| Perfect dodge window | 0.7s | 0.5s | 0.4s | 0.32s |

On Hard and Extremely Hard, trainers switch more cleverly and use potions, and bosses chain attacks faster. A fight you keep losing eases a little after each loss. Extremely Hard also caps your level in each chapter.

**Nuzlocke mode** works with any difficulty. Fainted Pokémon are gone for good, Revives are removed, and you can catch only the first Pokémon you meet in each of 38 named areas. The Journal keeps a memorial, and losing your whole team ends the run. Optional rules skip duplicates, allow bonus shiny catches, and let you nickname every Pokémon. Story objectives that require catching are replaced.

## Wild battles and seasons

- A wild Pokémon keeps the damage you dealt when you run away or lose, so you can come back and finish the fight.
- In battle, a prompt always shows the throw key and your catch chance, or why the target can't be caught.
- Nearby wild Pokémon may join a fight. Press F (R3 on a controller) to switch targets. Area and strike moves hit other members of the group. Each extra foe adds 20% experience, and winning pays bonus money and Poké Balls. Nobody joins during your first few battles, at most two attack early on, and three only once your team is around level 28.
- Spring, summer, autumn, and winter each last half an in-game day, about 12 minutes. Every family favors one season and shows up far more often then. The current season appears in the HUD and the Pokédex, where you can also filter by season.

## Co-op

Choose **Co-op** on the title screen or in the pause menu to quick match, host a room, or join a friend with a six-character code. Up to four trainers share one world.

- You see each other's trainers, names, mounts, and partners, and everyone shares the host's time of day, weather, and season.
- Walk up to a friend's wild battle, raid, giant invasion, or boss fight and press E to join, or join from anywhere through the co-op menu. Everyone who helps earns their own rewards and their own catch. After a shared wild victory, each helper gets a dazed Pokémon to catch.
- Each player keeps their own save, team, and story progress. Foes scale toward your own level, and you can visit friends in regions you haven't unlocked yet.
- Press Y (hold View on a controller) for emotes, pings, and regrouping. You can also travel to a friend from the map.
- If the host leaves, another player takes over. A dropped connection retries on its own.

Online co-op uses patch.gg's multiplayer rooms. In a local build, co-op works between tabs of the same browser.

## Graphics

Open **Graphics** on the title screen or **Advanced Graphics** in Settings. Choose Low, Low+, Medium, Medium+, or High, or adjust render scale, dynamic resolution and its target frame rate, frame cap, shadows, anti-aliasing, foliage, view distance, water reflections, light rays, ambient occlusion, bloom, particles, and how many Pokémon and people are visible. Changing one option switches to Custom. Changes apply immediately and are saved on your device. An optional overlay shows frame rate and frame time.

## Controls

| Action | Keyboard and mouse | Controller |
|---|---|---|
| Move / look | W A S D / mouse | Left stick / right stick |
| Talk, interact, ride | E | A |
| Advance dialogue | Enter or E | A |
| Sprint / sneak / jump | Shift / C / Space | L3 / X / B |
| Throw a Poké Ball (missed balls come back) | X | RT |
| Aim | Hold right mouse, or Z to toggle | Hold LT |
| Send out your partner | Q | RB |
| Change ball | G | LB (D-pad up in battle) |
| Use a move | 1 2 3 4 | X Y B A |
| Dodge with your Pokémon (at the last instant to counter) | Space | RB |
| Roll away as the trainer | N | L3 |
| Team-up attack | K | LB |
| Lock on or switch target / switch Pokémon / potion (4s cooldown in battle) | F / R / H | R3 / D-pad right / D-pad left |
| Run away | Q | D-pad down |
| Fly / switch mount | V / B | Y / D-pad down |
| Climb / descend / boost / land | Space / C / Shift / E | A / LT / RT / B |
| Menu / map | Tab / M | Menu / View |
| Pokédex / journal | P / J | Through the menu |
| Skip ahead in time | T | D-pad up |
| Stop an evolution | B | B |
| Co-op emotes, pings, regroup | Y | Hold View |
| Search or filter in menus | / | Y |

Left click only captures the mouse and selects things in menus. To change keys or controller buttons, open the Controls tab in the menu and choose **Rebind keys**.

<details>
<summary>Jump straight to any part of the game</summary>

Add `?jump=<name>` to the address, for example http://localhost:8765/?jump=evolve. You start there with a ready team, a stocked bag, and every mount and region unlocked. These sessions never touch your save.

- Newest content: `pack`, `catch`, `seasons`, `spring`, `summer`, `autumn`, `winter`, `controls`, `rebind`, `coop`, `coop-host`, `coop-quick`, `graphics`, `roster6`, `dex6`, `raid6`, `ho-oh`, `kyurem`, `jirachi`, `marshadow`, `suicune`, `entei`, `raikou`, `latias`, `latios`, `victini`, or any species id from `src/roster6.json` (`blaziken`, `milotic`, ...). Add `&season=winter` to start in a chosen season
- Expanded story: `starters`, `cult`, `choice`, `hideout`, `doubles`, `solon`, `fate`, `ending`, `ending-warden`, `ending-crown`
- Set pieces: `chase`, `stealth`, `escort`, `defend`, `avalanche`, `vents`, `gauntlet`, `race`
- Postgame: `saga`, `thundurus`, `lugia`, `heatran`, `zamazenta`, `cresselia`, `arceus`
- Side content: `gym`, `gym-erika`, `gym-misty`, `gym-mina`, `gym-brock`, `gym-surge`, `gym-lorelei`, `gym-blaine`, `league`, `raid`, `invasion`, `hunt`, `tale`, `town`, `thornwick`

The links below keep the earlier campaign as it was. Add `&x4=1` to open them in the expanded world.

- Story: `story`, `evolve`, `eevee`, `village`, `shop`, `trainer`, `rival`, `cores`, `rampage`, `teamup`, `awaken`, `eternatus`, `finale`, `postgame`
- Bosses with their story mechanics: `zygarde-story`, `mewtwo-story`, `giratina-story`, `articuno-story`, `groudon-story`, `rayquaza-story`

The classic free-roam links still work and use the original combat:

- Biomes: `snow`, `volcano`, `swamp`, `canyon`, `coast`, `grave`
- Alpha bosses: `groudon`, `articuno`, `giratina`, `mewtwo`, `zygarde`
- Extras: `fly`, `storm`, `shiny`, `goodra`
- Legendaries: `kyogre`, `dialga`, `palkia`, `xerneas`, `yveltal`, `mew`, `koraidon`, `miraidon`, `zacian`, `moltres`, `chien-pao`
- Any landmark id (`veilFalls`, `oasisFalls`, `lighthouse`, `fossil`, `mine`, `iceCave`, ...) or any species id from `src/roster.json` or `src/roster3.json` (`tyranitar`, `charmeleon`, ...)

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

The game was built by Grok 5 in Grok Build. The first version took about an hour. An expansion followed the next morning, and the story campaign came that afternoon, followed by the expansion with difficulty levels, Nuzlocke mode, and 250 more Pokémon, and then co-op, seasons, and 200 more. The code, terrain, sky, water, trees, grass, effects, menus, and gameplay were written for this project. The Pokémon themselves come from the sources credited below. [BUILD_STORY.md](BUILD_STORY.md) tells the whole story.

## Credits

Thanks to everyone whose work made this possible.

### Pokémon

Pokémon and all related characters, models, animations, artwork, music, and sounds were created by and belong to **Nintendo**, **Creatures Inc.**, **GAME FREAK inc.**, and **The Pokémon Company**.

### 3D models

- [Nostalgia64](https://www.nostalgia64.com/): Pokémon models, animations, and props from Pokémon Scarlet and Violet, Pokémon Legends: Z-A, and Pokémon: Let's Go, Pikachu! and Let's Go, Eevee!, including the 40 species added for the story campaign and 249 of the 250 added later
- [rovenmelloul/Pokemon](https://github.com/rovenmelloul/Pokemon): 142 Pokémon Sword and Shield models and animations added with co-op, matched to species with the table in [Gonzalooo/Scarlet-and-Violet-Randomizer](https://github.com/Gonzalooo/Scarlet-and-Violet-Randomizer). Another 57 came from Nostalgia64, and Archaludon from [Pokemon-3D-api/assets](https://github.com/Pokemon-3D-api/assets)
- ["Lugia (Official)"](https://sketchfab.com/3d-models/lugia-official-95fcd59551404286925dd9d05fd3b9d5) by [Mariokart07](https://sketchfab.com/Mariokart07), via [Pokemon-3D-api/assets](https://github.com/Pokemon-3D-api/assets), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The model was simplified, compressed, and its animations were trimmed
- [Nostalgia64](https://www.nostalgia64.com/): 32 more character models from the same games for the cult, gym leaders, and League (listed in `src/npcs4.json`). Some were recolored
- [Nostalgia64](https://www.nostalgia64.com/): the 26 villager and trainer models and their animations from Pokémon: Let's Go, Pikachu! and Let's Go, Eevee! (listed in `src/npcs.json`). Dialogue portraits were rendered from those models
- [Meshy](https://www.meshy.ai/): used to generate, rig, and animate the trainer

### Data and artwork

- [PokeAPI/pokeapi](https://github.com/PokeAPI/pokeapi): stats, types, level-up learnsets, evolution chains, and Pokédex entries
- [PokeAPI/sprites](https://github.com/PokeAPI/sprites): Pokémon artwork, shiny artwork, icons, and item sprites, including evolution stones, berries, and treasures

### Music and sound

- [ivymroow/pokemon-music-audio](https://github.com/ivymroow/pokemon-music-audio): music from Let's Go, Pikachu! and Let's Go, Eevee!, Brilliant Diamond and Shining Pearl, Omega Ruby and Alpha Sapphire, Legends: Arceus, Sword and Shield, Legends: Z-A, Scarlet and Violet, X and Y, Sun and Moon, New Pokémon Snap, and Pokémon Masters EX
- [PokeAPI/cries](https://github.com/PokeAPI/cries): Pokémon cries
- [rh-hideout-chinese/pokemon-engine](https://github.com/rh-hideout-chinese/pokemon-engine): battle and Poké Ball sounds from Pokémon Essentials and move sounds from the Pokémon Reborn sound effects pack (PRSFX)
- [pagefaultgames/pokerogue-assets](https://github.com/pagefaultgames/pokerogue-assets): extra sound effects from PokéRogue
- [Underground-Associates-LLC/Pokemon-RPG](https://github.com/Underground-Associates-LLC/Pokemon-RPG): menu, recall, and mount sounds
- [dgreenheck/tidewater](https://github.com/dgreenheck/tidewater): nature sounds, originally CC0 recordings from Freesound (listed below)
- Rain: ["Garden rainfall"](https://commons.wikimedia.org/wiki/File:Garden_rainfall.ogg) by Lionel Allorge, via Wikimedia Commons, under the [Free Art License](https://artlibre.org/licence/lal/en/). It was trimmed, filtered, and looped, and the edited version (`assets/audio/amb/rain.mp3`) is shared under the same license.

The source of every sound file is listed in [assets/audio/sources.json](assets/audio/sources.json), and the newer soundtrack in [src/music4.json](src/music4.json).

<details>
<summary>Current soundtrack</summary>

- Title: Route 10 (Unova) (Pokémon Masters EX, from Black/White)
- Exploring: Wild Area (North) (Pokémon Sword/Shield)
- Night: Night (Pokémon Legends: Arceus)
- Wild battles: Battle! (Wild Pokémon) (Pokémon Legends: Arceus)
- Boss battles: Battle! (Rogue Mega Rayquaza) (Pokémon Legends: Z-A)
- Frostfang Heights: Crown Tundra (Pokémon Sword/Shield)
- Cinder Wastes: Fireflow Volcano (New Pokémon Snap)
- Mirefen Marsh: Slumbering Weald (Pokémon Sword/Shield)
- Redrock Canyon: East Province (Area Three) (Pokémon Scarlet/Violet)
- Sunspire Coast: Surf (Pokémon X/Y)
- Gloomhollow: Mt. Pyre (Pokémon Omega Ruby/Alpha Sapphire)
- Villages: Jubilife Village (Pokémon Legends: Arceus)
- Trainer battles: Battle! (People of Hisui) (Pokémon Legends: Arceus)
- Rival battles: Decisive Battle! (Hop) (Pokémon Sword/Shield)
- Alpha bosses: Battle! (Noble Pokémon) (Pokémon Legends: Arceus)
- Credits: Staff Credits (New Pokémon Snap)
- Cult hideouts: Volo's Goal (Pokémon Legends: Arceus)
- Cult grunts: Battle! (Team Aqua/Team Magma) (Pokémon Omega Ruby/Alpha Sapphire)
- Cult commanders: Battle! (Rose) (Pokémon Sword/Shield)
- Gym leaders: Battle! (People of Hisui 2) (Pokémon Legends: Arceus)
- Champion: Battle! (Battle Tree Boss / Red) (Pokémon Sun/Moon)
- Set pieces: Infiltration (Pokémon Sun/Moon)
- Raids: Battle! (Dynamax Adventure) (Pokémon Sword/Shield)
- Legendary encounters: Battle! (Dialga/Palkia) (Pokémon Legends: Arceus)
- Final boss: Battle! (Eternatus) (Pokémon Sword/Shield)

</details>

<details>
<summary>Earlier music from the story campaign</summary>

- Frostfang Heights: Route 216 (Day) (Pokémon Brilliant Diamond/Shining Pearl)
- Cinder Wastes: Mt. Chimney (Pokémon Omega Ruby/Alpha Sapphire)
- Mirefen Marsh: Great Marsh (Pokémon Brilliant Diamond/Shining Pearl)
- Redrock Canyon: Route 111 (Pokémon Omega Ruby/Alpha Sapphire)
- Sunspire Coast: Dewford Town (Pokémon Omega Ruby/Alpha Sapphire)
- Gloomhollow: Pokémon Tower (Pokémon: Let's Go, Pikachu!/Eevee!)
- Villages: Pallet Town Theme (Pokémon: Let's Go, Pikachu!/Eevee!)
- Trainer battles: Battle! (Trainer Battle) (Pokémon: Let's Go, Pikachu!/Eevee!)
- Rival battles: Battle! (Rival) (Pokémon Brilliant Diamond/Shining Pearl)
- Alpha bosses: Battle! (Alpha Pokémon) (Pokémon Legends: Arceus)
- Final boss: Battle! (Eternatus) (Pokémon Sword/Shield)
- Evolution: Evolution (Pokémon: Let's Go, Pikachu!/Eevee!)
- Credits: Staff Credits (Pokémon Sword/Shield)
- Evolution complete: Congratulations! Your Pokémon Evolved! (Pokémon: Let's Go, Pikachu!/Eevee!)
- Key item: Obtained a Key Item! (Pokémon: Let's Go, Pikachu!/Eevee!)
- Trainer defeated: Victory! (Trainer Battle) (Pokémon: Let's Go, Pikachu!/Eevee!)

</details>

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
- [ambientCG](https://ambientcg.com/) and [Poly Haven](https://polyhaven.com/) (CC0): [Grass004](https://ambientcg.com/view?id=Grass004), [Ground037](https://ambientcg.com/view?id=Ground037), [withered_grass](https://polyhaven.com/a/withered_grass), [forest_leaves_04](https://polyhaven.com/a/forest_leaves_04), [Moss002](https://ambientcg.com/view?id=Moss002), [Ground103](https://ambientcg.com/view?id=Ground103), [Ground048](https://ambientcg.com/view?id=Ground048), [ganges_river_pebbles](https://polyhaven.com/a/ganges_river_pebbles), [Ground097](https://ambientcg.com/view?id=Ground097), [brown_mud_02](https://polyhaven.com/a/brown_mud_02), [burned_ground_01](https://polyhaven.com/a/burned_ground_01), [dry_ground_rocks](https://polyhaven.com/a/dry_ground_rocks), [Ground054](https://ambientcg.com/view?id=Ground054), [Snow006](https://ambientcg.com/view?id=Snow006)
- [fontsource/fontsource](https://github.com/fontsource/fontsource): the [Nunito](https://github.com/googlefonts/nunito), [Lilita One](https://fonts.google.com/specimen/Lilita+One), and [Cinzel](https://github.com/NDISCOVER/Cinzel) fonts (SIL Open Font License)

### Libraries and tools

- [mrdoob/three.js](https://github.com/mrdoob/three.js): 3D rendering
- [evanw/esbuild](https://github.com/evanw/esbuild): bundling
- [zeux/meshoptimizer](https://github.com/zeux/meshoptimizer): model compression
- [donmccurdy/glTF-Transform](https://github.com/donmccurdy/glTF-Transform): model processing
- [lovell/sharp](https://github.com/lovell/sharp): image processing
- [microsoft/playwright](https://github.com/microsoft/playwright): automated testing in Chromium, Firefox, and WebKit, and video capture
- [FFmpeg/FFmpeg](https://github.com/FFmpeg/FFmpeg), [numpy/numpy](https://github.com/numpy/numpy), and [scipy/scipy](https://github.com/scipy/scipy): audio and video processing
- [majidmanzarpour/threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills): guidance on graphics and effects

If you made something used here and weren't credited, or you'd like it removed, please open an issue.

## Disclaimer

Pokémon Legends: Skyreach is an unofficial, non-profit fan project made purely for fun. It is free to play and always will be. This project will never involve money: no sales, no ads, no in-game purchases, no sponsorships, and no donations. The money used in the game's shops is fictional and can't be bought or cashed out. Please don't sell it or charge anyone for it either.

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
node tools/x3_playthrough.mjs   # three bots play the whole story
Q='&x4=1&diff=hard' CFG='{"post":true}' OUT=out node tools/x3_playthrough.mjs   # the expanded game (diff=easy|medium|hard|extreme, or &nuz=1)
node tools/x4_pieces.mjs        # a bot plays every set piece and new boss
node tools/x4_side.mjs          # a bot plays the gyms, League, raids, and invasions
node tools/x4_bench.mjs         # frame rate in the expanded world
node tools/x6g_bench.mjs after  # 1% lows and frame spikes on Medium
node tools/x6_coop.mjs          # two clients play co-op (COOP_URL=http://localhost:5173 to use `pch dev`)
node tools/x3_quality.mjs       # compares the graphics presets
node tools/x3_browsers.mjs      # checks Chromium, Firefox, and WebKit
```

- Edit menu styles in `src/ui.src.css`. The build turns it into `src/ui.css`.
- Tests need Google Chrome. Set `CHROME_PATH` if it's installed somewhere unusual.
- Run one suite with `node tools/shoot.mjs tools/scen/x2play.mjs out`. The others are `play`, `flow`, `bossrun`, `x2ui`, `x2jump`, `x2roster`, `x2tour`, `demo`, `x3evo`, `x3world`, `x3combat`, `x3story`, `x3pad`, `x3jump`, `x4diff`, `x4nuz`, `x4fix`, `x4fix2`, `x4roster`, `x4story`, `x4post`, `x4world`, `x4jump`, `x6battle`, `x6input`, `x6roster`, and `x6gfx`.
- Group fights and seasons live in `src/world6.js` and `src/seasons6.js`, co-op in `src/coop6.js`, `src/coop6fight.js`, and `src/net6.js`, and graphics settings in `src/gfx6.js`.
- The expanded story lives in `src/story4.js` and `src/saga.js`, set pieces in `src/pieces4.js`, towns and raids in `src/world4.js`, and difficulty in `src/difficulty.js`.
- The story lives in `src/story.js`. After moving characters or objectives, run `node tools/x3_spots.mjs` to recompute safe standing spots.
- `?play=1` starts the classic free-roam sandbox used by the older tests. `?play=1&story=1` starts the earlier story directly, and `&x4=1` adds the expansion. `?x4=0` from the title plays without it. `?quality=low` forces a graphics preset.
- The asset scripts in `tools/` (`build_*`, `fetch_*`, `meshy*`, `gen_roster.mjs`, `x3_evo_*`, `x3_npc_*`, `x4_*`, `x4n_*`, `x5_*`, `x6r_*`) are kept for reference. Most of them expect raw downloads in a `work/` folder that isn't included. The finished assets are in `assets/`.
- `videos/` holds the scripts that recorded the showcase videos. They need ffmpeg. Run `sh videos/story/scripts/capture/build.sh` to render the latest one again.
