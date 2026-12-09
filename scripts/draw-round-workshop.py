"""Orthographic workshop drawings for the round solitaire before the prongs are folded."""
import json
from pathlib import Path
import runpy

import numpy as np
from PIL import Image, ImageDraw

SCRIPTS = Path(__file__).resolve().parent
ROOT = SCRIPTS.parent
reader = runpy.run_path(str(SCRIPTS / "build-pendant-models.py"))
sculpt = runpy.run_path(str(SCRIPTS / "build-solitaire-assets.py"))
weights = json.loads((ROOT / "lib/solitaire-measurements.json").read_text())["round"]


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def unfurl(claw, girdle, radius, width, top):
    # Keep the updated casting through the girdle. A straight length is left for
    # setting; its lightly bevelled end is the raw stock, before the final dome.
    seam = girdle - .0005
    body, rim = sculpt["clip_prongs"](claw, seam, False)
    direction = unit(np.sign(rim[:, :2].mean(0)))
    centre = direction * (radius + .493 * width)
    phase = np.linspace(0, 2*np.pi, 48, endpoint=False)
    circle = .5 * width * np.column_stack([np.cos(phase), np.sin(phase)])
    faces = list(body)
    for z, scale in [(girdle + .05*width, 1), (top-.10*width, 1), (top, .8)]:
        upper = np.column_stack([centre + scale * circle, np.full(len(circle), z)])
        faces.extend(sculpt["join_prong_rims"](rim, upper))
        rim = upper
    for a, b in zip(rim, np.roll(rim, -1, axis=0)):
        faces.append([np.r_[centre, top], a, b])
    return np.asarray(faces)


def scene(weight):
    model = ROOT / f"public/models/round-solitaire-rounded/{weight}.bin"
    vertices, faces, gem = reader["read_dn3d"](model)
    labels = reader["components"](vertices, faces)
    gem = gem[:, :3].astype(float).reshape(-1, 3, 3)
    points = gem.reshape(-1, 3)
    radii = np.linalg.norm(points[:, :2], axis=1)
    radius = radii.max()
    edge = points[radii > radius*.998, 2]
    girdle = (edge.max()+edge.min())/2
    d = round(1.40 * weights[f"{weight/100:g}"]["widthMm"] / weights["4"]["widthMm"], 2)
    # Retain each approved blank's original stock height above the crown, measured
    # in its registered side elevation. Only the prong gauge is being revised.
    prior = Image.open(ROOT / f"public/images/9434/{weight}/cad-profile.webp")
    origin, pixels_mm = camera(prior, points, "profile")
    red, green, blue = np.asarray(prior.convert("RGB")).astype(float).transpose(2, 0, 1)
    rows = np.where((green > 45) & (green-red > 13) & (green-blue > 4))[0]
    free_top = (origin[1]-float(np.percentile(rows, .2)))/pixels_mm
    parts = []
    for label in np.unique(labels):
        tris = vertices[faces[labels[faces[:,0]] == label], :3].astype(float)
        zs = tris[:,:,2]
        if zs.min() > 0 and zs.max() > girdle:
            tris = unfurl(tris, girdle, radius, d, free_top)
        parts.append(("gallery" if zs.min() > 0 and zs.max() < girdle else "gold", tris))
    return parts + [("stone", gem)], points


def camera(original, points, view):
    # Register to the original tab's two photographic proof windows. Blue pixels
    # give the real diamond's extents, not the wider outside of the basket.
    im = np.asarray(original.convert("RGB")).astype(float)
    red, green, blue = im.transpose(2, 0, 1)
    y, x = np.where((blue > 95) & (blue-green > 12) & (green-red > 9))
    cx = .5 * (np.percentile(x, .3) + np.percentile(x, 99.7))
    if view == "face":
        cy = (y.min()+y.max())/2
        scale = (y.max()-y.min()+1)/np.ptp(points[:,1])
    else:
        scale = (y.max()-y.min()+1)/np.ptp(points[:,2])
        cy = y.min()+points[:,2].max()*scale
    return np.array([cx,cy]),scale


def draw(weight, parts, stone, view):
    folder = ROOT / f"public/images/9434/{weight}"
    original = Image.open(folder / f"cad-{view}.webp")
    centre, pixels_mm = camera(original, stone, view)
    # Fourfold supersampling resolves the girdle, the wire tip and the facet ridges.
    ratio = 4
    width,height = original.size
    out = Image.new("RGB",(width*ratio,height*ratio))
    brush = ImageDraw.Draw(out)
    faces, tints, edge_flags = [], [], []
    normal_to_view = np.array([0.,0.,1.]) if view=="face" else np.array([0.,-1.,0.])
    light = unit(np.array([-.25,-.5,.85]))
    for material, model in parts:
        normals = unit(np.cross(model[:,1]-model[:,0],model[:,2]-model[:,0]))
        if material != "stone":
            rgb = np.array([45,137,99] if material=="gold" else [121,62,140])
            shading = .47+.52*abs(normals@light) + .22*np.maximum(0,normals@normal_to_view)
            faces.append(model)
            tints.append(np.clip(rgb*shading[:,None],0,255).astype("uint8"))
            edge_flags.append(np.zeros((len(model),3),bool))
        else:
            # Showcase the real facet junctions; flat coplanar triangulation edges
            # belong to the mesh format and do not appear on the diamond.
            _, inv = np.unique(np.round(model.reshape(-1,3),4),axis=0,return_inverse=True)
            ids=inv.reshape(-1,3)
            lines=np.sort(np.stack([ids,np.roll(ids,-1,axis=1)],axis=2),axis=2).reshape(-1,2)
            _, edge_id = np.unique(lines,axis=0,return_inverse=True)
            order=np.argsort(edge_id,kind="stable")
            flags=np.ones(len(lines),dtype=bool)
            for k in range(0,len(order)-1,2):
                a,b = order[k:k+2]
                if edge_id[a]==edge_id[b] and np.dot(normals[a//3],normals[b//3])>.998:
                    flags[[a,b]]=False
            rgb=np.array([111,149,194])
            shading=.89+.13*abs(normals@light)+.06*abs(normals@normal_to_view)
            faces.append(model)
            tints.append(np.clip(rgb*shading[:,None],0,255).astype("uint8"))
            edge_flags.append(flags.reshape(-1,3))
    faces=np.concatenate(faces)
    tints=np.concatenate(tints)
    edges=np.concatenate(edge_flags)
    xy=faces[:,:,[0,1 if view=="face" else 2]] * np.array([pixels_mm,-pixels_mm])
    xy=np.rint((xy+centre)*ratio).astype(int)
    depth=faces.mean(axis=1)@normal_to_view
    for i in np.argsort(depth,kind="stable"):
        tri=xy[i]
        if tri[:,0].max()<0 or tri[:,1].max()<0 or tri[:,0].min()>width*ratio or tri[:,1].min()>height*ratio:
            continue
        corners=[(int(x),int(y)) for x,y in tri]
        brush.polygon(corners,tuple(map(int,tints[i])))
        for j in np.flatnonzero(edges[i]):
            brush.line((corners[j],corners[(j+1)%3]),fill=(182,209,244),width=ratio)
    out.resize((width*2,height*2),Image.Resampling.LANCZOS).save(folder/f"cad-rond-v2-{view}.webp",quality=90,method=6)


if __name__=="__main__":
    for wt in (100,150,200,300,400):
        parts, points=scene(wt)
        for angle in ("face","profile"):
            draw(wt,parts,points,angle)
