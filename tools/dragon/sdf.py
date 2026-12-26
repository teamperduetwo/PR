import numpy as np
from numba import njit, prange
from math import sqrt, exp, sin, cos, pi
# space: x right (mirrored), y up, z forward
@njit(inline='always',cache=True)
def smin(a,b,k):
    h=max(k-abs(a-b),0.)/k
    return min(a,b)-h*h*k*.25
@njit(inline='always',cache=True)
def smax(a,b,k): return -smin(-a,-b,k)
@njit(inline='always',cache=True)
def ell(x,y,z,cx,cy,cz,rx,ry,rz):
    x-=cx;y-=cy;z-=cz
    k0=sqrt((x/rx)**2+(y/ry)**2+(z/rz)**2)
    k1=sqrt((x/rx**2)**2+(y/ry**2)**2+(z/rz**2)**2)+1e-9
    return k0*(k0-1)/k1
@njit(inline='always',cache=True)
def ellp(x,y,z,cx,cy,cz,rx,ry,rz,a):  # pitch about x
    y-=cy;z-=cz
    c=cos(a);s=sin(a)
    return ell(x,c*y+s*z,-s*y+c*z,cx,0.,0.,rx,ry,rz)
@njit(inline='always',cache=True)
def rc(px,py,pz,ax,ay,az,bx,by,bz,r1,r2):
    bax=bx-ax;bay=by-ay;baz=bz-az
    l2=bax*bax+bay*bay+baz*baz; rr=r1-r2; a2=l2-rr*rr; il2=1./l2
    pax=px-ax;pay=py-ay;paz=pz-az
    y=pax*bax+pay*bay+paz*baz; z=y-l2
    qx=pax*l2-bax*y;qy=pay*l2-bay*y;qz=paz*l2-baz*y
    x2=qx*qx+qy*qy+qz*qz; y2=y*y*l2; z2=z*z*l2
    k=(1. if rr>0 else -1. if rr<0 else 0.)*rr*rr*x2
    if (1. if z>0 else -1.)*a2*z2>k: return sqrt(x2+z2)*il2-r2
    if (1. if y>0 else -1.)*a2*y2<k: return sqrt(x2+y2)*il2-r1
    return (sqrt(x2*a2*il2)+y*rr)*il2-r1

TK=np.array([(.75,-.40,.245),(.67,-.68,.215),(.53,-.98,.165),(.43,-1.29,.125),(.45,-1.60,.094),(.62,-1.85,.070),(.86,-1.95,.055),(1.10,-1.93,.047)])
def _cm(P,n):
    k=len(P);Q=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]);t=np.linspace(0,k-1-1e-9,n);i=t.astype(int);u=(t-i)[:,None];a,b,c,d=Q[i],Q[i+1],Q[i+2],Q[i+3]
    return .5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u**2+(-a+3*b-3*c+d)*u**3)
TAIL=_cm(TK,26)
# eye frame
EC=np.array([.196,1.632,.832]); ER=.145
_f=np.array([.50,.03,.86]); EF=_f/np.linalg.norm(_f)
_u=np.cross([0,1.,0],EF); EU=_u/np.linalg.norm(_u); EV=np.cross(EF,EU)
# wing arm
W_ROOT=(.19,1.02,.02); W_ELB=(.52,1.40,-.14); W_WRI=(.93,1.60,.12)
JAW=(1.475,.76)  # hinge y,z

@njit(inline='always',cache=True)
def torso(x,y,z):
    d=ell(x,y,z,0.,.81,.20,.345,.36,.36)
    d=smin(d,ell(x,y,z,0.,.76,-.30,.300,.295,.32),.22)
    d=smin(d,rc(x,y,z,0.,.79,.15,0.,.76,-.27,.33,.29),.12)
    d=smin(d,rc(x,y,z,0.,.98,.34,0.,1.40,.60,.235,.195),.16)
    return d
@njit(inline='always',cache=True)
def tail(x,y,z):
    d=1e9
    for i in range(len(TAIL)-1):
        d=smin(d,rc(x,y,z,0.,TAIL[i,0],TAIL[i,1],0.,TAIL[i+1,0],TAIL[i+1,1],TAIL[i,2],TAIL[i+1,2]),.012)
    return d
@njit(inline='always',cache=True)
def legs(ax,y,z):
    # fore
    d=ellp(ax,y,z,.225,.75,.24,.150,.25,.195,.15)
    d=smin(d,rc(ax,y,z,.265,.66,.23,.295,.40,.215,.138,.108),.10)
    d=smin(d,ell(ax,y,z,.298,.36,.235,.106,.13,.112),.06)
    d=smin(d,rc(ax,y,z,.298,.36,.24,.295,.15,.300,.098,.084),.05)
    paw=ell(ax,y,z,.30,.092,.375,.150,.108,.165)
    for i in range(3):
        o=i-1.
        paw=smin(paw,ell(ax,y,z,.30+o*.096,.070,.495-abs(o)*.035,.062,.074,.092),.028)
    d=smin(d,paw,.055)
    # hind
    h=ellp(ax,y,z,.235,.60,-.30,.170,.285,.25,-.40)
    h=smin(h,rc(ax,y,z,.29,.42,-.32,.325,.22,-.50,.140,.078),.09)
    h=smin(h,rc(ax,y,z,.325,.22,-.50,.33,.10,-.40,.078,.088),.05)
    paw=ell(ax,y,z,.335,.086,-.32,.138,.098,.185)
    for i in range(3):
        o=i-1.
        paw=smin(paw,ell(ax,y,z,.335+o*.088,.065,-.175-abs(o)*.033,.058,.069,.088),.026)
    h=smin(h,paw,.055)
    return min(d,h)
@njit(inline='always',cache=True)
def wingarm(ax,y,z):
    d=rc(ax,y,z,.17,.98,.04,.52,1.40,-.14,.115,.062)
    d=smin(d,rc(ax,y,z,.52,1.40,-.14,.93,1.60,.12,.060,.046),.05)
    d=smin(d,ell(ax,y,z,.93,1.60,.12,.066,.062,.066),.05)
    return d
@njit(inline='always',cache=True)
def mouth(ax,y,z):
    # wedge between lips, smile lifts to the rear
    t=max(0.,min(1.,(1.21-z)/.42))
    lift=.085*t*t*t+.10*ax*ax/.04*.12
    up=1.468+lift
    lo=1.468+lift-.088*(1-t)**.8-.004
    d=max(y-up,lo-y)
    return smax(d,.80-z,.02)
@njit(inline='always',cache=True)
def head(ax,y,z):
    d=ell(ax,y,z,0.,1.675,.62,.318,.318,.335)
    d=smin(d,ell(ax,y,z,.180,1.515,.735,.165,.145,.185),.13)        # cheeks
    m=ellp(ax,y,z,0.,1.553,.955,.180,.122,.235,.12)                   # upper muzzle
    m=smin(m,ell(ax,y,z,0.,1.592,1.095,.108,.078,.095),.10)         # nose pad
    m=smin(m,ellp(ax,y,z,0.,1.405,.915,.150,.082,.215,.17),.03)     # lower jaw
    d=smin(d,m,.12)
    d=smin(d,rc(ax,y,z,.09,1.800,.890,.262,1.800,.770,.038,.044),.13) # brow
    # eye
    ex=ax-EC[0];ey=y-EC[1];ez=z-EC[2]
    r=sqrt(ex*ex+ey*ey+ez*ez)
    u=ex*EU[0]+ey*EU[1]+ez*EU[2]; v=ex*EV[0]+ey*EV[1]+ez*EV[2]; w=ex*EF[0]+ey*EF[1]+ez*EF[2]
    d=smin(d,r-(ER+.014),.045)
    # almond opening, slightly tilted
    c=cos(.12);s=sin(.12); uu=c*u+s*v; vv=-s*u+c*v
    op=(sqrt((uu/.112)**2+((vv+.004)/.116)**2)-1)*.112
    op=max(op,vv-(.078-.10*uu-3.2*uu*uu))
    op=max(op,.02-w)
    d=smax(d,-(op-.006),.030)
    d=smax(d,-(r-ER*.985),.006)
    # mouth + inner palate
    d=smax(d,-mouth(ax,y,z),.022)
    # nostrils
    d=smax(d,-ellp(ax,y,z,.070,1.632,1.158,.013,.022,.030,.6),.022)
    return d
@njit(inline='always',cache=True)
def body(x,y,z):
    ax=abs(x)
    d=torso(ax,y,z)
    d=smin(d,tail(ax,y,z),.12)
    d=smin(d,legs(ax,y,z),.085)
    d=smin(d,wingarm(ax,y,z),.09)
    d=smin(d,head(ax,y,z),.055)
    d=smax(d,-y,.03)
    return d
@njit(parallel=True,cache=True)
def grid(xs,ys,zs):
    o=np.empty((len(xs),len(ys),len(zs)),np.float32);K=8;h=xs[1]-xs[0];lim=K*h*.9*1.35
    nb=(len(xs)+K-1)//K
    for bi in prange(nb):
        i0=bi*K;i1=min(len(xs),i0+K)
        for j0 in range(0,len(ys),K):
            j1=min(len(ys),j0+K)
            for k0 in range(0,len(zs),K):
                k1=min(len(zs),k0+K)
                d=body(xs[i0]+h*3.5,ys[j0]+h*3.5,zs[k0]+h*3.5)
                if abs(d)>lim+.03:
                    o[i0:i1,j0:j1,k0:k1]=d;continue
                for i in range(i0,i1):
                    for j in range(j0,j1):
                        for k in range(k0,k1): o[i,j,k]=body(xs[i],ys[j],zs[k])
    return o
@njit(parallel=True,cache=True)
def ev(P):
    o=np.empty(len(P))
    for i in prange(len(P)): o[i]=body(P[i,0],P[i,1],P[i,2])
    return o
@njit(parallel=True,cache=True)
def evpart(P,which):
    o=np.empty(len(P))
    for i in prange(len(P)):
        x=abs(P[i,0]);y=P[i,1];z=P[i,2]
        if which==0: o[i]=smin(torso(x,y,z),tail(x,y,z),.12)
        elif which==1: o[i]=legs(x,y,z)
        elif which==2: o[i]=wingarm(x,y,z)
        elif which==3: o[i]=head(x,y,z)
        elif which==4: o[i]=mouth(x,y,z)
    return o
def grad(P,e=.002,f=ev):
    g=np.stack([f(P+np.eye(3)[i]*e)-f(P-np.eye(3)[i]*e) for i in range(3)],1)
    return g/(np.linalg.norm(g,axis=1,keepdims=True)+1e-12)
def project(P,n=4):
    for _ in range(n): P=P-grad(P)*np.clip(ev(P),-.03,.03)[:,None]*.9
    return P
def march(h):
    from skimage.measure import marching_cubes
    lo=np.array([-1.1,-.05,-2.10]);hi=np.array([1.1,2.05,1.35])
    ax=[np.arange(lo[i],hi[i]+h,h) for i in range(3)]
    ax[0]=np.concatenate([-np.arange(h/2,1.1,h)[::-1],np.arange(h/2,1.1,h)])
    v,f,_,_=marching_cubes(grid(*ax),0.)
    return v*h+np.array([a[0] for a in ax]),f
