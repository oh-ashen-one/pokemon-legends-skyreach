import * as THREE from 'three';
import { U } from './util.js';
import { TERRAIN_GLSL, L, HALF, heights, N, CELL } from './terrain.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SKY_GLSL } from './sky.js';

export class Water {
  constructor(scene, sky) {
    this.sky = sky;
    const ex = sky.renderer.extensions; this.rt = new THREE.WebGLRenderTarget(800, 450, { type: ex.has('EXT_color_buffer_float') || ex.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType });
    this.cam = new THREE.PerspectiveCamera();
    this.texM = new THREE.Matrix4();
    this.ripples = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)); this.ri = 0;
    this.reflect = true; this.half = false; this.hideInReflection = [];
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: true,
      uniforms: { ...sky.u, uHeight: U.uHeight, uSplat: U.uSplat, uBiomeA: U.uBiomeA, uBiomeB: U.uBiomeB, uNight: U.uNight, tRefl: { value: this.rt.texture }, uReflM: { value: this.texM }, uUseRefl: { value: 1 }, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uAmbCol: U.uAmbCol, uRip: { value: this.ripples }, uRain: { value: 0 } },
      vertexShader: `varying vec3 vW; varying vec4 vR; uniform mat4 uReflM;
        void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vR = uReflM * w; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vW; varying vec4 vR; uniform sampler2D tRefl; uniform float uUseRefl, uRain; uniform vec3 uSunDir, uSunCol, uAmbCol; uniform vec4 uRip[8]; uniform float uNight;
        ${TERRAIN_GLSL} ${SKY_GLSL}
        float hgt(vec2 p){ vec2 q = mat2(0.8,0.6,-0.6,0.8)*p; return textureLod(tNoise, p*0.02 + vec2(uT*0.006, uT*0.004), 1.0).r + textureLod(tNoise, q*0.05 - vec2(uT*0.01, -uT*0.006), 1.0).g*0.5 + sin(q.x*1.3+uT*1.2+sin(q.y*0.7))*0.03 + sin(p.y*2.1-uT*1.5+p.x*0.8)*0.02; }
        void main(){
          float outside = smoothstep(${(HALF - 60).toFixed(1)}, ${HALF.toFixed(1)}, max(abs(vW.x), abs(vW.z)));
          vec2 tuv = tUv(vW.xz);
          float th = mix(texture2D(uHeight, tuv).r, -20.0, outside); float depth = -th;
          if (depth < -0.3) discard;
          float swamp = texture2D(uBiomeA, tuv).b * (1.0 - outside); float sea = max(texture2D(uBiomeB, tuv).r, outside);
          vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
          float e = 0.5; float h0 = hgt(vW.xz);
          vec2 g = vec2(hgt(vW.xz+vec2(e,0.)) - h0, hgt(vW.xz+vec2(0.,e)) - h0) / e;
          float amp = mix(0.7, 0.25, smoothstep(10.0, 250.0, dist)) * (1.0 + uRain) * mix(1.0, 0.35, swamp) * mix(1.0, 1.5, sea);
          float swell = sin(vW.z * 0.22 + uT * 1.3 + sin(vW.x * 0.05) * 2.0) * 0.5 + sin(vW.z * 0.13 + vW.x * 0.09 + uT * 0.9) * 0.5;
          g += vec2(0.03, 0.12) * swell * sea * smoothstep(900.0, 100.0, dist);
          vec3 N = normalize(vec3(-g.x*amp, 1.0, -g.y*amp));
          float rip = 0.0;
          for (int i=0;i<8;i++){ vec4 r = uRip[i]; float age = uT - r.z; if (age < 3.0 && age >= 0.0) { vec2 dv = vW.xz - r.xy; float d = length(dv); float w = sin((d - age*4.0)*5.0) * exp(-abs(d-age*4.0)*1.5) * (1.0-age/3.0) * r.w; N.xz += dv/max(d,0.01)*w*0.5; rip += max(w,0.0); } }
          if (uRain > 0.05) { vec2 c = floor(vW.xz*1.5); vec2 f = fract(vW.xz*1.5)-0.5; float rr = fract(sin(dot(c,vec2(12.9,78.2)))*437.5); float t = fract(uT*1.3+rr); rip += smoothstep(0.06,0.0,abs(length(f)-t*0.45))*(1.0-t)*uRain*0.6*smoothstep(60.0,10.0,dist); }
          N = normalize(N);
          float fres = 0.02 + 0.98 * pow(max(1.0 - max(dot(N,V),0.0), 1e-4), 5.0);
          fres = clamp(fres*0.85 + 0.06, 0.0, 0.85);
          vec3 R = reflect(-V, N); R.y = abs(R.y);
          vec3 refl;
          if (uUseRefl > 0.5) { vec2 uv = vR.xy / vR.w + N.xz * 0.035 * clamp(depth*0.5,0.2,1.0); refl = texture2D(tRefl, clamp(uv, 0.001, 0.999)).rgb; refl = refl*0.5 + texture2D(tRefl, clamp(uv+vec2(0.0,0.006),0.001,0.999)).rgb*0.25 + texture2D(tRefl, clamp(uv-vec2(0.0,0.006),0.001,0.999)).rgb*0.25; refl *= vec3(0.88,0.95,0.98); }
          else refl = skyFull(R, false);
          vec3 light = uAmbCol * 1.6 + uSunCol * 0.9;
          vec3 shallow = mix(vec3(0.12, 0.42, 0.37), vec3(0.11, 0.55, 0.50), sea) * light, deep = mix(vec3(0.03, 0.17, 0.25), vec3(0.025, 0.135, 0.28), sea) * light;
          vec3 body = mix(shallow, deep, smoothstep(0.0, mix(9.0, 13.0, sea), depth));
          float scum = 0.0;
          if (swamp > 0.01) { scum = smoothstep(0.5, 0.68, texture2D(tNoise, vW.xz * 0.035).r * 0.7 + texture2D(tNoise, vW.xz * 0.3).g * 0.35) * swamp;
            body = mix(body, mix(vec3(0.07, 0.08, 0.035), vec3(0.13, 0.20, 0.04), scum) * light, swamp); fres *= 1.0 - swamp * 0.35 - scum * 0.6; }
          vec3 col = mix(body, refl, fres);
          float sp = max(dot(R, uSunDir), 0.0);
          col += uSunCol * (pow(max(sp,1e-4), 900.0) * 60.0 + pow(max(sp,1e-4), 90.0) * 1.2);
          // foam
          float fn = texture2D(tNoise, vW.xz*0.25 + uT*0.02).a;
          float shore = smoothstep(0.35, 0.0, depth + (fn-0.5)*0.4);
          float bands = smoothstep(0.75, 1.0, sin(depth*9.0 - uT*1.6 + fn*4.0)) * smoothstep(1.0, 0.2, depth) * 0.6;
          float surf = smoothstep(0.7, 1.0, sin(depth * 4.5 + uT * 1.4 + fn * 3.0 + texture2D(tNoise, vW.xz * 0.02).r * 6.0)) * smoothstep(3.2, 0.4, depth) * sea;
          float caps = smoothstep(0.72, 0.9, texture2D(tNoise, vW.xz * vec2(0.02, 0.05) + uT * 0.004).g) * sea * (0.05 + uRain * 0.4);
          float lap = mix(0.55, 1.0, sea);
          float foam = clamp((shore*0.8 + bands*0.5) * lap * (1.0 - swamp * 0.85) + surf * 0.8 + caps + rip*0.5, 0.0, 1.0);
          col = mix(col, light*1.3, foam*0.7);
          float a = mix(0.25, 0.93, smoothstep(0.0, 6.0, depth));
          a = max(a, fres); a = max(a, foam*0.8); a = mix(a, 0.86 + scum * 0.12, swamp); a = max(a, outside);
          a *= smoothstep(-0.05, 0.25, depth);
          gl_FragColor = vec4(col, a);
        }`,
    });
    // One surface covering every wet tile, plus the open ocean beyond the southern edge.
    const quads = []; const T = 32, ts = T * CELL; const q = (x0, z0, x1, z1) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2); quads.push(g); };
    this.tiles = [];
    for (let tj = 0; tj < N; tj += T) for (let ti = 0; ti < N; ti += T) {
      let wet = 0; for (let j = tj; j <= tj + T; j += 2) for (let i = ti; i <= ti + T; i += 2) if (heights[j * (N + 1) + i] < 0.3) wet++;
      if (!wet) continue; const x0 = ti * CELL - HALF, z0 = tj * CELL - HALF; q(x0, z0, x0 + ts, z0 + ts);
      if (wet > 20) this.tiles.push(new THREE.Sphere(new THREE.Vector3(x0 + ts / 2, 0, z0 + ts / 2), ts * 0.7));
    }
    q(-6000, HALF, 6000, 6000); q(HALF, 300, 6000, HALF); q(-6000, 300, -HALF, HALF);
    this.mesh = new THREE.Mesh(mergeGeometries(quads), this.mat); this.mesh.renderOrder = 5; this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  setDetail(D) {
    if (D && !this.liteMat) {
      const M = this.fullMat = this.mat; this.liteMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: true, uniforms: M.uniforms, vertexShader: M.vertexShader });
      this.liteMat.fragmentShader = M.fragmentShader.replace(/float e = 0\.5; float h0 = hgt\(vW\.xz\);\s*vec2 g = [^;]*;/, `vec2 q = mat2(0.8,0.6,-0.6,0.8)*vW.xz;
          vec2 g = (textureLod(tNoise, vW.xz*0.02 + vec2(uT*0.006, uT*0.004), 1.0).rg - 0.5) * 0.22 + (textureLod(tNoise, q*0.05 - vec2(uT*0.01, -uT*0.006), 1.0).gr - 0.5) * 0.2;
          g += vec2(cos(q.x*1.3+uT*1.2+sin(q.y*0.7)), cos(vW.z*2.1-uT*1.5+vW.x*0.8)) * 0.035;`)
        // stand-in for the planar reflection: a darker shoreline band under the sky
        .replace('else refl = skyFull(R, false);', `else { refl = skyFull(R, false) * vec3(0.85, 0.95, 1.0);
            float shoreK = (1.0 - sea) * (1.0 - outside);
            float land = smoothstep(0.6, 0.15, R.y + (textureLod(tNoise, R.xz * 0.6, 1.0).r - 0.5) * 0.35) * shoreK;
            refl = mix(refl, (uAmbCol * 0.45 + uSunCol * 0.1) * vec3(0.5, 0.75, 0.65), land * 0.7); }`);
    }
    if (this.liteMat) this.mesh.material = D ? this.liteMat : this.fullMat;
  }
  ripple(x, z, s = 1) { this.ripples[this.ri++ % 8].set(x, z, U.uTime.value, s); }
  update(renderer, scene, camera) {
    this.mat.uniforms.uRain.value = this.sky.w.rain;
    _fr.setFromProjectionMatrix(_pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let ld = 1e9; for (const t of this.tiles) { const d = Math.max(0, Math.hypot(camera.position.x - t.center.x, camera.position.z - t.center.z) - 60); if (d < ld && d < 450 && _fr.intersectsSphere(t)) ld = d; }
    const near = ld < 450 && camera.position.y > 0.2; this.half = ld > 60 || !!this.reduced;
    const on = this.reflect && near;
    if (on && this.half && (this.fc = (this.fc || 0) + 1) % 2 === 0 && this.mat.uniforms.uUseRefl.value && this.lastP && this.lastP.distanceToSquared(camera.position) < 1) return;
    (this.lastP ||= new THREE.Vector3()).copy(camera.position);
    this.mat.uniforms.uUseRefl.value = on ? 1 : 0;
    if (!on) return;
    const c = this.cam;
    _p.setFromMatrixPosition(camera.matrixWorld); _d.set(0, 0, -1).transformDirection(camera.matrixWorld); _u.set(0, 1, 0).transformDirection(camera.matrixWorld);
    c.position.set(_p.x, -_p.y, _p.z); _d.y *= -1; _u.y *= -1; c.up.copy(_u); c.lookAt(_t.copy(c.position).add(_d));
    c.near = camera.near; c.far = camera.far; c.updateMatrixWorld();
    c.projectionMatrix.copy(camera.projectionMatrix);
    this.texM.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // oblique clip
    _pl.set(_n, 0.3).applyMatrix4(c.matrixWorldInverse); _cl.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant);
    const e = c.projectionMatrix.elements;
    _q.set((Math.sign(_cl.x) + e[8]) / e[0], (Math.sign(_cl.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    _cl.multiplyScalar(2 / _cl.dot(_q)); e[2] = _cl.x; e[6] = _cl.y; e[10] = _cl.z + 1 - 0.003; e[14] = _cl.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.mesh.visible = false; for (const o of this.hideInReflection) { o.userData._v = o.visible; o.visible = false; }
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, c);
    renderer.shadowMap.autoUpdate = true;
    this.mesh.visible = true; for (const o of this.hideInReflection) o.visible = o.userData._v;
  }
}
const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sph = new THREE.Sphere(new THREE.Vector3(L.lake.x, 0, L.lake.z), 190);
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _u = new THREE.Vector3(), _t = new THREE.Vector3(), _pl = new THREE.Plane(), _n = new THREE.Vector3(0, 1, 0), _cl = new THREE.Vector4(), _q = new THREE.Vector4();
