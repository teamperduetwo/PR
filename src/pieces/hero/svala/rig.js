import * as THREE from 'three';
const E=new THREE.Euler(),Q=new THREE.Quaternion(),Q2=new THREE.Quaternion(),M=new THREE.Matrix4(),V=new THREE.Vector3();
const sm=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
export const GAIT={Walk:5.6,Run:9.6}; // radians of stride a second
export const BLANK=()=>({hips:[0,0,0],spine:[0,0,0],chest:[0,0,0],neck:[0,0,0],head:[0,0,0],uarmL:[0,0,0],uarmR:[0,0,0],farmL:[0,0,0],farmR:[0,0,0],handL:[0,0,0],handR:[0,0,0],
 thighL:[0,0,0],thighR:[0,0,0],shinL:[0,0,0],shinR:[0,0,0],footL:[0,0,0],footR:[0,0,0],cape1:[0,0,0],cape2:[0,0,0],cape3:[0,0,0],rootY:0,rootX:0,brow:0,lid:0,egg:0});
// Angles in radians about world-aligned axes. x: + tips forward/down for the trunk, - swings a limb forward. z: arms in and out.
export const MOTIONS={
 Idle(p,t){const b=Math.sin(t*1.7),s=Math.sin(t*.55);
  p.hips=[0,-.10,.035+s*.012];p.rootX=.035+s*.012;p.spine=[.02+b*.008,.04,-.03];p.chest=[-.03-b*.018,.05,-.025];p.neck=[.02,.02,.02];p.head=[.0,.05,.05];
  p.uarmL=[.08+b*.012,0,-.60];p.farmL=[-.26,.10,.04];p.handL=[-.05,0,.05];p.uarmR=[-.02+b*.012,0,.58];p.farmR=[-.30,-.1,-.05];p.handR=[-.08,0,-.05];
  p.thighL=[-.05,.16,.03];p.shinL=[.07,0,0];p.footL=[-.02,.06,-.05];p.thighR=[.05,-.13,-.075];p.shinR=[.03,0,0];p.footR=[-.08,-.03,.02];p.rootY=-.008},
 Walk(p,t){gait(p,t*GAIT.Walk,.42,.72,.030,.25,.04)},
 Run(p,t){gait(p,t*GAIT.Run,.86,1.45,.085,1.15,.20)},
 Wave(p,t){MOTIONS.Idle(p,t);const w=Math.sin(t*8.5);
  p.uarmR=[-.25,.0,-.55+w*.03];p.farmR=[-.35,.10,-1.35+w*.20];p.handR=[-.1,-1.25,w*.16];p.chest=[-.05,.02,.07];p.head=[-.03,-.03,-.10];p.brow=.7;p.spine=[0,0,.05]},
 Egg(p,t){MOTIONS.Idle(p,t);const b=Math.sin(t*1.7);p.egg=1;p.uarmL=[-.22+b*.015,0,-.56];p.farmL=[-1.35,-.30,.05];p.head=[.13,.16,.03];p.neck=[.05,.10,0];p.brow=.45;p.uarmR=[-.10,0,.58];p.farmR=[-.50,.12,0]}
};
function gait(p,f,A,K,bob,arm,lean){const s=Math.sin(f),c=Math.cos(f);
 for(const [k,sg] of [['L',1],['R',-1]]){const a=s*sg,b=c*sg;p['thigh'+k]=[-a*A-.08-lean*.4,0,sg*.02];p['shin'+k]=[K*Math.pow(Math.max(0,.5+.5*Math.sin(f*1+(sg>0?0:Math.PI)+1.25+Math.PI*.0)),1.6)*.9+.06,0,0];
  p['foot'+k]=[-.18*Math.max(0,a)+.45*Math.max(0,-a)*Math.max(0,b)*1.2-.02,0,0];
  p['uarm'+k]=[a*A*.85+lean*.4,0,-sg*(.60-arm*.06)];p['farm'+k]=[-.30-arm*.95-Math.max(0,-a)*.35,0,sg*.10]}
 p.hips=[lean*.4,-s*.10,c*.03];p.spine=[lean*.35,s*.05,0];p.chest=[lean*.35,s*.15,0];p.neck=[-lean*.3,-s*.05,0];p.head=[-lean*.45,-s*.05,0];p.rootY=-bob*.9+Math.abs(c)*bob*1.7-A*.055;p.cape=lean}
export class Rig{
 constructor(root,unit=1){this.unit=unit;this.b={};root.traverse(o=>{if(o.isBone)this.b[o.name]=o});
  this.rest=this.b.hips.position.clone();this.browY={L:this.b.browL.position.y,R:this.b.browR.position.y};this.cur=BLANK();this.look=new THREE.Vector2();this.lk=new THREE.Vector2();this.blink=2.2;this.root=root;
  // glove frame at rest, used to hold the egg level whatever the arm does
  const e=[.798,2.475,-.065],w=[1.112,2.055,-.005],y=new THREE.Vector3(...w).sub(new THREE.Vector3(...e)).normalize(),x=new THREE.Vector3(0,0,1).addScaledVector(y,-y.z).normalize(),z=new THREE.Vector3().crossVectors(x,y);if(z.x>0)z.negate();
  this.hy=y;this.hz=z;this.inv=new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(new THREE.Vector3().crossVectors(y,z),y,z)).invert()}
 update(name,t,dt,snap){const p=BLANK();MOTIONS[name](p,t);const k=snap?1:1-Math.exp(-dt*9),c=this.cur,b=this.b;
  for(const n in p){if(Array.isArray(p[n]))for(let i=0;i<3;i++)c[n][i]+=(p[n][i]-c[n][i])*k;else c[n]=(c[n]??0)+(p[n]-(c[n]??0))*k}
  for(const n in c)if(b[n]&&Array.isArray(c[n]))b[n].quaternion.setFromEuler(E.set(...c[n],'ZYX'));
  b.hips.position.set(this.rest.x+c.rootX*this.unit,this.rest.y+c.rootY*this.unit,this.rest.z);
  // gaze: eyes lead, head follows
  this.lk.lerp(this.look,snap?1:1-Math.exp(-dt*5));const lx=this.lk.x,ly=this.lk.y,dn=c.egg*.0;
  b.head.quaternion.multiply(Q.setFromEuler(E.set(-ly*.20,lx*.38,0)));
  for(const s of 'LR')b['eye'+s].quaternion.setFromEuler(E.set(-ly*.20+c.egg*.10,lx*.26+c.egg*.12,0));
  // cloth lag
  const run=c.cape??0,sway=Math.sin(t*1.3)*.03+Math.sin(t*2.9+1)*.015;
  const f=run>.1?10:2.1,am=.02+run*.35;
  for(let i=0;i<5;i++){const c0='cape'+'ABCDE'[i],o=(i-2)*.55,w=Math.sin(t*f*.5+o)*.02;
   b[c0+1].quaternion.setFromEuler(E.set(.03+sway*.4+run*.62-c.chest[0]*.6,0,sway*.3));
   b[c0+2].quaternion.setFromEuler(E.set(.02+sway*.7+run*.55+Math.sin(t*f-.8+o)*am*.6,0,sway*.4+w));
   b[c0+3].quaternion.setFromEuler(E.set(.03+sway+run*.35+Math.sin(t*f-1.7+o)*am*.8,0,sway*.4+w));
   b[c0+4].quaternion.setFromEuler(E.set(.03+sway+run*.15+Math.sin(t*f-2.6+o)*am,0,sway*.4+w))}
  for(const [k,n,g] of [['braid',3,.06],['knot',3,.05],['hairB',2,.03],['hairL',2,.025],['hairR',2,.025]])for(let i=1;i<=n;i++)
   b[k+i].quaternion.setFromEuler(E.set(Math.sin(t*(run>.1?f:1.7)-i*.8)*g*(.4+run*3)+run*(k==='braid'?-.25:.35),0,Math.sin(t*1.25-i*.7+n)*g*.6));
  // blink
  this.blink-=dt;let l=0;if(this.blink<.16)l=1-Math.abs(this.blink-.08)/.08;if(this.blink<0)this.blink=2+Math.random()*3.5;l=Math.max(l*1.05,.0+c.egg*.22);
  for(const s of 'LR'){b['lid'+s].quaternion.setFromEuler(E.set(Math.min(1,l)*1.152,0,0));b['brow'+s].position.y=this.browY[s]+(c.brow*.012-l*.003)*this.unit;b['brow'+s].rotation.set(0,0,(s==='L'?1:-1)*(.10-c.brow*.06))}
  if(c.egg>.01){this.root.updateWorldMatrix(true,true);const g=b.chest.getWorldQuaternion(Q2);
   const y=new THREE.Vector3(-.42,.06,.90).normalize(),z=new THREE.Vector3(-.10,1,0);z.addScaledVector(y,-z.dot(y)).normalize();
   const tgt=new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(new THREE.Vector3().crossVectors(y,z),y,z)).multiply(this.inv);
   const root=this.root.getWorldQuaternion(new THREE.Quaternion());tgt.premultiply(root);
   const pf=b.uarmL.getWorldQuaternion(new THREE.Quaternion()).invert();const f=pf.multiply(tgt.clone());
   b.farmL.quaternion.slerp(f,.8*c.egg);b.farmL.updateWorldMatrix(false,false);
   b.handL.quaternion.slerp(b.farmL.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(tgt),c.egg)}
 }}
