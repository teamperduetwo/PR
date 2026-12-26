"""Sculpts the stand-in dragons (our own species) as signed distances, meshes and skins them."""
import numpy as np, zlib, base64, sys
from skimage.measure import marching_cubes
from scipy.ndimage import map_coordinates
V=lambda *a: np.array(a,float)
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
def cone(p,a,b,ra,rb,sq=(1,1,1)):
    s=np.array(sq); q=(p-a)/s; d=(b-a)/s; t=np.clip((q@d)/(d@d),0,1); return (np.linalg.norm(q-t[...,None]*d,axis=-1)-(ra+(rb-ra)*t))*min(sq)
def ell(p,c,r,R=None):
    q=p-c
    if R is not None: q=q@R
    r=np.array(r); k0=np.linalg.norm(q/r,axis=-1); k1=np.linalg.norm(q/r**2,axis=-1); return k0*(k0-1)/np.maximum(k1,1e-6)
def rot(ax,a):
    c,s=np.cos(a),np.sin(a); return {'x':np.array([[1,0,0],[0,c,-s],[0,s,c]]),'y':np.array([[c,0,s],[0,1,0],[-s,0,c]]),'z':np.array([[c,-s,0],[s,c,0],[0,0,1]])}[ax]
def catmull(P,n):
    P=np.array(P,float); Q=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]); out=[]
    for t in np.linspace(0,len(P)-1,n):
        i=min(int(t),len(P)-2);f=t-i;a,b,c,d=Q[i:i+4]
        out.append(.5*(2*b+(c-a)*f+(2*a-5*b+4*c-d)*f*f+(3*b-a-3*c+d)*f**3))
    return np.array(out)
class D:
  def __init__(s,baby):
    s.baby=baby; b=baby
    # spine: x,y,z,rx,ry
    if not b:
        s.spine=np.array([[0,.92,3.50,.165,.175],[0,.80,2.95,.175,.20],[0,.60,2.40,.215,.255],[0,.36,1.85,.32,.39],[0,.10,1.20,.56,.68],[0,.0,.55,.62,.74],[0,.03,-.25,.52,.56],[0,.09,-1.05,.42,.42],[0,.12,-1.8,.29,.29],[0,.12,-2.7,.20,.20],[0,.10,-3.7,.14,.14],[0,.08,-4.8,.095,.095],[0,.08,-5.9,.06,.06],[0,.1,-6.7,.035,.035]])
        s.hc=V(0,1.0,3.80); s.hs=1.12
        s.sh=V(.42,.42,1.05); s.el=V(1.75,.62,.42); s.wr=V(3.15,.66,1.55)
        s.tips=[V(7.6,.50,.35),V(6.9,.42,-1.75),V(5.25,.36,-3.1),V(3.2,.30,-3.35)]; s.flank=V(.30,.16,-1.55)
    else:
        s.spine=np.array([[0,.74,1.55,.27,.27],[0,.60,1.25,.25,.27],[0,.38,.95,.31,.35],[0,.12,.55,.45,.50],[0,.0,.1,.50,.56],[0,.0,-.4,.44,.47],[0,.05,-.9,.31,.31],[0,.08,-1.45,.20,.20],[0,.09,-2.1,.13,.13],[0,.1,-2.8,.08,.08],[0,.12,-3.4,.045,.045]])
        s.hc=V(0,.98,1.86); s.hs=1.42
        s.sh=V(.36,.36,.42); s.el=V(1.05,.5,.05); s.wr=V(1.75,.54,.75)
        s.tips=[V(3.9,.44,.1),V(3.55,.4,-.95),V(2.7,.36,-1.6),V(1.65,.3,-1.7)]; s.flank=V(.24,.12,-.85)
    s.bones()
  def bones(s):
    B=[('root',-1,V(0,0,0))]; z=lambda f:catmull(s.spine[:,:3],200)[int(f*199)]
    S=s.spine[:,:3]
    if not s.baby: neck=[S[4]*.4+S[3]*.6,S[2],S[1],S[0]+V(0,.03,.0)]; tail=[S[i]*(1-f)+S[i+1]*f for i,f in((7,.5),(8,.5),(9,.4),(10,.2),(10,.9),(11,.6),(12,.3))]; hip=S[7]; ch=S[4]
    else: neck=[S[3]*.4+S[2]*.6,S[2]*.3+S[1]*.7,S[1]*.4+S[0]*.6,S[0]+V(0,.05,.06)]; tail=[S[i]*(1-f)+S[i+1]*f for i,f in((6,.3),(7,.0),(7,.7),(8,.4),(8,.95),(9,.4),(9,.8))]; hip=S[5]; ch=S[3]
    B+=[('chest',0,ch),('hip',0,hip)]
    p=1
    for i,q in enumerate(neck): B.append((('neck%d'%(i+1)) if i<3 else 'head',p,q)); p=len(B)-1
    B.append(('jaw',p,s.hc+V(0,-.12,-.02)*s.hs)); p=2
    for i,q in enumerate(tail): B.append(('tail%d'%(i+1),p,q)); p=len(B)-1
    for sd,m in (('L',1),('R',-1)):
        f=V(m,1,1); B.append(('sh'+sd,1,s.sh*f)); a=len(B)-1; B.append(('el'+sd,a,s.el*f)); B.append(('wr'+sd,a+1,s.wr*f)); w=a+2
        for i,t in enumerate(s.tips):
            k=s.wr*.52+t*.48+V(0,.05,0); B.append(('f%d%sa'%(i+1,sd),w,(s.wr*.94+t*.06)*f)); B.append(('f%d%sb'%(i+1,sd),len(B)-1,k*f))
    s.B=B; s.idx={b[0]:i for i,b in enumerate(B)}
  def head(s,p):
    c=s.hc;h=s.hs; q=(p-c)/h; q=q.copy(); q[...,0]=np.sqrt(q[...,0]**2+6e-5)
    d=ell(q,V(0,.03,-.08),(.185,.17,.32))
    d=smin(d,cone(q,V(0,.0,.12),V(0,-.075,.98),.150,.070,(1,.92,1)),.10)
    d=smin(d,ell(q,V(0,-.055,.98),(.088,.068,.13)),.05)
    d=smin(d,cone(q,V(0,.115,.16),V(0,.035,.86),.050,.022),.055)                 # bridge
    d=smin(d,cone(q,V(.062,.02,.93),V(.085,.0,.84),.030,.022),.035)              # nostril swelling
    d=smin(d,ell(q,V(.135,-.10,-.06),(.095,.135,.20)),.06)                       # jaw muscle
    d=smin(d,cone(q,V(.150,-.015,.12),V(.095,-.045,.62),.045,.022),.05)          # cheekbone
    e=V(.158,.052,.215); s.eye=c+h*e; s.eyer=h*.066
    d=smax(d,-(np.linalg.norm(q-e-V(.02,0,.0),axis=-1)-.070),.03)
    d=smin(d,cone(q,V(.105,.105,.40),V(.185,.135,.13),.026,.046),.03)            # brow, low over the eye
    d=smin(d,cone(q,V(.185,.135,.13),V(.215,.145,-.06),.046,.030),.03)
    d=smin(d,cone(q,V(.135,-.010,.34),V(.190,.000,.12),.018,.026),.025)          # lower lid
    d=smax(d,-ell(q,V(.092,.002,.965),(.022,.016,.036)),.014)
    my=-.118-.055*np.clip((.95-q[...,2])/.9,0,1)+.035*np.sin(np.clip((.95-q[...,2])/.95,0,1)*np.pi*2)
    j=cone(q,V(0,-.165,-.02),V(0,-.155,.86),.105,.046,(1.05,.8,1)); j=smin(j,cone(q,V(0,-.19,.70),V(0,-.235,.80),.03,.012),.05); d=smin(d,j,.02)
    groove=np.maximum(np.abs(q[...,1]-my)-.007,np.maximum(.02-q[...,2],-(d+.020))); d=smax(d,-groove,.012)
    a=np.full(d.shape,9.)                                                        # horns: long, swept, slightly lyre-shaped, one tine
    P=[V(.115,.13,-.12),V(.19,.27,-.38),V(.245,.34,-.78),V(.23,.44,-1.22),V(.18,.60,-1.52)]; r=(.070,.058,.045,.032,.020)
    K=catmull(np.column_stack([np.array(P),np.array(r)]),11)
    for u,v in zip(K[:-1],K[1:]): a=smin(a,cone(q,u[:3],v[:3],u[3],v[3]),.01)
    a=smin(a,cone(q,V(.215,.30,-.56),V(.33,.47,-.86),.036,.016),.03)
    for A,B,rr in ((V(.20,-.07,-.18),V(.33,-.09,-.50),.042),(V(.17,-.17,-.16),V(.26,-.24,-.42),.034),(V(.185,.03,-.22),V(.32,.07,-.58),.034)): a=smin(a,cone(q,A,B,rr,.015),.02)
    # ridges around the horns
    a=a+.0045*np.sin(q[...,2]*62)*np.clip((-.2-q[...,2])/.1,0,1)*np.clip((q[...,2]+1.2)/.2,0,1)
    return smin(d,a,.018)*h, a*h
  def sdf(s,p0):
    p=p0.copy(); p[...,0]=np.abs(p[...,0]); S=s.spine; d=np.full(p.shape[:-1],9.); K=catmull(S,46 if not s.baby else 34)
    for i in range(len(K)-1):
        a,b=K[i],K[i+1]; sq=(a[3]+b[3])/(a[4]+b[4]); d=np.minimum(d,cone(p,a[:3],b[:3],a[4],b[4],(sq,1,1))) if i==0 else smin(d,cone(p,a[:3],b[:3],a[4],b[4],(sq,1,1)),.02)
    b=s.baby; k=1 if not b else .72; o=V(0,0,0) if not b else V(-.02,0,-.35)
    P=lambda x,y,z: V(x,y,z)*k+o
    # chest keel, shoulders
    d=smin(d,ell(p,P(0,-.42,1.15),(.26*k,.38*k,.62*k)),.2); d=smin(d,ell(p,s.sh+V(-.04,-.1,-.12)*k,(.24*k,.26*k,.5*k)),.16)
    # fore legs, folded back
    leg=cone(p,P(.40,-.42,1.05),P(.52,-.85,.55),.2*k,.13*k); leg=smin(leg,cone(p,P(.52,-.85,.55),P(.50,-.83,-.12),.115*k,.075*k),.07*k)
    for t in(-.09,0,.09): leg=smin(leg,cone(p,P(.50+t*.5,-.84,-.1),P(.50+t*1.5,-.86,-.42),.05*k,.03*k),.035*k)
    d=smin(d,leg,.09*k)
    # hind legs, trailing
    leg=smin(ell(p,P(.33,-.06,-1.0),(.22*k,.34*k,.52*k)),cone(p,P(.38,-.18,-1.1),P(.46,-.40,-1.75),.24*k,.12*k),.1*k); leg=smin(leg,cone(p,P(.46,-.40,-1.75),P(.42,-.26,-2.42),.105*k,.065*k),.07*k)
    for t in(-.09,0,.09): leg=smin(leg,cone(p,P(.42+t*.5,-.26,-2.4),P(.42+t*1.5,-.25,-2.78),.048*k,.026*k),.035*k)
    d=smin(d,leg,.1*k)
    hd,ant=s.head(p); return smin(d,hd,.10*(1.3 if b else 1)),ant,d
  def body(s,vox):
    S=s.spine; lo=V(-1.05,-1.25,S[-1,2]-.12);hi=V(1.05,2.1 if not s.baby else 2.0,s.hc[2]+1.25*s.hs*(1 if not s.baby else .7))
    ax=[np.arange(lo[i],hi[i]+vox,vox) for i in range(3)]; ax[0]=ax[0]-ax[0].mean()
    G=np.stack(np.meshgrid(*ax,indexing='ij'),-1).astype(np.float32); d=np.empty(G.shape[:3],np.float32)
    for i in range(0,G.shape[2],24): d[:,:,i:i+24]=s.sdf(G[:,:,i:i+24].astype(float))[0]
    v,f,_,_=marching_cubes(d,0,spacing=(vox,)*3); f=f[:,::-1]; o=V(ax[0][0],ax[1][0],ax[2][0]); v=v+o
    e=.012; n=np.stack([s.sdf(v+V(*(e if j==i else 0 for j in range(3))))[0]-s.sdf(v-V(*(e if j==i else 0 for j in range(3))))[0] for i in range(3)],-1); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    # make winding agree with normals
    fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); 
    if (fn*n[f[:,0]]).sum()<0: f=f[:,::-1]
    occ=np.ones(len(v))
    for r in (.06,.14,.3,.55): occ-= np.clip(1-s.sdf(v+n*r)[0]/r,0,1)*.24
    _,ant,_=s.sdf(v); q=v.copy()
    y=np.interp(v[:,2],S[::-1,2],S[::-1,1]); ry=np.interp(v[:,2],S[::-1,2],S[::-1,4])
    dn=np.clip(-(v[:,1]-y)/ry,-2,2); belly=np.clip((dn-.28)/.4,0,1)*np.clip((.75*ry*1.1-np.abs(v[:,0]))/.18+.6,0,1)*(np.clip(-n[:,1]+.75,0,1))
    hz=(v-s.hc)/s.hs; ih=hz[:,2]>-.05; belly=np.where(ih,np.clip((-.09-hz[:,1]-.05)/.05,0,1),belly)
    m=np.stack([np.clip(belly,0,1),(ant<.012*s.hs).astype(float),np.clip(occ,0,1),np.zeros(len(v))],-1)
    return v,n,f,m,s.weights(v)
  def weights(s,v):
    I=s.idx;n=len(v);W=np.zeros((n,len(s.B)))
    pos={b[0]:b[2] for b in s.B}
    chain=['tail7','tail6','tail5','tail4','tail3','tail2','tail1','hip','root','chest','neck1','neck2','neck3','head']
    zs=[pos[c][2] for c in chain]; zs[8]=(pos['hip'][2]*.6+pos['chest'][2]*.4); 
    # each joint takes over around its own head position
    N=['tail7','tail6','tail5','tail4','tail3','tail2','tail1']; 
    c=[]; 
    for i,b in enumerate(chain):
        if b.startswith('tail'):
            k=int(b[4:]); a=pos[b][2]; e=pos['tail%d'%(k+1)][2] if k<7 else s.spine[-1,2]; c.append((a+e)/2)
        elif b in('hip',): c.append(pos['hip'][2]-.1)
        elif b=='root': c.append(zs[8])
        elif b=='chest': c.append(pos['chest'][2])
        else:
            o=['neck1','neck2','neck3','head']; k=o.index(b); a=pos[b][2]; e=pos[o[k+1]][2] if k<3 else a+.3*s.hs; c.append((a+e)/2)
    c=np.array(c); z=v[:,2]; j=np.clip(np.searchsorted(c,z)-1,0,len(c)-2); t=np.clip((z-c[j])/(c[j+1]-c[j]),0,1); t=t*t*(3-2*t)
    ci=np.array([I[b] for b in chain]); W[np.arange(n),ci[j]]+=1-t; W[np.arange(n),ci[j+1]]+=t
    h=(v-s.hc)/s.hs   # antlers and ears lie over the neck but belong to the head
    k=np.clip(((v[:,1]-np.interp(z,s.spine[::-1,2],s.spine[::-1,1]))-np.interp(z,s.spine[::-1,2],s.spine[::-1,4])*1.12)/.06,0,1)*(h[:,2]>-1.3)*(h[:,2]<.1)
    side=np.clip((np.abs(v[:,0])-.30*s.hs)/.05,0,1)*(h[:,2]>-.62)*(h[:,2]<.1)*(h[:,1]>-.3); k=np.maximum(k,side)
    W*=(1-k)[:,None]; W[:,I['head']]+=k
    return W
  def tube(s,P,R,wf,seg=9,n=14,flat=1.):
    K=catmull(np.column_stack([np.array(P),np.array(R)]),n);c=K[:,:3];r=np.maximum(K[:,3],.004);T=np.gradient(c,axis=0);T/=np.linalg.norm(T,axis=1,keepdims=True)
    up=V(0,1,0);v=[];nn=[];w=[]
    for i in range(n):
        a=np.cross(T[i],up);a/=np.linalg.norm(a);b=np.cross(a,T[i])
        for j in range(seg):
            t=2*np.pi*j/seg;d=a*np.cos(t)+b*np.sin(t);v.append(c[i]+(a*np.cos(t)+b*np.sin(t)*flat)*r[i]);nn.append(d);w.append(wf(i/(n-1)))
    f=[]
    for i in range(n-1):
        for j in range(seg):
            a=i*seg+j;b=i*seg+(j+1)%seg;f+=[[a,b,a+seg],[b,b+seg,a+seg]]
    v,nn,f=np.array(v),np.array(nn),np.array(f)
    if (np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])*nn[f[:,0]]).sum()<0: f=f[:,::-1]
    return v,nn,f,np.tile([0,0,1,0],(len(v),1)).astype(float),np.array(w)
  def one(s,**k):
    w=np.zeros(len(s.B))
    for a,b in k.items(): w[s.idx[a]]=b
    return w
  def finger(s,i,n):
    t=s.tips[i]; k=s.wr*.52+t*.48+V(0,.10,0)*(1 if not s.baby else .5); return catmull([s.wr,k,t],n)
  def fw(s,i,v):
    a,b='f%dLa'%(i+1),'f%dLb'%(i+1); q=np.clip((v-.40)/.2,0,1);q=q*q*(3-2*q); r=np.clip(v/.12,0,1); return s.one(wrL=1-r)+r*(s.one(**{a:1-q})+s.one(**{b:q}))
  def sheet(s,pf,wf,nu,nv):
    v=[];w=[];m=[]
    for i in range(nu+1):
        for j in range(nv+1):
            u,t=i/nu,j/nv; v.append(pf(u,t)); w.append(wf(u,t)); m.append([0,0,1,.35+.65*t*0+.65*np.sin(np.pi*min(max(u,0),1))**.5])
    f=[]
    for i in range(nu):
        for j in range(nv):
            a=i*(nv+1)+j;f+=[[a,a+1,a+nv+1],[a+1,a+nv+2,a+nv+1]]
    v=np.array(v);f=np.array(f); fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); n=np.zeros_like(v)
    for k in range(3): np.add.at(n,f[:,k],fn)
    if n[:,1].sum()<0: n=-n; f=f[:,::-1]
    n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9; return v,n,f,np.array(m),np.array(w)
  def wing(s,q):
    k=1 if not s.baby else .62; parts=[]; I=s.one
    nt=int(16*q)+2; sg=max(5,int(10*q)); base=s.sh+V(-.18,-.12,-.05)*k
    parts.append(s.tube([base,s.sh*.6+s.el*.4,s.el],[.23*k,.17*k,.115*k],lambda t:I(shL=1-max(0,(t-.85)/.3),elL=max(0,(t-.85)/.3)) if t>.15 else I(chest=.4,shL=.6),sg,nt))
    parts.append(s.tube([s.el,s.el*.6+s.wr*.4,s.wr],[.115*k,.125*k,.085*k],lambda t:I(elL=1-max(0,(t-.85)/.3)-max(0,(.15-t)/.3),wrL=max(0,(t-.85)/.3),shL=max(0,(.15-t)/.3)),sg,nt))
    parts.append(s.tube([s.wr,s.wr+V(.08,.12,.22)*k,s.wr+V(.22,.10,.42)*k],[.075*k,.05*k,.005],lambda t:I(wrL=1),sg,6)); parts[-1][3][:,1]=1
    for i in range(4): F=s.finger(i,7); parts.append(s.tube(F,np.linspace(.072 if i==0 else .055,.012,7)*k,lambda t,i=i:s.fw(i,t),max(5,sg-3),nt+4))
    nu,nv=int(12*q)+2,int(16*q)+2; dense=[s.finger(i,60) for i in range(4)]
    def at(i,t): x=t*59;a=min(int(x),58);return dense[i][a]*(1-(x-a))+dense[i][a+1]*(x-a)
    bil=lambda u,t,A:-.16*k*np.sin(np.pi*u)*np.sin(np.pi*min(t*.9+.08,1))*A
    for i in range(3):
        parts.append(s.sheet(lambda u,t,i=i:(lambda tt:at(i,tt)*(1-u)+at(i+1,tt)*u+V(0,bil(u,t,1.1),0))(t*(1-(.17 if i else .14)*np.sin(np.pi*u)**.8)),lambda u,t,i=i:s.fw(i,t)*(1-u)+s.fw(i+1,t)*u,nu,nv))
    # inner sail: finger four to the flank
    def inner(u,t):
        top=s.wr*(1-u)+s.el*u if u<=1 else 0; A=at(3,t); C=s.el*(1-t)+(s.flank*.35+s.el*.25+V(.9,.25,-2.75)*k*.4)*t if False else s.el*(1-t)+(V(1.55,.30,-2.45)*k if not s.baby else V(.85,.28,-1.4))*t
        tt=1-.12*np.sin(np.pi*u); A=at(3,t*tt); C=s.el+(C-s.el)*tt; return A*(1-u)+C*u+V(0,bil(u,t,1),0)
    q1=lambda t:s.one(elL=1-.75*t,hip=.35*t,shL=.4*t)
    parts.append(s.sheet(inner,lambda u,t:s.fw(3,t)*(1-u)+q1(t)*u if t>.02 else s.one(wrL=1-u,elL=u),nu,nv))
    E=(V(1.55,.30,-2.45)*k if not s.baby else V(.85,.28,-1.4))
    def inner2(u,t):
        A=s.el*(1-t)+E*t; C=(s.sh+V(-.1,-.05,-.1)*k)*(1-t)+s.flank*t; tt=1-.10*np.sin(np.pi*u)*t; P=A*(1-u)+C*u; top=s.el*(1-u)+(s.sh+V(-.1,-.05,-.1)*k)*u; return top+(P-top)*tt+V(0,bil(u,t,.7),0)
    parts.append(s.sheet(inner2,lambda u,t:q1(t)*(1-u)+(s.one(shL=.55*(1-t),chest=.45*(1-t),hip=t*1.))*u,nu,nv))
    def pro(u,t):  # skin in front of the elbow
        a=s.sh*(1-u)+s.wr*u+V(0,0,-.32*k*np.sin(np.pi*u)); b=(s.sh*(1-u/.52)+s.el*(u/.52)) if u<.52 else s.el*(1-(u-.52)/.48)+s.wr*((u-.52)/.48); return a*(1-t)+b*t
    parts.append(s.sheet(pro,lambda u,t:s.one(shL=1-u,elL=u*.6,wrL=u*.4),nu+4,3))
    return parts
  def leaf(s,base,dirv,side,L,Wd,w,nu=4,nv=10,curl=.0,roll=.0):
    dirv=dirv/np.linalg.norm(dirv);side=side/np.linalg.norm(side);nn=np.cross(dirv,side)
    prof=lambda t:(np.sin(np.pi*min(t**.72,1))**.85)*Wd+.012
    r=s.sheet(lambda u,t:base+dirv*L*t+side*(u-.5)*2*prof(t)+nn*(curl*t*t*L-roll*(abs(u-.5)*2)**2*prof(t)),lambda u,t:w,nu,nv); m=r[3]; g=np.array([[1-.75*abs(i/nu-.5)*2*(j/nv)**.5,0,1,.6] for i in range(nu+1) for j in range(nv+1)]); m[:]=g; m[:,0]=0; m[:,1]=.5; return r
  def crest(s,q):
    out=[];K=catmull(s.spine,400);k=1 if not s.baby else .75
    zs=np.linspace(s.spine[0,2]-.15,s.spine[-1,2]+.5,40 if not s.baby else 15)
    for i,z in enumerate(zs):
        c=K[np.argmin(np.abs(K[:,2]-z))]; f=i/(len(zs)-1); L=(.17+.20*np.exp(-((f-.14)/.14)**2)+.15*np.exp(-((f-.42)/.22)**2))*k*(1.0 if i%2 else .72)
        b=c[:3]+V(0,c[4]*.93,0); w=s.weights(b[None])[0]; w=s.weights((c[:3])[None])[0]
        out.append(s.leaf(b,V(0,.55,-1.),V(0,1,.55),L*1.3,L*.20,w,2,6))
    e=s.spine[-1,:3]; w=s.one(tail7=1)
    for a,L,W in ((0,1.35,.16),(.34,1.05,.13),(-.34,1.05,.13),(.72,.66,.09),(-.72,.66,.09)): out.append(s.leaf(e+V(0,0,.22)*k,V(np.sin(a),.02,-np.cos(a)),V(np.cos(a),0,np.sin(a)),L*k,W*k,w,4,10,.05,.35))
    return out
  def build(s,vox,q):
    parts=[s.body(vox)]+s.crest(q); L=s.wing(q); mir=[]
    pm=np.arange(len(s.B))
    for nme,i in s.idx.items():
        if nme.startswith(('shL','elL','wrL')): pm[i]=s.idx[nme[:2]+'R']
        elif nme.startswith('f') and nme[2]=='L': pm[i]=s.idx[nme[:2]+'R'+nme[3:]]
    for v,n,f,m,w in L:
        w2=w.copy()
        for i in range(len(s.B)):
            if pm[i]!=i: w2[:,pm[i]]=w[:,i]; w2[:,i]=0
        mir.append((v*V(-1,1,1),n*V(-1,1,1),f[:,::-1],m,w2))
    parts+=L+mir; o=0;O=[[] for _ in range(5)]
    for v,n,f,m,w in parts: 
        for a,b in zip(O,(v,n,f+o,m,w)): a.append(b)
        o+=len(v)
    return [np.concatenate(a) for a in O]
def pack(v,n,f,m,w,dr):
    ix=np.argsort(-w,axis=1)[:,:4]; ww=np.take_along_axis(w,ix,1); ww/=ww.sum(1,keepdims=True); wq=np.round(ww*255).astype(int); wq[:,0]+=255-wq.sum(1)
    sc=np.abs(v).max(); b=b''.join([np.round(v/sc*32767).astype('<i2').tobytes(),f.astype('<u4').tobytes(),np.round(n*127).astype(np.int8).tobytes(),np.round(np.clip(m,0,1)*255).astype(np.uint8).tobytes(),ix.astype(np.uint8).tobytes(),wq.astype(np.uint8).tobytes()])
    return dict(nv=len(v),nf=len(f),scale=float(sc),bones=[[b[0],b[1],[round(float(x),4) for x in b[2]]] for b in dr.B],eye=[round(float(x),4) for x in dr.eye],eyeR=round(float(dr.eyer),4),data=base64.b64encode(zlib.compress(b,9)).decode())
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor as E
    jobs=dict(adult=(False,.030,1.),adultLow=(False,.10,.35))
    def go(k): b,v,q=jobs[k];d=D(b);r=d.build(v,q);return k,pack(*r,d),r
    import json; out={}
    for k in jobs: k,pk,r=go(k); out[k]=pk; print(k,pk['nv'],pk['nf'])
    open('../site/dragon-data.js','w').write('// Baked stand-in dragons. Regenerate with bake/dragon.py.\nexport default '+json.dumps(out,separators=(',',':'))+';\n')
