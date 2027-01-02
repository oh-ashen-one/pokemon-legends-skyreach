// Renders converted models in headless Chrome through the game's loader and checks them.
//   node tools/x6r_preview.mjs check jobs.json      jobs: [{id, glb, dir}] -> dir/<id>.json + dir/<id>_<n>.png
//   node tools/x6r_preview.mjs sheet <dir> <outPrefix> [ids...]
//   node tools/x6r_preview.mjs art
//   node tools/x6r_preview.mjs dbg file.glb ...
import { chromium } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
import { build } from 'esbuild'; import sharp from 'sharp';
import { W, BASE, ROOT, readJSON, writeJSON, REQUIRED } from './x6r_lib.mjs';

export const SPECS = ['idle@0.3', 'idle@0.3@2.6', 'walk@0.4', 'attack@0.45', 'hit@0.3', 'faint@0.97'];

async function withPages(n, fn) {
  fs.mkdirSync(`${W}/tmp`, { recursive: true });
  const dir = fs.mkdtempSync(path.resolve(`${W}/tmp/chrome-`));
  const js = (await build({ entryPoints: ['tools/x6r_preview_page.js'], bundle: true, format: 'esm', write: false, logLevel: 'error', alias: { x4src: path.resolve(BASE) } })).outputFiles[0].contents;
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<html><body><script type="module" src="/pv.js"></script></body></html>'); }
    if (p === '/pv.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(js); }
    p = p.replace(/^\/n\d+/, ''); const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'model/gltf-binary' }); fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${srv.address().port}/`;
  let ctx; const cleanup = async () => { try { await ctx?.close(); } catch {} srv.closeAllConnections?.(); srv.close(); fs.rmSync(dir, { recursive: true, force: true }); };
  const onSig = () => cleanup().then(() => process.exit(1)); process.once('SIGINT', onSig); process.once('SIGTERM', onSig);
  try {
    ctx = await chromium.launchPersistentContext(dir, { ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }), headless: true, viewport: { width: 400, height: 400 },
      args: [...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
    const pages = [];
    for (let i = 0; i < n; i++) { const pg = i ? await ctx.newPage() : ctx.pages()[0] || await ctx.newPage(); pg.on('pageerror', e => console.log('PAGEERROR', e.message)); await pg.goto(url); await pg.waitForFunction('window.ready', null, { timeout: 60000 }); pages.push(pg); }
    return await fn(pages);
  } finally { process.off('SIGINT', onSig); process.off('SIGTERM', onSig); await cleanup(); }
}

async function artHist(id) {
  const f = `${W}/dex/${id}.png`; if (!fs.existsSync(f)) return null;
  const d = await sharp(f).resize(96, 96).ensureAlpha().raw().toBuffer(); const hist = new Array(13).fill(0); let n = 0, R = 0, G = 0, B = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; n++; const a = d[i] / 255, b = d[i + 1] / 255, c = d[i + 2] / 255; R += a; G += b; B += c;
    const mx = Math.max(a, b, c), mn = Math.min(a, b, c), dl = mx - mn;
    if (dl < 0.1) hist[12]++; else { let h = mx === a ? ((b - c) / dl) % 6 : mx === b ? (c - a) / dl + 2 : (a - b) / dl + 4; h = (h * 60 + 360) % 360; hist[Math.floor(h / 30) % 12]++; } }
  return { hist: hist.map(h => h / n), rgb: [R / n, G / n, B / n] };
}

export function judge(id, info) {
  const fail = [], warn = [];
  if (info.err) return { fail: ['load: ' + info.err], warn };
  const [sx, sy, sz] = info.size, big = Math.max(sx, sy, sz);
  const dex = readJSON(`${W}/dex/${id}.json`, null);
  if (big < 0.05 || big > 40) fail.push(`bounds ${big}`); else if (sy < 0.08) warn.push(`flat ${sy}`);
  if (dex) { const k = big / dex.height; info.ratio = +k.toFixed(2); if (k < 0.2 || k > 8) fail.push(`scale ratio ${k.toFixed(2)} vs dex height`); else if (k < 0.45 || k > 3.5) warn.push(`scale ratio ${k.toFixed(2)}`); }
  const core = Math.max(...info.core); if (core / big < 0.3) warn.push(`outlier geometry ${(core / big).toFixed(2)}`);
  if (info.min[1] < -0.35 * sy) warn.push(`below ground ${info.min[1]}`); if (info.min[1] > 1.5 * Math.max(sy, 0.5)) warn.push(`floats ${info.min[1]}`);
  const cx = (info.min[0] + info.max[0]) / 2, cz = (info.min[2] + info.max[2]) / 2; if (Math.hypot(cx, cz) > big * 0.6) warn.push('off centre');
  for (const an of REQUIRED) {
    const m = info.motion[an];
    if (!m) { fail.push(`no ${an}`); continue; }
    if (m.dur < 0.1) fail.push(`${an} too short`);
    if (!m.bones || m.disp < 0.002) fail.push(`${an} static`); else if (an !== 'idle' && m.disp < 0.02) warn.push(`${an} weak ${m.disp}`);
    const lim = dex?.shape === 'squiggle' ? 6 : 4; if (info.grow[an] > lim) fail.push(`${an} explodes x${info.grow[an]}`); else if (info.grow[an] > 2.5) warn.push(`${an} grows x${info.grow[an]}`);
  }
  for (const an of ['walk', 'run']) if (info.drift[an] > 0.6) warn.push(`${an} drift ${info.drift[an]}`);
  for (const an of ['attack', 'faint', 'hit']) if (info.drift[an] > 1.5) warn.push(`${an} drift ${info.drift[an]}`);
  for (const [k, p] of Object.entries(info.px)) { if (p.cover < 0.01) (k.startsWith('idle') ? fail : warn).push(`${k} empty render`); }
  const p = info.px[SPECS[0]];
  if (p) { if (p.sd < 0.03) warn.push('flat colour'); if (p.white > 0.85) warn.push('mostly white'); if (p.black > 0.7) warn.push('mostly black'); }
  if (info.colorDist > 0.6) warn.push(`colour differs from art ${info.colorDist}`);
  return { fail, warn };
}

export async function check(jobs, n = 4) {
  let i = 0, nonce = Date.now(); const out = {};
  await withPages(Math.min(n, jobs.length), pages => Promise.all(pages.map(async pg => {
    while (i < jobs.length) {
      const j = jobs[i++]; fs.mkdirSync(j.dir, { recursive: true });
      const key = `n${nonce++}/${j.glb.replace(/\.glb$/, '')}`;
      let res, tm; try { res = await Promise.race([pg.evaluate(a => window.check(...a), [key, j.specs || SPECS]), new Promise((_, no) => { tm = setTimeout(() => no(new Error('timeout')), 90000); })]); } catch (e) { res = { info: { err: e.message }, imgs: [] }; } finally { clearTimeout(tm); }
      const info = res.info;
      if (!info.err) { const a = await artHist(j.id); if (a) { const h = info.px[Object.keys(info.px)[0]].hist; const sm = H => H.map((v, k) => k === 12 ? v : v * 0.5 + 0.25 * H[(k + 1) % 12] + 0.25 * H[(k + 11) % 12]); const A = sm(a.hist), B = sm(h); info.colorDist = +(A.reduce((s, v, k) => s + Math.abs(v - B[k]), 0) / 2).toFixed(2); } }
      Object.assign(info, judge(j.id, info));
      res.imgs.forEach((im, k) => fs.writeFileSync(`${j.dir}/${j.id}_${k}.png`, Buffer.from(im.split(',')[1], 'base64')));
      writeJSON(`${j.dir}/${j.id}.json`, info); out[j.id] = info;
      if (info.fail.length || info.warn.length) console.log(j.id, info.fail.length ? 'FAIL ' + info.fail.join('; ') : '', info.warn.length ? 'warn ' + info.warn.join('; ') : '');
    }
  })));
  return out;
}

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
// Each row: artwork, then the rendered poses. Two models per row when compact.
export async function sheet(dir, prefix, ids, { per = 16, cell = 170, cols = [0, 2, 3, 5], across = 2, label = () => '' } = {}) {
  fs.mkdirSync(path.dirname(prefix), { recursive: true }); const files = [];
  const bw = cell * (cols.length + 1), bh = cell + 18;
  for (let s = 0; s * per < ids.length; s++) {
    const part = ids.slice(s * per, s * per + per); const comp = [];
    await Promise.all(part.map(async (id, k) => {
      const x0 = (k % across) * bw, y0 = Math.floor(k / across) * bh; const info = readJSON(`${dir}/${id}.json`, {});
      const art = `${W}/dex/${id}.png`;
      if (fs.existsSync(art)) comp.push({ input: await sharp(art).resize(cell - 20, cell - 20).png().toBuffer(), left: x0 + 10, top: y0 + 28 });
      for (let c = 0; c < cols.length; c++) { const f = `${dir}/${id}_${cols[c]}.png`; if (fs.existsSync(f)) comp.push({ input: await sharp(f).resize(cell, cell).png().toBuffer(), left: x0 + (c + 1) * cell, top: y0 + 18 }); }
      const txt = `${id} ${info.size ? 'h' + info.size[1].toFixed(2) : ''} ${label(id)} ${[...(info.fail || []), ...(info.warn || [])].join(', ')}`.slice(0, Math.floor(bw / 7));
      comp.push({ input: Buffer.from(`<svg width="${bw}" height="18"><rect width="100%" height="100%" fill="${info.fail?.length ? '#a00' : info.warn?.length ? '#750' : '#111'}"/><text x="4" y="14" font-family="Helvetica" font-weight="bold" font-size="13" fill="#fff">${esc(txt)}</text></svg>`), left: x0, top: y0 });
    }));
    const f = `${prefix}${String(s).padStart(2, '0')}.jpg`;
    await sharp({ create: { width: bw * across, height: bh * Math.ceil(part.length / across), channels: 3, background: '#66707c' } }).composite(comp).jpeg({ quality: 82 }).toFile(f); files.push(f);
  }
  return files;
}

// Art, shiny art and icon side by side.
export async function artSheets(ids, prefix, per = 64) {
  const A = `${W}/stage/assets/img`, c = 72, across = 8, bw = c * 3 + 8, bh = c + 14;
  for (let s = 0; s * per < ids.length; s++) {
    const part = ids.slice(s * per, s * per + per), comp = [];
    await Promise.all(part.map(async (id, k) => { const x = (k % across) * bw, y = Math.floor(k / across) * bh;
      for (const [i, d] of ['art', 'shiny', 'icon'].entries()) comp.push({ input: await sharp(`${A}/${d}/${id}.webp`).resize(c, c).png().toBuffer(), left: x + i * c, top: y + 14 });
      comp.push({ input: Buffer.from(`<svg width="${bw}" height="14"><text x="2" y="11" font-family="Helvetica" font-size="11" fill="#fff">${esc(id)}</text></svg>`), left: x, top: y }); }));
    await sharp({ create: { width: bw * across, height: bh * Math.ceil(part.length / across), channels: 3, background: '#55606c' } }).composite(comp).jpeg({ quality: 80 }).toFile(`${prefix}${s}.jpg`);
  }
}
if (process.argv[1] && path.resolve(process.argv[1]).endsWith('x6r_preview.mjs')) {
  const [cmd, ...a] = process.argv.slice(2);
  if (cmd === 'check') await check(readJSON(a[0]));
  else if (cmd === 'sheet') { const [dir, prefix, ...ids] = a; console.log(await sheet(dir, prefix, ids.length ? ids : fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)), process.env.FULL ? { cols: [0, 1, 2, 3, 4, 5], across: 1, per: 8, cell: 200 } : {})); }
  else if (cmd === 'art') await artSheets(Object.keys(readJSON(`${W}/stage/data/roster6.json`)), `${W}/sheets/art`);
  else if (cmd === 'dbg') await withPages(1, async ([pg]) => { for (const f of a) { console.log('#', f); for (const l of await pg.evaluate(k => window.dbg(k), f.replace(/\.glb$/, ''))) console.log(JSON.stringify(l)); } });

  else if (cmd === 'dbg2') await withPages(1, async ([pg]) => { let n = 0; for (const s of a) { const [f, an, t] = s.split(':'); console.log('#', s); for (const l of await pg.evaluate(x => window.dbg2(...x), [`n${n++}/${f.replace(/\.glb$/, '')}`, an, +t])) console.log(JSON.stringify(l)); } }); }
