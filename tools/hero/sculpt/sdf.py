"""Small signed-distance sculpting kit. Points are (N,3) float arrays."""
import numpy as np, numba as nb
A=lambda *v:np.array(v,float)
def norm(v): v=np.asarray(v,float); return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)
def smin(a,b,k):
    h=np.maximum(k-np.abs(a-b),0)/k
    return np.minimum(a,b)-h*h*k*.25
def smax(a,b,k): return -smin(-a,-b,k)
def ss(e0,e1,x):
    t=np.clip((x-e0)/(e1-e0),0,1); return t*t*(3-2*t)
def rot(ax,deg):
    a=np.radians(deg);c,s=np.cos(a),np.sin(a)
    return {'x':np.array([[1,0,0],[0,c,-s],[0,s,c]]),'y':np.array([[c,0,s],[0,1,0],[-s,0,c]]),'z':np.array([[c,-s,0],[s,c,0],[0,0,1]])}[ax]
def ell(P,c,r,R=None):
    q=P-A(*c)
    if R is not None: q=q@R      # R maps local->world
    r=A(*r); k0=np.linalg.norm(q/r,axis=1); k1=np.linalg.norm(q/(r*r),axis=1)
    return np.where(k1<1e-6,-r.min(),k0*(k0-1)/np.maximum(k1,1e-9))
def sph(P,c,r): return np.linalg.norm(P-A(*c),axis=1)-r
def box(P,c,h,r,R=None):
    q=P-A(*c)
    if R is not None: q=q@R
    q=np.abs(q)-(A(*h)-r)
    return np.linalg.norm(np.maximum(q,0),axis=1)+np.minimum(q.max(1),0)-r
def cap(P,a,b,ra,rb):
    a=A(*a);b=A(*b);ba=b-a;l2=ba@ba;rr=ra-rb;a2=l2-rr*rr;il2=1/l2
    pa=P-a;y=pa@ba;z=y-l2;x=pa*l2-y[:,None]*ba;x2=(x*x).sum(1);y2=y*y*l2;z2=z*z*l2
    k=np.sign(rr)*rr*rr*x2
    d=(np.sqrt(x2*a2*il2)+y*rr)*il2-ra
    d=np.where(np.sign(z)*a2*z2>k,np.sqrt(x2+z2)*il2-rb,d)
    return np.where((np.sign(z)*a2*z2<=k)&(np.sign(y)*a2*y2<k),np.sqrt(x2+y2)*il2-ra,d)
def catmull(C,n,closed=False):
    C=np.asarray(C,float); m=len(C)
    if C.ndim==1: return catmull(C[:,None],n,closed)[:,0]
    t=np.linspace(0,m if closed else m-1,n); i=np.floor(t).astype(int)
    if not closed: i=np.minimum(i,m-2)
    f=(t-i)[:,None]
    if closed: g=lambda j:C[j%m]
    else:
        X=np.vstack([2*C[0]-C[1],C,2*C[-1]-C[-2]]); g=lambda j:X[j+1]
    p0,p1,p2,p3=g(i-1),g(i),g(i+1),g(i+2)
    return .5*(2*p1+(p2-p0)*f+(2*p0-5*p1+4*p2-p3)*f*f+(3*p1-p0-3*p2+p3)*f**3)
@nb.njit(parallel=True,fastmath=True,cache=True)
def _rib(P,C,T,N,B,W,H):
    n=len(P);m=len(C);D=np.empty(n);U=np.empty(n);S=np.empty(n);V=np.empty(n)
    for i in nb.prange(n):
        px,py,pz=P[i,0],P[i,1],P[i,2];best=1e18;bj=0;bt=0.
        for j in range(m-1):
            ax,ay,az=C[j,0],C[j,1],C[j,2];bx=C[j+1,0]-ax;by=C[j+1,1]-ay;bz=C[j+1,2]-az
            qx=px-ax;qy=py-ay;qz=pz-az
            t=(qx*bx+qy*by+qz*bz)/(bx*bx+by*by+bz*bz+1e-15)
            t=0. if t<0 else (1. if t>1 else t)
            ex=qx-t*bx;ey=qy-t*by;ez=qz-t*bz;d=ex*ex+ey*ey+ez*ez
            if d<best: best=d;bj=j;bt=t
        j=bj;t=bt;a=0.;b=0.;c=0.;nb_=0.;nn=0.;nt=0.
        for k in range(3):
            q=P[i,k]-(C[j,k]*(1-t)+C[j+1,k]*t)
            bb=B[j,k]*(1-t)+B[j+1,k]*t;n_=N[j,k]*(1-t)+N[j+1,k]*t;tt=T[j,k]*(1-t)+T[j+1,k]*t
            a+=q*bb;b+=q*n_;c+=q*tt;nb_+=bb*bb;nn+=n_*n_;nt+=tt*tt
        a/=np.sqrt(nb_)+1e-12;b/=np.sqrt(nn)+1e-12;c/=np.sqrt(nt)+1e-12
        w=W[j]*(1-t)+W[j+1]*t;h=H[j]*(1-t)+H[j+1]*t;l=min(w,h)
        k0=np.sqrt((a/w)**2+(b/h)**2+(c/l)**2);k1=np.sqrt((a/w/w)**2+(b/h/h)**2+(c/l/l)**2)
        D[i]=-l if k1<1e-9 else k0*(k0-1)/k1
        U[i]=(j+t)/(m-1);S[i]=a/w;V[i]=b/h
    return D,U,S,V
class Ribbon:
    """Tube with an elliptical, tapered section swept on a spline. nrm = flat-side normals."""
    def __init__(s,pts,nrm,w,h,n=36,closed=False):
        s.C=catmull(pts,n,closed)
        nrm=np.broadcast_to(np.asarray(nrm,float),(len(pts),3))
        N=catmull(nrm,n,closed); s.T=norm(np.gradient(s.C,axis=0))
        if closed: s.T[0]=s.T[-1]=norm(s.C[1]-s.C[-2])
        s.N=norm(N-(N*s.T).sum(1,keepdims=True)*s.T); s.B=np.cross(s.T,s.N)
        f=lambda v:np.maximum(catmull(np.broadcast_to(np.asarray(v,float),(len(pts),)),n,closed),.004)
        s.W=f(w);s.H=f(h)
        r=np.maximum(s.W,s.H).max(); s.lo=s.C.min(0)-r; s.hi=s.C.max(0)+r
    def __call__(s,P,full=False):
        if full: return _rib(P,s.C,s.T,s.N,s.B,s.W,s.H)
        # bounding-box early out keeps many-lock hair fast
        q=np.maximum(np.maximum(s.lo-P,P-s.hi),0); bb=np.sqrt((q*q).sum(1)); d=bb+.05; m=bb<.06
        if m.any(): d[m]=_rib(P[m],s.C,s.T,s.N,s.B,s.W,s.H)[0]
        return d
def grad(f,P,e=.002):
    k=np.array([[1,-1,-1],[-1,-1,1],[-1,1,-1],[1,1,1]],float)
    return norm(sum(k[i]*f(P+k[i]*e)[:,None] for i in range(4)))
def snap(P,f,off=0,it=8):
    P=np.asarray(P,float).copy()
    for _ in range(it): P-=grad(f,P,.004)*(f(P)-off)[:,None]*.9
    return P
def mesh(f,lo,hi,h):
    from skimage.measure import marching_cubes
    from scipy.ndimage import zoom,map_coordinates
    lo=A(*lo);hi=A(*hi);n=(np.ceil((hi-lo)/(4*h)).astype(int)+1)
    g=np.stack(np.meshgrid(*[lo[i]+np.arange(n[i])*4*h for i in range(3)],indexing='ij'),-1)
    D=f(g.reshape(-1,3)).reshape(n)
    N=(n-1)*4+1
    F=np.empty(N,np.float32)
    F[:]=zoom(D,N/np.array(n),order=1,grid_mode=False)
    M=np.abs(F)<9*h
    I=np.argwhere(M); F[M]=f(lo+I*h)
    v,t,_,_=marching_cubes(F,0); v=lo+v*h
    # drop crumbs
    import trimesh
    m=trimesh.Trimesh(v,t[:,::-1],process=False); m.merge_vertices()
    if m.volume<0: m.invert()
    return m
