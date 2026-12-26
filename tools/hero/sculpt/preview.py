"""Fast clay/colour look at the raw sculpt: sphere-traces nothing, just meshes coarse and rasterises with numpy z-buffer."""
import sys,time,numpy as np
from sdf import *; import parts as p
from PIL import Image
def hb(n,lo,hi): return (p.HB[n][0],tuple(p.toW(lo)),tuple(p.toW(hi)),p.HB[n][1])
LIST=dict(head=hb('head',(-.5,1.9,-.6),(.5,3.45,.6)),hair=hb('hair',(-.80,1.55,-1.0),(.80,3.9,.65)),braid=hb('braid',(-.60,1.6,-.1),(-.18,3.3,.6)),cord=hb('cord',tuple(p.KN-.3),tuple(p.KN+.3)),
 lash=hb('lash',(-.4,2.65,.2),(.4,2.95,.6)),brow=hb('brow',(-.4,2.8,.2),(.4,3.0,.6)),lid=hb('lid',(-.4,2.6,.05),(.4,3.0,.5)),
 tunic=(p.tunic,(-1.35,1.42,-.55),(1.35,3.25,.55),p.tunic_paint),legs=(p.legs,(-.45,.15,-.3),(.45,2.3,.3),p.legs_paint),shoe=(p.shoe,(-.45,-.02,-.25),(.45,.40,.45),p.shoe_paint),
 hand=(p.hand_r,(-1.55,1.45,-.2),(-1.0,2.2,.3),p.hand_paint),glove=(p.glove,(.85,1.45,-.3),(1.55,2.5,.35),p.glove_paint),cowl=(p.cowl,(-.55,2.75,-.45),(.55,3.35,.45),p.cowl_paint),
 perch=(p.perch,(.15,2.7,-.3),(.75,3.25,.2),p.perch_paint),belt=(p.belt,(-.65,1.70,-.45),(.6,3.2,.5),p.belt_paint),metal=(p.metal,(-.65,1.75,-.35),(.4,3.25,.5),p.metal_paint))
def get(names,h):
    V=[];F=[];Cc=[];Nn=[];o=0
    for k in names:
        t=time.time()
        if k=='cape': m,uv,K=p.cape_mesh(); v=m.vertices;n=m.vertex_normals; c=p.cape_paint(v,n,None,uv,np.arange(len(v))>=K)[0]
        elif k=='eye':
            import trimesh; ms=[]
            for s in(-1,1): e=trimesh.creation.icosphere(5,p.ER*p.HSC); e.apply_translation(p.toW(p.EC*[s,1,1])); ms.append(e)
            m=trimesh.util.concatenate(ms); v=m.vertices;n=m.vertex_normals; q=(p.hs(p.ax(np.asarray(v)))-p.EC)@p.EYR; r=np.hypot(q[:,0],q[:,1]); c=np.where((r<.072)[:,None],[.35,.22,.1],[.93,.9,.86]); c=np.where((r<.034)[:,None],[.05,.03,.03],c)
        else:
            f,lo,hi,pt=LIST[k]; m=mesh(f,lo,hi,h); v=np.asarray(m.vertices); n=grad(f,v); c=pt(v,n,None)[0]
        print(k,len(m.faces),round(time.time()-t,1),flush=True)
        V.append(v);F.append(m.faces+o);Cc.append(c);Nn.append(n);o+=len(v)
    return np.vstack(V),np.vstack(F),np.vstack(Cc),np.vstack(Nn)
import numba as nb
@nb.njit(cache=True)
def rast(S,F,A_,W,H):
    Z=np.full((H,W),-1e9);O=np.zeros((H,W,A_.shape[1]))
    for t in range(len(F)):
        a,b,c=F[t];ax,ay=S[a,0],S[a,1];bx,by=S[b,0],S[b,1];cx,cy=S[c,0],S[c,1]
        ar=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
        if ar<=0: continue
        for y in range(max(0,int(min(ay,by,cy))),min(H-1,int(max(ay,by,cy))+1)+1):
            for x in range(max(0,int(min(ax,bx,cx))),min(W-1,int(max(ax,bx,cx))+1)+1):
                w0=((bx-x)*(cy-y)-(by-y)*(cx-x))/ar;w1=((cx-x)*(ay-y)-(cy-y)*(ax-x))/ar;w2=1-w0-w1
                if w0<-1e-4 or w1<-1e-4 or w2<-1e-4: continue
                z=w0*S[a,2]+w1*S[b,2]+w2*S[c,2]
                if z>Z[y,x]:
                    Z[y,x]=z
                    for k in range(A_.shape[1]): O[y,x,k]=w0*A_[a,k]+w1*A_[b,k]+w2*A_[c,k]
    return Z,O
def view(M,yaw,center,span,W=520,H=720,clay=False,pitch=0):
    V,F,Cc,N=M; R=(rot('x',pitch)@rot('y',-yaw)); q=(V-A(*center))@R.T; s=H/span*2; S=np.stack([W+q[:,0]*s,H-q[:,1]*s,q[:,2]],1); n=N@R.T
    Z,O=rast(S,F[:,::-1],np.hstack([Cc,n]),W*2,H*2); n=norm(O[...,3:]); c=O[...,:3] if not clay else np.full(O[...,:3].shape,.72)
    k=np.clip(n@norm([-.55,.6,.65]),0,1)[...,None]; r=np.clip(n@norm([.7,.35,-.6]),0,1)[...,None]; sk=(n[...,1:2]*.5+.5)
    I=c**2.2*(k*A(1.25,1.08,.85)*1.0+sk*A(.42,.46,.55)*.8+.10+r*A(1,.8,.5)*.5); I=np.where((Z>-1e8)[...,None],np.clip(I,0,1)**(1/2.2),A(.55,.60,.62))
    I=I.reshape(H,2,W,2,3).mean((1,3)); return (I*255).astype(np.uint8)
if __name__=='__main__':
    which=sys.argv[1]; h=float(sys.argv[2])
    if which=='head': M=get(['head','hair','braid','cord','lash','brow','eye','cowl','metal'],h); vs=[(a,(0,3.42,0),1.45) for a in(0,35,90,180,-60)]
    elif which=='face': M=get(['head','lash','brow','eye','hair','braid','cord'],h); vs=[(a,(0,3.58,0),.80) for a in(0,30,75)]
    else: M=get(['head','hair','braid','cord','lash','brow','eye','cowl','metal','tunic','legs','shoe','hand','glove','perch','belt','cape'],h); vs=[(a,(0,2.05,0),4.4) for a in(0,35,90,180,-50)]
    clay=len(sys.argv)>3
    Image.fromarray(np.hstack([view(M,*v,clay=clay) for v in vs])).save(f'/home/user/keeper/shots/{which}.png')
