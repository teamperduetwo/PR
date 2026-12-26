"""Bakes the valley: heights, erosion, sun-shadow height, ambient occlusion, land use."""
import numpy as np, numba as nb, zlib, base64, sys
from scipy.ndimage import gaussian_filter, zoom
N=1536; CELL=2.0; HALF=N*CELL/2
rng=np.random.default_rng(7)
P=np.concatenate([rng.permutation(256)]*3).astype(np.int64)
A=rng.random(256)*2*np.pi; GX=np.cos(A); GY=np.sin(A)
@nb.njit(parallel=True,fastmath=True)
def pn(x,y):
    out=np.empty(x.shape)
    for i in nb.prange(x.shape[0]):
        for j in range(x.shape[1]):
            X=np.floor(x[i,j]);Y=np.floor(y[i,j]);fx=x[i,j]-X;fy=y[i,j]-Y
            xi=int(X)&255;yi=int(Y)&255
            u=fx*fx*fx*(fx*(fx*6-15)+10);v=fy*fy*fy*(fy*(fy*6-15)+10)
            def g(a,b,dx,dy):
                h=P[P[(xi+a)&255]+((yi+b)&255)]
                return GX[h]*dx+GY[h]*dy
            a=g(0,0,fx,fy);b=g(1,0,fx-1,fy);c=g(0,1,fx,fy-1);d=g(1,1,fx-1,fy-1)
            out[i,j]=1.5*((a+u*(b-a))*(1-v)+(c+u*(d-c))*v)
    return out
def fbm(x,y,o=5,l=2.03,g=.5):
    s=0;a=1;t=0
    for k in range(o): s=s+a*pn(x+k*17.3,y-k*9.1);t+=a;a*=g;x=x*l;y=y*l
    return s/t
def ridge(x,y,o=5,g=.5):
    s=0;a=1;t=0;w=1
    for k in range(o):
        n=1-np.abs(pn(x+k*31.7,y+k*11.9))*1.25; n=np.clip(n,0,1)**2; s=s+a*n*w; w=np.clip(n*1.6,0,1); t+=a;a*=g;x=x*2.05;y=y*2.05
    return s/t
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def lerp(a,b,t): return a+(b-a)*t
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def cx(z): return 62*np.sin(z/205+.4)*ss(120,360,z)+22*np.sin(z/88)*ss(250,500,z)
def base(x,z,fine=True):
    o=8 if fine else 6
    wx=x+38*fbm(x/260,z/260,3); wz=z+38*fbm(x/260+9,z/260+4,3)
    north=ss(60,330,z+70*fbm(x/300,z/300,3))
    # --- lowland
    r=np.hypot(x,z+500)
    roll=34*fbm(wx/460,wz/460,3,2,.36)+7*fbm(x/170,z/170,2)
    low=15+np.where(roll<0,roll*.3,roll)*ss(120,520,r)+ 70*ss(700,1500,np.hypot(x*.9,z+450))*(.6+.8*fbm(x/500,z/500,3))
    # --- mountains
    m=ridge(wx/520+3.3,wz/520+1.7,o); m2=ridge(wx/1100+7,wz/1100+2,4)
    m=np.clip((m-.2)/.5,0,1.35); m2=np.clip((m2-.2)/.5,0,1.2)
    mt=70+330*m**1.35*(.45+.75*m2)+150*m2+26*fbm(wx/110,wz/110,5)
    pk=0
    for px,pz,ph,pr in ((-300,880,330,300),(330,1010,400,340),(-260,1390,430,330),(470,560,250,300),(-480,430,240,290),(760,1250,420,420),(-820,1050,400,420),(190,330,120,150),(-210,300,110,140)):
        rr=np.hypot(wx-px,wz-pz)/pr; pk=np.maximum(pk,ph*np.clip(1-rr,0,1)**1.35)
    mt=(mt*.72+pk*(.62+.6*m))*.8
    far=ss(1300,4200,np.hypot(x,z+300))
    mt=mt*(1+.9*far)
    side=ss(850,1700,np.abs(x))*ss(-1700,-300,z)
    south=ss(-2300,-4200,z)
    mm=np.clip(north+side*.85+south,0,1)
    h=lerp(low,mt,mm)
    # --- fjord
    d=np.abs(x+9*fbm(x/60,z/60,4)-cx(z)); w=46+10*np.sin(z/140)+28*ss(330,90,z)
    e=d-w
    wall=150*ss(-4,62,e+14*ridge(x/70,z/70,4))+70*ss(70,130,e+30*fbm(x/90,z/90,4))+1.6*np.maximum(e-120,0)-14
    wall=np.where(e<0,-14+10*ss(-30,0,e),wall)
    fm=ss(20,140,z)
    fj=smin(h,np.maximum(wall,-14),24)
    h=lerp(h,fj,fm)
    # --- bay
    ba=x-70*fbm(x/210+5,z/210,3);bz=z-70*fbm(x/210,z/210+8,3)
    b1=(np.hypot((ba-90)/235,(bz+150)/215)-1)*220;b2=(np.hypot((ba-390+.25*(bz+260))/250,(bz+290)/105)-1)*105;b3=(np.hypot((ba-20)/85,(bz-60)/170)-1)*85
    b=smin(smin(b1,b2,60),b3,40)+26*fbm(x/95,z/95,4)
    bay=np.where(b<0,-12*ss(0,-45,b)-.4,0)+np.where(b>=0,b*.14+(np.maximum(b,0)/22.)**2,0)
    h=np.where(b<0,np.minimum(h,bay),smin(h,np.maximum(bay,-.4)+0*h,5)) if fine else np.where(b<0,-12,h)
    # --- hall hill: a long spur running out from the western hills
    u=(x+275);k=(z+118); u2=u+22*fbm(x/120+2,z/120,3);k2=k+22*fbm(x/120,z/120+6,3)
    q=np.hypot(np.where(u2<0,u2/2.6,u2/1.05),k2)
    h=np.maximum(h,lerp(h,46.0+5*fbm(x/90,z/90,3)*ss(20,60,np.hypot(u,k))+.03*np.maximum(-u,0),np.exp(-(q/108)**2.3)))
    # --- village terrace
    v=np.hypot((x+30)/1.25,(z+490)); h=lerp(h,6.5+1.6*fbm(x/60,z/60,2),ss(160,85,v))
    return h
def grid(n,half,cx0=0,cz0=0):
    a=(np.arange(n)+.5)/n*2*half-half
    X,Z=np.meshgrid(a,a); return X+cx0,Z+cz0
@nb.njit(fastmath=True)
def erode(h,mask,n,seed):
    np.random.seed(seed); S=h.shape[0]
    flow=np.zeros(h.shape)
    for _ in range(n):
        x=np.random.random()*(S-4)+1;y=np.random.random()*(S-4)+1
        if mask[int(y),int(x)]<.05: continue
        dx=dy=0.;sp=1.;wa=1.;se=0.
        for it in range(70):
            xi=int(x);yi=int(y);fx=x-xi;fy=y-yi
            a=h[yi,xi];b=h[yi,xi+1];c=h[yi+1,xi];d=h[yi+1,xi+1]
            gx=(b-a)*(1-fy)+(d-c)*fy;gy=(c-a)*(1-fx)+(d-b)*fx
            H=a*(1-fx)*(1-fy)+b*fx*(1-fy)+c*(1-fx)*fy+d*fx*fy
            dx=dx*.12-gx*.88;dy=dy*.12-gy*.88;l=(dx*dx+dy*dy)**.5
            if l<1e-6: break
            dx/=l;dy/=l;x+=dx;y+=dy
            if x<2 or y<2 or x>S-4 or y>S-4: break
            X=int(x);Y=int(y);u=x-X;v=y-Y
            H2=h[Y,X]*(1-u)*(1-v)+h[Y,X+1]*u*(1-v)+h[Y+1,X]*(1-u)*v+h[Y+1,X+1]*u*v
            dh=H2-H;cap=max(-dh,.02)*sp*wa*3.2;m=mask[yi,xi]
            flow[yi,xi]+=wa
            if se>cap or dh>0:
                q=min(dh,se) if dh>0 else (se-cap)*.25
                q*=m;se-=q
                h[yi,xi]+=q*(1-fx)*(1-fy);h[yi,xi+1]+=q*fx*(1-fy);h[yi+1,xi]+=q*(1-fx)*fy;h[yi+1,xi+1]+=q*fx*fy
            else:
                q=min((cap-se)*.28,-dh)*m;se+=q
                for j in range(-1,3):
                    for i in range(-1,3):
                        ww=max(0.,2-((i-fx)**2+(j-fy)**2)**.5)
                        h[yi+j,xi+i]-=q*ww/8.4
            sp=min((max(sp*sp-dh*2.,0.01))**.5,5.);wa*=.975
            if H2<-1: break
    return flow
# sun (points from ground to sun) – azimuth 35deg right of -z, elevation 17deg
EL=np.radians(17);AZ=np.radians(35);SUN=np.array([np.sin(AZ)*np.cos(EL),np.sin(EL),-np.cos(AZ)*np.cos(EL)])
@nb.njit(parallel=True,fastmath=True)
def shadow(h,cell,sx,sz,tan):
    S=h.shape[0];o=np.empty(h.shape)
    for i in nb.prange(S):
        for j in range(S):
            m=-50.;t=2.;
            while True:
                x=j+sx*t;y=i+sz*t
                if x<0 or y<0 or x>=S-1 or y>=S-1 or t*cell*tan>650: break
                X=int(x);Y=int(y);u=x-X;v=y-Y
                H=h[Y,X]*(1-u)*(1-v)+h[Y,X+1]*u*(1-v)+h[Y+1,X]*(1-u)*v+h[Y+1,X+1]*u*v
                m=max(m,H-t*cell*tan); t+=1. if t<60 else 2.
            o[i,j]=m
    return o
@nb.njit(parallel=True,fastmath=True)
def ao(h,cell):
    S=h.shape[0];o=np.empty(h.shape);D=12
    for i in nb.prange(S):
        for j in range(S):
            s=0.
            for k in range(D):
                a=k*2*np.pi/D+.2;c=np.cos(a);d=np.sin(a);mx=0.;t=1.5
                while t<70:
                    X=int(j+c*t);Y=int(i+d*t)
                    if X<0 or Y<0 or X>=S or Y>=S: break
                    mx=max(mx,(h[Y,X]-h[i,j])/(t*cell));t*=1.45
                s+=1-mx/np.sqrt(1+mx*mx)
            o[i,j]=s/D
    return o
if __name__=='__main__':
    X,Z=grid(N,HALF); h=base(X,Z)
    edge=np.minimum(HALF-np.abs(X),HALF-np.abs(Z)); mask=ss(20,160,edge)*ss(1.5,14,h)*(.04+.96*ss(70,150,h))*ss(40,110,np.hypot(X+275,Z+118))*ss(110,200,np.hypot(X+30,Z+490))
    flow=erode(h,mask,900000,3)
    h=np.where(mask>0,lerp(h,gaussian_filter(h,.6),.6),h)
    flow=np.clip(np.log1p(gaussian_filter(flow,.8))/5,0,1)
    tan=np.tan(EL);S=shadow(h,CELL,np.sin(AZ),-np.cos(AZ),tan);S=gaussian_filter(S,.8)
    a=ao(h,CELL)
    q=lambda v:np.round((np.clip(v,-60,900)+60)*64).astype(np.uint16)
    def pk(v):  # per-row delta, then split bytes
        d=np.diff(v.astype(np.int32),axis=1,prepend=0).astype(np.uint16)
        return base64.b64encode(zlib.compress(np.stack([(d>>8).astype(np.uint8),(d&255).astype(np.uint8)]).tobytes(),9)).decode()
    def pk8(v):
        v=np.round(np.clip(v,0,1)*255).astype(np.uint8);d=np.diff(v.astype(np.int16),axis=1,prepend=0).astype(np.uint8)
        return base64.b64encode(zlib.compress(d.tobytes(),9)).decode()
    M=512;FH=9600.;Xf,Zf=grid(M,FH);f=base(Xf,Zf,False); f=np.where(np.maximum(abs(Xf),abs(Zf))>1700,lerp(gaussian_filter(f,5)*.72,gaussian_filter(f,1.8)*.72,.42),f)
    np.savez_compressed('world.npz',h=h.astype(np.float32),S=S.astype(np.float32),ao=a.astype(np.float32),flow=flow.astype(np.float32),far=f.astype(np.float32))
    open('../site/world-data.js','w').write('// Baked valley data. Regenerate with bake/world.py.\nexport default '+repr(dict(n=N,cell=CELL,h=pk(q(h)),s=pk(q(S[::2,::2])),ao=pk8(a[::2,::2]),flow=pk8(flow[::2,::2]),farN=M,farHalf=FH,far=pk(q(f)))).replace("'",'"')+';\n')
    print(h.min(),h.max(),S.max(),len(open('../site/world-data.js').read())/1e6)
    from PIL import Image
    gy,gx=np.gradient(h,CELL);nn=np.stack([-gx,np.ones_like(h),-gy],-1);nn/=np.linalg.norm(nn,axis=-1,keepdims=True)
    lit=np.clip(nn@SUN,0,1)*ss(-1,3,h-S)
    col=np.where((h>0)[...,None],np.array([.62,.6,.4]),np.array([.1,.3,.4]))*(lit*1.4+a*.45)[...,None]
    Image.fromarray((np.clip(col,0,1)**.6*255).astype(np.uint8)).resize((1024,1024)).save('map.png')
