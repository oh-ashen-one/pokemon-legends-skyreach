import sharp from 'sharp';
const [out, cols, S, ...files] = process.argv.slice(2); const c = +cols, s = +S;
const comp = await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).resize(s, s).toBuffer(), left: (i % c) * s, top: Math.floor(i / c) * s })));
await sharp({ create: { width: s * c, height: s * Math.ceil(files.length / c), channels: 3, background: '#000' } }).composite(comp).jpeg({ quality: 85 }).toFile(out);
