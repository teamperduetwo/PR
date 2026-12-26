"""Hand-placed painting for the Marigale, evaluated at any point of the sculpt."""
import numpy as np
from numba import njit,prange
from sdf import *;from parts import *
from scipy.spatial import cKDTree
SP=np.array([(1.50,1.24),(1.46,1.00),(1.385,.78),(1.24,.52),(1.06,.24),(1.01,-.08),(.97,-.45),(.88,-.84),(.755,-1.24),(.61,-1.68),(.53,-2.12),(.54,-2.54),(.63,-2.90),(.70,-3.06)])
SC=catmull(np.c_[SP[:,0]*0,SP],700);ST=n1(np.gradient(SC,axis=0));SV=np.cross(ST,[1.,0,0])
if SV[250][1]>0:SV=-SV
_k=cKDTree(SC);SL=np.r_[0,np.cumsum(np.linalg.norm(np.diff(SC,axis=0),axis=1))]
def spine(P): _,i=_k.query(P);d=n1(P-SC[i]);return SL[i],(d*SV[i]).sum(1),i
@njit(parallel=True,cache=True)
def cells(P,f):
    """3D cellular pattern: distance to the border between scales, and a per-scale random value"""
    n=len(P);e=np.empty(n);r=np.empty(n)
    def hsh(a,b,c,k):
        q=np.sin(a*127.1+b*311.7+c*74.7+k*19.19)*43758.5453;return q-np.floor(q)
    for i in prange(n):
        x=P[i,0]*f;y=P[i,1]*f;z=P[i,2]*f;ix=np.floor(x);iy=np.floor(y);iz=np.floor(z);d1=9.;d2=9.;rr=0.
        for a in range(-1,2):
            for b in range(-1,2):
                for c in range(-1,2):
                    u=ix+a;v=iy+b;w=iz+c;dx=u+.5+.62*(hsh(u,v,w,0.)-.5)-x;dy=v+.5+.62*(hsh(u,v,w,1.)-.5)-y;dz=w+.5+.62*(hsh(u,v,w,2.)-.5)-z;d=np.sqrt(dx*dx+dy*dy+dz*dz)
                    if d<d1:d2=d1;d1=d;rr=hsh(u,v,w,3.)
                    elif d<d2:d2=d
        e[i]=d2-d1;r[i]=rr
    return e,r
def dots(P,L):
    m=np.zeros(len(P));A=np.c_[np.abs(P[:,0]),P[:,1:]]
    for x,y,z,r in L:m=np.maximum(m,ss(r*1.12,r*.86,np.linalg.norm(A-np.array([x,y,z]),axis=1)))
    return m
def region(P): return ev(P,2),ev(P,3),ev(P,4)
@njit(parallel=True,cache=True)
def vnoise(P,f):
    n=len(P);o=np.empty(n)
    def h(a,b,c):
        q=np.sin(a*127.1+b*311.7+c*74.7)*43758.5453;return q-np.floor(q)
    for i in prange(n):
        t=0.;am=.5;ff=f
        for k in range(4):
            x=P[i,0]*ff+k*7.3;y=P[i,1]*ff;z=P[i,2]*ff;a=np.floor(x);b=np.floor(y);c=np.floor(z);u=x-a;v=y-b;w=z-c;u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w)
            l=lambda p,q,r:p+(q-p)*r
            t+=am*l(l(l(h(a,b,c),h(a+1,b,c),u),l(h(a,b+1,c),h(a+1,b+1,c),u),v),l(l(h(a,b,c+1),h(a+1,b,c+1),u),l(h(a,b+1,c+1),h(a+1,b+1,c+1),u),v),w);am*=.5;ff*=2.03
        o[i]=t/.9375
    return o
SCARS=[((.40,1.16,.34),(.385,.80,.05)),((.41,1.08,.40),(.40,.76,.14)),((.36,1.20,.24),(.37,.86,-.05)),((.27,1.05,-.46),(.36,.72,-.62))]   # left side only
def scar(P,L=SCARS,r=.013):
    m=np.zeros(len(P))
    for a,b in L:
        a,b=np.array(a),np.array(b);t=np.clip((P-a)@(b-a)/((b-a)@(b-a)),0,1);q=P-(a+(b-a)*t[:,None]);q[:,0]*=.25;m=np.maximum(m,ss(r*1.3,r*.2,np.linalg.norm(q,axis=1)+.004*np.sin(t*40))*ss(0,.12,t)*ss(1,.85,t))
    return m*(P[:,0]>0)
def layers(P):
    s,ven,i=spine(P);dT,dL,dW=region(P);isL=ss(.03,-.02,dL-dT);isW=ss(.02,-.03,dW-np.minimum(dT,dL))
    back=ss(.05,-.45,ven)*(1-isL)*(1-isW);b=ss(.62,.74,ven)*(1-isL)*(1-isW)*ss(-2.6,-2.0,P[:,2]);return s,ven,isL,isW,back,b
def body(P,N):
    s,ven,isL,isW,back,b=layers(P);y,z=P[:,1],P[:,2];n=vnoise(P,3.2);n2=vnoise(P,11.)
    c=mix(HIDE,BRONZE,ss(.35,.72,n)*ss(-.7,.2,ven)*.75);c=mix(c,DARK,ss(-.05,-.75,ven)*.72);c=mix(c,HIDE2,isL*ss(.45,1.0,y)*.45);c=mix(c,DARK,isL*ss(.55,.12,y)*.85);c=mix(c,DARK*1.15,isW*ss(.3,.9,np.abs(P[:,0]))*.7)
    plate=.5+.5*np.cos(s*2*np.pi/.095);bc=mix(hexc('#6f5b45'),hexc('#a38c6c'),ss(.66,.95,ven));bc=bc*(1-.45*ss(.84,1.,plate))[:,None];c=mix(c,bc,b*.9)
    c=c*(.80+.40*n2)[:,None]
    e,r=cells(P,34.);c=c*(1+(r[:,None]-.5)*.22);c=c*(1-.38*ss(.13,.0,e)*(1-.6*b))[:,None]
    E,Rr=cells(P*np.array([1,1,.8]),11.5);c=c*(1-back*.45*ss(.10,.0,E))[:,None];c=mix(c,PALE,back*ss(.5,.95,Rr)*ss(.25,.55,E)*.22)
    c=mix(c,hexc('#a08373'),scar(P)*.75)
    g=gold(P,E,back);c=mix(c,hexc('#ffb93a'),g);return c
def gold(P,E,back): return ss(.105,.040,E)*np.clip(back*1.4,0,1)*ss(.47,.54,vnoise(P+3.,1.25))     # ore seams, only where the big back scutes part
def bumpB(P):
    s,ven,isL,isW,back,b=layers(P);e,r=cells(P,34.);E,Rr=cells(P*np.array([1,1,.8]),11.5);plate=.5+.5*np.cos(s*2*np.pi/.095)
    h=.0034*np.minimum(e,.42)/.42*(1-b)*(1-.65*back)+back*.0100*np.minimum(E,.30)/.30-.0085*b*ss(.66,1.,plate)+.006*(vnoise(P,9.)-.5)
    ribs=np.sin(P[:,2]*2*np.pi/.135+P[:,1]*2.2);h+=.0065*ribs*ss(-.42,-.25,P[:,2])*ss(.12,-.02,P[:,2])*ss(.75,.85,P[:,1])*ss(1.18,1.05,P[:,1])*(1-isL)*(1-isW)*(1-b)
    wr=np.sin((P[:,1]+.3*np.abs(P[:,0]))*2*np.pi/.05+6*vnoise(P,5.));h+=.0022*wr*isL*ss(.75,.62,P[:,1])*ss(.40,.52,P[:,1]);return h-.0085*scar(P)
def ormB(P): 
    s,ven,isL,isW,back,b=layers(P);E,_=cells(P*np.array([1,1,.8]),11.5);g=gold(P,E,back);return .78-.16*back-.10*isL-.38*g+.12*(vnoise(P,11.)-.5),g*.45
def eyeloc(P):
    q=np.c_[np.abs(P[:,0]),P[:,1:]]-EC;return q@EU,q@EV,q@EF,np.linalg.norm(q,axis=1)
CRACK=[((.02,2.13,.93),(.055,2.12,1.02)),((.055,2.12,1.02),(.045,2.10,1.10)),((.045,2.10,1.10),(.062,2.06,1.17)),((.045,2.10,1.10),(.020,2.09,1.16))]
NICK=[((.02,2.075,1.20),(.085,1.99,1.12)),((.03,2.060,1.235),(.090,1.975,1.165))]
def mask(P): ax=np.abs(P[:,0]);pl=np.array([platey(a,q) for a,q in zip(ax,P[:,2])]);return ss(-.002,.004,P[:,1]-pl)*ss(.83,.85,P[:,2]-.2*ax)
def crack(P):
    q=P.copy();q[:,0]+=.004*np.sin(P[:,2]*160);return scar(q,CRACK,.0042)
def head(P,N):
    ax=np.abs(P[:,0]);y,z=P[:,1],P[:,2];A=np.c_[ax,y,z];t=np.clip((1.38-z)/.38,0,1);ml=1.916+.012*t+.030*t**4+.005*np.sin(t*7.5)-.020*np.maximum(0,(z-1.33)/.06)
    n=vnoise(P,6.);n2=vnoise(P,24.);c=mix(HIDE,BRONZE,ss(.4,.75,n)*.5);c=mix(c,DARK,ss(1.10,1.34,z)*.55);c=mix(c,DARK,ss(1.95,2.10,y)*.4)
    c=mix(c,hexc('#7a654d'),ss(1.88,1.82,y)*.75*ss(-.1,-.7,N[:,1]))
    lip=ss(.016,.004,np.abs(y-ml))*(z>1.0)*ss(.03,.07,ax+z*.0+.05);c=mix(c,DARK*.7,lip*.8)
    e,rr=cells(P,56.);c=c*(1+(rr[:,None]-.5)*.22);c=c*(1-.36*ss(.13,.0,e))[:,None];c=c*(.82+.36*n2)[:,None]
    m=mask(P);bn=mix(BONE,BONE2,ss(.42,.72,n)*.75);bn=mix(bn,HORN*1.2,ss(.88,.84,z)*.6);gr=.5+.5*np.sin(ax*260+z*30+9*n);bn=bn*(.86+.16*gr*ss(.3,.6,n2)+.10*(n2-.5))[:,None];bn=mix(bn,HORN,ss(.012,.0,np.array([y_-platey(a,q) for y_,a,q in zip(y,ax,z)]))*.75);c=mix(c,bn,m)
    u,v,w,r=eyeloc(P);op=np.maximum((np.sqrt((u/EA)**2+(v/EB)**2)-1)*.036,v-(.0165+.30*u-3.*u*u));c=mix(c,DARK*.55,ss(.022,.003,op)*(w>0)*ss(.12,.08,r)*.92)
    c=mix(c,DARK*.45,ss(.020,.010,np.linalg.norm(A-np.array([.052,2.012,1.338]),axis=1)))
    dm=ev(P,5);c=mix(c,hexc('#3d1f22'),ss(.004,-.002,dm-.002)*ss(.35,.8,np.abs(N[:,1]))*(z>1.01))
    c=mix(c,hexc('#a08373'),scar(P,NICK,.006)*.7);return mix(c,GOLD,np.clip(crack(P)*1.3,0,1)*m)
def bumpH(P):
    e,r=cells(P,56.);u,v,w,rr=eyeloc(P);m=mask(P);return .0021*np.minimum(e,.42)/.42*(1-m)*ss(.05,.075,rr)+.0030*(vnoise(P,24.)-.5)*(.4+.6*m)-.0030*crack(P)-.0032*scar(P,NICK,.006)
def ormH(P): g=np.clip(crack(P)*1.3,0,1)*mask(P);return .72-.18*mask(P)-.35*g+.10*(vnoise(P,24.)-.5),g*.45
def eye(u,v):
    x=(u-.5)*2;y=(v-.5)*2;r=np.sqrt(x*x+y*y);R0=.56;q=r/R0;an=np.arctan2(y,x)
    c=mix(hexc('#6a4a34'),hexc('#2a1a18'),ss(.56,.8,r))
    iris=mix(hexc('#f7c74a'),hexc('#c9791c'),ss(.30,.95,q));fib=.5+.5*np.sin(an*31+2.2*np.sin(an*7)+3*np.sin(an*3));iris=mix(iris,hexc('#7a3a10'),fib**2*ss(.25,.8,q)*.65);iris=mix(iris,hexc('#1e1010'),ss(.78,1.,q)*.95);iris=mix(iris,hexc('#3a1c0c'),ss(.0,.9,y/R0)*.6)
    c=mix(c,iris,ss(1.03,.985,q));ph=np.clip(1-(y/(R0*.80))**2,0,1)**.8*R0*.17;c=mix(c,hexc('#0a0708'),ss(.012,-.012,np.abs(x)-ph)*(np.abs(y)<R0*.81));return mix(c,np.ones(3),ss(.062,.05,np.hypot(x+.15,y-.12))*.9)
def wing(j,S,T,side):
    P=np.c_[S*1.7+j*3.1,T*2.6,S*0+j];n=vnoise(P,3.);n2=vnoise(P,14.);e=np.minimum(S,1-S)
    c=mix(DARK*1.1,LEATHER,ss(.02,.45,T));c=mix(c,LEATHER2,ss(.35,.85,T)*ss(.05,.35,e)*.75);c=mix(c,DARK*1.1,np.exp(-(e/.06)**2)*.75);c=c*(.72+.56*n)[:,None]
    for k,t0 in enumerate((.10,.21,.33,.45,.57,.70)):
        for q,sg in ((S,1),(1-S,-1)):
            line=np.abs(T-(t0+q*(.34+.05*np.sin(k*2+j))+.035*np.sin(q*8+k*2+j)+.02*(n2-.5)));c=mix(c,DARK*.95,ss(.0085,.0015,line)*ss(.62,.06,q)*.8)
    fold=np.sin(S*2*np.pi*3.5+2*np.sin(T*5));c=c*(1+.06*fold*(1-T))[:,None];c=mix(c,PALE*.8,ss(.86,1.,T+.10*(n-.5))*.55);c=c*(.88+.24*n2)[:,None]
    return mix(c,c*np.array([1.05,.92,.86]),side)
HOLES=[(0,.40,.74,.055,.030),(0,.47,.83,.030,.018),(1,.62,.66,.035,.022),(2,.35,.80,.060,.026),(3,.55,.70,.040,.020),(3,.62,.78,.022,.014)]
def wing_alpha(j,S,T):
    P=np.c_[S*1.7+j*3.1,T*0+j*1.7,S*0];n=vnoise(P,8.);e=np.minimum(S,1-S);lim=1-.050*ss(.02,.12,e)*n-.075*ss(.64,.78,n)*ss(.04,.14,e)
    a=T<lim-.004
    for k,s0,t0,rs,rt in HOLES:
        if k==j:a=a&~(np.hypot((S-s0)/rs,(T-t0)/rt)+.5*(vnoise(np.c_[S*9,T*9,S*0],3.)-.5)<1)
    for k,s0,w,dp in [(0,.70,.018,.20),(1,.30,.016,.17),(2,.68,.020,.22),(3,.28,.015,.15)]:
        if k==j:q=np.clip((T-(1-dp))/dp,0,1);a=a&~((np.abs(S-s0-.03*np.sin(T*20))<w*q)&(T>1-dp))
    return a
def wing_vc(p): return np.vstack([wing(w[1],w[2],w[3],np.repeat([0,1],n//2)) for w,n in zip(p['w'],p['sizes'])])
