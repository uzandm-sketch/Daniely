"""Graft the approved ogive surface onto the existing solitaire prong stations.

A per-mount patch retains the native shank, rail, gemstone and lower prongs.
Only the short transition below the polished tip is unique to each station.
"""
import argparse
import gzip
import json
import struct
import runpy
from pathlib import Path

import numpy as np
from scipy.spatial import ConvexHull
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / 'public/models'
OUT = MODELS / 'solitaire-ogive-v1'
CUTS = ('round', 'oval', 'pear', 'marquise', 'emerald', 'princess', 'cushion', 'asscher', 'radiant', 'heart')
WEIGHTS = (100, 150, 200, 300, 400)
SEAT = runpy.run_path(str(ROOT / 'scripts/fit-gallery-seats.py'))
MEASURES=json.loads((ROOT / 'lib/solitaire-measurements.json').read_text())
with np.load(ROOT / 'design/references/griffes-ogive-4ct-apercu.npz') as data:
    HEAD = np.column_stack((data['vertices_mm'], data['normals'])).astype('<f4')
    HEAD_F = data['faces'].astype('<u2')
edges, counts = np.unique(np.sort(np.concatenate([HEAD_F[:,[0,1]],HEAD_F[:,[1,2]],HEAD_F[:,[2,0]]]),axis=1),axis=0,return_counts=True)
RIM = np.unique(edges[counts==1])
assert len(RIM) == 48


def unpack(raw):
    magic,n,ni,ng = struct.unpack_from('<4sIII', raw)
    assert magic == b'DN3D'
    metal = np.frombuffer(raw, '<f4', n*6, 16).reshape(-1,6)
    face = np.frombuffer(raw, '<u2', ni, 16+n*24).reshape(-1,3)
    gem = np.frombuffer(raw, '<f4', ng*6, (16+n*24+ni*2+3)//4*4).reshape(-1,6)
    return metal,face,gem


def native(metal, face, gem):
    assert len(metal) <= 65535 and face.max() < len(metal)
    buf = struct.pack('<4sIII',b'DN3D',len(metal),face.size,len(gem)) + metal.astype('<f4').tobytes() + face.astype('<u2').tobytes()
    return buf + bytes(-len(buf)%4) + gem.tobytes()


def source_path(cut, weight):
    base = {'round':'round-solitaire-9434', 'oval':'oval-solitaire-9434-v1', 'heart':'solitaires-v1/heart/balanced'}.get(cut, 'solitaires-v1/'+cut)
    return MODELS / base / f'{weight}.bin'


def labels(mesh, faces):
    edges = (faces.ravel(),np.roll(faces,1,axis=1).ravel())
    return connected_components(coo_matrix((np.ones(faces.size,dtype=np.uint8),edges),shape=(len(mesh),len(mesh))),directed=False)[1]


def angular(points):
    xy = points[:,:2]
    center = (xy.min(axis=0)+xy.max(axis=0))*.5
    phase = np.arctan2(xy[:,1]-center[1],xy[:,0]-center[0]) % (2*np.pi)
    order = np.argsort(phase,kind='stable')
    return order,phase[order]


def zip_rows(bottom_ids,bottom,top_ids,top):
    bo,ba = angular(bottom)
    to,ta = angular(top)
    b,t = bottom_ids[bo],top_ids[to]
    # Start at the last station before angle zero, then consume a complete turn.
    i=j=0
    faces=[]
    while i<len(b) or j<len(t):
        if j==len(t) or (i<len(b) and ba[i]<=ta[j]):
            faces.append([b[i-1],b[i],t[j-1]])
            i+=1
        else:
            faces.append([b[i-1],t[j],t[j-1]])
            j+=1
    return faces


def xy_at_phase(points, phase):
    idx,ang = angular(points)
    return np.column_stack([np.interp(phase,ang,points[idx,k],period=2*np.pi) for k in (0,1)])


def crown_height(tri, samples):
    # Vertical rays against the native facets also work on a concave heart.
    a,b,c = tri.transpose(1,0,2)
    ab,ac=b-a,c-a
    det=ab[:,0]*ac[:,1]-ab[:,1]*ac[:,0]
    keep=np.abs(det)>1.e-10
    a,ab,ac,det=a[keep],ab[keep],ac[keep],det[keep]
    q=samples[:,None,:2]-a[None,:,:2]
    u=(q[:,:,0]*ac[:,1]-q[:,:,1]*ac[:,0])/det
    v=(ab[:,0]*q[:,:,1]-ab[:,1]*q[:,:,0])/det
    return np.max(np.where((u>=-1.e-7)&(v>=-1.e-7)&(u+v<=1.0000001),a[:,2]+u*ab[:,2]+v*ac[:,2],-np.inf),axis=1)


def transform(placement):
    c,s,x,y,z,scale=placement
    head=HEAD.astype(float)
    rot=np.array([[c,-s],[s,c]])
    head[:,:2]=head[:,:2]@rot.T*scale + [x,y]
    head[:,2]=head[:,2]*scale+z
    head[:,3:5]=head[:,3:5]@rot.T
    return head.astype('<f4')


def placement_for(tri, gem, girdle, scale):
    section=SEAT['horizontal_section'](tri,girdle-.01*scale).reshape(-1,2)
    center=(section.min(0)+section.max(0))*.5
    axis=center/np.linalg.norm(center)
    # Place the shoulder across the actual girdle at this bearing. The donor's
    # apex is 0.13 mm beyond the 4 ct round's girdle.
    contour=SEAT['horizontal_section'](gem,girdle+.001)
    radius=SEAT['radii'](contour,axis[None,:])[0]
    anchor=axis*(radius+.13*scale)
    base=np.array([*axis,*anchor,girdle,scale],dtype='<f8')
    trial=transform(base)
    toe=(HEAD[:,0]<-.80)&(HEAD[:,5]<.05)&(HEAD[:,2]>.20)
    at=trial[toe,:3]
    rise=crown_height(gem,at)-at[:,2]
    inside=rise[np.isfinite(rise)]
    if len(inside):
        # Bed the folded nose along the crown with a small contact allowance.
        base[4]+=np.quantile(inside,.995)-.008*scale
    return base


def pack_mask(mask):
    return np.packbits(mask,bitorder='little').tobytes()


def round4_meta(v,f,g):
    groups=labels(v,f)
    girdle=SEAT['lower_girdle'](g[:,:3])
    return {'girdle':float(girdle),'scale':1.,'tips':[
        {'group':int(k),'seam':float(girdle-1.42),'headBase':float(girdle-.55)}
        for k in np.unique(groups) if v[groups==k,2].min()>0 and np.ptp(v[groups==k,2])>2]}


def dress_start(prong, tip_planes, stone_planes, girdle, scale):
    # Locate the highest section of the existing shoulder concealed by the
    # crown and the approved tip in face-up view, rather than cutting the
    # broad casting below the bearing at a fixed height.
    low = max(prong[:,:,2].min() + .4*scale, girdle - 4.85*scale)
    z = girdle - 1.52*scale
    while z > low:
        rim = SEAT['horizontal_section'](prong, z).reshape(-1,2)
        stone = (rim @ stone_planes[:,:2].T + stone_planes[:,2]).max(1)
        tip = (rim @ tip_planes[:,:2].T + tip_planes[:,2]).max(1)
        if np.minimum(stone,tip).max() < .015*scale:
            break
        z = max(low, z - .10*scale)
    return z


def dress_rim(points, t, anchor, profile, stone, scale):
    # Dress the exposed outside wall back from the edge of the polished heel.
    # Fade into the original casting under the stone, where the ridge is hidden.
    # Only intermediate sections are dressed; both mating rims stay native.
    def ease(x):
        x=np.clip(x,0,1)
        return x*x*(3-2*x)
    dist=(points @ stone[:,:2].T + stone[:,2]).max(1)
    active=ease((dist+.26*scale)/(.24*scale))*ease(t/.11)*ease((1-t)/.11)
    delta=points-anchor
    length=np.linalg.norm(delta,axis=1)
    ray=delta/np.maximum(length[:,None],1.e-12)
    denom=ray @ profile[:,:2].T
    num=-.035*scale - (anchor @ profile[:,:2].T + profile[:,2])
    limit=np.min(np.where(denom>1.e-8,num/np.maximum(denom,1.e-9),np.inf),axis=1)
    excess=np.maximum(0,length-limit)
    softness=.035*scale
    trim=np.where(excess<softness,excess**2/(2*softness),excess-.5*softness)
    return points-(trim*active)[:,None]*ray


def limit_slopes(y0, y1, d0, d1, span, axis):
    # Limit Hermite tangents along and across the claw. Each coordinate
    # travels monotonically from the old stem to the new rim, eliminating a
    # second shoulder beyond the back or sides of the polished leaf.
    basis=np.array([axis,[-axis[1],axis[0]]])
    secant=(y1-y0) @ basis.T / span
    a=d0 @ basis.T
    b=d1 @ basis.T
    valid=np.abs(secant)>1.e-9
    na=np.maximum(0,np.divide(a,secant,out=np.zeros_like(a),where=valid))
    nb=np.maximum(0,np.divide(b,secant,out=np.zeros_like(b),where=valid))
    bound=np.maximum(1,np.hypot(na,nb)/3)
    return (na/bound*secant) @ basis,(nb/bound*secant) @ basis


def graft(cut,weight,v,f,g,*,native_dimensions=False,dress_shoulder=False):
    # The stone mesh is calibrated in millimetres, even when no workshop
    # weigh-in is recorded for a particular cut in the catalogue.
    four=unpack(source_path(cut,400).read_bytes())[2]
    scale=np.sqrt(np.prod(np.ptp(g[:,:2],axis=0))/np.prod(np.ptp(four[:,:2],axis=0)))
    if not native_dimensions and '4' in MEASURES.get(cut,{}):
        four_size=MEASURES[cut]['4']
        size=MEASURES[cut][f'{weight/100:g}']
        scale=np.sqrt(size['widthMm']*size['lengthMm']/(four_size['widthMm']*four_size['lengthMm']))
    group=labels(v,f)
    girdle=float(SEAT['lower_girdle'](g[:,:3]))
    stone_planes=ConvexHull(g[:,:2].astype(float)).equations
    gem=g[:,:3].astype(float).reshape(-1,3,3)
    keep=np.ones(len(f),dtype=bool)
    extra=[]; stitch=[]; heads=[]; report=[]
    # Negative IDs identify donor vertices until all custom vertices are known.
    for k in np.unique(group):
        ids=np.flatnonzero(group==k)
        if v[ids,2].min()<0 or np.ptp(v[ids,2])<2: continue
        sel=np.flatnonzero(group[f[:,0]]==k)
        tri_ids=f[sel].astype(int)
        tri=v[tri_ids,:3].astype(float)
        par=placement_for(tri,gem,girdle,scale)
        head=transform(par)
        head_base=head[RIM,2].mean()
        tip_planes=ConvexHull(head[head[:,2]>girdle+.15*scale,:2]).equations
        seam=(dress_start(tri,tip_planes,stone_planes,girdle,scale)
              if dress_shoulder else girdle-1.52*scale)
        # Each intersection is shared by both triangles incident to its edge.
        above=tri[:,:,2]>seam
        keep[sel[above.any(1)]]=False
        edge_to_id={}
        extra_start=len(extra)
        def intersect(i,j):
            edge=tuple(sorted((i,j)))
            if edge not in edge_to_id:
                a,b=v[edge[0]].astype(float),v[edge[1]].astype(float)
                value=a+(b-a)*((seam-a[2])/(b[2]-a[2]))
                value[2]=seam
                value[3:]/=max(np.linalg.norm(value[3:]),1.e-9)
                edge_to_id[edge]=len(v)+len(extra)
                extra.append(value)
            return edge_to_id[edge]
        for face in tri_ids[above.any(1)&~above.all(1)]:
            clipped=[]
            for i,j in zip(face,np.roll(face,-1)):
                if v[i,2]<=seam:clipped.append(i)
                if (v[i,2]<=seam)!=(v[j,2]<=seam):clipped.append(intersect(i,j))
            if len(clipped)>=3:
                stitch.extend([[clipped[0],clipped[a],clipped[a+1]] for a in range(1,len(clipped)-1)])
        lower_ids=np.array(list(edge_to_id.values()))
        lower=np.array([extra[i-len(v)][:3] for i in lower_ids])
        # Use a Hermite interpolation between the shoulder's and donor's local
        # slopes, so the polish runs uninterrupted across the transition.
        angles=np.arange(48)*2*np.pi/48
        y0=xy_at_phase(lower,angles)
        below=SEAT['horizontal_section'](tri,seam-.03*scale).reshape(-1,2)
        d0=(y0-xy_at_phase(below,angles))/(.03*scale)
        y1=xy_at_phase(head[RIM],angles)
        delta=.055*scale
        above_rim=SEAT['horizontal_section'](head[HEAD_F,:3].astype(float),head_base+delta).reshape(-1,2)
        d1=(xy_at_phase(above_rim,angles)-y1)/delta
        span=head_base-seam
        assert span>.1*scale,(cut,weight,par,span)
        if dress_shoulder:
            d0,d1=limit_slopes(y0,y1,d0,d1,span,par[:2])
        rings=np.arange(1,9)/9 if dress_shoulder else (.25,.5,.75)
        for t in rings:
            xy=(2*t**3-3*t*t+1)*y0+(t**3-2*t*t+t)*span*d0+(-2*t**3+3*t*t)*y1+(t**3-t*t)*span*d1
            deriv=((6*t*t-6*t)*y0+(3*t*t-4*t+1)*span*d0+(-6*t*t+6*t)*y1+(3*t*t-2*t)*span*d1)/span
            if dress_shoulder:
                args=(par[2:4],tip_planes,stone_planes,scale)
                step=.0007*scale
                lo=dress_rim(xy-step*deriv,t-step/span,*args)
                hi=dress_rim(xy+step*deriv,t+step/span,*args)
                deriv=(hi-lo)/(2*step)
                xy=dress_rim(xy,t,*args)
            tangent=np.roll(xy,-1,axis=0)-np.roll(xy,1,axis=0)
            normal=np.cross(np.c_[tangent,np.zeros(len(xy))],np.c_[deriv,np.ones(len(xy))])
            normal/=np.maximum(np.linalg.norm(normal,axis=1)[:,None],1.e-9)
            points=np.c_[xy,np.full(len(xy),seam+t*span),normal]
            new_ids=len(v)+len(extra)+np.arange(len(points))
            extra.extend(points)
            stitch.extend(zip_rows(lower_ids,lower,new_ids,points))
            lower_ids,lower=new_ids,points
        donor_ids=-(len(heads)*len(HEAD)+RIM.astype(int)+1)
        stitch.extend(zip_rows(lower_ids,lower,donor_ids,head[RIM]))
        if dress_shoulder:
            # A closed mesh can still show a second outline around its tip in
            # front view. Check every exposed section, including the original
            # upper stem, against both the crown and the finished heel.
            native_neck=v[ids[(v[ids,2]>girdle-4.7*scale)&(v[ids,2]<=seam)],:2]
            xy=np.vstack([native_neck,np.asarray(extra[extra_start:])[:,:2],head[RIM,:2]])
            from_stone=(xy@stone_planes[:,:2].T+stone_planes[:,2]).max(1)
            from_tip=(xy@tip_planes[:,:2].T+tip_planes[:,2]).max(1)
            excess=np.minimum(from_stone,from_tip).max()
            if excess>.04*scale:
                raise ValueError((cut,weight,'visible shoulder outside polished heel',excess))
        heads.append(par)
        report.append({'group':int(k),'seam':float(seam),'headBase':float(head_base),'placement':par.tolist()})
    expected={'pear':3,'heart':3,'marquise':6}.get(cut,4)
    assert len(heads)==expected,(cut,weight,len(heads))
    extra=np.asarray(extra,dtype='<f4');stitch=np.asarray(stitch,dtype=int)
    kept=np.zeros(len(v),dtype=bool)
    kept[f[keep].ravel()]=True
    base_ids=stitch[(stitch>=0)&(stitch<len(v))]
    kept[base_ids]=True
    remap=np.cumsum(kept)-1
    base=(stitch>=0)&(stitch<len(v));added=stitch>=len(v);tip=stitch<0
    stitch[base]=remap[stitch[base]]
    stitch[added]+=kept.sum()-len(v)
    offset=kept.sum()+len(extra)
    stitch[tip]=offset-1-stitch[tip]
    allmetal=np.vstack([v[kept],extra,*map(transform,heads)])
    allfaces=np.vstack([remap[f[keep]],stitch,*[HEAD_F.astype(int)+offset+i*len(HEAD) for i in range(len(heads))]])
    assert len(np.unique(allfaces))==len(allmetal)
    assert np.isfinite(allmetal).all()
    # Test that no seam has an unpaired edge or a flipped incident face.
    edges=np.concatenate((allfaces[:,[0,1]],allfaces[:,[1,2]],allfaces[:,[2,0]]))
    keys=np.sort(edges,axis=1)
    order=np.lexsort((keys[:,1],keys[:,0]))
    paired=edges[order].reshape(-1,2,2)
    if not np.array_equal(paired[:,0],paired[:,1,::-1]):
        raise ValueError((cut,weight,'non-manifold or reversed seam'))
    vm,fm=pack_mask(kept),pack_mask(keep)
    payload=struct.pack('<4sIIIII',b'OGP1',len(v),len(f),len(extra),len(stitch),len(heads))+vm+fm
    payload+=bytes(-len(payload)%4)+extra.tobytes()+stitch.astype('<u2').tobytes()
    payload+=bytes(-len(payload)%8)+np.array(heads,dtype='<f8').tobytes()
    return payload,native(allmetal,allfaces,g),{'girdle':girdle,'scale':float(scale),'tips':report}


def store(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_bytes(data)


def main():
    cmd=argparse.ArgumentParser(description=__doc__)
    cmd.add_argument('--export',type=Path)
    cmd.add_argument('--approved',type=Path,help='Native round/400.bin and oval/400.bin approved models')
    cmd.add_argument('--cuts',nargs='+',default=CUTS)
    cmd.add_argument('--weights',nargs='+',type=int,default=WEIGHTS)
    args=cmd.parse_args()
    template=struct.pack('<4sII',b'OGH1',len(HEAD),len(HEAD_F))+HEAD.tobytes()+HEAD_F.tobytes()
    store(OUT/'head.ogv',gzip.compress(template,9,mtime=0))
    for cut in args.cuts:
        for weight in args.weights:
            dest=OUT/cut/f'{weight}.ogv'
            if cut in ('round','oval') and weight==400:
                raw=(args.approved/cut/'400.bin').read_bytes() if args.approved else gzip.decompress(dest.read_bytes())
                payload=raw
                meta=round4_meta(*unpack(raw))
            else:
                payload,raw,meta=graft(cut,weight,*unpack(source_path(cut,weight).read_bytes()),dress_shoulder=True)
            store(dest,gzip.compress(payload,9,mtime=0))
            if args.export:
                store(args.export/cut/f'{weight}.bin',raw)
                store(args.export/cut/f'{weight}.json',json.dumps(meta,indent=2).encode())
            print(cut,weight,dest.stat().st_size,flush=True)


if __name__=='__main__':
    main()
