import sharp from 'sharp';
const [out, cols = 2, ...files] = process.argv.slice(2); const c = +cols, W = c > 2 ? 640 : 800, H = W * 9 / 16;
const comp = await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).resize(W, H, { fit: 'cover' }).toBuffer(), left: (i % c) * W, top: Math.floor(i / c) * H })));
await sharp({ create: { width: W * c, height: H * Math.ceil(files.length / c), channels: 3, background: '#000' } }).composite(comp).jpeg({ quality: 85 }).toFile(out);
