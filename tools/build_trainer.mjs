// Merges Meshy animation clips into one optimized trainer GLB, trimming clips and removing root motion.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const D = 'work/meshy/';
const spec = JSON.parse(fs.readFileSync('tools/trainer_clips.json', 'utf8'));

const doc = await io.read(D + 'animA.glb'); const root = doc.getRoot(); const buf = root.listBuffers()[0];
const nodes = Object.fromEntries(root.listNodes().map(n => [n.getName(), n]));
const src = {};
for (const f of ['animA', 'animB', 'animC', 'animD', 'walking', 'running']) {
  if (!fs.existsSync(D + f + '.glb')) continue; const d = await io.read(D + f + '.glb');
  for (const a of d.getRoot().listAnimations()) src[f === 'walking' || f === 'running' ? f : a.getName()] = a;
}
for (const a of root.listAnimations()) { a.listChannels().forEach(c => c.dispose()); a.listSamplers().forEach(s => s.dispose()); a.dispose(); }
console.log(Object.keys(src).join(', '));

for (const [role, s] of Object.entries(spec)) {
  const a = src[s.clip]; if (!a) { console.log('missing', s.clip); continue; }
  const out = doc.createAnimation(role);
  for (const ch of a.listChannels()) {
    const name = ch.getTargetNode().getName(), path = ch.getTargetPath();
    if (path === 'scale' || (path === 'translation' && name !== 'Hips')) continue;
    const smp = ch.getSampler(); const T = smp.getInput().getArray(), Vv = smp.getOutput().getArray(); const n = path === 'rotation' ? 4 : 3;
    const t0 = s.from ?? 0, t1 = s.to ?? T[T.length - 1];
    const times = [], vals = [];
    for (let i = 0; i < T.length; i++) if (T[i] >= t0 - 1e-3 && T[i] <= t1 + 1e-3) { times.push(T[i]); for (let k = 0; k < n; k++) vals.push(Vv[i * n + k]); }
    if (!times.length) { times.push(0); for (let k = 0; k < n; k++) vals.push(Vv[k]); }
    const base = times[0]; for (let i = 0; i < times.length; i++) times[i] -= base;
    if (path === 'translation') {
      const N = times.length, x0 = vals[0], z0 = vals[2], x1 = vals[(N - 1) * 3], z1 = vals[(N - 1) * 3 + 2];
      let mx = 0, mz = 0; for (let i = 0; i < N; i++) { mx += vals[i * 3] / N; mz += vals[i * 3 + 2] / N; }
      for (let i = 0; i < N; i++) {
        const u = N > 1 ? i / (N - 1) : 0;
        if (s.lock === 'all') { vals[i * 3] = 0; vals[i * 3 + 2] = 0; }
        else if (s.lock === 'drift') { vals[i * 3] -= x0 + (x1 - x0) * u; vals[i * 3 + 2] -= z0 + (z1 - z0) * u; }
        else { vals[i * 3] -= mx; vals[i * 3 + 2] -= mz; }
        if (s.maxY) vals[i * 3 + 1] = Math.min(vals[i * 3 + 1], s.maxY);
      }
    }
    if (s.yaw && name === 'Hips') {
      const a = s.yaw * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a), qy = Math.sin(a / 2), qw = Math.cos(a / 2);
      for (let i = 0; i < times.length; i++) {
        if (n === 3) { const x = vals[i * 3], z = vals[i * 3 + 2]; vals[i * 3] = x * c + z * sn; vals[i * 3 + 2] = -x * sn + z * c; }
        else { const [x, y, z, w] = vals.slice(i * 4, i * 4 + 4); vals[i * 4] = qw * x + qy * z; vals[i * 4 + 1] = qw * y + qy * w; vals[i * 4 + 2] = qw * z - qy * x; vals[i * 4 + 3] = qw * w - qy * y; }
      }
    }
    const inp = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(times)).setBuffer(buf);
    const o = doc.createAccessor().setType(n === 4 ? 'VEC4' : 'VEC3').setArray(new Float32Array(vals)).setBuffer(buf);
    const ns = doc.createAnimationSampler().setInput(inp).setOutput(o).setInterpolation('LINEAR');
    out.addSampler(ns).addChannel(doc.createAnimationChannel().setTargetNode(nodes[name]).setTargetPath(path).setSampler(ns));
  }
}
for (const m of root.listMaterials()) m.setDoubleSided(false);
await doc.transform(prune(), resample({ tolerance: 5e-4 }), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [2048, 2048], quality: 90 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write('assets/models/trainer.glb', doc);
console.log('trainer.glb', (fs.statSync('assets/models/trainer.glb').size / 1e6).toFixed(2), 'MB');
