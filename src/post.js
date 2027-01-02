import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { U } from './util.js';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const mat = (fs, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, ...extra });

export const DEPTH_U = { tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uNF: { value: new THREE.Vector2(0.1, 5000) } };
export const SOFT_GLSL = `
uniform sampler2D tDepth; uniform vec2 uRes; uniform vec2 uNF;
float linZ(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
float softFade(float dist){ float s = linZ(texture2D(tDepth, gl_FragCoord.xy / uRes).x); float f = linZ(gl_FragCoord.z); return clamp((s - f) / dist, 0.0, 1.0); }
`;

// 'Distortion world' look, compiled into a separate variant of the final pass so the idle path costs nothing.
const DISTORT_GLSL = `
      uniform float uDistort, uDT; uniform sampler2D tNoise;
      float dKeep = 0.0; // glowing teal gameplay beacons pass through untouched
      float dEdge(vec2 uv){ return length((uv - 0.5) * vec2(1.0, 1.08)) * 1.414; }
      vec2 dWarp(vec2 uv){
        float k = uDistort, e = dEdge(uv), amt = k * mix(0.3, 1.0, smoothstep(0.2, 0.95, e));
        vec2 p = (uv - 0.5) * vec2(uAspect, 1.0); float r = length(p);
        // slow breathing swirl
        float a = (sin(uDT * 0.7) * 0.14 + 0.08) * smoothstep(0.2, 1.1, r) * k;
        float ca = cos(a), sa = sin(a); p = mat2(ca, sa, -sa, ca) * p;
        vec2 n = textureLod(tNoise, uv * 0.35 + vec2(uDT * 0.021, -uDT * 0.017), 2.0).rg - 0.5;
        vec2 w = vec2(sin(uv.y * 10.0 + uDT * 1.9 + n.x * 5.0), sin(uv.x * 8.0 - uDT * 1.5 + n.y * 5.0));
        w += 0.4 * vec2(sin(uv.y * 25.0 - uDT * 3.1), sin(uv.x * 21.0 + uDT * 2.6));
        p += (w * 0.02 + n * 0.05) * amt;
        p += p / max(r, 1e-3) * sin(r * 14.0 - uDT * 2.4) * 0.01 * amt;
        p *= 1.0 - 0.05 * k; // slight zoom hides the borders
        vec2 o = p / vec2(uAspect, 1.0) + 0.5;
        return 1.0 - abs(1.0 - abs(o)); // mirror anything past the edge
      }
      vec3 dHue(vec3 c, float a){ const vec3 ax = vec3(0.57735); float ca = cos(a), sa = sin(a); return c * ca + cross(ax, c) * sa + ax * dot(ax, c) * (1.0 - ca); }
      vec3 dGrade(vec3 c, vec2 uv){
        float k = uDistort, e = dEdge(uv);
        vec2 n = textureLod(tNoise, uv * vec2(0.45, 0.28) + vec2(-uDT * 0.015, uDT * 0.02), 1.0).rg;
        float flow = smoothstep(0.35, 0.65, n.x + 0.12 * sin(uDT * 0.5 + uv.y * 3.0));
        vec3 s = sqrt(max(c, 0.0)); // work in a perceptual space
        const vec3 W = vec3(0.299, 0.587, 0.114);
        float l = dot(s, W);
        // rotate hues (green -> teal/blue, blue -> violet), keeping brightness
        vec3 h = max(dHue(s, 1.7 + flow * 1.2), 0.0);
        h *= clamp((l + 0.05) / (dot(h, W) + 0.05), 0.6, 1.6);
        // violet shadows, teal highlights
        float t = clamp(l + (flow - 0.5) * 0.45, 0.0, 1.0);
        vec3 duo = mix(vec3(0.10, 0.03, 0.20), vec3(0.50, 0.24, 0.78), smoothstep(0.0, 0.5, t));
        duo = mix(duo, vec3(0.30, 0.92, 0.88), smoothstep(0.4, 0.95, t));
        duo *= clamp((l + 0.05) / (dot(duo, W) + 0.05), 0.7, 1.3);
        vec3 g = mix(h, duo, 0.6) * 0.9;
        float mid = smoothstep(0.15, 0.75, e);
        vec3 o = mix(s, g, k * mix(0.45, 0.85, mid));
        // partial inversion creeping in from the edges
        vec2 b = abs(uv - 0.5) * 2.0; float box = mix(max(b.x, b.y), length(b) * 0.85, 0.5);
        float wisp = textureLod(tNoise, uv * vec2(0.9, 0.5) + vec2(uDT * 0.02, -uDT * 0.03), 1.0).r;
        float inv = smoothstep(0.74, 1.1, box + (wisp - 0.5) * 0.5 + (n.y - 0.5) * 0.25) * k;
        vec3 iv = smoothstep(0.15, 0.85, 1.0 - clamp(o, 0.0, 1.0)) * vec3(0.78, 0.6, 1.0) + vec3(0.07, 0.02, 0.13);
        o = mix(o, iv, inv * 0.7);
        o = mix(o, s, dKeep);
        o = clamp(o, 0.0, 1.0);
        return o * o;
      }
`;
function distortSource(src) {
  return src.replace('void main(){', DISTORT_GLSL + 'void main(){')
    .replace('vec2 uv = vUv;', 'vec2 uv = dWarp(vUv);')
    .replace('c += texture2D(tBloom, uv).rgb * uBloom;', `{ vec2 o = (uv - 0.5) * 0.022 * uDistort * smoothstep(0.25, 1.0, dEdge(vUv));
          dKeep = smoothstep(0.55, 0.8, 1.0 - c.r / max(c.g, 1e-3)) * smoothstep(0.35, 0.5, c.b / max(c.g, 1e-3)) * smoothstep(1.05, 0.85, c.b / max(c.g, 1e-3)) * smoothstep(0.5, 1.2, c.g);
          c.r = mix(c.r, texture2D(tSrc, uv + o).r, 0.8 * (1.0 - dKeep)); c.b = mix(c.b, texture2D(tSrc, uv - o).b, 0.8 * (1.0 - dKeep)); }
        c += texture2D(tBloom, uv).rgb * uBloom;`)
    .replace('vec2 q = vUv - 0.5;', 'c = dGrade(c, vUv);\n        vec2 q = vUv - 0.5;');
}
// Low preset: analytic stand-in for the volumetric light shafts, folded into the composite pass.
function liteCompSource(src) {
  return src.replace('if (uRayOn > 0.5) {', `if (uRay > 0.01) {
          float g = 0.6; float ph = min((1.0 - g*g) / pow(max(1.0 + g*g - 2.0*g*mu, 1e-3), 1.5) * 0.08, 1.0);
          float amt = 0.7 * min(len, 120.0) / 120.0;
          col += uRayCol * amt * (ph + uIso) * uRay * (sky ? 0.5 : 1.0);
        }
        if (uRayOn > 0.5) {`);
}

// FXAA for the anti-aliasing option. Only compiled when chosen.
function fxaaSource(src) {
  return src.replace('void main(){', `uniform vec2 uPx;
      float fxL(vec3 c){ float l = dot(c, vec3(0.299, 0.587, 0.114)); return l / (1.0 + l); }
      vec3 fxaa(vec2 uv){
        vec3 m = texture2D(tSrc, uv).rgb;
        float nw = fxL(texture2D(tSrc, uv + vec2(-1.0, -1.0) * uPx).rgb), ne = fxL(texture2D(tSrc, uv + vec2(1.0, -1.0) * uPx).rgb);
        float sw = fxL(texture2D(tSrc, uv + vec2(-1.0, 1.0) * uPx).rgb), se = fxL(texture2D(tSrc, uv + vec2(1.0, 1.0) * uPx).rgb), c = fxL(m);
        float lo = min(c, min(min(nw, ne), min(sw, se))), hi = max(c, max(max(nw, ne), max(sw, se)));
        if (hi - lo < max(0.03, hi * 0.12)) return m;
        vec2 d = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
        float red = max((nw + ne + sw + se) * 0.03125, 1.0 / 128.0);
        d = clamp(d / (min(abs(d.x), abs(d.y)) + red), -8.0, 8.0) * uPx;
        vec3 a = 0.5 * (texture2D(tSrc, uv + d * (1.0 / 3.0 - 0.5)).rgb + texture2D(tSrc, uv + d * (2.0 / 3.0 - 0.5)).rgb);
        vec3 b = a * 0.5 + 0.25 * (texture2D(tSrc, uv - d * 0.5).rgb + texture2D(tSrc, uv + d * 0.5).rgb);
        float lb = fxL(b); return lb < lo || lb > hi ? a : b;
      }
      void main(){`).replace('else c = texture2D(tSrc, uv).rgb;', 'else c = fxaa(uv);');
}

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.fx = { flash: 0, flashCol: new THREE.Color(1, 1, 1), aberr: 0, shock: 0, shockC: new THREE.Vector2(0.5, 0.5), shockR: 0, radial: 0, desat: 0, impact: 0, vignette: 0.35, tint: new THREE.Color(1, 1, 1), sat: 1.2, distort: 0 };
    // Environment grade, independent of fx: k = saturation, green tame, contrast, shadow lift.
    this.grade = { k: new THREE.Vector4(1, 0, 0.4, 0), shadow: new THREE.Color(1, 1, 1), high: new THREE.Color(1, 1, 1) };
    // GPUs that cannot render to half float would show a black screen; fall back to 8-bit targets.
    this.hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, ...o });
    this.sceneRT = rt({ depthBuffer: true, samples: 4 });
    this.sceneRT.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.volRT = rt(); this.volRT2 = rt(); this.aoRT = rt(); this.aoRT2 = rt();
    this.ao = mat(`varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uProj, uInvProj; uniform vec2 uPx; uniform float uFrame;
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      vec3 vp(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 w = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return w.xyz / w.w; }
      void main(){
        float d = texture2D(tDepth, vUv).x; if (d >= 0.99999) { gl_FragColor = vec4(1.0, 1000.0, 0.0, 1.0); return; }
        vec3 p = vp(vUv); float z = -p.z; if (z > 120.0) { gl_FragColor = vec4(1.0, min(z, 1000.0), 0.0, 1.0); return; }
        vec3 r = vp(vUv + vec2(uPx.x, 0.0)) - p, l = p - vp(vUv - vec2(uPx.x, 0.0)), u = vp(vUv + vec2(0.0, uPx.y)) - p, b = p - vp(vUv - vec2(0.0, uPx.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
        float rad = clamp(0.5 + z * 0.035, 0.5, 2.5);
        float a0 = ign(gl_FragCoord.xy) * 6.283; float occ = 0.0;
        for (int i = 0; i < 12; i++) {
          float fi = (float(i) + 0.5) / 12.0; float an = a0 + float(i) * 2.39996;
          vec3 dir = vec3(cos(an), sin(an), 0.0) * sqrt(fi); dir.z = sqrt(1.0 - fi);
          vec3 t = normalize(abs(n.y) < 0.99 ? cross(n, vec3(0,1,0)) : cross(n, vec3(1,0,0))); vec3 bt = cross(n, t);
          vec3 s = p + (t * dir.x + bt * dir.y + n * (dir.z + 0.15)) * rad * mix(0.25, 1.0, fract(fi * 7.31 + a0));
          vec4 c = uProj * vec4(s, 1.0); vec2 uv = c.xy / c.w * 0.5 + 0.5;
          float sz = vp(uv).z; float diff = sz - s.z;
          occ += step(0.04 + z * 0.004, diff) * smoothstep(rad * 1.5, rad * 0.5, abs(p.z - sz));
        }
        float ao = 1.0 - occ / 12.0; ao = mix(ao, 1.0, smoothstep(60.0, 120.0, z));
        gl_FragColor = vec4(ao, z, 0.0, 1.0);
      }`, { tDepth: DEPTH_U.tDepth, uProj: { value: new THREE.Matrix4() }, uInvProj: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() }, uFrame: { value: 0 } });
    this.compRT = rt({ depthBuffer: true });
    this.mips = Array.from({ length: 6 }, () => rt()); this.ups = Array.from({ length: 5 }, () => rt());
    DEPTH_U.tDepth.value = this.sceneRT.depthTexture;

    const common = { tDepth: DEPTH_U.tDepth, uInvVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uSunDir: U.uSunDir };
    this.common = common;
    this.vol = mat(`precision highp float; precision highp sampler2DShadow;
      varying vec2 vUv; uniform sampler2D tDepth; uniform sampler2DShadow tShadow; uniform mat4 uInvVP, uShadowM; uniform vec3 uCam, uSunDir; uniform float uMaxD, uFrame, uHasShadow, uShaft; uniform sampler2D tNoise; uniform float uTime;
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main(){
        float d = texture2D(tDepth, vUv).x;
        vec4 w = uInvVP * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vec3 wp = w.xyz / w.w;
        vec3 rd = wp - uCam; float len = length(rd); rd /= len;
        float L = min(len, uMaxD);
        const int STEPS = 32;
        float j = ign(gl_FragCoord.xy + uFrame * 5.588);
        float acc = 0.0; float st = L / float(STEPS);
        for (int i = 0; i < STEPS; i++) {
          vec3 p = uCam + rd * (st * (float(i) + j));
          vec4 sc = uShadowM * vec4(p, 1.0);
          float v = 1.0;
          if (uHasShadow > 0.5 && sc.x > 0.0 && sc.x < 1.0 && sc.y > 0.0 && sc.y < 1.0 && sc.z < 1.0) v = texture(tShadow, vec3(sc.xy, sc.z - 0.0005));
          float n = texture2D(tNoise, sc.xy * 2.2 + uTime * 0.004).r;
          acc += v * mix(1.0, smoothstep(0.45, 0.7, n) * 3.2, uShaft);
        }
        gl_FragColor = vec4(acc / float(STEPS), L, 0.0, 1.0);
      }`, { ...common, tShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uMaxD: { value: 120 }, uFrame: { value: 0 }, uHasShadow: { value: 0 }, uShaft: { value: 0 }, tNoise: U.uNoise, uTime: U.uTime });
    this.blur = mat(`varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uDir;
      void main(){ vec4 c = texture2D(tSrc, vUv); float s = c.r, w = 1.0;
        for (int i = 1; i <= 4; i++) for (int k = -1; k <= 1; k += 2) { vec4 t = texture2D(tSrc, vUv + uDir * float(i * k)); float ww = exp(-float(i*i) / 8.0) * exp(-abs(t.g - c.g) * 0.2); s += t.r * ww; w += ww; }
        gl_FragColor = vec4(s / w, c.g, 0.0, 1.0); }`, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });

    this.comp = mat(`varying vec2 vUv; uniform sampler2D tScene, tDepth, tVol; uniform mat4 uInvVP; uniform vec3 uCam, uSunDir, uFogCol, uGlow, uRayCol, uTop;
      uniform sampler2D tAO; uniform float uAO; uniform float uMistY, uHaze; uniform float uIso, uDensity, uFalloff, uBase, uRay, uRayOn, uMist; uniform sampler2D tNoise; uniform float uTime;
      void main(){
        vec3 col = texture2D(tScene, vUv).rgb;
        col = clamp(col, 0.0, 60.0); if (any(isnan(col))) col = vec3(0.0);
        float d = texture2D(tDepth, vUv).x;
        vec4 w = uInvVP * vec4(vUv * 2.0 - 1.0, min(d, 0.99999) * 2.0 - 1.0, 1.0); vec3 wp = w.xyz / w.w;
        vec3 rd = wp - uCam; float len = length(rd); rd /= max(len, 1e-4);
        bool sky = d >= 0.99999;
        if (uAO > 0.0 && !sky) { float ao = texture2D(tAO, vUv).r; col *= mix(vec3(1.0), vec3(ao) * mix(vec3(0.92, 0.95, 1.05), vec3(1.0), ao), uAO); }
        float mu = dot(rd, uSunDir);
        // height fog
        float fl = sky ? 3000.0 : len;
        float h0 = uCam.y - uBase;
        float k = uFalloff * rd.y * fl;
        float integ = exp(-uFalloff * max(h0, -20.0)) * (abs(k) > 1e-3 ? (1.0 - exp(-k)) / k : 1.0);
        float fogA = 1.0 - exp(-uDensity * fl * max(integ, 0.0));
        fogA = max(fogA, sky ? 0.0 : (1.0 - exp(-fl * 0.00016)));
        if (sky) fogA *= smoothstep(0.35, -0.02, rd.y);
        // ground mist
        if (!sky) {
          float mn = texture2D(tNoise, wp.xz * 0.006 + uTime * 0.004).r;
          float mist = uMist * exp(-max(wp.y - uMistY, 0.0) * 0.08) * smoothstep(20.0, 250.0, len) * (0.4 + mn);
          fogA = 1.0 - (1.0 - fogA) * (1.0 - clamp(mist, 0.0, 0.85));
          // soft mid-ground aerial perspective that separates depth layers
          float hz = uHaze * (1.0 - exp(-max(len - 40.0, 0.0) * 0.006)) * exp(-max(wp.y - uCam.y, 0.0) * 0.006);
          fogA = 1.0 - (1.0 - fogA) * (1.0 - hz);
        }
        vec3 fc = mix(uFogCol, uTop * 1.2 + uFogCol * 0.3, smoothstep(0.0, 0.6, rd.y) * 0.5);
        fc += uGlow * (pow(max(mu, 1e-4), 6.0) * 0.3 + pow(max(mu, 1e-4), 32.0) * 0.4 + pow(max(mu * 0.5 + 0.5, 1e-4), 4.0) * 0.03);
        col = mix(col, fc, clamp(fogA, 0.0, 1.0));
        if (uRayOn > 0.5) {
          vec2 v = texture2D(tVol, vUv).rg;
          float g = 0.6; float ph = min((1.0 - g*g) / pow(max(1.0 + g*g - 2.0*g*mu, 1e-3), 1.5) * 0.08, 1.0);
          float amt = v.r * (v.g / 120.0);
          col += uRayCol * amt * (ph + uIso) * uRay * (sky ? 0.5 : 1.0);
        }
        gl_FragColor = vec4(col, 1.0);
        gl_FragDepth = d;
      }`, { ...common, tScene: { value: this.sceneRT.texture }, tVol: { value: this.volRT.texture }, uFogCol: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uRayCol: { value: new THREE.Color() }, uTop: U.uSkyTop,
      tAO: { value: this.aoRT.texture }, uAO: { value: 0.75 }, uDensity: { value: 0.0012 }, uFalloff: { value: 0.012 }, uBase: { value: 0 }, uRay: { value: 1 }, uIso: { value: 0.03 }, uRayOn: { value: 1 }, uMist: { value: 0.2 }, uMistY: { value: 2 }, uHaze: { value: 0 }, tNoise: U.uNoise, uTime: U.uTime },
      { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });

    this.down = mat(`varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFirst, uThresh;
      vec3 s(vec2 o){ return texture2D(tSrc, vUv + o * uPx).rgb; }
      void main(){ vec3 c = s(vec2(0)) * 4.0 + s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1)); c /= 8.0;
        if (uFirst > 0.5) { c = min(c, vec3(40.0)); float b = max(c.r, max(c.g, c.b)); float kn = clamp(b - uThresh + 0.5, 0.0, 1.0); kn = kn*kn*0.5; c *= max(kn, b - uThresh) / max(b, 1e-4); }
        gl_FragColor = vec4(c, 1.0); }`, { tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 }, uThresh: { value: 1.3 } });
    this.up = mat(`varying vec2 vUv; uniform sampler2D tSrc, tBase; uniform vec2 uPx;
      void main(){ vec3 c = vec3(0); for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) c += texture2D(tSrc, vUv + vec2(x,y)*uPx).rgb * float((2-abs(x))*(2-abs(y)));
        gl_FragColor = vec4(texture2D(tBase, vUv).rgb + c / 16.0, 1.0); }`, { tSrc: { value: null }, tBase: { value: null }, uPx: { value: new THREE.Vector2() } });

    this.final = mat(`varying vec2 vUv; uniform sampler2D tSrc, tBloom; uniform float uFade, uExp, uBloom, uVig, uSat, uFlash, uAb, uShock, uShockR, uRadial, uDesat, uImpact, uAspect, uTime; uniform vec3 uFlashCol, uTint; uniform vec2 uShockC;
      uniform vec4 uGrade; uniform vec3 uShadT, uHighT;
      vec3 aces(vec3 x){ // ACES fitted
        const mat3 I = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777);
        const mat3 O = mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
        x = I * x; vec3 a = x*(x+0.0245786)-0.000090537; vec3 b = x*(0.983729*x+0.4329510)+0.238081; return clamp(O*(a/b), 0.0, 1.0); }
      void main(){
        vec2 uv = vUv;
        vec2 dc = (uv - uShockC) * vec2(uAspect, 1.0); float dl = length(dc);
        if (uShock > 0.001) { float r = exp(-pow(abs(dl - uShockR) * 12.0 + 1e-4, 2.0)); uv -= dc / max(dl, 1e-3) / vec2(uAspect,1.0) * r * uShock * 0.05; }
        vec3 c;
        if (uRadial > 0.001) { c = vec3(0); for (int i=0;i<10;i++){ c += texture2D(tSrc, mix(uv, uShockC, float(i)/10.0*uRadial*0.15)).rgb; } c /= 10.0; }
        else c = texture2D(tSrc, uv).rgb;
        if (uAb > 0.001) { vec2 o = (uv - 0.5) * uAb * 0.02; c.r = texture2D(tSrc, uv + o).r; c.b = texture2D(tSrc, uv - o).b; }
        c += texture2D(tBloom, uv).rgb * uBloom;
        c *= uExp * uTint;
        c = aces(c * 1.25);
        float l = dot(c, vec3(0.2126,0.7152,0.0722));
        // regional grade: calmer saturation, tamed greens, split toning
        float gmx = max(c.r, max(c.g, c.b)), gmn = min(c.r, min(c.g, c.b)); float chroma = (gmx - gmn) / max(gmx, 1e-3);
        float greenK = smoothstep(0.0, 0.25, (c.g - max(c.r, c.b)) / max(gmx, 1e-3));
        float gs = uGrade.x * (1.0 - uGrade.y * greenK * smoothstep(0.35, 0.9, chroma));
        c = clamp(mix(vec3(l), c, uSat * gs * (1.0 - uDesat)), 0.0, 1.0);
        c = mix(c, c*c*(3.0-2.0*c), uGrade.z);
        float tw = smoothstep(0.02, 0.6, l);
        c *= mix(uShadT, uHighT, tw);
        c = clamp(c + uShadT * uGrade.w * (1.0 - tw) * (1.0 - l), 0.0, 1.0);
        vec2 q = vUv - 0.5; c *= 1.0 - uVig * smoothstep(0.25, 0.95, length(q * vec2(1.1, 1.0)) * 1.2);
        c = mix(c, uFlashCol, uFlash);
        if (uImpact > 0.001) { float g = smoothstep(0.25, 0.4, l); c = mix(c, vec3(1.0 - g) * vec3(1.0, 0.95, 0.9), uImpact); }
        c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0/2.4)) - 0.055, step(0.0031308, c));
        c *= 1.0 - uFade;
        c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)) + uTime) * 43758.5453) - 0.5) / 255.0;
        gl_FragColor = vec4(c, 1.0);
      }`, { tSrc: { value: this.compRT.texture }, tBloom: { value: this.ups[0].texture }, uExp: { value: 1 }, uFade: { value: 0 }, uBloom: { value: 0.06 }, uVig: { value: 0.35 }, uSat: { value: 1.1 }, uFlash: { value: 0 }, uAb: { value: 0 }, uShock: { value: 0 }, uShockR: { value: 0 }, uRadial: { value: 0 }, uDesat: { value: 0 }, uImpact: { value: 0 }, uAspect: { value: 1.7 }, uTime: { value: 0 }, uFlashCol: { value: this.fx.flashCol }, uTint: { value: this.fx.tint }, uShockC: { value: this.fx.shockC }, uGrade: { value: this.grade.k }, uShadT: { value: this.grade.shadow }, uHighT: { value: this.grade.high } });
    this.quad = new FullScreenQuad(this.final);
    this.rays = true; this.aoOn = true; this.frame = 0; this.bloomLevels = 6; this.lite = false; this.bloomLite = false; this.fxaa = false; this.noShadow = false;
    this.pxU = { value: new THREE.Vector2(1, 1) };
    this.dU = { uDistort: { value: 0 }, uDT: { value: 0 }, tNoise: U.uNoise };
  }
  setQuality({ msaa = 4, bloom = 6, lite = false, bloomLite = lite, ao = this.rays, fxaa = false, shadowOff = false } = {}) {
    if (this.sceneRT.samples !== msaa) { this.sceneRT.dispose(); this.sceneRT.samples = msaa; }
    this.bloomLevels = bloom; this.lite = lite; this.bloomLite = bloomLite; this.aoOn = ao; this.fxaa = fxaa; this.noShadow = shadowOff;
    // a shorter chain sums fewer levels, so scale up to keep a similar glow
    this.final.uniforms.uBloom.value = bloom ? 0.06 * (bloom < 6 ? 1.4 : 1) : 0;
    this.final.uniforms.tBloom.value = this.ups[bloomLite ? 1 : 0].texture;
    if (lite) this.compLite ||= mat(liteCompSource(this.comp.fragmentShader), this.comp.uniforms, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
    if (fxaa) this.finalA ||= mat(fxaaSource(this.final.fragmentShader), { ...this.final.uniforms, uPx: this.pxU });
  }
  distortMat() { return this.finalD ||= mat(distortSource(this.final.fragmentShader), { ...this.final.uniforms, ...this.dU }); }
  setSize(w, h) {
    this.w = w; this.h = h;
    this.sceneRT.setSize(w, h); this.compRT.setSize(w, h);
    this.volRT.setSize(w >> 1, h >> 1); this.volRT2.setSize(w >> 1, h >> 1); this.aoRT.setSize(w >> 1, h >> 1); this.aoRT2.setSize(w >> 1, h >> 1); this.ao.uniforms.uPx.value.set(1 / w, 1 / h);
    let mw = w, mh = h; for (let i = 0; i < 6; i++) { mw = Math.max(1, mw >> 1); mh = Math.max(1, mh >> 1); this.mips[i].setSize(mw, mh); if (i < 5) this.ups[i].setSize(mw, mh); }
    DEPTH_U.uRes.value.set(w, h); this.final.uniforms.uAspect.value = w / h; this.pxU.value.set(1 / w, 1 / h);
  }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.quad.render(this.r); }
  render(scene, fxScene, camera, sky) {
    const r = this.r; this.frame++;
    r.info.reset();
    r.autoClear = true; r.setRenderTarget(this.sceneRT); r.render(scene, camera);
    const calls = r.info.render.calls, tris = r.info.render.triangles;
    r.autoClear = false;
    this.common.uInvVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
    this.common.uCam.value.setFromMatrixPosition(camera.matrixWorld);
    DEPTH_U.uNF.value.set(camera.near, camera.far);
    const cu = this.comp.uniforms;
    const sm = sky.sun.shadow.map;
    const raysOn = this.rays && this.hdr && sm && sm.depthTexture && cu.uRay.value > 0.01;
    cu.uRayOn.value = raysOn ? 1 : 0;
    if (raysOn) {
      const vu = this.vol.uniforms; vu.tShadow.value = sm.depthTexture; vu.uShadowM.value.copy(sky.sun.shadow.matrix); vu.uHasShadow.value = this.noShadow ? 0 : 1; vu.uFrame.value = this.frame % 16;
      this.pass(this.vol, this.volRT);
      this.blur.uniforms.tSrc.value = this.volRT.texture; this.blur.uniforms.uDir.value.set(1.5 / this.volRT.width, 0); this.pass(this.blur, this.volRT2);
      this.blur.uniforms.tSrc.value = this.volRT2.texture; this.blur.uniforms.uDir.value.set(0, 1.5 / this.volRT.height); this.pass(this.blur, this.volRT);
    }
    cu.uAO.value = this.aoOn && this.hdr ? 0.65 : 0;
    if (this.aoOn && this.hdr) {
      this.ao.uniforms.uProj.value.copy(camera.projectionMatrix); this.ao.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
      this.pass(this.ao, this.aoRT);
      this.blur.uniforms.tSrc.value = this.aoRT.texture; this.blur.uniforms.uDir.value.set(1.2 / this.aoRT.width, 0); this.pass(this.blur, this.aoRT2);
      this.blur.uniforms.tSrc.value = this.aoRT2.texture; this.blur.uniforms.uDir.value.set(0, 1.2 / this.aoRT.height); this.pass(this.blur, this.aoRT);
    }
    this.pass(this.lite ? this.compLite : this.comp, this.compRT);
    if (fxScene) { r.shadowMap.autoUpdate = false; r.setRenderTarget(this.compRT); r.render(fxScene, camera); r.shadowMap.autoUpdate = true; }
    let src = this.compRT; const nb = this.bloomLevels, b0 = this.bloomLite ? 1 : 0; // lite bloom starts at quarter resolution
    for (let i = b0; i < nb + b0; i++) { const u = this.down.uniforms; u.tSrc.value = src.texture; u.uPx.value.set((i === b0 && b0 ? 2 : 1) / src.width, (i === b0 && b0 ? 2 : 1) / src.height); u.uFirst.value = i === b0 ? 1 : 0; this.pass(this.down, this.mips[i]); src = this.mips[i]; }
    for (let i = nb + b0 - 2; i >= b0; i--) { const u = this.up.uniforms; u.tSrc.value = src.texture; u.tBase.value = this.mips[i].texture; u.uPx.value.set(1 / src.width, 1 / src.height); this.pass(this.up, this.ups[i]); src = this.ups[i]; }
    const f = this.final.uniforms, x = this.fx;
    f.uExp.value = sky.exposure; f.uFade.value = x.fade || 0; f.uVig.value = x.vignette; f.uSat.value = x.sat; f.uFlash.value = x.flash; f.uAb.value = x.aberr; f.uShock.value = x.shock; f.uShockR.value = x.shockR; f.uRadial.value = x.radial; f.uDesat.value = x.desat; f.uImpact.value = x.impact; f.uTime.value = (this.frame % 60) * 0.1;
    if (x.distort > 0.001) {
      this.dU.uDistort.value = Math.min(1, x.distort); this.dU.uDT.value = U.uTime.value % 3600;
      this.pass(this.distortMat(), null);
    } else this.pass(this.fxaa ? this.finalA : this.final, null);
    r.autoClear = true;
    this.stats = { calls, tris, totalCalls: r.info.render.calls };
  }
}
