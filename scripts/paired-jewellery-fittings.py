"""Fit paired catalogue pendant heads to studs and bracelets. All mesh units are mm.

The spring backing is the 6 mm component of Trois_Poussettes_4p8_6p0_6p6_Tige_095.stl.
The link profile, its 84 rigid placements and the entire spring-ring closure come from
DANIELY-Bracelet-Ovale-1ct-Pendentif.glb, measured at 1.80 mm outside link width.
"""
import argparse
import os
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.optimize import brentq
from scipy.spatial.transform import Rotation

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / 'assets/paired-jewellery'
WORK = Path('/tmp/daniely-paired')
CUTS = ('round','oval','pear','marquise','emerald','princess','asscher','radiant','cushion','heart')
WEIGHTS = (100,150,200,250,300)
EAST_WEST = {'oval','pear','marquise','emerald','radiant'}


def unit(v):
    return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1.e-15)


def normals(v,f):
    tri=v[f]
    n=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    result=np.zeros(v.shape)
    for i in range(3):
        np.add.at(result,f[:,i],n)
    return unit(result)


def ring_surface(rows, wrap=False):
    rows=np.asarray(rows);n,m=rows.shape[:2]
    ix=np.arange(n*m).reshape(n,m);jx=np.roll(ix,-1,axis=1)
    i1=np.roll(ix,-1,axis=0);j1=np.roll(jx,-1,axis=0)
    sides=np.stack((ix,jx,j1,ix,j1,i1),axis=-1)
    faces=sides.reshape(-1,3) if wrap else sides[:-1].reshape(-1,3)
    return rows.reshape(-1,3),faces


def clean_mesh(v,f):
    # Keep the shared CAD-master normal metadata separate from render components.
    return np.ascontiguousarray(v,dtype=np.float32),np.ascontiguousarray(f,dtype=np.int32)


def intersections(tri,axis,p):
    """Sorted points where a line parallel to axis pierces the triangle soup."""
    others=[i for i in range(3) if i!=axis]
    a,b,c=tri.transpose(1,0,2)
    bbox_min=np.min(tri[:,:,others],axis=1)
    bbox_max=np.max(tri[:,:,others],axis=1)
    k=((bbox_min<=p+1e-7)&(bbox_max>=p-1e-7)).all(axis=1)
    a,b,c=a[k],b[k],c[k]
    e=b-a;g=c-a;rel=p-a[:,others]
    det=e[:,others[0]]*g[:,others[1]]-e[:,others[1]]*g[:,others[0]]
    good=abs(det)>1.e-10
    det=np.where(good,det,1)
    u=(rel[:,0]*g[:,others[1]]-rel[:,1]*g[:,others[0]])/det
    v=(e[:,others[0]]*rel[:,1]-e[:,others[1]]*rel[:,0])/det
    inside=good&(u>=-1e-7)&(v>=-1e-7)&(u+v<=1+1e-7)
    hits=np.sort((a[:,axis]+u*e[:,axis]+v*g[:,axis])[inside])
    return hits[np.r_[True,np.diff(hits)>3e-5]] if len(hits) else hits


def side_walls(tri,y,z):
    hits=intersections(tri,0,np.array([y,z]))
    left=hits[hits<-.45];right=hits[hits>.45]
    if len(left)<2 or len(right)<2:
        return None
    return left[:2],right[-2:]


def post(base):
    # mm, rounded tip, spring detent and 0.95 mm cylindrical shaft.
    stations=[(-10,.012),(-9.97,.20),(-9.91,.34),(-9.80,.435),(-9.65,.475),
              (-8.94,.475),(-8.88,.455),(-8.77,.382),(-8.68,.37),(-8.62,.388),
              (-8.52,.453),(-8.47,.475),(-.13,.475),(.04,.475),(.15,.46)]
    angle=np.arange(40)*2*np.pi/40
    rows=[np.c_[r*np.cos(angle),r*np.sin(angle),np.full(len(angle),base+z)] for z,r in stations]
    pts,faces=ring_surface(rows)
    n=len(angle);ids=np.arange(n)
    pts=np.vstack((pts,[0,0,base+stations[0][0]],[0,0,base+stations[-1][0]]))
    caps=np.vstack((np.c_[np.roll(ids,-1),ids,np.full(n,len(pts)-2)],
                    np.c_[ids+(len(rows)-1)*n,np.roll(ids,-1)+(len(rows)-1)*n,np.full(n,len(pts)-1)]))
    return pts,np.vstack((faces,caps))


def crossbar(left,right,z,landing_z,depth,width):
    # Low domed oval section with flat solder ends buried inside opposite rear rails.
    a=np.linspace(0,2*np.pi,32,endpoint=False)
    normal=np.c_[np.zeros(len(a)),np.cos(a)*width/2,np.sin(a)*depth/2]
    rows=[]
    for x in np.linspace(left,right,41):
        reach=abs(x/(left if x<0 else right))
        t=np.clip((reach-.38)/.55,0,1)
        centre=z+(landing_z-z)*t*t*(3-2*t)
        rows.append(normal+[x,0,centre])
    p,f=ring_surface(rows)
    ids=np.arange(len(a));n=len(a)
    p=np.vstack((p,[left,0,landing_z],[right,0,landing_z]))
    caps=np.vstack((np.c_[np.roll(ids,-1),ids,np.full(n,len(p)-2)],
                    np.c_[ids+(len(rows)-1)*n,np.roll(ids,-1)+(len(rows)-1)*n,np.full(n,len(p)-1)]))
    return p,np.vstack((f,caps))


@lru_cache
def pushback():
    with np.load(ASSETS/'pushback-6mm.npz') as raw:
        v=raw['xyz'].astype(float)/2000
        f=raw['faces'].astype(int)
    # Orient the contact plate toward the lobe and expose both spring wings in profile.
    v[:,[1,2]]*=-1
    v=Rotation.from_euler('z',75,degrees=True).apply(v)
    return v,f


def earring(v,f,g):
    tri=v[f];floor=v[:,2].min();culet=g[:,2].min()
    hits=intersections(tri,2,np.zeros(2))
    safe=hits[hits<culet-.13]
    components=[]
    if len(safe)>=2 and safe[1]-safe[0]>=.14:
        # A solid floor accepts the post directly.
        base=safe[0]-.03
    else:
        # A spanning bridge solders into each rear rail, below the point.
        choices=[]
        for above in [.24,.18,.30,.14,.34,.10,.40,.06]:
            h=floor+above
            wall=side_walls(tri,0.,h)
            if wall is None:continue
            (lo,li),(ri,ro)=wall
            depth=.50
            level=min(h,culet-.23-depth/2)
            score=min(li-lo,ro-ri,.60)-.16*(h-level)
            choices.append((score,h,level,depth,(lo+li)/2,(ri+ro)/2))
        if not choices:
            raise ValueError(f'Could not locate both rear solder seats: floor {floor:.2f}, culet {culet:.2f}')
        _,landing,base,depth,x0,x1=max(choices)
        components.append(crossbar(x0,x1,base,landing,depth,.82))
        assert culet-base-depth/2>=.179
    components.append(post(base))
    bv,bf=pushback()
    components.append((bv+[0.,0.,base-5.65],bf))
    return components,{'post_base':np.array([0.,0.,base]),'post_diameter_mm':.95,'pushback_width_mm':6.0,
                       'pushback_first_component':len(components)-1,'post_first_component':len(components)-2}


@lru_cache
def bracelet_template():
    with np.load(ASSETS/'forza-18-bracelet.npz') as data:
        return {k:data[k] for k in data.files if k!='source_sha256'}


def axis_angle(u,v):
    u,v=unit(u),unit(v)
    normal=np.cross(u,v);angle=np.arctan2(np.linalg.norm(normal),np.dot(u,v))
    return Rotation.from_rotvec(unit(normal)*angle).as_matrix()


def reroute(old,first,last,side):
    # Keep link sizes and pitch exact. Two endpoint positions change independently;
    # a small lateral bow restores the original arc length without stretching links.
    t=np.r_[0.,np.cumsum(np.linalg.norm(np.diff(old,axis=0),axis=1))]
    t/=t[-1]
    spline=CubicSpline(t,old,axis=0)
    dense=np.unique(np.r_[np.linspace(0,1,650),t])
    curve=spline(dense)
    u=dense[:,None]
    smooth=u*u*(3-2*u)
    target=curve+(1-smooth)*(first-old[0])+smooth*(last-old[-1])
    def lengths(p):return np.r_[0.,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
    old_arc=lengths(curve)
    normal=np.sin(np.pi*dense)**2*side
    def with_bow(k):
        q=target.copy();q[:,0]+=normal*k
        return q
    k=brentq(lambda b:lengths(with_bow(b))[-1]-old_arc[-1],-12.,15.)
    mapped=with_bow(k);arc=lengths(mapped)
    positions=np.column_stack([np.interp(np.interp(t,dense,old_arc),arc,mapped[:,i]) for i in range(3)])
    positions[0]=first;positions[-1]=last
    return positions


def bracelet(v,f,g):
    b=bracelet_template();proto=b['prototype'].astype(float)
    rf=b['link_faces'].astype(int)
    floor=v[:,2].min();culet=g[:,2].min()
    if floor>culet-.12:
        raise ValueError(f'Head rear surface is above the required culet clearance ({culet-floor:.3f} mm)')
    tri=v[f];halfspan=np.ptp(v[:,0])/2
    choices=[]
    for z in np.linspace(min(-.18,v[:,2].max()-.45),floor+.42,27):
        wall=side_walls(tri,0.,z)
        if wall is None:continue
        (lo,li),(ri,ro)=wall
        thickness=min(li-lo,ro-ri)
        if thickness<.14:continue
        # Prefer the upper outside wall below the girdle, with a sound solder landing.
        score=(ro-lo)/(2*halfspan)-.17*abs(z+.58)+.20*min(.8,thickness)
        choices.append((score,z,lo,ro,min(.20,.48*thickness)))
    if not choices:raise ValueError('No opposite upper solder seats found')
    _,z,lo,ro,embed=max(choices)
    blocks=[];centres=[];rotations=[]
    source_ctr=b['ctr'].reshape(2,42,3).astype(float)
    source_rot=b['rot'].reshape(2,42,3,3).astype(float)
    # Place the opposite flat closure at the same contact plane as the hoop on the wrist.
    far_shift=np.array([0.,0.,floor+2.58])
    terminals=[]
    for k,side in enumerate((-1,1)):
        old=source_ctr[k];ori=source_rot[k]
        tip=(proto@ori[0]);edge=tip[side*tip[:,0] < (side*tip[:,0]).min()+.008].mean(0)
        contact=np.array([(lo if side<0 else ro)-side*embed,0.,z])
        first=contact-edge
        new=reroute(old,first,old[-1]+far_shift,side)
        normals0=np.gradient(old,axis=0);normals1=np.gradient(new,axis=0)
        for i in range(42):
            R=ori[i] if i in (0,41) else ori[i]@axis_angle(normals0[i],normals1[i]).T
            blocks.append((proto@R+new[i],rf))
            centres.append(new[i]);rotations.append(R)
        delta=abs(np.linalg.norm(np.diff(new,axis=0),axis=1)-np.linalg.norm(np.diff(old,axis=0),axis=1))
        assert delta.max()<.025,delta.max()
        terminals.append(contact)
    blocks.append((b['clasp']+far_shift,b['clasp_faces'].astype(int)))
    return blocks,{'link_count':84,'link_vertices':len(proto),'link_faces':len(rf),
                   'link_centres':np.array(centres,dtype='f4'),'link_rotations':np.array(rotations,dtype='f4'),
                   'link_width_mm':1.8,'terminal_solder_xyz':np.array(terminals),
                   'terminal_solder_overlap_mm':embed,'skin_culet_clearance_mm':culet-floor}


def assemble(source,out,family,cut):
    with np.load(source) as d:head={key:d[key] for key in d.files}
    v=head['mv'].astype(float);f=head['mf'].astype(int);g=head['gv'].astype(float)
    rotation=-90 if family=='bracelet' and cut in EAST_WEST else 0
    if rotation:
        R=np.array([[0,1,0],[-1,0,0],[0,0,1.]])
        v=v@R.T;g=g@R.T
        if 'mn' in head:head['mn']=head['mn']@R.T
    head_bounds=np.array([np.minimum(v.min(0),g.min(0)),np.maximum(v.max(0),g.max(0))],dtype='f4')
    hw,meta=earring(v,f,g) if family=='ear' else bracelet(v,f,g)
    # Stable ranges make the downloadable instances lossless and let every viewer
    # reuse the same 1.8 mm link, push-back and spring-ring across the collection.
    all_v=[v];all_f=[f];all_n=[head.get('mn',None)]
    if all_n[0] is None:all_n[0]=normals(v,f)
    ranges=[];nv,nf=len(v),len(f)
    for pv,pf in hw:
        ranges.append([nv,len(pv),nf,len(pf)])
        all_v.append(pv);all_f.append(pf+nv);all_n.append(normals(pv,pf))
        nv+=len(pv);nf+=len(pf)
    combined_v,combined_f=clean_mesh(np.vstack(all_v),np.vstack(all_f))
    meta.update(head_metal_vertices=len(v),head_metal_faces=len(f),head_bounds=head_bounds,
                head_rotation_deg=rotation,hardware_ranges=np.array(ranges,dtype='i4'))
    if family=='bracelet':
        meta.update(link_first_vertex=len(v),link_first_face=len(f),clasp_first_vertex=ranges[-1][0],clasp_first_face=ranges[-1][2])
    head.update(mv=combined_v,mf=combined_f,mn=np.vstack(all_n).astype('f4'),gv=g.astype('f4'),**meta)
    out.parent.mkdir(parents=True,exist_ok=True)
    tmp=out.with_suffix(f'.{os.getpid()}.npz')
    np.savez_compressed(tmp,**head)
    os.replace(tmp,out)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--heads',type=Path,default=WORK/'heads')
    parser.add_argument('--out',type=Path,default=WORK/'models')
    parser.add_argument('--cuts',nargs='+',choices=CUTS,default=CUTS)
    parser.add_argument('--weights',type=int,nargs='+',choices=WEIGHTS,default=WEIGHTS)
    parser.add_argument('--styles',choices=('halo','bezel'),nargs='+',default=('halo','bezel'))
    parser.add_argument('--families',choices=('ear','bracelet'),nargs='+',default=('ear','bracelet'))
    parser.add_argument('--skip-existing',action='store_true')
    args=parser.parse_args()
    for weight in args.weights:
        for cut in args.cuts:
            for style in args.styles:
                source=args.heads/style/cut/f'{weight}.npz'
                if not source.exists():continue
                for family in args.families:
                    out=args.out/family/style/cut/f'{weight}.npz'
                    if args.skip_existing and out.exists():continue
                    assemble(source,out,family,cut)
                    print(out,flush=True)
