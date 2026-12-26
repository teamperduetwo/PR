"""Mesh -> decimate -> unwrap -> bake -> skin -> GLB. usage: build.py texsize [dye]"""
import sys,os,io,json,struct,time,numpy as np,numba as nb,pickle
from multiprocessing import get_context
from PIL import Image
from sdf import *; import parts as p, preview as pv
from scipy.ndimage import distance_transform_edt
OUTD='/home/user/keeper/web/'; CACHE='/tmp/kcache/'; os.makedirs(CACHE,exist_ok=True)
L=dict(pv.LIST)
c=p.EGC; L['egg']=(p.eggw,tuple(c-.24),tuple(c+.24),p.eggw_paint)
#        name   voxel  tris  texel weight
G=dict(Skin=[('head',.0030,16000,1.9),('lid',.0025,1200,1.2),('hand',.0040,3000,1.0)],
 Hair=[('hair',.0050,24000,1.0),('braid',.0032,3600,1.1),('cord',.003,1600,1.),('brow',.0016,900,1.8),('lash',.0012,900,1.2)],
 Tunic=[('tunic',.0090,18000,1.)],
 Cloak=[('cape',0,0,1.),('cowl',.0065,8000,1.15)],
 Legs=[('legs',.0070,9000,1.),('shoe',.0055,7000,1.1)],
 Gear=[('glove',.0048,5500,1.),('perch',.005,3600,1.),('belt',.0045,9000,1.),('metal',.0025,4500,1.5)],
 Egg=[('egg',.0040,6000,1.)])
CU=[-.88,-.44,0.,.44,.88]; CV=[.06,.32,.58,.82]
HCH={k:[tuple(p.toW(q)) for q in v] for k,v in dict(braid=[(-.40,2.80,.10),(-.375,2.44,.17),(-.35,2.10,.28)],knot=[tuple(p.KN+p.KA*.03),tuple(p.KN+p.KA*.12+A(0,-.12,-.06)),tuple(p.KN+p.KA*.12+A(0,-.38,-.08))],
 hairB=[(0,2.66,-.50),(0,2.28,-.54)],hairL=[(.43,2.66,0),(.47,2.28,0)],hairR=[(-.43,2.66,0),(-.47,2.28,0)]).items()}
LIMB=('shoulder','uarm','farm','hand','thigh','shin','foot','toe'); FACE=('eye','lid','brow')
B=['hips','spine','chest','neck','head']+[a+s_ for a in LIMB+FACE for s_ in'LR']+[f'{k}{i+1}' for k,c in HCH.items() for i in range(len(c))]+[f'cape{c}{r_}' for c in 'ABCDE' for r_ in '1234']
PAR=dict(hips=None,spine='hips',chest='spine',neck='chest',head='neck')
for s_ in'LR':
    PAR.update({'shoulder'+s_:'chest','uarm'+s_:'shoulder'+s_,'farm'+s_:'uarm'+s_,'hand'+s_:'farm'+s_,'thigh'+s_:'hips','shin'+s_:'thigh'+s_,'foot'+s_:'shin'+s_,'toe'+s_:'foot'+s_}); PAR.update({f+s_:'head' for f in FACE})
JP={b:A(*p.J[b]) for b in B[:5]}
for s_ in'LR':
    for k in LIMB+FACE:
        v=p.toW(p.EC) if k in('eye','lid') else p.toW(A(.17,2.90,.38)) if k=='brow' else A(.10,2.96,-.04) if k=='shoulder' else A(.235,.06,.165) if k=='toe' else A(*p.J[k])
        JP[k+s_]=v*(A(-1,1,1) if s_=='R' else 1)
for k,c in HCH.items():
    for i,q in enumerate(c): JP[f'{k}{i+1}']=A(*q);PAR[f'{k}{i+1}']='head' if i==0 else f'{k}{i}'
for i,c in enumerate('ABCDE'):
    for j in range(4): JP[f'cape{c}{j+1}']=p.cape_pos(np.array([CU[i]]),np.array([CV[j]]))[0];PAR[f'cape{c}{j+1}']='chest' if j==0 else f'cape{c}{j}'
BI={b:i for i,b in enumerate(B)}
def weights(name,P,uv=None):
    n=len(P);W=np.zeros((n,len(B)));x,Y,z=P.T;L_=x>0;Q=p.ax(P);H=p.hs(P)
    y=np.interp(Y,[0,.22,1.08,1.97,2.30,2.62,2.95,3.10,3.25,4.5],[0,.16,.62,1.08,1.29,1.62,1.90,2.10,2.30,3.5])  # thresholds below are in the first sculpt's heights
    def sided(k,w):
        W[L_,BI[k+'L']]+=w[L_];W[~L_,BI[k+'R']]+=w[~L_]
    def torso(w):
        c=ss(1.48,1.72,y);h=1-ss(1.26,1.48,y); sh=.65*ss(.14,.40,Q[:,0])*ss(1.72,1.88,y); W[:,BI['chest']]+=w*c*(1-sh);sided('shoulder',w*c*sh);W[:,BI['hips']]+=w*(1-c)*h;W[:,BI['spine']]+=w*(1-c)*(1-h)
    def chain(k,ws):
        for i,w in enumerate(ws): W[:,BI[f'{k}{i+1}']]+=w
    if name in('head','lash'):
        nk=ss(2.36,2.10,H[:,1]) if name=='head' else 0*y; W[:,BI['head']]=1-nk;W[:,BI['neck']]=nk
    elif name=='braid':
        h=H[:,1];a=ss(2.86,2.70,h);b=ss(2.54,2.34,h);c=ss(2.20,2.00,h); W[:,BI['head']]=1-a; chain('braid',[a*(1-b),a*b*(1-c),a*b*c])
    elif name in('hair','cord'):
        t=H-p.KN; near=np.min([l(H) for l in p.HL[-6:]],0)<np.min([l(H) for l in p.HL[:-6]],0)+.0   # the six tail strands come last
        k=ss(-.01,.05,t@p.KA)*(near if name=='hair' else 1); k2=ss(.02,-.16,t[:,1])*k; k3=ss(-.26,-.46,t[:,1])*k2
        if name=='cord': k2=k3=0*k
        chain('knot',[k-k2,k2-k3,k3])
        if name=='hair':
            h=H[:,1];az=np.arctan2(H[:,0],-H[:,2]-.05); a=(1-k)*ss(2.76,2.46,h)*ss(.24,.36,np.hypot(H[:,0],H[:,2])); b=ss(2.42,2.14,h)
            wb=np.clip(np.cos(az),0,1)**2; wl=(1-wb)*ss(-.12,.12,H[:,0]);wr=(1-wb)*(1-ss(-.12,.12,H[:,0]))
            for q,w in(('hairB',wb),('hairL',wl),('hairR',wr)): chain(q,[a*w*(1-b),a*w*b])
        W[:,BI['head']]+=1-W.sum(1)
    elif name=='brow': sided('brow',np.ones(n))
    elif name=='lid': sided('lid',np.ones(n))
    elif name=='hand': sided('hand',np.ones(n))
    elif name=='egg': W[:,BI['handL']]=1
    elif name=='glove': f=ss(-.09,.05,p.hl(P)[:,1]); sided('hand',f);sided('farm',1-f)
    elif name=='perch': f=.20+.50*ss(.38,.66,x); W[:,BI['uarmL']]=f;W[:,BI['shoulderL']]=.75*(1-f);W[:,BI['chest']]=.25*(1-f)
    elif name=='tunic':
        d=norm(p.E-p.S);a=ss(-.13,.15,(Q-p.S)@d-.30*np.maximum(2.75-Y,0)*(Q[:,0]<.52)); a=a*np.where(Q[:,0]>.66,1,ss(2.50,2.64,Y+np.maximum(Q[:,0]-.42,0)*4)*(Y>2.30))
        m=norm(norm(p.E-p.S)+norm(p.W-p.E));f=ss(-.10,.10,(Q-p.E)@m)*a; sided('uarm',a-f);sided('farm',f)
        t=.70*ss(2.12,1.55,Y)*(1-a); s=ss(-.20,.20,x); W[:,BI['thighL']]+=t*s;W[:,BI['thighR']]+=t*(1-s); torso(1-a-t)
    elif name=='legs':
        h=ss(1.0,1.16,y);k=ss(.72,.53,y);f=ss(.22,.10,y); W[:,BI['hips']]=h; sided('thigh',(1-h)*(1-k)); sided('shin',(1-h)*k*(1-f)); sided('foot',(1-h)*k*f)
    elif name=='shoe': f=ss(.36,.22,Y); t=ss(.10,.21,p.shoef(P)[:,2]*p.FS)*f; sided('foot',f-t); sided('toe',t); sided('shin',1-f)
    elif name=='cowl': k=.55*ss(3.02,3.20,Y); W[:,BI['neck']]=k;W[:,BI['chest']]=1-k
    elif name=='cape':
        u=uv[:,0]*2-1;v=uv[:,1]; cu=np.stack([np.clip(1-np.abs(np.clip(u,-.88,.88)-c)/.44,0,1) for c in CU],1); t=np.clip((np.clip(v,0,.99)-CV[0])/.253,0,3); rv=np.stack([np.clip(1-np.abs(t-j),0,1) for j in range(4)],1); a=ss(.03,.22,v)
        W[:,BI['chest']]=1-a
        for i in range(5):
            for j in range(4): W[:,BI['cape'+'ABCDE'[i]+str(j+1)]]=a*cu[:,i]*rv[:,j]
    elif name=='belt':
        torso(np.ones(n)); sat=box((P-p.SAT)@p.SR,(0,0,0),(.16,.14,.12),.04)<0; sat|=np.minimum(p.SHE(P),cap(P,p.HAN[0],p.HAN[1],.017,.021))<.008; W[sat]=0;W[sat,BI['hips']]=1
        s=(Y<2.12)&~sat; f=.6*ss(2.12,1.7,Y); W[s]=0;W[s,BI['hips']]=(1-f)[s];W[s,BI['thighL']]=.6*f[s];W[s,BI['thighR']]=.4*f[s]
    elif name=='metal':
        W[:,BI['hips']]=Y<2.7;W[:,BI['chest']]=(Y>=2.7)&(x>0);W[:,BI['braid3']]=(Y>=2.7)&(x<=0)
    o=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,o,1);w[w<.01]=0;w/=w.sum(1,keepdims=True);o[w==0]=0
    return o.astype(np.uint8),w.astype(np.float32)
def reskin(g,d):   # weights are cheap, so they are redone without baking again
    d['J']=np.zeros((len(d['V']),4),np.uint8);d['W']=np.zeros((len(d['V']),4),np.float32)
    for i,x in enumerate(G[g]):
        s=d['part']==i; d['J'][s],d['W'][s]=weights(x[0],d['V'][s],d['cuv'][s])
def geo(a):
    name,h,nt,tw=a; f=CACHE+f'geo_{name}.pkl'; src=max(os.path.getmtime('parts.py'),0)
    if os.path.exists(f):
        k,r=pickle.load(open(f,'rb'))
        if k==(src,h,nt): return r
    import fast_simplification as fs
    if name=='cape': m,uv,K=p.cape_mesh(); r=(np.asarray(m.vertices),np.asarray(m.faces),np.asarray(m.vertex_normals),uv,np.arange(len(uv))>=K)
    else:
        fn,lo,hi,_=L[name]; m=mesh(fn,lo,hi,h)
        if name=='head': # drop what the cowl always hides
            v=m.vertices; keep=(v[m.faces][:,:,1].max(1)>3.02); m.update_faces(keep); m.remove_unreferenced_vertices()
        v,t=fs.simplify(m.vertices.astype(np.float32),m.faces,target_count=min(nt,len(m.faces)-10),agg=3)
        v=v.astype(float)
        for _ in range(3):
            d=np.clip(fn(v),-.004,.004); v-=grad(fn,v,.0015)*d[:,None]*.8
        n=grad(fn,v,.0025); 
        import trimesh; mm=trimesh.Trimesh(v,t,process=False); vn=mm.vertex_normals
        bad=(vn*n).sum(1)<.35; n[bad]=vn[bad]; r=(v,t,n,None,None)
    pickle.dump(((src,h,nt),r),open(f,'wb')); return r
@nb.njit(cache=True)
def uvrast(UV,F,S):
    T=np.full((S,S),-1,np.int32);BC=np.zeros((S,S,2),np.float32)
    for t in range(len(F)):
        a,b,c=F[t];ax,ay=UV[a,0]*S-.5,UV[a,1]*S-.5;bx,by=UV[b,0]*S-.5,UV[b,1]*S-.5;cx,cy=UV[c,0]*S-.5,UV[c,1]*S-.5
        ar=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
        if abs(ar)<1e-9: continue
        for y in range(max(0,int(min(ay,by,cy))),min(S-1,int(max(ay,by,cy))+1)+1):
            for x in range(max(0,int(min(ax,bx,cx))),min(S-1,int(max(ax,bx,cx))+1)+1):
                w0=((bx-x)*(cy-y)-(by-y)*(cx-x))/ar;w1=((cx-x)*(ay-y)-(cy-y)*(ax-x))/ar
                if w0>=-1e-3 and w1>=-1e-3 and w0+w1<=1.001: T[y,x]=t;BC[y,x,0]=w0;BC[y,x,1]=w1
    return T,BC
@nb.njit(parallel=True,fastmath=True,cache=True)
def aobake(P,N,D,lo,h,dirs,steps):
    n=len(P);O=np.empty(n,np.float32);s0,s1,s2=D.shape
    for i in nb.prange(n):
        acc=0.;ws=0.
        for k in range(len(dirs)):
            c=dirs[k,0]*N[i,0]+dirs[k,1]*N[i,1]+dirs[k,2]*N[i,2]
            if c<=.05: continue
            occ=1.
            for t in steps:
                x=(P[i,0]+N[i,0]*.012+dirs[k,0]*t-lo[0])/h;y=(P[i,1]+N[i,1]*.012+dirs[k,1]*t-lo[1])/h;z=(P[i,2]+N[i,2]*.012+dirs[k,2]*t-lo[2])/h
                a=int(x);b=int(y);e=int(z)
                if a<0 or b<0 or e<0 or a>=s0-1 or b>=s1-1 or e>=s2-1: continue
                x-=a;y-=b;z-=e
                d=((D[a,b,e]*(1-x)+D[a+1,b,e]*x)*(1-y)+(D[a,b+1,e]*(1-x)+D[a+1,b+1,e]*x)*y)*(1-z)+((D[a,b,e+1]*(1-x)+D[a+1,b,e+1]*x)*(1-y)+(D[a,b+1,e+1]*(1-x)+D[a+1,b+1,e+1]*x)*y)*z
                o=.5+.5*d/(t*.35+.004)
                if o<occ: occ=o
            acc+=c*max(occ,0.);ws+=c
        O[i]=acc/ws
    return O
def aogrid():
    f=CACHE+'ao.pkl';k0=os.path.getmtime('parts.py')
    if os.path.exists(f):
        k,r=pickle.load(open(f,'rb'))
        if k==k0: return r
    lo=A(-1.45,-.05,-.85);h=.0165;n=np.array([176,252,92]); g=np.stack(np.meshgrid(*[lo[i]+np.arange(n[i])*h for i in range(3)],indexing='ij'),-1).reshape(-1,3)
    D=np.full(len(g),1e3)
    for q in('head','hair','braid','tunic','legs','shoe','hand','glove','cowl','perch','belt','metal'):
        fn,l,hh,_=L[q]; D=np.minimum(D,fn(g))
    from scipy.spatial import cKDTree
    m,_,_=p.cape_mesh(200,140); D=np.minimum(D,cKDTree(m.vertices).query(g,workers=2)[0]-.008); D=np.minimum(D,g[:,1])
    r=(D.reshape(n).astype(np.float32),lo,h); pickle.dump((k0,r),open(f,'wb')); return r
def chunks(f,*a,n=300000):
    N=len(a[0]); o=[f(*[x[i:i+n] for x in a]) for i in range(0,N,n)]
    return tuple(np.concatenate(z) for z in zip(*o)) if isinstance(o[0],tuple) else np.concatenate(o)
def group(a):
    g,S,dyes=a; t0=time.time(); import xatlas; nb.set_num_threads(2)
    Gs=[geo(x) for x in G[g]]; at=xatlas.Atlas()
    for x,(v,t,n,_,_) in zip(G[g],Gs): at.add_mesh((v*x[3]).astype(np.float32),t.astype(np.uint32),n.astype(np.float32))
    co=xatlas.ChartOptions();co.max_iterations=1;co.normal_deviation_weight=1.2;co.max_cost=3.;po=xatlas.PackOptions();po.resolution=2048;po.padding=7;po.bilinear=True
    area=sum((np.linalg.norm(np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]),axis=1).sum()/2)*x[3]**2 for x,(v,t,*_) in zip(G[g],Gs))
    tpu=2048*np.sqrt(.74/area)
    for _ in range(12):
        po.texels_per_unit=tpu; at.generate(co,po)
        if at.atlas_count==1 and max(at.width,at.height)<=2048: break
        tpu*=.965
    wh=A(at.width,at.height); V=[];N=[];U=[];F=[];J=[];W=[];X=[];M=[];o=0
    for i,(x,(v,t,n,uv,ins)) in enumerate(zip(G[g],Gs)):
        mp,ix,u=at[i]; V.append(v[mp]);N.append(n[mp]);U.append(u*(wh/2048 if u.max()<=1.001 and max(wh)<2048 else 1) if u.max()<=1.001 else u/2048);F.append(ix.astype(np.int64)+o)
        J.append(np.full(len(mp),i)); X.append(uv[mp] if uv is not None else np.zeros((len(mp),2))); M.append(np.full(len(ix),i)); o+=len(mp)
    V,N,U,F,J,X,M=[np.concatenate(z) for z in(V,N,U,F,J,X,M)]
    T,BC=uvrast(U,F,S); ok=T>=0; ti=T[ok];b=BC[ok]; w=np.stack([b[:,0],b[:,1],1-b.sum(1)],1).astype(float); f=F[ti]
    mix=lambda Y:(Y[f]*w[...,None]).sum(1)
    P=mix(V);Nl=norm(mix(N));mt=M[ti]; Xt=mix(X); AOg=aogrid(); rng=np.random.default_rng(1); dr=norm(rng.normal(size=(40,3)))
    n=len(P); Nh=Nl.copy(); ao=np.ones(n); cols=[np.zeros((n,3)) for _ in dyes]; ro=np.zeros(n);me=np.zeros(n)
    for i,x in enumerate(G[g]):
        s=mt==i; nm=x[0]
        if not s.any(): continue
        if nm=='cape':
            q=P[s];e=.002;gh=np.stack([(p.cape_h(q+d)-p.cape_h(q-d))/(2*e) for d in np.eye(3)*e],1);nl=Nl[s]; gh-=(gh*nl).sum(1,keepdims=True)*nl; nh=norm(nl+gh*-1); ps=q
        else:
            fn=L[nm][0]; hi=lambda q:fn(q,True); ps=P[s]
            def proj(q):
                for _ in range(2): q=q-grad(fn,q,.002)*np.clip(fn(q),-.01,.01)[:,None]
                return q
            ps=chunks(proj,ps); nh=chunks(lambda q:grad(hi,q,.0014),ps); bad=(nh*Nl[s]).sum(1)<.15; nh[bad]=Nl[s][bad]
        Nh[s]=nh
        a_=aobake(ps+0,Nl[s],*AOg[:2],AOg[2],dr,A(.02,.045,.09,.16,.27)) if nm not in('lid','egg') else np.ones(s.sum())
        # crevice term from the high-detail form of the part itself
        if nm!='cape':
            cv=chunks(lambda q,nn:np.clip(fn(q+nn*.018)/.018,0,1)*.5+np.clip(fn(q+nn*.05)/.05,0,1)*.5,ps,Nl[s]); a_=a_*(.35+.65*cv)
        a_=np.clip(a_,0,1);ao[s]=a_
        for k,dy in enumerate(dyes):
            dye(dy); pt=L[nm][3] if nm!='cape' else None
            if nm=='cape': c,r,m=p.cape_paint(ps,nh,a_,Xt[s],(M[ti][s]*0+ (Nl[s]*(ps-A(0,1.5,.35))).sum(1)<0).astype(bool))
            else: c,r,m=chunks(lambda q,z,w_:pt(q,z,w_),ps,nh,a_)
            warm=ss(0,1,a_)[:,None]; tint=(A(.42,.32,.34) if g not in('Skin',) else A(.62,.34,.30)); c=c*(tint+(1-tint)*warm**.8)
            hl=np.clip(1-np.abs(0),0,1); cols[k][s]=np.clip(c,0,1)
        ro[s]=r;me[s]=m
    # tangent frame identical to three.js derivative tangents
    e1=V[F[:,1]]-V[F[:,0]];e2=V[F[:,2]]-V[F[:,0]];s1=U[F[:,1]]-U[F[:,0]];s2=U[F[:,2]]-U[F[:,0]]
    q0,q1,a0,a1=e1[ti],e2[ti],s1[ti],s2[ti]; q1p=np.cross(q1,Nl);q0p=np.cross(Nl,q0)
    Tn=q1p*a0[:,:1]+q0p*a1[:,:1];Bn=q1p*a0[:,1:]+q0p*a1[:,1:]
    k=1/np.sqrt(np.maximum((Tn**2).sum(1),(Bn**2).sum(1))+1e-30)[:,None];Tn*=k;Bn*=-k
    mt3=np.stack([Tn,Bn,Nl],2)+np.eye(3)*1e-6; m=norm(np.linalg.solve(mt3,Nh[...,None])[...,0]); m[:,2]=np.maximum(m[:,2],.1)
    idx=distance_transform_edt(~ok,return_distances=False,return_indices=True)
    def img(v): I=np.zeros((S,S,v.shape[1]),np.uint8);I[ok]=np.clip(v*255+.5,0,255);return Image.fromarray(I[idx[0],idx[1]])
    enc=lambda im,q:(lambda f:(im.save(f,'JPEG',quality=q,subsampling=0),f.getvalue())[1])(io.BytesIO())
    tx=dict(col=[enc(img(c),88) for c in cols],nrm=enc(img(norm(m)*.5+.5),90),orm=enc(img(np.stack([ao,ro,me],1)),84))
    print(g,len(F),'tris',at.chart_count,'charts',round(ok.mean(),2),'fill',round(time.time()-t0),'s',flush=True)
    return g,dict(V=V,N=N,U=U,F=F,part=J,cuv=X),tx
_O=dict(p.OUT);_S=dict(p.SK);_H=dict(p.HP); C=p.C
DYES=[{},
 dict(cloak='#2c4a52',cloakD='#14262f',cloakL='#4e7a7c',trim='#24424c',wool='#c4b08a',pants='#6a4a34',pantsS='#3a251b',wrap='#a89a7e',H=('#5a3518','#9a6428','#e0b05a'),K=('#e3ab86','#a85e48','#f6cda8','#dc6a58','#b9564c')),
 dict(cloak='#a8741f',cloakD='#573212',cloakL='#cf9a3c',trim='#4b301a',wool='#aa9c7e',woolS='#7f7157',pants='#3f4a52',pantsS='#22292f',wrap='#8f8468',H=('#120e10','#231a1c','#4a2f2a'),K=('#8a5638','#4f2a20','#b27a52','#a3452f','#7d3a30'))]
def dye(d):
    p.OUT.update(_O);p.SK.update(_S);p.HP.update(_H)
    for k,v in d.items():
        if k=='H': p.HP.update(zip(('root','mid','tip'),map(C,v)))
        elif k=='K': p.SK.update(zip(('base','deep','light','blush','lip'),map(C,v)))
        else: p.OUT[k]=C(v)
def eyes():
    n=28;m=40;V=[];U=[];F=[];J=[];N=[]
    for s in(1,-1):
        o=len(V)
        for i in range(n+1):
            t=np.pi*i/n*.62
            for j in range(m+1):
                f=2*np.pi*j/m; d=A(np.sin(t)*np.cos(f),np.sin(t)*np.sin(f),np.cos(t)); w=p.EYR@d if s>0 else (p.EYR@(d*A(-1,1,1)))*A(-1,1,1)
                V.append(p.toW(p.EC*A(s,1,1)+w*p.ER));N.append(w);r=np.sin(min(t,np.pi/2));U.append((.5+.49*r*np.cos(f),.5-.49*r*np.sin(f)));J.append(BI['eye'+('L' if s>0 else'R')])
        for i in range(n):
            for j in range(m):
                a=o+i*(m+1)+j;b=a+m+1;F+=[(a,b,b+1),(a,b+1,a+1)]
    J=np.array(J);j4=np.zeros((len(J),4),np.uint8);j4[:,0]=J;w4=np.zeros((len(J),4),np.float32);w4[:,0]=1
    return dict(V=np.array(V),N=np.array(N),U=np.array(U),F=np.array(F),J=j4,W=w4)
def iris(pal,S=1024):
    y,x=np.mgrid[0:S,0:S];x=(x+.5)/S*2-1;y=1-(y+.5)/S*2;x/=.98;y/=.98;r=np.hypot(x,y);th=np.arctan2(y,x); R=.60; q=r/R
    dk,md,lt=map(C,pal); L3=p.lerp; h=(S,S,3)
    sc=L3(np.broadcast_to(C('#f3e9dc'),h),C('#c79a86'),ss(.62,1.0,r)*.75); sc=L3(sc,C('#8d6a66'),ss(.15,.75,y)*.55)
    fib=.5+.5*np.sin(th*46+3*np.sin(th*7))*np.sin(th*29+1.3)
    ir=L3(np.broadcast_to(dk,h),md,np.clip(ss(.55,-.75,y/R)*.95+.12*fib,0,1)); ir=L3(ir,lt,np.clip(np.exp(-((q-.68)/.20)**2)*ss(.25,-.85,y/R)*(.72+.35*fib),0,1))
    ir=L3(ir,lt,.5*np.exp(-((q-.50)/.05)**2)*ss(.5,-.5,y/R)); ir=L3(ir,dk*.35,ss(.82,.99,q)); ir=L3(ir,C('#120a0a'),ss(.47,.42,q)); ir=ir*(1-.45*ss(.05,.62,y/R))[...,None]
    c=L3(sc,ir,ss(1.015,.975,q)); return Image.fromarray((np.clip(c,0,1)*255).astype(np.uint8))
EYES=[('#3a1c0c','#a85c1c','#f3b04a'),('#143038','#2f7684','#8fd0c4'),('#1f1410','#5b3a22','#b98a4e')]
K=1.6/3.9   # sculpt units to metres: 1.6 m to the crown
def glb(gs,path,variant=0,E=None):
    bufs=[];bv=[];ac=[];off=0
    def add(b,target=None):
        nonlocal off
        b=bytes(b); bv.append({k:v for k,v in dict(buffer=0,byteOffset=off,byteLength=len(b),target=target).items() if v is not None}); pad=-len(b)%4; bufs.append(b+b'\0'*pad); off+=len(b)+pad; return len(bv)-1
    def acc(a,ct,ty,tg=None,mm=False):
        d=dict(bufferView=add(a.tobytes(),tg),componentType=ct,count=len(a),type=ty)
        if mm:d.update(min=a.min(0).tolist(),max=a.max(0).tolist())
        ac.append(d);return len(ac)-1
    ims=[];tex=[];mats=[];mesh_=[];nodes=[]
    def im(b): ims.append(dict(bufferView=add(b),mimeType='image/jpeg'));tex.append(dict(source=len(ims)-1,sampler=0));return dict(index=len(tex)-1)
    for b in B: nodes.append(dict(name=b,translation=((JP[b]-(JP[PAR[b]] if PAR[b] else 0))*K).tolist()))
    for b in B:
        ch=[BI[c_] for c_ in B if PAR[c_]==b]
        if ch: nodes[BI[b]]['children']=ch
    ib=np.tile(np.eye(4,dtype=np.float32),(len(B),1,1))
    for b in B: ib[BI[b],3,:3]=-JP[b]*K
    sk=dict(joints=list(range(len(B))),inverseBindMatrices=acc(ib.reshape(-1,16),5126,'MAT4'),skeleton=0)
    top=[0]
    for g,d,t in gs:
        F=d['F'];at=dict(POSITION=acc((d['V']*K).astype(np.float32),5126,'VEC3',34962,True),NORMAL=acc(d['N'].astype(np.float32),5126,'VEC3',34962),TEXCOORD_0=acc(d['U'].astype(np.float32),5126,'VEC2',34962),JOINTS_0=acc(d['J'],5121,'VEC4',34962),WEIGHTS_0=acc(d['W'].astype(np.float32),5126,'VEC4',34962))
        ix=acc(F.astype(np.uint16 if len(d['V'])<65535 else np.uint32).reshape(-1),5123 if len(d['V'])<65535 else 5125,'SCALAR',34963)
        pb=dict(baseColorTexture=im(t['col'][variant]),metallicFactor=0. if 'orm' not in t else 1.,roughnessFactor=.2 if 'orm' not in t else 1.); m=dict(name=g,pbrMetallicRoughness=pb)
        if 'orm' in t: o=im(t['orm']);pb['metallicRoughnessTexture']=o;m['occlusionTexture']=o;m['normalTexture']=im(t['nrm'])
        if g=='Cloak': m['doubleSided']=True
        mats.append(m);mesh_.append(dict(name=g,primitives=[dict(attributes=at,indices=ix,material=len(mats)-1)]));nodes.append(dict(name=g,mesh=len(mesh_)-1,skin=0));top.append(len(nodes)-1)
    js=dict(asset=dict(version='2.0',generator='Project R keeper sculpt'),scene=0,scenes=[dict(nodes=top)],nodes=nodes,meshes=mesh_,materials=mats,textures=tex,images=ims,samplers=[dict(magFilter=9729,minFilter=9987)],skins=[sk],accessors=ac,bufferViews=bv,buffers=[dict(byteLength=off)])
    j=json.dumps(js,separators=(',',':')).encode();j+=b' '*(-len(j)%4);b=b''.join(bufs)
    open(path,'wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(b))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(b),0x004E4942)+b); print(path,round((28+len(j)+len(b))/1e6,2),'MB')
if __name__=='__main__':
    S=int(sys.argv[1]);nd=int(sys.argv[2]);only=sys.argv[3].split(',') if len(sys.argv)>3 else list(G)
    aogrid()
    if only!=['skin']:
     with get_context("spawn").Pool(4) as pool: res=pool.map(group,[(g,S,DYES[:nd]) for g in only],chunksize=1)
    else: res=[]
    old={}
    if len(only)<len(G): old={r[0]:r for r in pickle.load(open(CACHE+'res.pkl','rb'))}
    old.update({r[0]:r for r in res}); res=[old[g] for g in G if g in old]; pickle.dump(res,open(CACHE+'res.pkl','wb'))
    for g,d,_ in res: reskin(g,d)
    ey=[(lambda f:(iris(e).save(f,'JPEG',quality=92),f.getvalue())[1])(io.BytesIO()) for e in EYES[:nd]]
    res.append(('Eyes',eyes(),dict(col=ey)))
    glb(res,OUTD+'keeper_raw.glb')
    for k in range(1,nd):
        for g,d,t in res: open(OUTD+f'dye{k}_{g}.jpg','wb').write(t['col'][k])
    print({g:len(d['F']) for g,d,t in res},sum(len(d['F']) for _,d,_ in res))
