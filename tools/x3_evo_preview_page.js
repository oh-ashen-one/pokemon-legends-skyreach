// Browser side of tools/x3_evo_preview.mjs.
import * as THREE from 'three';
import { loadModel, setModelBase, Actor, MODELS } from '../src/models.js';
import { U, makeNoiseTexture } from '../src/util.js';
U.uNoise.value = makeNoiseTexture(128); U.uSunDir.value.set(0.5, 0.8, 0.4).normalize(); U.uSunCol.value.setRGB(1, 1, 1); U.uAmbCol.value.setRGB(0.3, 0.35, 0.45);
const S = +(new URLSearchParams(location.search).get('s') || 256);
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(S, S); r.setClearColor(0x66707c); r.toneMapping = THREE.ACESFilmicToneMapping;
window.sheet = async (ids, base, anims) => {
  setModelBase(base);
  const cols = anims.length > 1 ? anims.length : 8; const n = ids.length * anims.length;
  const c = document.createElement('canvas'); c.width = S * cols; c.height = S * Math.ceil(n / cols); const g = c.getContext('2d'); g.font = 'bold 15px sans-serif';
  const info = {}; let i = 0;
  for (const id of ids) {
    const M = await loadModel(id); const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.5)); const d = new THREE.DirectionalLight(0xffffff, 2.5); d.position.set(2, 4, 3); sc.add(d);
    const A = new Actor(id, 1); sc.add(A.root);
    const grid = new THREE.GridHelper(Math.max(M.size.x, M.size.z, M.size.y) * 2, 10, 0x222222, 0x444444); sc.add(grid);
    const s = M.size, ctr = M.box.getCenter(new THREE.Vector3());
    // robust size: sample bone positions
    A.root.updateMatrixWorld(true); const pts = []; const v = new THREE.Vector3();
    for (const m of A.meshes) { const p = m.geometry.attributes.position; const st = Math.max(1, Math.floor(p.count / 400)); for (let k = 0; k < p.count; k += st) { m.getVertexPosition(k, v); v.applyMatrix4(m.matrixWorld); pts.push([v.x, v.y, v.z]); } }
    const q = (ax, f) => { const a = pts.map(p => p[ax]).sort((a, b) => a - b); return a[Math.floor(f * (a.length - 1))]; };
    info[id] = { size: s.toArray().map(x => +x.toFixed(2)), min: M.box.min.toArray().map(x => +x.toFixed(2)), max: M.box.max.toArray().map(x => +x.toFixed(2)), air: M.air, fly: !!M.clips.fly,
      core: [0, 1, 2].map(ax => +(q(ax, 0.95) - q(ax, 0.05)).toFixed(2)), bones: Object.keys(A.bones).filter(b => /^(head|jaw|spine_0[12]|waist|Head|Waist|Spine\d?)$/.test(b)) };
    // how far each locomotion pose drifts from the idle centre (catches leftover root motion)
    info[id].drift = {};
    for (const an of ['walk', 'run', 'battle', 'attack', 'faint']) {
      A.mixer.stopAllAction(); A.cur = null; A.play(an, 0, 1, true); A.cur.time = 0; A.mixer.update(A.dur(an) * 0.9); A.root.updateMatrixWorld(true);
      const c2 = new THREE.Box3().setFromObject(A.model, true).getCenter(new THREE.Vector3()); info[id].drift[an] = +(Math.hypot(c2.x - ctr.x, c2.z - ctr.z) / Math.max(s.x, s.y, s.z)).toFixed(2);
    }
    for (const spec of anims) {
      const [an, at, ang] = spec.split('@');
      A.mixer.stopAllAction(); A.cur = null; A.play(an, 0, 1, true); A.cur.time = 0; A.mixer.update(A.dur(an) * (at ? +at : an === 'faint' ? 0.95 : 0.45)); A.root.updateMatrixWorld(true);
      // frame each pose so lunges and falls stay in view
      const pb = new THREE.Box3().setFromObject(A.model, true); const ps = pb.getSize(new THREE.Vector3()), pc = pb.getCenter(new THREE.Vector3());
      const R = Math.max(ps.x, ps.y, ps.z, Math.max(s.x, s.y, s.z) * 0.8); const cam = new THREE.PerspectiveCamera(35, 1, R / 100, R * 20);
      cam.position.copy(pc).add(new THREE.Vector3(0.9, 0.35, 1.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), +(ang || 0)).multiplyScalar(R * 1.12)); cam.lookAt(pc);
      r.render(sc, cam); const x = (i % cols) * S, y = Math.floor(i / cols) * S; g.drawImage(r.domElement, x, y);
      g.fillStyle = '#000'; g.fillRect(x, y, 190, 20); g.fillStyle = '#fff'; g.fillText(`${id} ${anims.length > 1 ? spec : s.y.toFixed(1)}`, x + 4, y + 15); i++;
    }
    A.dispose();
  }
  return { img: c.toDataURL('image/jpeg', 0.85), info };
};
window.ready = true;
window.dbg = async (id, base) => { setModelBase(base); await loadModel(id); const A = new Actor(id, 1); A.root.updateMatrixWorld(true);
  const r = A.meshes.map(m => { const b = new THREE.Box3().setFromObject(m, true); return [m.name, m.material.name, m.material.transparent, m.material.opacity, m.material.alphaTest, b.min.toArray().map(v => +v.toFixed(2)), b.max.toArray().map(v => +v.toFixed(2))]; }); A.dispose(); return r; };
