// node tools/x5e_sheet.mjs out.jpg afterDir id1 id2 ...   (before | after rows)   env W=800 BEFORE=before
import sharp from 'sharp'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../work/x5/env'));
const [out, after, ...ids] = process.argv.slice(2); const before = process.env.BEFORE || 'before';
const W = +(process.env.W || 800), H = Math.round(W * 9 / 16), cols = +(process.env.COLS || 1);
const lab = (t, c) => Buffer.from(`<svg width="${W}" height="30"><rect width="${t.length * 10 + 20}" height="28" fill="${c}" fill-opacity=".72"/><text x="10" y="20" font-size="17" font-weight="bold" fill="white" font-family="Helvetica, Arial">${t}</text></svg>`);
const comp = [];
for (const [i, id] of ids.entries()) for (const [k, d] of [before, after].entries()) {
  const left = ((i % cols) * 2 + k) * W, top = Math.floor(i / cols) * H;
  comp.push({ input: await sharp(`${d}/${id}.jpg`).resize(W, H).toBuffer(), left, top }, { input: lab(`${k ? 'AFTER' : 'BEFORE'}  ${id}`, k ? '#1d4d2b' : '#000'), left, top });
}
await sharp({ create: { width: W * 2 * cols, height: H * Math.ceil(ids.length / cols), channels: 3, background: '#000' } }).composite(comp).jpeg({ quality: 86 }).toFile(out);
