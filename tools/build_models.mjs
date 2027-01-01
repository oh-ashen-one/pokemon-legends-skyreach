import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample, textureCompress, meshopt, cloneDocument } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const ROLES = ['idle', 'battle', 'fidget', 'walk', 'run', 'sleep', 'wake', 'eat', 'roar', 'attack', 'attack2', 'ranged', 'beamStart', 'beam', 'beamEnd', 'hit', 'hit2', 'faint', 'down', 'cheer', 'notice'];

// SV clips are in canonical order; anchor on the stun triplet.
function svMap(names, over = {}) {
  const idx = (re, from = 0) => names.findIndex((n, i) => i >= from && re.test(n));
  const m = {};
  m.idle = 0;
  const hasBattle = /battle/i.test(names[1]);
  m.battle = hasBattle ? 1 : 0;
  m.fidget = hasBattle ? 2 : 1;
  m.walk = idx(/^turn left/i) + 1; m.run = m.walk + 1;
  const s0 = idx(/stun|stagger - lose/i);
  m.hit2 = s0 - 1; m.hit = s0 - 2; m.beamEnd = s0 - 3; m.beam = s0 - 4; m.beamStart = s0 - 5; m.ranged = s0 - 6; m.attack2 = s0 - 7; m.attack = s0 - 8;
  m.faint = s0 + 3; m.down = s0 + 4; m.cheer = s0 + 6; m.notice = s0 + 7;
  m.roar = m.attack - 2; m.eat = m.roar - 2;
  const sl = idx(/sleep/i) + (names.includes('Yawn and Lie Down') ? -1 : 0);
  m.sleep = sl + 1; m.wake = sl + 2;
  return { ...m, ...over };
}
const named = (names, map) => Object.fromEntries(Object.entries(map).map(([k, v]) => { let i = names.indexOf(v); if (i < 0) i = names.findIndex(n => n.includes(v)); if (i < 0) console.log('missing', k, v); return [k, i]; }).filter(([, i]) => i >= 0));

const ZA = { idle: '00000_', battle: '00001_', fidget: '00010_', walk: '00030_', run: '00100_', sleep: '00281_', wake: '00282_', eat: '00294_', roar: '00300_', attack: '00400_', attack2: '00400_', ranged: '00450_', beamStart: '00460_', beam: '00461_', beamEnd: '00462_', hit: '00500_', hit2: '00501_', faint: '00520_', down: '00521_', cheer: '00550_', notice: '00560_' };
const LG = { idle: 'fi01_wait01', battle: 'ba10_waitA01', fidget: 'kw36_mad01', walk: 'fi20_walk01', run: 'fi21_run01', sleep: 'kw20_drowseB01', wake: 'kw20_drowseC01', eat: 'kw50_eatB01', roar: 'kw36_mad01', attack: 'ba20_buturi01', attack2: 'ba20_buturi01', ranged: 'ba21_tokusyu01', beamStart: 'ba21_tokusyu01', beam: 'ba10_waitA01', beamEnd: 'ba10_waitA01', hit: 'ba30_damageS01', hit2: 'ba30_damageS01', faint: 'ba41_down01', cheer: 'kw32_happyB01', notice: 'kw30_hate01' };

const jobs = [];
const sv = (n, extra = {}, over = {}) => jobs.push({ n, src: `work/sv/${n}.glb`, map: names => ({ ...svMap(names, over), ...named(names, extra) }) });
sv('pikachu', {}, { roar: 27, eat: 25 });
sv('charizard', { fly: 'Fly', flyFast: 'Fly Fast', hover: 'Hover', hoverBattle: 'Battle Hover', flyRoar: 'Roar (Air)', flyAttack: 'Lunging Punch (Air)', flyBeam: 'Sustained Breath Attack (Air)', flyHit: 'Recoil (Short, Air)' });
sv('charmander'); sv('eevee'); sv('arcanine'); sv('lucario');
sv('gengar', { fly: 'Glide', flyFast: 'Fast Glide', hover: 'Hover Idle' });
sv('garchomp', { fly: 'Fly', flyFast: 'Fast Flight', hover: 'Flight Idle' });
sv('psyduck', { swim: 'Swim', swimIdle: 'Idle (Water)' });
sv('rayquaza');
jobs.push({ n: 'magikarp', src: 'work/sv/magikarp.glb', map: names => named(names, { idle: 'Idle (Water)', battle: 'Battle Idle (Water)', fidget: 'Idle - Bobs (Water)', walk: 'Swim', run: 'Fast Swim', sleep: 'Sleep (Water)', wake: 'Wake Up (Water)', eat: 'Eat - Chew (Water)', roar: 'Cry (Water)', attack: 'Close Attack - Snap Forward (Water)', attack2: 'Close Attack - Rolling Dive (Water)', ranged: 'Ranged Attack - Fin Flare (Water)', beamStart: 'Ranged Attack - Start Thrashing (Water)', beam: 'Ranged Attack - Thrash (Water)', beamEnd: 'Ranged Attack - Settle (Water)', hit: 'Hit Reaction - Short (Water)', hit2: 'Hit Reaction - Long (Water)', faint: 'Faint (Water)', down: 'Fainted (Water)', cheer: 'Cheer (Water)', notice: 'Notice (Water)', leap: 'Jump - Rising (Water)', flop: 'Fast Flop (Land)' }) });
for (const n of ['bulbasaur', 'squirtle']) jobs.push({ n, src: `work/za/${n}.glb`, map: names => named(names, ZA) });
jobs.push({ n: 'snorlax', src: 'work/lg/snorlax.glb', map: names => named(names, { ...LG, sleep: 'ev9999_sleep01_loop', wake: 'ev9999_sleep01_end' }) });
jobs.push({ n: 'lapras', src: 'work/lg/lapras.glb', map: names => named(names, { ...LG, rideIdle: 'ri0131_wait01_loop', rideMove: 'ri0131_walk01_loop' }) });
jobs.push({ n: 'arven_unused', skip: true, src: 'work/tr/arven.glb', map: names => named(names, { idle: 'Idle', walk: 'Walk', run: 'Run', crouch: 'Crouch - Loop', throw: 'Throw Poké Ball', order: 'Call an Attack', battle: 'Battle Ready - Loop', cheer: 'Cheer - Loop', sit: 'Sit in Chair - Loop', sit2: 'Seated Idle 2', sit3: 'Seated Idle 3', surprised: 'Surprised - Loop', sad: 'After Losing - Loop', look: 'Look Around - Loop', aim: 'Recall Pokémon - Loop', happy: 'Happy - Loop' }) });

const only = process.argv[2];
for (const job of jobs) {
  if (job.skip || (only && job.n !== only)) continue;
  const doc = await io.read(job.src);
  const root = doc.getRoot();
  for (const e of root.listExtensionsUsed()) if (/pointer|clearcoat/.test(e.extensionName)) e.dispose();
  for (const node of root.listNodes()) {
    const vis = node.getExtension('KHR_node_visibility');
    if (vis && !vis.getVisible()) { node.setMesh(null); node.setSkin(null); }
  }
  for (const e of root.listExtensionsUsed()) if (/visibility/.test(e.extensionName)) e.dispose();
  for (const mat of root.listMaterials()) { mat.setExtras({}); mat.setOcclusionTexture(null); mat.setNormalTexture(null); }
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) for (const s of p.listSemantics()) if (/^(COLOR|TANGENT|_|TEXCOORD_[1-9])/.test(s)) p.setAttribute(s, null);

  const anims = root.listAnimations();
  const names = anims.map(a => a.getName());
  const map = job.map(names);
  console.log(job.n, Object.entries(map).map(([k, i]) => `${k}=${names[i]}`).join('; '));

  // Strip horizontal root motion on the origin bone.
  const used = new Set(Object.values(map));
  const alias = {};
  const first = {};
  for (const [role, i] of Object.entries(map)) { if (first[i]) alias[role] = first[i]; else { first[i] = role; anims[i].setName(role); } }
  anims.forEach((a, i) => { if (!used.has(i)) { a.listChannels().forEach(c => c.dispose()); a.listSamplers().forEach(s => s.dispose()); a.dispose(); } });
  const sceneRoot = root.listScenes()[0].listChildren()[0];
  const zUp = Math.abs(sceneRoot.getRotation()[0]) > 0.5;
  for (const a of root.listAnimations()) {
    for (const c of a.listChannels()) {
      const node = c.getTargetNode(); if (!node) { c.dispose(); continue; }
      const path = c.getTargetPath(); const s = c.getSampler(); const out = s.getOutput();
      const arr = out.getArray(); const n = out.getElementSize(); const cnt = out.getCount();
      if (path === 'translation' && /^(origin|chara_root)$/i.test(node.getName())) {
        const h = zUp ? [0, 1] : [0, 2];
        const d = h.map(k => arr[(cnt - 1) * 3 + k] - arr[k]);
        if (Math.hypot(...d) > 0.05 || /attack|faint|hit/.test(a.getName())) {
          const copy = new Float32Array(arr);
          for (let f = 0; f < cnt; f++) for (const k of h) copy[f * 3 + k] = arr[k];
          s.setOutput(doc.createAccessor().setType('VEC3').setArray(copy).setBuffer(out.getBuffer()));
        }
        continue;
      }
      // drop constant channels equal to rest pose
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
  root.setExtras({ alias });
  sceneRoot.setExtras({ alias });
  await doc.transform(prune({ keepLeaves: true, keepAttributes: false }), resample({ tolerance: 8e-4 }), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 88 }), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const outp = `assets/models/${job.n}.glb`;
  await io.write(outp, doc);
  console.log('  ->', (fs.statSync(outp).size / 1e6).toFixed(2), 'MB');
}
