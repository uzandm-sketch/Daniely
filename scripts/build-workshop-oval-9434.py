"""Finish the four claws and level the gallery of Daniely's No. 2 oval solitaire.

Each carat uses its own workshop stone and shank. Distances are in millimetres.
"""
from pathlib import Path
import struct
import runpy
import numpy as np
from scipy.optimize import brentq
from scipy.interpolate import CubicHermiteSpline
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

HERE=Path(__file__).resolve().parent
SITE = HERE.parent
OUT = SITE / 'public/models/oval-solitaire-9434-v1'
ROUND=runpy.run_path(str(SITE/'scripts/build-workshop-round-9434.py'))
SCULPT=ROUND['SCULPT']
SEAT=ROUND['SEAT']
TOOLS=ROUND['TOOLS']
TAU=2*np.pi
ANGLES=np.arange(64)*TAU/64
COS,SIN=np.cos(ANGLES),np.sin(ANGLES)
RAYS=np.c_[np.cos(np.arange(256)*TAU/256),np.sin(np.arange(256)*TAU/256)]

def unpack(data):
    magic,n,index_count,gem_count=struct.unpack_from('<4sIII',data)
    assert magic==b'DN3D'
    v=np.frombuffer(data,'<f4',n*6,16).reshape(-1,6)
    f=np.frombuffer(data,'<u2',index_count,16+n*24).reshape(-1,3)
    tail=data[(16+n*24+index_count*2+3)//4*4:]
    gem=np.frombuffer(tail,'<f4',6*gem_count).reshape(-1,6)
    n,comp=connected_components(coo_matrix((np.ones(index_count),(f.ravel(),np.roll(f,1,axis=1).ravel())),shape=(n,n)),directed=False)
    assert n==6
    return v, f, gem, comp

def original(weight):
    # The 1 ct uses the original oval. Subsequent weights use the workshop 9434 series.
    p = SITE / 'public/models/solitaires-v1/oval'
    return (p if weight==100 else p/'cao-9434')/f'{weight}.bin'


def slices(tri, z):
    return SEAT['horizontal_section'](tri,z)


def radial(tri, z, rays):
    return SEAT['radii'](slices(tri,z),rays)


def weld(rows):
    return np.vstack([ROUND['stitch'](a,b) for a,b in zip(rows,rows[1:])])


def loop(r, z):
    return np.c_[RAYS*r[:,None],np.full(len(RAYS),z)]


def gallery(stone, girdle, diameter):
    # One straight turned outer wall; round its two edges. The upper inside
    # land follows the actual pavilion facets. The open interior below the
    # land avoids turning the bridge into a solid ledge underneath the stone.
    top=girdle-.34*diameter
    bottom=top-.84*diameter
    zland=top-.065*diameter
    edge=radial(stone,top,RAYS)
    radius_x,radius_y=np.max(slices(stone,top).reshape(-1,2),axis=0)+np.array([.24,.30])*diameter
    ellipse=1/np.linalg.norm(RAYS/[radius_x,radius_y],axis=1)
    rows=[]
    bevel=.065*diameter
    for a in np.linspace(-np.pi/2,0,9):
        rows.append(loop(ellipse-bevel*(1-np.cos(a)),bottom+bevel*(1+np.sin(a))))
    for a in np.linspace(0,np.pi/2,9):
        rows.append(loop(ellipse-bevel*(1-np.cos(a)),top-bevel*(1-np.sin(a))))
    levels=[top,top-.02*diameter,zland,top-.14*diameter,top-.26*diameter,top-.42*diameter,top-.66*diameter,bottom+.05*diameter,bottom]
    for z in levels:
        gap=np.interp((top-z)/diameter,[0,.065,.14,.42,.84],[.025,.002,.008,.024,.05])*diameter
        r=np.maximum(radial(stone,z,RAYS)+gap,edge-.18*diameter)
        rows.append(loop(r,z))
    return weld(rows + [rows[0]]), top - bottom

def wire_bearing(stone,axis):
    # Seat along the closing direction of this claw; unlike a radial expansion
    # this keeps the exact transverse gauge on an asymmetric oval facet.
    A,B,C=stone.transpose(1,0,2)
    ab,ac=B-A,C-A
    n=np.cross(ab,ac)
    ray=np.r_[axis,0.]
    denom=n@ray
    keep=np.abs(denom)>1.e-10
    A,ab,ac,n,denom=A[keep],ab[keep],ac[keep],n[keep],denom[keep]
    norm2=np.sum(n*n,axis=1)
    uaxis=np.cross(ac,n)/norm2[:,None]
    vaxis=np.cross(n,ab)/norm2[:,None]
    def seat(points):
        delta=points[:,None,:]-A
        t=-np.einsum('nfc,fc->nf',delta,n)/denom
        q=delta+t[:,:,None]*ray
        u=np.einsum('nfc,fc->nf',q,uaxis)
        v=np.einsum('nfc,fc->nf',q,vaxis)
        hit=(u>=-1e-7)&(v>=-1e-7)&(u+v<=1.0000001)
        shift=np.maximum(0.,np.max(np.where(hit,t,-np.inf),axis=1)-.006)
        return points+shift[:,None]*ray
    return seat

def upper_wire(stone,axis,girdle,contact,diameter,bed):
    lateral=np.array([-axis[1],axis[0]])
    center=(contact+.095*diameter)*axis
    inside=np.maximum(-COS,0.)**2
    def ring(z,radius_x,radius_y,t):
        u=radius_x*(COS-.66*t*inside)
        v=radius_y*SIN*(1-.83*t*inside)
        return np.c_[center+diameter*(u[:,None]*axis+v[:,None]*lateral),girdle+diameter*np.broadcast_to(z,len(u))]
    # The photographs and the turntable share the approved round's shoulder,
    # convex dome and short inward ogive. Re-bed the toe on the oval's crown.
    A,B,C=stone.transpose(1,0,2)
    ab,ac=B-A,C-A
    det=ab[:,0]*ac[:,1]-ab[:,1]*ac[:,0]
    def highest(r):
        q=r[:,None,:2]-A[None,:,:2]
        with np.errstate(divide='ignore',invalid='ignore'):
            u=(q[:,:,0]*ac[:,1]-q[:,:,1]*ac[:,0])/det
            v=(ab[:,0]*q[:,:,1]-ab[:,1]*q[:,:,0])/det
            hit=(u>=-1e-7)&(v>=-1e-7)&(u+v<=1.0000001)
            return np.max(np.where(hit,A[:,2]+u*ab[:,2]+v*ac[:,2],-np.inf))
    shoulder=max(.22,(highest(ring(0,.5,.5,0))-girdle)/diameter+.045)
    toe=max(0.,(highest(ring(0,.5,.5,1))-girdle)/diameter+.045-shoulder)
    rows=[]
    for t in np.linspace(0,1,12):
        s=t*t*(3-2*t)
        rows.append(bed(ring(shoulder*t+toe*inside*s,.475+.025*s,.5,s)))
    for a in np.linspace(0,np.pi/2,18)[1:-1]:
        scale=np.cos(a)
        rows.append(bed(ring(shoulder+.43*np.sin(a)+toe*inside*scale**3,.5*scale,.5*scale,scale)))
    top=bed(ring(shoulder+.43,0.,0.,0.)[:1])[0]
    crown=np.vstack([weld(rows),np.stack([rows[-1],np.roll(rows[-1],-1,axis=0),np.tile(top,(len(COS),1))],axis=1)])
    return crown, center

def finish(claw,stone,girdle,diameter):
    section=slices(claw,girdle).reshape(-1,2)
    axis=(section.min(axis=0)+section.max(axis=0))/2
    axis=axis/np.linalg.norm(axis)
    contact=radial(stone,girdle+.0004,axis[None,:])[0]
    bed=wire_bearing(stone,axis)
    cap, center = upper_wire(stone, axis, girdle, contact, diameter, bed)
    # Start only where the free wire comes into view beyond the stone. The
    # outward flank approaches the heel monotonically; a blend starting at the
    # old oversized neck would leave a second lobe visible beyond the new toe.
    flank=np.array([-axis[1],axis[0]])
    def dimensions(z):
        q=slices(claw,z).reshape(-1,2)
        r = q @ axis
        l = q @ flank
        return np.array([(r.max()-contact)/diameter,np.ptp(r)/(2*diameter),np.ptp(l)/(2*diameter),(l.max()+l.min())/(2*diameter)])
    seam=brentq(lambda z:dimensions(z)[0]-.10,girdle-4*diameter,girdle-.01*diameter)
    native,join=SCULPT['clip_prongs'](claw,seam,False)
    first = dimensions(seam)
    span = (girdle - seam) / diameter
    slope=(first-dimensions(seam-.025*diameter))/.025
    gain=.095+.475-first[0]
    power=slope[0]*span/gain
    assert power>1.
    curve=CubicHermiteSpline([0,1],[first[1:],[.475,.5,0.]], [span*slope[1:],[0.,0.,0.]],axis=0)
    raw=np.c_[join[:,:2]@axis-contact-diameter*(first[0]-first[1]),join[:,:2]@flank-diameter*first[3]]
    phase=np.arctan2(raw[:,1]/first[2],raw[:,0]/first[1])
    sample=np.c_[np.interp(ANGLES,phase,raw[:,0],period=TAU),np.interp(ANGLES,phase,raw[:,1],period=TAU)]
    residual=sample-diameter*np.c_[first[1]*COS,first[2]*SIN]
    rows=[]
    for t in np.linspace(0,1,23)[1:]:
        radius_x,radius_y,mid=curve(t)
        outside=first[0]+gain*(1.-(1.-t)**power)
        xy=diameter*np.c_[outside-radius_x+radius_x*COS,mid+radius_y*SIN]+(1.-t)**3*residual
        points=(contact+xy[:,0,None])*axis+xy[:,1,None]*flank
        # Keep the visible outer heel above the shaded lower wire. Clip only
        # the exposed fraction of wide stock; the hidden inside retains its seat.
        delta=(points-center)/diameter
        rnorm=np.linalg.norm(delta,axis=1)
        forward=(points@axis-contact)/diameter
        weight=np.clip((forward+.44)/.27,0.,1.)
        weight*=weight*(3.-2.*weight)
        depth = np.clip(span * (1. - t) / .28, 0., 1.)
        depth *= depth * (3. - 2. * depth)
        limit = .5 - .020 * depth
        soft = .03 * depth
        excess=np.maximum(0.,rnorm-limit+.5*soft)
        amount=np.minimum(excess,soft)
        inset=np.maximum(0.,rnorm-limit-.5*soft)
        if soft > 0:
            inset += amount**2 / (2. * soft)
        points-=diameter*(weight*inset/np.maximum(rnorm,1.e-10))[:,None]*delta
        rows.append(bed(np.c_[points,np.full(len(ANGLES),seam+t*(girdle-seam))]))
    loft=np.vstack([np.array(SCULPT['join_prong_rims'](join,rows[0])),weld(rows)])
    return np.vstack([native, loft, cap])

def build(weight):
    v, f, gem, gp = unpack(original(weight).read_bytes())
    stone=gem[:,:3].reshape(-1,3,3).astype(float)
    girdle=float(SEAT['lower_girdle'](gem[:,:3]))
    diameters=np.ptp(gem[:,:2],axis=0)
    # Scale with the stone's face-up dimensions from the approved 4 ct, 1.40 mm wire.
    diameter = round(1.4 * np.sqrt(float(diameters.prod()) / (9.5 * 12)), 2)
    bridge, height = gallery(stone, girdle, diameter)
    stem_ids=[i for i in range(6) if v[gp==i,2].min()>0 and np.ptp(v[gp==i,2])>2]
    shank_id=gp[v[:,2].argmin()]
    assert len(stem_ids)==4
    shank_rows=np.flatnonzero(gp==shank_id)
    parts=[v[shank_rows]]
    indices=[np.searchsorted(shank_rows,f[gp[f[:,0]]==shank_id])]
    prongs = []
    for i in stem_ids:
        native=v[f[gp[f[:,0]]==i],:3].astype(float)
        prongs.append(finish(native, stone, girdle, diameter))
    for tris in [*prongs,bridge]:
        pv,pf=TOOLS['indexed_solid'](tris)
        indices.append(pf+sum(map(len,parts)))
        parts.append(pv)
    metal=np.vstack(parts).astype('<f4')
    ix=np.vstack(indices).astype('<u2')
    assert len(metal)<65535 and np.isfinite(metal).all()
    blob=struct.pack('<4sIII',b'DN3D',len(metal),ix.size,len(gem))+metal.tobytes()+ix.tobytes()
    (OUT / f'{weight}.bin').write_bytes(blob + bytes(-len(blob) % 4) + gem.tobytes())
    print(f"{weight / 100:g} ct — fil {diameter:.2f} mm, hauteur du pont {height:.2f} mm")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for weight in (100, 150, 200, 300, 400):
        build(weight)
