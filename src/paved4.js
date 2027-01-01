// Ground kept clear of grass and plants under the expansion's arenas and plazas.
import * as THREE from 'three';
export const paved = { list: [], v: 0, u: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) } };
export const PAVED_GLSL = 'uniform vec4 uPaved[4]; float pavedK(vec2 p){ float k = 1.0; for (int i = 0; i < 4; i++) { vec4 c = uPaved[i]; if (c.z > 0.0) k = min(k, smoothstep(c.z, c.z + 0.8, distance(p, c.xy))); } return k; }';
export function setPaved(list) { paved.list = list; paved.v++; }
export const isPaved = (x, z) => paved.list.some(c => Math.abs(x - c[0]) < c[2] && Math.hypot(x - c[0], z - c[1]) < c[2] + 0.5);
export function updatePaved(cam) {
  const near = paved.list.length ? paved.list.map(c => [Math.hypot(c[0] - cam.x, c[1] - cam.z), c]).filter(o => o[0] < 240).sort((a, b) => a[0] - b[0]) : [];
  paved.u.value.forEach((u, i) => { const c = near[i]?.[1]; if (c) u.set(c[0], c[1], c[2], 0); else u.set(0, 0, 0, 0); });
}
