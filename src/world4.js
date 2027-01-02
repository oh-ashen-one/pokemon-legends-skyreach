// Towns, extra route trainers, raid dens and invasions for the expanded world.
import SITES4 from './sites4.json';
import EXTRA6 from './extra6.json';

// style drives the buildings in props4.town().
const town = (id, name, reg, lv, style, sub, shop, folk) => { const [x, z] = SITES4[id]; return { id, name, reg, lv, style, sub, shop, folk, x, z, r: 24, x4: true }; };
export const TOWNS = [
  town('w_lake', 'Mirrorvale', 'valley', 14, 'lake', 'A fishing town below Mirror Lake', ['Angler Supply Mae', 'Tackle, bait, and the occasional treasure!'], [
    ['Mayor Odell', 'gentleman', ['Welcome to Mirrorvale! Our lake has reflected the summit for a thousand years.', 'The fishermen say the water hums since you started calming guardians.', 'We can see red light on the lake at night. End this for us.', 'Mirrorvale will name a pier after you. A small one, but still.']],
    ['Lark', 'lass', ['Have you seen the gym near Base Camp? Erika’s flowers are gorgeous.', 'Sometimes a giant Pokémon stomps through the fields. Beat it for amazing prizes!', 'The raid dens glow pink when a legendary shows up.', 'I’m going to challenge the League someday.']],
    ['Old Pike', 'fisher', ['Lapras used to sing here at dawn.', 'Rain brings out Pokémon you never see on sunny days.', 'Caught nothing but nerves today.', 'The singing’s back. Hear that?']]]),
  town('w_wood', 'Thornwick', 'valley', 16, 'wood', 'A lantern village deep in Whisperwood', ['Herbalist Rue', 'Remedies from the deep woods.'], [
    ['Warden Briar', 'ranger', ['Thornwick keeps watch between the forest and the marsh.', 'The trees lean away from the summit these days.', 'Hold fast. The forest is on your side.', 'The owls are back in the old oaks.']],
    ['Moss Jr.', 'bugcatcher', ['Different Pokémon live in different parts of the woods. Keep walking to find new ones!', 'Some only come out at dawn or dusk.', 'I saw a Beedrill the size of a house. Okay, a shed.', 'Bug catching is officially safe again.']],
    ['Sage Ilse', 'beauty', ['Elder Fuji at Base Camp knows where the legends sleep.', 'Every few minutes the forest changes its cast. Wait and watch.', 'Strange lights move through the canopy.', 'Peace suits these woods.']]]),
  town('w_ember', 'Cinderhold', 'valley', 24, 'ember', 'A crossroads town on the canyon road', ['Trader Cask', 'Caravan goods from every corner of Skyreach!'], [
    ['Caravan Master Doran', 'tamer', ['Every road east runs through Cinderhold.', 'Trade’s flowing again now that the storms are breaking.', 'My Tauros won’t go near the mountain.', 'Best trading season in a decade!']],
    ['Riff', 'rocker', ['This town needs a soundtrack. A loud one.', 'I wrote a power ballad about your battles.', 'Working on the final track. It’s called “Please Win.”', 'Victory tour! You’re headlining.']],
    ['Scout Tam', 'birder', ['From up here you can spot giants from miles off.', 'Watch the sky for pink beams. That’s a raid den waking up.', 'The Staraptor are restless.', 'Clear skies in every direction.']]]),
  town('w_east', 'Coralreach', 'coast', 18, 'coast', 'Sun-bleached cottages on the eastern shore', ['Shell Seller Nia', 'Fresh from the tide pools!'], [
    ['Harbormaster Juno', 'captain', ['Coralreach is quieter than the harbor. Usually.', 'Folks say Lugia sleeps somewhere past the reef.', 'The tides have been strange all week.', 'The sea’s never been this blue.']],
    ['Kai’s Fan Club President', 'lass', ['Do you know Kai? Kai is SO cool.', 'I guess you’re pretty cool too.', 'Is it true you and Kai team up?', 'I started a second fan club. For you.']],
    ['Diver Sol', 'maniac', ['I’m cataloguing every shell on this beach.', 'Water Pokémon crowd the shore when it rains.', 'Even the Cloyster are nervous.', 'Nine hundred shells and counting!']]]),
  town('w_fen', 'Gloamfen', 'swamp', 23, 'fen', 'Stilt houses where the wisps gather', ['Bog Witch Mabel', 'Potions, tonics, and things that glow.'], [
    ['Elder Sump', 'elder-m', ['Few find Gloamfen. Fewer leave with dry boots.', 'The wisps have calmed since you came through.', 'Something old sleeps under the mire.', 'Stay for supper. Don’t ask what’s in it.']],
    ['Nettle', 'maniac', ['Fog brings out the spooky ones!', 'Toxicroak venom makes a fine tea. For Toxicroak.', 'My specimens keep staring north.', 'The marsh is thriving!']],
    ['Wisp-Keeper Ash', 'channeler', ['Follow the green lights and you’ll be safe.', 'The red-robed ones frightened even the ghosts.', 'The lights burn low tonight.', 'Every wisp is home.']]]),
  town('w_oasis', 'Mirage Wells', 'canyon', 28, 'oasis', 'An oasis market hidden in the canyon', ['Merchant Zahir', 'Cool water and rare wares, traveler.'], [
    ['Sheikha Amara', 'beauty', ['Mirage Wells welcomes all who cross the dust.', 'The caravans speak highly of you.', 'Even here we feel the mountain tremble.', 'Your name is sung in the market now.']],
    ['Prospector Gil', 'worker', ['Pink diamonds in the deep veins. I swear it!', 'Ground types love a clear, dry day.', 'The rocks keep shifting on their own.', 'Struck gold! Well, a Nugget.']],
    ['Dancer Lio', 'rocker', ['The oasis comes alive after sunset.', 'Storms call the dragons out.', 'Nobody’s dancing while that star hangs there.', 'Tonight the whole town dances!']]]),
];

// [id, name, model, at, reg, lv, team, hi, lose]
const T = (i, name, model, at, reg, lv, team, hi, lose) => ({ id: 'u' + i, name, model, at, reg, lv, team, hi, lose, after: 'That was a great match. Let’s go again sometime!', x4: true });
export const TRAINERS4 = [
  T(1, 'Lass June', 'lass', ['coast', 0.35], 'valley', 12, ['clefable', 'wigglytuff'], 'You look strong! Battle me?', 'My cuties!'),
  T(2, 'Bird Keeper Ari', 'birder', ['circle', 0.3], 'valley', 13, ['pidgeot', 'corviknight'], 'My birds spotted you a mile off!', 'Clipped my wings!'),
  T(3, 'Rancher Bo', 'worker', ['hamlet', 0.75], 'valley', 14, ['tauros', 'rapidash'], 'Yeehaw! Let’s wrangle!', 'Thrown clean off!'),
  T(4, 'Gentleman Percy', 'gentleman', ['coast', 0.7], 'valley', 14, ['persian', 'lopunny'], 'A gentleman never refuses a duel.', 'Most humbling.'),
  T(5, 'Bug Maniac Kit', 'maniac', ['grove', 0.2], 'valley', 15, ['beedrill', 'vespiquen', 'pinsir'], 'Behold my swarm!', 'Squashed flat!'),
  T(6, 'Rocker Jett', 'rocker', ['canyonN', 0.3], 'valley', 18, ['manectric', 'pawmot', 'mabosstiff'], 'Turn it up to eleven!', 'Amp’s blown!'),
  T(7, 'Tamer Rhea', 'tamer', ['shrine', 0.5], 'valley', 20, ['ursaring', 'kangaskhan', 'pyroar'], 'My beasts smell fear!', 'Tamed… by you?'),
  T(8, 'Beauty Celeste', 'beauty', ['shoreE', 0.4], 'coast', 17, ['azumarill', 'gastrodon', 'golduck'], 'Care for a seaside spar?', 'Washed up!'),
  T(9, 'Swimmer Dash', 'ace-m', ['shoreE', 0.85], 'coast', 18, ['floatzel', 'palafin', 'samurott'], 'Last one to lose buys ice cream!', 'Glub glub.'),
  T(10, 'Lass Marina Jr.', 'lass', ['shore', 0.5], 'coast', 17, ['quaquaval', 'cloyster'], 'The tide is on my side!', 'Ebb tide…'),
  T(11, 'Burglar Sly', 'burglar', ['grove', 0.8], 'swamp', 23, ['muk', 'arbok', 'seviper'], 'Hand over your wallet!', 'I’ll go straight! Probably!'),
  T(12, 'Hex Fan Morla', 'channeler', ['marsh', 0.75], 'swamp', 24, ['amoonguss', 'dragalge', 'eelektross'], 'The bog chose you as my opponent.', 'The bog was wrong.'),
  T(13, 'Collector Fitch', 'maniac', ['witch', 0.85], 'swamp', 24, ['quagsire', 'toxicroak', 'goodra'], 'Rare specimens only!', 'My collection!'),
  T(14, 'Ruin Maniac Hob', 'hiker', ['gorge', 0.12], 'canyon', 27, ['garganacl', 'hippowdon', 'donphan'], 'Dig in!', 'Buried!'),
  T(15, 'Roughneck Vic', 'brawler', ['gorge', 0.6], 'canyon', 28, ['scrafty', 'marowak', 'golem'], 'Outta my canyon!', 'Rattled!'),
  T(16, 'Tamer Zara', 'tamer', ['gorge', 0.72], 'canyon', 29, ['haxorus', 'nidoqueen', 'krookodile'], 'Face the fury of the dunes!', 'Impossible!'),
  T(17, 'Medium Opal', 'psychic', ['hollowS', 0.8], 'grave', 34, ['banette', 'mismagius', 'sableye'], 'The cards foretold your defeat.', 'I must reshuffle.'),
  T(18, 'Burglar Graves', 'burglar', ['belfry', 0.7], 'grave', 34, ['gholdengo', 'drifblim', 'spiritomb'], 'Finders keepers, even in a graveyard!', 'Cursed loot!'),
  T(19, 'Gentleman Crow', 'gentleman', ['hollow', 0.8], 'grave', 35, ['aegislash', 'grimmsnarl', 'meowstic'], 'Shall we duel beneath the dead moon?', 'Elegantly done.'),
  T(20, 'Skier Freya', 'ace-f', ['frost', 0.95], 'snow', 38, ['glalie', 'cetitan', 'frosmoth'], 'Race you? No? Battle then!', 'Wipeout!'),
  T(21, 'Bird Keeper Hal', 'birder', ['climb', 0.15], 'snow', 39, ['altaria', 'skarmory', 'noivern'], 'These peaks belong to the sky!', 'Grounded!'),
  T(22, 'Veteran Ingrid', 'beauty', ['climb', 0.55], 'snow', 40, ['beartic', 'iron-bundle', 'baxcalibur', 'weavile'], 'Only the coldest hearts climb this high.', 'You melted my resolve.'),
  T(23, 'Firebreather Kade', 'tamer', ['cinder', 0.9], 'volcano', 43, ['torkoal', 'pyroar', 'emboar'], 'Breathe in the flames!', 'All smoke!'),
  T(24, 'Rocker Blitz', 'rocker', ['cinderW', 0.9], 'volcano', 44, ['magnezone', 'skeledirge', 'cinderace', 'salazzle'], 'This stage is ON FIRE!', 'Encore denied!'),
  T(25, 'Dragon Tamer Ignis', 'ace-m', ['caldera', 0.7], 'volcano', 45, ['dragapult', 'hydreigon', 'haxorus', 'tyrantrum'], 'Dragons forged in magma!', 'Extinguished!'),
  T(26, 'Veteran Sora', 'ace-f', ['asc', 0.2], 'valley', 46, ['hawlucha', 'medicham', 'roserade', 'slaking'], 'One more challenger for the summit?', 'The summit awaits you.'),
];

// Legendary raid dens. Each den cycles through its pool.
export const DENS = {
  valley: { site: 'r_valley', ch: 2, pool: ['meloetta', 'magearna', 'melmetal', 'zapdos', 'xerneas'] },
  coast: { site: 'r_coast', ch: 2, pool: ['tornadus', 'palkia', 'miraidon'] },
  swamp: { site: 'r_swamp', ch: 3, pool: ['regidrago', 'zygarde', 'zacian'] },
  canyon: { site: 'r_canyon', ch: 4, pool: ['ting-lu', 'koraidon', 'regieleki', 'dialga'] },
  grave: { site: 'r_grave', ch: 5, pool: ['spectrier', 'yveltal', 'hoopa'] },
  snow: { site: 's_snow', ch: 6, pool: ['glastrier', 'chien-pao', 'articuno'] },
  volcano: { site: 's_volcano', ch: 7, pool: ['chi-yu', 'moltres', 'heatran'] },
};
for (const r in EXTRA6.dens) DENS[r]?.pool.unshift(...EXTRA6.dens[r]);
export const RAID_ALLIES = [['Ranger Bryn', 'ranger', 'lucario'], ['Ace Nova', 'ace-f', 'gardevoir'], ['Tamer Goro', 'tamer', 'garchomp'], ['Veteran Lux', 'ace-m', 'metagross'], ['Lass Mimi', 'lass', 'sylveon'], ['Rocker Amp', 'rocker', 'toxtricity']];

// Giants that can invade each region.
export const GIANTS = {
  valley: ['snorlax', 'tauros', 'slaking', 'kangaskhan', 'ursaluna', 'beedrill', 'pidgeot'], coast: ['palafin', 'cetitan', 'cloyster', 'gastrodon', 'blastoise'],
  swamp: ['goodra', 'muk', 'amoonguss', 'trevenant', 'quagsire'], canyon: ['hippowdon', 'steelix', 'garganacl', 'donphan', 'tyranitar'],
  grave: ['drifblim', 'gengar', 'grimmsnarl', 'trevenant', 'gholdengo'], snow: ['cetitan', 'abomasnow', 'beartic', 'glalie', 'baxcalibur'], volcano: ['torkoal', 'emboar', 'aggron', 'charizard', 'tyrantrum'],
};
