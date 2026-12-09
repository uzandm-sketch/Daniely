"""Stone settings and Forza chain geometry shared by the fancy-cut halo range."""
from dataclasses import dataclass
from functools import lru_cache
from importlib import import_module
from pathlib import Path
from math import pi
import gzip
import struct

import numpy as np
from scipy.spatial import ConvexHull, Delaunay

SITE = Path(__file__).resolve().parents[1]
cad = import_module("build-pendant-models")
TAU = 2 * np.pi

def decode(file):
    raw = file.read_bytes()
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    magic, nv, ni, ng = struct.unpack_from('<4sIII', raw)
    if magic == b'DN3D':
        vo = 16+nv*24
        go = (vo+ni*2+3) // 4 * 4
        assert go+ng*24 == len(raw)
        return (np.frombuffer(raw,'<f4',nv*6,16).reshape(-1,6),
                np.frombuffer(raw,'<u2',ni,vo).reshape(-1,3),
                np.frombuffer(raw,'<f4',ng*6,go).reshape(-1,6))
    assert magic == b'DN3Q'
    off = 16

    def cols(n, scale, signed=True):
        nonlocal off
        block = np.frombuffer(raw, dtype=np.uint8, count=n * 6, offset=off).reshape(3, 2, n).astype(np.uint16)
        off += n * 6
        data = np.cumsum(block[:, 0] + (block[:, 1] << 8), axis=1, dtype=np.uint16).T.copy()
        return data.view(np.int16) / scale if signed else data
    v = np.column_stack([cols(nv, 512), cols(nv, 32767)])
    f = cols(ni // 3, 1, False)
    g = np.column_stack([cols(ng, 2048), cols(ng, 32767)])
    assert off == len(raw)
    return (v, f, g)


@lru_cache
def round_components():
    v, f, g = decode(SITE / 'public/models/pendant-round-halo/tight/100-forza-v2.bin')
    labels = cad.components(v, f)
    out = []
    for i in np.unique(labels):
        vi, fi = cad.part(v, f, labels == i)
        out.append((vi, fi))
    return (out, g)


WEIGHTS = (100, 150, 200, 300, 400)


def open_tube(rows):
    rows = np.array(rows)
    sides = rows.shape[1]
    grid = np.arange(len(rows)*sides).reshape(-1, sides)
    nxt = np.roll(grid, -1, axis=1)
    sides_f = np.stack((grid[:-1], nxt[:-1], nxt[1:], grid[:-1], nxt[1:], grid[1:]), axis=-1).reshape(-1,3)
    return rows.reshape(-1, 3), sides_f


def close_tube(rows, bottom, top):
    vertices, faces = open_tube(rows)
    n = len(rows[0])
    base = np.arange(n)
    last = len(vertices) - n + base
    caps = np.vstack((
        np.column_stack((np.full(n,len(vertices)), np.roll(base,-1), base)),
        np.column_stack((last, np.roll(last,-1), np.full(n,len(vertices)+1))),
    ))
    return np.vstack((vertices, bottom, top)), np.vstack((faces, caps))


def surface_dist(points, planes):
    return np.einsum('ik,jk->ij',points,planes[:,:3]) + planes[:,3]


def capsule(start, end, rad, tiprad=None):
    # Round axial section with hemispherical ends and mildly tapering cylindrical shaft.
    s = np.asarray(start)
    e = np.asarray(end)
    d = cad.unit(e - s)
    u = cad.unit(np.cross(d, [1, 0, 0] if abs(d[0]) < 0.85 else [0, 1, 0]))
    v = np.cross(d, u)
    tiprad = tiprad or rad
    theta = np.arange(18) * TAU / 18
    circle = np.cos(theta)[:, None] * u + np.sin(theta)[:, None] * v
    rows = []
    for a in np.linspace(-pi / 2, 0, 6):
        rows.append(s + np.sin(a) * rad * d + max(0.002, np.cos(a)) * rad * circle)
    for a in np.linspace(0, pi / 2, 6):
        rows.append(e + np.sin(a) * tiprad * d + max(0.002, np.cos(a)) * tiprad * circle)
    verts = np.array(rows)
    grid = np.arange(verts.size // 3).reshape(verts.shape[:2])
    nxt = np.roll(grid, -1, axis=1)
    faces = np.stack((grid[:-1], nxt[:-1], nxt[1:], grid[:-1], nxt[1:], grid[1:]), axis=-1).reshape(-1, 3)
    return (verts.reshape(-1, 3), faces)


def source_chain(sign):
    items, g = round_components()
    scl = np.ptp(g[:330, 0]) / 6.5
    group = [(v, f) for v, f in items if len(v) == 360 and v[:, 0].mean() * sign > 0]
    group.sort(key=lambda pair: sign * pair[0][:, 0].mean())
    links = []
    for v, f in group:
        xyz = np.column_stack((v[:, 0], v[:, 2], -v[:, 1])) / scl
        links.append((xyz, f))
    return links


def round_head_normals(rows, source_xyz, source_normals):
    # Interpolate the round's artist-finished vertex normals on its cast dome.
    # Computing normals from the sampled contour rings would reproduce the
    # source triangulation's height ridges instead of its polished shading.
    source_xy = source_xyz[:,:2]
    triangulation = Delaunay(source_xy)
    targets = rows[:,:,:2].reshape(-1,2)
    simplex = triangulation.find_simplex(targets)
    valid = simplex >= 0
    ids = simplex[valid]
    transform = triangulation.transform[ids]
    bary = np.einsum('nij,nj->ni', transform[:,:2], targets[valid]-transform[:,2])
    weights = np.column_stack((bary,1-bary.sum(axis=1)))
    field = np.zeros((len(targets),3))
    field[valid] = np.einsum('ni,nij->nj', weights, source_normals[triangulation.simplices[ids]])
    sections = rows.reshape(-1,3)
    # The nearly vertical stem is not a single-valued XY height field. Use
    # the rounded lateral section below the shoulder and blend into the dome.
    center = rows[2,:,:2].mean(0)
    shaft = cad.unit(np.column_stack((targets-center,np.zeros(len(targets)))))
    mix = np.clip((sections[:,2]-.17)/.1,0,1)
    mix *= valid
    field = cad.unit(field*mix[:,None] + shaft*(1-mix[:,None]))
    assert np.min(field[sections[:,2]>.40,2])>.60
    return field.reshape(rows.shape)


@lru_cache
def round_halo_prongs(style, weight):
    """Sample the two shared heads at a free junction of the original round halo.

    The cast heads and the seat plate form one welded component in the source.
    Take horizontal sections above the plate to recover both contours in the
    junction's own frame. Avoid junctions occupied by a central claw.
    """
    filename = '100-forza-v2.bin' if (style, weight) == ('tight', 100) else f'{weight}.bin'
    v, faces, gems = decode(SITE/'public/models/pendant-round-halo'/style/filename)
    diameter = {100:6.50, 150:7.40, 200:8.20, 300:9.35, 400:10.30}[weight]
    scale = np.ptp(gems[:330, 0])/diameter
    def physical(points):
        return np.column_stack((points[:,0], points[:,2], -points[:,1])) / scale
    stones = physical(gems).reshape(-1,330,3)
    gems_xy = (stones[:,:,:2].max(1)+stones[:,:,:2].min(1))/2
    centre = gems_xy[0]
    centres = gems_xy[1:]-centre
    radii = np.linalg.norm(stones[1,:,:2]-gems_xy[1],axis=1)
    girdle = np.median(stones[1,radii>.99*radii.max(),2])
    pts = physical(v)
    pts[:,:2] -= centre
    pts[:,2] -= girdle
    order = np.argsort(np.arctan2(centres[:,1],centres[:,0]))
    centres = centres[order]
    bisectors = cad.unit(centres+np.roll(centres,-1,axis=0))
    n = bisectors[np.argmax(bisectors[:,0])]
    tangent = np.array([-n[1],n[0]])
    path_radius = np.median(np.linalg.norm(centres,axis=1))
    local = np.column_stack((pts[:,:2]@n-path_radius,pts[:,:2]@tangent,pts[:,2]))
    directions = np.column_stack((np.cos(np.arange(18)*TAU/18),np.sin(np.arange(18)*TAU/18)))
    source_normals = np.column_stack((v[:,3],v[:,5],-v[:,4]))
    local_normals = np.column_stack((source_normals[:,:2]@n,source_normals[:,:2]@tangent,source_normals[:,2]))
    result = []
    for sign in (-1,1):
        nominal = np.array([sign*.44,0.])
        near = (np.abs(local[:,0]-nominal[0])<.295)&(np.abs(local[:,1])<.295)
        peak = local[near,2].max()
        assert .42 < peak < .52, (style,weight,sign,'round halo tip',peak)
        # The foot disappears into the plate below the first clean section.
        # The surface from the shoulder to the round tip is sampled directly.
        heights = [-.080, 0, .115, .215, .29, .34, .38, .415, peak-.016, peak-.006]
        sections=[]
        for z in heights:
            lines = cad.section(local[faces],z)
            mask = (np.abs(lines.mean(1)[:,0]-nominal[0])<.303)&(np.abs(lines.mean(1)[:,1])<.303)
            edge = lines[mask]
            assert len(edge)>2,(style,weight,sign,z)
            xy = edge.reshape(-1,2)
            mid = (xy.min(0)+xy.max(0))/2
            radii = cad.bearing.radii(edge-mid,directions)
            sections.append(mid+radii[:,None]*directions)
        zgrid = np.array([-.215,*heights,peak])
        # Close the cap at one point within the penultimate section. On a very
        # coarse cast the single highest sampled vertex may lie outside the
        # preceding section and would fold the last triangles back on themselves.
        tip_xy = sections[-1].mean(0)
        top = np.broadcast_to(tip_xy,(18,2))
        row_xy = np.array([sections[0],*sections,top])
        rows = np.concatenate((row_xy,np.broadcast_to(zgrid[:,None,None],(12,18,1))),axis=2)
        assert rows.shape == (12,18,3)
        cap = near & (local[:,2]>.03) & (local_normals[:,2]>0)
        result.append((rows,round_head_normals(rows,local[cap],local_normals[cap])))
    return result


def place_halo_grain(reference, joint, normal, tangent, girdle_z):
    profile, polished_normals = reference
    rows = np.empty_like(profile)
    rows[:,:,:2] = joint + profile[:,:,0,None]*normal + profile[:,:,1,None]*tangent
    rows[:,:,2] = girdle_z + profile[:,:,2]
    directions = polished_normals.reshape(-1,3)
    normals = np.column_stack((directions[:,0,None]*normal + directions[:,1,None]*tangent,
                               directions[:,2]))
    return open_tube(rows), normals


@dataclass(frozen=True)
class RoundFrame:
    upperHeight: float
    upperTop: float
    upperOuter: float
    rearHeight: float
    rearWidth: float
    rearOffset: float
    postDepth: float
    postWidth: float
    postOffset: float
    clawDiameter: float
    clawInset: float
    clawHeightFraction: float


def round_frame(style, weight):
    """Millimetre sections of the corresponding published round casting.

    UpperTop is relative to the melee mid-girdle. Offsets are relative to the
    locus of melee centres. Claw inset is measured at its stone's girdle.
    The two rings were sectioned in radial planes every 5 degrees between
    posts. Post sizes are medians of horizontal mid-gallery sections of the
    eight load-bearing uprights. Cylinders were sectioned at crown +0.24 mm.
    """
    # Order in each row is the calibre order used by the catalogue.
    samples = {
        'tight': [
          (.916,-.117,.705,.696,.737,.336,.725,.812,.352,.672,.057,.710),
          (.916,-.117,.706,.696,.738,.336,.725,.813,.351,.672,.054,.713),
          (.918,-.117,.705,.697,.740,.335,.725,.812,.363,.671,.049,.715),
          (.915,-.117,.705,.697,.738,.335,.726,.814,.363,.672,.046,.715),
          (.917,-.117,.705,.696,.738,.336,.725,.813,.363,.672,.042,.716)],
        'open': [
          (.916,-.118,.706,.696,.739,.336,.726,.812,.352,.670,.059,.719),
          (.915,-.118,.706,.696,.739,.335,.725,.814,.353,.672,.054,.712),
          (.918,-.117,.705,.696,.736,.336,.725,.812,.365,.671,.051,.712),
          (.917,-.117,.706,.696,.738,.336,.726,.813,.362,.672,.046,.713),
          (.918,-.117,.705,.696,.739,.336,.724,.813,.364,.673,.042,.717)]}
    return RoundFrame(*samples[style][WEIGHTS.index(weight)])


def frame_post(center, normal, bottom, top, frame):
    """The through posts have broad outward faces and filleted vertical edges."""
    tangent=np.array([-normal[1],normal[0]])
    # Keep the original 12-by-18 vertex layout for the delivery codec.
    cross=[]
    r=.115
    w,h=frame.postDepth,frame.postWidth
    for i,(cx,cy,start) in enumerate(((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),
                                      (-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270))):
        for phi in np.deg2rad(np.linspace(start,start+90,(5,4,5,4)[i])):
            cross.append((cx+r*np.cos(phi),cy+r*np.sin(phi)))
    cross=np.asarray(cross)
    xy=center+cross[:,0,None]*normal+cross[:,1,None]*tangent
    return open_tube([np.column_stack((xy,np.full(len(xy),z))) for z in np.linspace(bottom,top,12)])


def round_central_claw(tri, edge, normal, rear_z, frame):
    """A straight, domed #249 cylinder with a seat cut into its inner wall.

    Clip each transverse row against the actual pavilion and crown at that
    height. The contact follows the local facet planes at the tip, including
    the two sides of pointed and clipped cuts. The unused heart cleft is
    excluded from the local convexity test by the lateral contact location.
    """
    tangent=np.array([-normal[1],normal[0]])
    r=frame.clawDiameter/2
    axis=edge-frame.clawInset*normal
    levels=np.unique(tri[:,:,2].round(4))
    # The girdle was oriented with its bottom at zero. Detect the upper rim,
    # independently of possible intermediate vertices on long stepped girdles.
    girdle_bottom=0.
    test_radii=[]
    for height in levels[(levels>=-.0002)&(levels<.5)]:
        segments=cad.section(tri,float(height)+.0003)
        if len(segments):
            test_radii.append((height,cad.bearing.radii(segments,np.atleast_2d(cad.unit(edge)))[0]))
    radius_at_edge=np.linalg.norm(edge)
    upper=max((h for h,gr in test_radii if gr>=radius_at_edge-.012),default=.05)
    girdle_mid=(upper+girdle_bottom)/2
    apex=girdle_mid+frame.clawHeightFraction*(tri[:,:,2].max()-girdle_mid)
    cap_h=.57*r
    shoulder=apex-cap_h
    assert shoulder>upper+.038,(shoulder,upper,edge)
    # Relief below the girdle, a land around the girdle, then the overhanging
    # cylinder holding the crown. Rows bracket both girdle edges closely.
    body=np.r_[np.linspace(rear_z,-.23,16,endpoint=False),
               np.linspace(-.23,0.,7,endpoint=False),
               np.linspace(0.,upper,6,endpoint=False),
               np.linspace(upper,shoulder,13,endpoint=False)]
    body=np.maximum.accumulate(body)
    phi=np.arange(32)*TAU/32
    spokes=np.cos(phi)[:,None]*normal+np.sin(phi)[:,None]*tangent
    rows=[np.column_stack((axis+r*spokes,np.full(32,z))) for z in body]
    for theta in np.linspace(0,np.pi/2,12,endpoint=False)[:11]:
        rows.append(np.column_stack((axis+r*np.cos(theta)*spokes,np.full(32,shoulder+cap_h*np.sin(theta)))))
    assert len(rows)==53
    verts, faces = close_tube(rows,np.r_[axis,rear_z],np.r_[axis,apex])
    hull=ConvexHull(np.unique(tri.reshape(-1,3),axis=0))
    planes=np.unique(hull.equations.round(7),axis=0)
    distance=surface_dist(verts,planes)
    inside=distance.max(axis=1)<.001
    # Move only the stone-facing material to its contact surface horizontally,
    # without collapsing the crown to a point or printing a tube through stone.
    approach=planes[:,:2]@normal
    forward=approach>1.e-6
    displacement=np.min((.001-distance[:,forward])/approach[forward],axis=1)
    verts[inside,:2]+=np.maximum(displacement[inside],0)[:,None]*normal
    assert np.isfinite(verts).all()
    contact=surface_dist(verts,planes).max(axis=1)
    land=(verts[:,2]>=-.02)&(verts[:,2]<=upper+.025)
    crown_contact=(verts[:,2] >= upper+.028)&(verts[:,2] < shoulder+.05)
    assert (contact > -.0015).all() and contact[land].min() < .003
    assert contact[crown_contact].min()<.007,('missing crown contact',edge,contact[crown_contact].min())
    return (verts,faces),np.r_[axis,rear_z]
