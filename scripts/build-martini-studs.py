"""Set the atelier's 1 ct Martini master and fit the same design to larger round stones.

The compressed source is one of the two identical shells in
Martini_V3_Deux_Chatons_Amorce_Rondiste.stl. Its diagonal four-prong head, incipient
bearing, 10 mm post, locking groove and rounded post end come from the original.
Coordinates are stored in 0.0005 mm units after surface decimation.
"""
import gzip
import importlib.util
from functools import lru_cache
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location("stud", HERE / "build-prong-studs.py")
stud = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(stud)
cad = stud.cad
SQRT2 = np.sqrt(2.)
BEARING = 3.45
FOLD = 3.58
MASTER_RADIUS = 3.25


@lru_cache
def source():
    raw = np.load(HERE / "assets/martini/open-4claw-095.npz")
    mesh = raw["xyz"].astype(float)/2000
    faces = raw["f"].astype(int)
    # Section extrema along a diagonal follow the original wire taper and seat.
    facets = mesh[faces]
    edges = np.stack([facets, np.roll(facets,-1,axis=1)],axis=2).reshape(-1,2,3)
    a,b = edges[:,0],edges[:,1]
    lo,hi = np.minimum(a[:,2],b[:,2]),np.maximum(a[:,2],b[:,2])
    z = np.unique(np.r_[np.linspace(.39,4.718,325), FOLD])
    sections = []
    for h in z:
        keep = (lo <= h) & (hi > h)
        p,q = a[keep],b[keep]
        pts = p + ((h-p[:,2])/(q[:,2]-p[:,2]))[:,None]*(q-p)
        pos = pts[(pts[:,0]>=0)&(pts[:,1]>=0)]
        along = (pos[:,0]+pos[:,1])/SQRT2
        sections.append([along.min(),along.max()])
    return mesh,faces,z,np.asarray(sections).T


def head(tri):
    v,faces,levels,(inner,outer) = source()
    ray = np.array([1.,1.])/SQRT2
    radius = cad.radius(cad.outline(tri),np.pi/4)
    scale = radius/MASTER_RADIUS
    stock = scale**.40
    h = v[:,2]
    along = np.sum(abs(v[:,:2]),axis=1)/SQRT2
    flank = (abs(v[:,0])-abs(v[:,1]))/SQRT2
    axis = np.sign(v[:,:2])/SQRT2
    across = axis*np.array([1.,-1.])
    low = np.interp(h,levels,inner)
    high = np.interp(h,levels,outer)
    mid = (low+high)*.5
    # Keep the supplied shaft and joint untouched, including the locking groove.
    blend = np.clip((h-.04)/.79,0,1)
    blend *= blend*(3-2*blend)
    along_new = along + blend*((scale-1)*mid+(stock-1)*(along-mid))
    flank_new = flank*(1+blend*(stock-1))
    height = h*(1+blend*(scale-1))
    # Open the incipient notch just enough for the actual pavilion and girdle.
    zs = np.unique(np.r_[np.linspace(tri[:,:,2].min()+.001,.20*scale,115),0.0001,.115*scale])
    stone_r = np.array([cad.bearing.radii(cad.section(tri,z),ray[None])[0] for z in zs])
    def seat_cut(z,lo,hi):
        center = (lo+hi)*.5
        original = center*scale + (lo-center)*stock
        return np.maximum(0,np.interp((z-BEARING)*scale,zs,stone_r)-original)
    hollow = seat_cut(h,low,high)
    half = np.maximum(high-low,1e-7)
    along_new += np.where((h>2.45)&(h<=FOLD),hollow*(high-along)/half,0.)
    # Sweep the upper length over the crown, following a continuous setter's bend.
    bent = h>FOLD
    l,r = np.interp(FOLD,levels,inner),np.interp(FOLD,levels,outer)
    entry = ((l+r)/2)*scale+.5*seat_cut(FOLD,l,r)
    width = (r-l)*stock-seat_cut(FOLD,l,r)
    end = radius-.53*stock
    crown = cad.crown_height(tri,ray,end)
    start_z=(FOLD-BEARING)*scale
    t = np.clip((h[bent]-FOLD)/(v[:,2].max()-FOLD),0,1)
    u=1-t
    pr=np.array([entry,entry+.018*stock,end+.25*stock,end])
    pz=np.array([start_z,start_z+.39*stock,crown+.26*stock,crown+.065*stock])
    blend3=np.stack([u**3,3*u*u*t,3*u*t*t,t**3],axis=1)
    tangent=3*np.stack([u*u,2*u*t,t*t],axis=1)
    dr,dz=tangent@np.diff(pr),tangent@np.diff(pz)
    speed=np.hypot(dr,dz)
    offset=(along[bent]-mid[bent])*(width/(r-l))*(1-.43*t)
    along_new[bent]=blend3@pr+offset*dz/speed
    height[bent]=BEARING*scale+blend3@pz-offset*dr/speed
    flank_new[bent]*=(1-.43*t)
    # The settled inner surface follows the actual crown facets. Closed stock
    # is retained on the polished upper face of each nose.
    xy=along_new[:,None]*axis + flank_new[:,None]*across
    for i in np.flatnonzero(bent & (np.hypot(xy[:,0],xy[:,1])<radius)):
        try:
            crown_z=cad.crown_height(tri,cad.unit(xy[i]),np.linalg.norm(xy[i]))
        except ValueError:   # The facet outline is polygonal at the girdle.
            continue
        height[i]=max(height[i],BEARING*scale+crown_z-.004)
    xyz=np.column_stack([xy,height])
    kept=(h<=.04)
    xyz[kept]=v[kept]
    return (xyz,faces), BEARING*scale


def spring_clasp():
    # Smooth push-back for the 0.95 mm post. Reuse the collection's polished
    # butterfly spring and relieve only its bore and spring-contact radius.
    plate, *leaves, _ = stud.butterfly(0.)
    pv,pf=plate
    rr=np.linalg.norm(pv[:,:2],axis=1)
    pv[rr<.6,:2]*=.49/.44
    border=np.clip((rr-.50)/1.45,0,1)
    pv[:,1]*=1-border*(.43+.08*np.cos(2*np.arctan2(pv[:,1],pv[:,0])))
    turn=np.deg2rad(32.)
    rot=np.array([[np.cos(turn),np.sin(turn)],[-np.sin(turn),np.cos(turn)]])
    for part, _ in leaves:
        x=part[:,0]
        close = np.clip((1.4-abs(x))/.9,0,1)
        x += np.sign(x)*.07*close
    hardware = [(pv,pf),*leaves]
    for points,_ in hardware:
        points[:,:2]=points[:,:2]@rot
    return hardware


def build(weight):
    stone=stud.fitted_stone("round",weight).copy()
    mounting,seat=head(stone)
    stone[:,:,2] += seat
    components=[mounting,*spring_clasp()]
    half_span=.5*(stone[:,:,2].max()+mounting[0][:,2].min())
    def orient(points):
        return cad.orient(points-[0,0,half_span])*1.63
    vertices,indices=[],[]
    n=0
    for p,f in components:
        vertices.append(np.column_stack([orient(p),cad.orient(cad.normals(p,f))]))
        indices.append(f+n)
        n+=len(p)
    gn=cad.unit(np.cross(stone[:,1]-stone[:,0],stone[:,2]-stone[:,0])).repeat(3,axis=0)
    gem=np.column_stack([orient(stone.reshape(-1,3)),cad.orient(gn)])
    encoded=cad.encode_mounting(np.vstack(vertices),np.vstack(indices),gem)
    p=cad.MODELS/"prong-studs/round"/f"{weight}.bin"
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_bytes(gzip.compress(encoded,compresslevel=9,mtime=0))
    print(f"{weight/100:g} ct: {p.stat().st_size} bytes",flush=True)


if __name__=="__main__":
    for weight in stud.weights:
        build(weight)
