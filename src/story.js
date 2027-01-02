// Campaign content: cast, trainers, side quests, shops and the main story.

export const PROF = 'Professor Linden', RIVAL = 'Kai';

// ---------------------------------------------------------------- places
export const PLACES = {
  base: { name: 'Base Camp', x: -10, z: 250, r: 16, reg: 'valley' },
  hamlet: { name: 'Clover Hamlet', site: 'hamlet', reg: 'valley' },
  harbor: { name: 'Sunspire Harbor', site: 'harbor', reg: 'coast' },
  stilt: { name: 'Stiltwater', site: 'stilt', reg: 'swamp' },
  outpost: { name: 'Redrock Outpost', site: 'outpost', reg: 'canyon' },
  hollow: { name: 'Lantern Rest', x: -492, z: 38, r: 16, reg: 'grave' },
  lodge: { name: 'Frostpine Lodge', site: 'lodge', reg: 'snow' },
  forge: { name: 'Ember Forge', site: 'forge', reg: 'volcano' },
};

// ---------------------------------------------------------------- residents
// lines: [early, middle, late, after the ending]. when: 'd' only by day, 'n' only at night. walk: strolls around.
const N = (id, name, model, at, role, lines, o = {}) => ({ id, name, model, at, role, lines, ...o });
export const CAST = [
  N('prof', PROF, 'professor', 'base', 'prof', ['The crimson light over the summit grows brighter every night.', 'Each guardian you calm weakens the star’s hold on Skyreach.', 'We are close now. I can feel the mountain humming.', 'Clear skies at last. I have a lifetime of notes to write!']),
  N('nurse0', 'Nurse Joy', 'nurse', 'base', 'nurse', ['Welcome! Let me look after your Pokémon.']),
  N('shop0', 'Merchant Bram', 'shop', 'base', 'shop', ['Fresh stock every time the roads open up!']),
  N('ivy', 'Researcher Ivy', 'scientist', 'base', 'folk', ['My instruments went wild the night that red star appeared.', 'Your field notes are priceless. Keep them coming!', 'The readings from every region point back to the summit.', 'The readings are flat. Beautifully, boringly flat.'], { quest: 'q_research' }),
  N('pip', 'Pip', 'kid', 'base', 'folk', ['Is that your Pikachu? It’s so cute!', 'I heard you calmed a giant Pokémon! Were you scared?', 'Everyone says you’re going to climb the big mountain!', 'When I grow up I want to be just like you!'], { walk: 1, when: 'd', quest: 'q_berries' }),
  N('moss', 'Old Moss', 'elder-m', 'base', 'folk', ['Sixty years I’ve watched that peak. Never seen a storm that color.', 'My grandfather spoke of six guardians who chained a fallen star.', 'The old tales say the star wakes hungry. Be careful up there.', 'So the tales were true. And now you’re in them.'], { night: 'The stars look restless tonight.' }),

  N('hana', 'Farmer Hana', 'elder-f', 'hamlet', 'warden', ['Clover Hamlet has fed this valley for generations.', 'The Mareep are grazing again. Thank you, dear.', 'Take some courage from all of us in the hamlet.', 'We’re holding a harvest feast in your honor!']),
  N('nurse1', 'Nurse Joy', 'nurse', 'hamlet', 'nurse', ['Rest a while. The road is long.']),
  N('gus', 'Cook Gus', 'cook', 'hamlet', 'folk', ['A hungry trainer is a careless trainer.', 'Trade’s picking up since the coast road opened.', 'I’m cooking for the whole valley tonight. Morale matters!', 'Victory stew! On the house. Well, almost.'], { quest: 'q_honey' }),
  N('tobin', 'Tobin', 'camper', 'hamlet', 'folk', ['I was going to camp by the lake, but the sky scared me off.', 'Did you know some Pokémon only evolve at certain times of day?', 'I’m training hard so I can help next time.', 'I finally went camping. Best night of my life.'], { walk: 1, when: 'd' }),
  N('wren', 'Night Owl Wren', 'psychic', 'hamlet', 'folk', ['Ghost Pokémon come out in Whisperwood after dark.', 'The Moonstone Circle hums louder at night.', 'I can hear something dreaming beneath the mountain.', 'For once, the night is quiet.'], { when: 'n', walk: 1 }),

  N('marlow', 'Captain Marlow', 'captain', 'harbor', 'warden', ['No ship leaves Sunspire while that storm squats on the horizon.', 'Fair winds again, thanks to you!', 'The whole harbor is behind you, sailor.', 'Finest sailing weather in twenty years!']),
  N('nurse2', 'Nurse Joy', 'nurse', 'harbor', 'nurse', ['Sea air and a good rest fix most things.']),
  N('shop2', 'Merchant Coral', 'shop', 'harbor', 'shop', ['Pearls, nets, and the best prices on the coast!']),
  N('finn', 'Fisher Finn', 'fisher', 'harbor', 'folk', ['Even the Magikarp are hiding.', 'The fish are back! Mostly Magikarp, but still.', 'They say a Magikarp becomes a Gyarados if you believe in it.', 'Caught one THIS big today. Nobody believes me.'], { quest: 'q_karp' }),
  N('marina', 'Marina', 'ace-f', 'harbor', 'folk', ['The lighthouse went dark when the storm rolled in.', 'I love watching the beam sweep the bay again.', 'Ships from far away are asking about you.', 'Race you along the shore sometime?'], { walk: 1 }),
  N('shelly', 'Shelly', 'kid', 'harbor', 'folk', ['I collect shiny things from the beach!', 'Did you bring me anything shiny?', 'I made a necklace for good luck. It’s for you. Pretend I gave it to you.', 'You’re famous! Can I have your autograph?'], { walk: 1, when: 'd', quest: 'q_pearls' }),

  N('sedge', 'Warden Sedge', 'hermit', 'stilt', 'warden', ['The mire is sick. Its guardian thrashes in the deep.', 'Zygarde sleeps peacefully again. The water runs clearer.', 'Order returns slowly, like reeds after a flood.', 'Balance is restored. The marsh remembers your kindness.']),
  N('nurse3', 'Nurse Joy', 'nurse', 'stilt', 'nurse', ['Mind the mud, and let me tend to your team.']),
  N('shop3', 'Trader Boggs', 'shop', 'stilt', 'shop', ['Bog goods! Only slightly damp.']),
  N('reed', 'Reed', 'bugcatcher', 'stilt', 'folk', ['The bugs have all gone quiet. That’s never good.', 'Listen! The marsh is buzzing again.', 'I want to see a Scolipede up close. Okay, maybe not too close.', 'Best bug season ever!'], { walk: 1, quest: 'q_dodge' }),
  N('willow', 'Granny Willow', 'channeler', 'stilt', 'folk', ['The will-o’-wisps whisper of a hungry star.', 'Zygarde’s cells watch over every root here.', 'When the guardians stand together, even a star must bow.', 'The wisps are singing tonight.'], { night: 'Stay close to the lanterns after dark, child.' }),

  N('dune', 'Foreman Dune', 'worker', 'outpost', 'warden', ['Something on Sun Mesa is getting inside my crew’s heads.', 'The headaches stopped the moment Mewtwo calmed down.', 'My crew dug up murals of a red star. Grim stuff.', 'The mine’s open and the canyon’s ours again!']),
  N('nurse4', 'Nurse Joy', 'nurse', 'outpost', 'nurse', ['Drink plenty of water out here.']),
  N('shop4', 'Supplier Flint', 'shop', 'outpost', 'shop', ['Gear tough enough for the canyon.']),
  N('fossil', 'Digger Dot', 'scientist', 'outpost', 'folk', ['Titan’s Ribs! Do you have any idea how old those bones are?', 'The murals show six guardians binding a fallen star.', 'I’ve nearly translated the last mural. It ends with a trainer.', 'I’m adding you to the mural. Hold still.'], { quest: 'q_bones' }),
  N('rusty', 'Rusty', 'brawler', 'outpost', 'folk', ['Lost three carts to rockslides this week.', 'Finally, a quiet shift.', 'You ever try a team-up attack? Two Pokémon, one big boom.', 'Drinks are on me. Lemonade. We’re working.'], { walk: 1 }),

  N('vesper', 'Keeper Vesper', 'channeler', 'hollow', 'warden', ['The dead do not rest while the rift stands open.', 'Giratina has withdrawn. The graves are still.', 'Shadows stretch toward the summit now.', 'Even Gloomhollow feels gentle tonight.']),
  N('nurse5', 'Nurse Joy', 'nurse', 'hollow', 'nurse', ['Don’t be afraid. This lantern keeps the chill away.']),
  N('grimm', 'Gravedigger Grimm', 'elder-m', 'hollow', 'folk', ['Dug graves here forty years. They never dug back before.', 'Quiet work again. Just how I like it.', 'The belfry rang thirteen times last night.', 'I’ll carve your name somewhere nice. Eventually.'], { quest: 'q_ghosts' }),
  N('lumi', 'Lumi', 'psychic', 'hollow', 'folk', ['I came to study the rift. It studied me back.', 'Umbreon only comes from an Eevee raised close, after dark.', 'The veil between worlds is thin near the summit.', 'I think I’ll study flowers next.'], { walk: 1 }),

  N('bjorn', 'Warden Bjorn', 'hiker', 'lodge', 'warden', ['The blizzard hasn’t let up in a month. Articuno is furious.', 'Look at that sky! I’d forgotten it was blue.', 'Take the high road with my blessing.', 'The lodge doors are always open for you!']),
  N('nurse6', 'Nurse Joy', 'nurse', 'lodge', 'nurse', ['Come in from the cold.']),
  N('shop6', 'Outfitter Frost', 'shop', 'lodge', 'shop', ['Warm socks and cold stones!']),
  N('yuki', 'Yuki', 'ace-f', 'lodge', 'folk', ['My climbing ropes froze solid.', 'The auroras came back last night!', 'From the Crown you can see the whole of Skyreach.', 'First clear summit day in ages!'], { walk: 1, quest: 'q_trainers' }),
  N('olaf', 'Chef Olaf', 'cook', 'lodge', 'folk', ['Soup’s the only thing standing between us and despair.', 'Celebratory soup tonight!', 'I packed soup for your climb. Metaphorically.', 'Hero’s soup! Extra dumplings.']),

  N('ember', 'Forgemaster Ember', 'smith', 'forge', 'warden', ['The mountain’s bleeding fire. Groudon stirs below.', 'The lava flows calm again. My forge sings!', 'Strike true up there, like a hammer on hot steel.', 'I forged a plaque for you. It’s still cooling.']),
  N('nurse7', 'Nurse Joy', 'nurse', 'forge', 'nurse', ['Burns are my specialty out here.']),
  N('shop7', 'Quartermaster Slag', 'shop', 'forge', 'shop', ['Heat-proof supplies, mostly.']),
  N('cinda', 'Cinda', 'blackbelt', 'forge', 'folk', ['I train where the air burns.', 'Your strength tempers like steel.', 'Show me the bond between you and your team!', 'You’ve surpassed every master I know.'], { quest: 'q_teamup' }),
  N('ash', 'Cinder', 'worker', 'forge', 'folk', ['Ash in my boots, ash in my lunch.', 'Cooled vents mean I get a day off.', 'We can see red lightning from here.', 'Day off for everyone!'], { walk: 1, when: 'd' }),
];

// ---------------------------------------------------------------- route trainers
// at: [trail id, fraction]. Teams are given as final forms and devolved to fit the level.
const T = (id, name, model, at, reg, lv, team, hi, lose, after) => ({ id, name, model, at, reg, lv, team, hi, lose, after });
export const TRAINERS = [
  T('t1', 'Youngster Joey', 'youngster', ['p0', 0.3], 'valley', 11, ['luxray', 'ampharos'], 'Hey! Our eyes met! That means we battle!', 'Aww, my team was in the top percentage!', 'I’m gonna train and get even tougher.'),
  T('t2', 'Camper Liam', 'camper', ['p1', 0.55], 'valley', 12, ['venusaur', 'arcanine'], 'Smell that? Campfire smoke and victory!', 'Guess that was just smoke.', 'Fire beats Grass. I knew that. I did.'),
  T('t3', 'Bug Catcher Wade', 'bugcatcher', ['p2', 0.45], 'valley', 13, ['scizor', 'gardevoir'], 'I caught these in the woods this morning!', 'Smashed like a bug…', 'The woods are full of great Pokémon.'),
  T('t4', 'Ace Trainer Skye', 'ace-f', ['hamlet', 0.3], 'valley', 13, ['ninetales', 'vaporeon'], 'On your way to the hamlet? Battle first!', 'You’re pretty good!', 'Eevee can evolve eight different ways, you know.'),
  T('t5', 'Hiker Doran', 'hiker', ['p0', 0.8], 'valley', 15, ['tyranitar', 'machamp', 'garchomp'], 'Hah! These foothills build strong legs!', 'You knocked me off my feet!', 'Keep climbing, youngster.'),
  T('t6', 'Black Belt Kenji', 'blackbelt', ['p3', 0.5], 'valley', 16, ['lucario', 'machamp'], 'My fists have been waiting all day!', 'My training was lacking!', 'Riolu evolves in daylight once it trusts you.'),
  T('t7', 'Sailor Duncan', 'sailor', ['shoreW', 0.17], 'coast', 16, ['blastoise', 'slowbro'], 'Ahoy! Nobody passes without a scrap!', 'Man overboard!', 'Fair winds, matey.'),
  T('t8', 'Fisher Ned', 'fisher', ['shore', 0.3], 'coast', 17, ['gyarados', 'greninja', 'gyarados'], 'You scared off my catch! Battle me!', 'Reeled in and cleaned…', 'Patience catches the big ones.'),
  T('t9', 'Ace Trainer Brooke', 'ace-f', ['shore', 0.75], 'coast', 18, ['dragonite', 'starmie', 'lapras'], 'The lighthouse road is my training ground.', 'Washed away!', 'That was a clean win.'),
  T('t10', 'Youngster Tim', 'youngster', ['shoreW', 0.35], 'coast', 17, ['staraptor', 'ampharos', 'inteleon'], 'I’m guarding the beach! Kind of!', 'Sand in my eyes!', 'West of here is the spooky marsh.'),
  T('t11', 'Hex Maniac Mort', 'hermit', ['shoreW', 0.85], 'swamp', 22, ['gengar', 'zoroark', 'feraligatr'], 'Heh heh… lost in the marsh?', 'My hexes fizzled…', 'Stiltwater’s lanterns will guide you.'),
  T('t12', 'Bug Catcher Fenn', 'bugcatcher', ['witch', 0.5], 'swamp', 23, ['scolipede', 'scizor', 'trevenant'], 'Marsh bugs are the toughest bugs!', 'Squished again!', 'The hermit’s hut is creepy, right?'),
  T('t13', 'Ranger Fern', 'ace-m', ['marsh', 0.4], 'swamp', 24, ['venusaur', 'goodra', 'toxtricity'], 'Only the strong may approach the Heart of the Mire.', 'You’re strong enough.', 'Go on. Zygarde is waiting.'),
  T('t14', 'Roughneck Cole', 'brawler', ['canyonS', 0.6], 'canyon', 27, ['krookodile', 'excadrill', 'houndoom'], 'This gorge is MY turf!', 'Wiped out!', 'Fine, it’s everybody’s turf.'),
  T('t15', 'Engineer Sparks', 'worker', ['gorge', 0.25], 'canyon', 28, ['ampharos', 'metagross', 'aggron', 'luxray'], 'Stand back! High voltage!', 'Total short circuit.', 'Ground types laugh at my best moves.'),
  T('t16', 'Hiker Brutus', 'hiker', ['mesa', 0.3], 'canyon', 29, ['tyranitar', 'tyrantrum', 'aerodactyl'], 'The climb to Sun Mesa sorts out the weak!', 'I was the one sorted out!', 'Mewtwo waits at the top.'),
  T('t17', 'Channeler Agatha', 'channeler', ['hollow', 0.56], 'grave', 33, ['gengar', 'chandelure', 'mimikyu'], 'The spirits demand… a battle!', 'The spirits are displeased.', 'Follow the lanterns west.'),
  T('t18', 'Psychic Lucien', 'psychic', ['belfry', 0.3], 'grave', 34, ['alakazam', 'gardevoir', 'espeon'], 'I foresaw this battle.', 'I did not foresee that.', 'My visions need work.'),
  T('t19', 'Ace Trainer Noct', 'ace-m', ['hollowS', 0.4], 'grave', 35, ['umbreon', 'ceruledge', 'dragapult', 'absol'], 'Turn back. Gloomhollow swallows the careless.', 'Impressive. Truly.', 'You might actually survive this.'),
  T('t20', 'Skier Sven', 'hiker', ['frost', 0.8], 'snow', 38, ['abomasnow', 'weavile', 'glaceon'], 'Out of the way! Or battle! Battle works!', 'Total wipeout!', 'Warm up at the lodge.'),
  T('t21', 'Ace Trainer Elsa', 'ace-f', ['climb', 0.3], 'snow', 39, ['glaceon', 'froslass', 'aurorus'], 'Only cool heads reach the Crown.', 'My ice cracked!', 'Fire and Fighting melt right through us.'),
  T('t22', 'Dragon Tamer Rhys', 'ace-m', ['climb', 0.7], 'snow', 40, ['baxcalibur', 'garchomp', 'salamence'], 'My dragons rule these peaks!', 'Grounded…', 'Articuno is just above.'),
  T('t23', 'Kindler Blaze', 'brawler', ['cinder', 0.75], 'volcano', 43, ['arcanine', 'typhlosion', 'volcarona'], 'Feel the heat!', 'Burned out…', 'The forge is close.'),
  T('t24', 'Scientist Vex', 'scientist', ['cinderW', 0.75], 'volcano', 44, ['metagross', 'iron-valiant', 'hydreigon', 'chandelure'], 'I need combat data. Hold still!', 'Fascinating data. Painful, but fascinating.', 'The crimson energy originates beneath the summit.'),
  T('t25', 'Black Belt Inferno', 'blackbelt', ['caldera', 0.35], 'volcano', 45, ['lucario', 'charizard', 'armarouge', 'annihilape'], 'Beyond me lies the caldera. Prove yourself!', 'You burn brighter!', 'Go. Face Groudon.'),
  T('t26', 'Veteran Gale', 'ace-m', ['asc', 0.35], 'valley', 47, ['corviknight', 'dragonite', 'garchomp', 'tyranitar'], 'None climb to Rayquaza untested.', 'The sky is yours.', 'Finish this for all of us.'),
  T('t27', 'Veteran Aria', 'ace-f', ['asc', 0.5], 'valley', 48, ['gardevoir', 'scizor', 'gengar', 'charizard'], 'One last test before the summit!', 'Beautifully done.', 'We’re all counting on you.'),
];

export const RIVAL_FIGHTS = {
  r1: { lv: 14, team: ['star', 'luxray'], at: [-150, 238] },
  r2: { lv: 21, team: ['star', 'luxray', 'staraptor'], at: [352, 548] },
  r3: { lv: 36, team: ['star', 'luxray', 'staraptor', 'lucario'], at: [-470, 34] },
  r4: { lv: 50, team: ['star', 'luxray', 'garchomp', 'lucario'], at: [110, -248] },
};
export const COUNTER = { bulbasaur: 'charizard', charmander: 'blastoise', squirtle: 'venusaur' };

// ---------------------------------------------------------------- side quests from villagers
export const SIDES = {
  q_research: { name: 'Field Research', desc: 'Catch 12 different species', kind: 'dex', goal: 12, cash: 2500, items: { st_thunder: 1, ultra: 5 }, ask: ['I’m cataloguing Skyreach’s Pokémon, but I can’t leave my post.', 'Could you catch 12 different species for the survey?'], done: 'Twelve species! This will fill a whole journal. Take this Thunder Stone.' },
  q_berries: { name: 'Berry Picking', desc: 'Gather 8 berries from bushes', kind: 'ev', ev: 'berry', goal: 8, cash: 1200, items: { st_leaf: 1, great: 5 }, ask: ['Mom says I can’t go picking berries alone anymore.', 'Can you pick 8 berries so I know the bushes are safe?'], done: 'Yay! I found this leafy stone in the garden. You can have it!' },
  q_honey: { name: 'Something Sweet', desc: 'Bring 3 Honey', kind: 'item', item: 'honey', goal: 3, cash: 1500, items: { st_fire: 1, sitrus: 3 }, ask: ['My famous honey cakes are off the menu. No honey!', 'You’ll find some in the meadows and woods. Bring me three?'], done: 'Sweet success! Here, this warm stone was in the pantry.' },
  q_karp: { name: 'The Patient Angler', desc: 'Evolve a Pokémon', kind: 'ev', ev: 'evolve', goal: 1, cash: 2000, items: { st_water: 1, net: 5 }, ask: ['Forty years fishing and I’ve never seen a Pokémon evolve.', 'Raise one until it evolves, then tell me all about it.'], done: 'A flash of light and a whole new shape? Marvelous! Take this Water Stone.' },
  q_pearls: { name: 'Shiny Treasures', desc: 'Bring 2 Pearls', kind: 'item', item: 'pearl', goal: 2, cash: 1800, items: { st_shiny: 1 }, ask: ['I want to make the shiniest necklace ever!', 'I need 2 Pearls from the beach. Please?'], done: 'So shiny! You can have my Shiny Stone. It’s too heavy anyway.' },
  q_dodge: { name: 'Light on Your Feet', desc: 'Land 5 perfect dodges', kind: 'ev', ev: 'perfect', goal: 5, cash: 2500, items: { dusk: 8, candy: 1 }, ask: ['The trick to dodging is waiting until the very last instant.', 'Show me 5 perfect dodges!'], done: 'Whoa, you move like a Ninjask!' },
  q_bones: { name: 'Digging Up the Past', desc: 'Bring 2 Rare Bones', kind: 'item', item: 'bone', goal: 2, cash: 3500, items: { st_dawn: 1, candy: 1 }, ask: ['I need samples to date the murals.', 'Rare Bones turn up around the canyon. Could you find two?'], done: 'Exquisite specimens! This Dawn Stone is yours.' },
  q_ghosts: { name: 'Restless Spirits', desc: 'Defeat 6 wild Pokémon in Gloomhollow', kind: 'ev', ev: 'win_grave', goal: 6, cash: 3500, items: { st_dusk: 1, revive: 3 }, ask: ['The wild Pokémon here keep knocking over my headstones.', 'Settle six of them down for me.'], done: 'Peace and quiet. Found this Dusk Stone in the dirt.' },
  q_trainers: { name: 'Proven on the Road', desc: 'Defeat 10 trainers', kind: 'trainers', goal: 10, cash: 5000, items: { st_ice: 1, hyper: 5 }, ask: ['Only seasoned trainers survive the heights.', 'Beat 10 trainers across Skyreach and I’ll know you’re ready.'], done: 'Ten wins! You’ve earned this Ice Stone.' },
  q_teamup: { name: 'Two as One', desc: 'Perform 5 team-up attacks', kind: 'ev', ev: 'teamup', goal: 5, cash: 5000, items: { candy: 1, ultra: 10 }, ask: ['True strength is shared between partners.', 'Perform 5 team-up attacks and return to me.'], done: 'Magnificent. Your bond is unbreakable.' },
};

// ---------------------------------------------------------------- shops: [item, price, chapter required]
export const STOCK = [['poke', 100, 0], ['potion', 200, 0], ['fullheal', 200, 0], ['great', 300, 1], ['revive', 800, 1], ['quick', 400, 2], ['net', 400, 2], ['st_fire', 2500, 2], ['st_water', 2500, 2], ['st_thunder', 2500, 2], ['st_leaf', 2500, 2],
  ['hyper', 800, 3], ['ultra', 600, 3], ['dusk', 400, 4], ['st_ice', 2500, 4], ['st_shiny', 3000, 4], ['st_dusk', 3000, 4], ['st_dawn', 3000, 4], ['candy', 9000, 5], ['st_moon', 2500, 2, 1], ['st_sun', 2500, 2, 1], ['premier', 100, 0], ['fast', 400, 2], ['timer', 400, 2]];
export const FORAGE = { valley: ['oran', 'oran', 'razz', 'pecha', 'cheri', 'honey', 'honey', 'mushroom', 'sitrus', 'feather'], coast: ['pearl', 'pearl', 'oran', 'feather', 'sitrus', 'razz'], swamp: ['mushroom', 'mushroom', 'pecha', 'lum', 'sitrus'], canyon: ['bone', 'bone', 'stardust', 'rawst', 'cheri'], grave: ['stardust', 'mushroom', 'lum', 'aspear'], snow: ['aspear', 'aspear', 'stardust', 'sitrus', 'nugget'], volcano: ['rawst', 'rawst', 'stardust', 'nugget', 'bone'] };

// ---------------------------------------------------------------- main story
export const REGION_ORDER = ['coast', 'swamp', 'canyon', 'grave', 'snow', 'volcano', 'summit'];
export const BOSS_LV = { zygarde: 26, mewtwo: 31, giratina: 37, articuno: 42, groudon: 47, rayquaza: 51, eternatus: 53 };

const call = text => ({ who: PROF, face: 'prof', text: '(Radio) ' + text });
// Field objectives built on marked sites. tag keeps their baked positions apart.
const scout = (text, spots, clues, guards) => ({ k: 'cores', mode: 'scout', tag: 's', n: spots.length, spots, clues, guards: guards || spots.map(() => null), text });
const rampage = (text, at, id, name) => ({ k: 'cores', mode: 'rampage', tag: 'x', n: 1, spots: [at], guards: [id], text, title: name });
// Rifts spill waves of frenzied Pokémon that must all be calmed before the rift closes.
const rifts = (text, spots, waves) => ({ k: 'cores', mode: 'rift', tag: 'r', n: spots.length, spots, waves, guards: waves.map(w => w[0]), text });
const duel = (text, who, team, lv, hi, lose) => ({ k: 'duel', who, team, lv, text, say: hi, win: lose });
// A standard guardian chapter.
function guardian(o) {
  return { id: o.id, title: o.title, sub: o.sub, reg: o.reg, lv: o.lv, intro: o.intro, steps: [
    { k: 'talk', who: o.w, text: `Meet ${o.wn} in ${PLACES[o.at].name}`, say: o.hello },
    scout(`Search for clues in ${o.place}`, o.clues.map(c => c[0]), o.clues.map(c => c[1]), o.clues.map(c => c[2] || null)),
    { k: 'wins', n: o.wins || 6, text: `Calm frenzied wild Pokémon in ${o.place}` },
    { k: 'cores', n: 3, spots: o.cores, text: `Gather Storm Cores in ${o.place}`, guards: o.guards },
    { k: 'catch', n: o.catches || 3, text: `Catch Pokémon in ${o.place}` },
    rampage(`Stop the rampaging ${o.ramp[2]} in ${o.place}`, o.ramp[0], o.ramp[1], o.ramp[2]),
    { k: 'trainers', n: 3, text: `Defeat trainers in ${o.place}` },
    { k: 'talk', who: o.w, text: `Report to ${o.wn}`, say: o.mid, give: { heal: 1, items: { great: 5 } } },
    rifts(`Seal the storm rifts in ${o.place}`, o.rifts.map(r => r[0]), o.rifts.map(r => r[1])),
    duel(`Pass ${o.wn}’s trial`, o.w, o.duel[0], o.lv + 4, o.duel[1], o.duel[2]),
    { k: 'talk', who: o.w, text: `Bring the Storm Cores to ${o.wn}`, say: o.back, give: { take: 'core', items: { hyper: 2, ultra: 5, revive: 1 }, cash: 1000 + o.lv * 50, heal: 1 } },
    ...(o.pre || []),
    { k: 'boss', id: o.boss, text: `Calm ${o.bn} at ${o.lair}` },
    { k: 'talk', who: o.w, text: `Return to ${o.wn}`, say: o.after, give: o.reward },
  ] };
}

export const CHAPTERS = [
  { id: 'c1', title: 'The Fallen Star', sub: 'A crimson light wakes over Skyreach', reg: 'valley', lv: 10, intro: 'A crimson star has appeared above Skyreach Summit, and storms of red light now wall off the frontier.', steps: [
    { k: 'talk', who: 'prof', text: `Talk to ${PROF}`, tip: 'Walk with [WASD] and look around with [Mouse]. Press [E] to talk.', say: [
      'Ah, there you are! And Pikachu too. Right on time.',
      'Three nights ago a crimson star fell behind Skyreach Summit. Since then, storms of red energy have sealed off every road out of the valley.',
      { text: 'The guardians of this land are in a frenzy. I need a trainer brave enough to find out why. Will you help?', choices: [{ t: 'You can count on me!', then: ['Splendid! I knew I chose well.'] }, { t: 'What’s really going on?', then: ['That is exactly what we must discover. The old murals speak of six guardians and a star that hungers.'] }] },
      'You shouldn’t face this with only one partner. Choose a second from these three.',
      { text: 'Which Pokémon will join you?', choices: [{ t: 'Bulbasaur', sub: 'Grass / Poison · steady and sturdy', v: 'bulbasaur', icon: 'assets/img/icon/bulbasaur.webp' }, { t: 'Charmander', sub: 'Fire · fierce and bold', v: 'charmander', icon: 'assets/img/icon/charmander.webp' }, { t: 'Squirtle', sub: 'Water · tough and reliable', v: 'squirtle', icon: 'assets/img/icon/squirtle.webp' }], act: 'starter' },
      'A fine choice! Raise it well and it will evolve as it grows.',
      'Now, some practice. Head down into Sunmeadow Plains and catch three wild Pokémon.'], give: { items: { poke: 10, potion: 3 }, cash: 1000 } },
    { k: 'catch', n: 3, at: [0, 185], text: 'Catch wild Pokémon in Sunmeadow Plains', tip: 'Hold [RMB] to aim and press [LMB] to throw. Sneak with [C] in tall grass for a better chance.' },
    { k: 'wins', n: 3, at: [0, 150], text: 'Win battles against wild Pokémon', tip: 'Face a Pokémon and press [Q] to battle. Attack with [1–4@battle], dodge with [Space@battle]. Dodge at the last instant for a counter!' },
    { k: 'trainers', n: 2, text: 'Defeat trainers on the road', tip: 'Trainers challenge you when they spot you. Win prize money to spend at shops.' },
    { k: 'talk', who: 'hana', text: 'Check on Clover Hamlet', tip: 'Follow the golden marker. Open the map with [M] and your journal with [J].', say: ['Oh, thank goodness, a trainer! The red wind has our Pokémon terrified.', 'Something enormous has been trampling the fields to the east, near the Moonstone Circle. Could you see what it is?'], give: { items: { great: 5 }, heal: 1 } },
    scout('Investigate the Moonstone Circle', [[100, 310]], ['Deep gouges scar the standing stones, and a trail of scorched grass leads north toward the lake.']),
    rampage('Stop the rampaging Ursaluna near the fields', [40, 300], 'ursaluna', 'Ursaluna'),
    { k: 'talk', who: 'hana', text: 'Tell Farmer Hana the fields are safe', say: ['You calmed that brute? Bless you, dear.', 'Oh, your friend Kai ran through here an hour ago, looking for a fight as usual.'], give: { cash: 1000, items: { potion: 3 }, heal: 1 } },
    { k: 'rival', id: 'r1', text: `Meet ${RIVAL} on the hamlet road`, say: ['There you are! Professor Linden told me everything.', 'I grabbed the partner you left behind. Fitting, right? It beats yours!', 'If we’re both going after that star, let’s see who’s stronger!'], win: ['What? No way! I had the type advantage and everything!', '…Okay, you’re good. But I’m just getting started.'] },
    { k: 'talk', who: 'prof', text: `Report back to ${PROF}`, say: ['Well done out there. While you were busy, I found a gap in the storm along the southern road.', 'The way to Sunspire Coast is open. Captain Marlow in the harbor may know more.', 'It’s a long road, so take my Arcanine. And here, a little something for your trouble.'], give: { open: 'coast', mount: 'arcanine', cash: 2000, items: { st_thunder: 1 } } },
  ] },
  { id: 'c2', title: 'Tidings on the Tide', sub: 'Sunspire Coast', reg: 'coast', lv: 15, intro: 'The southern road is open. Sunspire Harbor holds the first clues about the crimson star.', steps: [
    { k: 'talk', who: 'marlow', text: 'Find Captain Marlow in Sunspire Harbor', say: ['A trainer from the valley! First visitor since the storm came down.', 'Red crystals have been washing ashore, and the wild Pokémon that touch them go berserk.', 'Gather three of those Storm Cores and help settle things along the coast. Then we’ll talk.'] },
    scout('Search the shore for wreckage', [[-90, 495], [260, 480], [530, 510]], ['A splintered hull, its planks scorched red. Whatever did this came from the sky.', 'A waterlogged logbook: “Third night. The sea glows crimson and the Pokémon will not come near shore.”', 'Coral in the shallows has turned the color of embers. Something is feeding on the coast itself.'], [null, 'slowbro', null]),
    { k: 'wins', n: 5, text: 'Calm frenzied wild Pokémon on Sunspire Coast' },
    { k: 'cores', n: 3, spots: [[-150, 478], [150, 500], [470, 500]], guards: ['slowbro', 'inteleon', 'starmie'], text: 'Gather Storm Cores along Sunspire Coast' },
    { k: 'catch', n: 3, text: 'Catch Pokémon on Sunspire Coast' },
    rampage('Stop the rampaging Blastoise on the western beach', [-200, 480], 'blastoise', 'Blastoise'),
    { k: 'trainers', n: 3, text: 'Defeat trainers on Sunspire Coast' },
    rifts('Seal the strange rifts opening on the coast', [[-20, 500], [330, 490]], [['slowbro', 'starmie'], ['vaporeon', 'inteleon']]),
    { k: 'talk', who: 'marlow', text: 'Bring the Storm Cores to Captain Marlow', say: ['So these are the cursed things. Cold as the deep.', 'The old altar on Tide Shrine Isle can read them. Take my Lapras and sail out there.'], give: { take: 'core', mount: 'lapras', cash: 2500, heal: 1 } },
    { k: 'goto', at: [-70, 640], r: 30, text: 'Sail to Tide Shrine Isle', tip: 'Walk into deep water or press [E] at the shore to ride Lapras.', say: [{ who: 'Ancient Altar', text: '“When the crimson star wakes, six guardians shall hold its chains. Should the chains break, the Darkest Night returns.”' }, call('Six guardians! Zygarde, Mewtwo, Giratina, Articuno, Groudon… and Rayquaza. The star is driving them mad one by one.'), call('Calm each guardian and their light will break the next storm. Zygarde lies west, in Mirefen Marsh.')] },
    { k: 'rival', id: 'r2', text: `Find ${RIVAL} near the lighthouse`, say: ['I relit the lighthouse while you were splashing around. You’re welcome!', 'I’ve been training nonstop. Let’s see that rematch!'], win: ['Again?! Ugh. Fine. FINE.', 'Listen… I saw something huge and red moving inside the clouds. Be careful out there, okay?'], give: { open: 'swamp', cash: 3000, items: { ultra: 5 } } },
  ] },
  guardian({ id: 'c3', title: 'Heart of the Mire', sub: 'Mirefen Marsh', reg: 'swamp', lv: 20, place: 'Mirefen Marsh', at: 'stilt', w: 'sedge', wn: 'Warden Sedge', intro: 'Zygarde, keeper of balance, rages in the heart of the marsh.',
    hello: ['You crossed the storm? Then hope crosses with you.', 'Zygarde watches over all life here. Now the star’s poison clouds its mind, and a red seal bars the way to its hollow.', 'Bring me three Storm Cores to unravel the seal, and prove the marsh can trust you.'],
    cores: [[-600, 545], [-350, 560], [-520, 330]], guards: ['goodra', 'trevenant', 'toxtricity'],
    clues: [[[-590, 545], 'Beside the hermit’s hut, a cauldron bubbles with red mist. A note reads: “The cells flee the heart. Order is breaking.”'], [[-480, 455], 'Withered reeds form a perfect ring. At its center lies a single dim green scale.', 'scolipede'], [[-450, 330], 'Old claw marks on a cypress, far larger than any living thing in the marsh.']],
    ramp: [[-520, 520], 'goodra', 'Goodra'],
    mid: ['You have done much, but listen… the air itself is tearing.', 'Rifts have opened across the marsh, spilling out frenzied Pokémon. Seal them before they swallow Stiltwater.'],
    rifts: [[[-380, 470], ['toxtricity', 'zoroark']], [[-560, 470], ['trevenant', 'vaporeon']], [[-420, 560], ['scolipede', 'houndoom']]],
    duel: [['toxtricity', 'trevenant', 'venusaur'], ['Before I break the seal, I must know you can bear what lies beyond it.', 'Show me your strength.'], ['The marsh accepts you. So do I.']],
    back: ['Yes… these will do. The seal on the Heart of the Mire is broken.', 'When Zygarde scatters its cells, gather them before they return to it.'],
    boss: 'zygarde', bn: 'Zygarde', lair: 'the Heart of the Mire',
    after: ['The mire breathes again. Zygarde’s light has burned away the storm over Redrock Canyon.', 'A Luxray of the marsh wishes to carry you there. Travel east, beyond the river.'], reward: { open: 'canyon', mount: 'luxray', cash: 4000, items: { candy: 1 } } }),
  guardian({ id: 'c4', title: 'Mind over Redrock', sub: 'Redrock Canyon', reg: 'canyon', lv: 25, place: 'Redrock Canyon', at: 'outpost', w: 'dune', wn: 'Foreman Dune', intro: 'Mewtwo’s tormented thoughts echo through the canyon from atop Sun Mesa.',
    hello: ['Keep your voice down. Mewtwo hears everything from up on that mesa.', 'My crew unearthed murals showing the six guardians chaining something called Eternatus. Then the star woke up.', 'Help my people and bring three Storm Cores. I’ll rig a charge to crack that seal.'],
    cores: [[600, 345], [500, 128], [650, 30]], guards: ['tyranitar', 'krookodile', 'excadrill'],
    clues: [[[530, 125], 'At the mouth of the old mine, a mural shows six lights circling a jagged red shape.'], [[575, 320], 'The Titan’s Ribs hum faintly. Someone carved a warning into the bone: “It eats the power of guardians.”', 'excadrill'], [[560, 400], 'An abandoned survey camp. The last page of the journal is filled with one word: ETERNATUS.']],
    ramp: [[480, 290], 'tyranitar', 'Tyranitar'],
    mid: ['Bad news. My scouts saw holes ripping open in the canyon walls.', 'Pokémon are pouring out of them, mad as hornets. Shut those rifts down!'],
    rifts: [[[420, 310], ['krookodile', 'excadrill']], [[535, 190], ['aggron', 'houndoom']], [[450, 20], ['steelix', 'tyrantrum']]],
    duel: [['krookodile', 'excadrill', 'aggron'], ['Nobody goes up my mesa without proving they can take a hit.', 'Let’s see what you’ve got!'], ['Ha! Solid as bedrock. You’ll do.']],
    back: ['Charges set! The seal on Sun Mesa is dust.', 'Mewtwo fights with illusions. Watch for the golden glint of the real one.'],
    boss: 'mewtwo', bn: 'Mewtwo', lair: 'Sun Mesa',
    after: [{ who: 'Mewtwo', face: 'mon:mewtwo', text: '“You freed my mind, human. Eternatus feeds on our strength. Free the others.”' }, 'The whole canyon heard that. The storm over Gloomhollow, far to the west, has lifted.', 'And this Corviknight won’t leave your side. Looks like you’ve earned your wings!'], reward: { open: 'grave', mount: 'corviknight', cash: 5000, items: { candy: 1 } } }),
  guardian({ id: 'c5', title: 'The Rift Below', sub: 'Gloomhollow', reg: 'grave', lv: 30, place: 'Gloomhollow', at: 'hollow', w: 'vesper', wn: 'Keeper Vesper', intro: 'Beyond Whisperwood, Giratina strains against a rift between worlds.',
    hello: ['Few living souls visit Lantern Rest. Fewer still on purpose.', 'Giratina guards the boundary between worlds. The star is using it to tear that boundary open.', 'Gather the Storm Cores scattered among the graves.'],
    cores: [[-545, -50], [-650, 150], [-530, 220]], guards: ['gengar', 'chandelure', 'absol'],
    clues: [[[-535, -45], 'Beneath the Broken Belfry an epitaph reads: “Here rests the keeper of the third chain.”'], [[-640, 150], 'Cold air pours from the catacombs, carrying a sound like chains dragging over stone.', 'chandelure'], [[-525, 200], 'Fresh footprints lead in circles. Kai was here, searching for a way in.']],
    ramp: [[-540, 110], 'dragapult', 'Dragapult'],
    mid: ['The boundary grows thin. Rifts bloom among the graves like black flowers.', 'Close them, or Gloomhollow will fall into the other world.'],
    rifts: [[[-460, 20], ['gengar', 'absol']], [[-600, 200], ['ceruledge', 'mimikyu']], [[-520, -10], ['chandelure', 'annihilape']]],
    duel: [['mimikyu', 'chandelure', 'gengar'], ['The rift devours the faint of heart.', 'Face my spirits, and I will judge whether yours can endure.'], ['Your spirit burns steady. The dead will let you pass.']],
    pre: [{ k: 'rival', id: 'r3', text: `Stop ${RIVAL} before the crypt`, say: ['Stop right there. I’m going in first this time.', 'Everyone keeps talking about you. The hero of Skyreach. What about me?', 'I’ll prove I’m the stronger one!'], win: ['…I lost again.', 'I just wanted to matter, you know? Go on. Save Giratina. I’ll guard the road.'] }],
    back: ['The seal dissolves like mist. The way to the crypt is open.', 'If Giratina pulls you into its world, shatter the anchors that hold you there.'],
    boss: 'giratina', bn: 'Giratina', lair: 'Gloomhollow Crypt',
    after: ['The rift is closed. To the north, the storm over Frostfang Heights is fading.', 'Take this Houndoom. Its flame will keep you warm in the snow.'], reward: { open: 'snow', mount: 'houndoom', cash: 6000, items: { candy: 1 } } }),
  guardian({ id: 'c6', title: 'Crown of Frost', sub: 'Frostfang Heights', reg: 'snow', lv: 35, place: 'Frostfang Heights', at: 'lodge', w: 'bjorn', wn: 'Warden Bjorn', intro: 'An endless blizzard pours down from Articuno’s frozen throne.',
    hello: ['Ha! You made it through the pass! Come, warm yourself.', 'Articuno has called down a blizzard that could bury the whole valley.', 'Three Storm Cores fell in these snows. Fetch them and I’ll forge a path to the Crown.'],
    cores: [[-585, -222], [-478, -290], [-620, -330]], guards: ['abomasnow', 'weavile', 'froslass'],
    clues: [[[-480, -205], 'A frozen supply sled. Its cargo of lanterns was meant to guide climbers home.'], [[-590, -225], 'Inside the mouth of Glacier Hollow, red veins run through the blue ice like cracks in glass.', 'weavile'], [[-650, -310], 'A single enormous feather lies in the snow, still bitterly cold.']],
    ramp: [[-500, -215], 'baxcalibur', 'Baxcalibur'],
    mid: ['Hold on. Rifts are tearing through the blizzard itself!', 'If they reach the lodge we’re finished. Get out there and seal them!'],
    rifts: [[[-450, -190], ['weavile', 'abomasnow']], [[-620, -270], ['froslass', 'glaceon']], [[-640, -365], ['aurorus', 'ursaluna']]],
    duel: [['abomasnow', 'froslass', 'weavile', 'glaceon'], ['The Crown doesn’t forgive weakness. Neither will I!', 'Come on, show me your fire!'], ['Hah! You’ve got a furnace in you. Go on up.']],
    back: ['That’s the last of them. The seal on the Crown has cracked!', 'When the whiteout comes, find a warm updraft and stay in it.'],
    boss: 'articuno', bn: 'Articuno', lair: 'Frostfang Crown',
    after: ['Blue sky! I’d weep if my tears wouldn’t freeze.', 'Across the land, the storm around the Cinder Wastes has broken. Only Groudon and Rayquaza remain.'], reward: { open: 'volcano', cash: 7000, items: { candy: 1, st_ice: 1 } } }),
  guardian({ id: 'c7', title: 'The Waking Earth', sub: 'Cinder Wastes', reg: 'volcano', lv: 40, place: 'the Cinder Wastes', at: 'forge', w: 'ember', wn: 'Forgemaster Ember', intro: 'Groudon’s fury shakes the Cinder Wastes and threatens to bury Skyreach in fire.',
    hello: ['So you’re the one calming the guardians. You’ve got grit, I’ll give you that.', 'Groudon is feeding the volcano. If it blows, half of Skyreach goes with it.', 'Bring me three Storm Cores. I’ll smelt them into a key.'],
    cores: [[440, -150], [400, -330], [610, -170]], guards: ['volcarona', 'typhlosion', 'armarouge'],
    clues: [[[360, -232], 'The western road is split by a fresh fissure. Red light pulses deep below.'], [[440, -165], 'At the Magma Vent, the fifth chain lies half-melted in the rock. It is enormous.', 'houndoom'], [[550, -100], 'A scorched banner of the old wardens. Five links are drawn upon it, and a sixth above them all.']],
    ramp: [[540, -140], 'volcarona', 'Volcarona'],
    mid: ['Feel that tremor? Eternatus is getting desperate.', 'Rifts are splitting the wastes wide open. Seal every last one.'],
    rifts: [[[400, -215], ['houndoom', 'typhlosion', 'aggron']], [[500, -260], ['armarouge', 'delphox']], [[580, -200], ['charizard', 'chandelure']]],
    duel: [['typhlosion', 'armarouge', 'houndoom', 'charizard'], ['Groudon will melt anyone who isn’t tempered.', 'Into the forge with you!'], ['Now that’s good steel. Not a flaw in it.']],
    back: ['One key, fresh from the forge. The caldera seal won’t stand a chance.', 'When Groudon floods the floor with lava, get to safe ground fast.'],
    boss: 'groudon', bn: 'Groudon', lair: 'Cinder Caldera',
    after: ['Five guardians freed! Feel that? The ground is still.', call('The storm around Skyreach Summit is gone! Rayquaza is the last guardian. Come quickly!'), 'Take my Salamence. You’ll want speed for what’s coming.'], reward: { open: 'summit', mount: 'salamence', cash: 8000, items: { candy: 1 } } }),
  { id: 'c8', title: 'Sovereign of the Sky', sub: 'Skyreach Summit', reg: 'valley', lv: 45, intro: 'The last guardian, Rayquaza, circles the summit in a crimson rage.', steps: [
    { k: 'talk', who: 'prof', text: `Return to ${PROF} at Base Camp`, say: ['Five guardians calmed. You’ve done the impossible five times over.', 'Rayquaza holds the final chain. Once it is free, Eternatus will have nowhere left to hide.', { text: 'Are you prepared for what comes next?', choices: [{ t: 'I was born ready.', then: ['Ha! That’s the spirit.'] }, { t: 'I’m scared, but I’ll go.', then: ['Courage isn’t the absence of fear. Remember that up there.'] }] }, 'First, relight the three old beacons around the valley. Their light will guide Rayquaza back to itself.', 'Then stock up and climb. The ascent begins in the Ember Foothills.'], give: { items: { hyper: 5, revive: 3, ultra: 10 }, heal: 1 } },
    scout('Relight the old beacons of the valley', [[-280, -10], [-195, -170], [100, -100]], ['The beacon at Whisperwood Ruins flares to life. Far above, Rayquaza answers with a roar.', 'The shrine beacon catches. For a moment the crimson clouds thin.', 'The last beacon burns bright, lighting the way up the ascent.'], ['lucario', null, 'arcanine']),
    rifts('Seal the rifts guarding the foot of the mountain', [[150, -130], [60, -90]], [['garchomp', 'lucario', 'dragonite'], ['tyranitar', 'salamence', 'metagross']]),
    { k: 'trainers', n: 2, ids: ['t26', 't27'], text: 'Defeat the veterans on the Skyreach Ascent' },
    { k: 'rival', id: 'r4', text: `Meet ${RIVAL} below the summit`, say: ['Hey. I figured you’d come this way.', 'I’m not here to beat you to the top. I just want one honest battle before the end.', 'No excuses this time. Give me everything you’ve got!'], win: ['Ha… haha. That was the best battle of my life.', 'Go get ’em, champ. I’ll be right behind you.'], give: { heal: 1, cash: 8000 } },
    { k: 'boss', id: 'rayquaza', text: 'Calm Rayquaza atop Skyreach Summit' },
  ] },
  { id: 'c9', title: 'The Darkest Night', sub: 'Eternatus awakens', reg: 'valley', lv: 48, intro: 'With its chains broken, Eternatus rises from beneath the mountain.', steps: [
    { k: 'scene', id: 'awaken', text: 'Witness the awakening', say: [{ who: RIVAL, face: 'rival', text: 'The ground! The whole mountain is splitting open!' }, call('That’s Eternatus! It’s been feeding on the guardians all along!'), { who: RIVAL, face: 'rival', text: 'Here, let me patch up your team. The guardians are lending you their light. End this!' }], give: { heal: 1, items: { hyper: 5, revive: 3 } } },
    { k: 'boss', id: 'eternatus', text: 'Defeat Eternatus on Skyreach Summit' },
    { k: 'scene', id: 'finale', text: 'The storm breaks' },
  ] },
];

export const CREDITS = [
  ['Pokémon', '© Nintendo, Creatures Inc., GAME FREAK inc.', 'The Pokémon Company'],
  ['A free fan game', 'Made for fun and never for profit'],
  ['Built by', 'Grok 5 in Grok Build'],
  ['Starring', PROF, RIVAL, 'Farmer Hana · Captain Marlow · Warden Sedge', 'Foreman Dune · Keeper Vesper', 'Warden Bjorn · Forgemaster Ember'],
  ['3D Engine', 'three.js'],
  ['Models', 'nostalgia64.com', 'Trainer created with Meshy'],
  ['Pokédex Data, Artwork & Cries', 'PokeAPI'],
  ['Music', 'The composers of the Pokémon series', 'via ivymroow/pokemon-music-audio'],
  ['Sound Effects', 'Pokémon Essentials · Pokémon Reborn', 'PokéRogue · Freesound contributors'],
  ['Textures', 'Poly Haven'],
  ['Special Thanks', 'Everyone who keeps the Pokémon community alive'],
];
