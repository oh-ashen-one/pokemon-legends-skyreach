// Browser side of tools/x6r_preview.mjs: loads each model through the game's loader, measures it and renders poses.
import * as THREE from 'three';
import { loadModel, setModelBase, Actor, MODELS } from 'x4src/models.js';
import { U, makeNoiseTexture } from 'x4src/util.js';
U.uNoise.value = makeNoiseTexture(128); U.uSunDir.value.set(0.5, 0.8, 0.4).normalize(); U.uSunCol.value.setRGB(1, 1, 1); U.uAmbCol.value.setRGB(0.3, 0.35, 0.45);
const S = 256;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); r.setSize(S, S); r.setClearColor(0x000000, 0); r.toneMapping = THREE.ACESFilmicToneMapping;
const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d', { willReadFrequently: true });
const REQ = ['idle', 'walk', 'attack', 'hit', 'faint'];
const r3 = a => a.map(x => +x.toFixed(3));

function pose(A, an, f) { A.mixer.stopAllAction(); A.cur = null; A.play(an, 0, 1, true); A.cur.time = 0; A.mixer.update(Math.min(A.dur(an) * f, A.dur(an) - 1e-4)); A.root.updateMatrixWorld(true); }
function sampler(A, total = 1500) {
  let cnt = 0; for (const m of A.meshes) cnt += m.geometry.attributes.position.count;
  const st = Math.max(1, Math.floor(cnt / total)); const v = new THREE.Vector3();
  return () => { const out = []; for (const m of A.meshes) { const n = m.geometry.attributes.position.count; for (let k = 0; k < n; k += st) { m.getVertexPosition(k, v); v.applyMatrix4(m.matrixWorld); out.push(v.x, v.y, v.z); } } return out; };
}
function pixels() {
  g.clearRect(0, 0, S, S); g.drawImage(r.domElement, 0, 0); const d = g.getImageData(0, 0, S, S).data;
  let n = 0, R = 0, G = 0, B = 0, L2 = 0, white = 0, black = 0; const hist = new Array(13).fill(0);
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; n++; const a = d[i] / 255, b = d[i + 1] / 255, c = d[i + 2] / 255; R += a; G += b; B += c;
    const l = (a + b + c) / 3; L2 += l * l; const mx = Math.max(a, b, c), mn = Math.min(a, b, c), dl = mx - mn;
    if (mn > 0.8) white++; if (mx < 0.1) black++;
    if (dl < 0.1) hist[12]++; else { let h = mx === a ? ((b - c) / dl) % 6 : mx === b ? (c - a) / dl + 2 : (a - b) / dl + 4; h = (h * 60 + 360) % 360; hist[Math.floor(h / 30) % 12]++; } }
  const k = n || 1, mean = (R + G + B) / 3 / k;
  return { cover: +(n / (S * S)).toFixed(4), rgb: r3([R / k, G / k, B / k]), sd: +Math.sqrt(Math.max(0, L2 / k - mean * mean)).toFixed(3), white: +(white / k).toFixed(3), black: +(black / k).toFixed(3), hist: r3(hist.map(h => h / k)) };
}
function camera(box, minR, ang = 0) {
  const ps = box.getSize(new THREE.Vector3()), pc = box.getCenter(new THREE.Vector3());
  const R = Math.max(ps.x, ps.y, ps.z, minR) || 1; const cam = new THREE.PerspectiveCamera(35, 1, R / 100, R * 20);
  cam.position.copy(pc).add(new THREE.Vector3(0.9, 0.35, 1.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), ang).multiplyScalar(R * 1.05)); cam.lookAt(pc); return cam;
}
function free(key) { const M = MODELS[key]; if (!M) return; M.scene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.emissiveMap?.dispose(); o.material.dispose(); o.skeleton?.dispose(); } }); delete MODELS[key]; }

window.check = async (key, specs) => {
  setModelBase(''); let A;
  try {
    const M = await loadModel(key);
    const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.5)); const d = new THREE.DirectionalLight(0xffffff, 2.5); d.position.set(2, 4, 3); sc.add(d);
    A = new Actor(key, 1); A.blob.visible = false; sc.add(A.root);
    const s = M.size, big = Math.max(s.x, s.y, s.z), ctr = M.box.getCenter(new THREE.Vector3());
    const info = { size: r3(s.toArray()), min: r3(M.box.min.toArray()), max: r3(M.box.max.toArray()), air: M.air, clips: Object.keys(M.clips), meshes: A.meshes.length, motion: {}, drift: {}, grow: {}, px: {} };
    if (!isFinite(big) || big <= 0) throw new Error('empty bounds');
    const samp = sampler(A);
    pose(A, 'idle', 0.01); const P0 = samp();
    const q = (ax, f) => { const a = []; for (let i = ax; i < P0.length; i += 3) a.push(P0[i]); a.sort((x, y) => x - y); return a[Math.floor(f * (a.length - 1))]; };
    info.core = r3([0, 1, 2].map(ax => q(ax, 0.95) - q(ax, 0.05)));
    const bones = []; A.model.traverse(o => { if (o.isBone) bones.push(o); });
    const snap = () => bones.map(b => [...b.matrixWorld.elements]);
    for (const an of [...REQ, 'run', 'battle']) {
      const clip = M.clips[an]; if (!clip) { info.motion[an] = null; continue; }
      pose(A, an, 0); const b0 = snap(), v0 = samp(); let moved = 0, disp = 0, drift = 0, grow = 0; const hit = new Uint8Array(bones.length);
      for (const f of [0.13, 0.27, 0.41, 0.55, 0.69, 0.83, 0.97]) {
        pose(A, an, f); const b1 = snap();
        b1.forEach((e, i) => { for (let k = 0; k < 16; k++) if (Math.abs(e[k] - b0[i][k]) > (k >= 12 ? big * 1e-3 : 2e-3)) { hit[i] = 1; break; } });
        const v1 = samp(); let mx = 0; for (let i = 0; i < v1.length; i += 3) mx = Math.max(mx, Math.hypot(v1[i] - v0[i], v1[i + 1] - v0[i + 1], v1[i + 2] - v0[i + 2])); disp = Math.max(disp, mx / big);
        if (f === 0.41 || f === 0.97) { const bb = new THREE.Box3().setFromObject(A.model, true), c2 = bb.getCenter(new THREE.Vector3()), s2 = bb.getSize(new THREE.Vector3()); drift = Math.max(drift, Math.hypot(c2.x - ctr.x, c2.z - ctr.z) / big); grow = Math.max(grow, Math.max(s2.x, s2.y, s2.z) / big); }
      }
      for (const h of hit) moved += h;
      info.motion[an] = { bones: moved, of: bones.length, disp: +disp.toFixed(4), dur: +clip.duration.toFixed(2), name: clip.name }; info.drift[an] = +drift.toFixed(2); info.grow[an] = +grow.toFixed(2);
    }
    const imgs = [];
    for (const spec of specs) {
      const [an, at, ang] = spec.split('@'); pose(A, an, +at);
      const pb = new THREE.Box3().setFromObject(A.model, true); r.render(sc, camera(pb, big * 0.8, +(ang || 0)));
      info.px[spec] = pixels(); imgs.push(r.domElement.toDataURL('image/png'));
    }
    return { info, imgs };
  } catch (e) { return { info: { err: String(e.message || e) }, imgs: [] }; }
  finally { A?.dispose(); free(key); }
};
window.dbg = async key => { setModelBase(''); await loadModel(key); const A = new Actor(key, 1); pose(A, 'idle', 0.01);
  const out = A.meshes.map(m => { const b = new THREE.Box3().setFromObject(m, true); return [m.name, m.parent?.name, m.material.name, m.material.transparent, m.material.opacity, m.material.alphaTest, m.geometry.attributes.position.count, r3(b.min.toArray()), r3(b.max.toArray())]; }); A.dispose(); free(key); return out; };
window.ready = true;
window.dbg2 = async (key, an, f) => { setModelBase(''); await loadModel(key); const A = new Actor(key, 1); pose(A, an, f);
  const out = A.meshes.map(m => { const b = new THREE.Box3().setFromObject(m, true); return [m.name, m.material.name, r3(b.min.toArray()), r3(b.max.toArray())]; });
  const v = new THREE.Vector3(); const bs = []; A.model.traverse(o => { if (o.isBone) { o.getWorldPosition(v); bs.push([o.name, +v.length().toFixed(2), +o.scale.x.toFixed(3)]); } });
  out.push(bs.sort((a, b) => b[1] - a[1]).slice(0, 6)); A.dispose(); free(key); return out; };
