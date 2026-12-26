// keeper.glb (raw bake) -> viewer file, game file with clips, and a one-draw crowd file.  node tools/package.mjs [viewer|game|crowd ...]
import * as THREE from 'three';import sharp from 'sharp';import fs from 'fs';
import {NodeIO,Document} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {weld,simplify,meshopt,textureCompress,prune,dedup,cloneDocument} from '@gltf-transform/functions';
import {MeshoptEncoder,MeshoptDecoder,MeshoptSimplifier} from 'meshoptimizer';
import {Rig,GAIT} from '../web/rig.js';
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready,MeshoptSimplifier.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const src=await io.read('web/keeper_raw.glb'),want=process.argv.slice(2),on=n=>!want.length||want.includes(n),K=1.6/3.9;
const tris=d=>d.getRoot().listMeshes().reduce((a,m)=>a+m.listPrimitives().reduce((b,p)=>b+p.getIndices().getCount()/3,0),0);
const size=f=>(fs.statSync(f).size/1e6).toFixed(2)+' MB';
function skeleton(d){const bones=d.getRoot().listSkins()[0].listJoints(),map=new Map(bones.map(n=>{const b=new THREE.Bone();b.name=n.getName();b.position.fromArray(n.getTranslation());return [n,b]}));
 for(const [n,b] of map)for(const c of n.listChildren())if(map.has(c))b.add(map.get(c));const root=new THREE.Group();root.add(map.get(bones[0]));return {root,map}}
export function clip(d,name,motion,len,crossfade,fps=30){const {root,map}=skeleton(d),r=new Rig(root,K);r.blink=1e9;const N=Math.round(len*fps),X=Math.round(crossfade*fps),pose=t=>{r.blink=1e9;r.update(motion,t,1/60,true);root.updateMatrixWorld(true);return [...map.values()].map(b=>b.quaternion.clone()).concat(map.values().next().value.position.clone())};
 const F=[];for(let i=0;i<N;i++){const p=pose(len+i/fps);if(i>=N-X){const q=pose(i/fps),k=(i-(N-X))/X,s=k*k*(3-2*k);p.forEach((v,j)=>v.isQuaternion?v.slerp(q[j],s):v.lerp(q[j],s))}F.push(p)}F.push(F[0]);
 const buf=d.getRoot().listBuffers()[0],an=d.createAnimation(name),tm=d.createAccessor().setType('SCALAR').setArray(Float32Array.from(F,(_,i)=>i/fps)).setBuffer(buf);let j=0;
 const track=(node,path,arr,ty)=>{const s=d.createAnimationSampler().setInput(tm).setOutput(d.createAccessor().setType(ty).setArray(arr).setBuffer(buf)).setInterpolation('LINEAR');an.addSampler(s).addChannel(d.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(s))};
 for(const n of map.keys()){const a=new Float32Array(F.length*4);let mv=0;F.forEach((f,i)=>{const q=f[j];if(i&&q.dot(F[i-1][j])<0)q.set(-q.x,-q.y,-q.z,-q.w);q.toArray(a,i*4);mv=Math.max(mv,1-Math.abs(q.dot(F[0][j])),1-Math.abs(q.w))});if(mv>1e-7)track(n,'rotation',a,'VEC4');j++}
 const h=map.keys().next().value,a=new Float32Array(F.length*3);F.forEach((f,i)=>f[j].toArray(a,i*3));track(h,'translation',a,'VEC3')}
// ground speed: how fast the planted foot slides back under the body, in metres a second
export function speed(d,motion){const {root,map}=skeleton(d),r=new Rig(root,K),by={};for(const b of map.values())by[b.name]=b;const dt=1/240,v=new THREE.Vector3(),T=2*Math.PI/GAIT[motion];let s=0,n=0,low=9,H=[];
 for(const k of ['footL','footR']){let pz=null;for(let t=0;t<T;t+=dt){r.update(motion,t,dt,true);root.updateMatrixWorld(true);by[k].getWorldPosition(v);if(pz!=null)H.push([v.y,(pz-v.z)/dt]);pz=v.z}}
 H.sort((a,b)=>a[0]-b[0]);const m=H.filter(h=>h[1]>0).slice(0,Math.round(H.length*.25));return m.reduce((a,h)=>a+h[1],0)/m.length}
const sp={walk:speed(src,'Walk'),run:speed(src,'Run')};console.log('speeds m/s',sp);
if(on('viewer')){const d=cloneDocument(src);await d.transform(textureCompress({encoder:sharp,targetFormat:'webp',quality:88}),dedup(),prune(),meshopt({encoder:MeshoptEncoder,level:'medium'}));await io.write('web/keeper.glb',d);console.log('viewer',tris(d),size('web/keeper.glb'))}
if(on('game')){const d=cloneDocument(src);clip(d,'idle','Idle',8,1.5);clip(d,'walk','Walk',2*2*Math.PI/GAIT.Walk,2*Math.PI/GAIT.Walk);clip(d,'run','Run',2*2*Math.PI/GAIT.Run,2*Math.PI/GAIT.Run);clip(d,'wave','Wave',3,.6);clip(d,'hold_egg','Egg',8,1.5);
 for(const m of d.getRoot().listMeshes()){}
 await d.transform(weld(),simplify({simplifier:MeshoptSimplifier,ratio:.21,error:.004}),textureCompress({encoder:sharp,targetFormat:'webp',quality:84,resize:[1024,1024]}),dedup(),prune({keepLeaves:true}),meshopt({encoder:MeshoptEncoder,level:'medium'}));
 fs.mkdirSync('dist/assets',{recursive:true});await io.write('dist/assets/hero.glb',d);console.log('game',tris(d),size('dist/assets/hero.glb'),d.getRoot().listMeshes().map(m=>m.getName()+':'+m.listPrimitives()[0].getIndices().getCount()/3).join(' '))}
if(on('crowd')){ // far version: every slot but the egg in one mesh with one colour atlas
 const names=src.getRoot().listMeshes().map(m=>m.getName()).filter(n=>n!=='Egg'),T=512,P=[],Nn=[],U=[],J=[],W=[],I=[],tiles=[];let o=0;
 for(const [i,n] of names.entries()){const pr=src.getRoot().listMeshes().find(m=>m.getName()===n).listPrimitives()[0],g=k=>pr.getAttribute(k).getArray(),c=pr.getAttribute('POSITION').getCount(),tx=i%4,ty=i>>2;P.push(...g('POSITION'));Nn.push(...g('NORMAL'));J.push(...g('JOINTS_0'));W.push(...g('WEIGHTS_0'));const u=g('TEXCOORD_0');for(let k=0;k<c;k++)U.push((tx+Math.min(1,Math.max(0,u[k*2])))/4,(ty+Math.min(1,Math.max(0,u[k*2+1])))/2);for(const x of pr.getIndices().getArray())I.push(x+o);o+=c;
  tiles.push({input:await sharp(Buffer.from(pr.getMaterial().getBaseColorTexture().getImage())).resize(T,T).toBuffer(),left:tx*T,top:ty*T})}
 const atlas=await sharp({create:{width:4*T,height:2*T,channels:3,background:'#443322'}}).composite(tiles).webp({quality:82}).toBuffer();
 const d=cloneDocument(src),R=d.getRoot(),skin=R.listSkins()[0],buf=R.listBuffers()[0];for(const n of R.listNodes())if(n.getMesh())n.dispose();for(const m of R.listMeshes())m.dispose();
 const A=(a,t)=>d.createAccessor().setType(t).setArray(a).setBuffer(buf),mat=d.createMaterial('Crowd').setRoughnessFactor(.85).setMetallicFactor(0).setDoubleSided(true).setBaseColorTexture(d.createTexture('atlas').setImage(atlas).setMimeType('image/webp'));
 const p=d.createPrimitive().setAttribute('POSITION',A(Float32Array.from(P),'VEC3')).setAttribute('NORMAL',A(Float32Array.from(Nn),'VEC3')).setAttribute('TEXCOORD_0',A(Float32Array.from(U),'VEC2')).setAttribute('JOINTS_0',A(Uint8Array.from(J),'VEC4')).setAttribute('WEIGHTS_0',A(Float32Array.from(W),'VEC4')).setIndices(A(Uint32Array.from(I),'SCALAR')).setMaterial(mat);
 R.listScenes()[0].addChild(d.createNode('Crowd').setMesh(d.createMesh('Crowd').addPrimitive(p)).setSkin(skin));
 // sloppy simplification ignores texture seams, so keep the seam-aware pass and only push its error budget
 await d.transform(prune({keepLeaves:true}),weld(),simplify({simplifier:MeshoptSimplifier,ratio:.05,error:.03}),dedup(),meshopt({encoder:MeshoptEncoder,level:'medium'}));await io.write('web/keeper_crowd.glb',d);fs.mkdirSync('dist/assets',{recursive:true});fs.copyFileSync('web/keeper_crowd.glb','dist/assets/hero_far.glb');console.log('crowd',tris(d),size('web/keeper_crowd.glb'))}
