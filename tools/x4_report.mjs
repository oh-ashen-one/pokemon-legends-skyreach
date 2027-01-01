// Writes work/x4/stage/data/report.json.
import fs from 'node:fs'; import path from 'node:path';
import { W, SA, SD, NEXT, readJSON } from './x4_lib.mjs';
const st = readJSON(`${W}/state.json`); const added = Object.keys(readJSON(`${SD}/roster4.json`));
const size = d => fs.readdirSync(d, { withFileTypes: true }).reduce((s, e) => s + (e.isDirectory() ? size(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
const sources = {}; for (const id of added) sources[st.src[id]] = (sources[st.src[id]] || 0) + 1;
const orig = new Set(NEXT.map(e => e.id));
const rep = { added, rejected: Object.entries(st.rejected).filter(([id]) => orig.has(id)).map(([id, reason]) => ({ id, reason })), replaced: st.replaced, sources, totalMB: +(size(SA) / 1e6).toFixed(1) };
fs.writeFileSync(`${SD}/report.json`, JSON.stringify(rep, null, 1) + '\n');
const mb = d => (size(`${SA}/${d}`) / 1e6).toFixed(1);
console.log(`${added.length} added, ${rep.rejected.length} rejected, ${rep.totalMB} MB (models ${mb('models')}, art ${mb('img/art')}, shiny ${mb('img/shiny')}, icons ${mb('img/icon')}, cries ${mb('audio/cries')})`, sources);
