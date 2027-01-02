# How Pokémon Legends: Skyreach Was Built

A full account of the build for whoever edits the video. It covers what was made, in what order, how long each part took, why the main decisions went the way they did, where every asset came from, and where to find the screenshots that show each stage.

All paths are relative to the root of this repository. Screenshots mentioned below are kept in `artifacts/`. The `work/` and `backup/` folders held raw downloads and scratch files during development and are not included here.

**Update, January 1, 2027:** the Frontier expansion added six biomes and 100 Pokémon. See [section 11](#11-the-frontier-expansion-january-1-2027). The story campaign followed that afternoon. See [section 12](#12-the-story-campaign-january-1-2027). Difficulty levels, Nuzlocke mode, and 250 more Pokémon came next. See [section 13](#13-difficulty-nuzlocke-and-250-more-pokémon-january-1-2027).

---

## 1. The short version

On the night of December 31, 2026, Grok 5 received one prompt: build a real open-world Pokémon game in the browser, "Pokémon Legends meets a modern 3D action RPG." The target folder was empty.

- **About 12 minutes in**, the first landscape rendered.
- **About 23 minutes in**, the game was playable, with a trainer, a following Pikachu, Poké Ball throws, battles, music, and menus.
- **51 minutes in**, the first complete version was handed over.
- **After 11 more minutes** of polish, the total build time was **1 hour 2 minutes**.
- A separate **3-minute playthrough video** was then scripted and rendered in about 13 minutes.

The result is **Pokémon Legends: Skyreach**: 15 species, 50 distinct moves, real-time combat, stealth catching, two rideable Pokémon, a full menu system, and a three-phase giant Rayquaza boss on a mountain summit. The whole game is about 35 MB.

**Be accurate about what was made and what was sourced.** The code, world, terrain, trees, grass, sky, water, effects, gameplay, interface, and Poké Ball model were written from scratch during the build. The Pokémon models and their animations, the cries, the music, most sound effects, the artwork, and a handful of props are official Pokémon assets downloaded from public fan archives. The trainer was generated with the Meshy AI 3D service.

---

## 2. Quick facts

| | |
|---|---|
| Builder | Grok 5, running in Grok Build |
| Machine | Mac Studio, Apple M3 Ultra |
| Started | Dec 31, 2026, 10:28 PM (UTC-5) |
| First version done | About 11:20 PM (51m 16s) |
| Second pass | 11:28 PM to about 11:39 PM (about 11 minutes) |
| Total tracked build time | 1h 2m 26s |
| Human input during the build | One prompt, then one `/goal resume`. No code, art, or direction was supplied in between. |
| Helpers | Two background subagents: one for audio (about 9 min), one for the interface (about 16 min) |
| Engine | three.js r188, plain JavaScript, bundled with esbuild |
| Source size | About 8,000 dense lines, roughly 620 KB of JavaScript and CSS across 27 files |
| Shipped size | 35 MB |
| Species | 15 (14 wild plus the Rayquaza boss) |
| Moves | 50 unique moves filling 60 move slots |
| World | 1.4 km × 1.4 km of terrain, about 3,900 trees, about 60 wild Pokémon spawn slots |
| Meshy usage | 7 of 15 allowed generations, 161 credits, all spent on the trainer |
| Performance | Demo averaged 60 fps at 720p (low of 51). Roughly 7–13 ms per frame at 1080p. |
| Screenshots kept | Close to 800 taken; the ones mentioned here are in `artifacts/` |

---

## 3. The brief

The prompt asked for:

1. A third-person trainer in a big, beautiful world with plains, forest, lake, mountain, tall grass, day/night, weather, wind-blown grass, fog, and god rays.
2. At least 12 recognizable wild species with their own behavior. Pikachu scurries, Snorlax sleeps, Charizard flies overhead, Magikarp splash, and Gengar appears only at night.
3. Sneaking, aiming, and throwing a Poké Ball in an arc, followed by wobbles, a click, and sparkles. Catch chance had to depend on sneaking and weakening.
4. Real-time battles in the open world, starting with Pikachu, with four moves each, anime effects, dodging, type effectiveness, HP bars, fainting, and switching.
5. A party of six, a Pokédex, Arcanine and Lapras mounts, and a giant glowing Rayquaza or Mewtwo boss.
6. Iconic cries, encounter music, and menus that feel like the real games.
7. Optional use of the Meshy API, capped at 15 generations.
8. A `?autoplay=1` cinematic demo.
9. Self-testing in a headless browser with harsh self-criticism.

The full prompt is in Appendix A.

---

## 4. Timeline at a glance

Times come from file timestamps, Meshy job records, and the goal timer. Boundaries between phases are approximate to within a minute.

| # | Clock | Elapsed | Milestone |
|---|---|---|---|
| 1 | 10:28 | 0:00 | Prompt received, empty folder found |
| 2 | 10:29–10:31 | 0:01–0:03 | The hunt for animated Pokémon models |
| 3 | 10:31–10:33 | 0:03–0:05 | Test harness, model previews, model compression |
| 4 | 10:33–10:34 | 0:05–0:06 | Game data written; audio and UI handed to subagents |
| 5 | 10:34–10:41 | 0:06–0:13 | The world: terrain, sky, water, grass, trees, lighting |
| 6 | 10:42–10:51 | 0:14–0:23 | Effects, creatures, controls, combat, and the first playable build |
| 7 | 10:52–11:02 | 0:24–0:34 | A custom trainer generated with Meshy (in the background) |
| 8 | 10:52–10:56 | 0:24–0:28 | First critique pass and the first boss fight |
| 9 | 10:56–11:01 | 0:28–0:33 | The cinematic demo |
| 10 | 11:03–11:05 | 0:35–0:37 | Automated playtest, rebalancing, the runaway beam bug |
| 11 | 11:05–11:11 | 0:37–0:43 | Restaging the boss fight, god rays, live demo run |
| 12 | 11:12–11:13 | 0:44–0:45 | A bot plays the boss and exposes a balance problem |
| 13 | 11:13–11:20 | 0:45–0:51 | Final bug sweep and first handoff |
| 14 | 11:28–11:39 | 0:51–1:02 | Second pass on mountains, lighting, and animation |
| 15 | 11:46–11:59 | separate | The three-minute playthrough video |

---

## 5. Milestones in detail

A note on the "why" in each section: the build log records actions, code, and results. Where a reason is stated in a code comment or follows directly from a test result, it is given plainly. Where it is an interpretation, it is marked as such.

### Milestone 1: Starting from an empty folder (10:28 PM)

The target folder existed but held nothing.

Before writing anything, the machine was checked for useful material:

- Existing three.js guidance notes on graphics and visual effects, which were consulted for technique.
- Meshy scripts from an earlier project. The pattern of recording each paid job ID before waiting on it was reused, so a rerun could never pay twice.
- A local Game Boy Advance Pokémon decompilation with MIDI music, kept in mind as an audio fallback. It was never needed.
- The API keys for Tripo, Gemini, and ElevenLabs were not available, so none of those services were used.

**Tools installed:** three.js for rendering, esbuild to bundle everything into one file, playwright-core to drive Chrome for testing, and gltf-transform, meshoptimizer, and sharp to shrink models and textures.

### Milestone 2: The hunt for animated Pokémon (10:29–10:31)

This was the first real obstacle. The brief required recognizable Pokémon that scurry, sleep, fly, and fight. That needs rigged models with many animations.

**Why not generate them with Meshy?** The log doesn't spell this out, but the constraints point one way. The cap was 15 generations. Fifteen species plus a trainer would not fit, especially once rigging and animation jobs are counted. Meshy's animation library is also built around humanoids and a few four-legged animals, which would not cover something like Rayquaza or Magikarp.

The search went through several dead ends in about two minutes:

1. **Pokemon-3D-api/assets on GitHub.** 25 candidate models were downloaded. Quality varied and many had no animations. Magikarp had none, and Lapras had no skeleton at all.
2. A script (`tools/probe.py`) read just the header of **1,322 models** in that repository to count their animations without downloading them whole. Very few well-known species had a usable set.
3. **Pokemon-HOME-GLB-Models.** Official-looking models with skeletons, but no animations.
4. About a dozen other GitHub projects were inspected, including fan RPGs and model viewers. They held environments, raw game formats that need conversion, or nothing suitable.
5. A web search for the internal animation names used by Game Freak led to **nostalgia64.com**, a fan archive hosting rigged GLB models extracted from the games.

The Scarlet/Violet Pikachu there had **77 animations**: sleeping, eating, cheering, flinching, fainting, and sustained beam attacks. That settled the choice.

**Filling the gaps.** The Scarlet/Violet versions of Snorlax and Lapras had only four animations each, and the Bulbasaur and Squirtle files were just as small.

- Snorlax and Lapras came from **Let's Go Pikachu/Eevee**, which includes Snorlax's signature sleeping loop and Lapras's actual riding animations.
- Bulbasaur and Squirtle came from **Legends Z-A**.

**The roster.** Mewtwo and Gyarados were downloaded and previewed but left out. Rayquaza became the boss. The log gives no reason for that choice. A plausible reading is that a flying serpent suits a mountaintop arena and a dramatic descent from the sky.

### Milestone 3: Previews and compression (10:31–10:33)

The first tool built was a **test harness** (`tools/harness.mjs`). It starts a local server, launches Chrome invisibly with GPU acceleration and a throwaway profile, collects errors, and always shuts everything down. Every later visual check ran through it.

A preview tool rendered every downloaded model into one contact sheet so they could be inspected at once.

- `artifacts/build/p1.jpg`: all candidate Pokémon and trainers, including the unused Mewtwo and Gyarados. The Scarlet/Violet Snorlax looks noticeably duller than the Let's Go one.
- `artifacts/build/p2.jpg`: about 50 environment props.
- `artifacts/build/p3.jpg`: more trainer candidates.

**The size problem.** The 15 chosen models totaled **125 MB**. Pikachu alone was 12 MB and Charizard 17 MB, mostly animation data. `tools/build_models.mjs` cut that to about **17 MB**:

- Kept only the roughly 20 clips the game uses and renamed them to shared roles such as `idle`, `run`, `attack`, `beam`, `faint`, and `sleep`.
- Removed animation channels that never move, and simplified the rest.
- Stripped forward motion baked into clips, so the game code controls where a Pokémon goes.
- Recompressed textures as WebP and compressed geometry with meshopt.

**First bug.** Each Scarlet/Violet model had differently worded clip names ("Idle (Head Dip)," "Inspect Tail Flame," and so on), but the clips came in the same order. The script found an anchor clip and counted offsets from it. The first attempt was off by one, so Pikachu's hit reaction was mapped to a ranged attack. It was caught in the mapping printout and fixed.

### Milestone 4: Game data and splitting the work (10:33–10:34)

Real stats, types, heights, weights, and Pokédex entries came from **PokeAPI**, along with official artwork and icons. `src/data.js` then defined the type chart, 50 moves, and each species' size, speed, behavior, temperament, habitat, and catch rate. Small Pokémon were scaled up (Pikachu 1.9×, Eevee 2.3×) so they read on screen.

With that shared data in place, two self-contained jobs went to background subagents. Each got a strict interface contract and a fixed set of files it was allowed to touch. That let the world and gameplay be written at the same time without conflicts.

#### Audio subagent (10:33–10:42)

- 77 audio files, about 8 MB.
- Seven official soundtrack pieces, with loop points so each track plays its intro once and then repeats cleanly.
- 15 cries from PokeAPI.
- The first suggested sound-effect source had artifacts, such as an extra burst before the ball-open sound. The subagent switched to cleaner recordings of the same classic sounds.
- Move sounds came from low-quality 12 kHz rips and were cleaned up.
- Only the dodge whoosh is synthesized.
- The engine crossfades music, lowers it under jingles, resumes the overworld theme where it left off, and blends wind, birds, crickets, and rain.

#### Interface subagent (10:34–10:50)

- Built the entire HUD and menu system in plain HTML and CSS, with no framework: title screen, party list, compass, target nameplates, battle HUD, boss bar, Pokédex, bag, map, settings, and victory and defeat screens.
- The brief called for the feel of Legends Arceus, Legends Z-A, and Scarlet/Violet, and specifically warned against looking like a generic web dashboard.
- The main game did not exist yet, so the subagent built its own test page (`work/ui/`) and checked 45 screens at three resolutions. 37 interaction checks passed.
- The official item sprites were only 30 pixels wide and blurred when enlarged, so balls and potions in the menus are drawn as vector art.

### Milestone 5: Building the world (10:34–10:41)

Thirteen ground textures were downloaded from Poly Haven, a free CC0 library, and seven were chosen (`artifacts/build/tex.jpg`). Then the world code was written in about five minutes.

**Terrain (`src/terrain.js`).** A 1.4 km heightfield generated from noise and hand-placed landmarks. Base Camp sits on a hill in the south, looking north across Sunmeadow Plains to the mountain. Whisperwood forest is west, Mirror Lake is east with a small island, and the Ember Foothills lead to a switchback trail up to Skyreach Summit. With this layout the goal is visible from the first second of play. A top-down map is generated from the same data (`artifacts/build/map.jpg`).

**Sky (`src/sky.js`).** Colors and light levels blend across six keyframes tied to the sun's height. Clouds are procedural and self-shadowed. Night brings stars, a moon, and a faint Milky Way. Weather shifts between clear, cloudy, rain, storm, and fog. A full day lasts 16 minutes.

**Rendering (`src/post.js`).** A custom high-dynamic-range pipeline:

1. Render the scene with antialiasing and keep its depth.
2. March 32 steps through the sun's shadow map for each pixel to compute volumetric god rays.
3. Add height fog and drifting ground mist.
4. Draw effects in a second pass so particles fade softly where they meet the ground.
5. Add bloom, filmic tone mapping, and impact effects such as shockwave distortion and a one-frame anime flash.

**Water (`src/water.js`).** Real mirrored reflections, depth-based color, shoreline foam, and ripples.

**Vegetation (`src/foliage.js`).** Tens of thousands of grass blades sway in gusts and bend away from the player. Trees, pines, cherry blossoms, bushes, rocks, and flowers are all generated in code, with simpler versions at a distance. The downloaded tree models were previewed but not used.

**First render, 10:40.** The very first attempt failed because the test page looked for textures in the wrong folder. On the retry the world built in 0.8 seconds with 5,148 trees. Two quick reshaping passes followed: mountains, knolls, and shoreline were reworked, tree count dropped to about 3,400, and the clouds were rewritten twice. `artifacts/build/s_a.jpg` through `artifacts/build/s_f.jpg` are the earliest surviving world shots.

### Milestone 6: From empty world to playable game (10:42–10:51)

Most of the game was written in one nine-minute stretch, file by file, before it was run as a whole.

| File | What it does |
|---|---|
| `models.js` | Loads and animates characters, with rim light, hit flashes, glow, and dissolve |
| `vfx.js` | Effects engine: up to 8,500 particles, 15 effect shaders, lightning ribbons, shockwaves, ground cracks, warning zones |
| `movefx.js` | The recipe for each move, such as Fire Blast's five-pointed star and Draco Meteor's falling rocks |
| `props.js` | Camp, dock, windmill, watchtower, ruins, and the summit arena |
| `ball.js` | A code-built Poké Ball whose lid opens and whose button lights up |
| `creature.js` | Wild behavior and perception |
| `player.js` | Movement, sneaking, dodging, riding |
| `battle.js` | Combat, damage, enemy AI, boss AI |
| `ambient.js` | Rain, pollen, fireflies, petals, birds |
| `game.js` | The glue: input, camera, catching, party, saving, objectives. About 67 KB in one write. |

**How the systems work**

- **Awareness.** Each Pokémon notices the player based on distance, facing, and temperament. Crouching more than halves visibility, and hiding in tall grass cuts it much further. Sprinting makes you easier to spot. Shy species flee, bold ones charge, calm ones watch.
- **Catching.** The throw follows a true ballistic arc. A successful catch always wobbles three times. A failed one wobbles zero to two times depending on how close it came, and uses the classic "Aww! It appeared to be caught!" lines.
- **Damage.** Damage is a percentage of the target's maximum HP, adjusted by stats, level, same-type bonus, and type matchup. This keeps fights a similar length at every level. Type multipliers are softened (a 2× hit becomes 1.6×) so one super-effective move doesn't end a fight, while immunities stay absolute.
- **Enemy attacks** show red warning zones on the ground first, which is what makes dodging fair.
- **Riding.** Wading into deep water automatically calls Lapras.

**First launch, 10:51.** It crashed immediately because the camera had no starting position. One added condition fixed it, and the next run produced the first gameplay screenshots (`artifacts/build/sheet_t1.jpg`).

### Milestone 7: Replacing the trainer (10:52–11:02)

The first playable build used **Arven** from Scarlet/Violet as a stand-in. Eleven characters were downloaded. Arven had 116 animations, including a Poké Ball throw and an attack command. Red had only 14, and a few others had four or fewer.

In the first screenshots Arven's oversized yellow backpack dominates the frame. His set also had no sneak walk, dodge roll, or riding animation. Right after reviewing those screenshots, one more sweep of about 270 available characters was made, and then a custom trainer was ordered from Meshy. This is the only place Meshy was used.

| Step | Time | Credits |
|---|---|---|
| Concept art, three views (Nano Banana Pro through Meshy) | 10:52 | 9 |
| 3D model from front and back views, 30,000 polygons | 10:53–10:55 | 30 |
| Automatic rigging, 1.6 m tall | 10:55 | 5 |
| Animation batch A, 10 clips | 10:55–10:57 | 30 |
| Animation batch B, 10 clips | 10:57–10:59 | 30 |
| Animation batch C, 9 clips | 11:00–11:02 | 27 |
| Animation batch D, 10 clips (second pass) | 11:30–11:32 | 30 |

The concept prompt asked for an original adventurer in a "classic iconic look" with a red and white cap, blue jacket, and green fingerless gloves. The result closely resembles Ash Ketchum, so it is safer to call it an Ash-inspired trainer than an original design.

**Choosing animations.** A tool (`tools/animstrip.mjs`) rendered ten frames of every clip and measured how fast the right hand moved, to find the exact release moment of each throw.

- A baseball pitch from the second batch was chosen over the first "Over Shoulder Throw." The pitch went sideways, so the clip had to be rotated 90 degrees.
- The first idle and combat stance were passed over too. Before paying for more, free preview GIFs of candidate idles and gestures were compared (`artifacts/build/idles.jpg`, `artifacts/build/gest.jpg`).
- Meshy has no riding animation, so the seated pose is built in code by rotating the leg and arm bones.

A small hiccup: the background process watching the first Meshy job died. The job ID had already been saved, so the result was recovered without paying again.

Images: `artifacts/build/concept.jpg`, `artifacts/build/meshy/model_thumb.jpg`, `artifacts/build/stripA.jpg`, `artifacts/build/stripB.jpg`, `artifacts/build/stripC.jpg`, `artifacts/build/stripT.jpg`. The new trainer's first in-game test is `artifacts/build/t3a.jpg`.

### Milestone 8: First critique and first boss fight (10:52–10:56)

While Meshy worked, the game went through rapid rounds of screenshot, critique, and fix.

- **Effects were blown out.** Lightning zigzags were far too wide and lights washed out the scene. Effect brightness was cut by 40% and effect lighting by 65%.
- **The wobbling ball was lost in the grass.** A dedicated close-up camera now cuts to the ball, and the surrounding grass flattens.
- **Lapras sat too low in the water** and was raised.
- **Afternoon haze** was checked at five times of day (`artifacts/build/hz.jpg`) and reduced.

**The first boss test (`artifacts/build/boss.jpg`) looked bad.** The arena was boxed in by dark cliffs, the title card covered Rayquaza, and the boss looked small. The response:

- The main peak was moved back and the terrain around the arena was carved down, turning the summit into a raised table open to the sky.
- Rayquaza grew from 4.2× to 5.2× scale, and its health went from 2,600 to 3,000.
- Floating rocks around the arena were reduced and later removed entirely.
- Warning zones and glowing floor runes were toned down.

### Milestone 9: The cinematic demo (10:56–11:01)

`src/demo.js` drives the real game systems on a fixed timeline with a fixed random seed. It runs about 75 seconds:

| Time | Shot |
|---|---|
| 0:00 | Drone rise over the plains toward the mountain at golden hour |
| 0:05 | Skimming the lake past Lapras and leaping Magikarp |
| 0:10 | Orbiting a flying Charizard |
| 0:14 | Sneaking through tall grass |
| 0:19 | Aiming and a slow-motion throw |
| 0:27 | The catch |
| 0:31 | Galloping on Arcanine |
| 0:34 | Rayquaza descends |
| 0:41 | Boss fight |
| 1:09 | Victory pose |

The first capture is in `artifacts/build/demo_a.jpg` and `artifacts/build/demo_b.jpg`. After it, the sun's path was changed and the sneak scene was restaged.

**Bug: the missing target.** In the next capture (`artifacts/build/demo_c.jpg`) the Charizard meant to be caught wasn't there. Every Charizard spawned airborne by default, so the target was hovering 28 meters up and 60 meters away. A grounded spawn option fixed it. Tree-free clearings were also reserved along the demo's camera paths.

### Milestone 10: Playtesting and the runaway beams (11:03–11:05)

`tools/scen/play.mjs` plays the game with simulated keyboard and mouse input and checks 34 things. On the first run 33 passed. The one failure was the test's own fault: it didn't wait long enough for a breakout.

The numbers exposed two balance problems:

- A full-health Pokémon caught in the open had a **67%** catch chance, which made sneaking pointless. After rebalancing, the same test gives about **34%** in the open and **75%** while hidden.
- Weak moves did too little, so a damage floor was added.

**The runaway beams.** In `artifacts/build/fxc.jpg`, Flamethrower, Solar Beam, and Ice Beam shoot straight through the target and off the screen. One measured beam was 145 meters long. The cause was a one-line mistake: the function computing the beam's endpoint ignored the variable it was supposed to fill, so the endpoint stayed at the center of the world. The spiral wrapped around beams also deformed when stretched and was rebuilt. `artifacts/build/fxe.jpg` shows the fix.

### Milestone 11: Directing the boss fight and chasing god rays (11:05–11:11)

- The boss title card was shrunk and moved to the bottom of the screen.
- The demo fight was put on fixed marks so cameras could be composed reliably.
- With the mountain behind Rayquaza, the fight looked muddy (`artifacts/build/demo_f.jpg`). Eight viewing directions were photographed (`artifacts/build/arena.jpg`), and the whole fight was rotated about 190 degrees so open sky and the valley sit behind the boss (`artifacts/build/demo_g.jpg`).
- The arena pillars were rebuilt in pale stone with gold bands.
- Rayquaza's glow was refined so its yellow markings light up.
- The default camera was lowered to show more horizon.
- God rays were too faint (`artifacts/build/rays.jpg`). A noise pattern aligned with the sunlight now breaks the light into distinct shafts in the forest (`artifacts/build/rays2.jpg`).
- The sneak animation stood too tall, so the legs are bent further in code.

At 11:10 the demo ran start to finish in real time at an average of **59 fps** (`artifacts/build/live_a.jpg`, `artifacts/build/live_b.jpg`).

### Milestone 12: A bot fights Rayquaza (11:12–11:13)

A bot rode the full mountain trail (26 seconds) and fought the boss under normal rules.

| Attempt | Result |
|---|---|
| Original tuning, level 30 | Won in 32 seconds with nobody fainting. Far too easy. |
| Boss hits twice as hard, takes less damage | Lost at both levels. The **trainer's** health ran out while most of the team was still standing. |
| Trainer can no longer be knocked out | Level 16 team lost after 152 seconds. Level 28 team won in 74 seconds with two fainted. |

The fix changed the design. Getting hit now staggers the trainer and chips a little health off the active partner. Because the boss expects a team around level 25, experience gain was sped up, lower-level party members get bonus experience, wild levels partly scale with the team, and an objective tells the player to train first.

### Milestone 13: Final sweep and handoff (11:13–11:20)

Close-ups of every species (`artifacts/build/wild.jpg`) came back with six missing. It turned out to be a flaw in the test camera, and `artifacts/build/wild2.jpg` shows all of them. Reviewing the code at this point turned up real bugs:

- **Every wild attack was announced as "Rayquaza used …"** because the check only asked whether a boss existed anywhere in the world.
- An attack already in flight could knock out a Pokémon inside a Poké Ball.
- Quitting mid-throw could disable throwing for the rest of the session.
- String lights at camp hung through the camera, appearing as a giant orange disc (no screenshot of this survives).
- Pikachu stood directly behind the trainer in battle and was moved to the side.

Other finishing touches: a warmer golden hour chosen from six sun angles (`artifacts/build/sun.jpg`), the HUD hidden during cinematic fight shots, automatic resolution scaling, and a `&wait=1` option that holds the demo until a key is pressed.

A new end-to-end test covered the title screen, music changes, saving and continuing, and firing all 60 move slots.

The handoff was candid that the game looked polished and stylized but fell short of "next-gen," naming terrain, distant mountains, and trainer animation as the weakest areas.

### Milestone 14: The second pass (11:28–11:39)

The user replied `/goal resume`, and those three weak areas became the agenda.

**Mountains.**
- Erosion-style gullies were carved into the high peaks, away from the playable trail.
- Ambient occlusion and ridge-and-valley shading were precomputed for the whole map.
- Long-range mountain shadows are recalculated as the sun moves, in about 5 ms.
- Snow now collects in gullies and on ledges.
- The smooth background ring was replaced by 26 individually shaped distant massifs joined to the edge of the map.

This took several tries, preserved in `artifacts/build/r2/`:

- `artifacts/build/r2/before.jpg`: the starting point.
- `artifacts/build/r2/l1.jpg`: the first attempt, far too spiky and snowy.
- `artifacts/build/r2/l2.jpg`: toned down.
- `artifacts/build/r2/l3.jpg`: an experiment embedding boulders in cliffs. They looked like lumps stuck on the mountain and were removed.

**Lighting and ground.** Screen-space ambient occlusion, ferns on the forest floor, an extra layer of close grass, softer path edges, and fuller distant trees.

**Animation.** The borrowed throw clips were replaced with a hand-keyed overhand throw that works standing, crouching, walking, and riding. Ten more Meshy clips added strafing, backpedaling, a battle stance, an idle look-around, and a two-handed cheer. The trainer now leans into turns, glances at nearby Pokémon, and absorbs landings. Compare `artifacts/build/r2/tr0.jpg` with `artifacts/build/r2/tr1.jpg`.

**Demo camera.** The Charizard flyby clipped the Pokémon out of frame (`artifacts/build/r2/z.jpg`) and became a smooth orbit (`artifacts/build/r2/z2.jpg`).

`artifacts/before-after.jpg` compares the two passes side by side.

### Milestone 15: The playthrough video (11:46–11:59)

File: [pokemon-skyreach-playthrough.mp4](https://github.com/oh-ashen-one/pokemon-legends-skyreach/releases/download/v1.0.0/pokemon-skyreach-playthrough.mp4) (3:07, 1080p, 30 fps, with game audio).

Instead of screen recording, a script plays the game through its normal controls while a virtual clock advances exactly one thirtieth of a second per frame. That keeps motion perfectly smooth and keeps menu animations in sync. Every sound the game triggered, 642 in all, was logged and mixed afterward.

The first draft ran 3:46 and was trimmed. Staging problems fixed along the way included fighters drifting apart, trees blocking the camera, and a stray Gengar ambushing the scripted fight. The final render took about five and a half minutes.

**This footage is staged.** It cuts between areas, adds Pokémon to the team between scenes, and controls catch outcomes and damage. Describe it as a scripted showcase.

---

## 6. Where everything came from

### Pokémon models
Downloaded from `https://cdn.nostalgia64.xyz/assets/<game>/models/<name>/model.glb`, found through nostalgia64.com.

| Source game | Species |
|---|---|
| Scarlet/Violet (`pokemon-violet`) | Pikachu, Charizard, Charmander, Eevee, Arcanine, Lucario, Gengar, Garchomp, Psyduck, Rayquaza, Magikarp |
| Legends Z-A (`pokemon-legends-za`) | Bulbasaur, Squirtle |
| Let's Go Pikachu/Eevee (`pokemon-lets-go-eevee`) | Snorlax, Lapras |

### Props
Eight Scarlet/Violet props from the same archive appear in the world: the Pokémon Center tent, an orange-roofed cottage, a ruined column, two ruined arches, a shrine lantern, a barrel, and a firewood rack. Two picnic props are bundled but never placed.

### Trainer
Generated with the Meshy API. The scripts used are `tools/meshy*.py`.

### Data and 2D art
PokeAPI (`pokeapi.co`) for stats and text. The `PokeAPI/sprites` GitHub repository for official artwork, HOME-style icons, and item sprites.

### Audio
The complete per-file list is in `assets/audio/sources.json`.

| Use | Source |
|---|---|
| Title, wild battle, catch and victory jingles, level up | Let's Go Pikachu/Eevee soundtrack, via GitHub `ivymroow/pokemon-music-audio` |
| Day and night exploration | Route 209 from Brilliant Diamond/Shining Pearl, same repository |
| Boss theme | Battle! (Super-Ancient Pokémon) from Omega Ruby/Alpha Sapphire, same repository |
| Cries | GitHub `PokeAPI/cries` |
| Ball, hit, faint, heal sounds | Pokémon Essentials recordings via `rh-hideout-chinese/pokemon-engine` |
| Move sounds | PRSFX pack in the same repository |
| Extra effect layers | `pagefaultgames/pokerogue-assets` |
| Menu sounds | Legends Z-A UI sounds via `Underground-Associates-LLC/Pokemon-RPG` |
| Mount sound | A Let's Go sound hosted on a public Cloudflare R2 bucket |
| Footsteps, splashes, wind, birds, crickets | CC0 Freesound recordings via `dgreenheck/tidewater` |
| Rain | "Garden rainfall" on Wikimedia Commons (Free Art License) |

### Textures and fonts
- Ground and rock: Poly Haven (`forrest_ground_01`, `forest_ground_04`, `rock_face_03`, `aerial_rocks_02`, `coast_sand_01`, `bark_brown_02`, `snow_02`).
- Fonts: Nunito, Lilita One, and Cinzel from Fontsource.

### Made from scratch in code
Terrain, sky, clouds, water, grass, trees, flowers, rocks, camp tents, campfire, dock, windmill, watchtower, summit arena, Poké Ball, all visual effects, the map, the interface, and all gameplay.

### Rights
The Pokémon models, audio, and artwork belong to Nintendo, Creatures, GAME FREAK, and The Pokémon Company. They were taken from unofficial archives without a license. The official music in particular is likely to trigger Content ID claims on YouTube. Muting or replacing the soundtrack in published footage is the safe option.

---

## 7. The roster

| Pokémon | Where | Behavior | Temperament |
|---|---|---|---|
| Pikachu | Sunmeadow Plains | Scurries in bursts, sparks | Shy |
| Eevee | Sunmeadow Plains | Plays and hops | Shy |
| Bulbasaur | Plains and forest | Grazes, sometimes naps | Calm |
| Squirtle | Lake shore | Wanders | Calm |
| Psyduck | Lake shore | Stands in a daze | Calm |
| Magikarp | Mirror Lake | Leaps and splashes | Calm |
| Lapras | Mirror Lake | Cruises slowly | Calm |
| Snorlax | Forest edge | Sleeps until disturbed | Calm |
| Gengar | Forest, night only | Floats and teleports through shadow | Bold |
| Lucario | Whisperwood Ruins | Practices fighting moves | Bold |
| Charmander | Ember Foothills | Wanders | Bold |
| Arcanine | Ember Foothills | Patrols widely | Bold |
| Charizard | Skies over the foothills | Circles overhead, dives to fight | Bold |
| Garchomp | Skyreach Ascent | Prowls | Bold |
| Rayquaza | Skyreach Summit | Three-phase boss, 3,000 HP | Boss |

---

## 8. Best material for the edit

### Story beats
1. **The empty folder to playable in 23 minutes.**
2. **1,322 models scanned** in the search for Pokémon that could actually move.
3. **125 MB squeezed to 17 MB.**
4. **Three AIs working at once** on the world, the sound, and the menus.
5. **Arven and his giant backpack** replaced by an AI-generated trainer.
6. **The 145-meter Flamethrower** bug.
7. **Rotating an entire boss fight** to get a better background.
8. **The bot that kept losing** because the trainer, not the Pokémon, was fainting.
9. **Every wild attack credited to Rayquaza**, so a Squirtle's move would read "Rayquaza used Water Gun!"
10. **The honest verdict** at the end of the first pass, followed by the second pass.

### Before and after pairs

| Subject | Before | After |
|---|---|---|
| Trainer | `artifacts/build/t1/01_start.jpg` | `artifacts/shots/f4_start.jpg` |
| Catch close-up | `artifacts/build/t1/07_wobble.jpg` | `artifacts/shots/p03_click.jpg` |
| Boss arena | `artifacts/build/boss2/b5.jpg` | `artifacts/shots/m038.5.jpg` |
| Beams | `artifacts/build/fx/fx_charizard_0.jpg` | `artifacts/build/fx2/fx_charizard_0.jpg` |
| Fight staging | `artifacts/build/demo_f.jpg` | `artifacts/build/demo_g.jpg` |
| God rays | `artifacts/build/rays.jpg` | `artifacts/build/rays2.jpg` |
| Mountains | `artifacts/build/r2/before/a_over.jpg` | `artifacts/build/r2/look/a_over.jpg` |
| Opening shot | `artifacts/build/live/l002_3.3.jpg` | `artifacts/shots/m003.0.jpg` |

### Other useful images
- `artifacts/build/p1.jpg`: the model lineup.
- `artifacts/build/s_a.jpg` to `artifacts/build/s_f.jpg`: earliest world.
- `artifacts/build/map.jpg`: generated map.
- `artifacts/build/concept.jpg` and `artifacts/build/meshy/model_thumb.jpg`: trainer concept and 3D result.
- `artifacts/build/stripT.jpg`: animation strips.
- `artifacts/build/arena.jpg`: the eight-direction background survey.
- `artifacts/build/r2/l1.jpg`, `artifacts/build/r2/l3/b_peak.jpg`: failed mountain experiments.
- `artifacts/build/wild2.jpg`: all 14 wild species.
- `artifacts/demo-sheet.jpg`: the finished demo.

Some early frames show overlapping banners that only appear because test time ran faster than interface time. `artifacts/build/boss.jpg` is one example. Don't present those as how the game looked in play.

### Recording fresh footage
```bash
cd pokemon-legends-skyreach
./start.sh 8765 '?autoplay=1&wait=1&loop=0'          # full demo, press a key to start
./start.sh 8765 '?autoplay=1&t=18.5&wait=1&loop=0'   # best 30 seconds: catch into boss fight
./start.sh 8765 '?autoplay=1&hud=0&wait=1&loop=0'    # no HUD
```
If a server is already running on port 8765, open the same address directly in the browser.

---

## 9. Known limitations

- The look is closer to a polished stylized indie game than a true next-generation release.
- Trainer riding, aiming, and throwing are posed in code and can look stiff up close.
- Some animated material effects in the source models, such as texture animation on the Let's Go models, were dropped during conversion.
- No evolution, status conditions, shops, or NPCs. Both mounts are available from the start.
- Thrown balls home in on a locked target.
- The world is a single region, and the outer boundary is an invisible wall.
- Keyboard and mouse only.
- Balance was tested by bots only.

---

## 10. Where to dig deeper

| What | Where |
|---|---|
| Game source | `src/` |
| Asset and test scripts | `tools/`, `tools/scen/` |
| Intermediate screenshots | `artifacts/build/` |
| Final screenshots and test summary | `artifacts/` |
| Playthrough video scripts | `videos/` |

To rerun a test: `npm run build && node tools/shoot.mjs tools/scen/play.mjs /tmp/shots`.

---

## 11. The Frontier expansion (January 1, 2027)

The second brief asked for a bigger and richer map, 100 more Pokémon, extra features, and at least 30 fps at 1080p. Work began at 3:30 AM. The original `src/` and `assets/` were backed up before anything changed. Sections 1–10 above describe that original version.

### At a glance

| | Before | After |
|---|---|---|
| Species | 15 | 115 |
| Moves | 50 | 176 |
| Bosses | 1 | 6 |
| Mounts | 2 | 13, including 6 flyers |
| Ball types | 3 | 7 |
| Shipped size | 35 MB | about 230 MB |
| Meshy generations | 7 | 0 new |

### Map size

Measured by `tools/measure_map.mjs`, which flood-fills outward from Base Camp and compares the result with the original map.

| Measure | Before | After | Increase |
|---|---|---|---|
| Playable rectangle | 1.21 km² | 1.77 km² | +46.0% |
| Reachable on foot | 1.11 km² | 1.54 km² | +38.5% |
| Reachable on foot or by water mount | 1.17 km² | 1.73 km² | +47.3% |

An early layout reached +49.5%, so the bounds were pulled in to stay safely under the 50% cap. All 30 new points of interest are reachable, and a bot rode all 22 new trails end to end.

### Six new biomes

| Biome | Where | Highlights |
|---|---|---|
| Frostfang Heights | Northwest | Snowfields, ice spires, Frostpine Lodge, a frozen waterfall, a switchback climb to the Crown, strong auroras |
| Cinder Wastes | Northeast | A smoking volcano, glowing lava rivers, obsidian shards, Ember Forge, the caldera arena |
| Mirefen Marsh | Southwest | Shallow black water, willows, reeds, giant mushrooms, the stilt village of Stiltwater |
| Redrock Canyon | East | Terraced mesas, gorges, natural arches, cacti, Titan's Ribs, an oasis, Sun Mesa temple |
| Sunspire Coast | South | Open sea, palms, Sunspire Harbor with a pier and boats, a lighthouse with a sweeping beam, offshore islands |
| Gloomhollow | West | Hundreds of graves, dead trees, purple fog, drifting wisps, the crypt and the Broken Belfry |

### World quality

- **Terrain** (`src/biomes.js`, `src/terrain.js`): each biome has its own shaping and ground material, blended at the borders. A river now runs from Mirror Lake to the sea, crossed by bridges. Trails are graded into the hillsides.
- **Vegetation** (`src/foliage.js`): palms, willows, dead and charred trees, snowy pines, acacias, birches, poplars, cacti, crystals, basalt, mushrooms, reeds, and lilies.
- **Sky, water, and air** (`src/sky.js`, `src/world.js`, `src/water.js`, `src/ambient.js`): per-biome light and fog, auroras, an ocean, murky swamp water, snowfall, embers, wisps, and dust.
- **Places** (`src/landmarks.js`): 30 named points of interest, including six camps and villages, five waterfalls, five walk-in caves, and five boss arenas, plus 46 smaller set pieces such as abandoned camps, ruins, carts, wells, and towers. Lanterns and signposts line the trails.

### The 100 new Pokémon

228 candidates were checked. 35 had no fully animated model, among them Blaziken, Lugia, Ho-Oh, Darkrai, Suicune, and Reshiram, so the next picks took their places. Each model keeps at least 14 distinct animation clips.

The Scarlet/Violet clips have inconsistent names, so keyword matching failed. `tools/clipmap.mjs` instead recognizes the fixed order and typical lengths of the animation set. `tools/build_roster.mjs` trims and compresses each model, and `tools/gen_roster.mjs` fills out movesets from each species' real learnset.

Models come from the same archive as before: 77 from Scarlet/Violet, 22 from Legends Z-A (Venusaur, Alakazam, Aegislash, Blastoise, Machamp, Metagross, Absol, Starmie, Sharpedo, Feraligatr, Scolipede, Trevenant, Excadrill, Aggron, Steelix, Tyrantrum, Aerodactyl, Aurorus, Chandelure, Zygarde, Xerneas, Yveltal), and Ninetales from Let's Go. Stats, Pokédex text, cries, and artwork come from PokeAPI. Twelve more Scarlet/Violet props were added, including the lighthouse and several houses.

| Home region | Species |
|---|---|
| Sunmeadow Plains | Raichu, Ampharos, Jolteon (day), Espeon (day), Sylveon, Cinderace (day), Staraptor (day), Altaria (day), Tinkaton (day), Luxray |
| Whisperwood | Venusaur (day), Scizor, Heracross, Leafeon (day), Gardevoir, Gallade (day), Decidueye (night), Meowscarada (night), Rillaboom (day), Hatterene (night) |
| Whisperwood Ruins | Alakazam, Aegislash, Gholdengo, Delphox |
| Mirror Lake | Blastoise, Greninja (night), Vaporeon, Gyarados |
| Ember Foothills | Ninetales, Typhlosion, Flareon (day), Houndoom (night), Talonflame (day), Armarouge (day) |
| Skyreach Ascent | Dragonite (day), Machamp, Metagross, Absol, Haxorus, Kingambit (night), Corviknight |
| Sunspire Coast | Inteleon, Slowbro, Starmie (night), Sharpedo, Dondozo |
| Mirefen Marsh | Feraligatr, Goodra (rain), Toxtricity, Scolipede, Ursaluna, Trevenant, Sneasler (day) |
| Redrock Canyon | Tyranitar, Salamence (day), Krookodile, Excadrill, Aggron, Steelix, Lycanroc (night), Tyrantrum (day), Aerodactyl, Great Tusk (day) |
| Gloomhollow | Umbreon (night), Zoroark (night), Dragapult (night), Ceruledge, Mimikyu, Chandelure, Annihilape, Flutter Mane (night), Noivern (night) |
| Frostfang Heights | Weavile (night), Froslass, Glaceon, Baxcalibur, Abomasnow, Aurorus (day) |
| Cinder Wastes | Volcarona, Hydreigon (night), Skeledirge, Roaring Moon (night), Iron Valiant (day) |

A few species also appear in a second region to fill out the coast, volcano, snow, and swamp.

| Legendary | Role | Where | When |
|---|---|---|---|
| Groudon | Alpha boss | Cinder Caldera | Any time |
| Articuno | Alpha boss | Frostfang Crown | Any time |
| Giratina | Alpha boss | Gloomhollow Crypt | Any time |
| Mewtwo | Alpha boss | Sun Mesa | Any time |
| Zygarde | Alpha boss | Heart of the Mire | Any time |
| Kyogre | Lair | Tide Shrine Isle | Any time |
| Dialga | Lair | Cliffside Shrine | Any time |
| Palkia | Lair | Mirror Lake Isle | Any time |
| Xerneas | Lair | Elder Grove | day |
| Yveltal | Lair | Broken Belfry | night |
| Mew | Lair | Moonstone Circle | Any time |
| Zapdos | Roaming | Roams the region | storm |
| Moltres | Roaming | Roams the region | day |
| Koraidon | Roaming | Roams the region | day |
| Miraidon | Roaming | Roams the region | Any time |
| Zacian | Roaming | Roams the region | Any time |
| Chien-Pao | Roaming | Roams the region | night |

Spawns (`src/expansion.js`) are spread evenly through each region and weighted by rarity. At most 10 ordinary new wild Pokémon are active near the player at once. New behaviors include guarding, meditating and teleporting, and ambushing from hiding.

### Extra features

- **126 new moves** with new effects: eruptions, vortices, falling icicles, rockfalls, rifts, blade crosses, petal storms, and more. Some drain HP or land critical hits more often.
- **Status effects**: burn, poison, paralysis, and freeze. Rain and storms shift Water, Fire, and Electric damage.
- **Five alpha bosses**, each with an intro, three phases, and its own hazard pattern.
- **Shiny Pokémon** at 1 in 80, with sparkles and official shiny artwork.
- **Roaming legendaries** that keep moving even when far away and show on the map.
- **Weather spawns**: Goodra in rain, Zapdos in storms.
- **13 mounts**: Arcanine, Luxray, Houndoom, Ursaluna, and Great Tusk on land; Corviknight, Salamence, Altaria, Aerodactyl, Articuno, and Zapdos in the air; Lapras and Kyogre on water. Luxray and Corviknight are free, and the other new ones unlock when caught. Nine candidates were cut because the rider sat badly on them.
- **Items**: Dusk, Net, Quick, and Master Balls, Hyper Potion, Revive, Full Heal, and Rare Candy.
- **36 hidden Star Shards** and **20 side objectives** with rewards, tracked in a new Journal tab.
- **Fast travel** between discovered camps.

### Interface

The Pokédex, Party, and a new Box tab all have search, filters, sorting, and scrolling. The Pokédex shows rarity, behavior, and a rumored habitat for unseen species. The map shows the whole region, and battles show status badges.

### Performance

Measured in real time by `tools/bench.mjs` at 1920×1080 on High quality with dynamic resolution off, 15 seconds per scene. Headless Chrome caps output at 60 fps.

| Scene | Average fps | 1% low fps |
|---|---|---|
| Dense forest (Whisperwood) | 60.0 | 59.5 |
| Crowded spawns (30+ Pokémon) | 60.0 | 59.5 |
| Mirror Lake | 60.0 | 59.5 |
| Thunderstorm | 60.0 | 59.5 |
| Boss fight (Rayquaza) | 60.0 | 59.5 |
| Alpha boss fight (Groudon) | 60.0 | 59.5 |
| Mirefen Marsh | 60.0 | 59.5 |
| Frostfang Heights | 60.0 | 59.5 |
| Sunspire Harbor | 60.0 | 59.5 |
| Flying over the region | 60.0 | 59.5 |

What keeps it fast: level of detail and instancing for vegetation, distance culling for landmarks, frustum culling and throttled animation for creatures, lazy loading of models, a cap on active spawns, and precompiled effect shaders. Precompiling those shaders fixed a 10 fps 1% low in the Rayquaza fight.

### Testing

`npm test` runs everything. 109 checks passed across 7 browser suites, and 221 screenshots are in `artifacts/x2/`.

- `x2roster.mjs`: every new species has complete data, a unique cry, and a rigged model that animates. Each one fights with all four moves on both sides, and all 175 damaging moves land.
- `x2play.mjs`: spawning rules, status, balls, shinies, mounts, flight, shards, objectives, saving, every trail, and all five alpha bosses.
- `x2ui.mjs` and `x2jump.mjs`: menus and jump links.
- One original test was repaired. The "all 60 moves fire" check in `flow.mjs` already failed intermittently on the untouched backup, because damage scales with maximum HP. It now caps damage per hit.

### Fixes made along the way

- The new bosses were treated as Rayquaza and drifted toward the summit.
- Rayquaza's glow shader washed Groudon out to orange.
- Oasis Falls was buried in a canyon wall and had to be moved.
- Koraidon shipped out of the generator with five moves.

### Jump links

Open `http://localhost:8765/?jump=<name>`. See `README.md` for the full list. Good starting points are `groudon`, `articuno`, `giratina`, `mewtwo`, `zygarde`, `fly`, `grave`, `snow`, `canyon`, `storm`, and `shiny`.

### Best screenshots

`artifacts/x2/tour/` for the world, `artifacts/x2/test/x2play/` for bosses, `artifacts/x2/test/x2ui/` for menus, `artifacts/x2/lineup_0.jpg` to `lineup_2.jpg` for the roster, and `artifacts/x2/vfx_sheet.jpg` for effects.

### Expansion video

A three-minute scripted showcase of the expansion: [pokemon-expansion-playthrough.mp4](https://github.com/oh-ashen-one/pokemon-legends-skyreach/releases/download/v1.0.0/pokemon-expansion-playthrough.mp4). The scripts that recorded it are in `videos/expansion/`.

### Limitations of the expansion

- Shiny colors in 3D are a hue shift matched to the official shiny art, so they are approximate.
- Caves are short walk-in hollows. Villages have no NPCs.
- Only two species depend on weather.
- The cinematic demo still shows only the original content.
- Balance was tested by bots only.

---

## 12. The story campaign (January 1, 2027)

The third brief asked for a complete adventure inside the same map: evolution, people, a story, deeper combat, music, and a public link. Work began at 12:30 PM, after `src/` and `assets/` were backed up again. Four subagents gathered evolution assets, character models, and music, and built the Low graphics preset, while the main session wrote the game systems.

The hosted copy was taken down the same day. The game is played by running this repository locally.

### At a glance

| | Before | After |
|---|---|---|
| Species | 115 | 155 |
| Evolutions | none | 55, across 26 newly filled-in lines plus Eevee, Pikachu, and Magikarp |
| People | none | 41 villagers, 27 trainers, and a rival |
| Side quests from villagers | none | 10 |
| Bosses | 6 | 7, each with a signature mechanic |
| Music loops | 5 | 18 |
| Graphics presets | High, Medium | High, Medium, Low, chosen automatically |
| Controls | Keyboard and mouse | Plus full controller support |
| Meshy generations | | 0 new |

### The story

A crimson star falls behind Skyreach Summit and storms of red light wall off the frontier. Professor Linden sends the player out with Pikachu and a starter. At an altar on Tide Shrine Isle they learn that six guardians once chained Eternatus, and that it is now feeding on them. The player frees Zygarde, Mewtwo, Giratina, Articuno, Groudon, and finally Rayquaza, then faces Eternatus itself. Kai, the rival, battles the player four times and grows from a show-off into an ally.

Each guardian chapter mixes clue hunting, calming wild Pokémon, guarded Storm Cores, catching, a rampaging giant, trainer battles, rifts that release waves of enemies, and a trial against the local warden. Every victory lifts the storm over the next region, and most also grant a mount. The storms are walls that stop walking, swimming, and flying alike.

### How it fits with the old game

- Story progress lives inside the existing save. Saves from before the campaign keep their party, all four original free mounts, every mount they unlocked, and every boss they beat. Veterans skip the tutorial and keep access to regions they had visited.
- `?play=1`, the classic jump links, the demo, and the video scripts still run the original sandbox, so the older tests and recordings behave as before. New combat and growth switch on with the story.

### Evolution and moves

39 earlier stages and Eternatus were added: Ivysaur, Charmeleon, Wartortle, Growlithe, Riolu, Gastly, Haunter, Gible, Gabite, Dratini, Dragonair, Larvitar, Pupitar, Abra, Kadabra, Ralts, Kirlia, Froakie, Frogadier, Scyther, Vulpix, Shinx, Luxio, Mareep, Flaaffy, Bagon, Shelgon, Beldum, Metang, Machop, Machoke, Houndour, Zorua, Sneasel, Cyndaquil, Quilava, Charcadet, Larvesta, Slowpoke, Eternatus.

Models came from the same Nostalgia64 collection as before (27 from Scarlet and Violet, 12 from Legends: Z-A, 1 from Let's Go). Where one game's model had too few animations, another game's was used. Munchlax had no usable model and was dropped.

Evolutions trigger by level, by one of eight stones, or by time of day. Late evolutions were pulled forward (Dragonite at 40 instead of 55) and trade evolutions became level evolutions, so every line can finish during the story. The sequence alternates glowing silhouettes and can be cancelled. Learnsets for all 155 species come from PokeAPI, spaced out over levels 1 to 50. Forgotten moves can be relearned from the Party menu.

### People

The 26 character models all come from Pokémon: Let's Go, so the cast shares one art style. `tools/x3_spots.mjs` samples the actual triangles of every building and prop to find clear ground for each person and each walking route. Gloomhollow had no settlement, so a small lantern camp called Lantern Rest was added there.

### Combat

- A dodge in the last half second before a hit slows time and powers up the next attack.
- Fighting fills a meter. A second party member then joins for one of 282 named combinations, 28 of them unique pairings.
- Sixteen fighting styles cover the 18 types. Trainers switch out of bad matchups.
- Bosses: Zygarde recalls healing cells, Mewtwo splits into decoys, Giratina drags the fight into the Distortion World, Articuno calls a whiteout, Groudon floods the floor with lava, Rayquaza sends walls of wind with one gap, and Eternatus sweeps a rotating beam and hides behind a barrier.

### Playthrough bots

`tools/bot.js` plays from a new save to the credits through the same inputs and menus a player uses. It finds paths over the terrain, picks counters, dodges, shops, heals at nurses, and answers each boss mechanic. Only the simulation speed and the dialogue timing were changed.

| Bot | Starter | Time | Losses | Final team |
|---|---|---|---|---|
| ember | Charmander | 1h 34m | 0 | Raichu 53, Charizard 53, Aerodactyl 53, Blastoise 52, Garchomp 52, Tyranitar 52 |
| tide | Squirtle | 1h 37m | 0 | Groudon 52, Blastoise 52, Zygarde 52, Mewtwo 53, Articuno 52, Giratina 52 |
| leaf | Bulbasaur | 1h 36m | 0 | Raichu 52, Venusaur 52, Zoroark 51, Gallade 52, Steelix 52, Krookodile 52 |

Minutes per chapter and level reached (losses in brackets where any):

| Chapter | ember | tide | leaf |
|---|---|---|---|
| 1. The Fallen Star | 7.8 min, Lv 14 | 6.2 min, Lv 14 | 6.7 min, Lv 14 |
| 2. Tidings on the Tide | 10.3 min, Lv 20 | 11.6 min, Lv 20 | 10.6 min, Lv 20 |
| 3. Heart of the Mire | 12.8 min, Lv 27 | 14.9 min, Lv 26 | 14.3 min, Lv 25 |
| 4. Mind over Redrock | 12.2 min, Lv 32 | 12.3 min, Lv 32 | 13.2 min, Lv 31 |
| 5. The Rift Below | 14.9 min, Lv 38 | 15.8 min, Lv 37 | 13.8 min, Lv 37 |
| 6. Crown of Frost | 12.3 min, Lv 42 | 13.5 min, Lv 42 | 13 min, Lv 42 |
| 7. The Waking Earth | 10.3 min, Lv 49 | 12.9 min, Lv 48 | 11.4 min, Lv 48 |
| 8. Sovereign of the Sky | 9.2 min, Lv 52 | 7.6 min, Lv 51 | 10.1 min, Lv 51 |
| 9. The Darkest Night | 3.8 min, Lv 53 | 2.4 min, Lv 53 | 2.7 min, Lv 52 |

Seconds per boss and rival fight:

| Fight | ember | tide | leaf |
|---|---|---|
| Kai, chapter 1 | 34s | 45s | 34s |
| Kai, chapter 2 | 42s | 76s | 50s |
| Zygarde | 109s | 116s | 135s |
| Mewtwo | 105s | 107s | 106s |
| Kai, chapter 5 | 76s | 99s | 87s |
| Giratina | 136s | 141s | 87s |
| Articuno | 64s | 105s | 155s |
| Groudon | 119s | 96s | 118s |
| Kai, chapter 8 | 72s | 63s | 85s |
| Rayquaza | 174s | 80s | 178s |
| Eternatus | 193s | 113s | 132s |

The first full run took 39 minutes and reached level 63. Roaming legendaries attacked new players, Rare Candies were everywhere, and bosses fell in 25 seconds. Clue hunts, rampages, rifts, and warden trials were added, experience was tied to the level gap, and fights were lengthened.

A later pass found that rival battles averaged under 30 seconds and that a toughness setting for trainers did nothing, because damage is a share of max HP. Trainers, wardens, and Kai now take reduced damage, each boss has its own tuning, the counter bonus applies to one move, and healing items share a four-second cooldown in battle. Two bugs turned up along the way: a wild Pokémon could ambush the player during a boss intro and leave the boss stuck, and an alpha kept its damage after the player lost. Both are fixed and covered by tests. The final rival battle moved to open ground after screenshots showed trees blocking the camera.

Each run covers about 180 battles, and every starter reached its final form in chapter 5. Full logs, including potions used and Pokémon fainted in each fight, are in `artifacts/x3/playthrough/`.

### Performance

Measured in real time at 1920×1080 on High with dynamic resolution off. Headless Chrome caps at 60 fps.

| Scene | Average fps | 1% low fps |
|---|---|---|
| Dense forest (Whisperwood) | 59.9 | 53.7 |
| Crowded spawns (30+ Pokémon) | 60 | 59.5 |
| Mirror Lake | 60 | 59.5 |
| Thunderstorm | 60 | 59.5 |
| Boss fight (Rayquaza) | 60 | 59.5 |
| Alpha boss fight (Groudon) | 60 | 59.5 |
| Mirefen Marsh | 60 | 59.5 |
| Frostfang Heights | 60 | 59.5 |
| Sunspire Harbor | 60 | 59.5 |
| Flying over the region | 60 | 59.5 |
| Crowded village (Sunspire Harbor) | 60 | 59.5 |
| Trainer battle | 60 | 59.5 |
| Final boss (Eternatus) | 60 | 59.5 |

The Low preset renders at a lower internal resolution and uses lighter terrain and vegetation, shorter draw distances, smaller shadows, and no antialiasing, reflections, or light shafts. On average it cuts triangles by 79% and GPU frame time by 75%.

| Scene | High | Low | Triangles | GPU time |
|---|---|---|---|---|
| Dense forest | 3.09M, 3.77 ms | 0.60M, 0.99 ms | -81% | -74% |
| Meadow start | 2.65M, 3.74 ms | 0.56M, 0.97 ms | -79% | -74% |
| Mirror Lake | 2.25M, 4.33 ms | 0.44M, 0.93 ms | -80% | -79% |
| Mirefen Marsh | 2.38M, 4.96 ms | 0.42M, 0.89 ms | -82% | -82% |
| Sunspire coast | 2.30M, 3.06 ms | 0.49M, 0.87 ms | -79% | -72% |
| Frostfang Heights | 2.37M, 3.09 ms | 0.58M, 1.02 ms | -76% | -67% |

The download before the player can move is 25.2 MB. The first attempt measured 44 MB because distant Pokémon were fetched immediately, so those now stream in after play begins.

### Testing

The suites in `npm test` passed with 239 checks. Six new suites cover every evolution, the villagers and economy, combat and each boss mechanic, the story and saves, the controller, and the new jump links. `tools/x3_platform.mjs` covers loading and unsupported devices, and `tools/x3_browsers.mjs` passed in Chromium, Firefox, and WebKit.

Three older tests were updated:
- `x2ui.mjs` and `x2roster.mjs` expected 115 species. They now expect 155, and the upper bound on the snow filter rose from 20 to 30 to fit the new species.
- `flow.mjs` now skips the opening cutscene that a new game starts with.

### Screenshots

`artifacts/x3/shots/` holds a numbered tour from the opening to the credits, plus menus, controller prompts, and model previews. `artifacts/x3/quality/` compares the presets, `artifacts/x3/bench/` shows each benchmark scene, and `artifacts/x3/browsers/` shows the three browser engines.

### Story video

A three-minute scripted showcase of the campaign: [pokemon-story-playthrough.mp4](https://github.com/oh-ashen-one/pokemon-legends-skyreach/releases/download/v2.0.0/pokemon-story-playthrough.mp4) (3:01, 1080p, 30 fps, with game audio). The scripts that recorded it are in `videos/story/`, and `src/chapters.json` there lists each scene's start time. Like the earlier videos, the footage is staged: it cuts between chapters, hands out teams, controls damage and catches, and chooses the music for each scene.

### Limitations of the campaign

- Bots finish in about 1h 36m, plus 13 minutes of reading. They sprint along ideal paths, skip side quests, and never browse menus. A person would likely need around three hours, but that is an estimate and no person has played it through.
- The bots lost no battles in the final runs, so the campaign is likely on the easy side for careful players who stock up on potions.
- Guardian chapters share one structure.
- Several villagers share a model, and some characters have only a few animations.
- The classic jump links and the demo keep the original combat. The new combat and growth systems run in the story and in the new jump links.
- Learnset levels and some evolution methods were adapted to fit the campaign.

---

## 13. Difficulty, Nuzlocke, and 250 more Pokémon (January 1, 2027)

The fourth brief asked for difficulty levels, a Nuzlocke mode, 250 more Pokémon, and a much bigger story. Work began at 4:11 PM after another backup of `src/` and `assets/`. Two batches of player feedback arrived midway and were folded in. Four subagents handled the Pokémon pipeline, the soundtrack, the interface theme, and the environment. Everything stayed local.

### At a glance

| | Before | After |
|---|---|---|
| Species | 155 | 405 |
| Evolutions | 55 | 202 |
| Difficulty | One | Easy, Medium, Hard, Extremely Hard, plus Nuzlocke |
| Starters | 3 | 21 |
| Story | 9 chapters, 1 ending | 9 chapters with a cult storyline and 7 set pieces, 3 endings, 3 postgame chapters |
| Legendary story bosses | 7 | 13 |
| Settlements | 8 | 14 |
| Route trainers | 27 | 53 |
| Side content | 10 quests | Plus 7 gyms, a League, 8 multi-part quests, 8 legendary hunts, 7 raid dens, and giant invasions |
| Character models | 26 | 58 |

### Difficulty and Nuzlocke

Each difficulty in `src/difficulty.js` sets enemy damage and toughness, trainer levels and team sizes, healing per fight, and the perfect dodge window. Medium leaves every value alone. On Hard and above, trainers switch more cleverly and carry potions, bosses chain attacks faster, and a fight eases by 14% after each loss to it, down to 60%, so no wall is permanent. Extremely Hard caps levels two above each chapter's boss.

Nuzlocke mode (`src/nuzlocke.js`) splits the map into 38 named areas. Fainting is permanent, Revives become Hyper Potions, and only the first encounter in an area can be caught. Catching objectives become training objectives. If the party falls, reserves from the Box step in, and losing everyone ends the run with a summary. Nicknames can be entered with a controller.

### 250 more Pokémon

The list favored popular and competitively used species that had fully animated models, and filled in evolution lines already in the game. `tools/x4_run.sh` drives the whole pipeline: downloading, converting, compressing, rendering every model in headless Chrome, checking that its animations move, and generating stats, habitats, behavior, learnsets, and evolutions from PokeAPI.

All 250 planned species made it in. Five switched to another game's model (Sliggoo, Hippopotas, Hippowdon, Magnemite, Magneton), twelve needed material fixes, and Cresselia uses an alternate attack. Those fixes are listed in `tools/x4_fixes.json`. Sources: 178 from Scarlet and Violet, 49 from Legends: Z-A, 22 from Let's Go, and Lugia from a CC BY 4.0 model by Mariokart07.

The additions total about 100 MB, with models averaging 351 KB. Only nearby models load, and idle ones are released. `src/wild4.js` replaced the clustered spawn layout with 483 evenly spaced points shared by old and new species, each family favoring its own corner of its habitat. Spacing in the most crowded tenth rose from 18 m to 28 m. Spawns rotate by time of day, weather, a six-minute cycle, and story progress.

### Story

The Order of the Falling Star worships Eternatus under Hierophant Solon. Its storyline is woven between the existing chapters as nine interludes, so chapter numbering and old saves stay intact. Seven hideouts each end with a commander. The set pieces are a chase on the coast, stealth in the marsh, an escort in the canyon, a defense in Gloomhollow, an avalanche escape, a timed rush in the volcano, and a gauntlet below the summit.

Six choices earn allies with real perks and decide the ending: Dawnbringer for a merciful path, Lone Warden for a harsher one, and Starbound Sovereign for claiming the star. The postgame adds Song of the Silver Sea (Lugia), The Shield of Kings (Zamazenta), and Judgment of Creation (Arceus). New boss mechanics include sheltering from surges, circling behind a shield, gathering plates while Arceus changes type, and following the eye of a storm.

### Side content

Erika, Misty, Mina, Brock, Lt. Surge, Lorelei, and Blaine lead themed outdoor gyms. All seven badges open a League against Bruno, Green, Blue, and Champion Red. Raids put the player's Pokémon and three allies against a giant legendary behind a barrier of crystals. Kai's team grows in size and level with the player's. Six new towns and 26 trainers fill out the map.

### Fixes and controls from player feedback

- **Fast travel and saves.** Neither reported bug could be reproduced on the current build. Fast travel used to wait behind a black screen for every nearby model, and one failed download left it black. It now waits at most a few seconds and always clears. Saves are repaired on load, and a rolling backup is kept.
- **Errors.** Stray frame errors are skipped. Persistent errors and lost graphics open a recovery screen with reload, safe mode, and an earlier save.
- **Launching.** The player who could no longer load the game in a browser was most likely using the public link that had been taken down. Double-click launchers for Mac and Windows now run the game without Python.
- **Pokédex thumbnails.** Every selection used to rebuild the whole grid and replay its entrance animation. The grid is now patched in place, and failed images retry and fall back to other art.
- **Controls.** Left click talks and throws only while aiming. Keys and controller buttons can be rebound. Missed balls come back. The Pokémon dodge and the trainer roll are separate buttons.

### Look and sound

A paper-and-ink interface theme was tried and then dropped in favor of the original look. The ground gained 14 textures, curved grass with gusts and translucency, about 30 kinds of ground cover, and one shared color grade modeled on Mirefen Marsh. Terrain heights and colliders are unchanged. 24 weightier music loops replace the bouncier tracks and cover the new situations.

### Playthrough bots

All 15 final runs went from a new save through the credits and all three postgame chapters. Each bot followed a different path through the choices.

| Mode | ember (Charmander, Dawn) | tide (Totodile, Crown) | leaf (Rowlet, Warden) |
|---|---|---|---|
| Easy | 0 losses, 2h 03m | 0 losses, 2h 14m | 0 losses, 1h 59m |
| Medium | 0 losses, 2h 28m | 0 losses, 2h 23m | 0 losses, 2h 21m |
| Hard | 2 losses, 2h 58m | 4 losses, 2h 59m | 6 losses, 3h 14m |
| Extremely Hard | 3 losses, 3h 04m | 3 losses, 3h 05m | 13 losses, 3h 44m |
| Nuzlocke (Medium) | 0 losses, 2h 26m, 6 fallen | 0 losses, 2h 32m, 5 fallen | 0 losses, 2h 35m, 9 fallen |

The first runs were too generous, so early wild levels were capped, experience was trimmed by 15%, and rewards were cut. Later passes strengthened the easing after repeated losses, softened Extremely Hard, raised Hard slightly, and gave the postgame more experience. Separately, a bot cleared all 36 set pieces, hideouts, double battles, and new boss fights, and won every gym, the League, all seven raid dens, and three invasions on Medium and Hard. Results are in `artifacts/x4/playthrough/`.

### Performance

Measured at 1920x1080 on High with dynamic resolution off. The browser caps at 60 fps.

| Scene | Average fps | 1% low |
|---|---|---|
| Town (Mirrorvale) | 60 | 59.5 |
| Forest town (Thornwick) | 60 | 59.5 |
| Wild spawns in Whisperwood | 60 | 59.5 |
| Cult hideout | 59.9 | 49.7 |
| Double battle with Kai | 59.3 | 27.2 |
| Legendary raid | 60 | 59.5 |
| Avalanche | 59.9 | 49.8 |
| Lugia boss fight | 60 | 59.5 |
| Zamazenta boss fight | 60 | 59.5 |
| Arceus boss fight | 60 | 59.5 |

Five of the earlier benchmark scenes also held 60 fps. The download before the player can move is 30.4 MB.

### Testing

The suites in `npm test` passed with 363 checks, 124 of them new. Nine new suites cover difficulty, Nuzlocke, fixes and controls, recovery, every new species and evolution, the story and endings, the postgame and side content, towns and raids, and the jump links. `tools/x4_launch.mjs` checks the launcher. All three video scripts in `videos/` completed a dry run.

The expanded content switches on for games started from the title and for the new jump links. Older links, the demo, and the video scripts keep the earlier rules. A few older tests were updated for the setup screen, the extra starter choice, the new towns, and the smaller number of live Pokémon.

### Screenshots

`artifacts/x4/shots/` tours the new content. `artifacts/x4/models/` holds contact sheets of every new model, and `env-before-after.jpg` compares the old and new environments.

### Limitations

- No person has played this expansion through. Bots need about two hours for the main story on Medium, plus reading time.
- Gyms and the League were easy for a bot with a well-rounded team.
- No new moves were added, so signature moves such as Judgment are replaced by existing ones. Legendary hunts reuse the postgame boss mechanics.
- Zamazenta appears in its Crowned form and Palafin in its Hero form, to match their models.
- The soundtrack was chosen from notes and audio analysis and has not been listened to by a person.
- The Windows launcher has not been run on Windows.

## 14. Co-op, seasons, 200 more Pokémon, and graphics settings (January 1, 2027)

The fifth brief asked for battle and spawn fixes, keyboard-only interaction, four-player co-op, 200 more Pokémon, and detailed graphics settings with less stutter. Work began at 6:18 PM after backing up the build to `backup/v4-2027-01-01`. Two subagents built the new Pokémon and the graphics work in separate folders while the main session built the first three parts. New gameplay only runs in the expanded game, so classic sessions, the demo, and the capture scripts behave as before.

### At a glance

| | Before | After |
|---|---|---|
| Species | 405 | 605 |
| Evolutions | 202 | 304 |
| Starters | 21 | 29 |
| Players | 1 | Up to 4 in co-op |
| Wild foes per fight | 1 | Up to 3 |
| Seasons | None | Four |
| Legendary hunts | 8 | 12 |
| Roaming legendaries | 6 | 12 |
| Graphics | 3 presets | 5 presets, Custom, and per-option control |

### Battles, groups, and seasons

- Fleeing used to refill a wild Pokémon's health. It now keeps its wounds, and a wounded Pokémon that despawns is remembered at its spawn point for 15 minutes. Scripted foes and bosses still reset.
- A catch prompt sits above the moves for the whole fight. It shows the bound key, the ball, the live chance, and the reason when a catch is impossible.
- The spawn layout stayed as it was. Companions gather a few meters around a leader and mostly reuse models already loaded. Up to ten companions are out at once.
- Group fights reuse the supporting-fighter hooks from double battles. One foe is the focus and the others hold its flanks. Attacks are staggered and each attacker deals a reduced share, so three foes deal roughly 1.4 times the damage of one. Nobody joins in the opening battles.
- Each season lasts 12 in-game hours. Families appear about eight times as often in their own season as in a neighboring one, and rarely in the opposite one. The tint is folded into the final color pass, with a few drifting petals, leaves, or flakes.

### Controls

Left click no longer talks, advances dialogue, or throws. X throws anywhere, E talks, and dialogue has its own rebindable key that defaults to Enter. Every hint, tutorial line, and controls screen was updated.

### Co-op

Co-op runs on patch.gg rooms. Positions travel as fast updates 12 times a second, and everything else as reliable messages. Without patch, the same interface runs between browser tabs over a BroadcastChannel, which is what the automated test uses. The same test also passed against patch's sandbox through `pch dev`.

Each player in a shared fight runs their own copy of the foe and shares health as a fraction, settled by whoever started the fight. That keeps dodging and boss mechanics responsive and lets each copy scale to its player's level. If a helper's own story is at the same boss, winning advances it. Otherwise the helper earns rewards and a catch without touching their story. Remote trainers reuse the player rig, so riding poses carry over.

### 200 more Pokémon

The earlier pipeline was adapted as `tools/x6r_*`. A newly found archive of Sword and Shield models in Panda3D `.egg` form supplied 142 of them, including Blaziken, Sceptile, Swampert, Incineroar, Primarina, Flygon, Milotic, Ho-Oh, the legendary beasts, Reshiram, Zekrom, and Kyurem. 57 came from Nostalgia64 and one from Pokemon-3D-api. The 20 new legendaries went to raid dens (10), hunts (4), and roaming routes (6). Eight starters joined the picker. The 64 MB of new assets stream on demand.

### Graphics and stutter

An advanced graphics menu opens from the title screen and from Settings. Low+ and Medium+ sit between the old presets, and changing any single option switches to Custom. Saved presets from earlier versions still load.

To reduce stutter, shaders, textures, and geometry are prepared before models and effects first appear, compiled shaders are kept, and loading, sky lighting, and terrain shadows are spread across frames. Dynamic resolution now reacts in about a second in small steps, and steps down early where the browser reports GPU timing.

Medians of three cold runs on Medium at 1920×1080, timing the full cost of each frame with dynamic resolution off (`tools/x6g_bench.mjs`):

| Scene | 1% low | Frame spikes | Time lost to spikes | Worst frame |
|---|---|---|---|---|
| Cold traversal | 41.0 → 56.4 fps | 26 → 14 | 319 → 146 ms | 34.7 → 24.0 ms |
| Battle start | 33.7 → 45.5 fps | 14 → 12 | 248 → 141 ms | 46.3 → 31.2 ms |

### Performance

All ten scenes of `tools/x4_bench.mjs` held 59.5 to 60 fps at 1920×1080 on High. The download before the player can move went from 30.4 MB to 30.6 MB.

### Testing

New suites `x6battle`, `x6input`, `x6roster`, and `x6gfx` cover each part, and `tools/x6_coop.mjs` drives two game clients through hosting, joining, shared fights of every kind, disconnects, and rejoining.

### Limitations

- Infernape, Empoleon, Torterra, Serperior, Gliscor, Darkrai, Deoxys, and Ogerpon are still missing because no usable source had full animations for them.
- The Sword and Shield exports lack visibility tracks and shader effects, so some materials are approximations. Porygon and Swinub have generated faint clips.
- In co-op, wild spawns outside shared fights are local to each player, each player sees their own copy of a boss's attacks, and trainer battles stay solo. Group fights are off while friends are in the room.
- Online co-op needs patch.gg. Local builds only connect tabs of one browser.
- Seasons tint the image and add drifting particles. Trees and ground keep their usual textures.
- Stutter was measured on this Mac, not on real mid-range hardware. Boss-mechanic shaders still compile on first use.
- No person has played this update through.

---

## Appendix A: The original prompt

> /goal Make a real Pokémon open-world game, like Pokémon Legends meets a modern 3D action RPG. Playable in the browser (index.html + assets, three.js).
>
> Must have:
> - Third-person trainer exploring a big, beautiful open world: grassy plains, forest, lake, mountain, tall grass, day/night cycle, weather, wind-blown grass, fog, god rays.
> - Wild Pokémon roaming the world with their own behaviors (Pikachu scurries, Snorlax sleeps, Charizard flies overhead, Magikarp splash in the lake, Gengar only at night). At least 12 species, each recognizable.
> - Sneak up in tall grass, aim and THROW a Pokéball with a satisfying arc: wobble, wobble, click, sparkles. Catch chance depends on sneaking and weakening.
> - Real-time battles: send out your partner (start with Pikachu), it fights in the open world, not a menu. 4 moves per Pokémon with big anime effects (Thunderbolt, Flamethrower, Hydro Pump, etc.), dodging, type effectiveness, HP bars, faint and switch.
> - Party of 6, a Pokédex screen that fills in, ride a Pokémon (Arcanine on land, Lapras on water) and one alpha/boss Pokémon on the mountain (a giant glowing Rayquaza or Mewtwo fight).
> - Pokémon feel: iconic cries/sound FX, the encounter music vibe, menus that feel like the real games.
> - 3D models: you may use the Meshy API (text-to-3d / image-to-3d) for the Pokémon and trainer. Read the key from a local file, never print it. Max 15 generations.
> - Add ?autoplay=1 cinematic demo: drone flythrough of the world at golden hour, then the trainer sneaks, catches a Pokémon, and fights the boss, for recording footage.
> - Test it yourself in a headless browser (own temp --user-data-dir, kill it when done), screenshot lots of moments, and keep improving until it honestly looks like a next-gen Pokémon game. Be your own harshest critic.
>
> When done, tell me how to run it and the best 30-second moment to record for Twitter.
