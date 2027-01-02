import * as THREE from 'three';

const geoTop = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
const geoBot = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
const geoBand = new THREE.CylinderGeometry(1.01, 1.01, 0.14, 28, 1, true);
const geoBtn = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 20).rotateX(Math.PI / 2);
const geoBtn2 = new THREE.CylinderGeometry(0.19, 0.19, 0.26, 20).rotateX(Math.PI / 2);
const geoIn = new THREE.CircleGeometry(0.97, 24).rotateX(-Math.PI / 2);
const black = new THREE.MeshStandardMaterial({ color: 0x15151a, roughness: 0.4 });
const white = new THREE.MeshPhysicalMaterial({ color: 0xf4f4f4, roughness: 0.25, clearcoat: 1 });
const inner = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.6, 2.4), side: THREE.DoubleSide });
const tops = {};
function topMat(kind) {
  if (tops[kind]) return tops[kind];
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = { premier: '#f9f9f9', fast: '#ff9942', timer: '#45b6ad', poke: '#e3262b', great: '#2a62d8', ultra: '#26262c', dusk: '#2f8a4a', net: '#2ab0b0', quick: '#3a7ae0', master: '#8a3fc7' }[kind] || '#e3262b'; g.fillRect(0, 0, 256, 128);
  if (kind === 'dusk') { g.fillStyle = '#1c1c22'; g.beginPath(); g.arc(64, 128, 60, 0, 7); g.fill(); g.fillStyle = '#f08a20'; g.beginPath(); g.arc(64, 128, 36, 0, 7); g.fill(); }
  if (kind === 'net') { g.strokeStyle = '#12303a'; g.lineWidth = 5; for (let i = -128; i < 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke(); } }
  if (kind === 'quick') { g.fillStyle = '#f5d020'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(i * 64 + 32, 10); g.lineTo(i * 64 + 52, 128); g.lineTo(i * 64 + 12, 128); g.fill(); } }
  if (kind === 'master') { g.fillStyle = '#f06aa8'; for (const x of [20, 108, 192]) { g.beginPath(); g.arc(x, 60, 22, 0, 7); g.fill(); } }
  // front (+z) is at u=0.25 for three spheres
  if (kind === 'great') { g.fillStyle = '#e3262b'; g.fillRect(64 - 50, 20, 22, 70); g.fillRect(64 + 28, 20, 22, 70); }
  if (kind === 'ultra') { g.fillStyle = '#f5c518'; g.fillRect(64 - 52, 0, 26, 100); g.fillRect(64 + 26, 0, 26, 100); g.fillRect(0, 0, 256, 30); g.fillRect(192 - 52, 0, 26, 100); g.fillRect(192 + 26, 0, 26, 100); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return tops[kind] = new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 });
}

export function makeBall(kind = 'poke', r = 0.16) {
  const g = new THREE.Group(); const body = new THREE.Group(); g.add(body); body.scale.setScalar(r);
  const hinge = new THREE.Group(); hinge.position.z = -1; body.add(hinge);
  const top = new THREE.Mesh(geoTop, topMat(kind)); top.position.z = 1; hinge.add(top);
  const bot = new THREE.Mesh(geoBot, white); const band = new THREE.Mesh(geoBand, black);
  const b1 = new THREE.Mesh(geoBtn, black); b1.position.z = 0.95;
    const btnMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff3020, emissiveIntensity: 0, roughness: 0.3 });
  const b2 = new THREE.Mesh(geoBtn2, btnMat); b2.position.z = 0.97;
  const ins = new THREE.Mesh(geoIn, inner); ins.visible = false;
  body.add(bot, band, b1, b2, ins);
  for (const m of [top, bot]) m.castShadow = true;
  g.userData = { open(a) { hinge.rotation.x = -a * 1.1; ins.visible = a > 0.02; band.visible = b1.visible = b2.visible = a < 0.3; }, light(v, c = 0xff3020) { btnMat.emissive.set(c); btnMat.emissiveIntensity = v; }, body };
  return g;
}
