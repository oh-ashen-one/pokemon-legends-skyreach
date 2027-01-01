import * as THREE from 'three';
import { U, rng } from './util.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// GPU-animated ambient particles wrapped around the camera.
function field(n, box, vs, fs, add, extra = {}) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const r = rng(n); const s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = r();
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide,
    uniforms: { uTime: U.uTime, uWind: U.uWind, uA: { value: 1 }, uCol: { value: new THREE.Color(1, 1, 1) }, uSunCol: U.uSunCol, uAmbCol: U.uAmbCol, uSunDir: U.uSunDir, ...extra },
    vertexShader: `attribute vec4 seed; uniform float uTime, uA; uniform vec3 uWind, uSunDir; varying vec2 vUv; varying float vA; varying vec4 vS; const vec3 BOX = vec3(${box.map(v => v.toFixed(1)).join(',')});
      vec3 wrapP(vec3 p){ return cameraPosition + mod(p - cameraPosition + BOX*0.5, BOX) - BOX*0.5; }
      void main(){ vUv = position.xy*2.0; vS = seed; ${vs} }`,
    fragmentShader: `uniform vec3 uCol, uSunCol, uAmbCol; uniform float uA, uTime; varying vec2 vUv; varying float vA; varying vec4 vS; void main(){ ${fs} }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 8; mesh.userData.n = n; return mesh;
}
const edge = 'vec3 rel = abs(p - cameraPosition)/ (BOX*0.5); float edgeF = 1.0 - smoothstep(0.7, 1.0, max(rel.x, max(rel.y, rel.z)));';

export class Ambient {
  constructor(scene) {
    this.rain = field(12000, [40, 26, 40], `
      vec3 vel = vec3(uWind.x*3.0*uWind.z, -26.0, uWind.y*3.0*uWind.z);
      vec3 p = wrapP(seed.xyz*BOX + vel*uTime*(0.8+seed.w*0.4)); ${edge}
      vec4 mv = viewMatrix*vec4(p,1.0); vec3 vv = normalize((viewMatrix*vec4(vel,0.0)).xyz);
      mv.xyz += vv*position.y*0.8 + vec3(position.x*0.016,0,0); vA = edgeF*step(seed.w, uA*0.8)*smoothstep(1.5,6.0,-mv.z); gl_Position = projectionMatrix*mv;`,
      `gl_FragColor = vec4((uAmbCol*1.3+0.18)*(1.0-abs(vUv.x))*(1.0-abs(vUv.y)*0.7)*vA*0.45, 1.0);`, true);
    this.motes = field(500, [60, 16, 60], `
      vec3 p = seed.xyz*BOX + vec3(uWind.x, 0.1, uWind.y)*uTime*0.8 + sin(vec3(uTime*0.7, uTime*0.9, uTime*0.6)+seed.wxy*40.0)*0.8; p = wrapP(p); ${edge}
      vec4 mv = viewMatrix*vec4(p,1.0); mv.xy += position.xy*(0.05+seed.w*0.06); float tw = 0.5+0.5*sin(uTime*2.0+seed.w*90.0);
      vA = edgeF*tw*smoothstep(0.5,3.0,-mv.z); gl_Position = projectionMatrix*mv;`,
      `float d = max(1.0-length(vUv),0.0); gl_FragColor = vec4(uCol*d*d*vA*uA, 1.0);`, true);
    this.flies = field(260, [70, 10, 70], `
      vec3 p = seed.xyz*BOX + sin(vec3(uTime*0.31, uTime*0.47, uTime*0.37)*(0.6+seed.w)+seed.wxy*50.0)*2.5; p = wrapP(p); p.y = cameraPosition.y - 3.0 + seed.y*6.0 + sin(uTime+seed.w*30.0)*0.5; ${edge}
      vec4 mv = viewMatrix*vec4(p,1.0); mv.xy += position.xy*0.2; float tw = pow(max(0.5+0.5*sin(uTime*(1.0+seed.w*2.0)+seed.w*90.0),1e-3), 3.0);
      vA = edgeF*tw*smoothstep(1.5,5.0,-mv.z); gl_Position = projectionMatrix*mv;`,
      `float d = max(1.0-length(vUv),0.0); gl_FragColor = vec4(uCol*(d*d*d*d*5.0 + d*d*0.35)*vA*uA, 1.0);`, true);
    this.petals = field(90, [50, 20, 50], `
      vec3 p = seed.xyz*BOX + vec3(uWind.x*2.5, -0.9, uWind.y*2.5)*uTime*(0.6+seed.w*0.8)*uWind.z + sin(vec3(1.3,1.7,1.1)*uTime+seed.xyz*30.0)*0.7; p = wrapP(p); ${edge}
      float a = uTime*(1.5+seed.w*2.0)+seed.x*20.0; vec2 c = position.xy*vec2(0.09, 0.06*(0.3+abs(sin(a*1.3))));
      c = mat2(cos(a),sin(a),-sin(a),cos(a))*c; vec4 mv = viewMatrix*vec4(p,1.0); mv.xy += c; vA = edgeF*smoothstep(1.0,3.0,-mv.z); gl_Position = projectionMatrix*mv;`,
      `if (length(vUv)>1.0) discard; gl_FragColor = vec4(uCol*(uAmbCol*1.4+uSunCol*1.8)*(0.8+vS.w*0.4), vA*uA);`, false);
    this.snow = field(5000, [50, 30, 50], `
      vec3 p = wrapP(seed.xyz*BOX + vec3(uWind.x*1.5*uWind.z, -1.8, uWind.y*1.5*uWind.z)*uTime*(0.7+seed.w*0.6) + sin(vec3(1.1,0.7,1.3)*uTime+seed.xyz*40.0)*0.5); ${edge}
      vec4 mv = viewMatrix*vec4(p,1.0); mv.xy += position.xy*(0.05+seed.w*0.06); vA = edgeF*step(seed.w, uA)*smoothstep(0.8,3.0,-mv.z); gl_Position = projectionMatrix*mv;`,
      `float d = max(1.0-length(vUv),0.0); gl_FragColor = vec4(uAmbCol*1.6+uSunCol*1.2+0.1, smoothstep(0.0,0.6,d)*vA*0.85);`, false);
    this.embers = field(700, [60, 30, 60], `
      vec3 p = wrapP(seed.xyz*BOX + vec3(uWind.x*1.2, 1.6, uWind.y*1.2)*uTime*(0.5+seed.w) + sin(vec3(1.3,0.7,1.1)*uTime+seed.xyz*40.0)*1.0); ${edge}
      vec4 mv = viewMatrix*vec4(p,1.0); mv.xy += position.xy*(0.05+seed.w*0.07); vA = edgeF*(0.5+0.5*sin(uTime*5.0+seed.w*80.0))*smoothstep(1.0,4.0,-mv.z); gl_Position = projectionMatrix*mv;`,
      `float d = max(1.0-length(vUv),0.0); gl_FragColor = vec4(vec3(5.0,1.4,0.2)*d*d*vA*uA, 1.0);`, true);
    this.wisps = field(70, [90, 12, 90], `
      vec3 p = wrapP(seed.xyz*BOX + sin(vec3(0.13,0.2,0.17)*uTime+seed.wxy*50.0)*6.0); p.y = cameraPosition.y - 2.0 + seed.y*5.0 + sin(uTime*0.8+seed.w*30.0)*0.6; ${edge}
      vec4 mv = viewMatrix*vec4(p,1.0); mv.xy += position.xy*0.9; vA = edgeF*(0.6+0.4*sin(uTime*1.5+seed.w*60.0))*smoothstep(3.0,10.0,-mv.z); gl_Position = projectionMatrix*mv;`,
      `float d = max(1.0-length(vUv),0.0); gl_FragColor = vec4(uCol*(pow(d,6.0)*4.0 + d*d*0.4)*vA*uA, 1.0);`, true);
    this.dust = field(60, [80, 14, 80], `
      vec3 p = wrapP(seed.xyz*BOX + vec3(uWind.x, 0.0, uWind.y)*uTime*5.0*(0.6+seed.w)); p.y = cameraPosition.y - 3.0 + seed.y*6.0; ${edge}
      vec4 mv = viewMatrix*vec4(p,1.0); mv.xy += position.xy*vec2(14.0, 5.0); vA = edgeF*smoothstep(6.0,20.0,-mv.z); gl_Position = projectionMatrix*mv;`,
      `float d = max(1.0-length(vUv),0.0); gl_FragColor = vec4(uCol*(uAmbCol*1.4+uSunCol*1.2), d*d*0.16*vA*uA);`, false);
    // birds
    const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.3, 0, 0, -0.25, 0.7, 0, 0.05, 0.7, 0, 0.25, 0.7, 0, -0.1, 1.5, 0, -0.35, 0, 0, 0.3, 0.7, 0, 0.25, 0.7, 0, -0.1, 0, 0, -0.3, 0, 0, -0.1, -0.7, 0, 0.05, -0.7, 0, 0.25, -0.7, 0, -0.1, -1.5, 0, -0.35, 0, 0, 0.3, -0.7, 0, 0.25, -0.7, 0, -0.1], 3));
    const bg = new THREE.InstancedBufferGeometry(); bg.setAttribute('position', wing.attributes.position); const r = rng(5); const n = 40; const s = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const f = Math.floor(i / 10); s.set([f * 1.7, r(), r(), r()], i * 4); }
    bg.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4)); bg.instanceCount = n;
    this.birds = new THREE.Mesh(bg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uAmbCol: U.uAmbCol },
      vertexShader: `attribute vec4 seed; uniform float uTime; void main(){ float t = uTime*0.05 + seed.x; float R = 120.0 + seed.x*40.0;
        vec3 c = vec3(cos(seed.x*3.0)*200.0, 70.0+seed.x*8.0, sin(seed.x*2.0)*150.0+50.0);
        float a = t + seed.y*0.25; vec3 p = c + vec3(cos(a)*(R+seed.z*20.0), seed.w*10.0 + sin(uTime+seed.y*9.0), sin(a)*(R+seed.z*20.0));
        vec3 f = vec3(-sin(a),0.0,cos(a)); vec3 rt = vec3(cos(a),0.0,sin(a));
        vec3 l = position*0.8; l *= smoothstep(25.0, 50.0, distance(p, cameraPosition)); l.y += abs(l.x)*sin(uTime*9.0+seed.w*20.0)*0.6;
        gl_Position = projectionMatrix*viewMatrix*vec4(p + rt*l.x + vec3(0,l.y,0) + f*l.z, 1.0); }`,
      fragmentShader: `uniform vec3 uAmbCol; void main(){ gl_FragColor = vec4(uAmbCol*0.5+0.05, 1.0); }` }));
    this.birds.frustumCulled = false;
    scene.add(this.rain, this.motes, this.flies, this.petals, this.snow, this.embers, this.wisps, this.dust);
  }
  update(sky, forest, autumn, B = {}) {
    const dens = sky.particles ?? 1;
    if (dens !== (this.dens ?? 1)) { this.dens = dens; for (const m of [this.rain, this.motes, this.flies, this.petals, this.snow, this.embers, this.wisps, this.dust]) m.geometry.instanceCount = Math.ceil(m.userData.n * dens); }
    const n = U.uNight.value; const sn = B.snow || 0, vo = B.volcano || 0, sw = B.swamp || 0, ca = B.canyon || 0, co = B.coast || 0, gr = B.grave || 0; const rain = sky.w.rain * (1 - Math.min(1, sn + vo));
    const set = (m, a) => { m.material.uniforms.uA.value = a; m.visible = a > 0.02; return m.material.uniforms.uCol.value; };
    set(this.snow, sn * (0.35 + sky.w.rain * 0.65)); set(this.embers, vo);
    set(this.wisps, Math.max(gr * (0.5 + n * 0.5), sw * (0.25 + n * 0.75))).setRGB(...(gr > sw ? [0.6, 0.4, 1.4] : [0.4, 1.3, 0.8]));
    set(this.dust, Math.max(ca * 0.8, sw, gr, vo * 0.7, sn * 0.5) * (this.ground ?? 1)).setRGB(...(ca > 0.3 ? [0.8, 0.5, 0.3] : vo > 0.3 ? [0.12, 0.1, 0.1] : gr > 0.3 ? [0.5, 0.45, 0.7] : sw > 0.3 ? [0.5, 0.6, 0.45] : [0.9, 0.95, 1]));
    const odd = Math.min(1, sn + vo + ca + gr);
    this.rain.material.uniforms.uA.value = rain; this.rain.visible = rain > 0.02;
    this.motes.material.uniforms.uA.value = (1 - n) * (1 - rain) * 1.5 * (this.ground ?? 1) * (1 - odd * 0.7); this.motes.material.uniforms.uCol.value.copy(sky.sun.color);
    const fl = Math.max(n, sw * 0.6) * (1 - rain * 0.8) * (1 - Math.min(1, sn + vo + ca)); set(this.flies, fl).setRGB(...(gr > 0.5 ? [0.6, 0.5, 1.0] : [0.75, 1.0, 0.3]));
    const pa = this.petals.material.uniforms; pa.uA.value = (1 - rain) * 0.9 * (this.ground ?? 1) * (1 - Math.min(1, odd + co + sw)); pa.uCol.value.setRGB(...(autumn > 0.4 ? [0.9, 0.35, 0.05] : forest > 0.5 ? [0.25, 0.45, 0.08] : [1.0, 0.6, 0.72]));
    this.petals.visible = rain < 0.5; this.birds.visible = n < 0.5 && rain < 0.3 && vo < 0.5;
  }
}
