"""Dense sculpt -> clean all-quad game mesh (Instant Meshes field-aligned remesher)."""
import numpy as np,pickle,trimesh
from collections import Counter
from sdf import *
from pynanoinstantmeshes import remesh
def go(cands,out,k,h):
    v,f=march(h,k)
    best=None
    for n in cands:
        V,Q=remesh(v.astype(np.float32),f.astype(np.uint32),-1,rosy=4,posy=4,face_count=n,smooth_iter=2,deterministic=True)
        V=np.array(V,float);Q=np.array(Q);e=np.r_[Q[:,[0,1]],Q[:,[1,2]],Q[:,[2,3]],Q[:,[3,0]]]
        c=Counter(map(tuple,np.sort(e,1).tolist()));bad=sum(k!=2 for k in c.values());print('cand',n,len(Q),'open edges',bad)
        if best is None or bad<best[0]:best=(bad,V,Q,c)
        if bad==0:break
    bad,V,Q,c=best;Q=Q.tolist()
    if bad:   # fan-fill what is left
        nx={};S={(q[i],q[(i+1)%4]) for q in Q for i in range(4)}
        for a,b in S:
            if (b,a) not in S:nx[b]=a
        while nx:
            s=next(iter(nx));L=[s];x=nx.pop(s)
            while x!=s and x in nx:L.append(x);x=nx.pop(x)
            for i in range(1,len(L)-1,2):Q.append([L[0],L[i],L[i+1]]+([L[i+2]] if i+2<len(L) else []))
            print('filled hole of',len(L))
    V=project(V,6,k);T=[t for q in Q for t in ([q[:3]] if len(q)==3 else [q[:3],[q[0],q[2],q[3]]])]
    m=trimesh.Trimesh(V,T,process=False);print(out,len(V),'tris',len(T),'watertight',m.is_watertight,'err',np.abs(ev(V,k)).max());pickle.dump((V,Q),open(out,'wb'))
import sys
go([1250,1270,1230,1290,1210,1310,1330,1190,1350],'body.pkl',0,.012)
go([640,650,660,670,680,690,630,620,610,600,700,590,580,570],'head.pkl',1,.005)
