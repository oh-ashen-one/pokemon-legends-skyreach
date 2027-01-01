// Builds src/roster3.json and src/evos.json and copies models, art, icons and shiny art for the evolution expansion.
// node tools/x3_evo_gen.mjs   (NOASSETS=1 to only rewrite the JSON)
import fs from 'node:fs'; import sharp from 'sharp';
import { W, readJSON, kebab, loadGame } from './x3_evo_data.mjs';

const { MOVES, SPECIES, REGIONS, BEHAVIORS, BASE_IDS } = await loadGame();
const dims = readJSON(`${W}/sheet.json`);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

async function hue(file) { // dominant hue of an artwork
  const { data } = await sharp(file).resize(64, 64).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); let x = 0, y = 0;
  for (let i = 0; i < data.length; i += 4) { if (data[i + 3] < 200) continue; const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < 0.12) continue;
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= Math.PI / 3; x += Math.cos(h) * d; y += Math.sin(h) * d; }
  return Math.atan2(y, x);
}
async function shinyHue(a, b) { let d = await hue(b) - await hue(a); d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 0.9) d = (d < 0 ? -1 : 1) * 1.9; return +d.toFixed(2); }
const art = (src, dst) => sharp(src).resize(400, 400).webp({ quality: 85 }).toFile(dst);

// ---------------- evolutions ----------------
const lv = (to, lv) => ({ to, lv }), stone = (to, stone) => ({ to, stone }), at = (to, lv, time) => ({ to, lv, time });
const EVOS = {
  bulbasaur: [lv('ivysaur', 16)], ivysaur: [lv('venusaur', 32)],
  charmander: [lv('charmeleon', 16)], charmeleon: [lv('charizard', 36)],
  squirtle: [lv('wartortle', 16)], wartortle: [lv('blastoise', 36)],
  pikachu: [stone('raichu', 'thunder')],
  vulpix: [stone('ninetales', 'fire')],
  growlithe: [stone('arcanine', 'fire')],
  abra: [lv('kadabra', 16)], kadabra: [lv('alakazam', 36)],
  machop: [lv('machoke', 18)], machoke: [lv('machamp', 36)],
  slowpoke: [lv('slowbro', 28)],
  gastly: [lv('haunter', 18)], haunter: [lv('gengar', 36)],
  scyther: [lv('scizor', 30)],
  magikarp: [lv('gyarados', 20)],
  eevee: [stone('vaporeon', 'water'), stone('jolteon', 'thunder'), stone('flareon', 'fire'), at('espeon', 22, 'd'), at('umbreon', 22, 'n'), stone('leafeon', 'leaf'), stone('glaceon', 'ice'), stone('sylveon', 'shiny')],
  dratini: [lv('dragonair', 20)], dragonair: [lv('dragonite', 40)],
  cyndaquil: [lv('quilava', 15)], quilava: [lv('typhlosion', 36)],
  mareep: [lv('flaaffy', 15)], flaaffy: [lv('ampharos', 32)],
  sneasel: [at('weavile', 26, 'n'), at('sneasler', 26, 'd')],
  houndour: [lv('houndoom', 24)],
  larvitar: [lv('pupitar', 20)], pupitar: [lv('tyranitar', 40)],
  ralts: [lv('kirlia', 16)], kirlia: [lv('gardevoir', 32), stone('gallade', 'dawn')],
  bagon: [lv('shelgon', 20)], shelgon: [lv('salamence', 40)],
  beldum: [lv('metang', 20)], metang: [lv('metagross', 40)],
  shinx: [lv('luxio', 15)], luxio: [lv('luxray', 32)],
  gible: [lv('gabite', 20)], gabite: [lv('garchomp', 40)],
  riolu: [at('lucario', 22, 'd')],
  zorua: [lv('zoroark', 28)],
  larvesta: [lv('volcarona', 30)],
  froakie: [lv('frogadier', 16)], frogadier: [lv('greninja', 36)],
  charcadet: [stone('armarouge', 'fire'), stone('ceruledge', 'dusk')],
};

// ---------------- roster ----------------
const out = {};
for (const line of fs.readFileSync('tools/x3_evo_roster.txt', 'utf8').split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [l, r] = line.split('|'); const [id, biome, rarity, behavior, temper, time, target] = l.trim().split(/\s+/);
  const D = readJSON(`${W}/dex/${id}.json`), L = readJSON(`${W}/learn/${id}.json`), dim = dims[id];
  if (!REGIONS[biome] || !BEHAVIORS[behavior]) throw new Error(id + ' bad biome/behavior');
  const moves = r.trim().split(/\s+/);
  if (new Set(moves).size !== 4) throw new Error(id + ' needs 4 distinct moves');
  for (const m of moves) { if (!MOVES[m]) throw new Error(`${id} bad move ${m}`); if (!L.all[kebab(m)]) console.log('note:', id, 'borrows', m); }
  moves.sort((a, b) => MOVES[a].power - MOVES[b].power);
  const [sx, sy, sz] = dim.size, boss = id === 'eternatus';
  const scale = +(+target / sy).toFixed(2);
  const radius = boss ? 3.2 : +clamp(Math.max(Math.min(sx, sy * 1.2) * 0.8, sz * 0.6, sy * 0.6) * scale * 0.55, 0.45, 1.2).toFixed(2);
  const e = { name: D.name, dex: D.dex, types: D.types, stats: D.stats, height: D.height, weight: D.weight, genus: D.genus, flavor: D.flavor, rate: D.rate, biome, rarity, behavior, temper, time, moves, scale, radius, speed: +clamp(3.5 + D.stats[5] / 16, 4, 12).toFixed(1) };
  if (boss) e.final = true;
  if (dim.air) e.air = true;
  e.hue = await shinyHue(`${W}/dex/${id}.png`, `${W}/dex/${id}_shiny.png`);
  out[id] = e;
  if (process.env.NOASSETS) continue;
  fs.copyFileSync(`${W}/out/${id}.glb`, `assets/models/${id}.glb`);
  await art(`${W}/dex/${id}.png`, `assets/img/art/${id}.webp`);
  await art(`${W}/dex/${id}_shiny.png`, `assets/img/shiny/${id}.webp`);
  await sharp(`${W}/dex/${id}_icon.png`).trim().resize(160, 160, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 85 }).toFile(`assets/img/icon/${id}.webp`);
}
if (!process.env.NOASSETS) for (const id of BASE_IDS) await art(`${W}/dex/${id}_shiny.png`, `assets/img/shiny/${id}.webp`);

// Every direct evolution between two species in the game must be covered.
const has = id => !!(out[id] || SPECIES[id]);
const seen = new Set();
for (const id of new Set([...Object.keys(SPECIES), ...Object.keys(out)])) {
  const ch = readJSON(`${W}/learn/${id}.json`).chain; if (seen.has(ch)) continue; seen.add(ch);
  const walk = (n, from) => { const s = n.species.name;
    if (has(s) && from && !EVOS[from]?.some(e => e.to === s)) throw new Error(`missing evolution ${from} -> ${s}`);
    for (const c of n.evolves_to) walk(c, has(s) ? s : from); };
  walk(readJSON(`${W}/chain/${ch}.json`).chain, null);
}
for (const [from, list] of Object.entries(EVOS)) for (const e of list) if (!has(from) || !has(e.to)) throw new Error(`unknown species in ${from} -> ${e.to}`);

const fmt = o => '{\n' + Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n') + '\n}\n';
fs.writeFileSync('src/roster3.json', JSON.stringify(out).replace(/\},"/g, '},\n"'));
fs.writeFileSync('src/evos.json', fmt(EVOS));
for (const id in out) console.log(id.padEnd(11), 'scale', out[id].scale, 'h', (out[id].scale * dims[id].size[1]).toFixed(2), 'len', (out[id].scale * Math.max(...dims[id].size)).toFixed(2), 'r', out[id].radius, out[id].moves.join(' '));
console.log(Object.keys(out).length, 'species,', Object.values(EVOS).flat().length, 'evolutions');
