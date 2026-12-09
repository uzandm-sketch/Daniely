"""Build the n° 10 presentation meshes from each fitted mounting in millimetres."""
from pathlib import Path
from importlib import import_module
import json
import struct

import numpy as np

from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

seats = import_module("fit-gallery-seats")
crown_height = import_module("build-solitaire-assets").crown_height
MODELS = Path(__file__).resolve().parents[1] / "public/models/solitaires-v1/heart"


def outline():
    # Right-hand girdle from cleft to tip. Horizontal tangents meet at the
    # lobe summit, vertical tangents at the shoulder. Reflect for the other half.
    segments = [
        [(0, .31710), (.06169, .44431), (.14063, .50), (.24250, .50)],
        [(.24250, .50), (.40417, .50), (.50, .35084), (.50, .17264)],
        [(.50, .17264), (.50, -.04462), (.37828, -.15810), (.31, -.25209)],
        [(.31, -.25209), (.20333, -.38816), (.06447, -.47875), (0, -.50)],
    ]
    t = np.linspace(0, 1, 12, endpoint=False)[:, None]
    right = []
    for a, b, c, d in np.asarray(segments):
        right.extend((1-t)**3*a + 3*(1-t)**2*t*b + 3*(1-t)*t**2*c + t**3*d)
    # Counter-clockwise viewed from above, beginning at the point.
    right = np.array([*right, (0, -.50)])
    return np.vstack((right[::-1], right[1:-1]*[-1, 1]))


def heart_facets(previous):
    xyz = previous[:, :3].astype(float)
    lo, hi = xyz.min(axis=0), xyz.max(axis=0)
    extent = hi[:2] - lo[:2]
    centre = (lo[:2] + hi[:2]) / 2
    girdle = xyz[xyz[:, 0] == hi[0], 2]
    bottom, top = girdle.min(), girdle.max()
    # The approved middle portrait measures 400 × 346 pixels. Keep that
    # outline and the mounting depth, then match the original stone volume.
    width = np.sqrt(extent.prod() / .865)
    edge = outline() * [width, width * .865]
    full = len(edge)
    faces = []

    def ring(fraction, height, step=1):
        xy = centre + fraction*edge[::step]
        return np.column_stack((xy, np.broadcast_to(height, len(xy))))

    def join(lower, upper):
        # A detailed girdle joins broader crown/pavilion facets. Do not
        # propagate the fine edge tessellation into the pattern of the table.
        n, m = len(lower), len(upper)
        i = j = 0
        while i < n or j < m:
            if (i+1)*m <= (j+1)*n:
                faces.append([lower[i % n], lower[(i+1) % n], upper[j % m]])
                i += 1
            else:
                faces.append([lower[i % n], upper[(j+1) % m], upper[j % m]])
                j += 1

    z = .5*(bottom+top)
    depth, rise = z-lo[2], hi[2]-z
    # The original broad pavilion and crown levels set the stone's depth.
    alternating = np.tile([1, -1], full//12) * extent.min() * .020
    tiers = [ring(.045, lo[2], 6), ring(.44, z-.65*depth+alternating, 6),
             ring(.78, z-.26*depth-alternating, 6), ring(1, bottom),
             ring(1, top), ring(.77, z+.52*rise+alternating, 6),
             ring(.56, hi[2], 6)]
    for a, b in zip(tiers, tiers[1:]):
        join(a, b)
    for i in range(len(tiers[0])):
        j = (i+1) % len(tiers[0])
        faces.extend([[np.r_[centre, lo[2]], tiers[0][j], tiers[0][i]],
                      [np.r_[centre, hi[2]], tiers[-1][i], tiers[-1][j]]])
    points = np.asarray(faces)
    def volume(triangles):
        a, b, c = (triangles - [*centre, z]).transpose(1, 0, 2)
        return abs(np.einsum('ij,ij->', a, np.cross(b, c))) / 6

    scale = np.sqrt(volume(xyz.reshape(-1, 3, 3)) / volume(points))
    points[:, :, :2] = centre + (points[:, :, :2] - centre) * scale
    normal = np.cross(points[:, 1]-points[:, 0], points[:, 2]-points[:, 0])
    normal /= np.linalg.norm(normal, axis=1)[:, None]
    return np.concatenate((points, np.repeat(normal[:, None, :], 3, axis=1)), axis=2).astype('<f4').reshape(-1, 6)


def dress_claws(vertices, faces, old_gem, new_gem):
    # Keep each workshop shank and claw root. Place the three existing tips
    # against the crown at the same landmarks as the B portrait.
    lo, hi = new_gem.min(axis=0), new_gem.max(axis=0)
    centre = (hi[:2] + lo[:2]) / 2
    girdle = seats.lower_girdle(old_gem)
    edges = (faces.ravel(), np.roll(faces, 1, axis=1).ravel())
    _, groups = connected_components(
        coo_matrix((np.ones(faces.size), edges), shape=(len(vertices),) * 2), directed=False)
    result = vertices.copy()
    claws = 0
    for group in np.unique(groups):
        members = groups == group
        points = vertices[members, :3]
        crown = points[points[:, 2] > girdle + .16]
        if not len(crown):
            continue
        tip = crown[np.linalg.norm(crown[:, :2] - centre, axis=1).argmin()]
        sign = np.sign(tip[0] - centre[0])
        landmark = (sign * .347, .305) if tip[1] > centre[1] else (0., -.387)
        xy = centre + np.array(landmark) * (hi - lo)[:2]
        delta = np.r_[xy, crown_height(new_gem.reshape(-1, 3, 3), xy) + .001] - tip
        low = points[:, 2].min()
        span = girdle - low - .25
        t = np.clip((points[:, 2] - low) / span, 0, 1)
        result[members, :3] += (t*t*(3-2*t))[:, None] * delta
        # Inverse-transpose of the smooth axial deformation preserves the polish.
        gradient = 6 * t * (1-t) / span
        normals = vertices[members, 3:].copy()
        normals[:, 2] -= gradient * (normals @ delta) / (1 + gradient * delta[2])
        result[members, 3:] = normals / np.maximum(np.linalg.norm(normals, axis=1)[:,None], 1.e-12)
        claws += 1
    assert claws == 3
    return result


def build(source, dest):
    data = source.read_bytes()
    magic, nv, ni, ng = struct.unpack_from('<4sIII', data)
    offset = (16+24*nv+2*ni+3)//4*4
    gem = np.frombuffer(data, '<f4', ng*6, offset).reshape(-1, 6)
    heart = heart_facets(gem)
    assert np.isfinite(heart).all()
    header = struct.pack('<4sIII', magic, nv, ni, len(heart))
    vertices = np.frombuffer(data, '<f4', nv*6, 16).reshape(-1, 6)
    indices = np.frombuffer(data, '<u2', ni, 16+24*nv).reshape(-1, 3)
    mounted = dress_claws(vertices, indices, gem[:, :3], heart[:, :3])
    dest.write_bytes(header + mounted.tobytes() + data[16+24*nv:offset] + heart.tobytes())
    seats.fit(dest)
    width, length = np.ptp(heart[:, :2], axis=0)
    return dict(widthMm=round(float(width), 2), lengthMm=round(float(length), 2))


if __name__ == "__main__":
    dest = MODELS / "balanced"
    dest.mkdir(exist_ok=True)
    dimensions = {f"{int(src.stem)/100:g}": build(src, dest / src.name)
                  for src in sorted(MODELS.glob("*.bin"))}
    (Path(__file__).resolve().parents[1] / "lib/heart-b-dimensions.json").write_text(
        json.dumps(dimensions, indent=2) + "\n")
