// Writes work/x6r/stage/data/extra.json: starter blurbs and where each new legendary appears.
// node tools/x6r_extra.mjs
import fs from 'node:fs';
import { SD, DEN_REGIONS, readJSON, loadGame, isLegend, isStarter, OLD_EVOS, mergeEvos } from './x6r_lib.mjs';

const { SPECIES } = await loadGame();
const R = readJSON(`${SD}/roster6.json`); const EV = mergeEvos(OLD_EVOS, readJSON(`${SD}/evos6.json`));
const has = id => !!(R[id] || SPECIES[id]);
const parent = {}; for (const f in EV) for (const e of EV[f]) parent[e.to] = f;

const STARTERS = [
  ['treecko', 'Cool-headed forest climber'], ['torchic', 'Small chick, fierce heart'], ['mudkip', 'Sturdy and unstoppable'],
  ['turtwig', 'Patient as an oak'], ['chimchar', 'Restless little acrobat'], ['piplup', 'Proud and a bit clumsy'],
  ['snivy', 'Calm, quick, and clever'],
  ['litten', 'Aloof, with hidden fire'], ['popplio', 'Cheerful bubble performer'],
  ['togepi', 'Luck in a shell'], ['trapinch', 'Future spirit of sand'], ['jangmo-o', 'Born to be brave'],
];

const HUNTS = [
  { id: 'ho-oh', name: 'Wings of the Rainbow', reg: 'volcano', intro: 'A rainbow has hung over the Cinder Wastes for three days without a drop of rain. Pilgrims say the guardian of the skies is near.',
    clues: ['A feather that burns in seven colors.', 'Green shoots rising from cold ash.', 'An old bell rings with no one near it.'], appear: 'The sky splits into color as Ho-Oh descends!', waves: ['talonflame|arcanine', 'braviary|ninetales'] },
  { id: 'kyurem', name: 'The Empty Vessel', reg: 'snow', intro: 'Shepherds on Frostfang Heights have found whole pastures frozen solid overnight. Something hollow and hungry stirs beneath the ice.',
    clues: ['A waterfall stopped mid-fall.', 'Claw furrows filled with black frost.', '“What remains when truth and ideals depart.”'], appear: 'The glacier shatters and Kyurem claws its way free!', waves: ['mamoswine|weavile', 'walrein|abomasnow'] },
  { id: 'jirachi', name: 'A Wish Upon a Star', reg: 'valley', intro: 'Children in Mirrorvale swear a falling star landed in the valley and began to sing. It will stay awake for only seven nights.',
    clues: ['Paper wishes tied to every branch.', 'A crater no wider than a teacup.', 'A lullaby drifting from the stones.'], appear: 'Jirachi opens its eyes and greets you with starlight!', waves: ['togekiss|clefable', 'xatu|gardevoir'] },
  { id: 'marshadow', name: 'The Stolen Shadow', reg: 'grave', intro: 'Travelers leave Gloomhollow without their shadows. One small, watchful fighter is said to collect them.',
    clues: ['Footprints that end at a bare wall.', 'A lantern that casts no shadow at all.', 'Your own shadow moves a moment too late.'], appear: 'Marshadow rises out of your shadow, fists raised!', waves: ['dusknoir|gengar', 'mienshao|lucario'] },
  { id: 'celebi', name: 'Keeper of the Grove', reg: 'valley', intro: 'The oldest shrine in Whisperwood has started to bloom out of season. Woodcutters hear a voice from another time.',
    clues: ['A sapling that grew a century overnight.', 'Footprints from a year not yet come.', 'Moss on the shrine glows softly green.'], appear: 'Time stands still as Celebi drifts out of the light!', waves: ['whimsicott|roserade', 'sceptile|venusaur'] },
  { id: 'necrozma', name: 'Devourer of Light', reg: 'canyon', intro: 'Noon in Redrock Canyon has turned to dusk. Miners speak of a black prism that drinks the sun.',
    clues: ['Glass gone dark from the inside.', 'A sundial with no shadow at noon.', 'Shards humming with stolen light.'], appear: 'The last light bends inward and Necrozma unfolds!', waves: ['cofagrigus|gengar', 'golurk|metagross'] },
];

const ROAM = ['raikou', 'entei', 'suicune', 'latias', 'latios', 'victini', 'cobalion', 'terrakion', 'virizion', 'enamorus'];
const DEN = { reshiram: 'volcano', zekrom: 'swamp', celebi: 'valley', zeraora: 'coast', cosmog: 'valley', cosmoem: 'canyon', solgaleo: 'volcano', lunala: 'grave', 'tapu-koko': 'coast',
  necrozma: 'snow', marshadow: 'grave', kyurem: 'snow', 'ho-oh': 'volcano', jirachi: 'valley', keldeo: 'swamp', genesect: 'swamp', regigigas: 'snow', 'tapu-lele': 'valley', 'tapu-bulu': 'swamp', 'tapu-fini': 'coast',
  regice: 'snow', regirock: 'canyon', registeel: 'canyon', mesprit: 'swamp', azelf: 'volcano', uxie: 'snow', 'wo-chien': 'swamp', 'type-null': 'grave', silvally: 'canyon' };
const BY_BIOME = { coast: 'coast', lake: 'coast', swamp: 'swamp', canyon: 'canyon', grave: 'grave', snow: 'snow', mountain: 'snow', volcano: 'volcano', foothills: 'volcano' };

const legends = Object.keys(R).filter(isLegend);
const wave = w => w.split('|').find(has);
const hunts = HUNTS.filter(h => R[h.id]).slice(0, 4).map(h => ({ ...h, waves: h.waves.map(wave) }));
const left = legends.filter(id => !hunts.some(h => h.id === id));
const roam = left.filter(id => ROAM.includes(id));
const dens = Object.fromEntries(DEN_REGIONS.map(r => [r, []]));
for (const id of left) if (!roam.includes(id)) dens[DEN[id] || BY_BIOME[R[id].biome] || 'valley'].push(id);
const starters = STARTERS.filter(([id]) => R[id] && !parent[id] && EV[id]);
for (const id of Object.keys(R)) if (isStarter(id) && !parent[id] && !starters.some(s => s[0] === id)) starters.push([id, 'Ready for any adventure']);

fs.writeFileSync(`${SD}/extra.json`, JSON.stringify({ starters, dens, hunts, roam }, null, 1) + '\n');
console.log(`${starters.length} starters, ${Object.values(dens).flat().length} in dens, ${hunts.length} hunts, ${roam.length} roaming`);
