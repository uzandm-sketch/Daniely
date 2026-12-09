"""Fit the upper gallery of the DN3D render assets to their own pavilion facets."""
from pathlib import Path
import struct

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import ConvexHull

MODELS = Path(__file__).resolve().parents[1] / "public/models/solitaires-v1"


def lower_girdle(stone):
    levels = []
    rounded = np.round(stone[:, 2], 4)
    for z in np.unique(rounded):
        loop = np.unique(stone[rounded == z, :2], axis=0)
        if len(loop) > 2 and np.linalg.matrix_rank(loop - loop[0]) == 2:
            levels.append((z, ConvexHull(loop).volume))
    largest = max(area for _, area in levels)
    return min(z for z, area in levels if area >= largest * .997)


def horizontal_section(triangles, z):
    start = triangles.reshape(-1, 3)
    end = np.roll(triangles, -1, axis=1).reshape(-1, 3)
    crosses = (start[:, 2] > z) != (end[:, 2] > z)
    a, b = start[crosses], end[crosses]
    t = (z - a[:, 2]) / (b[:, 2] - a[:, 2])
    return (a[:, :2] + t[:, None] * (b[:, :2] - a[:, :2])).reshape(-1, 2, 2)


def radii(segments, directions):
    a, b = segments.transpose(1, 0, 2)
    edge = b - a
    cross = lambda x, y: x[..., 0]*y[..., 1] - x[..., 1]*y[..., 0]
    denom = cross(directions[:, None], edge)
    safe = np.where(abs(denom) > 1.e-10, denom, np.nan)
    t = cross(a, directions[:, None]) / safe
    r = cross(a, edge) / safe
    result = np.max(np.where((t >= -1.e-7) & (t <= 1+1.e-7), r, 0), axis=1)
    if np.min(result) <= 0:
        raise ValueError("Incomplete pavilion section")
    return result


def gallery(stone):
    # Work in axial sections of the actual stone, including its cleft or clipped
    # corners. Use every facet tier within the bearing so step cuts retain their steps.
    z0 = lower_girdle(stone)
    top, bottom = z0 - .065, z0 - .865
    depths = [.00, .045, .17, .34, .50, .65, .80]
    heights = np.unique([*(top - np.array(depths)),
                         *stone[(stone[:, 2] < top) & (stone[:, 2] > bottom), 2]])
    levels = sorted(set(np.round([bottom, top, *heights], 7)), reverse=True)
    triangles = stone.reshape(-1, 3, 3)
    sections = [horizontal_section(triangles, z) for z in levels]
    # Intersect just off a horizontal facet when a tier has a horizontal shelf.
    inset = 1.e-5
    params = [np.arange(160) * 2*np.pi/160]
    for s in sections:
        params.append(np.arctan2(s[..., 1], s[..., 0]).ravel() % (2*np.pi))
    angles = np.unique(np.round(np.concatenate(params), 6))
    angles = angles[np.r_[True, np.diff(angles) > 2.e-5]]
    if len(angles)>1 and angles[0]+2*np.pi-angles[-1] < 2.e-5:
        angles = angles[:-1]
    rays = np.c_[np.cos(angles), np.sin(angles)]
    inner = []
    for z in levels:
        section = horizontal_section(triangles, z + inset)
        r = radii(section, rays)
        # The upper bevel beds on the pavilion. Open the lower inside wall.
        r += np.interp(top-z, [0,.045,.17,.34,.50,.65,.80],
                       [.025,.002,.004,.014,.042,.080,.11])
        inner.append(r)
    edge = inner[0]
    # Keep the rim just inside the girdle silhouette where seen from above.
    outline = radii(horizontal_section(triangles, z0+.001), rays)
    outer = np.maximum(edge+.04, np.minimum(outline+.035, edge+.15))
    def ring(r, z):
        return np.c_[r[:, None]*rays, np.full(len(rays), z)]
    rows = [ring(edge, top), ring(outer-.018, top-.015),
            ring(outer, top-.050), ring(outer-.012, top-.20),
            ring(outer-.075, top-.48), ring(outer-.14, bottom+.04),
            ring(outer-.165, bottom)]
    # Keep a floor to the rail on shallow step facets and at a heart's cleft.
    for z,r in reversed(list(zip(levels[1:], inner[1:]))):
        rows.append(ring(r, z))
    v = np.concatenate(rows)
    n, m = len(rays), len(rows)
    faces = []
    for j in range(m):
        a = np.arange(n)+j*n
        b = np.roll(a,-1)
        c = a%n+((j+1)%m)*n
        d = np.roll(c,-1)
        faces.extend([np.stack([a,c,d],axis=1),np.stack([a,d,b],axis=1)])
    f = np.vstack(faces)
    # Angle-weighted normals are independent of the angular sampling density.
    tris = v[f]
    normal = np.cross(tris[:,1]-tris[:,0],tris[:,2]-tris[:,0])
    normal /= np.maximum(np.linalg.norm(normal,axis=1)[:,None], 1.e-14)
    normals = np.zeros_like(v)
    for i in range(3):
        a,b = tris[:,(i+1)%3]-tris[:,i], tris[:,(i+2)%3]-tris[:,i]
        angle = np.arctan2(np.linalg.norm(np.cross(a,b),axis=1), (a*b).sum(axis=1))
        np.add.at(normals, f[:,i], normal*angle[:,None])
    normals /= np.maximum(np.linalg.norm(normals,axis=1)[:,None], 1.e-14)
    return np.c_[v,normals], f


def clear_culet(vertices, faces, groups, rail, gem):
    # The roots of converging claws can enter the point even with a clear finger
    # bridge. Relieve just these roots, measuring the surface on the culet axis.
    z = gem[:,2].min()
    xy = gem[gem[:,2] < z+.00001,:2].mean(0)
    shank = groups[vertices[:,2].argmin()]
    claw = (groups != shank) & (groups != rail)
    tri = vertices[faces[claw[faces[:,0]]],:3].astype(float)
    a, b, c = tri.transpose(1,0,2)
    ab, ac, q = b-a, c-a, xy-a[:,:2]
    det = ab[:,0]*ac[:,1]-ab[:,1]*ac[:,0]
    valid = abs(det)>1.e-10
    safe = np.where(valid,det,1)
    u = (q[:,0]*ac[:,1]-q[:,1]*ac[:,0])/safe
    v = (ab[:,0]*q[:,1]-ab[:,1]*q[:,0])/safe
    hit = valid & (u>=-1.e-7) & (v>=-1.e-7) & (u+v<=1.0000001)
    if not hit.any(): return vertices
    drop = (a[:,2]+u*ab[:,2]+v*ac[:,2])[hit].max() + .17 - z
    if drop < .0001: return vertices
    result = vertices.copy()
    offset = vertices[claw,:2]-xy
    radius = np.linalg.norm(offset,axis=1)
    t = np.clip((radius-.78)/1.05,0,1)
    result[claw,2] -= drop*(1-t*t*(3-2*t))
    gradient = (drop*6*t*(1-t)/1.05/np.maximum(radius,1.e-8))[:,None]*offset
    normal = vertices[claw,3:].copy()
    normal[:,:2] -= gradient*normal[:,2,None]
    result[claw,3:] = normal/np.maximum(np.linalg.norm(normal,axis=1)[:,None],1.e-8)
    return result


def fit(path):
    data = path.read_bytes()
    magic, nv, ni, ng = struct.unpack_from('<4sIII', data)
    assert magic == b'DN3D'
    v = np.frombuffer(data, '<f4', nv*6, 16).reshape(-1,6)
    offset = 16+24*nv
    f = np.frombuffer(data, '<u2', ni, offset).reshape(-1,3)
    gem_data = data[(offset+2*ni+3)//4*4:]
    gem = np.frombuffer(gem_data, '<f4').reshape(-1,6)[:,:3].astype(float)
    edges = (f.ravel(), np.roll(f,1,axis=1).ravel())
    _, group = connected_components(coo_matrix((np.ones(f.size),edges), shape=(nv,nv)), directed=False)
    components = [k for k in np.unique(group)
                  if v[group==k,2].min()>5
                  and (v[group==k,:2].min(0)<.68*gem[:,:2].min(0)).all()
                  and (v[group==k,:2].max(0)>.68*gem[:,:2].max(0)).all()]
    if len(components)!=1: raise ValueError(f"{path}: ambiguous gallery component")
    v = clear_culet(v, f, group, components[0], gem)
    keep = group!=components[0]
    ids = np.cumsum(keep)-1
    seat, faces = gallery(gem)
    vertices = np.vstack((v[keep],seat)).astype('<f4')
    if len(vertices)>65535: raise ValueError(f"{path}: exceeds DN3D index range")
    indices = np.vstack((ids[f[keep[f[:,0]]]], faces+keep.sum())).astype('<u2')
    header = struct.pack('<4sIII', magic, len(vertices), indices.size, ng)
    metal = header+vertices.tobytes()+indices.tobytes()
    result = metal + bytes(-len(metal)%4) + gem_data
    if data != result:
        path.write_bytes(result)


if __name__ == '__main__':
    for model in sorted(MODELS.glob('*/*.bin')):
        fit(model)
