import bpy,sys
FAST='fast' in sys.argv    # reuse the painted textures, rebuild geometry and rig only
import numpy as np,pickle,json,struct,time,io
from numba import njit,prange
from PIL import Image
from sdf import *;import sdf,parts,paint
from parts import *
T0=time.time();log=lambda *a:print(*a,round(time.time()-T0,1),flush=True)
# ------------------------------------------------------------------ skeleton (all rests unrotated)
SCALE=1.35   # work units to metres
_w=lambda *p:tuple(toW(np.array(p,float)))
B=[('Root',None,(0,0,0)),('Hips','Root',(0,.98,-.47)),('Spine','Hips',(0,1.02,-.16)),('Chest','Spine',(0,1.05,.14)),('Neck','Chest',(0,1.12,.36)),('Neck2','Neck',(0,1.25,.54)),('Neck3','Neck2',(0,1.355,.71)),('Neck4','Neck3',(0,1.425,.88)),('Neck5','Neck4',(0,1.47,1.03)),('Head','Neck5',_w(0,1.985,.835)),('Jaw','Head',_w(0,1.925,.965))]
tj=[1.2,3.8,6.5,9.2,12,14.8,17.5,20.2,22.8]
def tp(u): i=min(int(u),24);f=u-i;return (0,TAIL[i,0]*(1-f)+TAIL[i+1,0]*f,TAIL[i,1]*(1-f)+TAIL[i+1,1]*f)
for k,u in enumerate(tj): B.append((f'Tail{k+1}','Hips' if k==0 else f'Tail{k}',tp(u)))
for sd_,sx in (('L',1),('R',-1)):
    a=lambda n,p,q:B.append((n+'.'+sd_,p,(q[0]*sx,q[1],q[2])))
    a('Eye','Head',_w(*EC));a('Lid','Head',_w(*EC))
    a('WingA','Chest',W_ROOT);a('WingB','WingA.'+sd_,W_ELB);a('Hand','WingB.'+sd_,W_WRI)
    for j in range(4): a(f'Fin{j}a','Hand.'+sd_,F[j][0]);a(f'Fin{j}b',f'Fin{j}a.'+sd_,F[j][11])
    a('Scap','Chest',(.17,1.24,.06));a('Fore','Scap.'+sd_,(.285,.92,.24));a('ForeB','Fore.'+sd_,(.348,.555,.085));a('ForePaw','ForeB.'+sd_,(.352,.185,.235));a('ForeToe','ForePaw.'+sd_,(.358,.06,.42))
    a('Hind','Hips',(.21,.86,-.50));a('HindB','Hind.'+sd_,(.270,.59,-.41));a('HindC','HindB.'+sd_,(.300,.335,-.765));a('HindPaw','HindC.'+sd_,(.310,.11,-.645));a('HindToe','HindPaw.'+sd_,(.312,.055,-.49))
BI={b[0]:i for i,b in enumerate(B)};BP=np.array([b[2] for b in B],float)
nb=len(B);log('bones',nb)
def chain(P,names,ends,blend=.34):
    J=np.array([BP[BI[n]] for n in names]+[ends],float);W=np.zeros((len(P),nb))
    best=np.full(len(P),1e9);u=np.zeros(len(P))
    for i in range(len(J)-1):
        a,b=J[i],J[i+1];t=((P-a)@(b-a))/((b-a)@(b-a));tc=np.clip(t,0,1);d=np.linalg.norm(P-(a+(b-a)*tc[:,None]),axis=1)
        m=d<best;best[m]=d[m];u[m]=i+tc[m]
    prev=np.ones(len(P))
    for i,n in enumerate(names):
        nx=ss(i+1-blend,i+1+blend,u) if i<len(names)-1 else np.zeros(len(P));W[:,BI[n]]+=prev-nx;prev=nx
    return W
TN=[f'Tail{k}' for k in range(1,10)]
def spinew(P):
    A=chain(P,['Hips','Spine','Chest','Neck','Neck2','Neck3','Neck4','Neck5','Head'],_w(0,2.05,.95));T=chain(P,TN,(0,.70,-3.10));k=ss(-.52,-.74,P[:,2])[:,None];return A*(1-k)+T*k
def side(P,fn):
    W=np.zeros((len(P),nb));m=P[:,0]>=0
    for s,q in (('L',m),('R',~m)):
        if q.any(): W[q]=fn(P[q],s)
    return W
def bodyw(P):
    W=spinew(P);dT=ev(P,2);dL=ev(P,3);dW=ev(P,4)
    def leg(Q,s):
        sx=1 if s=='L' else -1;a=chain(Q,['Scap.'+s,'Fore.'+s,'ForeB.'+s,'ForePaw.'+s,'ForeToe.'+s],(sx*.358,.045,.60));b=chain(Q,['Hind.'+s,'HindB.'+s,'HindC.'+s,'HindPaw.'+s,'HindToe.'+s],(sx*.312,.045,-.33));return np.where((Q[:,2]>-.15)[:,None],a,b)
    k=(ss(.05,-.09,dL-dT)*ss(1.22,1.00,P[:,1])+ss(.66,.56,P[:,1])*(dL<dT+.02)).clip(0,1)[:,None]*(np.abs(P[:,0])>.03)[:,None];W=W*(1-k)+side(P,leg)*k
    k=ss(.05,-.07,dW-dT)[:,None]*(P[:,1]>1.08)[:,None];return W*(1-k)+side(P,lambda Q,s:chain(Q,['WingA.'+s,'WingB.'+s,'Hand.'+s],((1 if s=='L' else -1)*1.35,2.16,.14),.25))*k
def headw(P):   # P in the head frame
    W=np.zeros((len(P),nb));y,z=P[:,1],P[:,2];ml=np.array([mouthline(q) for q in z]);j=ss(.006,-.006,y-ml)*ss(.93,1.03,z)
    d=np.array([-.03,-.16]);t=((y-1.98)*d[0]+(z-.85)*d[1])/(d@d);n_=ss(.15,1.,t)*(1-j);W[:,BI['Jaw']]=j;W[:,BI['Neck5']]=n_;W[:,BI['Head']]=1-j-n_;return W
def one(n,name): W=np.zeros((n,nb));W[:,BI[name]]=1;return W
def partw(v,tag):
    k=tag[0];n=len(v)
    if k in('spine','neck'):
        W=spinew(v[:1]);return np.repeat(W,n,0)
    if k in('wing','finger'):
        j=tag[1];s='L' if tag[-1]==1 else 'R'
        def fin(j,T):
            W=np.zeros((n,nb));b=ss(.33,.67,T);W[:,BI[f'Fin{j}a.{s}']]=1-b;W[:,BI[f'Fin{j}b.{s}']]=b;return W
        if k=='finger': return fin(j,tag[2])
        S,TT=tag[2][:,None],tag[3];A=fin(j,TT)
        if j<3: C=fin(j+1,TT)
        else:
            C=np.zeros((n,nb));e=ss(.24,.42,TT);c=ss(.60,.74,TT);C[:,BI['WingB.'+s]]=1-e;C[:,BI['WingA.'+s]]=e*(1-c);h=ss(.75,1,TT);C[:,BI['Chest']]=c*(1-h);C[:,BI['Spine']]=c*h
        return A*(1-S)+C*S
    if k in BI: return one(n,k)
    raise 0
def pack4(W):
    i=np.argsort(-W,axis=1)[:,:4];w=np.take_along_axis(W,i,1);w/=w.sum(1,keepdims=True);i[w<=0]=0
    q=np.round(w*255).astype(int);q[:,0]+=255-q.sum(1);return i.astype(np.uint8),q.astype(np.uint8)
def vnorm(v,f):
    key=np.unique(np.round(v,5),axis=0,return_inverse=True)[1].ravel();N=np.zeros((key.max()+1,3));a,b,c=v[f[:,0]],v[f[:,1]],v[f[:,2]];n=np.cross(b-a,c-a)
    for k in range(3): np.add.at(N,key[f[:,k]],n)
    return n1(N[key])
# ------------------------------------------------------------------ body mesh
def loadm(fn,k):
    V,Q=pickle.load(open(fn,'rb'));F_=[]
    for q in Q:
        F_.append(q[:3])
        if len(q)==4:F_.append([q[0],q[2],q[3]])
    F_=np.array(F_);n=grad(V,k=k);a,b,c=V[F_[:,0]],V[F_[:,1]],V[F_[:,2]]
    if (np.cross(b-a,c-a)*n[F_[:,0]]).sum()<0:F_=F_[:,::-1].copy()
    return V,F_,n
V,F_,n=loadm('body.pkl',0);Vh,Fh,nh=loadm('head.pkl',1);VhW=toW(Vh);nhW=nh@HR.T
P=parts.build();log('parts',{p['name']:len(p['f']) for p in P},'body',len(F_),'head',len(Fh),'total',len(F_)+len(Fh)+sum(len(p['f']) for p in P))
# ------------------------------------------------------------------ ambient occlusion (ray cast, wings left out because they move)
from mathutils.bvhtree import BVHTree;from mathutils import Vector
ov=[V,VhW];of=[F_,Fh+len(V)];k=len(V)+len(Vh)
for p in P:
    if p['name'] in('Wings','Fingers','Lids'):continue
    ov.append(p['v']);of.append(p['f']+k);k+=len(p['v'])
bv=BVHTree.FromPolygons(np.vstack(ov).tolist(),np.vstack(of).tolist())
rng=np.random.default_rng(1);g=(np.arange(40)+.5)/40;ph=np.arange(40)*2.39996;D=np.stack([np.sqrt(g)*np.cos(ph),np.sqrt(g)*np.sin(ph),np.sqrt(1-g)],1)
def ao(v,n,R=.55):
    o=np.zeros(len(v));t=np.where(np.abs(n[:,:1])<.8,[[1.,0,0]],[[0,1.,0]]);u=n1(np.cross(n,t));w=np.cross(n,u)
    dirs=D[None,:,0:1]*u[:,None]+D[None,:,1:2]*w[:,None]+D[None,:,2:]*n[:,None];org=v+n*.006
    for i in range(len(v)):
        p=Vector(org[i]);s=0.
        for d in dirs[i]:
            h=bv.ray_cast(p,Vector(d),R)[3]
            if h is not None:s+=(1-h/R)**.7
        o[i]=1-s/40
    return o
aoB=ao(V,n);aoH=ao(VhW,nhW,.30);log('ao',aoB.mean(),aoH.mean())
import scipy.sparse as sp
def smooth(v,f,n=1):
    A=sp.coo_matrix((np.ones(len(f)*6),(np.r_[f[:,0],f[:,1],f[:,2],f[:,1],f[:,2],f[:,0]],np.r_[f[:,1],f[:,2],f[:,0],f[:,0],f[:,1],f[:,2]])),(len(v),)*2).tocsr();d=np.asarray(A.sum(1)).ravel()
    for _ in range(n): v=.5*v+.5*(A@v)/d
    return v
aoB=smooth(aoB,F_,2);aoH=smooth(aoH,Fh,2)
# ------------------------------------------------------------------ unwrap + texel bake
import xatlas
@njit(parallel=True,cache=True)
def raster(uv,F,sz):
    tri=np.full((sz,sz),-1,np.int32);bc=np.zeros((sz,sz,3),np.float32);sc=np.full((sz,sz),-1e9,np.float32)
    for t in range(len(F)):
        x=uv[F[t],0]*sz;y=uv[F[t],1]*sz;ar=(x[1]-x[0])*(y[2]-y[0])-(x[2]-x[0])*(y[1]-y[0])
        if abs(ar)<1e-9:continue
        ex=[np.hypot(x[2]-x[1],y[2]-y[1]),np.hypot(x[0]-x[2],y[0]-y[2]),np.hypot(x[1]-x[0],y[1]-y[0])]
        pad=4
        for j in range(max(0,int(y.min())-pad),min(sz,int(y.max())+pad+1)):
            for i in range(max(0,int(x.min())-pad),min(sz,int(x.max())+pad+1)):
                px=i+.5;py=j+.5
                w0=((x[1]-px)*(y[2]-py)-(x[2]-px)*(y[1]-py))/ar;w1=((x[2]-px)*(y[0]-py)-(x[0]-px)*(y[2]-py))/ar;w2=1-w0-w1
                aa=abs(ar);d=min(w0*aa/ex[0],w1*aa/ex[1],w2*aa/ex[2]);d=min(d,0.)
                if d>-4.5 and d>sc[j,i]: sc[j,i]=d;tri[j,i]=t;bc[j,i,0]=w0;bc[j,i,1]=w1;bc[j,i,2]=w2
    return tri,bc
def aotint(c,a,lo=.30,t=(.38,.34,.36)):
    a=np.clip((a-lo)/(.92-lo),0,1)[...,None];return c*(np.array(t)*(1-a)+a)
def bake(name,V,F_,n,A_,kk,pf,bump,orm,SZ,EP):
    at=xatlas.Atlas();at.add_mesh(V.astype(np.float32),F_.astype(np.uint32),n.astype(np.float32))
    co=xatlas.ChartOptions();co.max_cost=8.;co.normal_deviation_weight=1.2;co.roundness_weight=.05;co.straightness_weight=2.;co.normal_seam_weight=1.;co.max_iterations=4
    po=xatlas.PackOptions();po.resolution=SZ;po.padding=6;po.bilinear=True;at.generate(co,po);vm,fi,uv=at[0];log('charts',at.chart_count,'util',at.utilization)
    BV=V[vm];BN=n[vm];BF=fi.astype(np.int64)
    if FAST: return V[vm],n[vm],fi.astype(np.int64),uv,vm
    tri,bc=raster(uv.astype(np.float64),BF,SZ);m=tri>=0;t=tri[m];w=bc[m].astype(float);log('texels',m.sum())
    X=lambda A:(A[BF[t]]*w[...,None]).sum(1)
    TP=X(BV);TNm=n1(X(BN));TA=(A_[vm][BF[t]]*w).sum(1)
    SPt=project(TP,2,kk);G=np.empty_like(SPt);C=np.empty_like(SPt)
    ch=400000
    for i in range(0,len(SPt),ch):
        q=SPt[i:i+ch];e=EP;gr=grad(q,.0015,kk)
        h=np.stack([bump(q+np.eye(3)[k]*e)-bump(q-np.eye(3)[k]*e) for k in range(3)],1)/(2*e)
        h-=gr*(h*gr).sum(1,keepdims=True);G[i:i+ch]=n1(gr-h);C[i:i+ch]=pf(q,gr)
    log('painted')
    C=aotint(C,TA)
    img=np.zeros((SZ,SZ,3));img[:]=HIDE;img[m]=np.clip(C,0,1);Image.fromarray((img*255+.5).astype(np.uint8)).save(f'web/{name}.webp',quality=90,method=4)
    # tangent frame identical to three.js' derivative frame
    p0,p1,p2=(BV[BF[t,k]] for k in range(3));u0,u1,u2=(uv[BF[t,k]].astype(float)*[1,-1] for k in range(3))
    q0,q1=p1-p0,p2-p0;s0,s1=u1-u0,u2-u0;det=s0[:,0]*s1[:,1]-s1[:,0]*s0[:,1];sg=np.where(det<0,-1,1)[:,None]
    q1p=np.cross(q1,TNm);q0p=np.cross(TNm,q0);Tn=(q1p*s0[:,:1]+q0p*s1[:,:1]);Bt=(q1p*s0[:,1:]+q0p*s1[:,1:]);scl=1/np.sqrt(np.maximum((Tn**2).sum(1),(Bt**2).sum(1)))[:,None]
    fn=np.sign((np.cross(q0,q1)*TNm).sum(1))[:,None];Tn*=scl*fn;Bt*=scl*fn
    M3=np.stack([Tn,Bt,TNm],2);nt=n1(np.linalg.solve(M3+np.eye(3)*1e-6,G[...,None])[...,0]);bad=(nt[:,2]<.25)|~np.isfinite(nt).all(1);nt[bad]=[0,0,1];log('bad normals',bad.mean())
    ni=np.zeros((SZ,SZ,3));ni[:]=[.5,.5,1];ni[m]=nt*.5+.5;Image.fromarray((ni*255+.5).astype(np.uint8)).save(f'web/{name}-normal.webp',quality=92,method=4)
    ro,me_=np.empty(len(SPt)),np.empty(len(SPt))
    for i in range(0,len(SPt),ch): ro[i:i+ch],me_[i:i+ch]=orm(SPt[i:i+ch])
    oi=np.zeros((SZ,SZ,3));oi[:]=[1,.75,0];oi[m]=np.clip(np.c_[TA,ro,me_],0,1);Image.fromarray((oi*255+.5).astype(np.uint8)).resize((SZ//2,SZ//2),Image.BOX).save(f'web/{name}-orm.webp',quality=88)
    return BV,BN,BF,uv,vm
bB=bake('body',V,F_,n,aoB,0,paint.body,paint.bumpB,paint.ormB,2048,.0022)
bH=bake('head',Vh,Fh,nh,aoH,1,paint.head,paint.bumpH,paint.ormH,1024,.0012)
# wings
if not FAST:
    u=(np.arange(2048)+.5)/2048;U,VV=np.meshgrid(u,u);wi=np.zeros((2048,2048,4))
    for j in range(4):
        for sd in (0,1):
            sl=(slice(sd*1024,sd*1024+1024),slice(j*512,j*512+512));S=np.clip((U[sl]*4-j-.012)/.976,0,1);T=np.clip((VV[sl]-sd*.5-.006)/.488,0,1);wi[sl]=np.c_[paint.wing(j,S.ravel(),T.ravel(),np.full(S.size,sd)),paint.wing_alpha(j,S.ravel(),T.ravel())].reshape(1024,512,4)
    Image.fromarray((np.clip(wi,0,1)*255+.5).astype(np.uint8)).save('web/wing.webp',quality=88,method=4,exact=True)
g=(np.arange(512)+.5)/512;U,VV=np.meshgrid(g,g);Image.fromarray((np.clip(paint.eye(U.ravel(),1-VV.ravel()),0,1)*255+.5).astype(np.uint8).reshape(512,512,3)).save('web/eye.webp',quality=92,method=4)
log('textures')
# ------------------------------------------------------------------ glb
class G_:
    def __init__(s):s.b=b'';s.j=dict(asset=dict(version='2.0',generator='harrowhorn build'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],materials=[],textures=[],images=[],samplers=[dict(magFilter=9729,minFilter=9987,wrapS=33071,wrapT=33071)],accessors=[],bufferViews=[],skins=[])
    def bv(s,d,tg=None):
        s.b+=b'\0'*(-len(s.b)%4);x=dict(buffer=0,byteOffset=len(s.b),byteLength=len(d));
        if tg:x['target']=tg
        s.b+=d;s.j['bufferViews'].append(x);return len(s.j['bufferViews'])-1
    def acc(s,a,ct,ty,norm=False,tg=34962,mm=False):
        x=dict(bufferView=s.bv(a.tobytes(),tg),componentType=ct,count=len(a) if ty!='SCALAR' else a.size,type=ty)
        if norm:x['normalized']=True
        if mm:x['min']=a.min(0).tolist();x['max']=a.max(0).tolist()
        s.j['accessors'].append(x);return len(s.j['accessors'])-1
    def mat(s,name,tex=None,nrm=None,rough=.6,orm=None,**k):
        d=dict(name=name,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=rough))
        for f,wh in((tex,0),(nrm,1),(orm,2)):
            if f:
                s.j['images'].append(dict(bufferView=s.bv(open('web/'+f,'rb').read()),mimeType='image/webp'));s.j['textures'].append(dict(sampler=0,extensions=dict(EXT_texture_webp=dict(source=len(s.j['images'])-1))));i=len(s.j['textures'])-1
                if wh==1:d['normalTexture']=dict(index=i)
                elif wh==2:d['pbrMetallicRoughness'].update(metallicRoughnessTexture=dict(index=i),roughnessFactor=1,metallicFactor=1);d['occlusionTexture']=dict(index=i)
                else:d['pbrMetallicRoughness']['baseColorTexture']=dict(index=i)
        d.update(k);s.j['materials'].append(d);return len(s.j['materials'])-1
    def mesh(s,name,v,n,f,W,mat,uv=None,c=None):
        i,w=pack4(W);at=dict(POSITION=s.acc((v*SCALE).astype('<f4'),5126,'VEC3',mm=True),NORMAL=s.acc(n.astype('<f4'),5126,'VEC3'),JOINTS_0=s.acc(i,5121,'VEC4'),WEIGHTS_0=s.acc(w,5121,'VEC4',True))
        if uv is not None:at['TEXCOORD_0']=s.acc(uv.astype('<f4'),5126,'VEC2')
        if c is not None:
            q=(np.c_[np.clip(c,0,1)**2.2,np.ones(len(c))]*65535+.5).astype('<u2');at['COLOR_0']=s.acc(q,5123,'VEC4',True)
        s.j['meshes'].append(dict(name=name,primitives=[dict(attributes=at,indices=s.acc(f.astype('<u2').ravel(),5123,'SCALAR',tg=34963),material=mat)]));s.j['nodes'].append(dict(name=name,mesh=len(s.j['meshes'])-1,skin=0));s.j['scenes'][0]['nodes'].append(len(s.j['nodes'])-1)
    def save(s,fn):
        s.j['extensionsUsed']=['EXT_texture_webp'];s.b+=b'\0'*(-len(s.b)%4);s.j['buffers']=[dict(byteLength=len(s.b))];h=json.dumps(s.j,separators=(',',':')).encode();h+=b' '*(-len(h)%4)
        open(fn,'wb').write(struct.pack('<III',0x46546C67,2,28+len(h)+len(s.b))+struct.pack('<II',len(h),0x4E4F534A)+h+struct.pack('<II',len(s.b),0x004E4942)+s.b)
o=G_()
for i,(nm,pa,q) in enumerate(B):
    pp=BP[BI[pa]] if pa else np.zeros(3);o.j['nodes'].append(dict(name=nm,translation=((BP[i]-pp)*SCALE).tolist(),children=[k for k,b in enumerate(B) if b[1]==nm]))
for nd in o.j['nodes']:
    if not nd['children']:del nd['children']
o.j['scenes'][0]['nodes'].append(0)
ib=np.tile(np.eye(4),(nb,1,1));ib[:,3,:3]=-BP*SCALE
o.j['skins'].append(dict(joints=list(range(nb)),skeleton=0,inverseBindMatrices=o.acc(ib.astype('<f4').reshape(nb,16),5126,'MAT4',tg=None)))
mb=o.mat('Skin','body.webp','body-normal.webp',orm='body-orm.webp');mhd=o.mat('HeadSkin','head.webp','head-normal.webp',orm='head-orm.webp');mw=o.mat('Wing','wing.webp',None,.62,alphaMode='MASK',alphaCutoff=.5);me=o.mat('Eye','eye.webp',None,.08);mp=o.mat('Bone',rough=.6);mh=o.mat('Horn',rough=.46);mm=o.mat('Bronze',rough=.32);mm_=o.j['materials'][mm]['pbrMetallicRoughness'];mm_['metallicFactor']=.9;
BV,BN,BF,uv,vm=bB;o.mesh('Body',BV,BN,BF,bodyw(V)[vm],mb,uv=uv);BV,BN,BF,uv,vm=bH;o.mesh('HeadSkin',toW(BV),BN@HR.T,BF,headw(Vh)[vm],mhd,uv=uv)
MT=dict(Horns=mh,HornRings=mm,Crest=mp,TailTines=mp,Claws=mh,Lids=mb,EyeRims=mb,Mouth=mh,Fingers=mp,Wings=mw,Eyes=me)
mlid=o.mat('Lid',rough=.58);MT['Lids']=mlid;MT['EyeRims']=mlid
for p in P:
    nr=vnorm(p['v'],p['f']);W=np.vstack([partw(p['v'][a:a+k],t) for t,k,a in zip(p['w'],p['sizes'],np.cumsum([0]+p['sizes'][:-1]))])
    if p['name']=='Eyes':W=side(p['v'],lambda Q_,s:one(len(Q_),'Eye.'+s));ew=toW(EC);nr=n1(p['v']-np.where(p['v'][:,:1]>0,1,-1)*ew*[1,0,0]-ew*[0,1,1])
    tx=p['name'] in('Wings','Eyes');c=None
    if not tx and p['name'] not in('Lantern','Lids','EyeRims'):c=aotint(p['c'],smooth(ao(p['v'],nr),p['f'],1) if p['name'] not in('Fingers',) else np.ones(len(p['v'])),)
    elif p['name'] in('Lids','EyeRims'):c=p['c']
    if p['name']=='Lantern':c=None
    o.mesh(p['name'],p['v'],nr,p['f'],W,MT[p['name']],uv=p['uv'] if tx else None,c=c)
json.dump([dict(name=b[0],parent=b[1],position=[round(float(x),4) for x in np.array(b[2])*SCALE]) for b in B],open('web/bones.json','w'),indent=0);o.save('web/harrowhorn.glb');import os;log('glb',os.path.getsize('web/harrowhorn.glb'))
