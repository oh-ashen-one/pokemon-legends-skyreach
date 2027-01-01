// node tools/animstrip.mjs file.glb out.png [regex]
import fs from 'node:fs';
import { withBrowser, waitReady } from './harness.mjs';
const [file, out, re = '.', r0 = 0, r1 = 0] = process.argv.slice(2);
fs.writeFileSync('work/strip.html', `<html><body><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three'; import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'; import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
const gl=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/${file}');
const clips=gl.animations.filter(a=>new RegExp(${JSON.stringify(re)},'i').test(a.name)); const N=10,S=130;
const c=document.createElement('canvas');c.width=S*N;c.height=S*clips.length;const g=c.getContext('2d');
const r=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(S,S);r.setClearColor(0x667080);
const sc=new THREE.Scene();sc.add(new THREE.HemisphereLight(0xffffff,0x888888,2.5));const d=new THREE.DirectionalLight(0xffffff,2);d.position.set(2,4,3);sc.add(d,gl.scene);
const cam=new THREE.PerspectiveCamera(30,1,0.1,50);cam.position.set(4.2,1.3,1.8);cam.lookAt(0,0.85,0);
const mixer=new THREE.AnimationMixer(gl.scene);const hand=gl.scene.getObjectByName('RightHand'),lh=gl.scene.getObjectByName('LeftHand'),hips=gl.scene.getObjectByName('Hips');
window.info=[];
clips.forEach((clip,row)=>{const act=mixer.clipAction(clip);act.play();let prev=null,best=0,bt=0,bh='';const h0=new THREE.Vector3();let pl=null;
 for(let i=0;i<=120;i++){const t=clip.duration*0.999*i/120;mixer.setTime(t);gl.scene.updateMatrixWorld(true);const p=hand.getWorldPosition(new THREE.Vector3()),q=lh.getWorldPosition(new THREE.Vector3());if(i==0)hips.getWorldPosition(h0);
  if(prev){const v=p.distanceTo(prev)*120/clip.duration;if(v>best){best=v;bt=t;bh='R'+p.toArray().map(x=>x.toFixed(2));}const w=0;if(w>best){best=w;bt=t;bh='L'+q.toArray().map(x=>x.toFixed(2));}}prev=p;pl=q;}
 if(${r1}){let o='';for(let t=${r0};t<=${r1};t+=0.05){mixer.setTime(t);gl.scene.updateMatrixWorld(true);const p=hand.getWorldPosition(new THREE.Vector3());o+=t.toFixed(2)+':'+p.toArray().map(x=>x.toFixed(2)).join(',')+'  ';}window.info.push(o);}
 const h1=hips.getWorldPosition(new THREE.Vector3());
 window.info.push(clip.name+' dur='+clip.duration.toFixed(2)+' peakFwd@'+bt.toFixed(2)+' v='+best.toFixed(1)+' '+bh+' hips '+h0.toArray().map(x=>x.toFixed(2))+' -> '+h1.toArray().map(x=>x.toFixed(2)));
 for(let i=0;i<N;i++){const tt=${r1}?${r0}+(${r1}-${r0})*i/N:clip.duration*i/N;mixer.setTime(tt);r.render(sc,cam);g.drawImage(r.domElement,i*S,row*S);g.fillStyle='#fff';g.fillText(tt.toFixed(2),i*S+3,row*S+S-4);}
 g.fillText(clip.name,3,row*S+12);act.stop();});
window.done=c.toDataURL();window.ready=true;</script></body></html>`);
await withBrowser(async ({ page, url, errors }) => {
  await page.goto(url + '/work/strip.html'); await waitReady(page, errors);
  fs.writeFileSync(out, Buffer.from((await page.evaluate('window.done')).split(',')[1], 'base64'));
  console.log((await page.evaluate('window.info')).join('\n'));
});
