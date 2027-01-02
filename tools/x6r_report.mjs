// Writes work/x6r/stage/data/report.json.
import fs from 'node:fs'; import path from 'node:path';
import { W, SA, SD, NEXT, readJSON } from './x6r_lib.mjs';
const st = readJSON(`${W}/state.json`); const added = Object.keys(readJSON(`${SD}/roster6.json`));
const size = d => fs.readdirSync(d, { withFileTypes: true }).reduce((s, e) => s + (e.isDirectory() ? size(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
const sources = {}; for (const id of added) sources[st.src[id]] = (sources[st.src[id]] || 0) + 1;
const orig = new Set(NEXT.map(e => e.id));
const rep = { added, rejected: Object.entries(st.rejected).filter(([id]) => orig.has(id)).map(([id, reason]) => ({ id, reason })), replaced: st.replaced, sources, totalMB: +(size(SA) / 1e6).toFixed(1) };
fs.writeFileSync(`${SD}/report.json`, JSON.stringify(rep, null, 1) + '\n');
const mb = d => (size(`${SA}/${d}`) / 1e6).toFixed(1);
console.log(`${added.length} added, ${rep.rejected.length} rejected, ${rep.totalMB} MB (models ${mb('models')}, art ${mb('img/art')}, shiny ${mb('img/shiny')}, icons ${mb('img/icon')}, cries ${mb('audio/cries')})`, sources);

// ---------- credits ----------
const { DB } = await import('./x6r_lib.mjs');
const NAMES = { 'sword-shield': 'Pokémon Sword and Shield', 'scarlet-violet': 'Pokémon Scarlet and Violet', 'legends-za': 'Pokémon Legends: Z-A', 'lets-go-eevee': "Pokémon: Let's Go, Pikachu! and Let's Go, Eevee!", 'pokemon-3d-api': 'Pokemon 3D API' };
const list = g => added.filter(id => st.src[id] === g).map(id => DB[id].name).join(', ');
const probe = readJSON(`${W}/probe.json`, {});
const md = ['# Credits for the sixth roster expansion', '', 'Pokémon and all related names, models, animations, artwork, and cries are the property of Nintendo, Creatures Inc., and GAME FREAK inc. This is a non-commercial fan project.', '', '## 3D models and animations', ''];
if (sources['sword-shield']) md.push(`- **${NAMES['sword-shield']}** (${sources['sword-shield']} models): converted from the Panda3D .egg exports in [rovenmelloul/Pokemon](https://github.com/rovenmelloul/Pokemon) (\`models/pokemon/\`). That repository states no license. Internal model numbers were matched to species with the table in [Gonzalooo/Scarlet-and-Violet-Randomizer](https://github.com/Gonzalooo/Scarlet-and-Violet-Randomizer).`);
for (const g of ['scarlet-violet', 'legends-za', 'lets-go-eevee']) if (sources[g]) md.push(`- **${NAMES[g]}** (${sources[g]} models): [Nostalgia64](https://www.nostalgia64.com/assets/pokemon-${g}/).`);
for (const id of added.filter(i => st.src[i] === 'pokemon-3d-api')) {
  const p = DB[id].api3d, c = probe[`3d/${p}`]?.credit || {};
  md.push(c.author ? `- **${DB[id].name}**: ["${c.title}"](${c.source}) by ${c.author}, via [Pokemon-3D-api/assets](https://github.com/Pokemon-3D-api/assets), under ${c.license}. The model was simplified, compressed, and its animations were trimmed and renamed.`
    : `- **${DB[id].name}**: [Pokemon-3D-api/assets](https://github.com/Pokemon-3D-api/assets) (\`models/opt/${p}\`). The file carries no author or license information. The repository has an MIT license and states that all 3D assets are the property of Nintendo, Creatures Inc., and GAME FREAK inc.`);
}
if (!added.some(id => st.src[id] === 'pokemon-3d-api' && probe[`3d/${DB[id].api3d}`]?.credit?.author)) md.push('', 'None of the models used here carries a Creative Commons or other attribution requirement.');
md.push('', 'All models were simplified and compressed, and their animations were trimmed and renamed. Per-model adjustments are listed in `tools/x6r_fixes.json`.', '',
  '## Data, artwork, and sound', '',
  '- [PokeAPI](https://github.com/PokeAPI/pokeapi): stats, types, learnsets, evolution chains, and Pokédex entries.',
  '- [PokeAPI/sprites](https://github.com/PokeAPI/sprites): artwork, shiny artwork, and icons.',
  '- [PokeAPI/cries](https://github.com/PokeAPI/cries): cries.',
  '- Selection ranking reused the 2020 Pokémon of the Year vote counts and Smogon usage statistics gathered for the previous expansion.', '',
  '## Models by source', '');
for (const g of Object.keys(sources).sort((a, b) => sources[b] - sources[a])) md.push(`**${NAMES[g] || g}** (${sources[g]}): ${list(g)}`, '');
fs.writeFileSync(`${W}/CREDITS.md`, md.join('\n'));
