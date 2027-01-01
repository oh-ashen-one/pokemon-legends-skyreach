// Converts source GLBs for the evolution expansion into compact game models (512px textures, ~1 MB budget).
// node tools/x3_evo_build.mjs [ids...]   (OUT=dir to override output)
import { NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample, textureCompress, meshopt, simplify, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import { svMap, zaMap, lgMap } from './clipmap.mjs';

await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const W = 'work/x3/evo';
const SRC = JSON.parse(fs.readFileSync(`${W}/src.json`));
const OUT = process.env.OUT || `${W}/out`; fs.mkdirSync(OUT, { recursive: true });
const DROP = /^(beamEnd|swim|swimIdle)$/;
const BUDGET = 0.98e6;

// Gastly's gas cloud is a shader-driven shell that renders as a flat disc; replace it with one lumpy cloud on the same bone.
async function gastlySmoke(doc) {
  const root = doc.getRoot();
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
    const mat = p.getMaterial(); if (mat.getName() !== 'smoke') continue;
    const buf = p.getAttribute('POSITION').getBuffer(); const j0 = p.getAttribute('JOINTS_0').getElement(0, [])[0];
    let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const lobes = []; for (let i = 0; i < 46; i++) { const y = 1 - 2 * (i + 0.5) / 46, r = Math.sqrt(1 - y * y), a = i * 2.4; lobes.push([Math.cos(a) * r, y, Math.sin(a) * r, 0.08 + rnd() * 0.14, 7 + rnd() * 10]); }
    const rad = n => { let k = 0; for (const l of lobes) k = Math.max(k, l[3] * Math.exp((n[0] * l[0] + n[1] * l[1] + n[2] * l[2] - 1) * l[4])); return k; };
    const pt = n => { const k = 0.4 + rad(n); const back = n[2] > 0 ? 0.5 : 1; return [n[0] * k * 1.12, 0.35 + n[1] * k * 1.02, -0.1 + n[2] * k * back]; };
    const P = [], N = [], UV = [], I = []; const SU = 72, SV = 48;
    const dir = (u, v) => { const th = v / SV * Math.PI, fi = u / SU * Math.PI * 2; return [Math.sin(th) * Math.cos(fi), Math.cos(th), Math.sin(th) * Math.sin(fi)]; };
    for (let v = 0; v <= SV; v++) for (let u = 0; u <= SU; u++) {
      const n = dir(u, v), q = pt(n); P.push(...q);
      const vv = Math.min(SV - 0.5, Math.max(0.5, v)), A = pt(dir(u + 0.5, vv)), B = pt(dir(u - 0.5, vv)), C = pt(dir(u, vv + 0.5)), D = pt(dir(u, vv - 0.5));
      const e1 = A.map((x, i) => x - B[i]), e2 = C.map((x, i) => x - D[i]);
      let m = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; let l = Math.hypot(...m) || 1; m = m.map(x => x / l);
      if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0) m = m.map(x => -x);
      m = m.map((x, i) => x * 0.4 + n[i] * 0.6); l = Math.hypot(...m); N.push(...m.map(x => x / l));
      UV.push(0.5, 0.95 - Math.min(1, rad(n) / 0.2) * 0.9);
    }
    for (let v = 0; v < SV; v++) for (let u = 0; u < SU; u++) { const a = v * (SU + 1) + u, b = a + SU + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const cnt = P.length / 3, jj = new Uint16Array(cnt * 4), ww = new Float32Array(cnt * 4);
    for (let i = 0; i < cnt; i++) { jj[i * 4] = j0; ww[i * 4] = 1; }
    const acc = (t, arr) => doc.createAccessor().setType(t).setArray(arr).setBuffer(buf);
    for (const s of p.listSemantics()) p.setAttribute(s, null);
    p.setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(UV)))
      .setAttribute('JOINTS_0', acc('VEC4', jj)).setAttribute('WEIGHTS_0', acc('VEC4', ww)).setIndices(acc('SCALAR', new Uint16Array(I)));
    const px = Buffer.alloc(8 * 64 * 3);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 8; x++) { const m = 1 - y / 63, o = (y * 8 + x) * 3; px[o] = 62 + m * 70; px[o + 1] = 28 + m * 50; px[o + 2] = 96 + m * 90; }
    const t = doc.createTexture('smoke').setImage(await sharp(px, { raw: { width: 8, height: 64, channels: 3 } }).png().toBuffer()).setMimeType('image/png');
    mat.setBaseColorTexture(t).setAlphaMode('BLEND').setBaseColorFactor([1, 1, 1, 0.82]);
  }
}
const FIX = { gastly: gastlySmoke };

async function build(id, pass = 0) {
  const { src, game } = SRC[id];
  const doc = await io.read(src); doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  const root = doc.getRoot();
  if (FIX[id]) await FIX[id](doc);
  for (const e of root.listExtensionsUsed()) if (/pointer|clearcoat|emissive_strength|unlit/.test(e.extensionName)) e.dispose();
  for (const node of root.listNodes()) {
    const vis = node.getExtension('KHR_node_visibility');
    if (vis && !vis.getVisible()) { node.setMesh(null); node.setSkin(null); }
  }
  for (const e of root.listExtensionsUsed()) if (/visibility/.test(e.extensionName)) e.dispose();
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
    const mat = p.getMaterial();
    if (mat && mat.getBaseColorFactor()[3] < 0.05) { p.dispose(); continue; }
    for (const s of p.listSemantics()) if (/^(COLOR|TANGENT|_|TEXCOORD_[1-9]|JOINTS_[1-9]|WEIGHTS_[1-9])/.test(s)) p.setAttribute(s, null);
  }
  for (const mat of root.listMaterials()) {
    const ex = mat.getExtras() || {}; const fl = ex.floats || {};
    const metal = fl.MetallicLayer1 >= 0.9 && !/eye/.test(mat.getName()) ? 0.45 : 0;
    mat.setExtras({}); mat.setOcclusionTexture(null); mat.setNormalTexture(null); mat.setMetallicRoughnessTexture(null); mat.setMetallicFactor(metal); mat.setRoughnessFactor(metal ? 0.4 : 0.7);
    if (mat.getEmissiveTexture()) mat.setEmissiveFactor([1, 1, 1]); else mat.setEmissiveFactor([0, 0, 0]);
  }
  const anims = root.listAnimations(); const names = anims.map(a => a.getName());
  const dur = anims.map(a => Math.max(0, ...a.listSamplers().map(s => { const i = s.getInput().getArray(); return i[i.length - 1] || 0; })));
  let map;
  if (game === 'scarlet-violet') map = svMap(names, dur).m; else if (game === 'legends-za') map = zaMap(names); else map = lgMap(names);
  const air = !!map.air; delete map.air;
  for (const k of Object.keys(map)) if (DROP.test(k) || /^(fly|hover)/.test(k)) delete map[k];
  for (const k of ['idle', 'walk', 'attack', 'hit', 'faint']) if (map[k] === undefined) throw new Error('missing ' + k);
  const fb = { battle: 'idle', fidget: 'notice', run: 'walk', sleep: 'idle', wake: 'notice', eat: 'idle', roar: 'ranged', attack2: 'attack', ranged: 'attack', beamStart: 'ranged', beam: 'battle', hit2: 'hit', cheer: 'roar', notice: 'roar' };
  for (const k in fb) if (map[k] === undefined) map[k] = map[fb[k]] ?? map.idle;
  if (map.fidget === undefined) map.fidget = map.idle;

  const used = new Set(Object.values(map)); const alias = {}, first = {};
  for (const [role, i] of Object.entries(map)) { if (first[i]) alias[role] = first[i]; else { first[i] = role; anims[i].setName(role); } }
  anims.forEach((a, i) => { if (!used.has(i)) { a.listChannels().forEach(c => c.dispose()); a.listSamplers().forEach(s => s.dispose()); a.dispose(); } });
  let sceneRoot = root.listScenes()[0].listChildren()[0];
  if (/Catalogue/.test(sceneRoot.getName())) sceneRoot.setRotation([0, 0, 0, 1]);
  for (const a of root.listAnimations()) {
    for (const c of a.listChannels()) {
      const node = c.getTargetNode(); if (!node) { c.dispose(); continue; }
      const path = c.getTargetPath(); const s = c.getSampler(); const out = s.getOutput();
      const arr = out.getArray(); const n = out.getElementSize(); const cnt = out.getCount();
      if (path === 'translation' && /^(origin|chara_root)$/i.test(node.getName())) {
        const w = node.getParentNode()?.getWorldMatrix() || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
        const h = [0, 1, 2].filter(k => Math.abs(w[k * 4 + 1]) < 0.5);
        const d = h.map(k => arr[(cnt - 1) * 3 + k] - arr[k]);
        if (Math.hypot(...d) > 0.05 || /attack|faint|hit|walk|run|fly|ranged|roar/.test(a.getName())) {
          const copy = new Float32Array(arr);
          for (let f = 0; f < cnt; f++) for (const k of h) copy[f * 3 + k] = arr[k];
          s.setOutput(doc.createAccessor().setType('VEC3').setArray(copy).setBuffer(out.getBuffer()));
        }
        continue;
      }
      let constant = true;
      for (let f = 1; f < cnt && constant; f++) for (let k = 0; k < n; k++) if (Math.abs(arr[f * n + k] - arr[k]) > 1e-4) { constant = false; break; }
      if (constant && path !== 'weights') {
        const rest = path === 'translation' ? node.getTranslation() : path === 'rotation' ? node.getRotation() : node.getScale();
        let diff = 0; for (let k = 0; k < n; k++) diff = Math.max(diff, Math.abs(arr[k] - rest[k]));
        if (path === 'rotation') { let d2 = 0; for (let k = 0; k < 4; k++) d2 = Math.max(d2, Math.abs(arr[k] + rest[k])); diff = Math.min(diff, d2); }
        if (diff < 2e-3) c.dispose();
      }
    }
  }
  for (const a of root.listAnimations()) for (const s of a.listSamplers()) if (!s.listParents().some(p => p.propertyType === 'AnimationChannel')) s.dispose();
  sceneRoot.setExtras({ alias, air, v2: 1 });
  if (used.size < 12) throw new Error(`only ${used.size} distinct clips`);
  let verts = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) verts += p.getAttribute('POSITION').getCount();
  const boss = id === 'eternatus';
  const tex = boss ? 1024 : 512, tol = [1.5e-3, 3e-3, 5e-3, 8e-3][pass], cap = boss ? 24000 : [14000, 11000, 9000, 7000][pass];
  const steps = [prune({ keepLeaves: false, keepAttributes: false }), resample({ tolerance: tol }), dedup()];
  if (verts > cap * 1.1) steps.push(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: cap / verts, error: boss ? 0.001 : 0.002 + pass * 0.002 }));
  steps.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: boss ? 88 : 82 - pass * 4 }), prune({ keepLeaves: false }), meshopt({ encoder: MeshoptEncoder, level: pass ? 'high' : 'medium' }));
  await doc.transform(...steps);
  const outp = `${OUT}/${id}.glb`; await io.write(outp, doc);
  const size = fs.statSync(outp).size;
  if (!boss && size > BUDGET && pass < 3) return build(id, pass + 1);
  return `${(size / 1e6).toFixed(2)}MB clips=${root.listAnimations().length} verts=${verts} pass=${pass}${air ? ' AIR' : ''}`;
}
const ids = process.argv.length > 2 ? process.argv.slice(2) : fs.readFileSync('tools/x3_evo_roster.txt', 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => l.split(/\s+/)[0]);
for (const id of ids) { try { console.log(id, await build(id)); } catch (e) { console.log('ERR', id, e.message); } }
