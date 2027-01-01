// Packs a rock texture into one RGB map: RG normal xy, B normalized luminance.
import sharp from 'sharp';
const S = 1024;
for (const [src, out] of [['rock_face_03', 'crag'], ['aerial_rocks_02', 'crag2']]) {
  const d = await sharp(`work/r2/tex/${src}_diff.jpg`).resize(S, S).greyscale().raw().toBuffer();
  const n = await sharp(`work/r2/tex/${src}_nor_gl.jpg`).resize(S, S).removeAlpha().raw().toBuffer();
  const b = await sharp(d, { raw: { width: S, height: S, channels: 1 } }).blur(14).extractChannel(0).raw().toBuffer();
  let mean = 0; for (const v of d) mean += v; mean /= d.length; let sd = 0; for (const v of d) sd += (v - mean) ** 2; sd = Math.sqrt(sd / d.length);
  const o = Buffer.alloc(S * S * 3); const cl = v => Math.max(1, Math.min(255, Math.round(v)));
  for (let i = 0; i < S * S; i++) { o[i * 3] = n[i * 3]; o[i * 3 + 1] = n[i * 3 + 1]; o[i * 3 + 2] = cl(128 + ((d[i] - mean) * 0.6 + (d[i] - b[i]) * 0.8) / sd * 45); }
  await sharp(o, { raw: { width: S, height: S, channels: 3 } }).webp({ quality: 88 }).toFile(`assets/tex/${out}.webp`);
}
