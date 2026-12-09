"""Build the repeatable presentation links in millimetres. Run from the site root.

The broad dimension of every stone lies on Y; the longitudinal tips lie on X.
Pair a +X fork with the next link's −X knuckle around a pin parallel to Y.
"""
import argparse
import json
import math
from pathlib import Path
import struct
import sys

import numpy as np

WIDTH = 3.0
HINGE_Z = -1.02
END_ALLOWANCE = .28
KEYS = ("round-prong", "round-bezel", "oval", "marquise", "pear", "emerald")


def read_gem(root, cut):
    data = (root / f"public/models/solitaires-v1/{cut}/100.bin").read_bytes()
    magic, vertices, indices, facets = struct.unpack_from("<4sIII", data)
    assert magic == b"DN3D"
    offset = (16 + 24 * vertices + 2 * indices + 3) & ~3
    gem = np.frombuffer(data, "<f4", offset=offset).reshape(-1, 6)
    assert len(gem) == facets
    positions = gem[:, :3].astype(float)
    if cut != "round":
        positions[:, :2] = np.column_stack((-positions[:, 1], positions[:, 0]))
    length, width, _ = np.ptp(positions, axis=0)
    positions[:, :2] -= (positions[:, :2].max(axis=0) + positions[:, :2].min(axis=0)) / 2
    # The two CAD girdle rails contain the longest silhouette.
    end = positions[np.abs(positions[:, 0]) > length / 2 - .002, 2]
    positions[:, 2] -= (end.max() + end.min()) / 2
    positions *= WIDTH / width
    return positions


def volume(xyz):
    a, b, c = xyz.reshape(-1, 3, 3).transpose(1, 0, 2)
    return abs(np.einsum("ij,ij->i", a, np.cross(b, c)).sum()) / 6


def ordered(points):
    p = np.unique(points.round(6), axis=0)
    return p[np.argsort(np.arctan2(p[:, 1], p[:, 0]))]


def outline_of(xyz):
    # The lower girdle is about half a percent of the stone width below Z=0.
    extremes = xyz[np.abs(xyz[:, 0]) > np.ptp(xyz[:, 0]) / 2 - .002]
    level = extremes[:, 2].min()
    return ordered(xyz[np.isclose(xyz[:, 2], level, atol=1e-5), :2])


def cut_mesh(xyz, contour):
    # Collapse intermediate tessellation of the narrow, polished girdle only.
    # Each original pavilion main and crown star keeps its CAD corners.
    vertices = xyz.copy()
    original = volume(vertices)
    if len(contour) > 32:
        # Anchor at the longitudinal tip, then retain alternating girdle corners.
        start = np.argmax(contour[:, 0])
        rim = np.roll(contour, -start, axis=0)[::2]
        girdle = np.abs(vertices[:, 2]) < .035
        # Repeated vertices on adjoining triangles are mapped identically.
        points = vertices[girdle, :2]
        nearest = np.argmin(((points[:, None, :] - rim[None, :, :]) ** 2).sum(axis=2), axis=1)
        vertices[girdle, :2] = rim[nearest]
    a, b, c = vertices.reshape(-1, 3, 3).transpose(1, 0, 2)
    normals = np.cross(b-a, c-a)
    areas = np.linalg.norm(normals, axis=1)
    keep = areas > 1e-7
    triangles = vertices.reshape(-1, 3, 3)[keep]
    flat = np.column_stack((triangles.reshape(-1, 3), np.repeat(normals[keep] / areas[keep, None], 3, axis=0)))
    assert abs(volume(flat[:, :3]) / original - 1) < .018
    return flat, original * .0176


def sample_outline(poly, angle):
    d = np.array([math.cos(angle), math.sin(angle)])
    def cross(a, b):
        return a[0]*b[1] - a[1]*b[0]
    for a, b in zip(poly, np.roll(poly, -1, axis=0)):
        edge = b-a
        denom = cross(d, edge)
        if abs(denom) < 1e-10:
            continue
        distance, t = cross(a, edge)/denom, cross(a, d)/denom
        if distance > 0 and -.00001 <= t <= 1.00001:
            return d*distance
    raise ValueError("unclosed girdle contour")


def shell(mount, rings):
    # A closed sweep with smooth shared normals around the stone contour.
    start = len(mount.vertices)
    count = len(rings[0])
    for ring in rings:
        mount.vertices.extend(ring)
    for i in range(len(rings)):
        j = (i + 1) % len(rings)
        for k in range(count):
            n = (k+1) % count
            a, b = start+i*count, start+j*count
            mount.triangles.extend([(a+k, a+n, b+n), (a+k, b+n, b+k)])


def stone_section(gem, guides, z):
    """Follow the actual faceted pavilion or crown at a specified bearing height."""
    tri = gem[:, :3].reshape(-1,3,3)
    intersections = []
    for i in range(3):
        a, b = tri[:,i], tri[:,(i+1)%3]
        cross = ((a[:,2] <= z) & (b[:,2] > z)) | ((b[:,2] <= z) & (a[:,2] > z))
        a, b = a[cross], b[cross]
        intersections.extend(a[:,:2] + (b[:,:2]-a[:,:2])*((z-a[:,2])/(b[:,2]-a[:,2]))[:,None])
    outline = ordered(np.asarray(intersections))
    return np.array([sample_outline(outline,math.atan2(y,x)) for x,y in guides])


def ring_section(poly, offset, z):
    # Offset along the contour normal. For convex polished edges a bevel would
    # otherwise become too narrow towards the points on pear and marquise.
    previous = poly - np.roll(poly, 1, axis=0)
    following = np.roll(poly, -1, axis=0) - poly
    def outward(d):
        return np.column_stack((d[:, 1], -d[:, 0])) / np.linalg.norm(d, axis=1)[:, None]
    a, b = outward(previous), outward(following)
    normal = (a+b) / (1+(a*b).sum(axis=1))[:, None]
    return np.column_stack((poly+normal*offset, np.full(len(poly), z)))


def annulus(mount, x, y0, y1, ro, ri):
    count = 10
    a = np.arange(count) * math.tau / count
    rings = []
    # Order the four sections from the outer surface to the inner bore.
    for y, r in [(y1,ro), (y0,ro), (y0,ri), (y1,ri)]:
        rings.append(np.column_stack([x+r*np.cos(a), np.full(count,y), HINGE_Z+r*np.sin(a)]))
    # Along the outer wall, the XZ contour tangent crossed with −Y points outward.
    shell(mount,rings)


def link_joints(mount, size, foot):
    reach = size/2 + END_ALLOWANCE
    for side, centers in [(1, (-.58, .58)), (-1, (0,))]:
        x = side * reach
        for y in centers:
            half = .17 if side > 0 else .35
            annulus(mount, x, y-half, y+half, .23, .125)
            mount.tube([(side*(size*.38),y,foot+.07),(side*(size*.46),y,HINGE_Z-.21),
                        (x-.11*side,y,HINGE_Z-.12)],[(half,.17),(half,.17),(half,.13)],axis=(0,1,0),sides=6)
    # Pin is fixed to the fork, leaving the central knuckle free.
    mount.tube([(reach,-.77,HINGE_Z),(reach,.77,HINGE_Z)],[(.085,.085)]*2,axis=(0,0,1),sides=10)
    assert .125-.085 >= .039 and .58-.17-.35 >= .059


def rounded_prong(mount, poly, angle, floor):
    p = sample_outline(poly, angle)
    radial = p / np.linalg.norm(p)
    # The post stands immediately beyond the girdle. The soft pad overlaps
    # the outer crown while the opening extends down to the seat rail.
    path = [(p*.83,floor+.055),(p*.93,-.63),(p+radial*.09,-.19),
            (p+radial*.10,.035),(p+radial*.055,.153),(p-radial*.047,.207),
            (p-radial*.106,.184)]
    mounts = [(*v,z) for v,z in path]
    widths = [.145,.151,.151,.147,.138,.100,.040]
    mount.tube(mounts,[(r,r) for r in widths],axis=(-radial[1],radial[0],0),sides=8)


def protective_tip(mount, sign, poly, floor):
    tip = sample_outline(poly, 0 if sign > 0 else math.pi)
    for side in (-1,1):
        flank = sample_outline(poly, (0 if sign > 0 else math.pi)+side*.19)
        # Two short polished arms turn over opposite flanks of the pointed crown.
        branch = [(tip*.83,floor+.055),(tip*.96,-.43),(tip+[sign*.075,0],-.01),
                  (tip+[sign*.060,0],.117),((tip+flank)*.5,.148),(flank*.98,.097)]
        r = [.135,.14,.145,.142,.112,.045]
        mount.tube([(*p,z) for p,z in branch],[(v,v) for v in r],axis=(0,1,0),sides=7)


def produce(root, out, mount_type, key):
    cut = "round" if key.startswith("round-") else key
    raw = read_gem(root, cut)
    full = outline_of(raw)
    gem, carats = cut_mesh(raw, full)
    length, width = np.ptp(raw[:, :2], axis=0)
    culet = raw[:, 2].min()
    floor = culet - .15
    assert abs(width-WIDTH) < 1e-6
    assert abs(np.min(gem[:, 2])-culet) < 1e-6
    mount = mount_type()
    mount.gems.extend(gem.tolist())
    # 24–32 sections along curved girdles, eight for the clipped emerald.
    contour = np.roll(full,-np.argmax(full[:,0]),axis=0)
    if len(contour)>32:
        contour = contour[::2]
    if key == "round-bezel":
        stations = [(.135,floor),(.205,floor+.055),(.207,.072),(.158,.164),
                    (-.037,.130),(-.048,.07),(.015,-.011),(.004,-.074),
                    (-.084,-.14),(-.098,-.21),(-.004,-.25),(-.004,floor+.038)]
    else:
        # A continuous internal bearing follows the upper break of the pavilion.
        stations = [(.065,-.264),(.113,-.207),(.102,-.083),(.027,-.041),
                    (-.028,-.050),(-.100,-.122),(-.131,-.174),(-.112,-.223)]
    rings = [ring_section(contour,r,z) for r,z in stations]
    bearing = (8,9) if key == "round-bezel" else (5,6)
    # Cut the bearing to the actual pavilion. Its lip bears 0.008 mm into
    # the faceted flank over a narrow band immediately under the girdle.
    for i in bearing:
        z = stations[i][1]
        shape = stone_section(gem,contour,z)
        rings[i] = ring_section(shape,-.008,z)
        gap = np.linalg.norm(rings[i][:,:2]-shape,axis=1)
        assert np.min(gap) >= .0079 and np.max(gap) < .021
    if key == "round-bezel":
        z = stations[4][1]
        rings[4] = ring_section(stone_section(gem,contour,z),-.018,z)
    shell(mount,rings)
    if key != "round-bezel":
        lower = [[x*.83,y*.83,floor] for x,y in contour]
        mount.tube(lower,[(.12,.125)] * len(lower),axis=(0,0,1),sides=6,closed=True)
        if cut in ("round","oval","emerald"):
            theta = .62 if cut == "emerald" else math.atan2(width,length)
            angles = [theta,-theta,math.pi-theta,math.pi+theta]
        elif cut == "marquise":
            angles = [.78, -.78,math.pi-.78,math.pi+.78]
        else:
            angles = [math.pi-.78, math.pi+.78]
        for angle in angles:
            rounded_prong(mount,contour,angle,floor)
        if cut in ("marquise","pear"):
            protective_tip(mount,1,contour,floor)
        if cut == "marquise":
            protective_tip(mount,-1,contour,floor)
    link_joints(mount,length,floor)
    metal = np.asarray(mount.vertices)
    assert culet-metal[:,2].min() >= .14, "exposed culet"
    # Verify that the lowest metal supports frame an open back around the culet.
    low = metal[metal[:,2] <= culet+.03]
    assert np.min(np.linalg.norm(low[:,:2],axis=1)) > .5
    mount.save(out/(key+".bin"))
    print(key, 'metal vertices',len(mount.vertices), 'gem triangles',len(gem)//3,
          'culet clearance',round(culet-metal[:,2].min(),3), 'ct', round(carats,5))
    return dict(width=round(width,6),length=round(length,6),pitch=round(length+2*END_ALLOWANCE,6),carats=round(carats,6))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--site-root",default=".",type=Path)
    parser.add_argument("--out",type=Path,default=Path("public/models/rivieres"))
    args = parser.parse_args()
    sys.path.insert(0,str(args.site_root/"scripts"))
    from trilogy_mount import Mount
    args.out.mkdir(parents=True,exist_ok=True)
    data = {key:produce(args.site_root,args.out,Mount,key) for key in KEYS}
    (args.site_root/"lib/riviere-link-specs.json").write_text(json.dumps(data,indent=2)+"\n")


if __name__ == "__main__":
    main()
