// node tools/preview.mjs out.png animRegex file1 file2 ...
import fs from 'node:fs';
import { withBrowser } from './harness.mjs';
const [out, anim, ...files] = process.argv.slice(2);
const html = `<html><body style="margin:0;background:#333;color:#fff;font:12px sans-serif"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
const files=${JSON.stringify(files)}; const re=new RegExp(${JSON.stringify(anim)},'i');
const S=300, cols=6; const rows=Math.ceil(files.length/cols);
const c=document.createElement('canvas'); c.width=S*cols; c.height=S*rows; document.body.appendChild(c); const g=c.getContext('2d');
const r=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}); r.setSize(S,S); r.setClearColor(0x556070);
const L=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
window.info=[];
for(let i=0;i<files.length;i++){
  const gl=await L.loadAsync('/'+files[i]); const sc=new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xffffff,0x666666,2)); const d=new THREE.DirectionalLight(0xffffff,2); d.position.set(2,4,3); sc.add(d); sc.add(gl.scene);
  const clip=gl.animations.find(a=>re.test(a.name))||gl.animations[0];
  if(clip){const m=new THREE.AnimationMixer(gl.scene); m.clipAction(clip).play(); m.update(clip.duration*0.4);}
  gl.scene.updateMatrixWorld(true);
  const b=new THREE.Box3().setFromObject(gl.scene,true); const s=b.getSize(new THREE.Vector3()), ctr=b.getCenter(new THREE.Vector3());
  const R=Math.max(s.x,s.y,s.z); const cam=new THREE.PerspectiveCamera(35,1,R/100,R*20);
  cam.position.copy(ctr).add(new THREE.Vector3(0.8,0.35,1.6).multiplyScalar(R)); cam.lookAt(ctr);
  r.render(sc,cam); const x=(i%cols)*S,y=Math.floor(i/cols)*S; g.drawImage(r.domElement,x,y);
  g.fillStyle='#fff'; g.fillText(files[i].split('/').slice(-2).join('/'),x+4,y+14); g.fillText(s.toArray().map(v=>v.toFixed(2)).join('x')+' '+(clip?clip.name:''),x+4,y+S-6);
  window.info.push([files[i],b.min.toArray().map(v=>+v.toFixed(2)),b.max.toArray().map(v=>+v.toFixed(2))]);
}
window.done=c.toDataURL();
</script></body></html>`;
fs.writeFileSync('work/preview.html', html);
await withBrowser(async ({ page, url }) => {
  await page.goto(url + '/work/preview.html');
  await page.waitForFunction('window.done', null, { timeout: 180000 });
  const d = await page.evaluate('window.done');
  fs.writeFileSync(out, Buffer.from(d.split(',')[1], 'base64'));
  for (const i of await page.evaluate('window.info')) console.log(JSON.stringify(i));
});
