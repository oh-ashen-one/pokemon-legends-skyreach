import * as THREE from 'three';
import { fbm, ridged, smooth, lerp, clamp, rng, patch } from './util.js';
import { erode } from './relief.js';
import { seaSpan } from './biomes.js';

// Distant ranges surrounding the playable map. The inner edge is stitched to the terrain border.
export function buildBackdrop(tex, getHeight, HALF) {
  const r = rng(808);
  const peaks = [];
  // Hero massifs placed around the compass, taller to the north.
  const count = 26;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (r() - 0.5) * 0.2; const north = 0.5 - 0.5 * Math.sin(a);
    const far = i % 2; const d = far ? 2700 + r() * 900 : 1800 + r() * 600;
    const H = (far ? 430 : 230) * (0.65 + r() * 0.6) * (0.85 + north * 0.2);
    peaks.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, H, R: H * (1.9 + r() * 0.7), rot: r() * 3, st: 1 + r() * 0.8 });
  }
  const base = (x, z) => {
    const wx = x + fbm(x * 0.0006, z * 0.0006, 2) * 260, wz = z + fbm(x * 0.0006 + 9, z * 0.0006, 2) * 260;
    let m = 0;
    for (const p of peaks) {
      let dx = wx - p.x, dz = wz - p.z; const c = Math.cos(p.rot), s = Math.sin(p.rot);
      const d = Math.hypot((dx * c - dz * s) / p.st, dx * s + dz * c) / p.R; if (d >= 1) continue;
      const v = Math.pow(1 - d, 1.35) * p.H; m = Math.max(m, v) + Math.min(m, v) * 0.25;
    }
    const rg = ridged(wx * 0.0011, wz * 0.0011, 4);
    return 90 + fbm(x * 0.0015, z * 0.0015, 3) * 70 + m * (0.7 + rg * 0.6) + rg * 90;
  };
  const SEG = 640, RINGS = 90;
  const pos = new Float32Array((SEG + 1) * (RINGS + 1) * 3), hs = new Float32Array((SEG + 1) * (RINGS + 1));
  const W = SEG + 1;
  for (let s = 0; s <= SEG; s++) {
    const u = (s % SEG) / SEG * 4, side = Math.floor(u), f = (u - side) * 2 - 1;
    const [ex, ez] = [[f, -1], [1, f], [-f, 1], [-1, -f]][side];
    const e0 = getHeight(ex * HALF, ez * HALF); const l = Math.hypot(ex, ez);
    for (let k = 0; k <= RINGS; k++) {
      const t = k / RINGS, out = t * t * 3600 + t * 250;
      const round = smooth(0, 0.5, t); const dx = lerp(ex, ex / l * 1.3, round), dz = lerp(ez, ez / l * 1.3, round);
      const x = dx * (HALF + out), z = dz * (HALF + out);
      let h = e0;
      if (k > 0) {
        const b = base(x, z); const env = smooth(0, 900, out);
        h = lerp(e0, lerp(Math.min(b, 160), b, env), smooth(0, 350, out));
        // open ocean to the south, dotted with far islands
        const sea = smooth(250, 750, z) * smooth(-1000 - out * 1.6, -350 - out * 1.2, x) * smooth(1500 + out * 1.6, 850 + out * 1.2, x);
        if (sea > 0) { const isl = Math.min(220, Math.max(0, fbm(x * 0.0009 + 40, z * 0.0009, 2) - 0.2) * 700) * smooth(900, 1800, out); h = lerp(h, -30 + isl, sea); }
      }
      const i = k * W + s; pos[i * 3] = x; pos[i * 3 + 1] = h; pos[i * 3 + 2] = z; hs[i] = h;
    }
  }
  // gullies from the coarse gradient
  const at = (s, k) => ((k * W) + ((s + SEG) % SEG));
  for (let k = 2; k < RINGS; k++) for (let s = 0; s < SEG; s++) {
    const i = at(s, k), a = at(s + 1, k), b = at(s - 1, k), c = at(s, k + 1), d = at(s, k - 1);
    const ux = pos[a * 3] - pos[b * 3], uz = pos[a * 3 + 2] - pos[b * 3 + 2], uh = hs[a] - hs[b];
    const vx = pos[c * 3] - pos[d * 3], vz = pos[c * 3 + 2] - pos[d * 3 + 2], vh = hs[c] - hs[d];
    const det = ux * vz - uz * vx || 1; const gx = (uh * vz - vh * uz) / det, gz = (vh * ux - uh * vx) / det;
    const sl = Math.hypot(gx, gz), q = Math.min(sl, 1.1) / Math.max(sl, 1e-3);
    const m = smooth(140, 320, hs[i]) * smooth(0.08, 0.5, sl);
    if (m > 0) pos[i * 3 + 1] += erode(pos[i * 3] * 0.0028, pos[i * 3 + 2] * 0.0028, gx * q * 0.7, gz * q * 0.7, 2) * 45 * m;
  }
  for (let k = 0; k <= RINGS; k++) pos[(k * W + SEG) * 3 + 1] = pos[(k * W) * 3 + 1];
  const idx = [];
  for (let k = 0; k < RINGS; k++) for (let s = 0; s < SEG; s++) { const a = k * W + s, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const nor = g.attributes.normal; if (nor.getY(W * 20) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; g.setIndex(idx); g.computeVertexNormals(); }
  // cavity
  const cav = new Float32Array(W * (RINGS + 1));
  for (let k = 0; k <= RINGS; k++) for (let s = 0; s <= SEG; s++) {
    let acc = 0, n = 0; for (const o of [2, 5]) for (const [ds, dk] of [[o, 0], [-o, 0], [0, o], [0, -o]]) { acc += pos[at(s + ds, clamp(k + dk, 0, RINGS)) * 3 + 1]; n++; }
    cav[k * W + s] = clamp((pos[(k * W + s) * 3 + 1] - acc / n) / 60, -1, 1);
  }
  g.setAttribute('aCav', new THREE.BufferAttribute(cav, 1));

  const mat = patch(new THREE.MeshLambertMaterial({}), 'backdrop', {
    uniforms: { tCrag: { value: tex.crag2 } },
    vHead: 'attribute float aCav; varying float vCav; varying vec3 vWN;', vBegin: 'vCav = aCav; vWN = normal;',
    fHead: 'uniform sampler2D tCrag; varying float vCav; varying vec3 vWN; vec3 gN; float gAO;',
    fColor: `
      vec3 P = vWPos; vec3 N = normalize(vWN);
      vec3 bw = pow(abs(N) + 1e-4, vec3(4.0)); bw /= bw.x + bw.y + bw.z;
      vec3 a = texture2D(tCrag, P.zy * 0.0022).rgb, b = texture2D(tCrag, P.xz * 0.0022).rgb, c = texture2D(tCrag, P.xy * 0.0022).rgb;
      vec3 off = vec3(0.0, a.y*2.0-1.0, a.x*2.0-1.0)*bw.x + vec3(b.x*2.0-1.0, 0.0, b.y*2.0-1.0)*bw.y + vec3(c.x*2.0-1.0, c.y*2.0-1.0, 0.0)*bw.z;
      float l = (a.z*bw.x + b.z*bw.y + c.z*bw.z) - 0.5;
      vec4 nz = texture2D(uNoise, P.xz * 0.0016); float fine = texture2D(uNoise, P.xz * 0.012).b;
      gN = normalize(N + off * 1.1);
      vec3 rock = mix(vec3(0.11, 0.12, 0.15), vec3(0.32, 0.30, 0.30), clamp(0.45 + vCav * 0.4 + l, 0.0, 1.0)) * (1.0 + l);
      vec3 wood = mix(vec3(0.04, 0.08, 0.045), vec3(0.09, 0.15, 0.055), fine) ; vec3 meadow = mix(vec3(0.12, 0.18, 0.055), vec3(0.22, 0.21, 0.09), smoothstep(0.4, 0.7, nz.r));
      vec3 veg = mix(wood, meadow, smoothstep(0.55, 0.7, nz.g));
      float vegM = smoothstep(0.62, 0.78, N.y + l * 0.3) * smoothstep(330.0, 230.0, P.y + (nz.r - 0.5) * 120.0);
      float snow = smoothstep(440.0, 490.0, P.y - vCav * 140.0 + l * 140.0 + (nz.r - 0.5) * 100.0) * smoothstep(0.35, 0.55, mix(N.y, gN.y, 0.5) - vCav * 0.2);
      float volc = smoothstep(1300.0, 500.0, distance(P.xz, vec2(800.0, -600.0)) + (nz.r - 0.5) * 300.0);
      float frz = smoothstep(1400.0, 600.0, distance(P.xz, vec2(-850.0, -600.0)) + (nz.r - 0.5) * 300.0);
      float red = smoothstep(1000.0, 400.0, distance(P.xz, vec2(1050.0, 150.0)) + (nz.r - 0.5) * 300.0);
      rock = mix(rock, rock * vec3(1.75, 1.02, 0.68), red); rock = mix(rock, rock * vec3(0.35, 0.3, 0.3), volc);
      float sn2 = max(snow, frz * smoothstep(0.4, 0.6, N.y + l * 0.3)) * (1.0 - volc);
      vec3 bc = mix(mix(rock, veg, vegM * (1.0 - volc) * (1.0 - red * 0.8)), vec3(0.9, 0.94, 1.0), sn2);
      diffuseColor.rgb = mix(bc, vec3(0.6, 0.52, 0.38), smoothstep(14.0, 4.0, P.y));
      gAO = clamp(0.8 + vCav * 0.35 + l * 0.5, 0.4, 1.1);`,
    fNormal: 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);',
    fLight: 'reflectedLight.indirectDiffuse *= gAO; reflectedLight.directDiffuse *= mix(0.75, 1.0, gAO);',
  });
  const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.name = 'backdrop';
  // Low preset: a quarter of the triangles over the same vertices.
  let liteG = null;
  m.userData.setDetail = D => {
    if (D && !liteG) {
      const li = [], flip = idx[1] !== 1;
      for (let k = 0; k < RINGS; k += 2) for (let s = 0; s < SEG; s += 2) { const a = k * W + s, b = a + 2, c = a + 2 * W, d = c + 2; if (flip) li.push(a, c, b, b, c, d); else li.push(a, b, c, b, d, c); }
      liteG = new THREE.BufferGeometry(); for (const k in g.attributes) liteG.setAttribute(k, g.attributes[k]); liteG.setIndex(li);
    }
    m.geometry = D ? liteG : g;
  };
  return m;
}
