// Builds the NPC cast from Let's Go character models:
//   assets/npc/<id>.glb, assets/img/npc/<id>.webp, src/npcs4.json
// python3 tools/x3_npc_fetch.py get lets-go-eevee && node tools/x4n_build.mjs [ids...]
// NOPORTRAIT=1 skips portrait rendering.
import { NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample, textureCompress, meshopt, simplify, weld, compactPrimitive, joinPrimitives } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { Matrix4, Vector3, Quaternion } from 'three';
import sharp from 'sharp';
import fs from 'node:fs';

const GAME = 'lets-go-eevee';
const WORK = 'work/x4/npc';
const OUT = 'assets/npc', IMG = 'assets/img/npc', MANIFEST = 'src/npcs4.json';

// clips: extra role -> source clip. alias: per-character override of the fallback choice.
// SHOCK: this character's defeat pose reads as shock, so it stands in for surprised.
const SHOCK = { sad: 'idle', surprised: 'lose' };
const CULT = { cult: 1 };
const CAST = {
  'grunt-m': { slug: 'team-rocket-grunt-male', ...CULT, logo: 1 }, 'grunt-f': { slug: 'team-rocket-grunt-female', ...CULT, logo: 1 },
  'cmd-a': { slug: 'archer', ...CULT, logo: 1, hue: 150 }, 'cmd-b': { slug: 'sabrina', ...CULT, hue: 40 }, 'cmd-c': { slug: 'koga', ...CULT, hue: 90 },
  'cmd-d': { slug: 'agatha', ...CULT, hue: 130 }, 'cmd-e': { slug: 'punk-guy', ...CULT }, 'cmd-f': { slug: 'juggler', ...CULT, hue: 0 },
  hierophant: { slug: 'giovanni', ...CULT, logo: 1 },
  brock: { slug: 'brock' }, misty: { slug: 'misty' }, erika: { slug: 'erika' }, surge: { slug: 'lt-surge' }, lorelei: { slug: 'lorelei' }, blaine: { slug: 'blaine' },
  bruno: { slug: 'bruno' }, green: { slug: 'green' }, blue: { slug: 'blue' }, mina: { slug: 'mina' }, red: { slug: 'red' },
  fuji: { slug: 'mr-fuji' }, guide: { slug: 'gym-guide' }, lass: { slug: 'lass' }, rocker: { slug: 'rocker' }, tamer: { slug: 'tamer' }, beauty: { slug: 'beauty' },
  gentleman: { slug: 'gentleman' }, birder: { slug: 'bird-keeper' }, maniac: { slug: 'poke-maniac' }, officer: { slug: 'police-officer' }, aide: { slug: 'research-assistant' }, burglar: { slug: 'burglar' },
};

const ROLES = ['idle', 'walk', 'run', 'battle', 'throw', 'order', 'talk', 'wave', 'cheer', 'think', 'angry', 'sad', 'surprised', 'happy', 'lose', 'look', 'idle2'];
const CLIPS = {
  idle: 'fi0001_wait01_loop', walk: 'fi0010_walk01_loop', run: 'fi0012_run01_loop',
  battle: 'ba0001_wait01_loop', throw: 'ba0030_ball01', order: 'ba0050_order01',
  talk: 'fi0025_speak01_loop', lose: 'ba0061_lose01_loop',
};
// Required roles and their fallbacks, nearest first.
const FALLBACK = {
  run: ['walk'], battle: ['idle'], talk: ['idle'], throw: ['order', 'talk'], order: ['throw', 'talk'],
  cheer: ['happy', 'order', 'talk'], sad: ['lose'], surprised: ['battle'], look: ['idle2'],
};

await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const quiet = new Logger(Logger.Verbosity.ERROR);
const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const GET = { translation: 'getTranslation', rotation: 'getRotation', scale: 'getScale' };
const SET = { translation: 'setTranslation', rotation: 'setRotation', scale: 'setScale' };
const diff = (a, b, n, ao = 0, bo = 0) => {
  let d = 0, d2 = 0;
  for (let k = 0; k < n; k++) { d = Math.max(d, Math.abs(a[ao + k] - b[bo + k])); d2 = Math.max(d2, Math.abs(a[ao + k] + b[bo + k])); }
  return n === 4 ? Math.min(d, d2) : d;
};
const isConst = (arr, n) => { for (let i = n; i < arr.length; i += n) if (diff(arr, arr, n, i, 0) > 1e-4) return false; return true; };

// Reads a clip into plain per-node tracks.
function readClip(a) {
  const tr = new Map(); let dur = 0;
  for (const c of a.listChannels()) {
    const node = c.getTargetNode(), path = c.getTargetPath();
    if (!node || !GET[path]) continue; // KHR_animation_pointer (eye atlas offsets)
    const s = c.getSampler();
    const t = Float32Array.from(s.getInput().getArray()), v = Float32Array.from(s.getOutput().getArray());
    dur = Math.max(dur, t[t.length - 1] || 0);
    if (!tr.has(node)) tr.set(node, {});
    tr.get(node)[path] = { t, v, n: path === 'rotation' ? 4 : 3, step: s.getInterpolation() === 'STEP' };
  }
  const hidden = new Set((a.getExtras().visibilityTracks || []).filter(x => x.visible === false).map(x => x.mesh));
  return { tr, dur, hidden };
}
function sample(k, time) {
  let i = 0; while (i < k.t.length - 1 && k.t[i + 1] <= time) i++;
  const a = Array.from(k.v.slice(i * k.n, i * k.n + k.n));
  if (k.step || i === k.t.length - 1) return a;
  const b = Array.from(k.v.slice((i + 1) * k.n, (i + 2) * k.n)), u = (time - k.t[i]) / (k.t[i + 1] - k.t[i]);
  if (k.n === 4) return new Quaternion(...a).slerp(new Quaternion(...b), u).toArray();
  return a.map((x, j) => x + (b[j] - x) * u);
}
// World-space bounds of the skinned meshes in a given pose.
function posedBounds(nodes, skin, clip, time) {
  const saved = [];
  for (const [node, paths] of clip.tr) for (const p in paths) { saved.push([node, p, node[GET[p]]()]); node[SET[p]](sample(paths[p], time)); }
  const ibm = skin.getInverseBindMatrices(), m = [];
  const mats = skin.listJoints().map((j, i) => new Matrix4().fromArray(j.getWorldMatrix()).multiply(new Matrix4().fromArray(ibm.getElement(i, m))));
  for (const [node, p, v] of saved) node[SET[p]](v);
  const min = new Vector3(1e9, 1e9, 1e9), max = new Vector3(-1e9, -1e9, -1e9), P = [], J = [], W = [], v = new Vector3(), o = new Vector3();
  for (const node of nodes) {
    if (clip.hidden.has(node.getName())) continue;
    for (const p of node.getMesh().listPrimitives()) {
      const pa = p.getAttribute('POSITION'), ja = p.getAttribute('JOINTS_0'), wa = p.getAttribute('WEIGHTS_0');
      for (const i of new Set(p.getIndices().getArray())) {
        pa.getElement(i, P); ja.getElement(i, J); wa.getElement(i, W); o.set(0, 0, 0);
        for (let k = 0; k < 4; k++) if (W[k] > 0) o.addScaledVector(v.fromArray(P).applyMatrix4(mats[J[k]]), W[k]);
        min.min(o); max.max(o);
      }
    }
  }
  return { min, max };
}
function usedJoints(node) {
  const joints = node.getSkin().listJoints(), used = new Set(), J = [], W = [];
  for (const p of node.getMesh().listPrimitives()) {
    const ja = p.getAttribute('JOINTS_0'), wa = p.getAttribute('WEIGHTS_0');
    for (const i of new Set(p.getIndices().getArray())) { ja.getElement(i, J); wa.getElement(i, W); for (let k = 0; k < 4; k++) if (W[k] > 0) used.add(joints[J[k]]); }
  }
  return used;
}

// Crops the neutral expression out of the eye atlas and bakes the UV transform, so the
// eyes keep full resolution inside the 512 px texture budget.
async function bakeEyes(doc, mat, prims) {
  const tex = mat.getBaseColorTexture(), info = mat.getBaseColorTextureInfo();
  const xf = info.getExtension('KHR_texture_transform');
  const [sx, sy] = xf ? xf.getScale() : [1, 1], [ox, oy] = xf ? xf.getOffset() : [0, 0];
  const [W, H] = tex.getSize();
  let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9;
  const uvs = prims.map(p => {
    const a = Float32Array.from(p.getAttribute('TEXCOORD_0').getArray());
    for (let i = 0; i < a.length; i += 2) { a[i] = a[i] * sx + ox; a[i + 1] = a[i + 1] * sy + oy; }
    let mu = 0, mv = 0; for (let i = 0; i < a.length; i += 2) { mu += a[i]; mv += a[i + 1]; }
    const fu = Math.floor(mu / (a.length / 2)), fv = Math.floor(mv / (a.length / 2));
    for (let i = 0; i < a.length; i += 2) { a[i] -= fu; a[i + 1] -= fv; u0 = Math.min(u0, a[i]); u1 = Math.max(u1, a[i]); v0 = Math.min(v0, a[i + 1]); v1 = Math.max(v1, a[i + 1]); }
    return a;
  });
  const pad = 4;
  const x = Math.max(0, Math.floor(u0 * W) - pad), y = Math.max(0, Math.floor(v0 * H) - pad);
  const w = Math.min(W, Math.ceil(u1 * W) + pad) - x, h = Math.min(H, Math.ceil(v1 * H) + pad) - y;
  tex.setImage(await sharp(tex.getImage()).removeAlpha().extract({ left: x, top: y, width: w, height: h }).png().toBuffer()).setMimeType('image/png');
  prims.forEach((p, i) => {
    const a = uvs[i];
    for (let k = 0; k < a.length; k += 2) { a[k] = Math.min(1, Math.max(0, (a[k] * W - x) / w)); a[k + 1] = Math.min(1, Math.max(0, (a[k + 1] * H - y) / h)); }
    p.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(a).setBuffer(doc.getRoot().listBuffers()[0]));
  });
  info.setExtension('KHR_texture_transform', null); info.setWrapS(33071).setWrapT(33071);
}

async function build(id) {
  const C = CAST[id];
  const doc = await io.read(`${WORK}/raw/${GAME}.${C.slug}.glb`); doc.setLogger(quiet);
  const root = doc.getRoot(), buf = root.listBuffers()[0];
  for (const e of root.listExtensionsUsed()) if (/pointer|clearcoat|emissive_strength|unlit/.test(e.extensionName)) e.dispose();
  const sceneRoot = root.listScenes()[0].listChildren()[0];
  const byName = {}; for (const n of root.listNodes()) byName[n.getName()] ||= n;

  // ---- clip selection
  const src = Object.fromEntries(root.listAnimations().map(a => [a.getName(), a]));
  const want = { ...CLIPS, ...C.clips }, clips = {}, owner = new Map(), alias = {};
  for (const role of ROLES) {
    const a = src[want[role]]; if (!a) { if (C.clips?.[role]) throw new Error('missing ' + want[role]); continue; }
    if (owner.has(a)) { alias[role] = owner.get(a); continue; }
    owner.set(a, role); clips[role] = readClip(a);
  }
  for (const k of ['idle', 'walk']) if (!clips[k]) throw new Error('missing ' + k);
  for (const [role, list] of Object.entries(FALLBACK)) {
    if (clips[role] || alias[role]) continue;
    const pick = [C.alias?.[role], ...list, 'idle'].find(r => r && clips[r]);
    alias[role] = pick;
  }
  for (const a of root.listAnimations()) { a.listChannels().forEach(c => c.dispose()); a.listSamplers().forEach(s => s.dispose()); a.dispose(); }
  const all = Object.values(clips);

  // ---- meshes and per-clip visibility
  const skin = root.listSkins()[0];
  let meshNodes = [];
  for (const node of root.listNodes()) {
    if (!node.getMesh()) continue;
    const vis = node.getExtension('KHR_node_visibility'), n = node.getName();
    const drop = all.every(c => c.hidden.has(n)) || (vis && !vis.getVisible());
    if (drop) { node.setMesh(null); node.setSkin(null); } else meshNodes.push(node);
  }
  for (const e of root.listExtensionsUsed()) if (/visibility/.test(e.extensionName)) e.dispose();

  for (const node of meshNodes) for (const p of node.getMesh().listPrimitives()) {
    const mat = p.getMaterial();
    if (mat && mat.getBaseColorFactor()[3] < 0.05) { p.dispose(); continue; }
    for (const s of p.listSemantics()) if (/^(COLOR|TANGENT|_|TEXCOORD_[1-9]|JOINTS_[1-9]|WEIGHTS_[1-9])/.test(s)) p.setAttribute(s, null);
    compactPrimitive(p);
  }

  // ---- root motion: pin Origin, remove net drift of the waist
  const origin = byName.Origin, waist = byName.Waist;
  for (const c of all) {
    c.tr.delete(origin); c.tr.delete(sceneRoot); c.tr.delete(origin.getParentNode());
    const k = c.tr.get(waist)?.translation; if (!k) continue;
    const N = k.t.length, last = (N - 1) * 3, dx = k.v[last] - k.v[0], dz = k.v[last + 2] - k.v[2];
    if (Math.hypot(dx, dz) > 0.15) for (let i = 0; i < N; i++) { const u = k.t[i] / c.dur; k.v[i * 3] -= dx * u; k.v[i * 3 + 2] -= dz * u; }
  }

  // ---- face +Z, feet on y=0
  const fwd = byName.LToe.getWorldTranslation()[2] - byName.LFoot.getWorldTranslation()[2];
  if (fwd < 0) origin.setRotation([0, 1, 0, 0]);
  const box = posedBounds(meshNodes, skin, clips.idle, 0.01);
  if (Math.abs(box.min.y) > 0.005) origin.setTranslation([0, -box.min.y, 0]);
  const height = +(box.max.y - box.min.y).toFixed(2);

  // ---- props shown in only some clips: collapse their dedicated bones where hidden
  const toggled = meshNodes.filter(n => all.some(c => c.hidden.has(n.getName())));
  if (toggled.length) {
    const joints = new Map(meshNodes.map(n => [n, usedJoints(n)]));
    const under = (j, r) => { for (; j; j = j.getParentNode()) if (j === r) return true; return false; };
    for (const node of toggled) {
      const roots = [...joints.get(node)].filter(j => ![...joints.get(node)].some(o => o !== j && under(j, o)));
      const key = c => c.hidden.has(node.getName());
      const clash = meshNodes.some(o => o !== node && [...joints.get(o)].some(j => roots.some(r => under(j, r))) && all.some(c => c.hidden.has(o.getName()) !== key(c)));
      if (clash) { console.warn(id, 'cannot toggle', node.getName()); if (key(clips.idle)) { node.setMesh(null); node.setSkin(null); meshNodes = meshNodes.filter(n => n !== node); } continue; }
      for (const r of roots) for (const c of all) if (key(c)) {
        if (!c.tr.has(r)) c.tr.set(r, {});
        c.tr.get(r).scale = { t: new Float32Array([0, c.dur]), v: new Float32Array(6), n: 3, step: true };
      }
    }
  }

  // ---- write clips; channels constant across every clip become the rest pose
  const keys = new Map();
  for (const c of all) for (const [node, paths] of c.tr) for (const p in paths) { if (!keys.has(node)) keys.set(node, new Set()); keys.get(node).add(p); }
  for (const [node, paths] of keys) for (const p of paths) {
    const n = p === 'rotation' ? 4 : 3, rest = node[GET[p]]();
    const val = c => c.tr.get(node)?.[p];
    const first = val(clips.idle)?.v || rest;
    if (all.every(c => { const k = val(c); return (!k || isConst(k.v, n)) && diff(k ? k.v : rest, first, n) < 1e-3; })) {
      node[SET[p]](Array.from(first.slice(0, n)));
      for (const c of all) if (val(c)) delete c.tr.get(node)[p];
    }
  }
  for (const [role, c] of Object.entries(clips)) {
    const a = doc.createAnimation(role); let longest = 0, any = null;
    const add = (node, p, t, v, step) => {
      const s = doc.createAnimationSampler().setInterpolation(step ? 'STEP' : 'LINEAR')
        .setInput(doc.createAccessor().setType('SCALAR').setArray(t).setBuffer(buf))
        .setOutput(doc.createAccessor().setType(p === 'rotation' ? 'VEC4' : 'VEC3').setArray(v).setBuffer(buf));
      a.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(p).setSampler(s));
      longest = Math.max(longest, t[t.length - 1]);
    };
    for (const [node, paths] of c.tr) for (const p in paths) {
      const k = paths[p]; any ||= [node, p, k];
      if (!isConst(k.v, k.n)) { add(node, p, k.t, k.v, k.step); continue; }
      if (diff(k.v, node[GET[p]](), k.n) < 1e-3) continue;
      const v0 = Array.from(k.v.slice(0, k.n));
      add(node, p, new Float32Array([0, c.dur]), new Float32Array([...v0, ...v0]), false);
    }
    if (longest < c.dur - 1e-3 && any) { // keep the clip length
      const [node, p, k] = any;
      for (const ch of a.listChannels()) if (ch.getTargetNode() === node && ch.getTargetPath() === p) { ch.getSampler().dispose(); ch.dispose(); }
      const v0 = Array.from(k.v.slice(0, k.n));
      if (isConst(k.v, k.n)) add(node, p, new Float32Array([0, c.dur]), new Float32Array([...v0, ...v0]), false);
      else { const e = Array.from(k.v.slice(-k.n)); add(node, p, new Float32Array([...k.t, c.dur]), new Float32Array([...k.v, ...e]), k.step); }
    }
  }
  sceneRoot.setExtras({ alias, v2: 1 });

  // ---- materials, then one primitive per material
  const groups = new Map();
  for (const node of meshNodes) for (const p of node.getMesh().listPrimitives()) {
    const m = p.getMaterial(); if (!groups.has(m)) groups.set(m, []); groups.get(m).push(p);
  }
  const merged = doc.createMesh(id);
  for (const [mat, prims] of groups) {
    if (/eye/i.test(mat.getName())) await bakeEyes(doc, mat, prims);
    else if (mat.getBaseColorTexture() && mat.getAlphaMode() === 'OPAQUE') {
      const tex = mat.getBaseColorTexture();
      tex.setImage(await sharp(tex.getImage()).removeAlpha().png().toBuffer()).setMimeType('image/png');
    }
    if (C.cult && !/eye|face|skin|mouth/i.test(mat.getName()) && mat.getBaseColorTexture()) {
      const tex = mat.getBaseColorTexture(); let im = sharp(tex.getImage()); if (C.hue) im = sharp(await im.modulate({ hue: C.hue }).png().toBuffer());
      const { data, info } = await im.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      for (let i = 0; i < data.length; i += 4) { const r = data[i], g = data[i + 1], b = data[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        if (mx < 120 && mx - mn < 60) { const v = (r + g + b) / 3; data[i] = Math.min(255, v * 1.9 + 34); data[i + 1] = v * 0.55; data[i + 2] = v * 0.8 + 14; }
        else if (C.logo && r > 70 && r > g * 1.7 && r > b * 1.5) { data[i] = 150; data[i + 1] = 40; data[i + 2] = 62; } }
      tex.setImage(await sharp(data, { raw: info }).png().toBuffer()).setMimeType('image/png');
    }
    mat.setExtras({}); mat.setOcclusionTexture(null); mat.setNormalTexture(null); mat.setMetallicRoughnessTexture(null);
    mat.setMetallicFactor(0); mat.setRoughnessFactor(0.7);
    if (mat.getEmissiveTexture()) mat.setEmissiveFactor([1, 1, 1]); else mat.setEmissiveFactor([0, 0, 0]);
    merged.addPrimitive(prims.length > 1 ? joinPrimitives(prims) : prims[0].clone());
  }
  const parent = meshNodes[0].getParentNode() || root.listScenes()[0];
  for (const node of meshNodes) { node.setMesh(null); node.setSkin(null); }
  parent.addChild(doc.createNode(id + '_mesh').setMesh(merged).setSkin(skin));
  for (const m of root.listMeshes()) if (m !== merged) { m.listPrimitives().forEach(p => p.dispose()); m.dispose(); }

  let verts = 0; for (const p of merged.listPrimitives()) verts += p.getAttribute('POSITION').getCount();
  const steps = [prune({ keepLeaves: false, keepAttributes: false }), resample({ tolerance: 1e-3 }), dedup()];
  if (verts > 16000) steps.push(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 14000 / verts, error: 0.002 }));
  steps.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 85 }), prune({ keepLeaves: false }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await doc.transform(...steps);
  const out = `${OUT}/${id}.glb`; await io.write(out, doc);
  const mb = fs.statSync(out).size / 1e6;
  console.log(id.padEnd(11), mb.toFixed(2) + 'MB', `h=${height}`, `y0=${box.min.y.toFixed(3)}`, Object.keys(clips).join(','));
  return { src: `${GAME}/${C.slug}`, h: height, clips: Object.keys(clips) };
}

// ---- portraits, rendered in headless Chrome
const PORTRAIT_JS = `
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const S = 576;
const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setSize(S, S); r.setClearColor(0x000000, 0);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
window.portrait = async (url, o = {}) => {
  const g = await loader.loadAsync(url); const sc = new THREE.Scene(); sc.add(g.scene);
  sc.add(new THREE.HemisphereLight(0xffffff, 0x8a8494, 2.0));
  const key = new THREE.DirectionalLight(0xfff4e6, 1.7); key.position.set(1.5, 3, 4); sc.add(key);
  const rim = new THREE.DirectionalLight(0xcfe0ff, 0.8); rim.position.set(-3, 2, -2); sc.add(rim);
  const mixer = new THREE.AnimationMixer(g.scene);
  mixer.clipAction(g.animations.find(a => a.name === 'idle')).play(); mixer.update(o.t ?? 0.01);
  const B = {}; g.scene.traverse(n => { if (n.isBone) B[n.name] = n; if (n.isMesh) { n.frustumCulled = false; n.material.roughness = 0.8; if (o.hide && new RegExp(o.hide).test(n.material.name)) n.visible = false; } });
  g.scene.updateMatrixWorld(true);
  const wp = n => B[n].getWorldPosition(new THREE.Vector3());
  const head = wp('Head'), sh = wp('LArm').add(wp('RArm')).multiplyScalar(0.5);
  // Top of the head geometry and centre of the eyes.
  const hi = new Map(); let top = -1e9, ne = 0; const v = new THREE.Vector3(), eye = new THREE.Vector3();
  const inHead = b => { if (!hi.has(b)) { let p = b; while (p && p !== B.Head) p = p.parent; hi.set(b, !!p); } return hi.get(b); };
  g.scene.traverse(m => { if (!m.isSkinnedMesh || !m.visible) return; const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, isEye = /eye/.test(m.material.name);
    for (let i = 0; i < si.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (inHead(m.skeleton.bones[si.getComponent(i, k)])) w += sw.getComponent(i, k);
      if (w < 0.9) continue; m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld);
      top = Math.max(top, v.y); if (isEye) { eye.add(v); ne++; } } });
  eye.multiplyScalar(1 / ne);
  // Frame from just above the hair down past the shoulders, keeping the eyes in the upper half.
  const up = top - eye.y, down = Math.max(eye.y - sh.y + 0.17, 0.3);
  const span = Math.max(up + down + 0.04, 0.6) * (o.zoom ?? 1);
  const cy = top + 0.04 - span / 2 + (o.dy ?? 0);
  const ctr = new THREE.Vector3(eye.x * 0.5 + head.x * 0.5, cy, head.z * 0.6 + eye.z * 0.4);
  const cam = new THREE.PerspectiveCamera(22, 1, 0.1, 20); const d = span / 2 / Math.tan(11 * Math.PI / 180);
  const yaw = o.yaw ?? 0.32;
  cam.position.set(ctr.x + Math.sin(yaw) * d, ctr.y + d * 0.06, ctr.z + Math.cos(yaw) * d); cam.lookAt(ctr);
  r.render(sc, cam);
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.drawImage(r.domElement, 0, 0);
  const f = x.createLinearGradient(0, S * 0.82, 0, S); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,1)');
  x.globalCompositeOperation = 'destination-out'; x.fillStyle = f; x.fillRect(0, S * 0.82, S, S * 0.18);
  return c.toDataURL('image/png');
};
window.ready = true;`;

async function portraits(ids) {
  const { build: bundle } = await import('esbuild');
  const { withBrowser, waitReady } = await import('./harness.mjs');
  await bundle({ stdin: { contents: PORTRAIT_JS, resolveDir: process.cwd() }, bundle: true, format: 'iife', outfile: `${WORK}/portrait.out.js`, logLevel: 'warning' });
  fs.writeFileSync(`${WORK}/portrait.html`, '<html><body><script src="portrait.out.js"></script></body></html>');
  await withBrowser(async ({ page, url, errors }) => {
    await page.goto(`${url}/${WORK}/portrait.html`); await waitReady(page, errors);
    for (const id of ids) {
      const png = await page.evaluate(a => window.portrait(...a), [`/${OUT}/${id}.glb`, CAST[id].portrait || {}]);
      await sharp(Buffer.from(png.split(',')[1], 'base64')).resize(192, 192, { kernel: 'lanczos3' }).webp({ quality: 90, alphaQuality: 95 }).toFile(`${IMG}/${id}.webp`);
    }
  });
}

for (const d of [OUT, IMG, WORK]) fs.mkdirSync(d, { recursive: true });
const ids = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(CAST);
const prev = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {};
const ok = []; for (const id of ids) { try { prev[id] = await build(id); ok.push(id); } catch (e) { console.log('FAILED', id, e.message); } }
const manifest = Object.fromEntries(Object.keys(CAST).filter(k => prev[k]).map(k => [k, prev[k]]));
fs.writeFileSync(MANIFEST, '{\n' + Object.entries(manifest).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n');
if (!process.env.NOPORTRAIT) await portraits(ok);
const total = Object.keys(manifest).reduce((s, k) => s + fs.statSync(`${OUT}/${k}.glb`).size, 0);
console.log(Object.keys(manifest).length, 'models,', (total / 1e6).toFixed(2), 'MB');
