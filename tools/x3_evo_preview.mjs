// Renders contact sheets and measures model dimensions.
// node tools/x3_evo_preview.mjs <modelDir/> <tag> <anims,comma> <perSheet> ids...
import { withBrowser, waitReady } from './harness.mjs'; import fs from 'node:fs'; import { build } from 'esbuild';
const W = 'work/x3/evo'; fs.mkdirSync(`${W}/sheets`, { recursive: true });
await build({ entryPoints: ['tools/x3_evo_preview_page.js'], bundle: true, format: 'esm', outfile: `${W}/pv.out.js`, logLevel: 'warning' });
fs.writeFileSync(`${W}/pv.html`, `<html><base href="/"><body style="margin:0;overflow:hidden"><script type="module" src="${W}/pv.out.js"></script></body></html>`);
const [base, tag, anims, per, ...ids] = process.argv.slice(2); const A = anims.split(','); const all = {};
await withBrowser(async ({ page, url, errors }) => {
  await page.goto(`${url}/${W}/pv.html?s=${process.env.S || 256}`); await waitReady(page, errors);
  if (tag === 'dbg') { for (const id of ids) { console.log('#', id); for (const l of await page.evaluate(a => dbg(...a), [id, base])) console.log(JSON.stringify(l)); } return; }
  for (let i = 0; i < ids.length; i += +per) {
    const r = await page.evaluate(a => sheet(...a), [ids.slice(i, i + +per), base, A]); Object.assign(all, r.info);
    if (!process.env.NOIMG) fs.writeFileSync(`${W}/sheets/${tag}${i / per}.jpg`, Buffer.from(r.img.split(',')[1], 'base64'));
  }
});
if (tag !== 'dbg') fs.writeFileSync(`${W}/${tag}.json`, JSON.stringify(all));
