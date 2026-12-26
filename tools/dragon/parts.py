import numpy as np
from sdf import *
def n1(v): return v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
def hexc(h): 
    c=np.array([int(h[i:i+2],16) for i in (1,3,5)])/255.
    return c
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def mix(a,b,t): t=np.asarray(t)[...,None]; return a*(1-t)+b*t
HIDE=hexc('#665846');HIDE2=hexc('#857258');DARK=hexc('#38302a');BRONZE=hexc('#9c7546');BONE=hexc('#cdb893');BONE2=hexc('#8d7657');HORN=hexc('#40352c');GOLD=hexc('#e2a02c');LEATHER=hexc('#5b3d2b');LEATHER2=hexc('#8a5a36');PALE=hexc('#9a8a78')
EMBER=HIDE
def catmull(P,n):
    P=np.asarray(P,float);k=len(P)
    Q=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]])
    t=np.linspace(0,k-1-1e-9,n);i=t.astype(int);u=(t-i)[:,None]
    a,b,c,d=Q[i],Q[i+1],Q[i+2],Q[i+3]
    return .5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u**2+(-a+3*b-3*c+d)*u**3)
HB={'Head','Jaw','Lid.L','Lid.R'}
class M:
    def __init__(s,name): s.name=name;s.v=[];s.f=[];s.c=[];s.uv=[];s.w=[];s.n=0
    def add(s,v,f,c,w=None,uv=None):
        s.v.append(v);s.f.append(np.asarray(f)+s.n);s.n+=len(v)
        s.c.append(np.broadcast_to(c,(len(v),3)).copy());s.w.append(w)
        s.uv.append(uv if uv is not None else np.zeros((len(v),2)))
    def done(s):
        s.v=[toW(v) if w[0] in HB else v for v,w in zip(s.v,s.w)]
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
blade=lambda t:np.clip(np.sin(np.pi*np.clip(t,0,1)**.72),0,1)**.72*(1-.12*t)+.10*(1-t)
NC=np.c_[NECK[:,0]*0,NECK[:,:2]];NT=n1(np.gradient(NC,axis=0))
def neckat(u):   # 0 = skull, 1 = chest
    i=np.clip((1-u)*(len(NC)-1),0,len(NC)-1.001);k=int(i);f=i-k
    return NC[k]*(1-f)+NC[k+1]*f,n1(NT[k]*(1-f)+NT[k+1]*f),NECK[k,2]*(1-f)+NECK[k+1,2]*f
RX=np.array([1.,0,0])
def build():
    out=[];rng=np.random.default_rng(4)
    def horncol(t,g=None,base=.35):
        c=mix(HORN*.8,HORN*1.3,ss(0,base,t));c=mix(c,BONE2,ss(base*.7,.72,t));c=mix(c,BONE*1.05,ss(.62,1,t))
        return c if g is None else c*(.58+.42*g)[:,None]
    def horn(m,pts,r0,bone,n=30,nr=11,ridges=0,head=True,pw=.62,both=True):
        P=catmull(pts,n);th=np.linspace(0,1,n);rad=r0*(1-th)**pw*(1-.05*th)+.003
        g=lambda q:np.abs(np.sin(q**.85*np.pi*ridges))**.55 if ridges else np.ones_like(q)
        rad=rad*(1+.11*g(th)*(1-th*.75)) if ridges else rad
        v,f,t=tube(P,rad,nr);c=horncol(t,mix(g(t)[:,None],np.ones((len(t),1)),t*.7)[:,0] if ridges else None);m.add(v,f,c,(bone,))
        if both:m.add(*mirror(v,f),c,(bone,))
        return P,rad
    m=M('Horns')
    # main pair: out from the skull, then forward and up, like an aurochs
    P,rad=horn(m,[(.105,2.085,.865),(.225,2.120,.800),(.335,2.105,.830),(.405,2.075,.950),(.415,2.095,1.100),(.375,2.165,1.225)],.066,'Head',40,12,13)
    horn(m,[(.075,2.120,.880),(.105,2.195,.760),(.130,2.235,.620),(.140,2.245,.480)],.040,'Head',22,9,8)
    for p0,p1,p2,r_ in [((.150,1.975,.850),(.215,1.975,.760),(.250,1.995,.650),.027),((.155,1.890,.830),(.215,1.865,.750),(.245,1.860,.660),.024),((.125,1.840,.960),(.165,1.795,.900),(.185,1.775,.830),.019)]:horn(m,[p0,p1,p2],r_,'Head',10,7)
    horn(m,[(0,2.060,1.262),(0,2.105,1.272),(0,2.140,1.250)],.024,'Head',9,8,both=False)       # nasal horn
    out.append(m.done())
    # iron-bound gold ring on one main horn
    m=M('HornRings');k0=17;wd=.022;c0=P[k0];T=n1(P[k0+1]-P[k0-1]);r0=rad[k0]*1.05;N0=n1(np.cross(T,[0,1.,0]));B0=np.cross(T,N0)
    prof=[(-wd,.0),(-wd,.007),(-wd*.7,.011),(-wd*.45,.007),(0,.008),(wd*.45,.007),(wd*.7,.011),(wd,.007),(wd,.0)];nr=18;ph=np.linspace(0,2*np.pi,nr,endpoint=False)
    v=np.array([[c0+T*a+(N0*np.cos(q)+B0*np.sin(q))*(r0+h) for q in ph] for a,h in prof]).reshape(-1,3);f=gridf(len(prof),nr,wrap=True);a_,b_,c_=v[f[:,0]],v[f[:,1]],v[f[:,2]]
    if (np.cross(b_-a_,c_-a_)*((a_+b_+c_)/3-c0)).sum()<0:f=f[:,::-1]
    col=np.repeat(np.array([GOLD*(.5 if abs(abs(a)-wd*.45)<1e-6 else 1.) for a,h in prof]),nr,0);m.add(v,f,col,('Head',));out.append(m.done())
    # ---- tines: rows of bone spikes raked back along the nape, like the teeth of a harrow
    m=M('Crest')
    def tine(base,n_,back,L,r_,tag,flat=.62):
        o=n1(n_*.75+back*.95);side_=n1(np.cross(o,n_)) if np.linalg.norm(np.cross(o,n_))>1e-3 else np.array([1.,0,0])
        path=np.array([base-n_*.03+o*L*t+back*L*.30*t*t-n_*L*.06*np.sin(t*np.pi) for t in np.linspace(0,1,7)]);rad=r_*(1-np.linspace(0,1,7)**1.25)+.002;v,f,t=tube(path,rad,7)
        cp=path[np.clip((t*6).round().astype(int),0,6)];q=((v-cp)@side_)[:,None]*side_;v=v-q*(1-flat);return v,f,horncol(t,None,.45)
    A=[(q[1],q[0]) for q in NC[:,1:]];rng=np.random.default_rng(3)
    line=np.vstack([NC[:-3][::-1][:,[0,1,2]],np.c_[np.zeros(12),np.linspace(1.03,.93,12),np.linspace(.12,-.55,12)],np.c_[TAIL[2:,0]*0,TAIL[2:,0],TAIL[2:,1]]])
    dist=np.r_[0,np.cumsum(np.linalg.norm(np.diff(line,axis=0),axis=1))];LT=dist[-1]
    def at(s_): return np.array([np.interp(s_,dist,line[:,k]) for k in range(3)])
    def surf(s_,ang):
        p=at(s_);tg=n1(at(min(s_+.02,LT))-at(max(s_-.02,0)));up=n1(np.array([0,1.,0])-tg*tg[1]);d=up*np.cos(ang)+RX*np.sin(ang)
        q=p+d*np.linspace(0,.75,500)[:,None];i=np.argmax(ev(q,0)>0);b=q[i];return b,grad(b[None],k=0)[0],tg
    s_=.03
    while s_<LT-.10:       # centre row
        L=np.interp(s_,[0,.5,1.1,1.7,2.4,LT],[.22,.36,.34,.23,.17,.08]);b,n_,tg=surf(s_,0.);v,f,c=tine(b,n_,tg,L,L*.17,'c',.55);m.add(v,f,c,('spine',));s_+=L*.62
    for ang,s0,s1,k in [(.62,.07,1.25,.72),(1.12,.02,.85,.60)]:
        s_=s0
        while s_<s1:
            L=k*np.interp(s_,[0,.5,1.1,1.6],[.22,.34,.30,.19])*rng.uniform(.9,1.1);b,n_,tg=surf(s_,ang);v,f,c=tine(b,n_,tg,L,L*.165,'s',.6);m.add(v,f,c,('spine',));m.add(*mirror(v,f),c,('spine',));s_+=L*.80
    # elbow and tail weapons
    for sgn,(p0,p1,p2,r_) in enumerate([((.348,.60,.01),(.362,.665,-.075),(.366,.70,-.175),.030),((.302,.385,-.82),(.305,.43,-.89),(.308,.445,-.97),.022)]):
        v,f,t=tube(catmull([p0,p1,p2],8),r_*(1-np.linspace(0,1,8)**1.3)+.002,7);b_='ForeB' if sgn==0 else 'HindB';m.add(v,f,horncol(t),(b_+'.L',));m.add(*mirror(v,f),horncol(t),(b_+'.R',))
    out.append(m.done())
    m=M('TailTines')
    for x0,z0,dx,dz,L,r_ in [(.010,-2.99,.55,-.75,.34,.034),(.018,-2.86,.80,-.52,.30,.030),(.022,-2.70,.86,-.45,.23,.026)]:
        y0=np.interp(-z0,-TAIL[:,1],TAIL[:,0]);d=n1(np.array([dx,.12,dz]));path=np.array([[x0,y0,z0]+d*L*t+np.array([-.22*L*t*t,.10*L*t*t,-.16*L*t*t]) for t in np.linspace(0,1,9)])
        v,f,t=tube(path,r_*(1-np.linspace(0,1,9)**1.6)+.002,7);c=horncol(t,None,.25);m.add(v,f,c,('Tail7',));m.add(*mirror(v,f),c,('Tail7',))
    path=np.array([[0,.70+.03*t,-3.04-.36*t] for t in np.linspace(0,1,9)]);v,f,t=tube(path,.038*(1-np.linspace(0,1,9)**1.7)+.002,8);m.add(v,f,horncol(t,None,.25),('Tail7',));out.append(m.done())
    # ---- claws
    m=M('Claws')
    def claw(p,d,L,r,b,drop=.30):
        d=n1(np.array(d,float));path=np.array([np.array(p)+d*L*t+np.array([0,.22*L*np.sin(t*np.pi)-drop*L*t*t,0]) for t in np.linspace(0,1,7)]);v,f,t=tube(path,r*(1-np.linspace(0,1,7)**1.8)*.95+.002,8);c=horncol(t,None,.3)*.9;m.add(v,f,c,(b+'.L',));m.add(*mirror(v,f),c,(b+'.R',))
    for i in range(3):
        o=i-1.;claw((.358+o*.117,.062,.500-abs(o)*.042),(o*.28,.0,1),.135,.034,'ForeToe');claw((.312+o*.102,.056,-.415-abs(o)*.038),(o*.28,.0,1),.115,.030,'HindToe')
    claw((1.180,2.135,.165),(.30,.55,.78),.26,.036,'Hand',-.05)
    for j in range(4):
        e=n1(F[j][-1]-F[j][-4]);v,f,t=tube(np.array([F[j][-1]-e*.03+e*.13*q+np.array([0,-.03*q*q,0]) for q in np.linspace(0,1,5)]),.017*(1-np.linspace(0,1,5)**1.6)+.002,6);m.add(v,f,horncol(t),(f'Fin{j}b.L',));m.add(*mirror(v,f),horncol(t),(f'Fin{j}b.R',))
    out.append(m.done())
    # ---- eyes
    m=M('Eyes');n=22;k=11;ph=np.linspace(0,np.pi*.62,k);th=np.linspace(0,2*np.pi,n,endpoint=False);PP,TH=np.meshgrid(ph,th,indexing='ij')
    loc=np.stack([np.sin(PP)*np.cos(TH),np.sin(PP)*np.sin(TH),np.cos(PP)],-1).reshape(-1,3);v=EC+ER*(loc[:,:1]*EU+loc[:,1:2]*EV+loc[:,2:]*EF)
    uv=.5+.5*np.stack([(PP/(np.pi*.62))*np.cos(TH),(PP/(np.pi*.62))*np.sin(TH)],-1).reshape(-1,2);f=gridf(k,n,wrap=True);a,b,c_=v[f[:,0]],v[f[:,1]],v[f[:,2]]
    good=((np.cross(b-a,c_-a))*((a+b+c_)/3-EC)).sum(1);f=np.where(good[:,None]<0,f[:,::-1],f);m.add(v,f,np.ones(3),('Head',),uv);v2,f2=mirror(v,f);uv2=uv.copy();uv2[:,0]=1-uv2[:,0];m.add(v2,f2,np.ones(3),('Head',),uv2);out.append(m.done())
    m=M('EyeRims');nr=36;q=np.linspace(0,2*np.pi,nr,endpoint=False);top=.5+.5*np.sin(q)
    pts=[]
    for g in q:
        lo,hi=0.,.1
        for _ in range(26):
            md=(lo+hi)/2;lo,hi=(md,hi) if eyeop(md*np.cos(g),md*np.sin(g))<0 else (lo,md)
        pts.append((lo*np.cos(g),lo*np.sin(g)))
    pts=np.array(pts)
    for _ in range(2):pts=.25*np.roll(pts,1,0)+.5*pts+.25*np.roll(pts,-1,0)
    x,y=pts.T;w=np.sqrt((ER+.003)**2-x*x-y*y);C=EC+x[:,None]*EU+y[:,None]*EV+w[:,None]*EF
    T=n1(np.roll(C,-1,0)-np.roll(C,1,0));N=n1(C-EC);S_=np.cross(T,N);r=.0052+.0040*top**1.4+.003*np.abs(np.cos(q))**6;cs=np.linspace(0,2*np.pi,6,endpoint=False)
    v=(C[:,None]+(N[:,None]*np.cos(cs)[None,:,None]*.8+S_[:,None]*np.sin(cs)[None,:,None])*r[:,None,None]).reshape(-1,3);f=np.array([t for i in range(nr) for j in range(6) for t in ((i*6+j,i*6+(j+1)%6,((i+1)%nr)*6+(j+1)%6),(i*6+j,((i+1)%nr)*6+(j+1)%6,((i+1)%nr)*6+j))])
    a,b=v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]];ce=np.repeat(C,6,0)[f[:,0]]
    if (np.cross(a,b)*(v[f[:,0]]-ce)).sum()<0:f=f[:,::-1]
    m.add(v,f,DARK*.7,('Head',));m.add(*mirror(v,f),DARK*.7,('Head',));out.append(m.done())
    m=M('Lids');R=ER*1.025;nu,nv=7,12;PP,QQ=np.meshgrid(np.linspace(0,np.pi*.60,nu),np.linspace(0,np.pi,nv),indexing='ij');loc=np.stack([np.cos(QQ),np.sin(QQ)*np.cos(PP),-np.sin(QQ)*np.sin(PP)],-1).reshape(-1,3)
    v=EC+R*(loc[:,:1]*EU+loc[:,1:2]*EV+loc[:,2:]*EF);f=gridf(nu,nv);a,b,c_=v[f[:,0]],v[f[:,1]],v[f[:,2]];good=((np.cross(b-a,c_-a))*((a+b+c_)/3-EC)).sum(1);f=np.where(good[:,None]<0,f[:,::-1],f)
    c=mix(DARK*.6,HIDE*.8,ss(0,.2,(PP/(np.pi*.6)).ravel()));m.add(v,f,c,('Lid.L',));m.add(*mirror(v,f),c,('Lid.R',));out.append(m.done())
    # ---- tongue and teeth
    m=M('Mouth');tt=np.linspace(0,1,9);path=np.stack([tt*0,1.902+.010*np.sin(tt*2.6)-.008*tt,1.03+.25*tt],1);v,f,t=tube(path,.028*np.sqrt(np.clip(1-(tt*.97)**5,0,1)),9);cy=np.interp(v[:,2],path[:,2],path[:,1]);v[:,1]=cy+(v[:,1]-cy)*.32;v[:,0]*=1.35;m.add(v,f,mix(hexc('#4a2428'),hexc('#7d4243'),ss(0,1,t)),('Jaw',))
    def tooth(x,y,z,dx,L,r,b):
        p=np.array([[x+dx*t*abs(L),y+L*t,z-.16*abs(L)*t*t] for t in np.linspace(0,1,5)]);v,f,t=tube(p,r*(1-np.linspace(0,1,5)**1.7)+.0012,6);c=mix(BONE2,BONE*1.12,ss(0,.6,t));m.add(v,f,c,(b,));m.add(*mirror(v,f),c,(b,))
    wx=lambda z:np.interp(z,[1.02,1.285,1.35],[.118,.078,.030])
    for z_,L in [(1.330,.040),(1.292,.070),(1.245,.036),(1.205,.044),(1.165,.034),(1.125,.040),(1.085,.028)]:tooth(wx(z_),mouthline(z_)+.010,z_,.10,-L,.0085+L*.055,'Head')
    for z_,L in [(1.312,.056),(1.268,.042),(1.225,.032),(1.185,.034),(1.145,.028)]:tooth(wx(z_)-.012,mouthline(z_)-.014,z_,.16,L,.0075+L*.055,'Jaw')
    out.append(m.done());out+=wings();return out
WR=np.array(W_WRI)
F=[catmull([WR,(1.86,2.50,.16),(2.62,2.54,-.20),(3.30,2.20,-.98)],24),
   catmull([WR,(1.78,2.34,-.38),(2.34,2.24,-1.06),(2.66,1.86,-1.86)],24),
   catmull([WR,(1.44,2.14,-.56),(1.72,1.94,-1.34),(1.80,1.56,-2.12)],24),
   catmull([WR,(1.10,1.96,-.46),(1.06,1.72,-1.12),(1.00,1.36,-1.74)],24)]
ARM=catmull([WR,(.86,1.92,-.12),W_ELB,(.36,1.42,-.36),(.17,1.18,-.48),(.12,1.10,-.62),(.10,1.06,-.76)],24)
def wings():
    m=M('Wings');fm=M('Fingers')
    curves=F+[ARM];NT,NS=14,11
    prev=0;nP=len(curves)-1
    for j in range(nP):
        A,B=curves[j],curves[j+1];tt=np.linspace(0,1,NT);tt=np.linspace(0,1,NT)**.85;ii=tt*23
        ip=lambda C:np.stack([np.interp(ii,np.arange(24),C[:,k]) for k in range(3)],1)
        a,b=ip(A),ip(B);S=np.linspace(0,1,NS)
        P=a[:,None]*(1-S)[None,:,None]+b[:,None]*S[None,:,None]
        # convex lobes past the finger tips
        dirv=n1((a[-1]-a[-6])*(1-S)[:,None]+(b[-1]-b[-6])*S[:,None]) if j<nP-1 else n1((a[-1]-a[-6])[None]*np.ones((NS,1))*.8+np.array([-.1,-.06,-.5])*S[:,None])
        bul=np.sin(np.pi*S)**.62;chord=np.linalg.norm(a[-1]-b[-1])
        P=P+dirv[None]*(-bul*chord*.34)[None,:,None]*(ss(.25,1,tt)**1.2)[:,None,None]
        # billow
        du=np.gradient(P,axis=0);dv=np.gradient(P,axis=1);N=np.cross(du,dv);N[0]=N[1];N=n1(N);N*=np.where(N[...,1:2]<0,-1,1)
        width=np.linalg.norm(a-b,axis=1)[:,None]
        P=P+N*(np.sin(np.pi*S)[None]*width*.12*(1-.35*tt[:,None]))[...,None]
        du=np.gradient(P,axis=0);dv=np.gradient(P,axis=1);N=np.cross(du,dv);N[0]=N[1];N=n1(N);N*=np.where(N[...,1:2]<0,-1,1)
        h=(.0055+.009*ss(.90,1,tt)[:,None]*np.ones(NS)[None])[...,None]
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
        t=np.linspace(0,1,24);r=(.046,.038,.034,.031)[j]*(1-.70*t**.9)*(1+.18*np.exp(-((t-.36)/.06)**2));v,f,tc=tube(F[j][::2],r[::2],7)
        c=mix(HIDE*.8,DARK*1.2,ss(0,.35,tc));c=mix(c,BONE2,ss(.70,1.,tc));m2=('finger',j)
        fm.add(v,f,c,m2+(tc,1));fm.add(*mirror(v,f),c,m2+(tc,-1))
    return [m.done(),fm.done()]
