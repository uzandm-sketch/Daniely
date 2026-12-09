"""Dress the four claws on the round solitaire's dedicated presentation models."""
import json
import struct
from pathlib import Path
import runpy

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

SCRIPTS = Path(__file__).resolve().parent
ROOT = SCRIPTS.parent
SCULPT = runpy.run_path(str(SCRIPTS / "build-solitaire-assets.py"))
SEATS = runpy.run_path(str(SCRIPTS / "fit-gallery-seats.py"))
MEASUREMENTS = json.loads((ROOT / "lib/solitaire-measurements.json").read_text())["round"]
DEST = ROOT / "public/models/round-solitaire-rounded"
ANGLES = 2*np.pi*np.arange(48)/48


def crown_radius(triangles, height, directions):
    section = SEATS["horizontal_section"](triangles, height)
    return SEATS["radii"](section, directions)


def dressed_claw(stock, stone, direction, radius, girdle, diameter):
    # Retain the foot soldered to the shank. Register the new tapered shaft to
    # two sections of its casting before turning the button over the crown.
    cross = np.array([-direction[1], direction[0]])
    seam = girdle - 2.2*diameter
    bottom, original_rim = SCULPT["clip_prongs"](stock, seam, False)
    def casting_at(h):
        cut = SEATS["horizontal_section"](stock, girdle+h*diameter).reshape(-1,2)
        radial, lateral = cut@direction, cut@cross
        return [((radial.min()+radial.max())/2-radius)/diameter,
                np.ptp(radial)/(2*diameter), np.ptp(lateral)/(2*diameter)]
    old = np.array([casting_at(h) for h in [-2.20,-2.12,-1.80]])
    heights = np.array([-2.20,-2.12,-1.80,-1.25,-.75,-.38,-.18,-.065,0,
                         .065,.10,.22,.34,.44,.52,.62,.72,.80])
    # Coordinates relative to the actual girdle, in units of the griffe diameter.
    center = PchipInterpolator(heights, [*old[:,0],.15,.35,.444,.480,.489,.493,
                                         .488,.445,.24,.068,.038,.029,.026,.026,.026])
    length = PchipInterpolator(heights[:14], [*old[:,1],.61,.55,.515,.505,.5,.5,
                                              .5,.505,.515,.530,.530])
    width = PchipInterpolator(heights[:14], [*old[:,2],.58,.54,.514,.506,.50,.50,
                                             .5,.505,.531,.554,.556])
    layers = [original_rim]
    levels = sorted(set([*np.linspace(-2.16,-.75,9),*np.linspace(-.7,.44,19),
                         -.065,0.,.065,.1,.22,.34,.44]))
    # Ellipsoidal dome with a broad hemispherical end. Unlike a conical taper,
    # its last section has a horizontal tangent and a fully rounded silhouette.
    levels += list(.44+.36*np.sin(np.linspace(0,np.pi/2,13)[1:-1]))
    for h in levels:
        z = girdle+h*diameter
        if h<=.44:
            radial, lateral = float(length(h)), float(width(h))
        else:
            dome = np.sqrt(1-((h-.44)/.36)**2)
            radial, lateral = .530*dome, .556*dome
        middle = float(center(h))
        if h>0:
            # Roll the outer heel as one convex quadrant from the stem into the
            # dome. This avoids a second lobe where the setter turns the button.
            inner = middle-radial
            outer = .026+.967*np.sqrt(max(0.,1.-(h/.80)**2))
            middle, radial = (outer+inner)/2, (outer-inner)/2
        xy = ((radius+diameter*(middle+radial*np.cos(ANGLES)))[:,None]*direction+
              (diameter*lateral*np.sin(ANGLES))[:,None]*cross)
        if h > -.7:
            # Cut the bearing against this stone's actual pavilion and crown
            # facets, with a 0.01 mm contact tolerance at the inner surface.
            dist = np.linalg.norm(xy,axis=1)
            rays = xy/dist[:,None]
            seat = crown_radius(stone,z,rays)-.01
            xy = np.maximum(dist,seat)[:,None]*rays
        layers.append(np.column_stack([xy,np.full(len(xy),z)]))
    faces = list(bottom)
    for a,b in zip(layers,layers[1:]):
        faces.extend(SCULPT["join_prong_rims"](a,b))
    # Close the dome on axis. The surface on every preceding level is rounded.
    apex = np.r_[direction*(radius+diameter*center(.80)), girdle+.80*diameter]
    rim = layers[-1]
    faces.extend(np.stack([rim,np.roll(rim,-1,axis=0),np.tile(apex,(len(rim),1))],axis=1))
    return np.asarray(faces)


def indexed_solid(triangles):
    vertices, inverse = np.unique(np.round(triangles.reshape(-1,3),6),axis=0,return_inverse=True)
    faces = inverse.reshape(-1,3)
    good = np.all(faces!=np.roll(faces,1,axis=1),axis=1)
    faces=faces[good]
    return np.column_stack([vertices,surface_normals(vertices,faces)]),faces


def surface_normals(vertices, faces):
    m = vertices[faces]
    fn = np.cross(m[:,1]-m[:,0],m[:,2]-m[:,0])
    fn /= np.maximum(np.linalg.norm(fn,axis=1,keepdims=True),1.e-12)
    normals = np.zeros_like(vertices)
    for i in range(3):
        u,v=m[:,(i+1)%3]-m[:,i],m[:,(i+2)%3]-m[:,i]
        a=np.arctan2(np.linalg.norm(np.cross(u,v),axis=1),(u*v).sum(axis=1))
        np.add.at(normals,faces[:,i],fn*a[:,None])
    normals /= np.maximum(np.linalg.norm(normals,axis=1,keepdims=True),1.e-12)
    return normals



def rail_envelopes(segments, directions):
    start,end=segments.transpose(1,0,2)
    edge=end-start
    def cross(a,b):
        return a[...,0]*b[...,1]-a[...,1]*b[...,0]
    sections=[]
    for rays in np.array_split(directions, max(1,len(directions)//70)):
        determinant=cross(rays[:,None],edge)
        safe=np.where(abs(determinant)>1.e-11,determinant,np.nan)
        t=cross(start,rays[:,None])/safe
        r=cross(start,edge)/safe
        hit=(t>=-1.e-7)&(t<=1+1.e-7)&(r>0)
        sections.append(np.column_stack([np.min(np.where(hit,r,np.inf),axis=1),
                                         np.max(np.where(hit,r,0),axis=1)]))
    return np.vstack(sections).T


def dress_rail(vertices, faces, gem, girdle, diameter):
    # Narrow only the stock outside the pavilion bearing. Ease the four spans
    # between the claws towards the thinner shafts and hide the old gold rim in
    # the brilliant's face-up outline. The inner rail still beds on its facets.
    points=vertices[:,:3].astype(float)
    old=points.copy()
    bottom,top=old[:,2].min(),old[:,2].max()
    midsection=SEATS["horizontal_section"](gem,girdle)
    rail=old[faces]
    for z in np.unique(old[:,2]):
        at=old[:,2]==z
        xy=old[at,:2]
        distance=np.linalg.norm(xy,axis=1)
        rays=xy/distance[:,None]
        near_z=np.clip(z+1.e-6,bottom+1.e-6,top-1.e-6)
        section=SEATS["horizontal_section"](rail,near_z)
        inner,outer=rail_envelopes(section,rays)
        if not np.isfinite(inner).all() or np.min(outer)<=0:
            raise ValueError("Unclosed gallery section")
        height=(z-bottom)/(top-bottom)
        span=(rays[:,0]**2-rays[:,1]**2)**2
        # Keep material at the four joints; the free outside arris is dressed
        # most heavily midway between them, where the old ledge showed in profile.
        trim=diameter*(.35-.13*height)*span
        outline=SEATS["radii"](midsection,rays)-.045*diameter
        wall=np.minimum(outer-inner,(.165-.110*height)*diameter)
        # The bevel terminates at the original inner lip. Above the bearing,
        # preserve the gently rolled edge while keeping it behind the crown.
        wall=np.minimum(wall,np.maximum(0,outline+.022*diameter-inner))
        finish=np.maximum(inner+wall,np.minimum(outer-trim,outline))
        # Limit deformation to the outer wall, including the top and bottom
        # rolls between the two walls. The complete inside surface is invariant.
        t=np.clip((distance-inner-.006)/np.maximum(outer-inner-.006,.0001),0,1)
        new_radius=distance-t*np.maximum(outer-finish,0)
        points[at,:2]=rays*new_radius[:,None]
    return np.column_stack([points,surface_normals(points,faces)])


def make(weight):
    data=(ROOT / f"public/models/solitaires-v1/round/{weight}.bin").read_bytes()
    magic,n,ni,nstone=struct.unpack_from("<4sIII",data)
    assert magic==b"DN3D"
    vertices=np.frombuffer(data,"<f4",n*6,16).reshape(-1,6)
    faces=np.frombuffer(data,"<u2",ni,16+n*24).reshape(-1,3)
    gem=data[(16+n*24+ni*2+3)//4*4:]
    stone=np.frombuffer(gem,"<f4").reshape(-1,6)[:,:3].astype(float)
    radii=np.linalg.norm(stone[:,:2],axis=1)
    radius=radii.max()
    edge=stone[radii>.998*radius,2]
    girdle=(edge.min()+edge.max())/2
    actual=MEASUREMENTS[f"{weight/100:g}"]["widthMm"]
    assert abs(2*radius-actual)<.02
    diameter=round(1.4*actual/MEASUREMENTS["4"]["widthMm"],2)
    e=(faces.ravel(),np.roll(faces,1,axis=1).ravel())
    _,groups=connected_components(coo_matrix((np.ones(ni),e),shape=(n,n)),directed=False)
    claws=[]
    for group in np.unique(groups):
        points=vertices[groups==group,:3]
        if points[:,2].min()>0 and points[:,2].max()>girdle:
            claws.append(group)
    assert len(claws)==4
    keep=~np.isin(groups,claws)
    indices=np.cumsum(keep)-1
    fixed=vertices.copy()
    rails=[k for k in np.unique(groups) if np.ptp(vertices[groups==k,2])<1.01 and vertices[groups==k,2].min()>0]
    assert len(rails)==1
    is_rail=groups==rails[0]
    rail_indices=np.cumsum(is_rail)-1
    rail_faces=rail_indices[faces[is_rail[faces[:,0]]]]
    fixed[is_rail]=dress_rail(vertices[is_rail],rail_faces,stone.reshape(-1,3,3),girdle,diameter)
    parts=[fixed[keep]]
    topology=[indices[faces[keep[faces[:,0]]]]]
    for group in claws:
        original=vertices[faces[groups[faces[:,0]]==group],:3].astype(float)
        upper=original.reshape(-1,3)
        sign=np.sign(upper[upper[:,2]>girdle,:2].mean(axis=0))
        direction=sign/np.sqrt(2.)
        tris=dressed_claw(original,stone.reshape(-1,3,3),direction,radius,girdle,diameter)
        metal,faces_part=indexed_solid(tris)
        cut=SEATS["horizontal_section"](metal[faces_part,:3],girdle+.00001).reshape(-1,2)
        tangential=np.ptp(cut@np.array([-direction[1],direction[0]]))
        radial=np.ptp(cut@direction)
        assert abs(tangential-diameter)<.006 and abs(radial-diameter)<.012, (weight,tangential,radial)
        topology.append(faces_part+sum(len(p) for p in parts))
        parts.append(metal)
    metal=np.vstack(parts).astype("<f4")
    assert len(metal)<65536 and np.isfinite(metal).all()
    topology=np.vstack(topology).astype("<u2")
    body=struct.pack("<4sIII",magic,len(metal),topology.size,nstone)+metal.tobytes()+topology.tobytes()
    (DEST/f"{weight}.bin").write_bytes(body+bytes(-len(body)%4)+gem)
    print(f"{weight/100:g} ct, four rounded claws at the girdle: {tangential:.3f} x {radial:.3f} mm",flush=True)


if __name__=="__main__":
    DEST.mkdir(exist_ok=True)
    for weight in (400,300,200,150,100):
        make(weight)
