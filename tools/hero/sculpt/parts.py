"""Svala, the egg keeper: every form of the character, in rest (A) pose. +x = her left, +z = front, feet at y=0."""
import numpy as np
from sdf import *
C=lambda h:np.array([int(h[i:i+2],16)/255 for i in(1,3,5)])
def lerp(a,b,t): t=np.asarray(t)[...,None]; return a*(1-t)+b*t
def ax(P): Q=P.copy();Q[:,0]=np.abs(Q[:,0]);return Q
# ---- cheap value noise for organic variation
_r=np.random.default_rng(4); _G=_r.random((32,32,32))
def noise(P,f):
    q=P*f; i=np.floor(q).astype(int); t=q-i; t=t*t*(3-2*t); o=0
    for a in(0,1):
        for b in(0,1):
            for c in(0,1):
                o=o+_G[(i[:,0]+a)&31,(i[:,1]+b)&31,(i[:,2]+c)&31]*(t[:,0] if a else 1-t[:,0])*(t[:,1] if b else 1-t[:,1])*(t[:,2] if c else 1-t[:,2])
    return o*2-1
# ---- skeleton rest joints
J=dict(hips=(0,2.03,0),spine=(0,2.28,0),chest=(0,2.62,-.02),neck=(0,3.08,-.05),head=(0,3.30,-.03),
 uarm=(.405,2.965,-.045),farm=(.798,2.475,-.065),hand=(1.112,2.055,-.005),thigh=(.185,1.97,0),shin=(.205,1.08,.02),foot=(.215,.22,-.035))
# The head is sculpted in its own larger space, then placed on the body
HSC=.60; HT=A(0,3.90-3.35*.60,0.)
def toW(p): return np.asarray(p,float)*HSC+HT
def hs(P): return (P-HT)/HSC
S,E,W=[A(*J[k]) for k in('uarm','farm','hand')]
# ================= HEAD
EC=A(.168,2.790,.262); ER=.120
EYR=rot('y',9)
def eye_open(Q):
    """2D almond in the eye's own frame: <0 inside the opening. returns d, x', y', z'"""
    q=(Q-EC)@EYR; x,y=q[:,0],q[:,1]
    a=np.radians(6); x,y=x*np.cos(a)+y*np.sin(a),-x*np.sin(a)+y*np.cos(a)
    up=y>0; ry=np.where(up,.0565,.0475); rx=.103
    y2=np.where(up,y,y)
    k0=np.sqrt((x/rx)**2+(y2/ry)**2); k1=np.sqrt((x/rx**2)**2+(y2/ry**2)**2)
    d=np.where(k1<1e-6,-.1,k0*(k0-1)/np.maximum(k1,1e-9))
    d=smax(d,-y-.046,.02)
    return d,x,y,q[:,2]
MOUTH=Ribbon([(-.112,2.508,.352),(-.066,2.494,.405),(0,2.489,.428),(.066,2.496,.405),(.120,2.519,.342)],(0,1,0),[.010]*5,[.0045,.0055,.006,.006,.0045],30)
def sax(P,e=.035): Q=P.copy();Q[:,0]=np.sqrt(Q[:,0]**2+e*e);return Q
def head(P,hi=False):
    Q=ax(P);S_=sax(P)
    d=ell(P,(0,2.935,-.06),(.400,.420,.455))
    d=smin(d,ell(P,(0,2.690,.060),(.300,.330,.325)),.20)
    d=smin(d,ell(P,(0,2.500,.130),(.190,.190,.245)),.16)      # lower face
    d=smin(d,ell(S_,(.205,2.675,.215),(.095,.065,.105)),.10)      # cheekbones
    d=smin(d,cap(S_,(.195,2.520,-.010),(.034,2.352,.268),.072,.054),.13)   # jaw line running into the chin
    d=smin(d,ell(P,(0,2.352,.290),(.072,.055,.058)),.10)
    d=smin(d,ell(S_,(.150,2.890,.300),(.150,.045,.085)),.11)      # brow ridge
    d=smax(d,-ell(S_,(.172,2.800,.440),(.110,.070,.055)),.09)     # eye sockets
    d=smin(d,ell(P,(0,2.495,.330),(.105,.075,.085)),.08)          # mouth
    d=smin(d,ell(P,(0,2.511,.398),(.068,.019,.032)),.020)
    d=smin(d,ell(P,(0,2.466,.394),(.056,.024,.034)),.020)
    d=smax(d,-ell(P,(0,2.432,.440),(.050,.016,.030)),.035)
    d=smin(d,cap(P,(0,2.815,.375),(0,2.640,.446),.022,.033),.060)  # nose
    d=smin(d,ell(sax(P,.010),(.034,2.620,.414),(.021,.020,.030)),.032)
    d=smax(d,-ell(Q,(.020,2.600,.434),(.010,.007,.014)),.012)
    d=smin(d,sph(Q,EC,ER+.013),.035)                               # lids over the eyeball
    o,x,y,z=eye_open(Q)
    d=smax(d,-smax(o,-z,.008),.010)
    d=d+np.where(z>0,.0055*np.exp(-((o-.024)/.0065)**2)*ss(.0,.04,y),0)
    d=smax(d,-MOUTH(P),.009)
    R=rot('y',-24)@rot('z',-8)
    e=ell(Q,(.388,2.735,-.050),(.026,.088,.058),R); e=smin(e,ell(Q,(.370,2.664,-.035),(.020,.030,.030)),.035)
    e=smax(e,-ell(Q,(.412,2.742,-.034),(.019,.058,.033),R),.02); d=smin(d,e,.03)
    n=cap(P,(0,2.50,-.085),(0,1.95,-.075),.160,.172); n=smin(n,cap(Q,(.14,2.56,-.06),(.035,2.02,.045),.035,.04),.06)
    d=smin(d,n,.09)
    if hi: d=d-noise(P,60)*.00022
    return d
SK=dict(base=C('#c08a68'),deep=C('#84503f'),light=C('#dcae8c'),blush=C('#b9604c'),lip=C('#a35548'))
_fr=np.random.default_rng(11)
FREC=np.array([(sx*(.07+.19*a),2.635+.075*b-.01*a,0) for sx in(-1,1) for a,b in _fr.random((26,2))]+[(x,2.675+.05*y,0) for x,y in _fr.random((5,2))*[.09,1]-[.045,0]])
def head_paint(P,N,ao):
    Q=ax(P); s=SK; n=len(P); c=np.broadcast_to(s['base'],(n,3)).copy()
    c=lerp(c,s['light'],.55*ss(2.62,3.0,P[:,1])*ss(-.1,.5,N[:,2]))
    c=lerp(c,s['light'],.5*np.exp(-((P[:,0]/.05)**2+((P[:,1]-2.68)/.09)**2))*(P[:,2]>.3))
    c=lerp(c,s['deep'],.45*ss(2.42,2.24,P[:,1]))
    ck=np.exp(-(((Q[:,0]-.225)/.10)**2+((P[:,1]-2.625)/.075)**2))*(P[:,2]>.05)
    c=lerp(c,s['blush'],.34*ck)
    c=lerp(c,s['blush'],.30*np.exp(-((P[:,0]/.06)**2+((P[:,1]-2.60)/.045)**2))*(P[:,2]>.4))
    ear=ss(.375,.41,Q[:,0])*ss(2.88,2.80,P[:,1])*ss(-.16,-.10,P[:,2])*ss(.14,.08,P[:,2]); c=lerp(c,s['blush'],.40*ear)
    # lips
    up=np.exp(-(((P[:,1]-2.511)/.0165)**2+(P[:,0]/.074)**4)); lo=np.exp(-(((P[:,1]-2.464)/.0205)**2+(P[:,0]/.060)**4))
    c=lerp(c,s['lip'],np.clip(.62*up+.55*lo,0,.8)*(P[:,2]>.3))
    c=lerp(c,C('#6b2c22'),.8*np.exp(-(((Q[:,0]-.021)/.010)**2+((P[:,1]-2.590)/.008)**2))*(P[:,2]>.4))
    m=MOUTH(P); c=lerp(c,C('#4a1b1c'),ss(.005,-.003,m)*.95)
    # eyelid rims and soft shadow above the eye
    o,x,y,z=eye_open(Q); f=(z>0)
    c=lerp(c,C('#7a3a2c'),f*.50*np.exp(-(np.maximum(o,0)/.010)**2))
    c=lerp(c,s['deep'],f*.30*np.exp(-((o-.024)/.022)**2)*(y>0.0))
    for q in FREC:
        r=.0036+.0030*abs(np.sin(q[0]*90)); dd=np.hypot(P[:,0]-q[0],P[:,1]-q[1]); c=lerp(c,C('#8a4a30'),(P[:,2]>.1)*.42*ss(r,r*.35,dd))
    rough=.62-.14*np.exp(-((P[:,0]/.07)**2+((P[:,1]-2.63)/.07)**2))-.22*np.clip(up+lo,0,1)*(P[:,2]>.3)
    return c,rough,np.zeros(n)
# lashes and brows ------------------------------------------------
def _eyept(x,y,off):
    a=np.radians(6); X=x*np.cos(a)-y*np.sin(a); Y=x*np.sin(a)+y*np.cos(a); r=ER+off
    return EC+A(X,Y,np.sqrt(max(r*r-X*X-Y*Y,1e-4)))@EYR.T
_L=[];
for t in np.radians([164,142,118,94,72,50,30,14,2]): _L.append(_eyept(.104*np.cos(t),.0580*np.sin(t),.0145))
LASH=Ribbon(_L,[p-EC for p in _L],[.0035,.0058,.0072,.0082,.0088,.0092,.0092,.0078,.0045],[.004,.0055,.006,.0065,.007,.007,.0065,.0055,.004],40)
BPT=[(.062,2.880,.44),(.125,2.905,.43),(.205,2.912,.385),(.290,2.872,.30)]
def brow_pts():
    return snap(catmull(np.array(BPT),9),lambda q:head(q),.007)
_bp=brow_pts(); BROW=Ribbon(_bp,grad(head,_bp),catmull(np.array([.0145,.0175,.014,.0065]),9),catmull(np.array([.008,.010,.009,.006]),9),40)
def lash(P,hi=False): return LASH(ax(P))
def brow(P,hi=False):
    d=BROW(ax(P))
    if hi: d=d+.0011*np.sin((ax(P)@A(1,.75,0))*420)
    return d
# ================= HAIR
HC=A(0,2.925,-.055); HR=A(.400,.425,.455)
def hp(az,el,l=0):
    a,e=np.radians(az),np.radians(el); u=A(np.sin(a)*np.cos(e),np.sin(e),np.cos(a)*np.cos(e))
    return HC+u*(HR+l)
def lock(ctrl,w,th,tip=None):
    p=[hp(*c) for c in ctrl]
    if tip is not None: p.append(A(*tip))
    p=np.array(p); n=norm((p-HC)/HR**2); m=len(p); t=np.linspace(0,1,m)
    env=np.array([np.interp(x,[0,.18,.5,.8,1],[.40,.85,1,.72,.05]) for x in t])
    env=env*(np.interp(t,[0,.12,.3],[.55,.9,1]) if m==6 else 1); return Ribbon(p,n,w*env,th*np.sqrt(env)*.95,34)
def hairline_y(P):
    x=P[:,0]; return np.maximum(3.125-2.3*x*x-14*np.maximum(np.abs(x)-.20,0)**2*1.0-1.35*np.maximum(.17-P[:,2],0),2.34)
def root_el(az):
    e=np.linspace(70,-40,400); q=np.array([hp(az,v,.004) for v in e]); return e[np.argmax(q[:,1]<hairline_y(q)+.012)]
def pull(az,el,lift,az1=178,el1=66,bow=0.):
    """a strand combed back from the hairline into the knot"""
    el=root_el(az); a=hp(az,el)-HC;b=hp(az1,el1)-HC;a=norm(a/HR);b=norm(b/HR);w=np.arccos(np.clip(a@b,-1,1));o=[]
    for t in(0,.10,.30,.52,.76,1):
        u=(np.sin((1-t)*w)*a+np.sin(t*w)*b)/np.sin(w); u=norm(u+A(0,bow*np.sin(np.pi*t),0)); o.append((np.degrees(np.arctan2(u[0],u[2])),np.degrees(np.arcsin(u[1])),(lift*np.sin(np.pi*(.10+.82*t))**.7+.012)*ss(-.02,.24,t)-.016*(t<.05)))
    return o
LOCKS=[(pull(a,e,l,bow=b),w,t) for a,e,l,w,b,t in[(-30,34,.105,.100,.20,.058),(-50,24,.095,.095,.10,.054),(-68,10,.080,.095,.04,.052),(-92,2,.075,.100,0,.052),(-116,4,.07,.105,0,.052),(-13,36,.125,.095,.26,.060),(2,37,.140,.100,.28,.064),(18,36,.138,.105,.24,.064),(36,31,.122,.105,.14,.060),(54,20,.100,.100,.06,.056),(72,8,.084,.095,.02,.052),(92,2,.075,.100,0,.052),(116,4,.07,.105,0,.052),(142,6,.06,.105,0,.05),(-142,6,.06,.105,0,.05),(168,6,.05,.105,0,.05),(-168,6,.05,.105,0,.05)]]
LOCKS+=[([(-22,root_el(-22),-.01),(-8,42,.09),(8,48,.135),(24,45,.125),(42,30,.105),(54,14,.080),(62,2,.085)],.072,.046),([(-26,root_el(-26),-.01),(-34,38,.08),(-46,38,.110),(-60,34,.105),(-68,16,.080),(-72,2,.075)],.060,.042),([(-18,root_el(-18),-.01),(-4,46,.10),(14,53,.150),(36,50,.140),(56,32,.120),(70,14,.10),(78,-2,.10)],.062,.044)]
def fall(az,el0,l,yt,rt,daz,w,th=.052,wave=.03,ph=0.):
    """a loose strand from under the combed layer to the shoulders"""
    c=[(az,el0+8,-.02),(az+daz*.05,el0-4,l*.62),(az+daz*.1,el0-17,l),(az+daz*.25,el0-38,l+.015)]; p=[hp(*q) for q in c]; a=p[-1]; o=[]
    for t in(.33,.66,1.):
        an=np.radians(az+daz*(.25+.75*t)); y=a[1]+(yt-a[1])*t; R0=np.hypot(a[0],a[2]+.03); R=R0+(rt-R0)*t+wave*np.sin(t*5.5+ph); o.append(A(np.sin(an)*R,y,np.cos(an)*R*1.02-.03))
    return p+o
def fallR(args):
    p=np.array(fall(**args)); m=len(p); n=norm((p-A(0,0,-.05))*A(1,.15,1)); w=args['w']; t=np.linspace(0,1,m); e=np.interp(t,[0,.2,.5,.8,1],[.28,.9,1,.62,.05]); return Ribbon(p,n,w*e,args.get('th',.052)*np.sqrt(e),40)
_f=np.random.default_rng(5); FALL=[]
for k,az in enumerate([72,90,108,126,144,162,180,198,216,234,252,270,286]):
    u,v,q=_f.random(3); FALL.append(dict(az=az,el0=20 if 80<az<280 else 14,l=.055+.02*(k%2),yt=1.98-.16*np.cos(np.radians(az-180))-.24*u,rt=.50+.07*v,daz=(12*q-6),w=.118,th=.044,wave=.040+.020*v,ph=k*1.9))
for k,az in enumerate([80,99,117,135,153,171,189,207,225,243,261,279]):
    u,v,q=_f.random(3); FALL.append(dict(az=az,el0=8,l=.085,yt=2.12-.12*np.cos(np.radians(az-180))-.26*u,rt=.56+.08*v,daz=(18*q-9),w=.090,th=.040,wave=.055,ph=k*2.3+1))
# strands that frame the face
FACEL=[dict(az=40,el0=46,l=.120,yt=2.26,rt=.42,daz=26,w=.054,th=.038,wave=.045,ph=.4),dict(az=60,el0=36,l=.110,yt=2.00,rt=.50,daz=14,w=.074,th=.046,wave=.045,ph=1.2),dict(az=-50,el0=42,l=.105,yt=2.34,rt=.40,daz=-14,w=.044,th=.034,wave=.040,ph=2.0),dict(az=-70,el0=30,l=.085,yt=2.02,rt=.49,daz=-10,w=.066,th=.044,wave=.040,ph=2.6)]
HL=[lock(*l) for l in LOCKS]+[fallR(f) for f in FALL+FACEL]
KN=hp(178,64,.055); KA=norm(A(.04,.62,-.78))            # knot seat and direction
def tail(side,fwd,up,drop,w,tw):
    X=norm(np.cross(KA,A(0,0,1)));Y=np.cross(X,KA); o=X*side+Y*fwd
    p=np.array([KN-KA*.06,KN+KA*.05+o*.10,KN+KA*(up*.62)+o*.62,KN+KA*up+o*1.25,KN+KA*(up+.08)+o*1.8+A(tw*.4,-drop*.60,-.09),KN+KA*(up+.06)+o*2.1+A(tw,-drop*1.45,-.12)])
    n=norm(p-(KN-KA*.12)); w=w*1.28; return Ribbon(p,n,w*A(.42,.58,1,1,.72,.06),w*A(.40,.50,.66,.62,.44,.06),34)
HL+=[tail(-.09,-.02,.15,.52,.066,-.05),tail(.09,-.03,.15,.56,.066,.05),tail(0,-.08,.12,.62,.070,.02),tail(.03,.07,.17,.40,.062,.06),tail(-.08,.05,.15,.46,.056,-.08),tail(.10,.02,.12,.66,.054,.09)]
def cord(P,hi=False):
    d=np.min([tor(P,KN+KA*o,KA+A(.05*k,0,0),.050,.016) for k,o in((-1,-.004),(0,.030),(1,.064))],0)
    for e in(A(.13,-.13,-.10),A(.19,-.06,-.04)): d=smin(d,cap(P,KN+KA*.03+A(.05,0,-.04),KN+KA*.03+e,.014,.017),.01)
    if hi: d=d+.0022*np.sin((P@A(1,1.2,.4))*230)
    return d
def cord_paint(P,N,ao): n=len(P); return lerp(np.broadcast_to(OUT['cloak'],(n,3)),OUT['cloakL'],.35*ss(.4,.6,noise(P,30)*.5+.5)),np.full(n,.9),np.zeros(n)
def hairline(P):
    """>0 where the scalp cap must not go (the face and ears)."""
    x=np.abs(P[:,0]); y=P[:,1]; z=P[:,2]
    return smin(y-(3.06-.55*x*x), y-2.98+1.3*np.maximum(-z+.02,0)+0*x,.05)
def hair_cap(P):
    d=smin(smin(ell(P,HC,HR+.022),cap(P,KN-KA*.12,KN+KA*.03,.11,.045),.08),ell(P,(0,2.56,-.20),(.30,.27,.23)),.12)
    cut=np.maximum(-(P[:,1]-(2.98-1.6*np.maximum(.10-P[:,2],0))),0)
    return smax(d,(hairline_y(P)-P[:,1])*.55,.05)
def hair_parts(P): return np.stack([l(P) for l in HL])
def hair(P,hi=False):
    D=hair_parts(P); d=hair_cap(P)
    i=D.argmin(0); s=np.partition(D,1,0); d2=smin(s[0],s[1],.022); d=smin(d,d2,.03)
    d=np.maximum(d,-(head(P)+.012)) if not hi else d
    if hi:
        g=np.zeros(len(P))
        for k,l in enumerate(HL):
            m=(i==k)&(D[k]<.03)
            if m.any():
                _,u,sd,v=l(P[m],True); f=ss(0,.12,u)*ss(1,.8,u)
                w=l.W.max()
                g[m]=f*(.0030*np.sin(sd*w*120+np.sin(u*5+k)*1.0)+.0007*np.sin(sd*w*260+k*2+np.sin(u*9)))
        d=d+g
    return d
HP=dict(root=C('#241614'),mid=C('#46291f'),tip=C('#b5622f'))
def hair_paint(P,N,ao):
    D=hair_parts(P); i=D.argmin(0); n=len(P); u=np.zeros(n); sd=np.zeros(n)
    for k,l in enumerate(HL):
        m=i==k
        if m.any(): _,u[m],sd[m],_=l(P[m],True)
    near=D.min(0)<.03; u=np.where(near,u*np.where(i<17,.58,1),0); s=HP
    c=lerp(np.broadcast_to(s['root'],(n,3)),s['mid'],ss(.0,.55,u))
    c=lerp(c,s['tip'],ss(.60,1.02,u)*.90)
    c=c*(1+.10*np.sin(sd*9+i*2.1)*ss(.05,.3,u))[:,None]*(1+.06*np.sin(i*7.7))[:,None]
    c=c*(1-.30*ss(.72,1.05,np.abs(sd))*near)[:,None]
    return c,np.where(near,.56,.85),np.zeros(n)
# braid in front of her right ear, with a bronze ring
_bc=catmull([hp(-74,34,.03),hp(-70,12,.060),hp(-66,-12,.050),(-.372,2.56,.13),(-.375,2.32,.20),(-.350,2.06,.29),(-.335,1.84,.36)],60)
def _braid():
    out=[];n=len(_bc);T=norm(np.gradient(_bc,axis=0));nn=norm(_bc-A(0,2.6,-.05));B=np.cross(T,nn);nn=np.cross(B,T)
    t=np.linspace(0,1,n);r=np.interp(t,[0,.1,.85,1],[.022,.028,.023,.019])
    for k in range(3):
        a=t*2*np.pi*5.4+k*2*np.pi/3
        out.append(Ribbon(_bc+B*(np.sin(a)*r)[:,None]+nn*(np.sin(2*a)*r*.5)[:,None],nn,r*.86,r*.74,170))
    return out
BR=_braid()
BTIP=Ribbon([_bc[-2],_bc[-1]+A(0,-.03,.004),_bc[-1]+A(.012,-.085,.016)],(0,0,1),[.020,.030,.004],[.018,.024,.004],20)
def braid(P,hi=False):
    d=np.minimum(np.min([b(P) for b in BR],0),BTIP(P))
    if hi: d=d+.0012*np.sin(P@A(300,140,90))
    return d
def braid_paint(P,N,ao):
    n=len(P); c=lerp(np.broadcast_to(HP['root'],(n,3)),HP['mid'],ss(2.8,2.35,P[:,1])); c=lerp(c,HP['tip'],ss(2.15,1.78,P[:,1]))
    return c,np.full(n,.48),np.zeros(n)
def tor(P,c,axis,R,r,flat=1.):
    q=P-A(*c); a=norm(axis); h=q@a; rad=np.linalg.norm(q-h[:,None]*a,axis=1)-R
    return (np.sqrt(rad**2+(h*flat)**2)-r)/max(1,flat)
def bead(P,hi=False):
    a=norm(_bc[-1]-_bc[-8]); c=_bc[-5]
    d=np.min([tor(P,c+a*o,a,.021,.0105) for o in(-.022,0,.022)],0); return d
# ================= TUNIC
def torso(P):
    Q=P*A(1,1,1.26); X=sax(P,.05)
    d=cap(Q,(0,2.84,-.03),(0,2.36,.0),.292,.232)*.88
    d=smin(d,cap(ax(Q),(.15,2.985,-.045),(.385,2.955,-.055),.115,.112)*.88,.12)
    d=smin(d,ell(X,(.115,2.735,.120),(.135,.120,.105)),.13)
    d=smin(d,ell(P,(0,2.415,.0),(.278,.085,.222)),.05)      # cloth blousing over the belt
    return d
def skirt(P):
    y=P[:,1]; th=np.arctan2(P[:,0],P[:,2]); t=np.clip((2.32-y)/.82,0,1.15)
    r=np.hypot(P[:,0]/1.12,P[:,2]/.88)
    R=.222+.178*t**.62+.026*t*np.cos(9*th+.6+.7*np.sin(2*th))+.012*t*np.cos(17*th+2)+.008*np.exp(-((t-.12)/.1)**2)*np.cos(23*th)
    return (r-R)*.88,r,R,t
HEM=1.50
def hemy(P): return HEM+.022*np.sin(3*np.arctan2(P[:,0],P[:,2])+.5)
def slit(P): return np.abs(P[:,2]+.02)-(.012+.075*np.clip((1.95-P[:,1])/.45,0,1.2))
def sleeve(P):
    Q=ax(P); b=W-E; d=smin(cap(Q,S,E,.128,.106),cap(Q,E,E+b*.90,.106,.088),.05)
    f=norm(b); L=np.linalg.norm(b); s=(Q-E)@f; ang=np.arctan2((Q-E)@norm(np.cross(f,A(0,0,1))),Q[:,2]+.03)
    for k,(o,am) in enumerate([(-.10,.013),(-.045,.018),(.02,.018),(.075,.013)]):
        q=(Q-E)@norm(W-S)+.22*(Q[:,2]+.04)*(-1)**k-o; d=d-am*np.exp(-(q/.020)**2)*(.35+.65*ss(.05,-.10,(Q-E)@A(-.78,-.62,0)-.10))
    d=d-.0065*np.sin(s*46+ang*1.0+1.6*np.sin(ang*2))*ss(.12,.25,s)*ss(L*.86,L*.70,s)
    end=(Q-(E+b*.90))@f; d=smax(d,end,.02); d=smax(d,-smax(cap(Q,E,W,.074,.070),-end-.05,.01),.012)
    return d,end
def tunic(P,hi=False):
    d=torso(P); so,r,R,t=skirt(P)
    s=smax(so,P[:,1]-2.335,.03); hy=hemy(P)
    s=smax(s,hy-P[:,1],.014)
    s=smax(s,-smax((r-(R-.030))*.86,P[:,1]-2.10,.05),.010); s=smax(s,-smax(smax(slit(P),P[:,1]-1.95,.02),.20-np.abs(P[:,0]),.01),.010)
    d=smin(d,s,.035)
    a,end=sleeve(P); d=smin(d,a,.075)
    # gathered folds pulling into the belt and across the chest
    th=np.arctan2(P[:,0],P[:,2]); y=P[:,1]
    d=d-.010*np.cos(13*th+1.2*np.sin(3*th))*np.exp(-((y-2.42)/.085)**2)*(np.abs(P[:,0])<.42)
    d=d-.010*np.sin((P[:,1]*.9+P[:,0]*.75)*30+2*np.sin(P[:,0]*7))*np.exp(-((y-2.62)/.15)**2)*ss(.34,.20,np.abs(P[:,0]))*ss(-.2,.1,P[:,2]+.1)*.7
    # woven bands stand slightly proud
    b=trim(P,end); d=d-.007*np.maximum(b[0],np.maximum(b[1],b[2]))
    if hi:
        d=d+.0011*np.sin(P[:,1]*620)*np.sin((P[:,0]+P[:,2])*620)+noise(P,28)*.0015
        d=d-.0022*np.sin(P[:,1]*430)*b[0]
    return d
def trim(P,end=None):
    if end is None: end=sleeve(P)[1]
    y=P[:,1]; hy=hemy(P); body=1
    h=ss(.012,.016,y-hy)*ss(.098,.094,y-hy)*(y<1.8)
    c=ss(-.088,-.084,end)*ss(-.012,-.016,end)*(np.abs(P[:,0])>.85)
    pl=ss(.044,.040,np.abs(P[:,0]))*(P[:,2]>.05)*ss(2.50,2.505,y)*(y>2.45)*(y<3.2)
    return h,c,pl
OUT=dict(wool=C('#c9b48c'),woolS=C('#8f7553'),trim=C('#6b2a20'),trim2=C('#d0b27a'),pants=C('#4c4a35'),pantsS=C('#2b2a1d'),wrap=C('#9c8662'),wrapS=C('#5f4c35'),
 leather=C('#694029'),leatherD=C('#382217'),leatherL=C('#94643c'),cloak=C('#8c2c20'),cloakD=C('#451418'),cloakL=C('#b04a30'),bronze=C('#b98642'),scale=C('#6b5a33'))
def tunic_paint(P,N,ao):
    o=OUT;n=len(P); y=P[:,1]; c=lerp(np.broadcast_to(o['wool'],(n,3)),o['woolS'],.50*ss(2.2,1.50,y))
    c=lerp(c,o['woolS'],.30*ss(.6,1.15,np.abs(P[:,0]))); c=c*(1+.045*noise(P,9)+.03*noise(P,40))[:,None]
    a,end=sleeve(P); h,cf,pl=trim(P,end); th=np.arctan2(P[:,0],P[:,2])
    # tablet weave: a chain of stepped diamonds, original motif
    def pat(u,v):   # v in 0..1 across band, u running
        f=np.abs((u%1)-.5)*2; g=np.abs(v-.5)*2
        k=np.abs(f*1.0+g*1.15); dia=(ss(.92,.86,k)-ss(.60,.54,k)+ss(.28,.22,k)); edge=ss(.84,.88,g)
        return np.clip(dia*(g<.80)+edge,0,1)
    u=th*30/(2*np.pi); v=(y-hemy(P)-.012)/.086
    c=lerp(c,lerp(np.broadcast_to(o['trim'],(n,3)),o['trim2'],pat(u,v)),h)
    Q=ax(P); f=norm(W-E); r=(Q-E)-((Q-E)@f)[:,None]*f; e1=norm(np.cross(f,A(0,0,1))); an=np.arctan2(r@e1,r[:,2])
    c=lerp(c,lerp(np.broadcast_to(o['trim'],(n,3)),o['trim2'],pat(an*8/(2*np.pi),(end+.086)/.072)),cf)
    c=lerp(c,lerp(np.broadcast_to(o['trim'],(n,3)),o['trim2'],pat(y/.080,(P[:,0]+.044)/.088)),pl)
    c=lerp(c,C('#5b4630'),.35*ss(1.72,1.50,y+.10*noise(P,14)))
    ins=ss(.0,-.01,(skirt(P)[0]+.012))*(y<2.10); c=lerp(c,o['woolS']*.55,ins)
    return c,np.full(n,.92),np.zeros(n)
# ================= LEGS
H_,K_,F_=[A(*J[k]) for k in('thigh','shin','foot')]
def spiral(P):
    Q=ax(P); th=np.arctan2(Q[:,0]-.21,Q[:,2]); return Q[:,1]/.088+th/(2*np.pi)+.12*np.sin(th*2)
def legs(P,hi=False):
    Q=ax(P); d=cap(Q,H_+A(0,.02,0),K_+A(0,.08,0),.172,.122)
    d=smin(d,ell(Q,K_+A(.0,.02,.012),(.128,.13,.130)),.07); d=smin(d,ell(P,(0,2.02,0),(.29,.17,.215)),.10)
    y=Q[:,1]; th=np.arctan2(Q[:,0]-.21,Q[:,2])
    d=d-.008*np.cos(11*th+2*np.sin(2*th))*np.exp(-((y-1.02)/.05)**2)-.0085*np.sin(y*46+2.2*np.sin(th+.5))*np.exp(-((y-1.22)/.15)**2)-.005*np.sin(y*30-2*np.sin(th))*ss(1.35,1.6,y)*ss(1.95,1.8,y)
    s=smin(cap(Q,K_+A(0,-.06,.0),F_+A(0,.02,.0),.103,.074),ell(Q,(.212,.79,-.03),(.098,.21,.105)),.06)
    f=spiral(P)%1; prof=np.where(f<.90,f/.90,(1-f)/.10); s=s-.010*prof
    s=smax(s,y-1.005,.02); d=smax(d,.965-y,.03); d=smin(d,s,.010)
    if hi: d=d+.0011*np.sin(P[:,1]*560)*np.sin((P[:,0]+P[:,2])*560)+noise(P,30)*.0014
    return d
def legs_paint(P,N,ao):
    o=OUT;n=len(P);y=P[:,1]; top=ss(.980,.992,y); f=spiral(P)%1
    w=lerp(np.broadcast_to(o['wrap'],(n,3)),o['wrapS'],np.clip(ss(.35,0,f)*.8+.25*noise(P,14),0,1))
    w=lerp(w,o['trim'],ss(.80,.82,f)*ss(.90,.88,f)*.0)
    p=lerp(np.broadcast_to(o['pants'],(n,3)),o['pantsS'],ss(.0,1,y)*0+.3*(noise(P,8)*.5+.5))
    w=lerp(w,C('#4b3a28'),.55*ss(.62,.25,y+.12*noise(P,10)))
    return lerp(w,p,top),np.full(n,.93),np.zeros(n)
# ================= SHOES
FR=rot('y',9)
FS=1.13
def shoef(P): return (ax(P)-A(.218,0,-.035))@FR/FS*A(1.17,1,1)
def shoe(P,hi=False):
    q=shoef(P); 
    d=ell(q,(0,.095,.165),(.118,.100,.165)); d=smin(d,ell(q,(.004,.105,-.015),(.098,.105,.115)),.09)
    d=smin(d,cap(q,(0,.13,.0),(0,.245,-.005),.105,.112),.05)
    d=smax(d,q[:,1]-.262-.03*q[:,2],.022)
    d=smax(d,-smax(cap(q,(0,.1,0),(0,.4,0),.094,.098),.21-q[:,1],.02),.012)
    # rolled top
    d=smin(d,tor(q,(0,.262,-.003),(0,1,.02),.106,.020),.012)
    # centre seam and toe crease
    d=d+.006*np.exp(-(q[:,0]/.009)**2)*(q[:,2]>.06)*ss(.06,.12,q[:,1]) -.006*np.exp(-((q[:,2]-.085-.2*q[:,1])/.018)**2)*ss(.12,.17,q[:,1])
    d=smax(d,.022-q[:,1],.02)
    # sole
    s2=np.minimum(1,1); r=np.where(q[:,2]>.07,1,1)
    sl=smin(np.linalg.norm(np.stack([q[:,0]/1.0,(q[:,2]-.165)*.74],1),axis=1)-.128,np.linalg.norm(np.stack([q[:,0],(q[:,2]+.02)*.86],1),axis=1)-.106,.12)
    sl=smax(sl,np.abs(q[:,1]-.022)-.022,.020); d=smin(d,sl,.006)
    # ankle strap
    st=smax(np.abs(cap(q,(0,.13,.0),(0,.245,-.005),.105,.112))-.014,np.abs(q[:,1]-.175-.25*q[:,2])-.020,.012); d=smin(d,st,.005)
    d=smin(d,ell(q,(.112,.180,.030),(.016,.030,.020)),.008)
    d=d*FS*.86
    if hi: d=d+noise(P,45)*.0014
    return d
def shoe_paint(P,N,ao):
    o=OUT;n=len(P);q=shoef(P); c=lerp(np.broadcast_to(o['leather'],(n,3)),o['leatherL'],.5*ss(.3,1,N[:,1])+.2*noise(P,12))
    c=lerp(c,o['leatherD'],ss(.05,.043,q[:,1])*.85+.35*ss(.12,.04,q[:,1]))
    c=lerp(c,o['wrap'],ss(.236,.245,q[:,1])*.8)
    c=lerp(c,C('#5a4530'),.40*ss(.10,.02,q[:,1]+.05*noise(P,16)))
    st=(np.abs(q[:,1]-.175-.25*q[:,2])<.021)&(np.abs(cap(q,(0,.13,.0),(0,.245,-.005),.105,.112))-.017>-.012); c=np.where(st[:,None],o['leatherD'],c)
    t=ell(q,(.112,.180,.030),(.018,.032,.022))<.003; c=np.where(t[:,None],o['bronze'],c)
    return c,np.where(t,.38,.60),np.where(t,.9,0.)
# ================= HANDS (local frame: x thumb side, y along fingers, z out of the palm)
HY=norm(W-E); HX=norm(A(0,0,1)-HY*HY[2]); HZ=-np.cross(HX,HY); HZ=HZ if HZ[0]<0 else -HZ
HM=np.stack([HX,HY,HZ],1); H0=W-HY*.01
HS=1.2
def hl(P): return (ax(P)-H0)@HM/HS
def hand_shape(q,g=0.,curl=1.):
    """g = padding for a glove. curl bends the fingers toward the palm."""
    d=box(q,(.002,.105,0),(.062+g,.080+g,.027+g),.025+g)
    d=smin(d,ell(q,(.036,.080,.013),(.033,.058,.024)),.035)
    d=smin(d,cap(q,(0,-.05,0),(0,.05,0),.044+g,.045+g),.05)
    fs=[(.046,.172,.132,.0185),(.0155,.181,.148,.0192),(-.0155,.176,.137,.0185),(-.045,.162,.108,.0165)]
    F=9
    for i,(x,y,L,r) in enumerate(fs):
        sp=(x*.25); a=np.radians(16+7*i)*curl; b=a+np.radians(26)*curl; c=b+np.radians(22)*curl
        p0=A(x,y-.02,0); p1=p0+A(sp,np.cos(a),np.sin(a))*L*.48; p2=p1+A(sp*.7,np.cos(b),np.sin(b))*L*.36; p3=p2+A(sp*.3,np.cos(c),np.sin(c))*L*.28
        r=r+g; f=smin(smin(cap(q,p0,p1,r,r*.98),cap(q,p1,p2,r*.98,r*.95),.01),cap(q,p2,p3,r*.95,r*.88),.01)
        F=smin(F,f,.010) if i else f
    d=smin(d,F,.028)
    t=smin(cap(q,(.034,.040,.010),(.080,.108,.026),.028+g,.0225+g),cap(q,(.080,.108,.026),(.092,.172,.042),.0225+g,.0185+g),.012)
    return smin(d,t,.030)
def hand_r(P,hi=False):
    d=hand_shape(hl(P))*HS; d=np.where(P[:,0]<0,d,.5+P[:,0])
    if hi: d=d-noise(P,60)*.0006
    return d
def hand_paint(P,N,ao):
    n=len(P);q=hl(P); c=np.broadcast_to(SK['base'],(n,3)); c=lerp(c,SK['light'],.35*ss(.2,-.8,N@HZ*0+q[:,2]*20))
    c=lerp(c,SK['blush'],.38*ss(.20,.30,q[:,1])+.22*np.exp(-((q[:,1]-.175)/.02)**2))
    return c,np.full(n,.6),np.zeros(n)
def glove(P,hi=False):
    q=hl(P); d=hand_shape(q,.0075)
    g=cap(q,(0,-.230,0),(0,.0,0),.100,.062); g=smax(g,-q[:,1]-.262,.022); g=smax(g,-smax(cap(q,(0,-.245,0),(0,0,0),.090,.05),q[:,1]+.19,.02),.014)
    d=smin(d,g,.03)
    d=smin(d,tor(q,(0,-.252,0),(0,1,0),.100,.014),.010)      # rolled cuff
    for y0,rr in((-.085,.094),(-.030,.086)): d=smin(d,smax(cap(q,(0,-.230,0),(0,0,0),.108,.070)*1.,np.abs(q[:,1]-y0)-.012,.010),.004)
    # back-of-hand guard plates
    for y0,s in((.045,1.),(.095,.95),(.142,.85)):
        pl=smax(ell(q,(0,y0,-.026),(.062*s,.043,.023)),0*q[:,0]-1,.01); d=smin(d,pl,.006)
    d=d*HS; d=np.where(P[:,0]>0,d,.5-P[:,0])
    if hi: d=d+noise(P,50)*.0016
    return d
def glove_paint(P,N,ao):
    o=OUT;n=len(P);q=hl(P); c=lerp(np.broadcast_to(o['leather'],(n,3)),o['leatherL'],np.clip(.35+.5*noise(P,10),0,1)*.6)
    pl=(q[:,2]<-.031)&(q[:,1]>.005)&(q[:,1]<.18)&(np.abs(q[:,0])<.075); c=np.where(pl[:,None],lerp(np.broadcast_to(o['leatherD'],(n,3)),o['leather'],.4*ss(-.04,-.06,q[:,2])),c)
    c=lerp(c,o['wrap'],ss(-.236,-.242,q[:,1])*.95)
    st=(np.abs(q[:,1]+.085)<.0125)|(np.abs(q[:,1]+.030)<.0125); c=np.where((st&(cap(q,(0,-.230,0),(0,0,0),.100,.062)>.003))[:,None],o['leatherD'],c)
    return c,np.full(n,.58),np.zeros(n)
# ================= COWL (chunky wool) and CAPE
def loop(cy,rx,rz,cz,tilt,ph,w,th,wob=.02,m=14):
    a=np.linspace(0,2*np.pi,m,endpoint=False)+ph; x=np.sin(a)*rx; z=np.cos(a)*rz+cz; y=cy-tilt*np.cos(a)+wob*np.sin(3*a+ph)
    p=np.stack([x,y,z],1); n=norm(np.stack([np.sin(a),.45+0*a,np.cos(a)],1)); return Ribbon(p,n,w,th,90,True)
COW=[loop(3.150,.180,.175,-.055,.040,.4,.066,.050,.012),loop(3.062,.245,.215,-.035,.050,1.7,.076,.056,.014),loop(2.965,.315,.245,-.035,.075,2.9,.070,.046,.014)]
def _cow(P):
    ds=[]
    for k,c in enumerate(COW):
        d,u,s,v=c(P,True); th=u*2*np.pi
        d=d-.012*np.sin(s*2.6+th*3+k)*np.cos(th*2+k)-.0085*np.sin(s*5.5+th*2.0+1.5*np.sin(th*3+k*2)); ds.append(d)
    return ds
def cowl(P,hi=False):
    a,b,c=_cow(P); d=smin(smin(a,b,.012),c,.012)
    if hi:
        th=np.arctan2(P[:,0],P[:,2]); d=d+.0022*np.sin(P[:,1]*260+np.abs(((th*34)%2)-1)*2.5)+noise(P,40)*.0014
    return d
def cowl_paint(P,N,ao):
    o=OUT;n=len(P); c=lerp(np.broadcast_to(o['cloak'],(n,3)),o['cloakL'],.45*ss(.0,1,N[:,1])+.15*noise(P,16)); c=lerp(c,o['cloakD'],.45*ss(0,-.9,N[:,1]))
    return c,np.full(n,.95),np.zeros(n)
def cape_pos(u,v):
    """u -1..1 across, v 0..1 down. Explicit surface so the cloth stays a clean grid."""
    v=np.maximum(v,0); a=u*np.radians(112); top=np.stack([np.sin(a)*.445,3.055-.115*np.sin(np.abs(a))**2,-np.cos(a)*.215-.045],-1)
    w=.52+.10*v; b=u*1.10
    bot=np.stack([np.sin(b)*w*1.08,1.04+.10*u*u+.03*np.sin(u*5+1),-.52-.02*np.cos(b)+.20*u*u],-1)
    mid=np.stack([np.sin(u*1.35)*.545,2.32-.03*u*u,-.330-.04*np.cos(u*1.4)+.14*u*u],-1)
    v=v[...,None]; p=(1-v)**2*top+2*v*(1-v)*(mid*1.35-.175*(top+bot))+v*v*bot
    f=(.016+.070*v[...,0]**.9)*np.cos(u*11.5+.9*np.sin(u*3)+.6*v[...,0])+.012*v[...,0]*np.cos(u*23+2)
    p[...,2]-=f*(.35+.65*np.cos(np.clip(a,-1.5,1.5))); p[...,0]+=.35*f*np.sin(a)
    return p
def cape_mesh(nu=88,nv=56,th=.011):
    import trimesh
    U,V=np.meshgrid(np.linspace(-1,1,nu),np.linspace(0,1,nv)); X=cape_pos(U,V); e=1e-3
    n=np.cross(cape_pos(U+e,V)-cape_pos(U-e,V),cape_pos(U,V+e)-cape_pos(U,V-e)); n=norm(n)
    n*=np.sign(-n[nv//2,nu//2,2]) # outward = back
    out=(X+n*th*.5).reshape(-1,3); inn=(X-n*th*.5).reshape(-1,3); k=nu*nv; idx=np.arange(k).reshape(nv,nu)
    q=lambda a,b,c,d:np.stack([np.stack([a,b,c],-1),np.stack([a,c,d],-1)],-2).reshape(-1,3)
    f1=q(idx[:-1,:-1],idx[1:,:-1],idx[1:,1:],idx[:-1,1:]); F=[f1,f1[:,::-1]+k]
    ring=np.r_[idx[0,:],idx[1:,-1],idx[-1,-2::-1],idx[-2:0:-1,0]]; r2=np.roll(ring,-1); F.append(q(ring,r2,r2+k,ring+k))
    m=trimesh.Trimesh(np.vstack([out,inn]),np.vstack(F),process=False)
    if (m.vertex_normals[k//2+nu//2][2])>0: m.invert()
    uv=np.stack([(U+1)/2,V],-1).reshape(-1,2); return m,np.vstack([uv,uv]),k
def cape_paint(P,N,ao,uv,inside):
    o=OUT;n=len(P);v=uv[:,1];u=uv[:,0]; c=lerp(np.broadcast_to(o['cloak'],(n,3)),o['cloakD'],.45*ss(.35,1,v)+.0); c=lerp(c,o['cloakL'],.35*ss(.45,.0,v))
    c=c*(1+.05*noise(P,10)+.04*noise(P,45))[:,None]
    w=(v-.905)/.058; f=np.abs((u*17)%1-.5)*2; g=np.abs(w-.5)*2; k=f+g*1.15
    pat=np.clip((ss(.92,.86,k)-ss(.60,.54,k)+ss(.28,.22,k))*(g<.80)+ss(.84,.88,g),0,1)*(g<1); c=lerp(c,o['trim2']*.95,pat*.9)
    c=lerp(c,C('#4a3324'),.35*ss(.90,1.0,v+.05*noise(P,9)))
    c=np.where(inside[:,None],c*.62,c); return c,np.full(n,.94),np.zeros(n)
# ================= GEAR: belt, buckle, strap, shoulder perch, satchel, brooch
def hull(P): so,_,_,_=skirt(P); return smin(torso(P),smax(so,P[:,1]-2.335,.03),.035)
def on_hull(P,off): return snap(P,hull,off)
def band(P,y0,h,t): return smax(hull(P)-t,smax(-(hull(P)+.02),np.abs(P[:,1]-y0)-h,.01),.012)
_sp=[(.285,3.07,.01),(.255,2.99,.14),(.150,2.78,.25),(-.02,2.58,.26),(-.17,2.42,.22),(-.265,2.315,.12)]
_sb=[(.285,3.07,-.02),(.250,2.97,-.18),(.11,2.77,-.24),(-.05,2.57,-.23),(-.19,2.41,-.18),(-.275,2.315,-.07)]
STR=[Ribbon(p,grad(hull,p),  .030,.012,50) for p in(on_hull(_sp,.020),on_hull(_sb,.020))]
SC0=norm(A(.62,.78,.0)); 
PSC=[((.400,3.085,-.050),(.140,.060,.165),-22),((.492,3.022,-.055),(.130,.054,.158),-40),((.562,2.932,-.060),(.118,.048,.146),-54)]
def perch(P,hi=False):
    d=9
    for c,r,a in PSC[::-1]:
        R=rot('z',a); q=(P-A(*c))@R
        e=ell(q,(0,0,0),r); e=smax(e,-ell(q,(0,-.034,0),(r[0]*.98,r[1],r[2]*.98)),.010)
        edge=np.sqrt((q[:,0]/r[0])**2+(q[:,2]/r[2])**2); e=e-.0045*np.exp(-((edge-.90)/.05)**2)
        for sx in(-1,1): e=smin(e,sph(np.stack([q[:,0]-.55*r[0],q[:,1]-r[1]*.72,q[:,2]-sx*.55*r[2]],1),(0,0,0),.0125),.004)
        d=smin(d,e,.003) if not np.isscalar(d) else e
    if hi: d=d+noise(P,42)*.0018
    return d
def perch_paint(P,N,ao):
    o=OUT;n=len(P);c=np.broadcast_to(o['leatherD'],(n,3)).copy();me=np.zeros(n);best=np.full(n,9.)
    for j,(cc,r,a) in enumerate(PSC):
        q=(P-A(*cc))@rot('z',a); e=np.abs(ell(q,(0,0,0),r)); m=e<best; best=np.where(m,e,best); ed=np.sqrt((q[:,0]/r[0])**2+(q[:,2]/r[2])**2)
        k=lerp(np.broadcast_to(o['leather'],(n,3)),o['leatherL'],.55*ss(.2,1,N@rot('z',a)[:,1])*ss(.95,.3,ed)); k=lerp(k,o['leatherL'],ss(.80,.84,ed)*.75); k=lerp(k,o['leatherD'],ss(.80,.77,ed)*ss(.73,.76,ed)*.8)
        c=np.where(m[:,None],k,c)
        for sx in(-1,1):
            s=np.linalg.norm(np.stack([q[:,0]-.55*r[0],q[:,1]-r[1]*.72,q[:,2]-sx*.55*r[2]],1),axis=1)<.0150; c=np.where(s[:,None],o['bronze'],c); me=np.where(s,.95,me)
    return c,np.where(me>0,.35,.55),me
BUC=on_hull([(.0,2.300,.24)],.036)[0]
SAT=A(-.392,2.075,-.115); SR=rot('y',-78)@rot('x',-6)
TAIL=Ribbon(on_hull([(.055,2.30,.22),(.080,2.20,.25),(.092,2.06,.30),(.088,1.90,.34),(.095,1.76,.36)],.018),(0,.1,1),.024,.009,40)
_k=on_hull([(.215,2.33,.16),(.262,2.20,.18),(.305,2.04,.17),(.335,1.90,.16)],.045); SHE=Ribbon(_k,grad(hull,_k),[.030,.036,.034,.018],[.016,.018,.015,.010],40)
HAN=(_k[0]+A(-.012,.02,.012),_k[0]+A(-.045,.165,.040))
def belt(P,hi=False):
    d=np.minimum(band(P,2.300,.042,.022),TAIL(P)); d=np.minimum(d,np.minimum(np.minimum(STR[0](P),STR[1](P)),np.minimum(SHE(P),cap(P,HAN[0],HAN[1],.017,.021))))
    q=(P-SAT)@SR; b=box(q,(0,0,0),(.125,.105,.062),.045); b=b-.010*np.exp(-(q[:,0]/.12)**2-(q[:,1]/.1)**2)
    fl=box(q,(0,.045,.018),(.135,.070,.062),.045); fl=smax(fl,-(q[:,1]+.030+.35*q[:,0]**2*-6),.012); d=np.minimum(d,smin(b,fl,.004))
    d=np.minimum(d,box(q,(0,.0,.082),(.016,.055,.010),.007))
    if hi: d=d+noise(P,45)*.0015
    return d
def belt_paint(P,N,ao):
    o=OUT;n=len(P);q=(P-SAT)@SR; c=lerp(np.broadcast_to(o['leather'],(n,3)),o['leatherD'],np.clip(.55+.4*noise(P,12),0,1))
    b=box(q,(0,0,0),(.14,.12,.095),.045)<.012; fl=box(q,(0,.045,.018),(.135,.070,.062),.045)<.004
    k=lerp(np.broadcast_to(o['leatherL'],(n,3)),o['leather'],np.clip(.5+.5*noise(P,9),0,1)); c=np.where(b[:,None],np.where(fl[:,None],k,o['leather']*.85),c)
    s=np.minimum(STR[0](P),STR[1](P))<.004
    if s.any():
        for r in STR:
            m=r(P)<.004
            if m.any(): _,u,sd,_=r(P[m],True); c[m]=lerp(np.broadcast_to(o['leather'],(m.sum(),3)),o['leatherL'],ss(.60,.66,np.abs(sd))*ss(.86,.80,np.abs(sd))*(np.sin(u*260)>-.2))
    h=cap(P,HAN[0],HAN[1],.017,.021)<.004; c=np.where(h[:,None],lerp(np.broadcast_to(C('#d3bd92'),(n,3)),C('#8a6a44'),np.clip(.4+.5*np.sin((P@norm(HAN[1]-HAN[0]))*150),0,1)),c)
    return c,np.full(n,.55),np.zeros(n)
BN=grad(hull,BUC[None])[0]; BB=np.stack([norm(np.cross(A(0,1,0),BN)),norm(np.cross(BN,np.cross(A(0,1,0),BN))),BN],1)
BRO=A(.150,2.995,.262); BRN=norm(A(.45,.25,1)); BRB=np.stack([norm(np.cross(A(0,1,0),BRN)),norm(np.cross(BRN,np.cross(A(0,1,0),BRN))),BRN],1)
def ring(P,c,M,R,r):
    q=(P-c)@M; d=tor(q,(0,0,0),(0,0,1),R,r); return d,q
def metal(P,hi=False):
    d,q=ring(P,BUC,BB,.048,.0125); d=smin(d,cap(q,(-.05,0,.008),(.055,0,.012),.008,.006),.004)
    e,q=ring(P,BRO,BRB,.050,.0105); a=np.arctan2(q[:,0],-q[:,1]); 
    for s in(-1,1): e=smin(e,sph(q,(s*.021,-.047,.004),.0165),.006)      # open-ring brooch
    e=smin(e,cap(q,(-.030,.078,.012),(.024,-.074,.010),.0062,.0038),.004); e=e-.0022*np.sin(a*26)*(np.abs(a)>.6)
    q2=(P-SAT)@SR; f=smin(sph(q2,(0,-.030,.096),.016),tor(q2,(0,-.030,.092),(0,0,1),.018,.005),.004)
    g=np.minimum(sph(P,HAN[1],.023),tor(P,HAN[0],HAN[1]-HAN[0],.018,.007)); g=np.minimum(g,smax(SHE(P)-.004,np.abs(P[:,1]-(_k[1][1]+.03))-.016,.004)); d=np.minimum(np.minimum(np.minimum(np.minimum(d,e),f),bead(hs(P))*HSC),g); return d
def metal_paint(P,N,ao): n=len(P); return lerp(np.broadcast_to(OUT['bronze'],(n,3)),C('#8a5526'),np.clip(.35+.5*noise(P,22),0,1)*.6),np.full(n,.34),np.full(n,1.)
# egg, authored at the origin (y up) and parented to the glove
def egg(P,hi=False):
    y=P[:,1]; k=1-.16*np.clip(y/.15,-1,1); q=P/np.stack([k,np.ones_like(y),k],1); d=ell(q,(0,0,0),(.118,.150,.118))
    th=np.arctan2(P[:,0],P[:,2])
    # overlapping scale relief, larger toward the base
    v=(y+.15)/.3; rows=9; r=v*rows; ri=np.floor(r); f=r-ri; m=11; u=(th/(2*np.pi)*m+.5*(ri%2))%1-.5
    s=np.clip(1-np.sqrt((u*2)**2*.8+(1-f)**2*0+(f)**2),0,1); fade=ss(1.0,.75,v)*ss(0,.12,v); d=d-.0065*fade*np.sqrt(s)
    return d
def egg_paint(P,N,ao):
    n=len(P);v=(P[:,1]+.15)/.3; c=lerp(np.broadcast_to(C('#4d4f33'),(n,3)),C('#b7a468'),ss(.05,.75,v)); c=lerp(c,C('#efdcae'),ss(.6,1,v)*.85)
    sp=noise(P,38); c=lerp(c,C('#a8482c'),ss(.36,.48,sp)*.85); return c,np.full(n,.36),np.zeros(n)
def eyeball(P): return sph(ax(P),EC,ER)
def lashpaint(P,N,ao): n=len(P); return np.broadcast_to(C('#1c100e'),(n,3)),np.full(n,.55),np.zeros(n)
def browpaint(P,N,ao): n=len(P); return lerp(np.broadcast_to(HP['root'],(n,3)),HP['mid'],.55),np.full(n,.6),np.zeros(n)

# ---- moving eyelid, authored open (tucked up inside the brow); rotate +LIDA about eye x to close
LIDA=66
def lid(P,hi=False):
    q=(ax(P)-EC)@EYR; q=q@rot('x',-LIDA)      # to closed frame
    r=np.linalg.norm(q,axis=1); d=np.abs(r-(ER+.0045))-.0030
    a=np.radians(-27); n=A(0,np.cos(a),-np.sin(a)); return smax(d,-(q@n),.004)
def lid_paint(P,N,ao):
    n=len(P); q=(ax(P)-EC)@EYR@rot('x',-LIDA); a=np.radians(-27); e=q@A(0,np.cos(a),-np.sin(a)); c=lerp(np.broadcast_to(SK['base'],(n,3)),SK['blush'],.25*ss(.09,.0,e)); c=lerp(c,SK['light'],.35*ss(.08,.2,e)); c=lerp(c,C('#1c100e'),ss(.012,.008,e)); return c,np.full(n,.58),np.zeros(n)
EGS=1.42; EGC=H0+HM@(A(.004,.112,.034+.150*EGS/HS*.86)*HS)
_ey=HZ; _ex=norm(np.cross(_ey,HY)); EGM=np.stack([_ex,_ey,np.cross(_ex,_ey)],1)
def egl(P): return (P-EGC)@EGM/EGS
def eggw(P,hi=False): return egg(egl(P))*EGS-(noise(P,60)*.0008 if hi else 0)
def eggw_paint(P,N,ao): return egg_paint(egl(P),N,ao)
def cape_h(P): return .0010*np.sin(P[:,1]*560)*np.sin((P[:,0]+P[:,2])*560)-noise(P,28)*.002

# ---- head-space forms placed on the body
def _w(f): return lambda P,hi=False:f(hs(P),hi)*HSC
def _wp(f): return lambda P,N,ao:f(hs(P),N,ao)
HB={}
for _n,_a,_b in(('head',head,head_paint),('hair',hair,hair_paint),('braid',braid,braid_paint),('cord',cord,cord_paint),('lash',lash,lashpaint),('brow',brow,browpaint),('lid',lid,lid_paint)): HB[_n]=(_w(_a),_wp(_b))
