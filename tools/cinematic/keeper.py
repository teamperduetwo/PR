"""Sculpts the cloaked keeper stand-in. Faces +z; stands on y=0; 1.55 m tall."""
import numpy as np,json
from dragon import *
def sdf(p):
    x,y,z=p[...,0],p[...,1],p[...,2]; q=p.copy(); q[...,0]=np.abs(x); r=np.hypot(x,z); a=np.arctan2(x,z)
    # cape: bell with folds that deepen towards the hem, open at the front, blown a little to one side
    t=np.clip((1.12-y)/.95,0,1); wz=z+.14*t**2; wx=x-.12*t**2; r=np.hypot(wx,wz*1.1); a=np.arctan2(wx,wz)
    R=.13+.27*t**.8+ .030*t*np.sin(a*9+1.6*np.sin(y*3))+.014*t*np.sin(a*17+2)
    cape=np.maximum(np.maximum((r-R)*.8,y-1.13+.0*r),.20+.03*np.sin(a*5)-y); cape=np.maximum(cape,-(np.maximum((r-R+.045)*.8,y-1.0)))
    cape=smax(cape,-(np.maximum(np.abs(wx)-.10-.12*t,-wz)),.03)
    body=cone(p,V(0,.55,0),V(0,1.0,0),.19,.16); body=smin(body,cone(p,V(0,.42,0),V(0,.6,0),.235,.19),.05)
    legs=cone(q,V(.10,.08,0),V(.10,.5,0),.075,.10); boot=smin(cone(q,V(.105,.06,-.01),V(.115,.05,.13),.07,.06),cone(q,V(.105,.06,0),V(.105,.24,0),.082,.088),.03)
    arm=cone(p,V(.20,.98,.0),V(.34,.72,.06),.075,.06); arm=smin(arm,cone(p,V(.34,.72,.06),V(.47,.62,.22),.058,.045),.03); hand=np.linalg.norm(p-V(.485,.61,.25),axis=-1)-.055
    arm2=cone(p,V(-.20,.98,0),V(-.27,.66,.03),.075,.058)
    cowl=ell(p,V(0,1.10,.0),(.225,.10,.20)); cowl=smin(cowl,ell(p,V(0,1.16,-.13),(.15,.12,.12)),.06)
    head=ell(p,V(0,1.36,.01),(.175,.195,.185)); 
    lock=9+0*x; rng=np.random.default_rng(4)
    for i in range(26):
        th=np.pi*(.5+1.0*((i%13)/12))+np.pi*0; ring=i//13; c=V(np.cos(th)*0,0,0); th2=-np.pi/2+ (i%13)/12*2*np.pi*.72-np.pi*.72
        d0=V(np.sin(th2+np.pi*1.5),0,np.cos(th2+np.pi*1.5)); A=V(0,1.52-.03*ring,-.02)+d0*.05; B=V(0,1.40-.02*ring,-.02)+d0*(.19+.01*ring); C=V(0,1.24-.03*ring+rng.random()*.05,-.03)+d0*(.185+.05*rng.random())
        lock=smin(lock,smin(cone(p,A,B,.055,.055),cone(p,B,C,.052,.012),.02),.022)
    parts=[cape,smin(body,arm2,.03),smin(arm,hand,.02),np.minimum(legs,boot),cowl,head,lock]
    ids=np.argmin(np.stack(parts,-1),-1)
    d=smin(smin(parts[1],parts[2],.04),parts[3],.03); d=np.minimum(d,cape); d=smin(d,cowl,.03); d=smin(d,head,.03); d=smin(d,lock,.012)
    return d,ids,(hand,boot)
vox=.0165;ax=[np.arange(-.62,.66,vox),np.arange(-.03,1.68,vox),np.arange(-.62,.5,vox)]
G=np.stack(np.meshgrid(*ax,indexing='ij'),-1); d=np.concatenate([sdf(G[i:i+16])[0] for i in range(0,G.shape[0],16)])
v,f,_,_=marching_cubes(d,0,spacing=(vox,)*3); v+=[a[0] for a in ax]
e=.006;n=np.stack([sdf(v+V(*(e if j==i else 0 for j in range(3))))[0]-sdf(v-V(*(e if j==i else 0 for j in range(3))))[0] for i in range(3)],-1);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])
if (fn*n[f[:,0]]).sum()<0:f=f[:,::-1]
occ=np.ones(len(v))
for r in(.03,.07,.16):occ-=np.clip(1-sdf(v+n*r)[0]/r,0,1)*.3
_,ids,(hand,boot)=sdf(v)
C=np.array([[.50,.075,.055],[.62,.52,.38],[.60,.50,.36],[.26,.17,.10],[.60,.10,.07],[.86,.60,.44],[.23,.115,.055]])[ids]
C[hand<.008]=[.86,.60,.44]; C[(boot<.006)&(ids==3)]=[.20,.115,.06]
hem=(ids==0)&(v[:,1]<.30); C[hem]=[.80,.60,.28]
tip=(ids==6)*np.clip((1.36-v[:,1])/.12,0,1); C=C*(1-tip[:,None])+np.array([.55,.24,.09])*tip[:,None]
b=np.round(v*8000).astype('<i2').tobytes()+f.astype('<u4').tobytes()+np.round(n*127).astype(np.int8).tobytes()+np.round(np.column_stack([np.sqrt(C),np.clip(occ,0,1)])*255).astype(np.uint8).tobytes()
open('../site/keeper-data.js','w').write('// Baked keeper stand-in. Regenerate with bake/keeper.py.\nexport default '+json.dumps(dict(nv=len(v),nf=len(f),scale=32767/8000,data=base64.b64encode(zlib.compress(b,9)).decode()))+';\n');print(len(v),len(f))
