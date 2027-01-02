import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, rng, canvasTex, patch, smooth, lerp, clamp } from './util.js';
import { getHeight, L, ARENA_R, lakeDist, ascentPath, PATHS } from './terrain.js';
import { addCollider, clearings } from './foliage.js';
import { Landmarks, reserveLandmarks } from './landmarks.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PROPS = ['kitakami-pokemon-center-tent', 'paldea-orange-roof-cottage', 'paldea-ruined-stone-column', 'paldea-ruins-broken-arch', 'paldea-ruins-ivy-covered-arch', 'kitakami-shrine-lantern', 'picnic-lantern', 'picnic-chair', 'paldea-barrel', 'kitakami-firewood-rack'];

export const SPOTS = { cottage: V(-34, 0, 262), windmill: V(-95, 0, 40), tower: V(75, 0, 10) };
export function reserveClearings() {
  reserveLandmarks();
  clearings.push({ x: SPOTS.cottage.x, z: SPOTS.cottage.z, r: 14 }, { x: SPOTS.windmill.x, z: SPOTS.windmill.z, r: 12 }, { x: SPOTS.tower.x, z: SPOTS.tower.z, r: 10 }, { x: L.dock.x, z: L.dock.z, r: 10 }, { x: -10, z: 225, r: 14 }, { x: 40, z: 118, r: 26 }, { x: 42, z: 100, r: 16 }, { x: -50, z: 280, r: 18 }, { x: 15, z: 30, r: 14 }, { x: 17, z: 0, r: 14 });
}

function woodTex() {
  const r = rng(4);
  const t = canvasTex(256, 256, (g, w, h) => { for (let i = 0; i < 4; i++) { const v = 0.8 + r() * 0.3; g.fillStyle = `rgb(${130 * v},${88 * v},${56 * v})`; g.fillRect(0, i * 64, w, 64); for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(60,35,20,${r() * 0.25})`; g.fillRect(r() * w, i * 64 + r() * 64, 40 + r() * 120, 2); } g.fillStyle = 'rgba(30,18,10,0.8)'; g.fillRect(0, i * 64, w, 3); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function stoneTex() {
  const r = rng(6);
  const t = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#5a5650'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) { const v = 150 + r() * 50; g.fillStyle = `rgb(${v},${v * 0.96},${v * 0.88})`; g.beginPath(); g.roundRect(x * 128 + (y % 2) * 64 + 3, y * 64 + 3, 122, 58, 8); g.fill(); }
    for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.08})`; g.fillRect(r() * w, r() * h, 3 + r() * 6, 3 + r() * 6); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function arenaTex() {
  const r = rng(12);
  return canvasTex(2048, 2048, (g, w) => {
    const c = w / 2; g.fillStyle = '#6a645c'; g.fillRect(0, 0, w, w);
    for (let ring = 0; ring < 32; ring++) {
      const r0 = ring * 32, n = Math.max(8, Math.floor(ring * 6));
      for (let i = 0; i < n; i++) { const a0 = (i / n) * 6.2832 + ring, a1 = ((i + 1) / n) * 6.2832 + ring; const v = 150 + r() * 30 - (ring % 8 === 0 ? 35 : 0);
        g.fillStyle = `rgb(${v},${v * 0.98},${v * 0.93})`; g.beginPath(); g.arc(c, c, r0 + 31, a0 + 0.002, a1 - 0.002); g.arc(c, c, r0 + 1, a1 - 0.002, a0 + 0.002, true); g.fill(); }
    }
    for (let i = 0; i < 20000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '20,20,20' : '230,230,220'},${r() * 0.1})`; g.fillRect(r() * w, r() * w, 2 + r() * 8, 2 + r() * 8); }
    for (let i = 0; i < 160; i++) { const a = r() * 6.28, d = 500 + r() * 520; const gr = g.createRadialGradient(c + Math.cos(a) * d, c + Math.sin(a) * d, 0, c + Math.cos(a) * d, c + Math.sin(a) * d, 60); gr.addColorStop(0, 'rgba(70,100,40,0.5)'); gr.addColorStop(1, 'rgba(70,100,40,0)'); g.fillStyle = gr; g.fillRect(c + Math.cos(a) * d - 60, c + Math.sin(a) * d - 60, 120, 120); }
  });
}
function runeTex() {
  return canvasTex(1024, 1024, (g, w) => {
    const c = w / 2; g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 12;
    const circ = (r, lw) => { g.lineWidth = lw; g.beginPath(); g.arc(c, c, r, 0, 6.2832); g.stroke(); };
    circ(470, 3); circ(440, 1.5); circ(250, 3); circ(120, 4); circ(60, 5);
    g.lineWidth = 5; g.beginPath(); g.moveTo(c - 250, c); g.lineTo(c - 60, c); g.moveTo(c + 60, c); g.lineTo(c + 250, c); g.stroke();
    // delta triangle
    g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= 3; i++) { const a = -Math.PI / 2 + i * 2.0944; g.lineTo(c + Math.cos(a) * 440, c + Math.sin(a) * 440); } g.stroke();
    const r = rng(3); g.lineWidth = 2.5;
    for (let i = 0; i < 48; i++) { g.save(); g.translate(c, c); g.rotate(i / 48 * 6.2832); g.translate(0, -455); g.beginPath(); g.moveTo(-6, (r() - 0.5) * 14); g.lineTo(0, (r() - 0.5) * 14); g.lineTo(6, (r() - 0.5) * 14); g.stroke(); g.restore(); }
    for (let i = 0; i < 12; i++) { g.save(); g.translate(c, c); g.rotate(i / 12 * 6.2832); g.beginPath(); g.arc(0, -300, 14, 0, 6.28); g.stroke(); g.restore(); }
  });
}

function box(w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) { const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(w, d) * 0.5, uv.getY(i) * Math.max(h, 0.5) * 0.5); g.rotateX(rx); g.rotateZ(rz); g.rotateY(ry); g.translate(x, y, z); return g; }
function cyl(r0, r1, h, x, y, z, s = 12) { const g = new THREE.CylinderGeometry(r0, r1, h, s); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * r1 * 2, uv.getY(i) * h * 0.4); g.translate(x, y + h / 2, z); return g; }

const LAMP_OFF = new THREE.Color(0.55, 0.5, 0.42);
export class Props {
  async build(world) {
    this.world = world; const scene = this.group = new THREE.Group(); world.scene.add(scene);
    const loader = new GLTFLoader(); this.src = {};
    await Promise.all(PROPS.map(async n => { const g = await loader.loadAsync(`assets/props/${n}.glb`); g.scene.traverse(o => { if (o.isMesh) { if (/shadow/i.test(o.material.name)) { o.visible = false; return; } o.castShadow = o.receiveShadow = true; o.material.roughness = Math.max(0.6, o.material.roughness); o.material.vertexColors = false; o.geometry.deleteAttribute('color'); if (/lamp/i.test(o.material.name) || /lamp/.test(o.name)) { o.material.emissive = new THREE.Color(1, 0.7, 0.35); o.material.emissiveMap = o.material.map; this.lamps.push(o.material); } } }); this.src[n] = g.scene; }));
    this.anim = []; this.glows = []; this.rails = []; this.barrels = [];
    const wood = this.wood = new THREE.MeshStandardMaterial({ map: woodTex(), roughness: 0.85 });
    const stone = this.stone = new THREE.MeshStandardMaterial({ map: stoneTex(), roughness: 0.9 });
    const r = rng(21);
    const put = (n, x, z, ry = 0, s = 1, col = 0, dy = 0) => { const o = this.src[n].clone(); o.position.set(x, getHeight(x, z) + dy, z); o.rotation.y = ry; o.scale.setScalar(s); scene.add(o); if (n === 'paldea-barrel') {
      const top = new THREE.Box3().setFromObject(o).max.y;
      this.barrels.push({ x, z, r: col, top });
      addCollider(x, z, col, top);
    } else if (col) addCollider(x, z, col);
    return o; };
    const merged = (geos, mat, x = 0, y = 0, z = 0, ry = 0) => { const m = new THREE.Mesh(mergeGeometries(geos.map(g => g.index ? g.toNonIndexed() : g)), mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
    const glowMat = (c, k = 3) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }); m.userData.base = new THREE.Color(c); m.userData.k = k; this.glows.push(m); return m; };
    const lampGlow = glowMat(0xffb050, 4);

    // ---- Camp ----
    const C = L.camp;
    put('kitakami-pokemon-center-tent', C.x - 7, C.z - 2, 0.9, 1.5, 2.6);
    this.healSpot = V(C.x - 4.5, C.y, C.z - 0.5);
    put('paldea-orange-roof-cottage', SPOTS.cottage.x, SPOTS.cottage.z, 1.9, 1.2, 6.5, -0.3);
    put('paldea-barrel', C.x - 10, C.z + 3, 0, 0.8, 0.6); put('paldea-barrel', C.x - 10.8, C.z + 1.8, 1, 0.8, 0.6); put('kitakami-firewood-rack', C.x + 9, C.z + 6, -1.9, 1.4, 1.4);
    // tents
    const tent = (x, z, ry, color) => {
      const g = new THREE.Group(); g.position.set(x, getHeight(x, z), z); g.rotation.y = ry; scene.add(g);
      const shape = new THREE.Shape(); shape.moveTo(-1.6, 0); shape.quadraticCurveTo(-0.6, 1.0, 0, 2.3); shape.quadraticCurveTo(0.6, 1.0, 1.6, 0); shape.lineTo(-1.6, 0);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 3.4, bevelEnabled: false, curveSegments: 8 }); geo.translate(0, 0, -1.7);
      const cloth = new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide });
      const m = new THREE.Mesh(geo, cloth); m.castShadow = m.receiveShadow = true; g.add(m);
      const door = new THREE.Shape(); door.moveTo(-0.8, 0); door.lineTo(0, 1.7); door.lineTo(0.8, 0);
      const dm = new THREE.Mesh(new THREE.ShapeGeometry(door), new THREE.MeshStandardMaterial({ color: 0x2a1c14, emissive: 0xff8a30, emissiveIntensity: 0 })); dm.position.z = 1.72; g.add(dm); this.anim.push(() => dm.material.emissiveIntensity = U.uNight.value * 0.8);
      const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.9, 6).rotateX(Math.PI / 2), wood); trim.position.y = 2.32; g.add(trim);
      for (const s of [-1, 1]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), wood); pole.position.set(0, 1.3, s * 1.8); g.add(pole); }
      const flag = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.6, 3).rotateZ(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffcc22 })); flag.position.set(0.3, 2.75, 1.8); g.add(flag);
      addCollider(x, z, 1.9);
    };
    tent(C.x + 8, C.z - 3, -1.2, 0xd8452f); tent(C.x + 4, C.z + 9, -2.6, 0x2f7fc8); tent(C.x - 6, C.z + 9, 2.6, 0xe8b030);
    // campfire
    this.fire = V(C.x + 1.5, C.y, C.z + 2);
    const F = this.fire; const stones = [];
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; const g = new THREE.DodecahedronGeometry(0.22, 0); g.scale(1, 0.7, 1); g.translate(Math.cos(a) * 0.8, 0.1, Math.sin(a) * 0.8); stones.push(g); }
    merged(stones, new THREE.MeshStandardMaterial({ color: 0x777068, flatShading: true }), F.x, F.y, F.z);
    merged([0, 1, 2].map(i => { const g = new THREE.CylinderGeometry(0.08, 0.1, 1.1, 6); g.rotateZ(1.1); g.rotateY(i * 2.1); g.translate(0, 0.3, 0); return g; }), wood, F.x, F.y, F.z);
    merged([0, 2.2, 4.2].map(a => { const g = new THREE.CylinderGeometry(0.25, 0.25, 1.8, 8); g.rotateZ(Math.PI / 2); g.rotateY(-a + Math.PI / 2); g.translate(Math.cos(a) * 2.6, 0.22, Math.sin(a) * 2.6); return g; }), wood, F.x, F.y, F.z);
    addCollider(F.x, F.z, 0.9);
    this.fireLight = new THREE.PointLight(0xff8a3a, 0, 28, 1.5); this.fireLight.position.set(F.x, F.y + 1.5, F.z); world.scene.add(this.fireLight);
    // string lights & lamp posts
    const posts = []; const bulbs = [];
    const postAt = (x, z, h = 3.2) => { const y = getHeight(x, z); posts.push(cyl(0.08, 0.12, h, x, y - 0.2, z, 6), box(0.7, 0.08, 0.08, x + 0.3, y + h - 0.3, z)); bulbs.push(new THREE.SphereGeometry(0.11, 8, 6).translate(x + 0.6, y + h - 0.55, z)); return V(x, y + h - 0.3, z); };
    const ring = []; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + 0.3; ring.push(postAt(C.x + Math.cos(a) * 12.5, C.z + Math.sin(a) * 12.5, 5.4)); }
    const wire = [];
    const bulbCols = [0xffc060, 0xffa040, 0xffd890, 0xfff0a0]; const bgeo = [[], [], [], []];
    for (let i = 0; i < 6; i++) { const a = ring[i], b = ring[(i + 1) % 6]; let prev = a; for (let k = 1; k <= 12; k++) { const t = k / 12; const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * 0.9; wire.push(prev.x, prev.y, prev.z, p.x, p.y, p.z); prev = p; if (k < 12) bgeo[k % 4].push(new THREE.SphereGeometry(0.07, 8, 6).translate(p.x, p.y - 0.07, p.z)); } }
    { const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x2a2018 }))); }
    bgeo.forEach((gs, i) => { const m = new THREE.Mesh(mergeGeometries(gs), glowMat(bulbCols[i], 3)); scene.add(m); });
    // lamps along the main path
    for (const path of PATHS.slice(0, 3)) for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i], [bx, bz] = path[i + 1]; const len = Math.hypot(bx - ax, bz - az); const nx = -(bz - az) / len, nz = (bx - ax) / len;
      for (let d = 20; d < len - 5; d += 38) { const s = (Math.floor(d / 38) % 2) ? 1 : -1; const x = ax + (bx - ax) * d / len + nx * 5 * s, z = az + (bz - az) * d / len + nz * 5 * s; if (getHeight(x, z) > 1) postAt(x, z); }
    }
    // fence near camp
    for (let i = 0; i < 14; i++) { if (i === 6 || i === 7) continue; const x0 = C.x - 24 + i * 3.5 + 4, z0 = C.z - 16 - Math.abs(i - 6.5) * -0.8; const x1 = x0 + 3.5, z1 = C.z - 16 + Math.abs(i + 1 - 6.5) * 0.8; if (Math.abs(x0 - C.x - 4) < 6) continue;
      const y0 = getHeight(x0, z0), y1 = getHeight(x1, z1);
      this.rails.push({x0,z0,x1,z1,y0:y0+1,y1:y1+1,arch:0});
      posts.push(box(0.18, 1.3, 0.18, x0, y0 + 0.5, z0)); const ang = -Math.atan2(z1 - z0, x1 - x0); for (const h of [0.5, 0.95]) posts.push(box(3.6, 0.1, 0.06, (x0 + x1) / 2, (y0 + y1) / 2 + h, (z0 + z1) / 2, ang, 0, Math.atan2(y1 - y0, 3.5))); }

    // ---- Dock ----
    { let x = L.dock.x, z = L.dock.z; const dir = V(L.lake.x - x, 0, L.lake.z - z).normalize(); while (getHeight(x, z) > 0.8 && x < L.lake.x) { x += dir.x; z += dir.z; }
      x -= dir.x * 4; z -= dir.z * 4; const ang = Math.atan2(dir.x, dir.z); const gs = [];
      for (let i = 0; i < 44; i++) gs.push(box(3.2, 0.12, 0.46, (r() - 0.5) * 0.1, 0, i * 0.5, (r() - 0.5) * 0.03));
      for (let i = 0; i <= 22; i += 4.4) for (const s of [-1, 1]) gs.push(cyl(0.16, 0.18, 6, s * 1.6, -5, i, 8));
      for (const s of [-1, 1]) gs.push(box(0.15, 0.2, 22, s * 1.5, -0.15, 11));
      this.dock = { x, z, dir, len: 22, y: 0.9 }; merged(gs, wood, x, 0.9, z, ang);
      const e = V(x, 0, z).addScaledVector(dir, 21); this.dockEnd = e;
      for (const s of [-1, 1]) { const px = e.x + dir.z * 1.6 * s, pz = e.z - dir.x * 1.6 * s; posts.push(cyl(0.08, 0.1, 2.4, px, 0.9, pz, 6)); bulbs.push(new THREE.SphereGeometry(0.2, 8, 6).translate(px, 3.4, pz)); }
    }
    merged(posts, wood); const bm = new THREE.Mesh(mergeGeometries(bulbs), lampGlow); scene.add(bm);

    // ---- Windmill landmark ----
    { const { x, z } = SPOTS.windmill; const y = getHeight(x, z) - 0.5;
      const plaster = new THREE.MeshStandardMaterial({ color: 0xf0e6d2, roughness: 0.9 }); const roof = new THREE.MeshStandardMaterial({ color: 0xc8452e, roughness: 0.7 });
      merged([cyl(3.6, 4.2, 4, 0, 0, 0, 16)], stone, x, y, z); merged([cyl(2.6, 3.6, 10, 0, 4, 0, 16)], plaster, x, y, z);
      merged([new THREE.ConeGeometry(3.4, 4.5, 16).translate(0, 16.2, 0)], roof, x, y, z);
      merged([box(1.6, 2.6, 0.4, 0, 1.6, 4.05), cyl(4.3, 4.3, 0.25, 0, 7, 0, 16), ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(i => box(0.12, 1, 0.12, Math.cos(i / 12 * 6.28) * 4.2, 7.6, Math.sin(i / 12 * 6.28) * 4.2))], wood, x, y, z, 0.6);
      const win = new THREE.Mesh(mergeGeometries([0, 1, 2, 3].map(i => box(0.8, 1.2, 0.3, Math.sin(i * 1.57 + 0.6) * 3.05, 10, Math.cos(i * 1.57 + 0.6) * 3.05, i * 1.57 + 0.6))), glowMat(0xffc070, 1.5)); win.position.set(x, y, z); scene.add(win);
      const hub = new THREE.Group(); hub.position.set(x + Math.sin(0.6) * 3.4, y + 13.5, z + Math.cos(0.6) * 3.4); hub.rotation.y = 0.6; scene.add(hub);
      const rot = new THREE.Group(); hub.add(rot);
      const sail = new THREE.MeshStandardMaterial({ color: 0xfff6e0, roughness: 0.9, side: THREE.DoubleSide });
      for (let i = 0; i < 4; i++) { const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2; rot.add(arm); const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.25, 9, 0.2).translate(0, 4.5, 0), wood); const s2 = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 6.5).translate(1.05, 5.5, 0.05), sail); s1.castShadow = s2.castShadow = true; arm.add(s1, s2); }
      this.anim.push(dt => rot.rotation.z += dt * 0.6 * U.uWind.value.z); addCollider(x, z, 4.3);
    }
    // ---- Watchtower ----
    { const { x, z } = SPOTS.tower; const y = getHeight(x, z) - 1;
      merged([cyl(3, 3.8, 16, 0, 0, 0, 12), cyl(4, 3.2, 1.5, 0, 16, 0, 12), ...Array.from({ length: 10 }, (_, i) => box(1.2, 1.4, 0.8, Math.sin(i / 10 * 6.283) * 3.6, 18.2, Math.cos(i / 10 * 6.283) * 3.6, i / 10 * 6.283))], stone, x, y, z);
      merged([new THREE.ConeGeometry(3.6, 6, 12).translate(0, 24, 0)], new THREE.MeshStandardMaterial({ color: 0x2f5fa8, roughness: 0.6 }), x, y, z);
      merged(Array.from({ length: 6 }, (_, i) => cyl(0.2, 0.2, 4, Math.sin(i / 6 * 6.283) * 2.8, 17.5, Math.cos(i / 6 * 6.283) * 2.8, 6)), wood, x, y, z);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 0.8) })); orb.position.set(x, y + 19.3, z); scene.add(orb); addCollider(x, z, 3.8);
    }

    // ---- Ruins ----
    { const { x, y, z } = L.ruins;
      const floor = new THREE.Mesh(new THREE.CylinderGeometry(17, 18, 1, 40), new THREE.MeshStandardMaterial({ map: arenaTex(), roughness: 0.95, color: 0x9a9488 })); floor.position.set(x, y - 0.42, z); floor.receiveShadow = true; scene.add(floor);
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; const px = x + Math.cos(a) * 19, pz = z + Math.sin(a) * 19; if (i === 1 || i === 9) continue;
        if (i % 3 === 0) put(i % 2 ? 'paldea-ruins-broken-arch' : 'paldea-ruins-ivy-covered-arch', px, pz, -a + Math.PI / 2, 1.5, 0, -0.3);
        else { const o = put('paldea-ruined-stone-column', px, pz, r() * 6, 1.1 + r() * 0.4, 1.2, -r() * 3); o.rotation.z = (r() - 0.5) * 0.12; } }
    }
    // ---- Island shrine ----
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; put('kitakami-shrine-lantern', L.island.x + Math.cos(a) * 9, L.island.z + Math.sin(a) * 9, a, 1.1, 0.6); }

    // ---- Summit arena ----
    { const { x, y, z } = L.summit;
      const tex = arenaTex();
      const floor = new THREE.Mesh(new THREE.CylinderGeometry(ARENA_R + 1, ARENA_R + 4, 14, 72), [stone, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, color: 0xd8cfc0 }), stone]);
      floor.position.set(x, y - 7 + 0.06, z); floor.receiveShadow = true; scene.add(floor);
      this.runeMat = new THREE.MeshBasicMaterial({ map: runeTex(), color: new THREE.Color(0.3, 2.5, 1.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      const runes = new THREE.Mesh(new THREE.PlaneGeometry(ARENA_R * 1.9, ARENA_R * 1.9).rotateX(-Math.PI / 2), this.runeMat); runes.position.set(x, y + 0.1, z); runes.renderOrder = 3; scene.add(runes); this.runes = runes;
      const entry = Math.atan2(ascentPath.at(-1)[1] - z, ascentPath.at(-1)[0] - x);
      const gs = [], cr = [], gold = [];
      const crystal = new THREE.MeshStandardMaterial({ color: 0x40ffa0, emissive: 0x20ff90, emissiveIntensity: 2.5, roughness: 0.2, flatShading: true }); this.crystal = crystal;
      const marble = new THREE.MeshStandardMaterial({ map: stone.map, color: 0xe8e0d0, roughness: 0.8 });
      const NP = 10;
      for (let i = 0; i < NP; i++) {
        const a = entry + (i + 1) / (NP + 1) * 6.283;
        const px = Math.cos(a) * (ARENA_R - 1), pz = Math.sin(a) * (ARENA_R - 1); const broken = r() < 0.35; const h = broken ? 3 + r() * 4 : 9 + r() * 3;
        gs.push(cyl(2.6, 3.0, 1.2, px, 0, pz, 8), cyl(2.0, 2.3, 0.8, px, 1.2, pz, 16), cyl(1.25, 1.55, h, px, 2, pz, 16));
        gold.push(cyl(1.62, 1.62, 0.35, px, 2.6, pz, 16));
        if (!broken) { gs.push(cyl(2.1, 1.3, 1.2, px, h + 2, pz, 16), cyl(2.3, 2.3, 0.6, px, h + 3.2, pz, 8)); gold.push(cyl(1.4, 1.4, 0.35, px, h + 1.2, pz, 16));
          const c = new THREE.OctahedronGeometry(1.0, 0); c.scale(1, 2.0, 1); c.translate(px, h + 6.5, pz); cr.push(c); }
        else for (let k = 0; k < 3; k++) { const g = new THREE.CylinderGeometry(1.3, 1.3, 1.6, 12); g.rotateZ(Math.PI / 2); g.rotateY(r() * 3); g.translate(px * 0.93 + (r() - 0.5) * 5, 1.0, pz * 0.93 + (r() - 0.5) * 5); gs.push(g); }
        addCollider(x + px, z + pz, 2.4);
      }
      // low balustrade
      for (let i = 0; i < 48; i++) { const a = entry + (i + 0.5) / 48 * 6.283; if (i < 3 || i > 44 || r() < 0.3) continue; gs.push(box(1.0, 1.0 + r() * 0.6, 5.6, Math.cos(a) * (ARENA_R + 0.3), 0.5, Math.sin(a) * (ARENA_R + 0.3), -a)); }
      // grand gate at entry
      const gx = Math.cos(entry) * (ARENA_R + 1), gz = Math.sin(entry) * (ARENA_R + 1);
      for (const s of [-1, 1]) { const ox = -Math.sin(entry) * 9 * s, oz = Math.cos(entry) * 9 * s; gs.push(cyl(2.4, 2.8, 2, gx + ox, -1, gz + oz, 8), cyl(1.5, 1.8, 16, gx + ox, 1, gz + oz, 16), cyl(2.3, 1.5, 1.2, gx + ox, 17, gz + oz, 16)); gold.push(cyl(1.9, 1.9, 0.4, gx + ox, 3, gz + oz, 16)); addCollider(x + gx + ox, z + gz + oz, 2.4); }
      gs.push(box(3, 2.2, 24, gx, 19.3, gz, -entry), box(3.6, 0.8, 27, gx, 20.8, gz, -entry)); gold.push(box(3.2, 0.4, 24.4, gx, 18.6, gz, -entry));
      { const c = new THREE.OctahedronGeometry(1.6, 0); c.scale(1, 1.8, 1); c.translate(gx, 24.5, gz); cr.push(c); }
      merged(gs, marble, x, y, z);
      merged(gold, new THREE.MeshStandardMaterial({ color: 0xd8a840, metalness: 0.8, roughness: 0.35 }), x, y, z);
      const cm = new THREE.Mesh(mergeGeometries(cr), crystal); cm.position.set(x, y, z); scene.add(cm);
      // floating rocks
      const rockM = world.veg.userData.rockM; this.floaters = [];
      for (let i = 0; i < 0; i++) { const a = i / 5 * 6.283 + r() * 0.5, d = 75 + r() * 40; const m = new THREE.Mesh(world.veg.userData.rockGeo(i % 4 + 20, 2, 1.3), rockM); const s = 3 + r() * 4; m.scale.set(s * 1.3, s, s * 1.3); m.position.set(x + Math.cos(a) * d, y + 5 + r() * 25, z + Math.sin(a) * d); m.userData = { y: m.position.y, p: r() * 6 }; scene.add(m); this.floaters.push(m); }
      // sky beam marking the summit
      this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 5, 700, 24, 1, true).translate(0, 450, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uNoise: U.uNoise, uA: { value: 1 } },
        vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }',
        fragmentShader: 'uniform float uTime,uA; uniform sampler2D uNoise; varying vec2 vUv; varying float vF; void main(){ float n=texture2D(uNoise,vec2(vUv.x*2.,vUv.y*6.-uTime*0.3)).r; float a=vF*vF*(0.4+n)*(1.-vUv.y)*smoothstep(0.,0.03,vUv.y); gl_FragColor=vec4(vec3(0.15,1.1,0.6)*a*a*1.6*uA,1.); }' }));
      this.beacon.position.set(x, y, z); this.beacon.frustumCulled = false; world.fxScene.add(this.beacon);
      // storm vortex above summit
      this.vortex = new THREE.Mesh(new THREE.RingGeometry(20, 420, 64, 4).rotateX(Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uNoise: U.uNoise, uA: { value: 0.5 }, uCol: { value: new THREE.Color(0.2, 0.25, 0.3) } },
        vertexShader: 'varying vec2 vP; void main(){ vP=position.xz; vec3 p=position; float r=length(p.xz); p.y -= (1.-smoothstep(20.,300.,r))*60.; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
        fragmentShader: 'uniform float uTime,uA; uniform vec3 uCol; uniform sampler2D uNoise; varying vec2 vP; void main(){ float r=length(vP); float a=atan(vP.y,vP.x); float lr=log(r); vec2 q=vec2(a/6.2832*3.+lr*1.5-uTime*0.05, lr*1.2-uTime*0.03); float n=textureLod(uNoise,q,0.).r*0.65+textureLod(uNoise,q*2.+3.,0.).g*0.35; float m=smoothstep(25.,90.,r)*smoothstep(420.,200.,r); float d=smoothstep(0.3,0.7,n)*m; vec3 c=uCol*(0.5+n) + vec3(0.1,0.9,0.5)*smoothstep(160.,50.,r)*n*1.5; gl_FragColor=vec4(c,d*uA); }' }));
      this.vortex.position.set(x, y + 330, z); this.vortex.scale.setScalar(1.1); this.vortex.frustumCulled = false; this.vortex.renderOrder = 1001; scene.add(this.vortex);
    }
    // lanterns along the ascent
    for (let i = 10; i < ascentPath.length - 6; i += 12) { const [ax, az] = ascentPath[i], [bx, bz] = ascentPath[i + 1]; const d = V(bx - ax, 0, bz - az).normalize(); const s = (i / 12) % 2 < 1 ? 1 : -1; put('kitakami-shrine-lantern', ax - d.z * 6.5 * s, az + d.x * 6.5 * s, 0, 1, 0.6, -0.2); }
    this.bossAmt = 0;
    this.lm = new Landmarks(world, this); await this.lm.build();
    for (const d of this.lm.decks) if (d.arch) {
      const dx = d.bx - d.ax, dz = d.bz - d.az;
      for (const side of [-1,1]) {
        const k = side * d.w / Math.hypot(dx,dz);
        this.rails.push({x0:d.ax+dz*k, z0:d.az-dx*k, x1:d.bx+dz*k, z1:d.bz-dx*k,
          y0:d.y0+1.18, y1:d.y1+1.18, arch:d.arch});
      }
    }
  }
  lamps = [];
  blocksRail(p, x, z, radius) {
    for (const r of this.rails) {
      const dx = r.x1-r.x0, dz = r.z1-r.z0, len2 = dx*dx + dz*dz;
      const t = clamp(((x-r.x0)*dx + (z-r.z0)*dz)/len2);
      const dist2 = (x-r.x0-t*dx)**2 + (z-r.z0-t*dz)**2;
      const before = (p.x-r.x0)*dz - (p.z-r.z0)*dx, after = (x-r.x0)*dz - (z-r.z0)*dx;
      const cross = before * after < 0;
      if (!cross && dist2 >= (radius+0.09)**2) continue;
      const old = clamp(((p.x-r.x0)*dx + (p.z-r.z0)*dz)/len2);
      if (cross) {
        const f = before / (before-after);
        const along = ((p.x+(x-p.x)*f-r.x0)*dx + (p.z+(z-p.z)*f-r.z0)*dz)/len2;
        if ((along < 0 || along > 1) && dist2 >= (radius+0.09)**2) continue;
      } else if (dist2 >= (p.x-r.x0-old*dx)**2 + (p.z-r.z0-old*dz)**2) continue;
      if (p.y < lerp(r.y0,r.y1,t) + r.arch*Math.sin(Math.PI*t)) return true;
    }
    return false;
  }
  barrelFloor(p, ground) {
    for (const c of this.barrels) {
      if (p.y >= c.top-0.01 && (p.x-c.x)**2 + (p.z-c.z)**2 <= c.r**2) return Math.max(ground,c.top);
    }
    return ground;
  }
  groundAt(x, z) { // walkable height including dock & arena
    let h = getHeight(x, z); const d = this.dock;
    if (Math.abs(x - L.summit.x) < ARENA_R + 1 && Math.hypot(x - L.summit.x, z - L.summit.z) < ARENA_R + 1) h = Math.max(h, L.summit.y + 0.06);
    if (d) { const rx = x - d.x, rz = z - d.z; const al = rx * d.dir.x + rz * d.dir.z, ac = rx * d.dir.z - rz * d.dir.x; if (al > -0.5 && al < d.len && Math.abs(ac) < 1.6) h = Math.max(h, d.y + 0.06); }
    return this.lm ? this.lm.groundAt(x, z, h) : h;
  }
  update(dt, cam) {
    for (const f of this.anim) f(dt); this.lm.update(dt, cam);
    const n = U.uNight.value, t = U.uTime.value;
    for (const m of this.glows) { m.color.copy(m.userData.base).lerp(LAMP_OFF, (1 - n) * 0.6).multiplyScalar(0.7 + m.userData.k * n); }
    for (const m of this.lamps) m.emissiveIntensity = n * 3;
    const nearFire = cam.distanceTo(this.fire) < 120;
    this.fireLight.intensity = nearFire ? (8 + n * 40) * (0.85 + Math.sin(t * 13) * 0.1 + Math.sin(t * 7.3) * 0.08) : 0;
    const b = this.bossAmt; const pulse = 0.7 + 0.3 * Math.sin(t * 2);
    this.runeMat.color.setRGB(0.15, 1.0, 0.55).multiplyScalar((0.12 + b * 0.3 + n * 0.3) * pulse);
    this.crystal.emissiveIntensity = 1.5 + b * 3 * pulse;
    for (const f of this.floaters) { f.position.y = f.userData.y + Math.sin(t * 0.5 + f.userData.p) * 1.5; f.rotation.y += dt * 0.05; }
    const ds = Math.hypot(cam.x - L.summit.x, cam.z - L.summit.z);
    this.beacon.material.uniforms.uA.value = smooth(80, 250, ds) * (this.beaconOff ? 0 : 0.7);
    this.vortex.material.uniforms.uA.value = b * 0.75; this.vortex.visible = b > 0.02;
    this.vortex.material.uniforms.uCol.value.copy(this.world.sky.u.uCloudDark.value).multiplyScalar(0.8);
  }
}
