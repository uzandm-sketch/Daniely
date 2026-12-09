"""Build the finished solitaire from Daniel's pre-setting nhan9434 round 1ct STL.

The 1 ct ring, V stems and gallery come directly from the supplied workshop mesh.
The additional sizes use the 9434 profiles in 1000765681…5685, calibrated by
their shared size-54 shank. The free wire is bent and the outer gallery wall is trued.
"""
from pathlib import Path
import gzip
import runpy
import struct

import numpy as np
from scipy.interpolate import CubicHermiteSpline
from scipy.optimize import brentq
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
TOOLS=runpy.run_path(str(HERE/"build-rounded-solitaire.py"))
SEAT=TOOLS["SEATS"]
SCULPT=TOOLS["SCULPT"]
OUT=ROOT/"public/models/round-solitaire-9434"
SOURCE=HERE/"assets/workshop-9434-round-1ct.stl.gz"

# CAD capture, diamond diameter, lower/upper gallery Z, straight-stock axis X
# in the through-finger projection, straight-stock diameter and V's vertical
# scale about the outside of the size-54 shank. Absolute heights are in mm.
# The 1 ct gallery heights and wire are read from the actual STL, superseding
# the pixel reading (~0.07 mm per pixel). Other elevations are photo-calibrated.
ROWS={
    100:(5681,6.5,None,None,2.64,1.12,1),
    150:(5685,7.4,12.71,14.02,2.94,1.23,1.0612),
    200:(5682,8.,12.68,13.82,3.14,1.26,1.0737),
    300:(5683,9.2,13.18,14.47,3.63,1.33,1.2726),
    400:(5684,10.2,13.55,14.94,4.00,1.42,1.3755),
}
N=48
ANGLE=np.arange(N)*2*np.pi/N
RAYS=np.column_stack([np.cos(ANGLE),np.sin(ANGLE)])


def original():
    data=gzip.decompress(SOURCE.read_bytes())
    dtype=np.dtype([("normal","<f4",3),("xyz","<f4",(3,3)),("tag","<u2")])
    tri=np.frombuffer(data,dtype=dtype,offset=84)["xyz"]
    vertices,idx=np.unique(tri.reshape(-1,3).round(5),axis=0,return_inverse=True)
    faces=idx.reshape(-1,3)
    edges=(faces.ravel(),np.roll(faces,1,axis=1).ravel())
    n,groups=connected_components(coo_matrix((np.ones(faces.size),edges),shape=(len(vertices),)*2),directed=False)
    assert n==6
    solids=[vertices[faces[groups[faces[:,0]]==j]].astype(float) for j in range(n)]
    ring=next(t for t in solids if t[:,:,2].min()<0)
    gallery=next(t for t in solids if np.ptp(t[:,:,2])<1.)
    stems=[t for t in solids if t is not ring and t is not gallery]
    return ring,gallery,stems


def stone_for(weight):
    p=ROOT/f"public/models/solitaires-v1/round/{weight}.bin"
    b=p.read_bytes()
    magic,n,ni,ng=struct.unpack_from("<4sIII",b)
    assert magic==b"DN3D"
    g=np.frombuffer(b,"<f4",ng*6,(16+n*24+2*ni+3)//4*4).reshape(-1,6).copy()
    r=np.linalg.norm(g[:,:2],axis=1)
    edge=g[r>.998*r.max(),2]
    return g,(float(edge.min())+float(edge.max()))*.5


def gallery_at(original,weight):
    if weight==100:
        return original
    _,diam,lo,hi,*_=ROWS[weight]
    rail=original.copy()
    rail[:,:,:2]*=diam/6.5
    z=original[:,:,2]
    rail[:,:,2]=lo+(z-z.min())*(hi-lo)/np.ptp(z)
    return rail


def place_stone(gem,gz,rail):
    # Place the same faceted gemstone against the actual land in the original
    # gallery. The tightest facet is in contact; never lift the rail to meet it.
    lo,hi=rail[:,:,2].min(),rail[:,:,2].max()
    section=SEAT["horizontal_section"]
    levels=np.unique(np.r_[np.linspace(lo+.001,hi-.001,34),
                        np.clip(np.unique(rail[:,:,2].round(4)),lo+.001,hi-.001)])
    contact=np.vstack([TOOLS["rail_envelopes"](section(rail,z),RAYS)[0] for z in levels])
    tri=gem[:,:3].reshape(-1,3,3).astype(float).copy()
    tri[:,:,2]-=gz
    def overlap(height):
        return max((SEAT["radii"](section(tri,z-height),RAYS)-rim).max()
                   for z,rim in zip(levels,contact))
    # 5 microns of overlap avoids a floating caustic in the render.
    z0=brentq(lambda h:overlap(h)-.005,hi+.04,hi+1.4)
    gem[:,2]+=z0-gz
    return z0


def sized_stem(raw,weight,axis):
    if weight==100:
        return raw
    _,diam,_,_,spacing,wire,zscale=ROWS[weight]
    lo,hi=raw[:,:,2].min(),raw[:,:,2].max()
    heights=np.linspace(lo+.0001,hi-.0001,140)
    radii=[]
    for z in heights:
        q=SEAT["horizontal_section"](raw,z).reshape(-1,2)@axis
        radii.append((q.min()+q.max())/2)
    stem=raw.copy()
    zs=raw[:,:,2]
    mid=np.interp(zs,heights,radii)
    fillet=np.clip((zs-11.5)/(14.5-11.5),0,1)
    fillet=fillet**2*(3-2*fillet)
    centre_scale=(diam/6.5)*(1-fillet)+(spacing/2.64)*fillet
    # Keep the Matrix wire's draft along the shaft, using the measured stock
    # rather than enlarging its thickness in proportion to the stone.
    center=(mid[:,:,None]*axis)
    # In the large-calibre elevations, scaling the V about its centreline
    # brings the free exterior up to ~0.25 mm beyond the reference. Register
    # that outer flank, retaining the inner slope and the original root.
    above=np.clip((zs-10.15)/1.,0,1)
    fit=(above**2*(3-2*above))*((diam-6.5)/(10.2-6.5))**2
    stem[:,:,:2]=(center*centre_scale[:,:,None]-.10*fit[:,:,None]*axis+
                  (raw[:,:,:2]-center)*(wire/1.12)*(1.-.070*fit[:,:,None]))
    stem[:,:,2]=10.194366+(zs-10.194366)*zscale
    return stem


def regular_gallery(native):
    # Re-turn the exterior only. The two planar edges run on one spindle and the
    # inner bearing keeps the STL's measured radius at every height and angle.
    lower, upper = native[:, :, 2].min(), native[:, :, 2].max()
    rays = np.c_[np.cos(np.arange(192)*2*np.pi/192), np.sin(np.arange(192)*2*np.pi/192)]
    profile = SEAT["horizontal_section"]
    def ring(radius, z):
        return np.column_stack([rays*radius, np.full(len(rays), z)])
    # Use original circumferential stock at mid-height so the bearing keeps its
    # radial thickness and the old taper does not project a lip in either side view.
    middle = profile(native, lower+.40*(upper-lower))
    radius = np.median(SEAT["radii"](middle, rays))
    rounding = .055*(upper-lower)
    rows = []
    for a in np.linspace(-np.pi/2, 0, 6):
        rows.append(ring(radius-rounding*(1-np.cos(a)), lower+rounding*(1+np.sin(a))))
    for a in np.linspace(0, np.pi/2, 6):
        rows.append(ring(radius-rounding*(1-np.cos(a)), upper-rounding*(1-np.sin(a))))
    for z in np.unique(native[:,:,2])[::-1]:
        near = np.clip(z, lower+1.e-5, upper-1.e-5)
        inner, _ = TOOLS["rail_envelopes"](profile(native, near), rays)
        rows.append(ring(inner[:,None], z))
    return np.concatenate([stitch(a,b) for a,b in zip(rows,rows[1:]+rows[:1])])


def stitch(a, b):
    # Keep a fixed vertex phase even when the bent wire's end section is vertical.
    # Sorting such a loop in XY flips its inner flank over the crown.
    an, bn = np.roll(a,-1,axis=0), np.roll(b,-1,axis=0)
    return np.concatenate([np.stack([a,an,b],axis=1), np.stack([b,an,bn],axis=1)])


def stone_bearing(stone):
    # Intersect each radial ray with the actual triangle, including narrow girdle
    # and lower-girdle facets. Extending a facet as an infinite plane would cut
    # too deep where it no longer represents the surface.
    a,b,c=stone.transpose(1,0,2)
    ab,ac=b-a,c-a
    normals=np.cross(ab,ac)
    norm2=(normals*normals).sum(axis=1)
    keep=norm2>1.e-12
    a,ab,ac,normals,norm2=a[keep],ab[keep],ac[keep],normals[keep],norm2[keep]
    plane=(a*normals).sum(axis=1)
    dual_u=np.cross(ac,normals)/norm2[:,None]
    dual_v=np.cross(normals,ab)/norm2[:,None]
    offset_u=(a*dual_u).sum(axis=1)
    offset_v=(a*dual_v).sum(axis=1)
    def seat(points):
        radius=np.linalg.norm(points[:,:2],axis=1)
        rays=points[:,:2]/radius[:,None]
        z=points[:,2,None]
        denom=rays@normals[:,:2].T
        with np.errstate(divide="ignore",invalid="ignore"):
            hit=(plane-z*normals[:,2])/np.where(abs(denom)>1.e-9,denom,np.nan)
            u=hit*(rays@dual_u[:,:2].T)+z*dual_u[:,2]-offset_u
            v=hit*(rays@dual_v[:,:2].T)+z*dual_v[:,2]-offset_v
        inside=(abs(denom)>1.e-9)&(hit>0)&(u>=-1.e-7)&(v>=-1.e-7)&(u+v<=1.0000001)
        surface=np.max(np.where(inside,hit,0.),axis=1)
        fitted=points.copy()
        fitted[:,:2]=rays*np.maximum(radius,surface-.006)[:,None]
        return fitted
    return seat


def finish_stem(stock,stone,axis,R,girdle,d,top):
    flank=np.array([-axis[1],axis[0]])
    def size_at(z):
        q=SEAT["horizontal_section"](stock,z).reshape(-1,2)
        r=q@axis
        return np.array([(r.max()-R)/d,np.ptp(r)/(2*d),np.ptp(q@flank)/(2*d)])

    # Start dressing where the sloping outside of the workshop wire first
    # reaches the girdle in plan. Below this section retain the original casting.
    seam=brentq(lambda z:size_at(z)[0]-.10,girdle-3*d,top)
    span=(girdle-seam)/d
    lower,rim=SCULPT["clip_prongs"](stock,seam,False)
    first=size_at(seam)
    slope=(first-size_at(seam-.025*d))/.025
    center=.095
    root_radius=.475
    outside_limit=center+root_radius
    gain=outside_limit-first[0]
    power=slope[0]*span/gain
    assert power>1.
    radii=CubicHermiteSpline([0,1],[first[1:],[root_radius,.5]],[span*slope[1:],[0,0]],axis=0)
    layers=[rim]
    previous_center=first[0]-first[1]
    raw_local=rim[:,:2]@np.array([axis,flank]).T
    raw_local[:,0]-=R+d*previous_center
    theta=np.arctan2(raw_local[:,1]/first[2],raw_local[:,0]/first[1])
    raw_unit=np.column_stack([np.interp(ANGLE,theta,raw_local[:,i],period=2*np.pi) for i in range(2)])
    residual=raw_unit-d*np.c_[first[1]*np.cos(ANGLE),first[2]*np.sin(ANGLE)]
    for t in np.linspace(0,1,15)[1:]:
        a,b=radii(t)
        outside=first[0]+gain*(1.-(1.-t)**power)
        coords=d*np.c_[outside-a+a*np.cos(ANGLE),b*np.sin(ANGLE)]
        coords+=residual*(1.-t)**3
        xy=(R+coords[:,0,None])*axis+coords[:,1,None]*flank
        layers.append(np.c_[xy,np.full(N,seam+t*(girdle-seam))])

    # The standing wire keeps its original section up to the girdle. Dress
    # only the inward-facing half of its folded end. At the widest section the
    # heel is a semicircle. Its two shoulders converge on one short, soft point.
    xy_center=(R+center*d)*axis
    cos,sin=np.cos(ANGLE),np.sin(ANGLE)
    inward=np.maximum(-cos,0.)**2
    def loop(z,radial,lateral,finish):
        x=radial*(cos-.66*finish*inward)
        y=lateral*sin*(1.-.83*finish*inward)
        xy=xy_center+d*(x[:,None]*axis+y[:,None]*flank)
        return np.c_[xy,np.broadcast_to(girdle+d*z,N)]

    A,B,C=stone.transpose(1,0,2)
    ab,ac=B-A,C-A
    det=ab[:,0]*ac[:,1]-ab[:,1]*ac[:,0]
    def crown_height(perimeter):
        q=perimeter[:,None,:2]-A[None,:,:2]
        with np.errstate(divide='ignore',invalid='ignore'):
            u=(q[:,:,0]*ac[:,1]-q[:,:,1]*ac[:,0])/det
            v=(ab[:,0]*q[:,:,1]-ab[:,1]*q[:,:,0])/det
            inside=(u>=-1e-7)&(v>=-1e-7)&(u+v<=1.0000001)
            return np.max(np.where(inside,A[:,2]+u*ab[:,2]+v*ac[:,2],-np.inf))
    shoulder=max(.22,(crown_height(loop(0.,.5,.5,0.))-girdle)/d+.045)
    # Follow the rise of the actual crown only at the inward toe. The heel,
    # equator width and height of the central polished dome stay as measured.
    toe=max(0.,(crown_height(loop(0.,.5,.5,1.))-girdle)/d+.045-shoulder)
    shoulder_rise=toe*inward
    shaft_layers=len(layers)
    for t in np.linspace(0,1,12)[1:]:
        smooth=t*t*(3.-2.*t)
        layers.append(loop(shoulder*t+shoulder_rise*smooth,
                           root_radius+(.5-root_radius)*smooth,.5,smooth))
    dome=.43
    for a in np.linspace(0,np.pi/2,18)[1:-1]:
        scale=np.cos(a)
        z=shoulder+dome*np.sin(a)+shoulder_rise*scale**3
        layers.append(loop(z,.5*scale,.5*scale,scale))
    tip=loop(shoulder+dome,0.,0.,0.)[0]

    # Dress the sides below the crown to the original footprint of the wire.
    # The uncut Matrix V is wider than the finished wire beneath the setting;
    # without this local taper the lower casting shows past the dome on either
    # side precisely where the girdle conceals it. Fade into the native stock
    # under the stone, and keep the full wire diameter at the girdle.
    def underside(points):
        shape=points.shape
        p=points.reshape(-1,3).copy()
        delta=(p[:,:2]-xy_center)/d
        radius=np.linalg.norm(delta,axis=1)
        forward=(p[:,:2]@axis-R)/d
        weight=np.clip((forward+.44)/.27,0.,1.)
        weight*=weight*(3.-2.*weight)
        depth=np.clip((girdle-p[:,2])/(.28*d),0.,1.)
        depth*=depth*(3.-2.*depth)
        limit=.5-.016*depth
        soft=.026*depth
        excess=np.maximum(0.,radius-limit+.5*soft)
        amount=np.minimum(excess,soft)
        inset=np.maximum(0.,radius-limit-.5*soft)+np.divide(
            amount*amount,2.*soft,out=np.zeros_like(amount),where=soft>0.)
        p[:,:2]-=d*(weight*inset/np.maximum(radius,1e-12))[:,None]*delta
        return p.reshape(shape)
    lower=underside(lower)
    seat=stone_bearing(stone)
    layers=([underside(layers[0])]+[seat(underside(l)) for l in layers[1:shaft_layers]]
            +[seat(l) for l in layers[shaft_layers:]])
    tip=seat(tip[None,:])[0]
    patch=[lower, np.asarray(SCULPT["join_prong_rims"](*layers[:2]))]
    patch.extend(stitch(a,b) for a,b in zip(layers[1:],layers[2:]))
    last=layers[-1]
    patch.append(np.stack([last,np.roll(last,-1,axis=0),np.tile(tip,(N,1))],axis=1))
    result=np.concatenate(patch)
    q=SEAT["horizontal_section"](result,girdle+.00001).reshape(-1,2)
    assert abs(np.ptp(q@flank)-d)<.006 and .48*d<np.ptp(q@axis)<d+.012
    return result


def build(weight,source):
    ring,raw_rail,raw_stems=source
    rail=gallery_at(raw_rail,weight)
    gem,old_z=stone_for(weight)
    gz=place_stone(gem,old_z,rail)
    # Use the diameter shown on the five original CAD reports.
    dia=ROWS[weight][1]
    d=round(1.4*dia/10.2,2)
    gz_top=rail[:,:,2].max()
    components=[ring,regular_gallery(rail)]
    for raw in raw_stems:
        orientation=np.sign(raw[raw[:,:,2]>16,:2].mean(0))/np.sqrt(2.)
        stock=sized_stem(raw,weight,orientation)
        components.append(finish_stem(stock,gem[:,:3].reshape(-1,3,3),orientation,dia/2,gz,d,gz_top))
    parts,faces=[],[]
    for t in components:
        v,f=TOOLS["indexed_solid"](t)
        faces.append(f+sum(map(len,parts)));parts.append(v)
    v=np.vstack(parts).astype("<f4")
    f=np.vstack(faces).astype("<u2")
    assert len(v)<65535 and np.isfinite(v).all()
    data=struct.pack("<4sIII",b"DN3D",len(v),f.size,len(gem))+v.tobytes()+f.tobytes()
    (OUT/f"{weight}.bin").write_bytes(data+bytes(-len(data)%4)+gem.astype("<f4").tobytes())
    print(f"{weight/100:g} ct: gallery {rail[:,:,2].min():.3f}–{gz_top:.3f}, "
          f"girdle {gz:.3f}, diamond translation {gz-old_z:+.3f}, four claws {d:.2f} mm",flush=True)


if __name__=="__main__":
    OUT.mkdir(exist_ok=True)
    source=original()
    for weight in (400,100,150,200,300):
        build(weight,source)
