"""Display meshes for the open-backed bezel pendants. All construction is in mm.

Run with Python, NumPy, SciPy and Matplotlib. Reuse the atelier diamonds and
the pendant viewer's coordinate transform and compact lossless transfer format.
"""
from importlib import import_module
from pathlib import Path
import argparse
import gzip
import json

import numpy as np

cad = import_module("build-pendant-models")
CUTS = (*cad.CUTS, "marquise")
SAMPLES = 192
PHI = np.arange(SAMPLES) * 2*np.pi/SAMPLES
RAYS = np.stack((np.cos(PHI), np.sin(PHI)), axis=1)
DEST = Path(__file__).resolve().parents[1] / "public/models/pendant-bezel"


def ring(rad, height):
    return cad.circle_row(RAYS, np.broadcast_to(rad, (SAMPLES,)), height)


# Set the lower margin so a finished 0.22 mm lip gives the 2225 depth on the reference emerald.
CULET_CLEARANCE = .96135633


def axial_dimensions(tri, weight):
    # 2225 height registered on the 8 x 5.5 catalogue emerald (pavilion
    # 2.601472 mm). Apply the same culet setback on every shape.
    lip = 3.78282833 - 2.601472 - CULET_CLEARANCE
    rear = float(tri[:,:,2].min()) - CULET_CLEARANCE
    return lip, rear


WALL = .70
BEVEL = .40


def parallel_outline(segments, distance):
    """Intersect the rays with the union of segment capsules. Offsetting
    normally keeps the gold gauge on long flanks and on clipped corners.
    The union also handles the concave heart cleft without crossing edges."""
    a,b=segments[:,0],segments[:,1]
    v=b-a
    n=cad.unit(np.c_[-v[:,1], v[:,0]])
    both=np.concatenate([segments + distance*n[:,None,:], segments - distance*n[:,None,:]])
    a0,d=both[:,0],both[:,1]-both[:,0]
    rx,ry=RAYS.T[:, :, None]
    det=rx*d[:,1]-ry*d[:,0]
    ok=abs(det)>1.e-15
    det=np.where(ok,det,1.)
    t=(a0[:,0]*d[:,1]-a0[:,1]*d[:,0])/det
    u=(a0[:,0]*ry-a0[:,1]*rx)/det
    lines=np.where(ok&(u>=-1.e-8)&(u<=1+1.e-8),t,0).max(1)
    h=rx*a[:,0]+ry*a[:,1]
    delta=distance**2-(rx*a[:,1]-ry*a[:,0])**2
    caps=np.where(delta>=0,h+np.sqrt(np.maximum(0,delta)),0).max(1)
    return np.maximum(lines,caps)


def oval_outline(axes, offset=0.0):
    # Offset a true ellipse along its normal, then register it to the shared radial mesh.
    theta=np.arange(1536)*(2*np.pi/1536)
    unit=np.column_stack((np.cos(theta),np.sin(theta)))
    xy=unit*axes + offset*cad.unit(unit/axes)
    return np.interp(PHI,np.arctan2(xy[:,1],xy[:,0]),np.linalg.norm(xy,axis=1),period=2*np.pi)


def bezel(tri, cut, weight):
    """Finished presentation version of matday2225. Upright lower wall,
    broad sloping bevel, polished arris and bearing fitted to the facets.
    The reference blank's undersized bore is cut back to the catalogue gem."""
    def at(z):
        return cad.bearing.radii(cad.section(tri, z), RAYS)
    segments=cad.section(tri, .001)
    girdle=at(.001)
    lip_z, rear = axial_dimensions(tri, weight)
    depth = lip_z-rear
    if cut in ("oval", "round"):
        axes=np.ptp(tri[:,:,:2],axis=(0,1))*.5
        girdle=oval_outline(axes)
        outer=oval_outline(axes,WALL)
    else:
        outer=parallel_outline(segments,WALL)
    rear_outer=outer
    shoulder=lip_z-BEVEL
    # Roll the polished face through the same 0.40 mm envelope as the approved oval.
    # The exterior follows the girdle; the inner edge meets the actual crown.
    rows=[ring(outer-.035,rear),ring(outer-.010,rear+.010),
          ring(outer,rear+.035),ring(outer,shoulder-.012)]
    crown=at(lip_z)
    if cut in ("oval","round"):
        opening=girdle*(np.min(crown/girdle)-.001)
    else:
        opening=crown-.004
    for t in (0.01,.055,.12,.24,.40,.57,.73,.86,.94,.985):
        rows.append(ring(outer*(1-t)+opening*t,shoulder+BEVEL*(1-(1-t)**1.75)))
    rows.extend([ring(opening,lip_z),ring(opening-.004,lip_z-.016)])
    levels=(.18,.10,.001,-.14,-.30,-.50,-.70,-.86)
    for z in levels:
        rows.append(ring(at(z)+.004,z))
    land=at(-.86)+.004
    rows.extend([ring(land,-1.19),ring(land+.015,-1.21),
        ring(girdle-.012,-1.21),ring(girdle,-1.23),
        ring(girdle,rear+.032),ring(girdle+.010,rear+.010),ring(girdle+.035,rear)])
    assert np.all(outer>girdle+.68)
    return cad.periodic_surface(rows), outer, rear_outer, rear, depth


def loop(centre, axis, across, a, b, gauge, thickness=None, samples=40):
    """An elliptical link with a circular wire, or a wider solid cast bail."""
    normal = np.cross(axis, across)
    t = np.arange(samples)*2*np.pi/samples
    path = centre + a*np.cos(t)[:,None]*axis + b*np.sin(t)[:,None]*across
    radial = cad.unit(np.cos(t)[:,None]*axis/a + np.sin(t)[:,None]*across/b)
    angles = np.arange(12)*2*np.pi/12
    rows = [path + gauge*np.cos(v)*radial + (thickness or gauge)*np.sin(v)*normal for v in angles]
    return cad.periodic_surface(rows)


def suspension(cut, outer):
    parts = []
    mid = cut == "emerald"
    front = np.array([0.,0.,1.])
    if mid:
        centre = np.array([0., outer[SAMPLES//4]+.49, -.92])
        parts.append(loop(centre, np.array([0.,1.,0.]), front, .67, .60, .17, .40))
        parts.append(loop(centre, np.array([1.,0.,0.]), front, .85, .33, .112))
    for sign in (-1, 1):
        angle = np.radians(52 if cut not in ("princess","heart") else 43)
        toward = np.array([sign*np.cos(angle),np.sin(angle),0.])
        tangent = cad.unit(np.array([sign*.53,.85,0.]))
        lateral = np.cross(front, tangent)
        if mid:
            base = centre + np.array([sign*.68,0.,0.])
        else:
            radius = np.interp(np.arctan2(toward[1],toward[0]), PHI, outer, period=2*np.pi)
            base = (radius + .44)*toward + np.array([0.,0.,-.55])
            parts.append(loop(base, np.array([1.,0.,0.]), np.array([0.,1.,0.]), .47, .47, .135))
        # The first link threads the small eyelet. Adjacent links alternate planes.
        for n in range(11):
            across = front if n%2 == 0 else lateral
            parts.append(loop(base + (.90+1.18*n)*tangent, tangent, across, .80, .36, .115, samples=24))
    return parts


def assembled(parts):
    vertex,faces=[],[]
    offset=0
    for xyz, f in parts:
        n = cad.orient(cad.normals(xyz,f))
        pos = cad.orient(xyz)*cad.DISPLAY_SCALE
        pos[:,2] += cad.DISPLAY_Z
        vertex.append(np.c_[pos,n]); faces.append(f + offset)
        offset += len(pos)
    return np.vstack(vertex), np.vstack(faces)


def build(cut, weight):
    tri = cad.stone(cut,weight)
    if cut == "princess":
        xy = tri[:,:,:2].copy()
        tri[:,:,0] = (xy[:,:,0]-xy[:,:,1])/np.sqrt(2)
        tri[:,:,1] = (xy[:,:,0]+xy[:,:,1])/np.sqrt(2)
    wall, outer, back, rear, depth = bezel(tri, cut, weight)
    common, common_faces = assembled([wall,*suspension(cut,outer)])
    xyz = cad.orient(tri.reshape(-1,3))*cad.DISPLAY_SCALE
    xyz[:,2] += cad.DISPLAY_Z
    normals = cad.unit(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]))
    stone = np.c_[xyz,cad.orient(normals).repeat(3,axis=0)]
    output = DEST/cut
    output.mkdir(parents=True,exist_ok=True)
    assert len(common) < 65536 and np.isfinite(common).all()
    assert common_faces.min() == 0 and common_faces.max() < len(common)
    raw = cad.encode_mounting(common,common_faces,stone)
    (output/f"{weight}-open.bin").write_bytes(gzip.compress(raw, compresslevel=6, mtime=0))
    return depth


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--cut", choices=CUTS, nargs="+", default=CUTS)
    parser.add_argument("--weight", choices=cad.WEIGHTS, type=int, nargs="+", default=cad.WEIGHTS)
    args=parser.parse_args()
    for cut in args.cut:
        for weight in args.weight:
            depth=build(cut,weight)
            print(f"{cut} {weight/100:g} ct · depth {depth:.3f} mm",flush=True)

    # Build the full caption index even for a single regenerated CAD model.
    depths = {}
    for cut in CUTS:
        depths[cut] = {}
        for weight in cad.WEIGHTS:
            lip, rear = axial_dimensions(cad.stone(cut, weight), weight)
            depths[cut][weight] = round(lip - rear, 2)
    (cad.ROOT / "lib/bezel-depths.json").write_text(json.dumps(depths, indent=2) + "\n")
