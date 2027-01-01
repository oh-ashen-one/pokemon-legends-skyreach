// Converts source GLBs into compact game models with the standard clip roles.
// node tools/build_roster.mjs [ids...]   (OUT=dir to override output)
import { NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample, textureCompress, meshopt, simplify, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import { svMap, zaMap, lgMap, chMap } from './clipmap.mjs';

await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const SRC = JSON.parse(fs.readFileSync('work/x2/roster_src.json'));
const OUT = process.env.OUT || 'work/x2/out'; fs.mkdirSync(OUT, { recursive: true });
const KEEP_FLY = new Set('dragonite salamence articuno zapdos moltres noivern talonflame corviknight roaring-moon staraptor honchkrow altaria braviary aerodactyl yveltal skarmory pidgeot mewtwo giratina'.split(' '));
const SHOW = {}; const HIDE = { xerneas: /backinc/, yveltal: /eff_mesh/ };
const FIREMAT = { moltres: /^body_b$/ };
const TINT = { steelix: [0.55, 0.6, 0.7], skarmory: [0.8, 0.8, 0.85] };
const DROP = /^(beamEnd|swim|swimIdle)$/;

async function build(id) {
  const { src, game } = SRC[id];
  const doc = await io.read(src); doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  const root = doc.getRoot();
  for (const e of root.listExtensionsUsed()) if (/pointer|clearcoat|emissive_strength|unlit/.test(e.extensionName)) e.dispose();
  for (const node of root.listNodes()) {
    const vis = node.getExtension('KHR_node_visibility'); const n = node.getName();
    if (((vis && !vis.getVisible()) && !SHOW[id]?.test(n)) || HIDE[id]?.test(n)) { node.setMesh(null); node.setSkin(null); }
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
    if (FIREMAT[id]?.test(mat.getName())) mat.setName('fire_' + mat.getName());
    if (TINT[id] && !/eye/.test(mat.getName())) mat.setBaseColorFactor([...TINT[id], 1]);
    mat.setExtras({}); mat.setOcclusionTexture(null); mat.setNormalTexture(null); mat.setMetallicRoughnessTexture(null); mat.setMetallicFactor(metal); mat.setRoughnessFactor(metal ? 0.4 : 0.7);
    if (mat.getEmissiveTexture()) mat.setEmissiveFactor([1, 1, 1]); else mat.setEmissiveFactor([0, 0, 0]);
  }
  const anims = root.listAnimations(); const names = anims.map(a => a.getName());
  const dur = anims.map(a => Math.max(0, ...a.listSamplers().map(s => { const i = s.getInput().getArray(); return i[i.length - 1] || 0; })));
  let map;
  if (game === 'scarlet-violet') map = svMap(names, dur).m; else if (game === 'legends-za') map = zaMap(names); else if (game === 'champions') map = chMap(names); else map = lgMap(names);
  const air = !!map.air; delete map.air;
  for (const k of Object.keys(map)) if (DROP.test(k) || (/^(fly|hover)/.test(k) && !KEEP_FLY.has(id))) delete map[k];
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
  let verts = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) verts += p.getAttribute('POSITION').getCount();
  const steps = [prune({ keepLeaves: false, keepAttributes: false }), resample({ tolerance: 1.5e-3 }), dedup()];
  if (verts > 16000) steps.push(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 14000 / verts, error: 0.002 }));
  steps.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [768, 768], quality: 85 }), prune({ keepLeaves: false }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await doc.transform(...steps);
  const outp = `${OUT}/${id}.glb`; await io.write(outp, doc);
  return (fs.statSync(outp).size / 1e6).toFixed(2);
}
const ids = process.argv.length > 2 ? process.argv.slice(2) : fs.readFileSync('work/x2/pick.txt', 'utf8').trim().split(/\s+/);
for (const id of ids) { try { console.log(id, await build(id)); } catch (e) { console.log('ERR', id, e.message); } }
