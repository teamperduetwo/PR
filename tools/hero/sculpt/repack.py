"""Re-skin and rewrite the raw GLB from the cached bake, without baking again."""
import pickle,io,build as b
if __name__=='__main__':
    res=pickle.load(open(b.CACHE+'res.pkl','rb'))
    for g,d,_ in res: b.reskin(g,d)
    f=io.BytesIO();b.iris(b.EYES[0]).save(f,'JPEG',quality=92)
    b.glb(res+[('Eyes',b.eyes(),dict(col=[f.getvalue()]))],b.OUTD+'keeper_raw.glb')
