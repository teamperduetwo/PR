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

def _cm(P,n):
    k=len(P);Q=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]);t=np.linspace(0,k-1-1e-9,n);i=t.astype(int);u=(t-i)[:,None];a,b,c,d=Q[i],Q[i+1],Q[i+2],Q[i+3]
    return .5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u**2+(-a+3*b-3*c+d)*u**3)

# ---------------- Harrowhorn. Work units; the build scales to metres.
TK=np.array([(.93,-.50,.250),(.88,-.84,.205),(.755,-1.24,.160),(.61,-1.68,.120),(.53,-2.12,.086),(.54,-2.54,.060),(.63,-2.90,.042),(.70,-3.06,.036)])
TAIL=_cm(TK,26)
NK=np.array([(1.04,.26,.330),(1.24,.52,.275),(1.385,.78,.228),(1.46,1.00,.196),(1.49,1.16,.176),(1.50,1.26,.165)])   # y,z,r
NECK=_cm(NK,16)
EC=np.array([.112,2.040,1.040]); ER=.053
# the head is sculpted in its own frame H, then scaled and placed on the neck
HP0=np.array([0,1.97,.87]);HP1=np.array([0,1.50,1.22]);HSC=1.42;HPI=.20
_c,_s=np.cos(HPI),np.sin(HPI);HR=np.array([[1,0,0],[0,_c,-_s],[0,_s,_c]])
def toW(p):return (p-HP0)@HR.T*HSC+HP1
def toH(p):return (p-HP1)@HR/HSC+HP0
_f=np.array([.80,.10,.60]);EF=_f/np.linalg.norm(_f)
_u=np.cross([0,1.,0],EF);EU=_u/np.linalg.norm(_u);EV=np.cross(EF,EU)
W_ROOT=(.19,1.22,-.02);W_ELB=(.58,1.72,-.40);W_WRI=(1.16,2.10,.12)
JAW=(1.935,.985)
EA,EB=.049,.031     # eye opening half width and height
@njit(inline='always',cache=True)
def torso(x,y,z):
    d=ell(x,y,z,0.,.955,.20,.345,.420,.44)
    d=smin(d,ell(x,y,z,0.,1.20,.08,.215,.235,.40),.16)           # shoulder hump
    d=smin(d,ell(x,y,z,0.,.76,.40,.17,.23,.22),.18)              # keel
    d=smin(d,rc(x,y,z,0.,.985,.05,0.,.965,-.42,.345,.225),.14)
    d=smin(d,ell(x,y,z,0.,.930,-.55,.240,.265,.30),.14)
    d=smin(d,rc(x,y,z,.07,1.23,.05,.055,1.10,-.55,.105,.095),.09)
    return d
@njit(inline='always',cache=True)
def chainT(x,y,z,A,k):
    d=1e9
    for i in range(len(A)-1): d=smin(d,rc(x,y,z,0.,A[i,0],A[i,1],0.,A[i+1,0],A[i+1,1],A[i,2],A[i+1,2]),k)
    return d
@njit(inline='always',cache=True)
def legs(ax,y,z):
    d=ellp(ax,y,z,.250,.985,.24,.150,.330,.225,.28)                 # shoulder
    d=smin(d,rc(ax,y,z,.300,.87,.23,.345,.560,.085,.165,.108),.09)
    d=smin(d,rc(ax,y,z,.345,.56,.07,.350,.60,-.01,.075,.030),.05)     # elbow point
    d=smin(d,ellp(ax,y,z,.362,.440,.130,.108,.175,.125,-.22),.06)     # forearm
    d=smin(d,rc(ax,y,z,.352,.52,.10,.352,.185,.235,.105,.076),.05)
    paw=ell(ax,y,z,.358,.085,.300,.122,.082,.140)
    for i in range(3):
        o=i-1.
        paw=smin(paw,rc(ax,y,z,.358+o*.055,.105,.34,.358+o*.112,.052,.480-abs(o)*.040,.060,.047),.026)
    d=smin(d,paw,.05)
    h=ellp(ax,y,z,.200,.820,-.53,.150,.335,.255,-.42)
    h=smin(h,ell(ax,y,z,.262,.62,-.40,.118,.145,.130),.07)
    h=smin(h,rc(ax,y,z,.270,.59,-.42,.300,.335,-.760,.112,.060),.06)
    h=smin(h,rc(ax,y,z,.300,.345,-.785,.300,.385,-.845,.045,.018),.03) # hock point
    h=smin(h,rc(ax,y,z,.300,.335,-.765,.310,.11,-.650,.060,.062),.035)
    paw=ell(ax,y,z,.312,.078,-.600,.108,.075,.135)
    for i in range(3):
        o=i-1.
        paw=smin(paw,rc(ax,y,z,.312+o*.048,.092,-.57,.312+o*.098,.048,-.435-abs(o)*.036,.054,.043),.024)
    h=smin(h,paw,.045)
    return min(d,h)
@njit(inline='always',cache=True)
def wingarm(ax,y,z):
    d=rc(ax,y,z,.16,1.14,.04,.58,1.72,-.40,.118,.070)
    d=smin(d,ellp(ax,y,z,.30,1.36,-.10,.095,.20,.125,.6),.11)
    d=smin(d,rc(ax,y,z,.58,1.72,-.40,.63,1.76,-.50,.060,.020),.03)     # elbow spur
    d=smin(d,rc(ax,y,z,.58,1.72,-.40,1.16,2.10,.12,.070,.048),.04)
    d=smin(d,rc(ax,y,z,.64,1.765,-.34,.90,1.94,-.12,.078,.054),.04)
    return smin(d,ell(ax,y,z,1.16,2.10,.12,.070,.066,.074),.03)
@njit(inline='always',cache=True)
def mouthline(z):
    t=max(0.,min(1.,(1.38-z)/.38))
    return 1.916+.012*t+.030*t*t*t*t+.005*sin(t*7.5)-.020*max(0.,(z-1.33)/.06)
@njit(inline='always',cache=True)
def mouth(ax,y,z):
    t=max(0.,min(1.,(1.40-z)/.40)); m=mouthline(z)
    return smax(max(y-(m+.003),(m-.005-.013*(1-t))-y),1.02-z,.01)
@njit(inline='always',cache=True)
def eyeop(u,v): return max((sqrt((u/EA)**2+(v/EB)**2)-1)*.036,v-(.0165+.30*u-3.*u*u))
@njit(inline='always',cache=True)
def platey(ax,z):   # lower edge of the bone mask
    t=max(0.,min(1.,(z-1.06)/.30))
    return 2.050-.060*t+.012*sin(z*26.)*(1-t)+.35*max(0.,.99-z)
@njit(inline='always',cache=True)
def headS(ax,y,z):
    d=ell(ax,y,z,0.,2.020,.890,.152,.135,.180)
    d=smin(d,rc(ax,y,z,0.,1.99,.87,0.,1.965,.70,.122,.112),.05)       # neck stub
    d=smin(d,ell(ax,y,z,.112,1.935,.925,.060,.100,.110),.045)          # jaw muscle
    m=rc(ax,y,z,.066,1.990,1.02,.044,1.966,1.285,.070,.050)              # muzzle walls
    m=smin(m,rc(ax,y,z,0.,2.060,1.04,0.,2.004,1.290,.052,.036),.035)
    m=smin(m,rc(ax,y,z,0.,2.100,1.05,0.,2.040,1.300,.016,.013),.030)     # nasal ridge
    m=smin(m,ell(ax,y,z,0.,1.968,1.322,.060,.046,.044),.025)
    m=smin(m,rc(ax,y,z,.040,2.018,1.325,.066,2.018,1.250,.020,.012),.018) # nostril rim
    j=rc(ax,y,z,.080,1.868,.94,.036,1.866,1.270,.062,.040)               # lower jaw
    j=smin(j,rc(ax,y,z,0.,1.850,1.285,0.,1.800,1.290,.034,.010),.030) # chin spur
    m=smin(m,j,.010)
    d=smin(d,m,.040)
    d=smin(d,rc(ax,y,z,.042,2.084,1.165,.128,2.112,1.02,.020,.040),.028) # brow
    d=smin(d,rc(ax,y,z,.128,2.112,1.02,.172,2.130,.88,.040,.022),.028)
    d=smin(d,rc(ax,y,z,.098,1.972,1.150,.170,1.990,.92,.012,.030),.024)   # cheekbone
    d=smin(d,rc(ax,y,z,.128,1.870,.92,.165,1.885,.78,.044,.014),.026)     # jaw corner
    d=smax(d,-ellp(ax,y,z,.122,2.028,1.145,.022,.024,.062,.12),.035)    # hollow ahead of the eye
    d=smax(d,-ellp(ax,y,z,.176,1.945,1.02,.022,.026,.060,.05),.040)     # hollow under the cheekbone
    ex=ax-EC[0];ey=y-EC[1];ez=z-EC[2]
    r=sqrt(ex*ex+ey*ey+ez*ez);u=ex*EU[0]+ey*EU[1]+ez*EU[2];v=ex*EV[0]+ey*EV[1]+ez*EV[2];w=ex*EF[0]+ey*EF[1]+ez*EF[2]
    d=smin(d,r-(ER+.007),.018)
    # bone mask: a thin raised plate with a hard edge
    pl=platey(ax,z); d=min(d,smax(smax(d-.0075,pl-y,.006),.84+.2*ax-z,.008))
    op=max(eyeop(u,v),.008-w)
    d=smax(d,-(op-.002),.008);d=smax(d,-(r-ER*.985),.004)
    d=smax(d,-mouth(ax,y,z),.007)
    d=smax(d,-ellp(ax,y,z,.052,2.012,1.338,.010,.011,.022,.45),.010)
    return d
@njit(inline='always',cache=True)
def bodyS(ax,y,z):
    d=torso(ax,y,z)
    d=smin(d,chainT(ax,y,z,NECK[:12],.02),.12)
    d=smin(d,chainT(ax,y,z,TAIL,.012),.12)
    d=smin(d,legs(ax,y,z),.075)
    d=smin(d,wingarm(ax,y,z),.085)
    return smax(d,-y,.02)
@njit(cache=True)
def fld(k,x,y,z):
    x=abs(x)
    if k==0: return bodyS(x,y,z)
    if k==1: return headS(x,y,z)
    if k==2: return smin(smin(torso(x,y,z),chainT(x,y,z,TAIL,.012),.12),chainT(x,y,z,NECK,.02),.12)
    if k==3: return legs(x,y,z)
    if k==4: return wingarm(x,y,z)
    if k==5: return mouth(x,y,z)
    return bodyS(x,y,z)
@njit(parallel=True,cache=True)
def ev(P,k=0):
    o=np.empty(len(P))
    for i in prange(len(P)): o[i]=fld(k,P[i,0],P[i,1],P[i,2])
    return o
@njit(parallel=True,cache=True)
def grid(kk,xs,ys,zs):
    o=np.empty((len(xs),len(ys),len(zs)),np.float32);K=8;h=xs[1]-xs[0];lim=K*h*.9*1.35+.03
    for bi in prange((len(xs)+K-1)//K):
        i0=bi*K;i1=min(len(xs),i0+K)
        for j0 in range(0,len(ys),K):
            j1=min(len(ys),j0+K)
            for k0 in range(0,len(zs),K):
                k1=min(len(zs),k0+K);d=fld(kk,xs[i0]+h*3.5,ys[j0]+h*3.5,zs[k0]+h*3.5)
                if abs(d)>lim: o[i0:i1,j0:j1,k0:k1]=d;continue
                for i in range(i0,i1):
                    for j in range(j0,j1):
                        for k in range(k0,k1): o[i,j,k]=fld(kk,xs[i],ys[j],zs[k])
    return o
def grad(P,e=.0015,k=0):
    g=np.stack([ev(P+np.eye(3)[i]*e,k)-ev(P-np.eye(3)[i]*e,k) for i in range(3)],1)
    return g/(np.linalg.norm(g,axis=1,keepdims=True)+1e-12)
def project(P,n=4,k=0):
    for _ in range(n): P=P-grad(P,k=k)*np.clip(ev(P,k),-.02,.02)[:,None]*.9
    return P
BOX={0:((-1.3,-.05,-3.14),(1.3,2.24,1.45)),1:((-.25,1.76,.54),(.25,2.24,1.42))}
def march(h,k=0):
    from skimage.measure import marching_cubes
    lo,hi=map(np.array,BOX[k]);ax=[np.arange(lo[i],hi[i]+h,h) for i in range(3)]
    ax[0]=np.concatenate([-np.arange(h/2,hi[0],h)[::-1],np.arange(h/2,hi[0],h)])
    v,f,_,_=marching_cubes(grid(k,*ax),0.);return v*h+np.array([a[0] for a in ax]),f
