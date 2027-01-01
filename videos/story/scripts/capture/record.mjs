// node scripts/capture/record.mjs [--preview] [--fps 30]
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import http from 'node:http'; import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..');
const GAME = [path.resolve(root, '../..'), process.env.GAME_DIR, path.resolve(root, '../pokemon-open-world')].find(d => d && fs.existsSync(path.join(d, 'src/game.js')));
const req = createRequire(GAME + '/package.json'); const esbuild = req('esbuild'); const { chromium } = req('playwright-core');
const args = process.argv.slice(2); const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const preview = args.includes('--preview'), dry = args.includes('--dry');
const fps = +opt('fps', preview || dry ? 20 : 30), every = +opt('every', 2), from = +opt('from', 0), to = +opt('to', 1e9);
const [W, H] = opt('size', '1280x720').split('x').map(Number); const scale = +opt('scale', preview ? 0.5 : 1.5);
const scratch = path.join(root, 'assets/scratch/capture'); fs.mkdirSync(scratch, { recursive: true });
await esbuild.build({ entryPoints: [path.join(here, 'main.js')], bundle: true, format: 'iife', outfile: path.join(scratch, 'rec.js'), alias: { game: GAME + '/src' }, nodePaths: [GAME + '/node_modules'], logLevel: 'error', target: 'es2020' });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((q, s) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p === '/__audio') { const f = fs.createWriteStream(path.join(scratch, 'audio.wav')); q.pipe(f); f.on('finish', () => s.end('ok')); return; }
  if (p === '/__log') { const f = fs.createWriteStream(path.join(scratch, 'audio.json')); q.pipe(f); f.on('finish', () => s.end('ok')); return; }
  if (p === '/') { s.writeHead(200, { 'content-type': 'text/html' }); return s.end(fs.readFileSync(GAME + '/index.html', 'utf8').replace('assets/game.js', '/rec.js')); }
  const f = p.startsWith('/rec.') ? path.join(scratch, p) : path.join(GAME, p);
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); s.end(d); });
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'poke-rec-'));
let ctx, ff;
try {
  ctx = await chromium.launchPersistentContext(dir, { ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }), headless: true, viewport: { width: W, height: H }, deviceScaleFactor: scale,
    args: [...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--hide-scrollbars'] });
  const page = ctx.pages()[0];
  page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text()) || m.type() === 'log') console.log(m.text().slice(0, 600)); });
  page.on('pageerror', e => console.log('PAGEERROR', e.stack));
  await page.goto(`http://127.0.0.1:${srv.address().port}/?fixedres=1${opt('only') ? '&only=' + opt('only') : ''}`);
  await page.waitForFunction('window.ready || window.failed', null, { timeout: 120000 });
  const failed = await page.evaluate('window.failed'); if (failed) throw new Error(failed);
  const cdp = await ctx.newCDPSession(page);
  const grab = async q => Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: q, optimizeForSpeed: true, clip: { x: 0, y: 0, width: W, height: H, scale } })).data, 'base64');
  const pv = path.join(scratch, 'preview' + (opt('only') ? '-' + opt('only') : ''));
  if (preview) { fs.rmSync(pv, { recursive: true, force: true }); fs.mkdirSync(pv); }
  else if (!dry) ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-vf', 'scale=in_range=full:out_range=tv', path.join(scratch, 'video.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t0 = Date.now(); let n = 0;
  for (;;) {
    const t = n / fps;
    if (t < from) { const k = Math.min(100, Math.round((from - t) * fps)); await page.evaluate(([k, dt]) => (async () => { for (let i = 0; i < k; i++) await rec.step(dt, false); })(), [k, 1 / fps]); n += k; continue; }
    if (dry || preview) {
      const k = Math.round(every * fps);
      const d = await page.evaluate(([k, dt, draw]) => (async () => { for (let i = 0; i < k && !rec.done; i++) await rec.step(dt, draw && i === k - 1); return rec.done; })(), [k, 1 / fps, preview]);
      n += k; if (d) break;
      if (preview) fs.writeFileSync(path.join(pv, String((n / fps).toFixed(1)).padStart(6, '0') + '.jpg'), await grab(70));
    } else {
      const d = await page.evaluate(dt => rec.step(dt).then(() => rec.done), 1 / fps); n++;
      if (d) break;
      if (!ff.stdin.write(await grab(92))) await new Promise(r => ff.stdin.once('drain', r));
      if (n % (fps * 10) === 0) console.log(`frame ${n} (${(n / ((Date.now() - t0) / 1000)).toFixed(1)} fps)`);
    }
    if (n / fps > to) break;
  }
  console.log('duration', (n / fps).toFixed(1));
  fs.writeFileSync(path.join(scratch, 'marks.json'), JSON.stringify(await page.evaluate('rec.marks')));
  if (ff) { ff.stdin.end(); await new Promise(r => ff.on('close', r)); console.log('audio events', await page.evaluate('rec.mix()')); }
  else if (args.includes('--mix')) console.log('audio events', await page.evaluate('rec.mix()'));
} finally { await ctx?.close(); srv.closeAllConnections(); srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
