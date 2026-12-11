"""Build the display meshes from the atelier's oval and each cut's faceted stone.

The oval setting master defines the open two-rail basket. The NPZ
contains the vertices and triangulated face loops of the Diamond_Oval block
in the accompanying Rhino model, after its block-instance transform (mm).
All construction below is in physical millimetres, with +Z facing the viewer.
"""
from functools import lru_cache
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import argparse
import gzip
import json
import struct

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / "public/models"
OVAL = ROOT / "scripts/assets/pendant-oval"
module_spec = spec_from_file_location("bearing", ROOT / "scripts/fit-gallery-seats.py")
bearing = module_from_spec(module_spec)
module_spec.loader.exec_module(bearing)
CUTS = ("oval", "round", "princess", "asscher", "emerald", "pear", "radiant", "cushion", "heart")
WEIGHTS = (100, 150, 200, 300, 400)
DISPLAY_SCALE = 1.42
DISPLAY_Z = 1.028
ANGLES = np.arange(2048) * (2 * np.pi / 2048)
RAYS = np.column_stack((np.cos(ANGLES), np.sin(ANGLES)))


def read_dn3d(path):
    data = path.read_bytes()
    magic, nv, ni, ng = struct.unpack_from("<4sIII", data)
    assert magic == b"DN3D"
    vertices = np.frombuffer(data, "<f4", nv * 6, 16).reshape(-1, 6)
    faces = np.frombuffer(data, "<u2", ni, 16 + nv * 24).reshape(-1, 3)
    return vertices, faces, np.frombuffer(data, "<f4", ng * 6, len(data) - ng * 24).reshape(-1, 6)


def components(vertices, faces):
    _, inverse = np.unique(vertices[:, :3].round(5), axis=0, return_inverse=True)
    faces = inverse[faces]
    pairs = faces.ravel(), np.roll(faces, 1, axis=1).ravel()
    _, labels = connected_components(coo_matrix((np.ones(faces.size), pairs),
                                      shape=(inverse.max()+1, inverse.max()+1)), directed=False)
    return labels[inverse]


def part(vertices, faces, selected):
    return vertices[selected].copy(), (np.cumsum(selected)-1)[faces[selected[faces[:,0]]]]


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1.e-12)


@lru_cache
def chains():
    v, f, _ = read_dn3d(MODELS / "pendant-marquise/100.bin")
    labels = components(v, f)
    parts = [part(v, f, labels == i) for i in np.unique(labels) if (labels == i).sum() == 256]
    # Marquise display units -> physical mm. Keep link gauge and pitch for all carats.
    result = []
    for sign in (-1, 1):
        side = [(p, fs) for p,fs in parts if p[0,0] * sign > 0]
        side.sort(key=lambda pair: pair[0][:,2].mean())
        points = []
        indices = []
        for p, fs in side:
            points.append(np.column_stack((p[:,0], p[:,2]-DISPLAY_Z, -p[:,1])) / DISPLAY_SCALE)
            indices.append(fs + 256*len(indices))
        # Pose whole links along the measured tangent on the bust. Straightening
        # their centres by rigid rotation preserves the wire and alternating links.
        axis = unit(np.array([sign*.62, 1.]))
        centres = np.array([link[:,:2].mean(axis=0) for link in points])
        pitch = np.linalg.norm(np.diff(centres, axis=0), axis=1)
        distances = np.r_[0, np.cumsum(pitch)]
        tangents = np.gradient(centres, axis=0)
        angles = np.arctan2(axis[1],axis[0]) - np.arctan2(tangents[:,1],tangents[:,0])
        for link, centre, distance, angle in zip(points, centres, distances, angles):
            cos, sin = np.cos(angle), np.sin(angle)
            link[:,:2] = (link[:,:2]-centre) @ np.array([[cos,sin],[-sin,cos]]) + distance*axis
        q = points[0]
        # A section through the nearest wire; its inward-facing surface is soldered.
        near = q[(q[:,:2] @ axis) < (q[:,:2] @ axis).min()+.037].mean(0)
        result.append((np.vstack(points), np.vstack(indices), near, np.r_[axis, 0.]))
    return result


def stone(cut, weight):
    if cut == "oval":
        raw = np.load(OVAL / "stone.npz")
        tri = raw["v"][raw["f"]] * np.cbrt(weight / 188)
    else:
        folder = MODELS / "solitaires-v1" / cut
        if cut == "heart":
            folder /= "balanced"
        _, _, raw = read_dn3d(folder / f"{weight}.bin")
        tri = raw[:,:3].reshape(-1,3,3).astype(float)
        if cut == "pear":
            tri[:,:,:2] *= -1  # The solitaire CAD has its point facing down.
    xyz = tri.reshape(-1,3)
    xyz[:,2] -= bearing.lower_girdle(xyz)
    xyz[:,2] = xyz[:,2].round(6)
    return tri


def section(triangles, z):
    return bearing.horizontal_section(triangles, z)


def outline(triangles):
    return bearing.radii(section(triangles, .001), RAYS)


def radius(r, angle):
    return np.interp(angle, ANGLES, r, period=2*np.pi)


def periodic_surface(rows):
    """Join equally spaced closed contours, wrapping in both directions."""
    rows = np.asarray(rows)
    grid = np.arange(rows.shape[0] * rows.shape[1]).reshape(rows.shape[:2])
    b = np.roll(grid, -1, axis=1)
    c = np.roll(grid, -1, axis=0)
    d = np.roll(c, -1, axis=1)
    faces = np.stack((grid, b, d, grid, d, c), axis=-1).reshape(-1, 3)
    return rows.reshape(-1, 3), faces


def circle_row(directions, radii, z):
    return np.column_stack((directions * radii[:, None], np.full(len(radii), z)))


def gallery_rails(cut, tri, r, axes, depth, gauge, reinforcement):
    # Atelier references: broad, rounded rectangular rails rather than thin
    # circular wires. Measured CAD rails are around 1 mm high on the 7 mm
    # round / 10 x 7 mm oval; retain a smaller but substantial section on
    # other sizes. All dimensions below are in physical mm.
    if cut in ("oval", "round"):
        smooth_r = 1 / np.linalg.norm(RAYS / axes, axis=1)
    else:
        smooth_r = gaussian_filter1d(r, 11, mode="wrap")
    directions = RAYS[::8]
    bevel = np.arange(28) * 2 * np.pi / 28
    # Superellipse cross section: broad vertical faces, softened corners.
    horizontal = np.sign(np.cos(bevel)) * np.abs(np.cos(bevel))**.38
    vertical = np.sign(np.sin(bevel)) * np.abs(np.sin(bevel))**.38
    factor = gauge * reinforcement
    rear_half_width = .46 * factor
    rear_half_height = .48 * factor
    rear_z = -depth + rear_half_height
    rim = r[::8] - .075
    rear_centres = .82 * smooth_r[::8]
    over = np.maximum(0, rear_centres + rear_half_width - rim)
    rear_centres -= np.maximum(over, gaussian_filter1d(over, 1.7, mode="wrap"))
    rear_spine = np.interp(ANGLES, ANGLES[::8], rear_centres, period=2*np.pi)
    back = [circle_row(directions, rear_centres + rear_half_width*x,
                       rear_z + rear_half_height*y) for x,y in zip(horizontal,vertical)]

    # Keep the upper bearing under the outline and against the actual pavilion.
    # The upper lip can taper near the girdle while the lower face stays broad.
    def inner_radius(z):
        return bearing.radii(section(tri, z), directions) + .012

    bearing_top = -.12
    half_height = .55 * factor
    while ((inner_radius(bearing_top) + .035 > rim).any() or
           (inner_radius(bearing_top - half_height) + .24*gauge*reinforcement > rim).any()):
        bearing_top -= .035
        if bearing_top < -1.5:
            raise ValueError(f"Insufficient clearance for the {cut} gallery")
    front = []
    for x,y in zip(horizontal,vertical):
        z = bearing_top + half_height*(y-1)
        inner = inner_radius(z)
        width = np.minimum(.90*factor, rim-inner)
        if (width <= 0).any():
            raise ValueError(f"Upper rail outside {cut} outline")
        front.append(circle_row(directions, inner + .5*(1+x)*width, z))
    return periodic_surface(front), periodic_surface(back), rear_spine, rear_z


def bearing_limits(rows, points):
    """Radial limits of the upper wire at each sample's azimuth and height."""
    heights = rows[:,0,2]
    radii = np.linalg.norm(rows[:,:,:2], axis=2)
    angles = np.arctan2(points[:,1], points[:,0])
    rays = 2*np.pi*np.arange(rows.shape[1])/rows.shape[1]
    profiles = np.array([np.interp(angles, rays, ring, period=2*np.pi) for ring in radii])
    lower = np.full(len(points), np.inf)
    upper = np.full(len(points), -np.inf)
    for k in range(len(rows)):
        other = (k+1) % len(rows)
        dz = heights[other] - heights[k]
        if abs(dz) < 1.e-5:
            continue
        t = (points[:,2]-heights[k])/dz
        inside = (t >= 0) & (t <= 1)
        edge = profiles[k] + t*(profiles[other]-profiles[k])
        lower[inside] = np.minimum(lower[inside], edge[inside])
        upper[inside] = np.maximum(upper[inside], edge[inside])
    return lower, upper


def join_bearing(post, upper):
    points, faces = post
    rows = upper[0].reshape(-1, len(RAYS[::8]), 3)
    # Test contact after rounding to the coordinate grid used in the viewer.
    offset = np.array([0., DISPLAY_Z, 0.])
    def display_grid(xyz):
        return (np.rint((xyz*DISPLAY_SCALE+offset)*512)/512-offset)/DISPLAY_SCALE
    contact_rows = display_grid(rows)
    faces_on_grid = display_grid(points)[faces]
    samples = np.vstack((faces_on_grid.reshape(-1,3), faces_on_grid.mean(axis=1)))
    samples = samples[(samples[:,2] >= contact_rows[:,:,2].min()) &
                      (samples[:,2] <= contact_rows[:,:,2].max())]
    lower, outer = bearing_limits(contact_rows, samples)
    radii = np.linalg.norm(samples[:,:2], axis=1)
    if np.count_nonzero((radii > lower) & (radii < outer)) > 3:
        return post
    # Extend only the inner flank of the post. Its tip, foot and the outer
    # saddle where the terminal link is soldered keep their original positions.
    shaft = points[:-2]
    centres = shaft.reshape(-1,24,3).mean(axis=1).repeat(24,axis=0)
    inward = -(unit(centres[:,:2])*unit(shaft[:,:2]-centres[:,:2])).sum(axis=1)
    side = np.clip((inward-.05)/.82, 0, 1)
    side = side*side*(3-2*side)
    lower, outer = bearing_limits(rows, shaft)
    z = rows[:,0,2]
    depth = np.clip((shaft[:,2]-z.min())/np.ptp(z), 0, 1)
    fade = np.minimum(1., 2.3*np.sin(np.pi*depth)**1.3)
    radii = np.linalg.norm(shaft[:,:2], axis=1)
    usable = outer > lower
    target = outer[usable] - .4*(outer[usable]-lower[usable])
    shift = np.maximum(0, radii[usable]-target)*fade[usable]*side[usable]
    shaft[usable,:2] *= (1-shift/radii[usable])[:,None]
    return post


def prong_angles(cut, axes):
    if cut == "pear":
        return [90, 146, 218, 322, 34]
    if cut == "heart":
        return [39, 141, 270]  # Shoulders of the two lobes and the lower point.
    if cut in ("princess", "asscher", "emerald", "radiant"):
        corner = np.degrees(np.arctan2(axes[1], axes[0]))
    else:
        corner = np.degrees(np.arctan2(axes[1]*.74, axes[0]*.78))
    return [corner, 180-corner, 180+corner, -corner]


def crown_height(tri, radial, distance):
    """Intersect a vertical line with the uppermost facet at the claw tip."""
    a, b, c = tri.transpose(1, 0, 2)
    edge, side = b - a, c - a
    q = distance*radial - a[:,:2]
    det = edge[:,0]*side[:,1] - edge[:,1]*side[:,0]
    valid = np.abs(det) > 1.e-12
    det = np.where(valid, det, 1)
    u = (q[:,0]*side[:,1] - q[:,1]*side[:,0])/det
    v = (edge[:,0]*q[:,1] - edge[:,1]*q[:,0])/det
    hit = valid & (u >= -1.e-7) & (v >= -1.e-7) & (u+v <= 1.0000001)
    return np.max((a[:,2] + u*edge[:,2] + v*side[:,2])[hit])


def claw(tri, angle, r, rear_spine, rear_z, gauge, reinforcement, fold=0.):
    radial = np.array([np.cos(angle), np.sin(angle)])
    tangent = np.array([-radial[1], radial[0]])
    girdle = radius(r, angle)
    root = radius(rear_spine, angle)
    wire = .58*gauge*reinforcement
    shaft = girdle + .115*gauge + .5*(wire-.27*gauge)
    weld_z = -.48
    t = np.linspace(0, 1, 22)
    ease = t*t*(3-2*t)
    stem_r = root + (shaft-root)*ease
    stem_z = rear_z + (weld_z-rear_z)*t

    # Bend toward the centre of the actual crown, finishing in one shared apex.
    # A round shank changes to a flattened, continuously tapering claw over the stone.
    reach = .91*gauge
    tip_xy = (girdle-reach)*radial
    if fold:
        direction = np.array([np.cos(angle+fold), np.sin(angle+fold)])
        tip_xy = shaft*radial - (shaft-girdle+reach)*direction
    tip_z = crown_height(tri, unit(tip_xy), np.linalg.norm(tip_xy)) + .012
    u = np.linspace(0, 1, 30)[1:]
    v = 1-u
    head_r = v**3*shaft + 3*v*v*u*shaft + 3*v*u*u*(girdle-.20*gauge) + u**3*(girdle-reach)
    head_z = v**3*weld_z + 3*v*v*u*(.48*gauge) + 3*v*u*u*(tip_z+.12*gauge) + u**3*tip_z
    path_r, path_z = np.r_[stem_r, head_r], np.r_[stem_z, head_z]
    slope = unit(np.stack((np.gradient(path_r), np.gradient(path_z)), axis=1))
    # Carry the heavier section through the shank and ease it out over the crown.
    # Keep the rounded finished head smaller than the substantial stem.
    head_wire = .36*gauge + (wire-.36*gauge)*(1-u)**2
    width = np.r_[np.full(len(t), wire), head_wire*(1-u**1.9)]
    thickness = np.r_[np.full(len(t), wire), head_wire*(1-u**1.4)*(1-.30*u)]
    sides = 24
    phi = np.arange(sides)*2*np.pi/sides
    delta = thickness[:-1,None] * np.cos(phi)
    radial_rows = path_r[:-1,None] + delta*slope[:-1,1,None]
    lateral = width[:-1,None] * np.sin(phi)
    xy = radial_rows[:,:,None]*radial + lateral[:,:,None]*tangent
    if fold:
        # Turn the claw over its attachment toward the crown. Blend the turn
        # through the round stem, keeping the foot and solder centre registered.
        azimuth = angle + fold*np.r_[ease, np.ones(len(u)-1)]
        along = np.column_stack((np.cos(azimuth), np.sin(azimuth)))[:,None,:]
        across = np.column_stack((-np.sin(azimuth), np.cos(azimuth)))[:,None,:]
        xy = shaft*radial + (radial_rows-shaft)[:,:,None]*along + lateral[:,:,None]*across
    z = path_z[:-1,None] - delta*slope[:-1,0,None]
    centers = np.r_[shaft*radial, weld_z]
    points = np.vstack((np.dstack((xy,z)).reshape(-1,3),
                        np.r_[tip_xy, tip_z], np.r_[root*radial, rear_z]))
    grid = np.arange((len(path_r)-1)*sides).reshape(-1,sides)
    b = np.roll(grid, -1, axis=1)
    wall = np.stack((grid[:-1], b[:-1], b[1:], grid[:-1], b[1:], grid[1:]), axis=-1)
    tip = np.column_stack((grid[-1], b[-1], np.full(sides,len(points)-2)))
    base = np.column_stack((b[0], grid[0], np.full(sides,len(points)-1)))
    return (points, np.vstack((wall.reshape(-1,3),tip,base))), centers, wire


def normals(v,f):
    tr = v[f]
    n = unit(np.cross(tr[:,1]-tr[:,0],tr[:,2]-tr[:,0]))
    result = np.zeros_like(v)
    for i in range(3):
        a,b = tr[:,(i+1)%3]-tr[:,i],tr[:,(i+2)%3]-tr[:,i]
        angle = np.arctan2(np.linalg.norm(np.cross(a,b),axis=1),(a*b).sum(axis=1))
        np.add.at(result, f[:,i], n*angle[:,None])
    return unit(result)


def orient(v):
    return np.column_stack((v[:,0],-v[:,2],v[:,1]))


def delta_planes(a):
    # Group by XYZ component, then low and high byte. Subtraction wraps modulo 65536.
    bits = np.ascontiguousarray(a, dtype="<u2")
    diff = np.diff(bits, axis=0, prepend=np.zeros((1,3),dtype="<u2"))
    return np.ascontiguousarray(diff.T).view("u1").reshape(3,len(a),2).transpose(0,2,1).tobytes()


def quantize(values, scale):
    integers = np.rint(values * scale)
    if np.any(integers < -32768) or np.any(integers > 32767):
        raise ValueError("Pendant outside compact coordinate range")
    return delta_planes(integers.astype("<i2"))


def encode_mounting(v, f, g):
    return b"".join([
        struct.pack("<4sIII",b"DN3Q",len(v),f.size,len(g)),
        quantize(v[:,:3],512), quantize(v[:,3:],32767), delta_planes(f),
        quantize(g[:,:3],2048), quantize(g[:,3:],32767),
    ])


def build(cut, weight):
    tri = stone(cut, weight)
    stone_xyz = tri.reshape(-1,3)
    r = outline(tri)
    axes = np.ptp(stone_xyz[:,:2],axis=0)/2
    # Rear rail just behind the culet, open at its centre.
    depth = max(-stone_xyz[:,2].min()+.18, 3.067*np.sqrt(axes.prod()/17.5))
    gauge = (np.sqrt(axes.prod()/17.5))**.30
    reinforcement = np.interp(weight, [200, 300, 400], [1., 1.18, 1.25])
    upper, rear, rear_spine, rear_z = gallery_rails(cut, tri, r, axes, depth, gauge, reinforcement)
    surface = [upper, rear]
    suspension = {}
    for degrees in prong_angles(cut, axes):
        angle = np.radians(degrees)
        fold = np.copysign(np.radians(18), np.cos(angle)) if cut == "heart" and np.sin(angle) > 0 else 0.
        post, center, wire = claw(tri, angle, r, rear_spine, rear_z, gauge, reinforcement, fold)
        surface.append(join_bearing(post, upper))
        if center[1] > 0 and abs(center[0]) > .01:
            suspension[int(np.sign(center[0]))] = (center, wire)
    for sign, (links, faces, near, pull) in zip((-1, 1), chains()):
        center, wire = suspension[sign]
        # Embed the inner surface of the terminal link into the outer flank of
        # its own claw. The following links keep the marquise's gauge and pitch.
        target = center + pull*(wire - .12*gauge)
        placed = links + target-near
        first = placed[:256]
        embedded = (np.linalg.norm(first[:,:2]-center[:2], axis=1) < wire-.035) & (abs(first[:,2]-center[2]) < .15)
        assert embedded.sum() >= 3, (cut, weight, sign, "terminal link misses its claw")
        surface.append((placed, faces))

    vertices, indices, n = [], [], 0
    for vi, fi in surface:
        v = orient(vi)*DISPLAY_SCALE
        v[:,2] += DISPLAY_Z
        vertices.append(np.column_stack((v,orient(normals(vi,fi)))))
        indices.append(fi + n)
        n += len(v)
    assert n < 65536
    v = np.vstack(vertices).astype("<f4")
    f = np.vstack(indices).astype("<u2")
    stone_normals = unit(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])).repeat(3,axis=0)
    g = orient(stone_xyz)*DISPLAY_SCALE
    g[:,2] += DISPLAY_Z
    gem = np.column_stack((g,orient(stone_normals))).astype("<f4")
    assert np.isfinite(v).all() and np.isfinite(gem).all()
    path = MODELS / f"pendant-{cut}/{weight}.bin"
    path.parent.mkdir(exist_ok=True)
    pending = path.with_suffix(".bin.tmp")
    pending.write_bytes(gzip.compress(encode_mounting(v, f, gem), compresslevel=9, mtime=0))
    pending.replace(path)
    return [round(v,4) for v in axes[::-1]*2]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--weight", type=int, nargs="+", default=WEIGHTS, choices=WEIGHTS)
    parser.add_argument("--cut", nargs="+", default=CUTS, choices=CUTS)
    args = parser.parse_args()
    dims_path = ROOT / "lib/pendant-dimensions.json"
    dims = json.loads(dims_path.read_text()) if dims_path.exists() else {}
    for weight in args.weight:
        for cut in args.cut:
            dims.setdefault(cut,{})[f"{weight/100:g}"] = build(cut,weight)
            print(cut,weight, flush=True)
        dims_path.write_text(json.dumps(dims,indent=2)+"\n")
