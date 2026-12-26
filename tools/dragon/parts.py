import numpy as np
from sdf import *
def n1(v): return v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
def hexc(h): 
    c=np.array([int(h[i:i+2],16) for i in (1,3,5)])/255.
    return c
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def mix(a,b,t): t=np.asarray(t)[...,None]; return a*(1-t)+b*t
CORAL=hexc('#ff7658');ROSE=hexc('#dc3a68');CREAM=hexc('#ffeccb');GOLD=hexc('#ffbf2f');PLUM=hexc('#54276b');TEAL=hexc('#12aab0');DTEAL=hexc('#0d5f86');LEAF=hexc('#7ccb4e');PEACH=hexc('#ffc08a');AMBER=hexc('#ff8a2a')
def catmull(P,n):
    P=np.asarray(P,float);k=len(P)
    Q=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]])
    t=np.linspace(0,k-1-1e-9,n);i=t.astype(int);u=(t-i)[:,None]
    a,b,c,d=Q[i],Q[i+1],Q[i+2],Q[i+3]
    return .5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u**2+(-a+3*b-3*c+d)*u**3)
class M:
    def __init__(s,name): s.name=name;s.v=[];s.f=[];s.c=[];s.uv=[];s.w=[];s.n=0
    def add(s,v,f,c,w=None,uv=None):
        s.v.append(v);s.f.append(np.asarray(f)+s.n);s.n+=len(v)
        s.c.append(np.broadcast_to(c,(len(v),3)).copy());s.w.append(w)
        s.uv.append(uv if uv is not None else np.zeros((len(v),2)))
    def done(s):
        return dict(name=s.name,v=np.vstack(s.v),f=np.vstack(s.f),c=np.vstack(s.c),uv=np.vstack(s.uv),w=s.w,sizes=[len(a) for a in s.v])
def gridf(nu,nv,off=0,wrap=False):
    f=[]
    for i in range(nu-1):
        for j in range(nv if wrap else nv-1):
            a=i*nv+j;b=i*nv+(j+1)%nv;c=a+nv;d=b+nv
            f+=[(a,b,d),(a,d,c)]
    return np.array(f)+off
def fixwind(v,f):
    # closed solid: make signed volume positive
    a,b,c=v[f[:,0]],v[f[:,1]],v[f[:,2]]
    return f if (a*np.cross(b,c)).sum()>0 else f[:,::-1]
def tube(path,rad,nr=12,ridge=None,flat=None):
    n=len(path);T=n1(np.gradient(path,axis=0))
    N=np.zeros_like(path);a=np.array([0,1.,0]) if abs(T[0][1])<.9 else np.array([1.,0,0])
    N[0]=n1(np.cross(T[0],a))
    for i in range(1,n): N[i]=n1(N[i-1]-T[i]*N[i-1].dot(T[i]))
    B=np.cross(T,N);th=np.linspace(0,2*np.pi,nr,endpoint=False)
    r=np.asarray(rad)[:,None]*np.ones((1,nr))
    v=path[:,None]+(N[:,None]*np.cos(th)[None,:,None]+B[:,None]*np.sin(th)[None,:,None])*r[...,None]
    v=np.vstack([v.reshape(-1,3),path[0]-T[0]*rad[0]*.3,path[-1]+T[-1]*rad[-1]*.8])
    f=gridf(n,nr,wrap=True);k=n*nr
    e=[((j+1)%nr,j,k) for j in range(nr)]+[((n-1)*nr+j,(n-1)*nr+(j+1)%nr,k+1) for j in range(nr)]
    f=fixwind(v,np.vstack([f,e]))
    t=np.concatenate([np.repeat(np.linspace(0,1,n),nr),[0,1]])
    return v,f,t
def petal(base,out,up,L,W,curl=.5,cup=.25,th=.018,nu=8,nv=5,tip=.12,prof=None,wave=0.,seed=0):
    """sculpted petal solid. out: growth direction, up: face normal at base."""
    out=n1(np.asarray(out,float));up=np.asarray(up,float);up=n1(up-out*up.dot(out));side=np.cross(up,out)
    t=np.linspace(0,1,nu)**.92 if prof is not None else np.sin(np.linspace(0,.5,nu)*np.pi)**1.1;s=np.linspace(-1,1,nv)
    ang=curl*t                      # bends along the length, away from up
    dl=np.gradient(t)*L
    cx=np.cumsum(np.cos(ang)*dl)-dl[0];cy=-np.cumsum(np.sin(ang)*dl)
    w=W*np.where(t<.58,.42+.58*ss(-.1,.60,t),np.sqrt(np.clip(1-((t-.58)/.425)**2,0,1))) if prof is None else W*prof(t)
    S,Ti=np.meshgrid(s,np.arange(nu))
    ww=w[Ti];TT=t[Ti]
    # rounded tip with soft point
    pt=1-(np.abs(S)**2)*(.02+tip*.8)*ss(.45,1.,TT)
    c=base+out*(cx[Ti]*pt)[...,None]+up*(cy[Ti])[...,None]+side*(S*ww)[...,None]
    nrm=n1(up*np.cos(ang)[Ti][...,None]+out*np.sin(ang)[Ti][...,None])
    lift=cup*W*(S**2)*(1-.5*TT)-.10*W*np.exp(-(S/.22)**2)*(1-TT)+wave*W*np.sin(TT*5+seed)*S
    c=c+nrm*lift[...,None]
    thk=th*(1-.55*np.abs(S)**3)*(1-.45*TT)
    A=c+nrm*(thk*.6)[...,None];B=c-nrm*(thk)[...,None]
    v=np.vstack([A.reshape(-1,3),B.reshape(-1,3)]);k=nu*nv
    f=[gridf(nu,nv),gridf(nu,nv,k)[:,::-1]]
    ring=[i*nv for i in range(nu)]+[(nu-1)*nv+j for j in range(1,nv)]+[i*nv+nv-1 for i in range(nu-2,-1,-1)]+[j for j in range(nv-2,0,-1)]
    q=[]
    for a,b in zip(ring,ring[1:]+ring[:1]): q+=[(a,b,b+k),(a,b+k,a+k)]
    f=fixwind(v,np.vstack(f+[np.array(q)]))
    return v,f,np.tile(TT.ravel(),2),np.tile(S.ravel(),2),np.repeat([0,1],k)
def mirror(v,f): return v*np.array([-1,1,1]),f[:,::-1]
def petalcol(t,s,side,layer=0):
    c=mix(ROSE*.92,AMBER,ss(.0,.24,t));c=mix(c,GOLD,ss(.16,.52,t));c=mix(c,hexc('#ffe9a0'),ss(.72,1.,t)*.85)
    c=mix(c,c*np.array([.95,.74,.62]),np.exp(-(s/.13)**2)*(1-t)*.8)
    c=mix(c,c*np.array([1.,.80,.70]),side*.75)
    return c
# ruff ring frame
RC=np.array([0,1.13,.415]);RA=n1(np.array([0,.86,.44]));RX=np.array([1.,0,0]);RF=np.cross(RX,RA) # RF points forward/down?
if RF[2]<0: RF=-RF
def build():
    out=[]
    rng=np.random.default_rng(4)
    # ---- ruff
    m=M('Ruff')
    for layer,(n,L,W,r,h,el,ph,cu) in enumerate([(12,.50,.158,.19,-.045,-.08,0.,.60),(11,.385,.138,.185,.045,.20,.5,.66),(9,.25,.112,.175,.115,.50,0.,.60)]):
        for i in range(n):
            a=2*np.pi*(i+ph)/n        # 0 = back of neck
            d=RX*np.sin(a)-RF*np.cos(a)
            fr=.5-.5*np.cos(a)         # 1 at front
            l=L*(1-.36*fr)*(1+rng.uniform(-.045,.045));w=W*(1-.16*fr)
            e=el+rng.uniform(-.05,.05)-.10*fr
            o=d*np.cos(e)+RA*np.sin(e);u=RA*np.cos(e)-d*np.sin(e)
            b=RC+RA*h+d*r
            v,f,t,s,sd=petal(b,o,u,l,w,curl=cu+rng.uniform(-.08,.08),cup=.30,th=.021,wave=.05,seed=i*2.1)
            m.add(v,f,petalcol(t,s,sd,layer),('ruff',a))
    out.append(m.done())
    # ---- horns: ram curls, log spiral that swings outward
    m=M('Horns')
    th=np.linspace(0,1,38)
    A=np.radians(58)+th*np.radians(262)
    R=.262*np.exp(-.62*th)
    z=.40+.10*th+R*np.cos(A);y=1.685+.02*th+R*np.sin(A)
    P=np.stack([.165+.40*th**.95,y,z],1)
    rad=.094*(1-th)**.70+.010
    rad*=1+.075*np.abs(np.sin(th**.85*np.pi*9))**.7*(1-th*.6)
    v,f,t=tube(P,rad,11)
    c=mix(hexc('#e58a62'),hexc('#ffdca8'),ss(0,.16,t));c=mix(c,CREAM,ss(.2,.6,t));c=mix(c,hexc('#ff9f7a'),ss(.72,1,t))
    g=np.abs(np.sin(t**.85*np.pi*9))**.7;c=c*(1-.20*(1-g)*(1-t*.6))[:,None]
    m.add(v,f,c,('Head',));m.add(*mirror(v,f),c,('Head',))
    out.append(m.done())
    # ---- bronze horn rings: the bonded-dragon keepsake, a separate swappable piece
    m=M('HornRings')
    for k0,wd in ((21,.030),):
        c0=P[k0];T=n1(P[k0+1]-P[k0-1]);r0=rad[k0]*1.03;N0=n1(np.cross(T,[0,1.,0]));B0=np.cross(T,N0)
        prof=[(-wd,.000),(-wd,.013),(-wd*.72,.019),(-wd*.45,.013),(0,.016),(wd*.45,.013),(wd*.72,.019),(wd,.013),(wd,.0)]
        nr=18;ph=np.linspace(0,2*np.pi,nr,endpoint=False)
        v=np.array([[c0+T*a+(N0*np.cos(q)+B0*np.sin(q))*(r0+h+(.006*max(0,np.sin(q*7+np.sign(a+1e-9)*0)) if abs(a)<1e-9 else 0)) for q in ph] for a,h in prof]).reshape(-1,3)
        f=fixwind(v,gridf(len(prof),nr,wrap=True))
        a_,b_,c_=v[f[:,0]],v[f[:,1]],v[f[:,2]]
        if (np.cross(b_-a_,c_-a_)*((a_+b_+c_)/3-c0)).sum()<0:f=f[:,::-1]
        col=np.repeat(np.array([hexc('#c98a3c')*(.62 if abs(abs(a)-wd*.45)<1e-6 else 1.) for a,h in prof]),nr,0)
        m.add(v,f,col,('Head',));m.add(*mirror(v,f),col,('Head',))
    out.append(m.done())
    # ---- ears: teal leaves
    m=M('Ears')
    prof=lambda t:np.sin(np.pi*np.clip(t*.90+.085,0,1)**.80)**.95
    v,f,t,s,sd=petal(np.array([.255,1.665,.555]),[.90,.30,-.28],[-.10,.62,.77],.46,.120,curl=.55,cup=.85,th=.03,nu=10,nv=7,tip=.06,prof=prof)
    c=mix(CORAL,hexc('#ff9e78'),ss(.1,.5,t));c=mix(c,TEAL,ss(.42,.95,t));ins=mix(hexc('#ffb6a0'),hexc('#ffe3c0'),ss(.2,.9,t))
    c=mix(c,ins,(1-sd)*ss(.92,.62,np.abs(s))*ss(1.,.82,t));
    m.add(v,f,c,('Ear.L',));m.add(*mirror(v,f),c,('Ear.R',));out.append(m.done())
    # ---- back leaves (dorsal crest)
    m=M('Crest')
    sp=[(0,.00,.17),(0,-.17,.205),(0,-.35,.215),(0,-.54,.20),(0,-.73,.180),(0,-.91,.158),(0,-1.08,.137),(0,-1.245,.117),(0,-1.40,.098),(0,-1.54,.08)]
    for y,zz,L in sp:
        # put the base on the surface
        yy=np.linspace(1.4,.2,400);dd=ev(np.stack([yy*0,yy,yy*0+zz],1));y0=yy[np.argmax(dd<0)]
        nr=grad(np.array([[0,y0,zz]]))[0]
        o=n1(nr+np.array([0,.15,-.95]));sidev=np.array([1.,0,0])
        # upright blade: petal whose width lies along the spine
        v,f,t,s,sd=petal(np.array([0,y0-.025,zz+.02]),o,np.cross(sidev,o)*-1,L*1.25,L*.46,curl=.55,cup=.55,th=.030,nu=6,nv=5,tip=.10)
        c=mix(DTEAL,TEAL,ss(0,.5,t));c=mix(c,hexc('#7fe0c0'),ss(.5,1,t));c=mix(c,c*.80,sd)
        m.add(v,f,c,('spine',zz))
    out.append(m.done())
    # ---- claws
    m=M('Claws')
    def claw(p,d,L,r,b):
        d=n1(np.array(d,float));path=np.array([np.array(p)+d*L*t+np.array([0,-.30*L*t*t+.10*L*np.sin(t*np.pi),0]) for t in np.linspace(0,1,5)])
        v,f,t=tube(path,r*(1-np.linspace(0,1,5)**1.6)*.94+.004,7);c=mix(hexc('#ffd3a8'),hexc('#fff6e2'),ss(.1,.8,t))
        m.add(v,f,c,(b+'.L',));m.add(*mirror(v,f),c,(b+'.R',))
    for i in range(3):
        o=i-1.
        claw((.30+o*.100,.066,.560-abs(o)*.036),(o*.22,.02,1),.082,.038,'ForeToe');claw((.335+o*.092,.062,-.113-abs(o)*.034),(o*.22,.02,1),.076,.035,'HindToe')
    d=np.array([.25,.72,.62]);claw((.945,1.635,.155),d,.13,.034,'Hand')
    out.append(m.done())
    # ---- tail bloom: sepals, petals, lantern seed
    m=M('Bloom');T=np.array([0,1.10,-1.93]);ax=n1(np.array([0,.97,.25]));X=np.array([1.,0,0]);Y=np.cross(ax,X)
    for n,L,W,e,cu,h,ph in [(7,.33,.138,.40,.20,.02,0),(6,.25,.112,.86,-.18,.045,.5)]:
        for i in range(n):
            a=2*np.pi*(i+ph)/n;d=X*np.sin(a)+Y*np.cos(a);o=d*np.cos(e)+ax*np.sin(e);u=ax*np.cos(e)-d*np.sin(e)
            v,f,t,s,sd=petal(T+ax*h+d*.028,o,u,L,W,curl=cu,cup=.42,th=.017,nu=7,nv=5);m.add(v,f,petalcol(t,s,sd),('Tail7',))
    for i in range(5):
        a=2*np.pi*(i+.25)/5;d=X*np.sin(a)+Y*np.cos(a);o=d*np.cos(-.25)+ax*np.sin(-.25);u=ax*np.cos(-.25)-d*np.sin(-.25)
        v,f,t,s,sd=petal(T+ax*-.005+d*.02,o,u,.175,.055,curl=.7,cup=.5,th=.015,nu=5,nv=3);c=mix(DTEAL,hexc('#4fc9a0'),ss(0,1,t));m.add(v,f,c,('Tail7',))
    out.append(m.done())
    import trimesh
    m=M('Lantern');s=trimesh.creation.icosphere(2,1.);v=s.vertices*np.array([.082,.098,.082]);v=v+T+ax*.135;m.add(v,s.faces,np.array([1.,.86,.5]),('Tail7',));out.append(m.done())
    # ---- eyes, lids, tongue, teeth
    m=M('Eyes')
    n=22;k=11;ph=np.linspace(0,np.pi*.62,k);th=np.linspace(0,2*np.pi,n,endpoint=False)
    PP,TH=np.meshgrid(ph,th,indexing='ij')
    loc=np.stack([np.sin(PP)*np.cos(TH),np.sin(PP)*np.sin(TH),np.cos(PP)],-1).reshape(-1,3)
    v=EC+ER*(loc[:,:1]*EU+loc[:,1:2]*EV+loc[:,2:]*EF*1.0)
    uv=.5+.5*np.stack([(PP/(np.pi*.62))*np.cos(TH),(PP/(np.pi*.62))*np.sin(TH)],-1).reshape(-1,2)
    f=gridf(k,n,wrap=True);a,b,c_=v[f[:,0]],v[f[:,1]],v[f[:,2]]
    good=((np.cross(b-a,c_-a))*((a+b+c_)/3-EC)).sum(1);f=np.where(good[:,None]<0,f[:,::-1],f)
    m.add(v,f,np.ones(3),('Head',),uv);
    v2,f2=mirror(v,f);uv2=uv.copy();uv2[:,0]=1-uv2[:,0];m.add(v2,f2,np.ones(3),('Head',),uv2);out.append(m.done())
    # eyelid rim: one clean sweep around the opening, heavier over the top, with a small outer flick
    m=M('EyeRims');nr=44;ca,sa=np.cos(.12),np.sin(.12)
    def opv(x,y): return max((np.sqrt((x/.112)**2+((y+.004)/.116)**2)-1)*.112,y-(.078-.10*x-3.2*x*x))
    pts=[];top=[]
    for q in np.linspace(0,2*np.pi,nr,endpoint=False):
        lo,hi=0.,.2
        for _ in range(30):
            md=(lo+hi)/2;lo,hi=(md,hi) if opv(md*np.cos(q),md*np.sin(q))<0 else (lo,md)
        x,y=lo*np.cos(q),lo*np.sin(q);pts.append((x,y));top.append(.5+.5*np.sin(q))
    pts=np.array(pts);top=np.array(top)
    for _ in range(3):pts=.25*np.roll(pts,1,0)+.5*pts+.25*np.roll(pts,-1,0)
    u=ca*pts[:,0]-sa*pts[:,1];v_=sa*pts[:,0]+ca*pts[:,1];Rr=ER+.012;w=np.sqrt(np.maximum(Rr**2-u*u-v_*v_,1e-6))
    C=EC+u[:,None]*EU+v_[:,None]*EV+w[:,None]*EF
    T=n1(np.roll(C,-1,0)-np.roll(C,1,0));N=n1(C-EC);S_=np.cross(T,N);r=.0125+.0105*top**1.5
    cs=np.linspace(0,2*np.pi,7,endpoint=False)
    v=(C[:,None]+(N[:,None]*np.cos(cs)[None,:,None]*.85+S_[:,None]*np.sin(cs)[None,:,None])*r[:,None,None]).reshape(-1,3)
    f=np.array([t for i in range(nr) for j in range(7) for t in ((i*7+j,i*7+(j+1)%7,((i+1)%nr)*7+(j+1)%7),(i*7+j,((i+1)%nr)*7+(j+1)%7,((i+1)%nr)*7+j))])
    a,b=v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]];ce=np.repeat(C,7,0)[f[:,0]]
    if (np.cross(a,b)*(v[f[:,0]]-ce)).sum()<0:f=f[:,::-1]
    m.add(v,f,PLUM*.78,('Head',));m.add(*mirror(v,f),PLUM*.78,('Head',))
    i0=int(np.argmin(np.abs(np.linspace(0,2*np.pi,nr,endpoint=False)-.45)));d=n1(EU*.9+EV*.42-EF*.30);path=np.array([C[i0]-d*.01+d*.075*t+EV*.016*t*t for t in np.linspace(0,1,6)])
    v,f,t=tube(path,.017*(1-np.linspace(0,1,6)**1.3)+.002,7);m.add(v,f,PLUM*.78,('Head',));m.add(*mirror(v,f),PLUM*.78,('Head',))
    out.append(m.done())
    m=M('Lids');R=ER*1.035
    nu,nv=7,12;p=np.linspace(np.pi*.5,np.pi*.98,nu);q=np.linspace(0,np.pi,nv)
    # quarter-shell parked behind the brow; bone rolls it forward about EU
    PP,QQ=np.meshgrid(np.linspace(0,np.pi*.60,nu),q,indexing='ij')
    loc=np.stack([np.cos(QQ),np.sin(QQ)*np.cos(PP),-np.sin(QQ)*np.sin(PP)],-1).reshape(-1,3)
    v=EC+R*(loc[:,:1]*EU+loc[:,1:2]*EV+loc[:,2:]*EF);f=gridf(nu,nv);a,b,c_=v[f[:,0]],v[f[:,1]],v[f[:,2]]
    good=((np.cross(b-a,c_-a))*((a+b+c_)/3-EC)).sum(1);f=np.where(good[:,None]<0,f[:,::-1],f)
    c=mix(PLUM*1.1,CORAL*np.array([.97,.86,.9]),ss(0,.12,(PP/(np.pi*.6)).ravel()))
    m.add(v,f,c,('Lid.L',));m.add(*mirror(v,f),c,('Lid.R',));out.append(m.done())
    m=M('Mouth')
    path=np.array([[0,1.425+.035*np.sin(t*2.6),.79+.32*t] for t in np.linspace(0,1,12)]);path[:,1]-=np.linspace(0,.028,12)
    v,f,t=tube(path,.060*np.sqrt(np.clip(1-(np.linspace(0,1,12)*.97)**5,0,1)),12);cy=np.interp(v[:,2],path[:,2],path[:,1]);v[:,1]=cy+(v[:,1]-cy)*.42;v[:,0]*=1.45
    m.add(v,f,mix(hexc('#d8436a'),hexc('#ff8296'),ss(0,1,t)),('Jaw',))
    for xx,zz,L in [(.104,1.082,.056)]:
        path=np.array([[xx,1.492-L*t,zz+.008*t] for t in np.linspace(0,1,7)])
        v,f,t=tube(path,.0215*(1-np.linspace(0,1,7)**1.7)+.003,9);m.add(v,f,hexc('#fff8ea'),('Head',));m.add(*mirror(v,f),hexc('#fff8ea'),('Head',))
    out.append(m.done())
    out+=wings()
    return out
WR=np.array(W_WRI)
F=[catmull([WR,(1.24,1.80,.10),(1.56,1.86,-.06),(1.84,1.80,-.32)],24),
   catmull([WR,(1.22,1.70,-.18),(1.48,1.66,-.52),(1.66,1.50,-.90)],24),
   catmull([WR,(1.08,1.58,-.30),(1.20,1.46,-.72),(1.25,1.26,-1.12)],24),
   catmull([WR,(.90,1.50,-.26),(.86,1.35,-.62),(.82,1.16,-.98)],24)]
ARM=catmull([WR,(.72,1.51,-.03),W_ELB,(.32,1.20,-.10),(.17,1.06,-.20),(.13,1.04,-.36),(.12,1.02,-.46)],24)
def wings():
    m=M('Wings');fm=M('Fingers')
    curves=F+[ARM];NT,NS=13,9
    prev=0;nP=len(curves)-1
    for j in range(nP):
        A,B=curves[j],curves[j+1];tt=np.linspace(0,1,NT);tt=np.linspace(0,1,NT)**.85;ii=tt*23
        ip=lambda C:np.stack([np.interp(ii,np.arange(24),C[:,k]) for k in range(3)],1)
        a,b=ip(A),ip(B);S=np.linspace(0,1,NS)
        P=a[:,None]*(1-S)[None,:,None]+b[:,None]*S[None,:,None]
        # convex lobes past the finger tips
        dirv=n1((a[-1]-a[-6])*(1-S)[:,None]+(b[-1]-b[-6])*S[:,None]) if j<nP-1 else n1((a[-1]-a[-6])[None]*np.ones((NS,1))*.8+np.array([-.1,-.1,-.5])*S[:,None])
        bul=np.sin(np.pi*S)**.62;chord=np.linalg.norm(a[-1]-b[-1])
        P=P+dirv[None]*(bul*chord*.44)[None,:,None]*(ss(.25,1,tt)**1.2)[:,None,None]
        # billow
        du=np.gradient(P,axis=0);dv=np.gradient(P,axis=1);N=np.cross(du,dv);N[0]=N[1];N=n1(N);N*=np.where(N[...,1:2]<0,-1,1)
        width=np.linalg.norm(a-b,axis=1)[:,None]
        P=P+N*(np.sin(np.pi*S)[None]*width*.13*(1-.35*tt[:,None]))[...,None]
        du=np.gradient(P,axis=0);dv=np.gradient(P,axis=1);N=np.cross(du,dv);N[0]=N[1];N=n1(N);N*=np.where(N[...,1:2]<0,-1,1)
        h=(.0065+.010*ss(.90,1,tt)[:,None]*np.ones(NS)[None])[...,None]
        top,bot=P+N*h,P-N*h;k=NT*NS
        v=np.vstack([top.reshape(-1,3),bot.reshape(-1,3)])
        f=[gridf(NT,NS),gridf(NT,NS,k)[:,::-1]];e=[]
        for s in range(NS-1): a_=(NT-1)*NS+s;e+=[(a_,a_+1,a_+1+k),(a_,a_+1+k,a_+k)]
        # orient by normal
        f0=f[0];q=np.cross(v[f0[:,1]]-v[f0[:,0]],v[f0[:,2]]-v[f0[:,0]])
        if (q*N.reshape(-1,3)[f0[:,0]]).sum()<0: f=[f[0][:,::-1],f[1][:,::-1]];
        e=np.array(e);q=np.cross(v[e[:,1]]-v[e[:,0]],v[e[:,2]]-v[e[:,0]]);dd=np.repeat(dirv[:-1],2,axis=0)
        if (q*dd).sum()<0:e=e[:,::-1]
        ff=np.vstack(f+[e]);SS=np.tile(np.tile(S,NT),2);TT=np.tile(np.repeat(tt,NS),2);sd=np.repeat([0,1],k)
        uv=np.stack([(j+.012+SS*.976)/4,.006+TT*.488+sd*.5],1)
        m.add(v,ff,np.ones(3),('wing',j,SS,TT,1),uv);v2,f2=mirror(v,ff);m.add(v2,f2,np.ones(3),('wing',j,SS,TT,-1),uv)
    for j in range(4):
        t=np.linspace(0,1,24);r=(.036,.031,.028,.025)[j]*(1-.70*t**.9)*(1+.18*np.exp(-((t-.36)/.06)**2));v,f,tc=tube(F[j][::2],r[::2],7)
        c=mix(CORAL,ROSE,ss(0,.35,tc));c=mix(c,GOLD,ss(.45,.95,tc));m2=('finger',j)
        fm.add(v,f,c,m2+(tc,1));fm.add(*mirror(v,f),c,m2+(tc,-1))
    return [m.done(),fm.done()]
