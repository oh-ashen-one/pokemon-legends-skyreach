import { NodeIO, Logger } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, textureCompress, meshopt, flatten, join, weld, transformMesh, getBounds } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'fs';
await MeshoptEncoder.ready;
const io = new NodeIO().setLogger(new Logger(1)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const L = { lighthouse: 'paldea-red-striped-lighthouse', chalet: 'paldea-blue-gabled-house', cottages: 'paldea-twin-orange-roof-cottages', townhouse: 'paldea-tilework-chimney-house', gate: 'paldea-iron-arch-gate', ruinwall: 'paldea-ruins-slit-window', ruinarch: 'paldea-ruins-low-stone-arch', statue: 'terarium-golden-flame-statue', bench: 'terarium-bench', stand: 'kitakami-farm-stand', crate: 'kitakami-wooden-produce-crate', stall: 'kitakami-festival-red-stall', house1: 'mossui-town-red-roof-house', house2: 'mossui-town-green-roof-house', house3: 'mossui-town-brown-roof-house', menhir: 'kitakami-mossy-standing-stone', tablet: 'paldea-inscribed-stone-monument', log: 'terarium-fallen-oak', stump: 'mossui-town-tree-stump', sign: 'kitakami-scenic-sign' };
for (const [k, n] of Object.entries(L)) {
  const src = fs.existsSync(`work/x2/env/${n}.glb`) ? `work/x2/env/${n}.glb` : `work/env/${n}.glb`;
  const doc = await io.read(src); doc.setLogger(new Logger(1)); const root = doc.getRoot();
  for (const m of root.listMaterials()) { m.setExtras({}); m.setOcclusionTexture(null); m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setMetallicFactor(0); m.setRoughnessFactor(0.8); }
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) { if (/shadow/i.test(p.getMaterial()?.getName() || '')) { p.dispose(); continue; } for (const s of p.listSemantics()) if (/^(COLOR|TANGENT|_|TEXCOORD_[1-9])/.test(s)) p.setAttribute(s, null); }
  await doc.transform(flatten());
  const sc = root.listScenes()[0]; const b = getBounds(sc); const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
  for (const node of sc.listChildren()) { const t = node.getTranslation(); node.setTranslation([t[0] - cx, t[1], t[2] - cz]); }
  await doc.transform(dedup(), weld(), join(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`assets/props/${k}.glb`, doc);
  console.log(k, (fs.statSync(`assets/props/${k}.glb`).size / 1e3 | 0) + 'K', [b.max[0] - b.min[0], b.max[1], b.max[2] - b.min[2]].map(v => v.toFixed(1)).join('x'));
}
