"""Extract tight-halo pendant heads as millimetre meshes for the matching collections.

Coordinates are X across the stone, Y along its long axis, and Z toward its table.
The origin is the centre of the central diamond's lower girdle. central_count
is the number of triangles in the central diamond, ahead of the 110-triangle
halo melee. WEIGHTS use hundredths of a carat. The 2.5 ct heads are derived
from the catalogue neighbours as described in intermediate_head().
"""
import argparse
from dataclasses import astuple
from functools import lru_cache
from importlib import import_module
from pathlib import Path
import json
import sys

import numpy as np

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))
setting = import_module("fancy-halo-settings")
cad = setting.cad
ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / "public/models"
CUTS = ("round", "oval", "pear", "marquise", "emerald", "princess", "asscher", "radiant", "cushion", "heart")
WEIGHTS = (100, 150, 200, 250, 300)
ROUND_DIAMETERS = {100:6.50, 150:7.40, 200:8.20, 300:9.35, 400:10.30}
FANCY_GEOMETRY = json.loads((ROOT/"lib/fancy-halo-geometry.json").read_text())
OVAL_GEOMETRY = json.loads((ROOT/"lib/oval-halo-geometry.json").read_text())


def workshop_axes(coords):
    return np.column_stack((coords[:,0], coords[:,2], -coords[:,1]))


def coordinates(metal, faces, gems, central_vertices, scale):
    mv = workshop_axes(metal[:,:3])/scale
    gv = workshop_axes(gems[:,:3])/scale
    centre = gv[:central_vertices]
    origin = (centre.max(axis=0) + centre.min(axis=0)) / 2
    origin[2] = cad.bearing.lower_girdle(centre)
    return dict(mv=(mv-origin).astype(np.float32), mf=faces.astype(np.int32), mn=workshop_axes(metal[:,3:6]).astype(np.float32),
                gv=(gv-origin).astype(np.float32), gf=np.arange(len(gv),dtype=np.int32).reshape(-1,3),
                central_count=np.int32(central_vertices//3))


@lru_cache
def source_head(cut, weight):
    if cut=="round":
        path=MODELS/"pendant-round-halo"/"tight"/("100-forza-v2.bin" if weight==100 else f"{weight}.bin")
        metal, faces, gems=setting.decode(path)
        groups=cad.components(metal,faces)
        labels,counts=np.unique(groups,return_counts=True)
        # This casting is one connected component plus 14 original Forza links on each side.
        assert np.count_nonzero(counts!=360)==1 and np.count_nonzero(counts==360)==28
        metal,faces=cad.part(metal,faces,groups==labels[counts.argmax()])
        scale=np.ptp(gems[:330,0])/ROUND_DIAMETERS[weight]
        return coordinates(metal,faces,gems,330,scale)

    if cut=="oval":
        path=MODELS/"pendant-oval-halo"/"tight"/f"{weight}.bin"
        data=OVAL_GEOMETRY["tight"][str(weight)]
        central_vertices=510
    else:
        path=MODELS/"pendant-fancy-halo"/cut/"tight"/f"{weight}.bin"
        variant=FANCY_GEOMETRY[cut][str(weight)]
        data=variant["styles"]["tight"]
        central_vertices=variant["centralVertices"]
    metal,faces,gems=setting.decode(path)
    mid=data["chainStartVertex"]; stop=data["chainStartIndex"]//3
    assert faces[:stop].max()<mid and faces[stop:].min()>=mid
    return coordinates(metal[:mid],faces[:stop],gems,central_vertices,cad.DISPLAY_SCALE)


# The eight fancy and oval pendant builders share the round casting's measured
# rail/post sections. Interpolate those sections in linear dimension at 2.5 ct.
LINEAR_FRACTION = (np.cbrt(2.5)-np.cbrt(2.0))/(np.cbrt(3.0)-np.cbrt(2.0))


def between(low, high):
    return np.asarray(low, dtype=float)*(1-LINEAR_FRACTION) + np.asarray(high, dtype=float)*LINEAR_FRACTION


@lru_cache
def intermediate_setting():
    frames = [setting.round_frame("tight",w) for w in (200,300)]
    frame = setting.RoundFrame(*between(*map(astuple,frames)))
    measured = [setting.round_halo_prongs("tight",w) for w in (200,300)]
    grains = [(between(a[0],b[0]), cad.unit(between(a[1],b[1]))) for a,b in zip(*measured)]
    return frame, grains


def intermediate_head(cut):
    """Build the missing 2.5 ct from the actual 2/3 ct centre and measured rail sections.

    The published halo layout routines recalculate the number, spacing and
    individual seats of the original 1.25 mm melee for the interpolated stone.
    """
    low, high = (source_head(cut,w) for w in (200,300))
    count = int(low["central_count"])
    assert count == high["central_count"]
    tri = between(low["gv"][:3*count], high["gv"][:3*count]).reshape(-1,3,3)
    frame, grains = intermediate_setting()
    options = dict(centre=tri, frame=frame, reference_grains=grains, head_only=True)
    if cut == "oval":
        oval = import_module("build-oval-halo-models")
        surfaces, diamonds, authored_normals = oval.build_model(250,.10,"tight",None,**options)
    else:
        fancy = import_module("build-fancy-halo-models")
        if cut == "round":
            # Match the circular casting's actual rear support plane and side-stone height.
            def clearance(mesh):
                return mesh["gv"][:3*count,2].min()-mesh["mv"][:,2].min()
            def side_girdle(mesh):
                side=mesh["gv"][3*count:3*count+330].copy()
                side[:,:2] -= (side[:,:2].max(0) + side[:,:2].min(0))/2
                radii=np.linalg.norm(side[:,:2],axis=1)
                return np.median(side[radii>.985*radii.max(),2])
            options.update(clearance=between(clearance(low),clearance(high)),
                           z_girdle=between(side_girdle(low),side_girdle(high)))
        surfaces, diamonds, authored_normals = fancy.build(cut,250,"tight",**options)
    vertices, normals, faces = [], [], []
    offset = 0
    for i,(v,f) in enumerate(surfaces):
        vertices.append(v)
        normals.append(authored_normals[i] if i in authored_normals else cad.normals(v,f))
        faces.append(f+offset)
        offset += len(v)
    gv = np.concatenate(diamonds,axis=0).reshape(-1,3)
    return dict(mv=np.vstack(vertices).astype(np.float32), mf=np.vstack(faces).astype(np.int32),
                mn=np.vstack(normals).astype(np.float32), gv=gv.astype(np.float32),
                gf=np.arange(len(gv),dtype=np.int32).reshape(-1,3), central_count=np.int32(count))


def head(cut,weight):
    """Return metal positions/indices/normals, gemstone positions/indices and centre face count."""
    if cut not in CUTS or weight not in WEIGHTS:
        raise ValueError(f"Unknown tight halo {cut} {weight}")
    if weight==250:
        return intermediate_head(cut)
    return source_head(cut,weight)


def check_head(result):
    mv, mf, mn = (result[k] for k in ("mv", "mf", "mn"))
    gv, gf = (result[k] for k in ("gv", "gf"))
    assert np.isfinite(mv).all() and np.isfinite(mn).all() and np.isfinite(gv).all()
    assert 0 <= mf.min() <= mf.max() < len(mv)
    assert np.array_equal(gf.ravel(), np.arange(len(gv)))
    # Preserve the catalogue's split normals. Two oval originals have zero
    # normals at a few quantized seam tips; their tiny faces are kept verbatim.
    bad_normals = np.abs(np.linalg.norm(mn, axis=1)-1) > .001
    tip_faces = mv[mf[bad_normals[mf].any(axis=1)]]
    area = np.linalg.norm(np.cross(tip_faces[:,1]-tip_faces[:,0], tip_faces[:,2]-tip_faces[:,0]), axis=1)/2
    assert area.max(initial=0) < .00015
    centre_vertices = 3 * result["central_count"]
    centre = gv[:centre_vertices]
    melee = gv[centre_vertices:].reshape(-1,330,3)
    assert len(melee) > 0 and len(melee) % 2 == 0
    assert np.allclose(centre[:,:2].max(0), -centre[:,:2].min(0), atol=.001)
    clearance = centre[:,2].min() - mv[:,2].min()
    assert clearance > .24
    halo_width = np.ptp(mv[:,:2], axis=0) - np.ptp(centre[:,:2], axis=0)
    assert ((halo_width > 2.7) & (halo_width < 3.1)).all()
    # The melee block is still in the published master gauge in every head.
    centres = (melee.max(1)+melee.min(1))/2
    diameter = 2*np.linalg.norm(melee[:,:,:2]-centres[:,None,:2], axis=2).max(1)
    assert np.all((diameter > 1.24) & (diameter < 1.28))
    return len(melee), float(clearance)


def main():
    p=argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--cuts",nargs="+",choices=CUTS,default=CUTS)
    p.add_argument("--weights",type=int,nargs="+",choices=WEIGHTS,default=WEIGHTS)
    p.add_argument("--output",type=Path,default=Path("/tmp/daniely-paired/heads/halo"))
    args=p.parse_args()
    for weight in args.weights:
        for cut in args.cuts:
            result=head(cut,weight)
            melee_count, clearance = check_head(result)
            path=args.output/cut/f"{weight}.npz"
            path.parent.mkdir(parents=True,exist_ok=True)
            temporary = path.with_suffix(".tmp.npz")
            np.savez_compressed(temporary,**result)
            temporary.replace(path)
            print(f"{cut} {weight/100:g} ct | {melee_count} melee | culet clearance {clearance:.3f} mm", flush=True)


if __name__=="__main__":
    main()
