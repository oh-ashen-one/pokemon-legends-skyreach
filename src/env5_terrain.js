// Terrain surface shader: texture-array layers with anti-tiling and height-based blending.
import * as THREE from 'three';
import { patch, CLOUD_SHADOW } from './util.js';
import { LAYERS, EU, COVER_GLSL, PALETTE_GLSL, coverU } from './env5_shared.js';

// metres-to-uv scale per layer
const SCALE = { turf: 0.36, worn: 0.3, dry: 0.32, litter: 0.3, moss: 0.4, path: 0.26, soil: 0.3, pebble: 0.75, sand: 0.2, mud: 0.26, ash: 0.24, desert: 0.24, crack: 0.22, snow: 0.07 };
const ROUGH = { turf: 0.95, worn: 0.95, dry: 0.95, litter: 0.9, moss: 0.95, path: 0.92, soil: 0.95, pebble: 0.8, sand: 0.95, mud: 0.5, ash: 0.9, desert: 0.95, crack: 0.95, snow: 0.62 };
const NORM = { turf: 0.8, worn: 0.9, dry: 0.9, litter: 1.0, moss: 1.0, path: 1.0, soil: 1.0, pebble: 1.1, sand: 0.8, mud: 1.0, ash: 1.1, desert: 1.0, crack: 1.1, snow: 0.8 };
const defs = LAYERS.map((n, i) => `#define L_${n.toUpperCase()} ${i}`).join('\n');
const arr = o => `float[${LAYERS.length}](${LAYERS.map(n => o[n].toFixed(3)).join(',')})`;

export function terrainMaterials(tex, { TERRAIN_GLSL, TLIGHT_GLSL }) {
  const make = lite => patch(new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), lite ? 'terrain5L' : 'terrain5', {
    uniforms: { ...coverU(), tAlb: EU.tAlb, tDat: EU.tDat, tCrag: { value: tex.crag }, tCrag2: { value: tex.crag2 } },
    vHead: 'varying vec3 vWN;', vBegin: 'vWN = normal;',
    fHead: `${lite ? '#define LITE5' : ''}
      ${TERRAIN_GLSL}${CLOUD_SHADOW}${TLIGHT_GLSL}${COVER_GLSL}${PALETTE_GLSL}
      ${defs}
      precision highp sampler2DArray;
      uniform sampler2DArray tAlb; uniform sampler2DArray tDat;
      uniform sampler2D tCrag, tCrag2; varying vec3 vWN;
      const float LSC[${LAYERS.length}] = ${arr(SCALE)};
      const float LRO[${LAYERS.length}] = ${arr(ROUGH)};
      const float LNO[${LAYERS.length}] = ${arr(NORM)};
      vec3 gN; float gRough; float gSnow; float gAO; float gSun; vec3 gEmit;
      float lum(vec3 c){ return dot(c, vec3(0.3,0.59,0.11)); }
      vec3 dPx, dPy; vec2 gP, gDx, gDy; float gK, gFar;

      // top-three layer selection
      float w1, w2, w3; int i1, i2; vec3 t1, t2;
      void lay(int id, float w, vec3 t){
        if (w <= 0.002) return;
        if (w > w1) { w3 = w2; w2 = w1; i2 = i1; t2 = t1; w1 = w; i1 = id; t1 = t; }
        else if (w > w2) { w3 = w2; w2 = w; i2 = id; t2 = t; }
        else if (w > w3) w3 = w;
      }
      // Anti-tiled sample. alb is normalised around 1; dat = normal xz, height.
      void samp(int id, out vec3 alb, out vec3 dat){
        float s = LSC[id]; float a = float(id) * 1.7 + 0.4; mat2 R = mat2(cos(a), sin(a), -sin(a), cos(a));
        vec2 uv = R * gP * s, dx = R * gDx * s, dy = R * gDy * s; float L = float(id);
        #ifdef LITE5
          alb = textureGrad(tAlb, vec3(uv, L), dx, dy).rgb * 4.0; dat = vec3(0.0, 0.0, clamp(lum(alb) * 0.5, 0.0, 1.0));
        #else
          float l = gK * 6.0 + L * 0.37; float ia = floor(l), f = fract(l);
          vec2 oa = sin(vec2(3.0, 7.0) * ia), ob = sin(vec2(3.0, 7.0) * (ia + 1.0));
          vec3 ca = textureGrad(tAlb, vec3(uv + oa, L), dx, dy).rgb, cb = textureGrad(tAlb, vec3(uv + ob, L), dx, dy).rgb;
          vec3 da = textureGrad(tDat, vec3(uv + oa, L), dx, dy).rgb, db = textureGrad(tDat, vec3(uv + ob, L), dx, dy).rgb;
          float k = smoothstep(0.25, 0.75, f + (da.b - db.b) * 0.5 * (1.0 - abs(f * 2.0 - 1.0)));
          alb = mix(ca, cb, k) * 4.0; vec3 d = mix(da, db, k);
          vec2 n = (d.rg * 2.0 - 1.0) * LNO[id];
          dat = vec3(n * R, d.b);
        #endif
        // broad second scale keeps structure at mid and far range
        if (gFar > 0.01) {
          mat2 R2 = mat2(0.6, -0.8, 0.8, 0.6) * (s * 0.19);
          vec3 m = textureGrad(tAlb, vec3(R2 * gP + 0.31, L), R2 * gDx, R2 * gDy).rgb * 4.0;
          alb *= mix(1.0, clamp(1.0 + (lum(m) - 1.0) * 1.8, 0.6, 1.5), gFar * 0.8);
        }
      }
      vec4 crag(sampler2D t, vec3 p, vec3 bw, float s){
        vec4 o = vec4(0.0);
        #ifdef LITE5
          bool sx = bw.x > bw.z; float ws = max(bw.x, bw.z), k = bw.y / (bw.y + ws + 1e-5);
          vec3 a = textureGrad(t, (sx ? p.zy : p.xy) * s, (sx ? dPx.zy : dPx.xy) * s, (sx ? dPy.zy : dPy.xy) * s).rgb, b = textureGrad(t, p.xz * s, dPx.xz * s, dPy.xz * s).rgb;
          vec2 na = a.xy * 2.0 - 1.0, nb = b.xy * 2.0 - 1.0;
          return vec4((sx ? vec3(0.0, na.y, na.x) : vec3(na.x, na.y, 0.0)) * (1.0 - k) + vec3(nb.x, 0.0, nb.y) * k, mix(a.z, b.z, k) - 0.5);
        #else
          if (bw.x > 0.02) { vec3 a = textureGrad(t, p.zy * s, dPx.zy * s, dPy.zy * s).rgb; o += vec4(0.0, a.y * 2.0 - 1.0, a.x * 2.0 - 1.0, a.z - 0.5) * bw.x; }
          if (bw.y > 0.02) { vec3 b = textureGrad(t, p.xz * s, dPx.xz * s, dPy.xz * s).rgb; o += vec4(b.x * 2.0 - 1.0, 0.0, b.y * 2.0 - 1.0, b.z - 0.5) * bw.y; }
          if (bw.z > 0.02) { vec3 c = textureGrad(t, p.xy * s, dPx.xy * s, dPy.xy * s).rgb; o += vec4(c.x * 2.0 - 1.0, c.y * 2.0 - 1.0, 0.0, c.z - 0.5) * bw.z; }
          return o;
        #endif
      }`,
    fColor: `
      vec3 P = vWPos; vec3 Nw = normalize(vWN);
      dPx = dFdx(P); dPy = dFdy(P); gP = P.xz; gDx = dPx.xz; gDy = dPy.xz;
      float dist = length(P - cameraPosition);
      vec2 tuv = tUv(P.xz);
      vec4 sp = texture2D(uSplat, tuv);
      vec4 tl = tLight(P.xz); float curv = tl.g - 0.5;
      vec4 nz = texture2D(uNoise, P.xz * 0.013); vec4 nz2 = texture2D(uNoise, P.xz * 0.09);
      vec4 nz3 = texture2D(uNoise, P.xz * 0.31 + 0.5);
      vec4 cv = texture2D(uCover, tuv), cv2 = texture2D(uCover2, tuv);
      float nearF = smoothstep(160.0, 20.0, dist);
      gK = textureLod(uNoise, P.xz * 0.006 + 0.21, 2.0).r; gFar = smoothstep(12.0, 70.0, dist) * 0.8;
      float br = texture2D(uNoise, P.xz * 0.027).g, br2 = texture2D(uNoise, P.xz * 0.061 + 0.4).r;
      float dryW, clovW, tallW;
      vec3 grass = turfColor(cv, cv2, sp.g, tl.a, br, br2, dryW, clovW, tallW);
      vec4 bA = texture2D(uBiomeA, tuv), bB = texture2D(uBiomeB, tuv);
      grass = biomeTurf(grass, bA, bB, cv, br);
      float macro = texture2D(uNoise, P.xz * 0.0021 + 0.37).g; float clump = texture2D(uNoise, P.xz * 0.045).b;
      grass *= mix(vec3(0.90, 0.96, 1.04), vec3(1.10, 1.03, 0.90), macro) * (0.86 + clump * 0.26) * (0.9 + nz2.b * 0.2);
      grass = mix(grass, grass * vec3(0.55, 0.72, 0.6), sp.b * 0.8);
      grass *= mix(1.0, 0.86, tl.a * 0.8);
      float fine = (nz2.g - 0.5) * 0.5 + (nz3.r - 0.5) * 0.35;

      float edgeN = (texture2D(uNoise, P.xz * 0.21).g - 0.5) * 0.22 + (nz2.g - 0.5) * 0.2;
      float pathM = smoothstep(0.40, 0.78, sp.r + edgeN);
      float bn = (nz.g - 0.5) * 0.5 + (nz2.r - 0.5) * 0.3;
      vec4 wA = smoothstep(0.25, 0.75, bA + bn * step(0.02, bA) * step(bA, vec4(0.98)));
      vec2 wB = smoothstep(0.25, 0.75, bB.rg + bn * step(0.02, bB.rg) * step(bB.rg, vec2(0.98)));
      float bSnow = wA.r, bVol = wA.g, bSwamp = wA.b, bCan = wA.a, bCoast = wB.r, bGrave = wB.g;
      float bTot = clamp(bSnow + bVol + bSwamp + bCan + bCoast + bGrave, 0.0, 1.0);

      // triplanar rock, only where rock can show
      float slope = 1.0 - Nw.y;
      float rockBase = slope + (nz2.r - 0.5) * 0.1 + (nz.g - 0.5) * 0.08 + curv * 0.12 - bSnow * 0.08 - bCan * 0.04;
      vec4 cA = vec4(0.0), cB = vec4(0.0);
      if (rockBase > 0.1 || P.y > 80.0 || bVol > 0.01 || bSnow > 0.01 || bCan > 0.01) {
        vec3 bw = pow(abs(Nw) + 1e-4, vec3(5.0)); bw /= bw.x + bw.y + bw.z;
        cA = crag(tCrag2, P, bw, 0.0085);
        cB = crag(tCrag, P + 31.0, bw, 0.045);
        #ifndef LITE5
        float nf = smoothstep(70.0, 15.0, dist);
        if (nf > 0.01) { vec4 cC = crag(tCrag, P.zyx * vec3(1.0, 1.0, -1.0) + 7.0, bw.zyx, 0.21); cB += vec4(-cC.z, cC.y, cC.x, cC.w * 0.8) * nf * 0.8; }
        #endif
      }
      float rl = cA.w * 0.8 + cB.w * mix(0.3, 0.9, smoothstep(400.0, 60.0, dist));

      // ---- ground layers ----
      w1 = w2 = w3 = 0.0; i1 = i2 = L_TURF; t1 = t2 = grass;
      float sandM = smoothstep(1.7, 0.8, P.y + (nz.g - 0.5) * 1.6 + fine * 0.5);
      sandM = max(sandM, bCoast * smoothstep(6.3, 4.0, P.y + (nz.g - 0.5) * 4.0 + fine * 0.8) * (1.0 - pathM * 0.5));
      pathM = mix(pathM, smoothstep(0.3, 0.95, sp.r + edgeN), max(bVol, max(bSnow, bGrave)));
      float gW = (1.0 - sandM) * (1.0 - pathM);
      float bare = smoothstep(0.25, 0.75, cv.b + fine * 0.8);
      float shoulder = smoothstep(0.08, 0.45, sp.r + edgeN + fine * 0.3) * (1.0 - pathM);
      float wetG = 0.0; gEmit = vec3(0.0);
      vec3 soilC = vec3(0.20, 0.145, 0.095) * (0.85 + nz.g * 0.3);
      vec3 dirt = vec3(0.40, 0.305, 0.205) * (0.86 + nz.g * 0.28);
      dirt = mix(dirt, dirt * vec3(0.78, 0.76, 0.74), sp.g * 0.7);

      float vW = gW * (1.0 - bTot);
      if (vW > 0.002) {
        float wood = max(sp.g, tl.a * 0.45);
        float litterW = smoothstep(0.4, 0.7, wood * 0.55 + (nz.g * 0.6 + nz2.r * 0.4 - 0.5) * 0.9 + fine * 0.4 - 0.12);
        litterW = max(litterW, cv2.b * smoothstep(0.55, 0.8, tl.a + (br2 - 0.5) * 0.8 + cv.b * 0.4) * 0.9);
        float mossW = wood * smoothstep(0.55, 0.8, cv.r + (br - 0.5) * 0.6) * (1.0 - cv2.b);
        float earth = bare * (1.0 - sp.b) * mix(1.0, 0.6, smoothstep(60.0, 200.0, dist));
        float wornW = clamp(max(shoulder, smoothstep(0.05, 0.45, cv.b + fine * 0.4 * step(0.01, cv.b)) * 0.8), 0.0, 1.0) * (1.0 - sp.b);
        float rest = vW * (1.0 - earth);
        lay(L_SOIL, vW * earth, mix(soilC, soilC * vec3(1.15, 0.95, 0.85), cv2.b));
        vec3 litC = mix(mix(vec3(0.21, 0.155, 0.09), grass, 0.45), vec3(0.28, 0.16, 0.065), cv2.b);
        lay(L_LITTER, rest * litterW, litC); rest *= 1.0 - litterW;
        lay(L_MOSS, rest * mossW, grass * vec3(1.05, 1.1, 0.9)); rest *= 1.0 - mossW;
        lay(L_WORN, rest * wornW, mix(grass, mix(soilC * 1.3, dirt, 0.5), 0.3 + shoulder * 0.3)); rest *= 1.0 - wornW;
        lay(L_DRY, rest * dryW, grass);
        lay(L_TURF, rest * (1.0 - dryW) + 0.003, grass);
      }
      if (bB.a > 0.01) {
        if (bSwamp > 0.0) {
          float mud = smoothstep(0.42, 0.62, nz.r * 0.6 + nz2.g * 0.4 + (1.0 - smoothstep(0.0, 1.6, P.y)) * 0.6 + fine * 0.2 + cv2.a * 0.3);
          float w = gW * bSwamp; wetG = max(wetG, mud * bSwamp);
          lay(L_MUD, w * mud, vec3(0.125, 0.098, 0.064));
          float mw = smoothstep(0.4, 0.6, br2 + fine * 0.3);
          lay(L_MOSS, w * (1.0 - mud) * mw, grass * vec3(0.88, 0.92, 0.8)); lay(L_TURF, w * (1.0 - mud) * (1.0 - mw), grass * vec3(0.85, 0.9, 0.8));
          dirt = mix(dirt, vec3(0.20, 0.155, 0.105), bSwamp);
        }
        if (bCan > 0.0) {
          float w = gW * bCan;
          vec3 cc = mix(vec3(0.42, 0.195, 0.095), vec3(0.52, 0.295, 0.16), nz.r);
          float scrub = smoothstep(0.3, 0.75, sp.a + (nz2.g - 0.5) * 0.6) * 0.75;
          float slab = smoothstep(0.58, 0.75, macro + (clump - 0.5) * 0.3);
          float crackW = smoothstep(0.68, 0.85, (1.0 - cv.g) * 0.7 + br * 0.4 + fine * 0.2 - curv);
          float driftW = smoothstep(0.5, 0.68, cv.r * 0.7 + br2 * 0.4);
          lay(L_DRY, w * scrub, mix(cc, grass, 0.6)); w *= 1.0 - scrub;
          lay(L_CRACK, w * crackW, cc * vec3(0.98, 1.0, 1.04)); w *= 1.0 - crackW;
          lay(L_SAND, w * driftW, cc * vec3(1.08, 1.05, 1.0)); w *= 1.0 - driftW;
          lay(L_DESERT, w + 0.003, mix(cc, vec3(0.34, 0.18, 0.115), slab * 0.6));
          dirt = mix(dirt, vec3(0.50, 0.375, 0.265), bCan);
        }
        if (bVol > 0.0) {
          float w = gW * bVol;
          vec3 vc = mix(vec3(0.058, 0.052, 0.052), vec3(0.125, 0.108, 0.102), clamp(nz.g * 0.8 + cA.w, 0.0, 1.0)) * mix(0.85, 1.15, clump);
          float ashW = smoothstep(0.6, 0.95, cv.g * 0.7 + br * 0.4 + fine * 0.2) * 0.8;
          float rust = smoothstep(0.6, 0.8, nz.r);
          lay(L_SOIL, w * ashW, mix(vec3(0.125, 0.115, 0.112), vec3(0.20, 0.11, 0.065), rust * 0.7)); w *= 1.0 - ashW;
          float cin = smoothstep(0.6, 0.8, cv.r + fine * 0.3);
          lay(L_PEBBLE, w * cin, vc * 1.1);
          lay(L_ASH, w * (1.0 - cin) + 0.003, mix(vc, vec3(0.24, 0.12, 0.065), rust * 0.5));
          dirt = mix(dirt, vec3(0.17, 0.148, 0.14), bVol);
        }
        if (bGrave > 0.0) {
          float w = gW * bGrave;
          float soilW = smoothstep(0.45, 0.65, nz.g * 0.6 + nz2.r * 0.4 + cv.b * 0.3);
          lay(L_SOIL, w * soilW, vec3(0.115, 0.098, 0.10)); w *= 1.0 - soilW;
          float lw = smoothstep(0.5, 0.7, cv.g + fine * 0.4);
          lay(L_LITTER, w * lw, vec3(0.14, 0.115, 0.11));
          lay(L_DRY, w * (1.0 - lw) + 0.003, grass);
          dirt = mix(dirt, vec3(0.19, 0.172, 0.185), bGrave);
        }
        if (bCoast > 0.0) {
          float w = gW * bCoast;
          float sandy = clamp(smoothstep(7.0, 5.0, P.y + fine * 3.0) * 0.35 + bare * 0.6 + shoulder * 0.6, 0.0, 1.0) * (1.0 - cv2.a * 0.7);
          lay(L_WORN, w * sandy, mix(grass, vec3(0.48, 0.41, 0.29), 0.35)); w *= 1.0 - sandy;
          float dw = smoothstep(0.3, 0.12, cv.r + fine * 0.3) * (1.0 - cv2.a);
          lay(L_DRY, w * dw, grass); lay(L_TURF, w * (1.0 - dw) + 0.003, grass);
          dirt = mix(dirt, vec3(0.60, 0.52, 0.39), bCoast);
        }
        if (bSnow > 0.0) {
          float w = gW * bSnow;
          float thaw = smoothstep(0.72, 0.95, cv.b * 0.8 + tl.a * 0.35 + (br2 - 0.5) * 0.6 + fine * 0.4) * 0.9;
          lay(L_SOIL, w * thaw, vec3(0.20, 0.18, 0.16));
          lay(L_SNOW, w * (1.0 - thaw) + 0.003, vec3(0.80, 0.85, 0.95) * (0.95 + (nz2.g - 0.5) * 0.08));
          dirt = mix(dirt, vec3(0.60, 0.63, 0.70), bSnow);
        }
      }
      // paths: packed earth with gravel toward the edges
      float pW = pathM * (1.0 - sandM);
      if (pW > 0.002) {
        vec3 pc = mix(dirt * vec3(0.80, 0.77, 0.74), dirt * 1.06, smoothstep(0.5, 1.0, sp.r));
        float grav = clamp(smoothstep(0.9, 0.6, sp.r + fine * 0.5) * 0.6 + smoothstep(0.62, 0.85, br2) * 0.45, 0.0, 1.0) * (1.0 - bSnow);
        int pid = bSwamp > 0.5 ? L_SOIL : bSnow > 0.5 ? L_SNOW : bVol > 0.5 ? L_ASH : L_PATH;
        lay(pid, pW * (1.0 - grav * 0.7), pc);
        lay(bSwamp > 0.5 ? L_MUD : L_DESERT, pW * grav * 0.7, pc * vec3(0.9, 0.9, 0.92));
      }
      if (sandM > 0.002) {
        float damp = mix(0.55, 1.0, smoothstep(0.0, 0.8, P.y + fine * 0.4));
        vec3 sc = mix(vec3(0.50, 0.43, 0.31), vec3(0.74, 0.63, 0.45), bCoast) * (0.92 + nz.r * 0.16);
        sc = mix(sc, vec3(0.42, 0.25, 0.15), bCan);
        float shingle = (1.0 - bCoast) * smoothstep(0.35, 0.6, br * 0.6 + cv.g * 0.5 + fine * 0.3);
        shingle = max(shingle, bCoast * smoothstep(0.7, 0.85, cv.g + fine * 0.3) * 0.8);
        float sw = sandM * (1.0 - bSwamp);
        lay(L_MUD, sandM * bSwamp, vec3(0.10, 0.085, 0.058));
        lay(L_PEBBLE, sw * shingle, mix(vec3(0.36, 0.33, 0.29), sc, 0.4) * damp);
        lay(L_SAND, sw * (1.0 - shingle) + 0.003, sc * damp);
      }

      // resolve the two strongest layers
      float a1 = w1 - w3 + 1e-3, a2 = max(w2 - w3, 0.0);
      vec3 alb1, dat1; samp(i1, alb1, dat1);
      vec3 col = alb1 * t1; vec3 dat = dat1; float rough = LRO[i1];
      float r2 = a2 / (a1 + a2);
      if (r2 > 0.02) {
        vec3 alb2, dat2; samp(i2, alb2, dat2);
        float hb = (i1 == L_SAND || i2 == L_SAND || i1 == L_SNOW || i2 == L_SNOW) ? (nz3.g - 0.5) * 0.8 : (dat2.z - dat1.z) * 0.6;
        float k = clamp(r2 + hb * (1.0 - abs(r2 * 2.0 - 1.0)), 0.0, 1.0);
        k = smoothstep(0.05, 0.95, k) * smoothstep(0.02, 0.12, r2);
        col = mix(col, alb2 * t2, k); dat = mix(dat, dat2, k); rough = mix(rough, LRO[i2], k);
      }
      // wildflower drifts read from afar
      float bloom = cv.a * (1.0 - bTot) * (1.0 - pathM) * (1.0 - sandM) * smoothstep(25.0, 70.0, dist);
      if (bloom > 0.01) { float spk = smoothstep(0.45, 0.8, textureLod(uNoise, P.xz * 0.4, 1.5).a); col = mix(col, bloomColor(textureLod(uNoise, P.xz * 0.004 + 0.13, 0.0).r * 2.5) * 0.8, bloom * spk * 0.16 * smoothstep(400.0, 150.0, dist)); }
      // wind sheen travelling over distant meadows
      float sheen = (1.0 - pathM) * (1.0 - sandM) * sp.a * smoothstep(10.0, 40.0, dist) * smoothstep(400.0, 150.0, dist);
      if (sheen > 0.01) col *= 1.0 + gustAt(P.xz) * 0.16 * sheen * min(uWind.z, 1.5);

      float strata = sin(P.y * 0.16 + nz.r * 7.0 + cA.w * 3.0) * 0.5 + 0.5;
      vec3 rock = mix(vec3(0.12, 0.12, 0.135), vec3(0.35, 0.315, 0.285), clamp(0.42 + strata * 0.22 + (nz.g - 0.5) * 0.5 + curv * 0.9, 0.0, 1.0));
      rock *= clamp(1.0 + rl * 1.2, 0.55, 1.5);
      float warm = smoothstep(60.0, -100.0, P.z) * smoothstep(110.0, 40.0, P.y);
      rock = mix(rock, rock * vec3(1.15, 0.98, 0.87), warm * 0.6);
      rock = mix(rock, rock * vec3(0.87, 0.93, 1.06), smoothstep(120.0, 260.0, P.y));
      if (bB.a > 0.01) {
        float band = textureLod(uNoise, vec2(P.y * 0.006 + nz.r * 0.05 + cA.w * 0.02, 0.31), 0.0).r; float band2 = textureLod(uNoise, vec2(P.y * 0.03 + cA.w * 0.05, 0.71), 0.0).g;
        vec3 cr = mix(vec3(0.33, 0.165, 0.10), vec3(0.56, 0.36, 0.23), smoothstep(0.3, 0.7, band)); cr = mix(cr, vec3(0.64, 0.50, 0.38), smoothstep(0.6, 0.8, band2) * 0.35);
        rock = mix(rock, cr * clamp(1.0 + rl * 1.1, 0.55, 1.5), bCan);
        rock = mix(rock, mix(vec3(0.04, 0.037, 0.04), vec3(0.135, 0.115, 0.112), clamp(0.4 + strata * 0.3 + curv, 0.0, 1.0)) * clamp(1.0 + rl * 1.4, 0.5, 1.7), bVol);
        rock = mix(rock, rock * vec3(0.78, 0.86, 1.06), bSnow); rock = mix(rock, rock * vec3(0.72, 0.70, 0.84), bGrave);
        rock = mix(rock, rock * vec3(1.4, 1.25, 1.05), bCoast); rock = mix(rock, rock * vec3(0.7, 0.8, 0.6), bSwamp);
      }
      float rockM = smoothstep(0.27, 0.35, rockBase + rl * 0.2);
      rockM = max(rockM, smoothstep(118.0, 150.0, P.y + (nz.r - 0.5) * 40.0 + rl * 40.0) * (1.0 - pathM * 0.6) * (1.0 - bSnow * 0.85));
      rock = mix(rock, vec3(0.30, 0.28, 0.26) * (1.0 + cB.w), smoothstep(-0.05, -0.3, curv) * smoothstep(0.5, 0.25, slope) * 0.6);
      vec3 dN = normalize(Nw + cA.xyz * 0.9 + cB.xyz * 0.7 * smoothstep(500.0, 80.0, dist));
      // moss and turf clinging to ledges
      float ledge = smoothstep(0.55, 0.8, dN.y + (nz2.r - 0.5) * 0.4) * smoothstep(130.0, 70.0, P.y) * (1.0 - clamp(bSnow + bVol + bCan + bGrave * 0.7 + bCoast * 0.5, 0.0, 1.0));
      rock = mix(rock, grass * 0.85 * clamp(1.0 + rl, 0.6, 1.4), ledge * 0.6);
      col = mix(col, rock, rockM);
      float snowH = P.y + (nz.r - 0.5) * 60.0 - curv * 120.0 + rl * 40.0;
      gSnow = smoothstep(240.0, 270.0, snowH) * smoothstep(0.4, 0.58, mix(Nw.y, dN.y, 0.4) - curv * 0.4 + smoothstep(270.0, 360.0, P.y) * 0.2);
      gSnow *= 1.0 - bVol;
      float bs = bSnow * smoothstep(0.45, 0.62, mix(Nw.y, dN.y, 0.4) - curv * 0.4) * (1.0 - pathM * 0.7);
      col = mix(col, vec3(0.86, 0.90, 0.98) * (0.92 + cB.w * 0.3), max(gSnow, bs * rockM));
      gSnow = max(gSnow, bs * rockM);
      if (bB.b > 0.01 || bVol > 0.5) {
        float flow = textureLod(uNoise, P.xz * 0.06 + vec2(uTime * 0.012, uTime * 0.02), 0.0).r; float flow2 = textureLod(uNoise, P.xz * 0.17 - vec2(uTime * 0.01, -uTime * 0.03), 0.0).b;
        float lv = bB.b + (nz2.g - 0.5) * 0.35 + (dat.z - 0.5) * 0.15;
        float core = smoothstep(0.35, 0.6, lv);
        float crust = smoothstep(0.45, 0.62, flow * 0.7 + flow2 * 0.45 - (lv - 0.6) * 0.5);
        vec3 hot = mix(vec3(2.6, 0.35, 0.02), vec3(4.5, 1.4, 0.12), smoothstep(0.3, 0.7, flow2 + (1.0 - flow) * 0.4));
        gEmit = hot * core * (1.0 - crust * 0.85) * (0.85 + 0.15 * sin(uTime * 1.7 + flow * 9.0));
        float fis = 0.5 * smoothstep(0.012, 0.0, abs(textureLod(uNoise, P.xz * 0.021, 0.0).g - 0.5)) * smoothstep(0.62, 0.75, macro) * smoothstep(0.9, 0.97, Nw.y) * bVol * (1.0 - pathM) * nearF;
        gEmit += vec3(3.0, 0.6, 0.05) * (fis * 0.6 + smoothstep(0.05, 0.4, lv) * (1.0 - core) * 0.12);
        // embers in the crevices near lava
        gEmit += vec3(2.2, 0.45, 0.04) * smoothstep(0.3, 0.1, dat.z) * smoothstep(0.02, 0.3, bB.b) * (1.0 - core) * nearF * 0.8;
        col = mix(col, vec3(0.03, 0.02, 0.02), core);
      }
      col *= mix(1.0, 0.7, uWet);
      diffuseColor.rgb = max(col, vec3(0.0));
      float nF = smoothstep(120.0, 15.0, dist);
      vec3 gnd = normalize(Nw + vec3(dat.x, 0.0, dat.y) * 0.85 * nF);
      gN = normalize(mix(mix(gnd, dN, rockM), normalize(Nw + cA.xyz * 0.5), gSnow * 0.7));
      gRough = mix(rough, 0.82, rockM); gRough = mix(gRough, 0.6, gSnow); gRough = mix(gRough, 0.55, wetG * 0.8); gRough = mix(gRough, 0.35, uWet * 0.8);
      gRough = mix(gRough, 0.4, smoothstep(0.8, 0.3, P.y) * (1.0 - rockM));
      float cav = mix(1.0, 0.8 + dat.z * 0.36, nF * (1.0 - rockM));
      gAO = mix(0.5, 1.0, tl.r) * mix(1.0, clamp(1.0 + rl * 0.8, 0.65, 1.15), rockM * (1.0 - gSnow)) * (1.0 - tl.a * 0.15) * cav;
      gSun = ${lite ? 'tl.b' : 'farShadow(P, tl.b)'};
    `,
    fRough: 'roughnessFactor = gRough;',
    fEmit: 'totalEmissiveRadiance += gEmit;',
    fNormal: 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);',
    fLight: `reflectedLight.directDiffuse *= cloudShadow(vWPos) * gSun * mix(0.7, 1.0, gAO);
      reflectedLight.directSpecular *= gSun * mix(0.6, 1.0, rockM);
      reflectedLight.indirectDiffuse *= gAO * (1.0 + rockM * 0.25); reflectedLight.indirectSpecular *= gAO;
      if (vWPos.y < 0.0) { float c = texture2D(uNoise, vWPos.xz*0.15 + uTime*0.03).b * texture2D(uNoise, vWPos.xz*0.11 - uTime*0.025).b; reflectedLight.directDiffuse += uSunCol * c * 0.3 * smoothstep(-8.0, -0.5, vWPos.y); }`,
  });
  return { mat: make(false), lite: () => make(true) };
}
