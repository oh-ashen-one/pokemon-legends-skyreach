// Converts source GLBs into compact game models for the sixth expansion.
// node tools/x6r_build.mjs jobs.json        jobs: [{id, game, src, out, meta}]
// node tools/x6r_build.mjs id game src [out]
import { NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, textureCompress, meshopt, simplify, weld, dequantize } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';
import fs from 'node:fs'; import path from 'node:path';
import { Matrix4, Vector3, Quaternion } from 'three';
import { W, readJSON, writeJSON, isLegend, REQUIRED, clamp } from './x6r_lib.mjs';
import { mapClips } from './x6r_clips.mjs';
import { convertEgg } from './x6r_egg.mjs';

sharp.concurrency(1);
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
// Fewer mantissa bits than gltf-transform's default 16 for rotations.
const encoder = { ...MeshoptEncoder, encodeFilterQuat: (a, c, st) => MeshoptEncoder.encodeFilterQuat(a, c, st, 11), encodeFilterExp: (a, c, st, b, m) => MeshoptEncoder.encodeFilterExp(a, c, st, 11, m) };
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': encoder, 'meshopt.decoder': MeshoptDecoder, 'draco3d.decoder': await draco3d.createDecoderModule() });
const FIXES = readJSON('tools/x6r_fixes.json', {});

const FB = { battle: 'idle', fidget: 'notice', run: 'walk', sleep: 'idle', wake: 'notice', eat: 'idle', roar: 'ranged', attack2: 'attack', ranged: 'attack', beamStart: 'ranged', beam: 'battle', hit2: 'hit', cheer: 'roar', notice: 'roar' };
const ORDER = ['idle', 'walk', 'attack', 'hit', 'faint', 'run', 'battle', 'ranged', 'roar', 'sleep', 'beam', 'notice', 'fidget', 'cheer', 'attack2', 'eat', 'beamStart', 'down', 'hit2', 'wake', 'fly', 'flyFast'];
// Least valuable clips go first when a model is over budget.
const SHED = ['wake', 'hit2', 'down', 'beamStart', 'eat', 'attack2', 'cheer', 'fidget', 'notice', 'beam', 'sleep', 'roar'];
const PATHS = { translation: 3, rotation: 4, scale: 3 };
const getRest = (n, p) => p === 'translation' ? n.getTranslation() : p === 'rotation' ? n.getRotation() : n.getScale();
const setRest = (n, p, v) => p === 'translation' ? n.setTranslation(v) : p === 'rotation' ? n.setRotation(v) : n.setScale(v);
const TYPE = n => n === 4 ? 'VEC4' : n === 3 ? 'VEC3' : n === 2 ? 'VEC2' : 'SCALAR';

function floats(acc) {
  const a = acc.getArray(); if (a instanceof Float32Array) return a;
  const n = acc.getElementSize(), out = new Float32Array(acc.getCount() * n), e = [];
  for (let i = 0; i < acc.getCount(); i++) { acc.getElement(i, e); out.set(e, i * n); }
  return out;
}
const killAnim = a => { a.listChannels().forEach(c => c.dispose()); a.listSamplers().forEach(s => s.dispose()); a.dispose(); };

// ---------- differences ----------
function qang(a, i, b, j) { const s = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3] < 0 ? -1 : 1; const x = a[i] - s * b[j], y = a[i + 1] - s * b[j + 1], z = a[i + 2] - s * b[j + 2], w = a[i + 3] - s * b[j + 3]; return 4 * Math.asin(Math.min(1, Math.sqrt(x * x + y * y + z * z + w * w) / 2)); }
function rawDiff(p, a, i, b, j) {
  if (p === 'rotation') return qang(a, i, b, j);
  if (p === 'translation') return Math.hypot(a[i] - b[j], a[i + 1] - b[j + 1], a[i + 2] - b[j + 2]);
  return Math.max(Math.abs(a[i] - b[j]), Math.abs(a[i + 1] - b[j + 1]), Math.abs(a[i + 2] - b[j + 2]));
}
function sample(tr, t, out) {
  const T = tr.t, V = tr.v, n = tr.n, c = T.length;
  let lo = 0, hi = c - 1;
  if (t <= T[0]) hi = 0; else if (t >= T[hi]) lo = hi; else { while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; } }
  const u = hi === lo || tr.step ? 0 : (t - T[lo]) / (T[hi] - T[lo]);
  lerpInto(tr.p, V, lo * n, V, hi * n, u, out); return out;
}
function lerpInto(p, A, i, B, j, u, out) {
  if (p !== 'rotation') { for (let k = 0; k < 3; k++) out[k] = A[i + k] + (B[j + k] - A[i + k]) * u; return out; }
  const s = A[i] * B[j] + A[i + 1] * B[j + 1] + A[i + 2] * B[j + 2] + A[i + 3] * B[j + 3] < 0 ? -1 : 1;
  let l = 0; for (let k = 0; k < 4; k++) { out[k] = A[i + k] + (s * B[j + k] - A[i + k]) * u; l += out[k] * out[k]; }
  l = Math.sqrt(l) || 1; for (let k = 0; k < 4; k++) out[k] /= l; return out;
}

// ---------- geometry helpers ----------
function smoothNormals(doc, p) {
  const P = floats(p.getAttribute('POSITION')), cnt = P.length / 3;
  const I = p.getIndices() ? p.getIndices().getArray() : Uint32Array.from({ length: cnt }, (_, i) => i);
  let ext = 0; for (const v of P) ext = Math.max(ext, Math.abs(v)); const q = 1e5 / (ext || 1);
  const key = new Map(), id = new Int32Array(cnt);
  for (let i = 0; i < cnt; i++) { const k = `${Math.round(P[i * 3] * q)},${Math.round(P[i * 3 + 1] * q)},${Math.round(P[i * 3 + 2] * q)}`; if (!key.has(k)) key.set(k, key.size); id[i] = key.get(k); }
  const acc = new Float32Array(key.size * 3);
  for (let f = 0; f < I.length; f += 3) {
    const a = I[f] * 3, b = I[f + 1] * 3, c = I[f + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (let k = 0; k < 3; k++) { const o = id[I[f + k]] * 3; acc[o] += nx; acc[o + 1] += ny; acc[o + 2] += nz; }
  }
  const N = new Float32Array(cnt * 3);
  for (let i = 0; i < cnt; i++) { const o = id[i] * 3, l = Math.hypot(acc[o], acc[o + 1], acc[o + 2]) || 1; N[i * 3] = acc[o] / l; N[i * 3 + 1] = acc[o + 1] / l; N[i * 3 + 2] = acc[o + 2] / l; }
  p.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N).setBuffer(p.getAttribute('POSITION').getBuffer()));
}

// ---------- gated duplicate skeletons ----------
// Some exports duplicate the skeleton under a scale-toggled node to show and hide one mesh.
// Rebind those meshes to the main skeleton through small toggle joints.
function collapseGates(doc, clips, notes) {
  const root = doc.getRoot();
  const gates = root.listNodes().filter(n => !n.getName().includes('__gate__') && n.listChildren().some(c => c.getName().includes('__gate__')));
  if (!gates.length) return;
  const used = new Set();
  for (const n of root.listNodes()) {
    const mesh = n.getMesh(), skin = n.getSkin(); if (!mesh || !skin) continue;
    const J = skin.listJoints();
    for (const p of mesh.listPrimitives()) { const j = p.getAttribute('JOINTS_0')?.getArray(), w = p.getAttribute('WEIGHTS_0') && floats(p.getAttribute('WEIGHTS_0')); if (!j) continue; for (let i = 0; i < j.length; i++) if (w[i] > 0) used.add(J[j[i]]); }
  }
  const gateOf = n => { for (let x = n; x; x = x.getParentNode()) if (gates.includes(x)) return x; return null; };
  const idle = clips.find(c => c.role === 'idle');
  const visOf = (c, g) => { const tr = c.tracks.find(t => t.node === g && t.p === 'scale'); if (!tr) { const on = g.getScale()[0] > 0.5 ? 1 : 0; return { frac: on, first: on, tr: null }; }
    let on = 0; const S = 24, o = [0, 0, 0]; for (let i = 0; i <= S; i++) if (sample(tr, c.dur * i / S, o)[0] > 0.5) on++; return { frac: on / (S + 1), first: tr.v[0] > 0.5 ? 1 : 0, tr }; };
  let dropped = 0, merged = 0;
  for (const g of gates) {
    const top = g.listChildren().find(c => c.getName().includes('__gate__'));
    const base = top.getName().split('__gate__')[1];
    const main = g.getParentNode()?.listChildren().find(c => c.getName() === base);
    const meshes = root.listNodes().filter(n => n.getMesh() && n.getSkin() && [...n.getSkin().listJoints()].some(j => used.has(j) && gateOf(j) === g));
    const vis = clips.map(c => visOf(c, g));
    const kill = () => { const dead = new Set(); g.traverse(x => dead.add(x)); for (const c of clips) c.tracks = c.tracks.filter(t => !dead.has(t.node)); g.traverse(x => x.dispose()); };
    const idleV = vis[clips.indexOf(idle)];
    const any = vis.some((v, i) => v.frac > 0 && !['down', 'wake', 'hit2'].includes(clips[i].role));
    if (!meshes.length || !any) { for (const m of meshes) { m.setMesh(null); m.setSkin(null); } kill(); dropped++; continue; }
    if (!main) { notes.push('gate kept ' + g.getName()); continue; }
    const map = new Map(); let ok = true;
    const walk = (a, b) => { map.set(a, b); for (const c of a.listChildren()) { const nm = c.getName().split('__gate__')[1]; const d = b.listChildren().find(x => x.getName() === nm); if (d) walk(c, d); } };
    walk(top, main);
    const joints = [...used].filter(j => gateOf(j) === g);
    for (const j of joints) if (!map.has(j)) ok = false;
    if (ok) for (const c of clips.slice(0, 6)) { // the copy must move like the original
      const look = new Map(); for (const t of c.tracks) { let e = look.get(t.node); if (!e) look.set(t.node, e = {}); e[t.p] = t; }
      for (const t of c.tracks) { const m = map.get(t.node); if (!m) continue; const o = look.get(m)?.[t.p]; const A = [0, 0, 0, 0], B = [0, 0, 0, 0];
        for (const f of [0, 0.37, 0.71]) { sample(t, c.dur * f, A); if (o) sample(o, c.dur * f, B); else B.splice(0, t.n, ...getRest(m, t.p)); if (rawDiff(t.p, A, 0, B, 0) > 0.02) { ok = false; break; } }
        if (!ok) break; }
      if (!ok) break;
    }
    if (!ok) { notes.push('gate kept ' + g.getName()); continue; }
    // The main skeleton may lack tracks the copy has.
    for (const c of clips) { const look = new Map(); for (const t of c.tracks) { let e = look.get(t.node); if (!e) look.set(t.node, e = {}); e[t.p] = t; }
      for (const t of [...c.tracks]) { const m = map.get(t.node); if (m && !look.get(m)?.[t.p]) c.tracks.push({ ...t, node: m }); } }
    const always = vis.every(v => v.frac === 1);
    const toggle = new Map();
    const rest = idleV.first ? 1 : 0;
    for (const j of joints) {
      const m = map.get(j);
      if (always) { toggle.set(j, m); continue; }
      const t = doc.createNode('gate_' + m.getName()).setScale([rest, rest, rest]); m.addChild(t); toggle.set(j, t);
      clips.forEach((c, i) => { const v = vis[i];
        if (!v.tr || v.frac === 0 || v.frac === 1) { const s = v.frac > 0.5 ? 1 : 0; c.tracks.push({ node: t, p: 'scale', n: 3, t: new Float32Array([0]), v: new Float32Array([s, s, s]), step: true, gate: true }); }
        else { const arr = Float32Array.from(v.tr.v, x => x > 0.5 ? 1 : 0); c.tracks.push({ node: t, p: 'scale', n: 3, t: v.tr.t, v: arr, step: true, gate: true }); } });
    }
    for (const m of meshes) {
      const skin = m.getSkin(); const J = skin.listJoints(); const ibm = skin.getInverseBindMatrices();
      const ns = doc.createSkin(skin.getName()).setInverseBindMatrices(ibm);
      for (const j of J) ns.addJoint(toggle.get(j) || map.get(j) || main);
      m.setSkin(ns);
    }
    kill(); merged++;
  }
  if (merged || dropped) notes.push(`gates merged ${merged} dropped ${dropped}`);
}

// ---------- per-clip mesh visibility (Legends Z-A, Let's Go) ----------
function usedJoints(node) {
  const J = node.getSkin().listJoints(), used = new Set();
  for (const p of node.getMesh().listPrimitives()) { const j = p.getAttribute('JOINTS_0')?.getArray(), w = p.getAttribute('WEIGHTS_0') && floats(p.getAttribute('WEIGHTS_0')); if (!j) continue; for (let i = 0; i < j.length; i++) if (w[i] > 0) used.add(J[j[i]]); }
  return used;
}
function bakeVisibility(doc, clips, hidden, show, hide) {
  const root = doc.getRoot();
  const per = clips.map(c => new Map((c.extras.visibilityTracks || []).map(v => [v.mesh, v.keys ? v.keys.map(k => [k[0], k[1] ? 1 : 0]) : [[0, v.visible ? 1 : 0]]])));
  const groups = new Map();
  for (const node of root.listNodes()) {
    if (!node.getMesh()) continue; const n = node.getName(); const vis = node.getExtension('KHR_node_visibility');
    const def = [[0, vis && !vis.getVisible() ? 0 : 1]];
    let tl = per.map(m => m.get(n) || def);
    if (show?.test(n)) tl = tl.map(() => [[0, 1]]); if (hide?.test(n)) tl = tl.map(() => [[0, 0]]);
    const vals = new Set(tl.flat().map(k => k[1]));
    if (!vals.has(1)) { hidden.push(n); node.setMesh(null); node.setSkin(null); continue; }
    if (!vals.has(0) || !node.getSkin()) continue;
    const key = JSON.stringify(tl); if (!groups.has(key)) groups.set(key, { tl, nodes: [] }); groups.get(key).nodes.push(node);
  }
  for (const { tl, nodes } of groups.values()) {
    const rest = tl[0][0][1]; const tog = new Map();
    for (const node of nodes) {
      for (const j of usedJoints(node)) if (!tog.has(j)) {
        const t = doc.createNode('gate_' + j.getName()).setScale([rest, rest, rest]); j.addChild(t); tog.set(j, t);
        clips.forEach((c, i) => { const k = tl[i]; const v = new Float32Array(k.length * 3); k.forEach((x, f) => v.fill(x[1], f * 3, f * 3 + 3)); c.tracks.push({ node: t, p: 'scale', n: 3, t: Float32Array.from(k, x => x[0]), v, step: true, gate: true }); });
      }
      const skin = node.getSkin(); const ns = doc.createSkin(skin.getName()).setInverseBindMatrices(skin.getInverseBindMatrices());
      for (const j of skin.listJoints()) ns.addJoint(tog.get(j) || j); node.setSkin(ns);
    }
  }
}

// ---------- scale-compensation helper nodes ----------
// Exporters emulate Maya segment-scale compensation with helper nodes whose scale (and sometimes rotation) cancels the
// parent's. Those pairs break when compressed independently, so affected subtrees are rebaked in world space:
// every bone keeps only translation and rotation, and its scale moves to a leaf joint used for skinning.
const isHelper = n => /scale compensation|_ssc$/.test(n.getName());
function foldCompensation(doc, clips) {
  const root = doc.getRoot(); const helpers = root.listNodes().filter(isHelper); if (!helpers.length) return;
  const joints = new Set(); for (const s of root.listSkins()) for (const j of s.listJoints()) joints.add(j);
  // topmost affected ancestors
  const tops = new Set();
  for (const h of helpers) { let t = h.getParentNode() || h; for (let a = t; a; a = a.getParentNode()) if (isHelper(a) || a.listChildren().some(isHelper)) t = a; tops.add(t); }
  const roots = [...tops].filter(t => { for (let a = t.getParentNode(); a; a = a.getParentNode()) if (tops.has(a)) return false; return true; });
  // only keep nodes that lead to a joint
  const live = new Set(); for (const j of joints) for (let a = j; a && !live.has(a); a = a.getParentNode()) live.add(a);
  const order = [], inSub = new Set();
  const walk = (n, outParent) => {
    if (!live.has(n)) return;
    const drop = isHelper(n) && !joints.has(n);
    order.push({ n, drop, op: outParent }); inSub.add(n);
    for (const c of n.listChildren()) walk(c, drop ? outParent : n);
  };
  for (const r of roots) walk(r, null);
  const idx = clips.map(c => { const m = new Map(); for (const t of c.tracks) { if (!inSub.has(t.node)) continue; let e = m.get(t.node); if (!e) m.set(t.node, e = {}); e[t.p] = t; } return m; });
  const rest = new Map(order.map(o => [o.n, { translation: o.n.getTranslation(), rotation: o.n.getRotation(), scale: o.n.getScale() }]));
  const T = new Vector3(), Q = new Quaternion(), S = new Vector3(), L = new Matrix4(), tmpv = [0, 0, 0, 0];
  const W = new Map(order.map(o => [o.n, new Matrix4()])), U = new Map(order.map(o => [o.n, { inv: new Matrix4(), q: new Quaternion() }]));
  const get = (e, n, p, t) => e?.[p] ? sample(e[p], t, tmpv) : rest.get(n)[p];
  const out = new Map(); for (const o of order) if (!o.drop) out.set(o.n, { t: new Vector3(), q: new Quaternion(), s: new Vector3() });
  const evalAt = (ix, t) => {
    for (const o of order) {
      const e = ix?.get(o.n), n = o.n;
      T.fromArray(get(e, n, 'translation', t)); Q.fromArray(get(e, n, 'rotation', t)).normalize(); S.fromArray(get(e, n, 'scale', t));
      L.compose(T, Q, S); const w = W.get(n); const par = n.getParentNode();
      if (inSub.has(par)) w.multiplyMatrices(W.get(par), L); else w.copy(L);
      if (o.drop) continue;
      const r = out.get(n); const det = w.determinant();
      r.t.setFromMatrixPosition(w);
      if (Math.abs(det) < 1e-10) { r.q.identity(); r.s.set(0, 0, 0); if (o.op) r.q.copy(U.get(o.op).q); }
      else w.decompose(T, r.q, r.s);
      const u = U.get(n); u.q.copy(r.q); u.inv.compose(r.t, r.q, S.set(1, 1, 1)).invert();
      if (o.op) { const pu = U.get(o.op); r.t.applyMatrix4(pu.inv); r.q.premultiply(Q.copy(pu.q).invert()); }
    }
  };
  const baked = clips.map((c, ci) => {
    const ix = idx[ci]; const times = new Set([0]);
    for (const e of ix.values()) for (const p in e) { for (const t of e[p].t) times.add(Math.round(t * 1e4)); }
    let ts = [...times].sort((a, b) => a - b).map(t => t / 1e4);
    if (ts.length > Math.max(8, c.dur * 40)) { const N = Math.max(2, Math.ceil(c.dur * 30) + 1); ts = Array.from({ length: N }, (_, f) => c.dur * f / (N - 1)); }
    const tt = Float32Array.from(ts); const B = new Map();
    for (const o of order) if (!o.drop) B.set(o.n, { t: new Float32Array(ts.length * 3), r: new Float32Array(ts.length * 4), s: new Float32Array(ts.length * 3) });
    for (let f = 0; f < ts.length; f++) { evalAt(ix, ts[f]); for (const [n, b] of B) { const r = out.get(n); const q = r.q;
      if (f && q.x * b.r[f * 4 - 4] + q.y * b.r[f * 4 - 3] + q.z * b.r[f * 4 - 2] + q.w * b.r[f * 4 - 1] < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      r.t.toArray(b.t, f * 3); q.toArray(b.r, f * 4); r.s.toArray(b.s, f * 3); } }
    return { tt, B };
  });
  evalAt(null, 0);
  const leaf = new Map();
  for (const o of order) { if (o.drop) continue; const r = out.get(o.n);
    const scaled = joints.has(o.n) && (Math.abs(r.s.x - 1) + Math.abs(r.s.y - 1) + Math.abs(r.s.z - 1) > 1e-3 || baked.some(b => b.B.get(o.n).s.some(v => Math.abs(v - 1) > 1e-3)));
    if (scaled) leaf.set(o.n, doc.createNode(o.n.getName() + '_s').setScale(r.s.toArray()));
  }
  for (const o of order) { if (o.drop) continue; const r = out.get(o.n); o.n.setTranslation(r.t.toArray()).setRotation(r.q.toArray()).setScale([1, 1, 1]); }
  for (const o of order) { if (o.drop) continue; for (const c of o.n.listChildren()) if (!inSub.has(c)) c.dispose(); if (o.op && o.n.getParentNode() !== o.op) o.op.addChild(o.n); if (leaf.has(o.n)) o.n.addChild(leaf.get(o.n)); }
  for (const o of order) if (o.drop) o.n.dispose();
  for (const s of root.listSkins()) { const J = s.listJoints(); if (!J.some(j => leaf.has(j))) continue; for (const j of J) s.removeJoint(j); for (const j of J) s.addJoint(leaf.get(j) || j); }
  clips.forEach((c, ci) => { const { tt, B } = baked[ci]; c.tracks = c.tracks.filter(t => !inSub.has(t.node));
    for (const [n, b] of B) { c.tracks.push({ node: n, p: 'translation', n: 3, t: tt, v: b.t, step: false }, { node: n, p: 'rotation', n: 4, t: tt, v: b.r, step: false }); if (leaf.has(n)) c.tracks.push({ node: leaf.get(n), p: 'scale', n: 3, t: tt, v: b.s, step: false }); } });
}

// ---------- influence of each bone ----------
function influence(doc) {
  const root = doc.getRoot(); const R = new Map(), mass = new Map();
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  const M = new Matrix4(), v = new Vector3();
  for (const n of root.listNodes()) {
    const mesh = n.getMesh(), skin = n.getSkin(); if (!mesh || !skin) continue;
    const J = skin.listJoints(), ibm = skin.getInverseBindMatrices();
    const bind = J.map((_, i) => { const e = ibm.getElement(i, []); return new Vector3().setFromMatrixPosition(M.fromArray(e).invert()); });
    for (const p of mesh.listPrimitives()) {
      const P = floats(p.getAttribute('POSITION')), j = p.getAttribute('JOINTS_0').getArray(), w = floats(p.getAttribute('WEIGHTS_0'));
      const cnt = P.length / 3, st = Math.max(1, Math.floor(cnt / 3000));
      for (let i = 0; i < cnt; i += st) {
        v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
        for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[i * 3 + k]); mx[k] = Math.max(mx[k], P[i * 3 + k]); }
        for (let k = 0; k < 4; k++) { const wt = w[i * 4 + k]; if (wt < 0.05) continue; const b = J[j[i * 4 + k]]; if (!b) continue;
          const d = v.distanceTo(bind[j[i * 4 + k]]); if (d > (R.get(b) || 0)) R.set(b, d); mass.set(b, (mass.get(b) || 0) + wt * st); }
      }
    }
  }
  const size = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) || 1;
  const info = new Map();
  const ws = n => { const e = n.getWorldMatrix(); return Math.hypot(e[0], e[1], e[2]) || 1; };
  const rec = (n, ps) => {
    const s = n.getScale(); const own = Math.max(Math.abs(s[0]), Math.abs(s[1]), Math.abs(s[2])); const sc = ps * (own > 0.01 ? own : 1);
    let r = R.get(n) || 0, m = mass.get(n) || 0;
    for (const c of n.listChildren()) { const ci = rec(c, sc); if (ci.m > 0) { r = Math.max(r, ci.r + Math.hypot(...c.getTranslation())); m += ci.m; } }
    const o = { r: Math.max(r, size * 0.01), m, ps }; info.set(n, o); return o;
  };
  for (const c of root.listScenes()[0].listChildren()) rec(c, 1);
  let total = 0; for (const c of root.listScenes()[0].listChildren()) total += info.get(c).m;
  return { info, size, total: total || 1 };
}

// ---------- key reduction ----------
const tmp = [0, 0, 0, 0];
function reduce(tr, tol) { // tol in raw units
  const { t, v, n, p } = tr, c = t.length; if (c <= 2) return tr;
  const keep = [0];
  if (tr.step) { for (let i = 1; i < c; i++) if (rawDiff(p, v, i * n, v, keep[keep.length - 1] * n) > tol) keep.push(i); }
  else {
    const fits = (a, b) => { const span = t[b] - t[a]; if (span <= 0) return false; for (let k = a + 1; k < b; k++) { lerpInto(p, v, a * n, v, b * n, (t[k] - t[a]) / span, tmp); if (rawDiff(p, tmp, 0, v, k * n) > tol) return false; } return true; };
    let a = 0;
    while (a < c - 1) {
      let good = a + 1, stepN = 2, bad = -1;
      while (good < c - 1) { const b = Math.min(c - 1, a + stepN); if (fits(a, b)) { good = b; stepN *= 2; } else { bad = b; break; } }
      if (bad > 0) while (bad - good > 1) { const m = (good + bad) >> 1; if (fits(a, m)) good = m; else bad = m; }
      keep.push(good); a = good;
    }
  }
  const T = new Float32Array(keep.length), V = new Float32Array(keep.length * n);
  keep.forEach((k, i) => { T[i] = t[k]; for (let q = 0; q < n; q++) V[i * n + q] = v[k * n + q]; });
  return { ...tr, t: T, v: V };
}

// ---------- compact the JSON chunk ----------
function compactGLB(buf) {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength); const L = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + L).toString()); const rest = b.subarray(20 + L);
  const rnd = x => +x.toPrecision(5);
  const animIn = new Set(), animOut = new Set();
  for (const a of j.animations || []) for (const s of a.samplers) { animIn.add(s.input); animOut.add(s.output); if (s.interpolation === 'LINEAR') delete s.interpolation; }
  j.accessors.forEach((a, i) => { if (a.normalized === false) delete a.normalized; if (a.byteOffset === 0) delete a.byteOffset; if (animIn.has(i) && !animOut.has(i)) { a.min = a.min.map(rnd); a.max = a.max.map(rnd); } else if (animOut.has(i)) { delete a.min; delete a.max; } });
  for (const bv of j.bufferViews) { if (bv.byteOffset === 0) delete bv.byteOffset; }
  for (const n of j.nodes) for (const k of ['translation', 'rotation', 'scale', 'matrix']) if (n[k]) n[k] = n[k].map(rnd);
  let s = Buffer.from(JSON.stringify(j)); const pad = (4 - s.length % 4) % 4; if (pad) s = Buffer.concat([s, Buffer.alloc(pad, 0x20)]);
  const h = Buffer.alloc(20); h.write('glTF', 0, 'latin1'); h.writeUInt32LE(2, 4); h.writeUInt32LE(20 + s.length + rest.length, 8); h.writeUInt32LE(s.length, 12); h.write('JSON', 16, 'latin1');
  return Buffer.concat([h, s, rest]);
}

async function texStats(tex) {
  const { data } = await sharp(Buffer.from(tex.getImage())).resize(32, 32, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let r = 0, g = 0, b = 0, a = 0; for (let i = 0; i < data.length; i += 4) { r += data[i]; g += data[i + 1]; b += data[i + 2]; a += data[i + 3]; }
  const n = data.length / 4 * 255; return [r / n, g / n, b / n, a / n].map(x => +x.toFixed(2));
}

// ---------- texture helpers ----------
const toLin = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4, toSrgb = c => c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
const LUT = Float32Array.from({ length: 256 }, (_, i) => toLin(i / 255));
async function editTex(doc, tex, name, fn, max = 512, opaque = false) {
  let data, w, h;
  if (tex) { let im = sharp(Buffer.from(tex.getImage())); if (opaque) im = sharp(await im.removeAlpha().png().toBuffer()); // keep colour stored under zero alpha
    const r = await im.resize(max, max, { fit: 'inside', withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); data = r.data; w = r.info.width; h = r.info.height; }
  else { w = h = 4; data = Buffer.alloc(64, 255); }
  const px = [0, 0, 0, 0];
  for (let i = 0; i < data.length; i += 4) { px[0] = LUT[data[i]]; px[1] = LUT[data[i + 1]]; px[2] = LUT[data[i + 2]]; px[3] = data[i + 3] / 255; fn(px); for (let k = 0; k < 3; k++) data[i + k] = Math.round(clamp(toSrgb(clamp(px[k], 0, 1)), 0, 1) * 255); data[i + 3] = Math.round(clamp(px[3], 0, 1) * 255); }
  return doc.createTexture(name).setImage(await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer()).setMimeType('image/png');
}
// The game's loader forces emission to white at 1.3x, so the authored strength and tint are baked into the texture.
async function bakeEmission(doc, mat, strength) {
  const ef = mat.getEmissiveFactor().map(v => v * strength); const peak = Math.max(...ef); const et = mat.getEmissiveTexture();
  if (peak < 0.05) { mat.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]); return; }
  const k = Math.min(1, 1 / peak) * (ef.every(v => Math.abs(v - 1) < 0.05) ? 1 : 0.8); const m = ef.map(v => v * k);
  if (!et) {
    if (peak < 0.25) { mat.setEmissiveFactor([0, 0, 0]); return; }
    const base = mat.getBaseColorTexture();
    mat.setEmissiveTexture(await editTex(doc, base, mat.getName() + '_em', px => { for (let i = 0; i < 3; i++) px[i] *= m[i]; px[3] = 1; }, 256, true));
  } else mat.setEmissiveTexture(await editTex(doc, et, mat.getName() + '_em', px => { for (let i = 0; i < 3; i++) px[i] *= m[i]; }, 256, mat.getAlphaMode() === 'OPAQUE'));
  mat.setEmissiveFactor([1, 1, 1]);
}

// A faint clip for rigs that have every other clip: the hit reaction plays out, then the body tips over and settles.
function genFaint(clips, o) {
  const hit = clips.find(c => c.role === 'hit'), idle = clips.find(c => c.role === 'idle');
  const origin = idle.tracks.find(t => /^origin$/i.test(t.node.getName()))?.node || hit.tracks.find(t => /^origin$/i.test(t.node.getName()))?.node;
  if (!origin) throw new Error('no origin bone for generated faint');
  const dur = o.dur || 1.5, N = 46, t = Float32Array.from({ length: N }, (_, i) => dur * i / (N - 1));
  const ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const tracks = []; const tmpv = [0, 0, 0, 0];
  const find = (c, n, p) => c.tracks.find(x => x.node === n && x.p === p);
  const keys = new Map(); for (const c of [idle, hit]) for (const x of c.tracks) keys.set(x.node.getName() + '|' + x.p, x);
  const hold = hit.dur * (o.hold ?? 0.3);
  for (const x of keys.values()) {
    if (x.node === origin) continue;
    const h = find(hit, x.node, x.p), r = getRest(x.node, x.p); const v = new Float32Array(N * x.n);
    for (let i = 0; i < N; i++) { if (h) sample(h, Math.min(t[i], hold), tmpv); else for (let k = 0; k < x.n; k++) tmpv[k] = r[k]; v.set(tmpv.slice(0, x.n), i * x.n); }
    tracks.push({ node: x.node, p: x.p, n: x.n, t, v, step: false });
  }
  const axis = new Vector3(...(o.axis || [0, 0, 1])).normalize(), ang = (o.ang ?? 80) * Math.PI / 180, piv = new Vector3(...(o.pivot || [0, 0, 0]));
  const R = new Float32Array(N * 4), T = new Float32Array(N * 3); const q = new Quaternion(), p = new Vector3();
  for (let i = 0; i < N; i++) {
    const u = clamp((t[i] - 0.25) / 0.6, 0, 1); let f = u * u; // accelerating fall, then a small bounce
    if (t[i] > 0.85) { const b = clamp((t[i] - 0.85) / 0.4, 0, 1); f = 1 - 0.08 * Math.sin(b * Math.PI) * (1 - b * 0.5); }
    q.setFromAxisAngle(axis, ang * f); q.toArray(R, i * 4);
    p.copy(piv).applyQuaternion(q).negate().add(piv); p.y += (o.lift || 0) * f + (o.drop || 0) * ease((t[i] - 0.2) / 0.7); p.toArray(T, i * 3);
  }
  tracks.push({ node: origin, p: 'rotation', n: 4, t, v: R, step: false }, { node: origin, p: 'translation', n: 3, t, v: T, step: false });
  if (o.squash) { const Sc = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const f = ease((t[i] - 0.25) / 0.6); for (let k = 0; k < 3; k++) Sc[i * 3 + k] = 1 + (o.squash[k] - 1) * f; } tracks.push({ node: origin, p: 'scale', n: 3, t, v: Sc, step: false }); }
  return { role: 'faint', roles: ['faint'], src: 'generated', dur, tracks, extras: {} };
}

async function prepare(job, fix, level) {
  const { id, game, src } = job; const legend = isLegend(id);
  const doc = await io.read(job.glb || src); doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  const root = doc.getRoot(); const notes = [];
  const estr = new Map(root.listMaterials().map(m => [m, m.getExtension('KHR_materials_emissive_strength')?.getEmissiveStrength() ?? 1]));
  for (const e of root.listExtensionsUsed()) if (/draco|pointer|clearcoat|emissive_strength|unlit|meshopt/.test(e.extensionName)) e.dispose();
  if (root.listExtensionsUsed().some(e => /quantization/.test(e.extensionName))) await doc.transform(dequantize());
  if (!root.listSkins().length) throw new Error('no skin');
  const scene = root.getDefaultScene() || root.listScenes()[0];

  // ----- clips -----
  const anims = root.listAnimations(); const names = anims.map(a => a.getName());
  const srcs = anims.map(a => a.getExtras()?.sourceClip || '');
  const dur = anims.map(a => { let d = 0; for (const s of a.listSamplers()) { const i = s.getInput()?.getArray(); if (i && i[i.length - 1] > d) d = i[i.length - 1]; } return d; });
  const { m: map, air, warn, how } = mapClips(game, names, srcs, dur, fix);
  for (const k of Object.keys(map)) if (!ORDER.includes(k) || map[k] === undefined) delete map[k];
  const gen = (fix.gen || []).filter(k => map[k] === undefined);
  for (const k of REQUIRED) if (map[k] === undefined && !gen.includes(k)) throw new Error(`missing ${k} clip (${how} ${warn.join(',')})`);
  const distinct = new Set(Object.values(map)).size;
  if (distinct < (fix.minClips || 8)) throw new Error(`only ${distinct} distinct clips`);

  if (game === 'pokemon-3d-api') for (const n of root.listNodes()) n.setName(n.getName().replace(/_\d+$/, ''));

  const clips = []; const roleOf = {};
  for (const role of ORDER) {
    const i = map[role]; if (i === undefined) continue;
    if (roleOf[i]) { roleOf[i].roles.push(role); continue; }
    const c = { role, roles: [role], src: srcs[i] || names[i], dur: dur[i], tracks: [], extras: anims[i].getExtras() || {} };
    for (const ch of anims[i].listChannels()) {
      const node = ch.getTargetNode(), p = ch.getTargetPath(); if (!node || !PATHS[p]) continue;
      const s = ch.getSampler(); let t = floats(s.getInput()), v = floats(s.getOutput()); const n = PATHS[p];
      if (s.getInterpolation() === 'CUBICSPLINE') { const o = new Float32Array(t.length * n); for (let f = 0; f < t.length; f++) o.set(v.subarray((f * 3 + 1) * n, (f * 3 + 2) * n), f * n); v = o; }
      if (v.length !== t.length * n) continue;
      c.tracks.push({ node, p, n, t, v, step: s.getInterpolation() === 'STEP' });
    }
    roleOf[i] = c; clips.push(c);
  }
  anims.forEach(killAnim);
  for (const k of gen) { clips.push(genFaint(clips, fix.genOpts || {})); notes.push('generated ' + k); }

  // ----- visibility -----
  const show = fix.show && new RegExp(fix.show), hide = fix.hide && new RegExp(fix.hide);
  const hidden = [];
  collapseGates(doc, clips, notes); if (!fix.nofold) foldCompensation(doc, clips);
  bakeVisibility(doc, clips, hidden, show, hide);
  for (const e of root.listExtensionsUsed()) if (/visibility/.test(e.extensionName)) e.dispose();
  for (const n of root.listNodes()) n.setExtras({});


  // ----- primitives and materials -----
  for (const [re, o] of Object.entries(fix.meshes || {})) for (const n of root.listNodes()) if (n.getMesh() && new RegExp(re).test(n.getName())) for (const p of n.getMesh().listPrimitives()) {
    const m = p.getMaterial(); if (o.mat && !new RegExp(o.mat).test(m.getName())) continue;
    if (o.rename) { const c = m.clone().setName(o.rename); if (o.noEmit) c.setEmissiveFactor([0, 0, 0]).setEmissiveTexture(null); estr.set(c, estr.get(m)); p.setMaterial(c); }
    if (o.shift) { const a = p.getAttribute('POSITION'); const P = Float32Array.from(floats(a)); for (let i = 0; i < P.length; i++) P[i] += o.shift[i % 3]; p.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(P).setBuffer(a.getBuffer())); }
  }
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
    const mat = p.getMaterial();
    if ((mat && mat.getBaseColorFactor()[3] < 0.05) || (mat && hide?.test(mat.getName())) || !p.getAttribute('JOINTS_0')) { p.dispose(); continue; }
    const tc = mat?.getBaseColorTextureInfo()?.getTexCoord() || 0;
    if (tc > 0 && p.getAttribute('TEXCOORD_' + tc)) p.setAttribute('TEXCOORD_0', p.getAttribute('TEXCOORD_' + tc));
    for (const s of p.listSemantics()) if (!/^(POSITION|NORMAL|TEXCOORD_0|JOINTS_0|WEIGHTS_0)$/.test(s)) p.setAttribute(s, null);
    for (const t of p.listTargets()) p.removeTarget(t);
    if (!p.getAttribute('NORMAL')) smoothNormals(doc, p);
  }
  for (const mesh of root.listMeshes()) { mesh.setWeights([]); if (!mesh.listPrimitives().length) mesh.dispose(); }
  for (const s of root.listSkins()) if (!s.listParents().some(p => p.propertyType === 'Node')) s.dispose();
  const live = new Set(); for (const n of root.listNodes()) if (n.getMesh()) for (const p of n.getMesh().listPrimitives()) live.add(p.getMaterial());
  if (!live.size) throw new Error('no visible meshes');
  const mats = [];
  for (const mat of root.listMaterials()) {
    if (!live.has(mat)) { mat.dispose(); continue; }
    const ex = mat.getExtras() || {}; const fl = ex.floats || {}; const nm = mat.getName();
    const metal = fl.MetallicLayer1 >= 0.9 && !/eye/.test(nm) ? 0.45 : 0;
    if (mat.getBaseColorTextureInfo()) mat.getBaseColorTextureInfo().setTexCoord(0);
    if (mat.getEmissiveTextureInfo()?.getTexCoord() > 0) mat.setEmissiveTexture(null);
    if (fix.tint && !/eye/i.test(nm)) mat.setBaseColorFactor([...fix.tint, mat.getBaseColorFactor()[3]]);
    mat.setExtras({}); mat.setOcclusionTexture(null); mat.setNormalTexture(null); mat.setMetallicRoughnessTexture(null); mat.setMetallicFactor(metal); mat.setRoughnessFactor(metal ? 0.4 : 0.7);
    if (game === 'scarlet-violet') await bakeEmission(doc, mat, estr.get(mat) ?? 1);
    else if (mat.getEmissiveTexture()) mat.setEmissiveFactor([1, 1, 1]); else mat.setEmissiveFactor([0, 0, 0]);
    // Flames that are not orange keep their own colour; the game's fire shader only knows orange.
    if (/fire/i.test(nm) && mat.getBaseColorTexture() && game !== 'lets-go-eevee') { const [r, , b] = await texStats(mat.getBaseColorTexture()); if (b > r * 1.1) { mat.setName('eff_flame_' + nm.replace(/fire/i, '')); mat.setAlphaMode('OPAQUE'); } }
    for (const [re, o] of Object.entries(fix.mats || {})) if (new RegExp(re).test(nm)) {
      if (o.name) mat.setName(o.name); if (o.color) mat.setBaseColorFactor(o.color.length === 3 ? [...o.color, 1] : o.color);
      if (o.alpha) mat.setAlphaMode(o.alpha); if (o.cutoff !== undefined) mat.setAlphaCutoff(o.cutoff); if (o.double !== undefined) mat.setDoubleSided(o.double);
      if (o.noEmit) mat.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]); if (o.noTex) mat.setBaseColorTexture(null);
      if (o.glow) { const g = o.glow === true ? [0.6, 0.6, 0.6] : o.glow; mat.setEmissiveTexture(await editTex(doc, mat.getBaseColorTexture(), nm + '_em', px => { for (let i = 0; i < 3; i++) px[i] *= g[i]; px[3] = 1; }, 256, true)).setEmissiveFactor([1, 1, 1]); }
      if (o.metal !== undefined) mat.setMetallicFactor(o.metal).setRoughnessFactor(0.4);
      if (o.mul || o.add || o.lift) { const mul = o.mul || [1, 1, 1], add = o.add || [0, 0, 0];
        mat.setBaseColorTexture(await editTex(doc, mat.getBaseColorTexture(), nm, px => { const sat = Math.max(px[0], px[1], px[2]) - Math.min(px[0], px[1], px[2]);
          if (o.lift && sat < 0.06 && px[0] < 0.2) for (let i = 0; i < 3; i++) px[i] = px[i] * o.lift[0] + (o.lift[1 + i] ?? o.lift[1]);
          for (let i = 0; i < 3; i++) px[i] = px[i] * mul[i] + add[i]; })); }
      if (o.alphaGlow) { // spots the exporter left transparent are emissive layers
        const [col, g = 0.5] = o.alphaGlow; const src = mat.getBaseColorTexture();
        mat.setEmissiveTexture(await editTex(doc, src, nm + '_em', px => { const h = 1 - px[3]; for (let i = 0; i < 3; i++) px[i] = col[i] * h * g; px[3] = 1; }, 256)).setEmissiveFactor([1, 1, 1]);
        mat.setBaseColorTexture(await editTex(doc, src, nm, px => { for (let i = 0; i < 3; i++) px[i] = px[i] * px[3] + col[i] * (1 - px[3]); px[3] = 1; }));
      }
      if (o.recolor) { // [from r,g,b (linear), to r,g,b, tolerance]
        for (const [fr, to, tol = 0.1, glow] of o.recolor) {
          const hit = px => Math.hypot(px[0] - fr[0], px[1] - fr[1], px[2] - fr[2]) < tol;
          if (glow) mat.setEmissiveTexture(await editTex(doc, mat.getBaseColorTexture(), nm + '_em', px => { const h = hit(px); for (let i = 0; i < 3; i++) px[i] = h ? to[i] * glow : 0; px[3] = 1; }, 256)).setEmissiveFactor([1, 1, 1]);
          mat.setBaseColorTexture(await editTex(doc, mat.getBaseColorTexture(), nm, px => { if (hit(px)) for (let i = 0; i < 3; i++) px[i] = to[i]; }));
        }
      }
    }
    const t = mat.getBaseColorTexture();
    mats.push({ n: mat.getName(), a: mat.getAlphaMode(), c: mat.getBaseColorFactor().map(x => +x.toFixed(2)), e: !!mat.getEmissiveTexture(), sh: ex.shader, s: t ? await texStats(t) : null, px: t?.getSize() });
  }

  // ----- root motion -----
  for (const c of clips) for (const tr of c.tracks) {
    if (tr.p !== 'translation' || c.src === 'generated' || !/^(origin|chara_root)$/i.test(tr.node.getName())) continue;
    const w = tr.node.getParentNode()?.getWorldMatrix() || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    const h = [0, 1, 2].filter(k => Math.abs(w[k * 4 + 1]) < 0.5); const cnt = tr.t.length, arr = tr.v;
    const d = h.map(k => arr[(cnt - 1) * 3 + k] - arr[k]);
    if (Math.hypot(...d) > 0.05 || /attack|faint|hit|walk|run|fly|ranged|roar/.test(c.role)) { const copy = new Float32Array(arr); for (let f = 0; f < cnt; f++) for (const k of h) copy[f * 3 + k] = arr[k]; tr.v = copy; }
  }

  // ----- geometry -----
  const inf = influence(doc);
  for (const c of clips) c.tracks = c.tracks.filter(t => inf.info.get(t.node)?.m > 0);
  // drop unused joints so their animation and nodes can go
  pruneJoints(doc);
  await doc.transform(prune({ keepLeaves: false, keepAttributes: false, propertyTypes: ['NODE', 'SKIN', 'MESH', 'PRIMITIVE', 'MATERIAL', 'TEXTURE', 'ACCESSOR'] }));
  let verts = 0;
  await doc.transform(weld());
  verts = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) verts += p.getAttribute('POSITION').getCount();
  const cap = (legend ? 14000 : 10000) * [1, 0.75, 0.6][level];
  if (verts > cap * 1.1) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: cap / verts, error: 0.002 + level * 0.002 }));
  const tex = (legend ? 768 : 512) >> (level > 1 ? 1 : 0);
  await doc.transform(dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: (legend ? 82 : 78) - level * 6, effort: 60 }), prune({ keepLeaves: false }));
  return { doc, clips, inf, air, notes: [...notes, ...warn], how, hidden, mats, verts, distinct };
}

function pruneJoints(doc) {
  const root = doc.getRoot();
  for (const skin of root.listSkins()) {
    const users = root.listNodes().filter(n => n.getSkin() === skin && n.getMesh());
    const J = skin.listJoints(); const used = new Uint8Array(J.length); const prims = new Set();
    for (const u of users) for (const p of u.getMesh().listPrimitives()) { prims.add(p); const j = p.getAttribute('JOINTS_0').getArray(), w = floats(p.getAttribute('WEIGHTS_0')); for (let i = 0; i < j.length; i++) if (w[i] > 0) used[j[i]] = 1; }
    const keep = J.map((_, i) => i).filter(i => used[i]); if (!keep.length || keep.length === J.length) continue;
    const remap = new Int32Array(J.length); keep.forEach((k, i) => remap[k] = i);
    const ibm = skin.getInverseBindMatrices(); const arr = new Float32Array(keep.length * 16); keep.forEach((k, i) => arr.set(ibm.getElement(k, []), i * 16));
    for (const j of J) skin.removeJoint(j); for (const k of keep) skin.addJoint(J[k]);
    skin.setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(arr).setBuffer(ibm.getBuffer())); skin.setSkeleton(null);
    for (const p of prims) { const acc = p.getAttribute('JOINTS_0'); const j = acc.getArray(), w = floats(p.getAttribute('WEIGHTS_0')); const o = new (keep.length < 256 ? Uint8Array : Uint16Array)(j.length); for (let i = 0; i < j.length; i++) o[i] = w[i] > 0 ? remap[j[i]] : 0; p.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(o).setBuffer(acc.getBuffer())); }
  }
}

// Choose rest values and measure every track once.
function analyse(clips, inf) {
  const groups = new Map();
  for (const c of clips) { for (const t of c.tracks) { let g = groups.get(t.node); if (!g) groups.set(t.node, g = {}); (g[t.p] ||= []).push({ c, t }); } }
  const all = [];
  for (const [node, g] of groups) for (const p in g) {
    const list = g[p]; const I = inf.info.get(node); const n = PATHS[p];
    const k = p === 'translation' ? I.ps : p === 'rotation' ? I.r * I.ps : I.r * I.ps; // raw -> world-ish
    const share = Math.sqrt(Math.min(1, I.m / inf.total));
    const orig = getRest(node, p);
    for (const e of list) { const t = e.t; let r = 0; for (let f = 1; f < t.t.length; f++) r = Math.max(r, rawDiff(p, t.v, 0, t.v, f * n)); e.range = r; e.v0 = Array.from(t.v.subarray(0, n)); }
    // candidate rest values
    const cands = [orig, ...list.filter(e => e.range * k < inf.size * 0.002).map(e => e.v0)];
    let best = orig, bs = -1; const missing = clips.length - list.length;
    for (const cd of cands) { let s = 0; if (rawDiff(p, cd, 0, orig, 0) * k < inf.size * 0.002) s += missing; for (const e of list) if (e.range * k < inf.size * 0.002 && rawDiff(p, cd, 0, e.v0, 0) * k < inf.size * 0.002) s++; if (s > bs) { bs = s; best = cd; } }
    if (best !== orig) {
      setRest(node, p, best.slice());
      if (missing) { const have = new Set(list.map(e => e.c)); for (const c of clips) if (!have.has(c)) { const t = { node, p, n, t: new Float32Array([0]), v: new Float32Array(orig), step: false }; c.tracks.push(t); list.push({ c, t, range: 0, v0: orig.slice() }); } }
    }
    for (const e of list) { let dev = 0; const t = e.t; for (let f = 0; f < t.t.length; f++) dev = Math.max(dev, rawDiff(p, t.v, f * n, best, 0));
      t.k = k; t.share = share; t.dev = dev * k / inf.size; t.range = e.range * k / inf.size; t.v0 = e.v0; all.push(t); }
  }
  return all;
}

const CLIPW = { idle: 1, walk: 1, attack: 1, hit: 1, faint: 1, run: 1.1, battle: 1.1, ranged: 1.2, fly: 1.2, flyFast: 1.3 };
function encode(clips, inf, q) {
  // q scales the allowed error, expressed as a fraction of model size.
  const out = [];
  for (const c of clips) {
    const cw = CLIPW[c.role] || 1.6; const tracks = []; let cost = 0;
    for (const t of c.tracks) {
      if (t.gate) { if (t.range === 0 && t.dev === 0) continue; const r = reduce(t, 0.1); tracks.push(r); cost += 150 + r.t.length * 6; continue; }
      const wgt = 0.35 + 0.65 * Math.min(1, t.share * 2.5);
      const qq = q * cw / wgt; const drop = 0.004 * qq, tol = 0.0016 * qq;
      if (t.dev < drop) continue;
      let r;
      if (t.range < drop) r = { ...t, t: new Float32Array([0]), v: new Float32Array(t.v0) };
      else { let raw = tol * inf.size / t.k; if (t.p === 'rotation') raw = clamp(raw, 0.002, 0.12); if (t.p === 'scale') raw = Math.max(raw, 0.004); r = { ...reduce(t, raw), src: t }; }
      tracks.push(r); cost += r.t.length > 1 ? 190 + r.t.length * 7 : 150;
    }
    if (!tracks.some(t => t.t.length > 1)) { // keep the most significant motion so the clip still animates
      const best = c.tracks.filter(t => !t.gate).sort((a, b) => b.range - a.range)[0];
      if (best && best.range > 0) { const i = tracks.findIndex(t => t.node === best.node && t.p === best.p); if (i >= 0) tracks.splice(i, 1); tracks.push(reduce(best, best.range * inf.size / best.k * 0.05)); }
    }
    shareTimelines(tracks, c.dur);
    // one track must span the full duration
    const longest = tracks.reduce((a, t) => (!a || t.t[t.t.length - 1] > a.t[a.t.length - 1]) ? t : a, null);
    if (longest && longest.t[longest.t.length - 1] < c.dur - 1e-3) { const n = longest.n; const T = new Float32Array(longest.t.length + 1), V = new Float32Array(longest.v.length + n); T.set(longest.t); V.set(longest.v); T[T.length - 1] = c.dur; V.set(longest.v.subarray(longest.v.length - n), longest.v.length); tracks[tracks.indexOf(longest)] = { ...longest, t: T, v: V }; }
    out.push({ c, tracks, cost });
  }
  return out;
}

// Put tracks of similar density on one shared timeline; this saves an accessor per track and compresses better.
function shareTimelines(tracks, dur) {
  const anim = tracks.map((t, i) => i).filter(i => tracks[i].t.length > 1 && !tracks[i].step && tracks[i].src);
  if (anim.length < 4 || dur <= 0) return;
  const buckets = new Map();
  for (const i of anim) { const b = Math.max(2, Math.round(Math.log2(tracks[i].t.length) * 1.5)); if (!buckets.has(b)) buckets.set(b, []); buckets.get(b).push(i); }
  const keys = [...buckets.keys()].sort((a, b) => a - b);
  // merge tiny buckets upward
  for (let k = 0; k < keys.length - 1; k++) if (buckets.get(keys[k]).length < 6) { buckets.get(keys[k + 1]).push(...buckets.get(keys[k])); buckets.delete(keys[k]); }
  const o = [0, 0, 0, 0];
  for (const list of buckets.values()) {
    if (list.length < 3) continue;
    const cnts = list.map(i => tracks[i].t.length).sort((a, b) => a - b);
    const N = Math.max(3, Math.min(Math.ceil(dur * 30) + 1, Math.max(Math.round(cnts[Math.floor(cnts.length * 0.8)] * 1.8), Math.min(8, Math.ceil(dur * 6)))));
    const T = Float32Array.from({ length: N }, (_, f) => dur * f / (N - 1));
    for (const i of list) {
      const t = tracks[i], n = t.n, V = new Float32Array(N * n);
      for (let f = 0; f < N; f++) { sample(t.src, T[f], o); if (n === 4 && f && o[0] * V[f * 4 - 4] + o[1] * V[f * 4 - 3] + o[2] * V[f * 4 - 2] + o[3] * V[f * 4 - 1] < 0) for (let k = 0; k < 4; k++) o[k] = -o[k]; for (let k = 0; k < n; k++) V[f * n + k] = o[k]; }
      tracks[i] = { ...t, t: T, v: V };
    }
  }
}

function writeClips(doc, enc, air, fix) {
  const root = doc.getRoot(); const buf = root.listBuffers()[0];
  const cache = new Map();
  const acc = (type, arr) => { const key = type + Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength).toString('latin1'); let a = cache.get(key); if (!a) cache.set(key, a = doc.createAccessor().setType(type).setArray(arr).setBuffer(buf)); return a; };
  const alias = {}, have = {};
  for (const { c, tracks } of enc) {
    const a = doc.createAnimation(c.role);
    for (const t of tracks) { const s = doc.createAnimationSampler().setInput(acc('SCALAR', t.t)).setOutput(acc(TYPE(t.n), t.v)).setInterpolation(t.step && t.t.length > 1 ? 'STEP' : 'LINEAR'); a.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(t.node).setTargetPath(t.p).setSampler(s)); }
    have[c.role] = c.role; for (const r of c.roles.slice(1)) { alias[r] = c.role; have[r] = c.role; }
  }
  const res = k => have[k] || (FB[k] ? res(FB[k]) : 'idle');
  for (const k in FB) if (!have[k]) alias[k] = res(k);
  const scene = root.getDefaultScene() || root.listScenes()[0];
  let top = scene.listChildren()[0];
  if (scene.listChildren().length > 1 || fix.xform || top.getMesh()) { const w = doc.createNode('root'); for (const ch of scene.listChildren()) { scene.removeChild(ch); w.addChild(ch); } scene.addChild(w); top = w; }
  if (fix.xform) { const x = fix.xform; if (x.s) top.setScale([x.s, x.s, x.s]); if (x.t) top.setTranslation(x.t); if (x.r) top.setRotation(x.r); }
  top.setExtras({ alias, air, v2: 1 });
  return () => { root.listAnimations().forEach(killAnim); for (const a of cache.values()) a.dispose(); };
}

async function build(job) {
  const fix = { ...(FIXES[job.id] || {}), ...(job.fix || {}) };
  if (job.game === 'sword-shield') { for (const d of ["tmp", "egginfo"]) fs.mkdirSync(`${W}/${d}`, { recursive: true }); job.glb = await convertEgg(job.src, `${W}/tmp/${job.id}.${process.pid}.glb`, fix); fs.copyFileSync(job.glb.replace(/\.glb$/, '.json'), `${W}/egginfo/${job.id}.json`); }
  const legend = isLegend(job.id);
  const budget = (fix.budget || (legend ? 880 : 480)) * 1000;
  let level = 0, result;
  for (;;) {
    const P = await prepare(job, fix, level);
    const { doc, clips, inf } = P;
    analyse(clips, inf);
    // measure geometry + textures
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 }));
    const base = (await io.writeBinary(doc)).byteLength;
    if (base > budget * 0.55 && level < 2) { level++; continue; }
    // Heavy rigs may borrow some of the headroom light ones leave.
    const est = e => e.reduce((s, x) => s + x.cost, 0);
    const shed = SHED.filter(r => !(fix.keep || []).includes(r));
    const q0 = legend ? 0.75 : 0.9;
    const plan = [[1, 0], [1.25, 0], [1.25, 2], [1.5, 3], [1.5, 4], [1.8, 5], [1.8, 6], [2.1, 6], [2.1, 7], [2.5, 8], [2.5, 9], [3, 9], [3, 10], [3.6, 10], [3.6, 11], [4.5, 12], [6, 12]];
    const cacheE = new Map(); const at = i => { if (!cacheE.has(i)) { const [qq, ns] = plan[i]; const gone = new Set(shed.slice(0, ns)); cacheE.set(i, encode(clips.filter(c => c.roles.some(r => !gone.has(r))), inf, q0 * qq)); } return cacheE.get(i); };
    let scaleK = 1, pi = 0, bytes, enc, limit = budget;
    if (fix.raw) { enc = clips.map(c => ({ c, tracks: c.tracks.filter(t => t.dev > 1e-5), cost: 1 })); writeClips(doc, enc, P.air, fix); bytes = compactGLB(await io.writeBinary(doc)); } else
    for (let attempt = 0; attempt < 5; attempt++) {
      const room = lim => Math.max(lim * 0.4, lim - base);
      if (attempt === 0 && est(at(7)) > room(budget)) limit = budget * (legend ? 1.03 : 1.3);
      pi = 0; while (pi < plan.length - 1 && est(at(pi)) * scaleK > room(limit)) pi++;
      enc = at(pi); const undo = writeClips(doc, enc, P.air, fix);
      bytes = compactGLB(await io.writeBinary(doc));
      const real = (bytes.byteLength - base) / Math.max(1, est(enc));
      const over = bytes.byteLength > limit * 1.03 && pi < plan.length - 1;
      const under = pi > 0 && est(at(pi - 1)) * real < room(limit) * 0.97;
      if ((!over && !under) || attempt === 4) break;
      scaleK = real * (over ? 1.04 + attempt * 0.03 : 1.02); undo();
    }
    const q = q0 * plan[pi][0];
    fs.mkdirSync(path.dirname(job.out), { recursive: true }); fs.writeFileSync(job.out, bytes);
    result = { id: job.id, game: job.game, src: job.src, bytes: bytes.byteLength, base, q: +q.toFixed(2), level, air: P.air, how: P.how, verts: P.verts, distinct: P.distinct, clips: Object.fromEntries(enc.map(e => [e.c.role, e.c.src])), chans: enc.reduce((s, e) => s + e.tracks.length, 0), notes: P.notes, hidden: P.hidden, mats: P.mats };
    break;
  }
  return result;
}

const args = process.argv.slice(2);
const jobs = args.length === 1 ? readJSON(args[0]) : [{ id: args[0], game: args[1], src: args[2], out: args[3] || `${W}/tmp/${args[0]}.glb` }];
console.warn = () => {};
for (const job of jobs) {
  const t0 = Date.now(); let r;
  try { r = await build(job); console.log(job.id, `${(r.bytes / 1000) | 0}K base=${(r.base / 1000) | 0}K q=${r.q} L${r.level} clips=${Object.keys(r.clips).length}/${r.distinct} ch=${r.chans} ${r.how}${r.air ? ' AIR' : ''} ${r.notes.join(';')} ${((Date.now() - t0) / 1000).toFixed(1)}s`); }
  catch (e) { r = { id: job.id, game: job.game, src: job.src, err: String(e.message || e) }; console.log('ERR', job.id, e.stack || e); }
  if (job.glb) for (const f of [job.glb, job.glb.replace(/\.glb$/, '.json')]) fs.rmSync(f, { force: true });
  if (job.meta) writeJSON(job.meta, r);
}
