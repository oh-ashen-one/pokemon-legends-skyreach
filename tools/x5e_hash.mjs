// Verifies that gameplay-relevant world data is identical before and after the environment pass.
import fs from 'node:fs';
import { W, bundle, open } from './x5e_lib.mjs';

async function hashes(orig) {
  const file = await bundle({ out: `${W}/probe_${orig ? 'a' : 'b'}.js`, orig, probe: true });
  const r = await open(({ page }) => page.evaluate(async () => {
    const T = dbg.TER, X = window.__x5e;
    const h = async d => { const b = typeof d === 'string' ? new TextEncoder().encode(d) : d; return [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(v => v.toString(16).padStart(2, '0')).join('').slice(0, 16); };
    const J = o => h(JSON.stringify(o));
    let np = ''; for (let x = -700; x < 700; x += 7) for (let z = -550; z < 680; z += 7) np += (T.nearPath(x, z, 6) ? 1 : 0) + '' + (T.biomeAt(x, z) || '');
    return {
      heights: await h(T.heights), splat: await h(T.splat), biomeA: await h(T.biomeA), biomeB: await h(T.biomeB),
      tallGrass: await J(T.tallGrass), trails: await J([T.trails, T.bridges, T.ascentPath, T.PATHS]), sites: await J([T.SITES, T.POIS, T.CLIFFS, T.L]),
      paths: await h(np), colliders: await J(X.colliders), nColliders: X.colliders.length, clearings: await J(X.clearings), extraTrees: await J(X.extraTrees),
      trees: game.world.veg.userData.treeCount,
    };
  }), { file, width: 640, height: 360 });
  fs.rmSync(file, { force: true }); fs.rmSync(file.replace('.js', '.css'), { force: true });
  return r;
}
const a = await hashes(true), b = await hashes(false);
let bad = 0;
for (const k in a) { const ok = a[k] === b[k]; if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', k, a[k], ok ? '' : b[k]); }
fs.writeFileSync(`${W}/hashes.json`, JSON.stringify({ before: a, after: b }, null, 1));
process.exitCode = bad ? 1 : 0;
