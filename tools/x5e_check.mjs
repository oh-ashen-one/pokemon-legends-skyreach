// Checks every preset for shader errors, NaN/Inf pixels in the HDR scene buffer, and deterministic preset switching.
import { bundle, open } from './x5e_lib.mjs';
const file = process.env.BUNDLE || await bundle();
const SPOTS = [[10, 150, 0.35, 10.5], [-215, 112, 1, 10], [90, -70, -0.5, 17.8], [108, 190, -2.2, 7], [-470, 452, 1, 16.8], [-598, -261, 1, 11], [528, -194, -2.2, 14], [570, 196, -2.2, 22], [-128, 505, -2, 12], [-535, 102, 3.1, 19], [200, -215, 0.2, 13], [20, -330, 0, 12]];
let bad = 0;
for (const q of ['high', 'medium', 'low']) await open(async ({ page, errors }) => {
  const r = await page.evaluate(async ([SPOTS, q]) => {
    const g = game, w = g.world, gl = w.renderer.getContext(); const out = { nan: 0, black: [], counts: [] };
    for (const [i, [x, z, yaw, t]] of SPOTS.entries()) {
      dbg.tp(x, z, yaw); dbg.time(t); dbg.weather(i === 4 ? 'rain' : i === 10 ? 'storm' : 'clear'); g.timers = [];
      dbg.advance(0.5, 20, false); w.render();
      const rt = w.post.sceneRT, W = rt.width, H = rt.height, px = new Uint16Array(W * H * 4);
      w.renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
      let n = 0, z0 = 0; for (let k = 0; k < px.length; k += 4) { if ((px[k] & 0x7c00) === 0x7c00 || (px[k + 1] & 0x7c00) === 0x7c00 || (px[k + 2] & 0x7c00) === 0x7c00) n++; if (!(px[k] | px[k + 1] | px[k + 2])) z0++; }
      out.nan += n; if (n || z0 > W * H * 0.001) out.black.push([i, n, z0]);
      out.counts.push(w.grass.userData.scatter.children.map(m => m.geometry.instanceCount).join('/'));
    }
    const grab = () => { w.render(); w.post.frame = 0; w.water.fc = 0; w.water.lastP = null; w.render(); const b = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); gl.readPixels(0, 0, b.length / 4 / gl.drawingBufferHeight, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
    dbg.weather('clear'); dbg.tp(10, 150, 0.3); dbg.time(11); dbg.advance(0.5, 20, false);
    w.setQuality(q === 'low' ? 'high' : 'low'); w.setQuality(q); w.update(0); const a = grab(), ta = w.post.stats.tris; w.setQuality(q === 'low' ? 'high' : 'low'); w.render(); w.setQuality(q); const b = grab();
    let d = 0; for (let k = 0; k < a.length; k += 4) d += Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]); out.diff = d / (a.length / 2); out.same = ta === w.post.stats.tris;
    w.post.fx.distort = 1; w.render(); w.post.fx.distort = 0;
    // walking cost of streaming ground cover
    const c = w.camera.position.clone(); let worst = 0, tot = 0; for (let i = 0; i < 300; i++) { c.x += 0.25; c.z -= 0.2; const t0 = performance.now(); w.grass.userData.update(c); const e = performance.now() - t0; worst = Math.max(worst, e); tot += e; }
    out.stream = { avg: +(tot / 300).toFixed(3), worst: +worst.toFixed(1) };
    return out;
  }, [SPOTS, q]);
  const errs = errors.filter(e => /error|shader|webgl|invalid/i.test(e));
  const ok = !r.nan && !r.black.length && r.diff < 0.5 && r.same && !errs.length; if (!ok) bad++;
  console.log(ok ? 'PASS' : 'FAIL', q, JSON.stringify(r), errs.slice(0, 3).join(' | ').slice(0, 500));
}, { file, q, width: 960, height: 540 });
process.exitCode = bad ? 1 : 0;
