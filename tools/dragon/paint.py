import numpy as np
from sdf import *;from parts import *
# spine from chin to tail tip: (y,z)
SP=np.array([(1.50,.86),(1.36,.60),(1.18,.46),(.99,.32),(.81,.16),(.76,-.12),(.75,-.40),(.67,-.68),(.53,-.98),(.43,-1.29),(.45,-1.60),(.62,-1.85),(.86,-1.95),(1.10,-1.93)])
SC=catmull(np.c_[SP[:,0]*0,SP],600);ST=n1(np.gradient(SC,axis=0));SV=np.cross(ST,[1.,0,0]);SV=SV*np.where((SV*np.array([0,-1.,.0])).sum(1)[:,None]<0,-1,1)
for i in range(1,600):
    if SV[i]@SV[i-1]<0: SV[i]*=-1
if SV[300][1]>0: SV=-SV
from scipy.spatial import cKDTree
_k=cKDTree(SC);SL=np.r_[0,np.cumsum(np.linalg.norm(np.diff(SC,axis=0),axis=1))]
def spine(P):
    _,i=_k.query(P);d=n1(P-SC[i]);return SL[i],(d*SV[i]).sum(1),i
def dots(P,L):
    m=np.zeros(len(P))
    A=np.c_[np.abs(P[:,0]),P[:,1:]]
    for x,y,z,r in L: m=np.maximum(m,ss(r*1.12,r*.88,np.linalg.norm(A-np.array([x,y,z]),axis=1)))
    return m
FRECK=[
 (.35,.82,-.18,.036),(.40,.70,-.28,.047),(.40,.56,-.22,.030),(.38,.66,-.45,.034),(.33,.84,-.36,.027),(.40,.52,-.38,.021),
 (.355,.86,.18,.030),(.37,.78,.29,.036),(.36,.66,.20,.025),(.355,.66,.34,.019),
 (.20,.66,-.74,.031),(.165,.56,-.92,.027),(.135,.48,-1.10,.023),(.115,.44,-1.27,.019),(.10,.44,-1.43,.016)]
def body(P,N,detail=False):
    s,ven,i=spine(P);ax=np.abs(P[:,0]);y,z=P[:,1],P[:,2]
    dT=evpart(P,0);dL=evpart(P,1);dW=evpart(P,2);dH=evpart(P,3)
    c=mix(CORAL,ROSE,ss(.15,-.95,ven)*.9)                              # saddle toward rose on the back
    c=mix(c,hexc('#ff9470'),ss(.0,.5,ven)*.6)
    isL=ss(.02,-.02,dL-dT)
    leg=mix(CORAL,ROSE,ss(.45,.8,y)*.35)
    c=mix(c,leg,isL*.8)
    # cream belly
    b=ss(.60,.68,ven+.05*np.sin(s*0))*(1-isL)*ss(.03,.06,np.minimum(dW,dL+.035)-dT+.06)
    hd=ss(.03,-.03,dH-dT)
    plate=.5+.5*np.cos(s*2*np.pi/.088);groove=ss(.86,1.,plate)
    bc=mix(CREAM,hexc('#ffcf9c'),ss(.95,.62,ven)*.7);bc=mix(bc,hexc('#f0a070'),groove*.65)
    c=mix(c,bc,b*(1-hd))
    # head
    h=mix(CORAL,ROSE,ss(1.70,1.95,y-.10*(z-.6))*.9)
    h=mix(h,hexc('#ff9a78'),ss(1.62,1.45,y)*.6)
    jawline=1.50+.055*ss(1.05,.72,z)+.02*ss(.0,.2,ax)*0
    muz=ss(.018,-.018,y-(jawline-.012-.75*np.maximum(ax-.11,0)*ss(1.0,.7,z)))*ss(.55,.70,z)
    h=mix(h,CREAM,muz)
    h=mix(h,hexc('#ffb088'),ss(.10,.0,np.linalg.norm(np.c_[ax,(y-1.60)*1.2,z-1.18],axis=1))*.55)
    # blush
    A=np.c_[ax,y,z];h=mix(h,hexc('#ff5a6e'),np.exp(-(np.linalg.norm(A-np.array([.31,1.47,.83]),axis=1)/.075)**2)*.45)
    # plum eyeliner on the rim of the lid
    q=A-EC;r=np.linalg.norm(q,axis=1);u=q@EU;v=q@EV;w=q@EF
    ca,sa=np.cos(.12),np.sin(.12);uu=ca*u+sa*v;vv=-sa*u+ca*v;op=(np.sqrt((uu/.112)**2+((vv+.004)/.116)**2)-1)*.112;op=np.maximum(op,vv-(.078-.10*uu-3.2*uu*uu))
    line=ss(.024+.010*ss(-.05,.1,vv),.010,op)*(w>0)*ss(.26,.2,r);h=mix(h,PLUM*.72,line)
    halo=ss(.075,.02,op)*(w>0)*ss(.28,.2,r);h=mix(h,mix(h,ROSE,.55*np.ones(len(P))),halo*(1-line)*ss(-.04,.06,v))
    # sun mark: teardrop on the brow
    ty=(z-.86);tx=ax/(.046*np.clip(1-((ty+.0)/.17),.05,1.6)**.8);sun=ss(1.12,.9,np.sqrt(tx**2+(ty/.125)**2))*(y>1.75)
    h=mix(h,GOLD,sun)
    # nostril + mouth interior
    h=mix(h,PLUM*.8,ss(.034,.016,np.linalg.norm(A-np.array([.070,1.632,1.158]),axis=1)))
    dm=evpart(P,4);inm=ss(.006,-.004,dm-0.004)*(z>.79);lipin=np.abs(N[:,1])
    h=mix(h,hexc('#a3244f'),inm*ss(.55,.8,lipin)*ss(.0,1.,1.)*ss(.168,.135,ax/np.clip((1.30-z)*3.2,.05,1)))
    c=mix(c,h,hd)
    # wing arm
    a=mix(ROSE,CORAL,ss(.25,.9,ax));c=mix(c,a,ss(.02,-.03,dW-np.minimum(dT,dL)))
    # plum socks
    k=ss(.30,.07,y)*ss(.06,.0,dL);c=mix(c,mix(ROSE,PLUM,ss(.22,.05,y)),k*.92)
    # tail tip fades to teal
    c=mix(c,TEAL,ss(.50,.98,y)*ss(-1.45,-1.7,z)*.95)
    fr=dots(P,FRECK);c=mix(c,hexc('#ffd05a'),fr*(1-b*(1-hd)))
    return c
def bump(P):
    """height (world units) for the normal map"""
    s,ven,i=spine(P);dT=evpart(P,0);dL=evpart(P,1);dH=evpart(P,3)
    b=ss(.60,.70,ven)*ss(-.02,.03,dL-dT)*ss(-.03,.03,dH-dT)
    plate=.5+.5*np.cos(s*2*np.pi/.088)
    return -.006*b*ss(.72,1.,plate)+.0022*dots(P,FRECK)
def wing(j,S,T,side):
    c=mix(hexc('#0b6f95'),TEAL,ss(.0,.45,T));c=mix(c,hexc('#4fd6bd'),ss(.4,.80,T));c=mix(c,hexc('#ffe7a6'),ss(.74,.93,T+.05*np.sin(np.pi*S)))
    # shade next to the bones
    e=np.minimum(S,1-S);c=mix(c,hexc('#0a5a86'),np.exp(-(e/.07)**2)*ss(1.,.5,T)*.65)
    # soft veins branching from the fingers
    for k,(t0) in enumerate([.30,.46,.62]):
        for q in (S,1-S):
            line=np.abs(T-(t0+q*.42));c=mix(c,hexc('#0d7fa0'),ss(.013,.004,line)*ss(.42,.05,q)*.55)
    # pollen moons: three spots per lobe
    for cx,cy,r in [(.5,.70,.105),(.27,.60,.060),(.73,.60,.060)]:
        asp=1.9 if j<3 else 1.3
        d=np.sqrt((S-cx)**2+((T-cy)*asp)**2);c=mix(c,hexc('#ffd05a'),ss(r*1.06,r*.94,d));c=mix(c,hexc('#ff8a5c'),ss(r*.60,r*.48,d)*(cx==.5))
    c=mix(c,GOLD,ss(.953,.965,T))
    return mix(c,c*np.array([.9,.92,.98]),side)
def eye(u,v):
    # u,v in [0,1]; radius 1 = 112 deg from the pole
    x=(u-.5)*2;y=(v-.5)*2;y0=y-.0;r=np.sqrt(x*x+y0*y0);R0=.50
    q=r/R0;c=mix(hexc('#fff3df'),hexc('#ffd9c2'),ss(.5,.9,r))
    iris=mix(hexc('#ffd65a'),hexc('#1fb487'),ss(-.75,.35,(y/R0)));iris=mix(iris,hexc('#0c5a72'),ss(.2,1.,y/R0)*.8)
    an=np.arctan2(y,x);iris=mix(iris,iris*1.22,ss(.35,1.,np.abs(np.sin(an*13+.6*np.sin(an*5))))*ss(.35,.8,q)*.5)
    iris=mix(iris,hexc('#0f3044'),ss(.84,1.,q)*.95)
    c=mix(c,iris,ss(1.03,.985,q))
    p=np.sqrt((x/.92)**2+(y0/1.05)**2)/(R0*.68);c=mix(c,hexc('#171029'),ss(1.05,.96,p))
    for hx,hy,hr,a in [(-.135,.175,.092,1.),(.125,-.150,.045,.85),(-.02,-.24,.022,.6)]:
        c=mix(c,np.ones(3),ss(hr*1.07,hr*.93,np.hypot(x-hx,y-hy))*a)
    return c
def wing_vc(p):
    c=[]
    for w,n in zip(p['w'],p['sizes']): c.append(wing(w[1],w[2],w[3],np.repeat([0,1],n//2)))
    return np.vstack(c)
