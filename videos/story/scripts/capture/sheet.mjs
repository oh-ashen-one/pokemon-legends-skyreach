// node scripts/capture/sheet.mjs <dir> <outprefix> [from] [to]
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const sharp = createRequire(fs.existsSync(path.resolve('src/game.js')) ? path.resolve('package.json') : path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../../package.json'))('sharp');
const [dir, out, from = 0, to = 1e9] = process.argv.slice(2); const W = 400, H = 225, C = 4, N = 20;
const files = fs.readdirSync(dir).filter(f => f.endsWith('.jpg') && parseFloat(f) >= +from && parseFloat(f) <= +to).sort();
for (let s = 0; s * N < files.length; s++) { const part = files.slice(s * N, s * N + N); const comp = [];
  for (const [i, f] of part.entries()) { const left = (i % C) * W, top = Math.floor(i / C) * H; comp.push({ input: await sharp(`${dir}/${f}`).resize(W, H).toBuffer(), left, top }); comp.push({ input: Buffer.from(`<svg width="50" height="16"><rect width="50" height="16"/><text x="3" y="12" font-size="12" fill="yellow" font-family="Arial">${parseFloat(f)}</text></svg>`), left, top: top + H - 16 }); }
  await sharp({ create: { width: W * C, height: H * Math.ceil(part.length / C), channels: 3, background: '#000' } }).composite(comp).jpeg({ quality: 80 }).toFile(`${out}${s}.jpg`); console.log(`${out}${s}.jpg`); }
