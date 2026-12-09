"""Preview the revised prong shank of Daniely's round 4 ct reference, before publishing.

Usage: python refine_round_four.py input.ogv output.ogv
The approved 4 ct reference is a gzip-wrapped DN3D mesh in millimetres.
"""
import argparse
import gzip
import hashlib
import struct
from pathlib import Path

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components


def smoothstep(t):
    t = np.clip(t, 0., 1.)
    return t * t * (3. - 2. * t)


def section(triangles, height):
    crosses = (triangles[:, :, 2].min(1) < height) & (triangles[:, :, 2].max(1) >= height)
    tri = triangles[crosses]
    crossings = []
    for k in range(3):
        p, q = tri[:, k], tri[:, (k+1)%3]
        m = (p[:, 2] < height) != (q[:, 2] < height)
        p, q = p[m], q[m]
        crossings.append(p + (q-p) * ((height-p[:, 2])/(q[:, 2]-p[:, 2]))[:, None])
    return np.concatenate(crossings)


def refit(metal, faces):
    p = metal[:, :3].astype(np.float64)
    _, vertex = np.unique((p*20000).round().astype(np.int32), axis=0, return_inverse=True)
    welded = vertex[faces]
    source = welded[:, [0, 1, 2]].ravel()
    dest = welded[:, [1, 2, 0]].ravel()
    graph = coo_matrix((np.ones(len(source), dtype=np.uint8), (source, dest)))
    n, labels = connected_components(graph, directed=False)
    labels = labels[vertex]
    out = metal.copy()
    stems = 0
    for component in range(n):
        ids = np.flatnonzero(labels == component)
        low, high = p[ids].min(0), p[ids].max(0)
        # Only the four free-standing stems cross all these levels. The band and
        # the continuous gallery rail keep their original vertices and normals.
        if not (8.5 < low[2] < 8.9 and 17.0 < high[2] < 17.2):
            continue
        stems += 1
        signs = np.sign(p[ids, :2].mean(0))
        radial = signs / np.linalg.norm(signs)
        tangent = np.array([-radial[1], radial[0]])
        tri = p[faces[labels[faces[:, 0]] == component]]
        sample_z = np.linspace(8.86, 15.59, 115)
        centres, widths = [], []
        for height in sample_z:
            cut = section(tri, height)[:, :2]
            rs, ts = cut @ radial, cut @ tangent
            centres.append((rs.min()+rs.max())/2)
            widths.append(np.ptp(ts))
        centre = PchipInterpolator(sample_z, centres)
        original_width = PchipInterpolator(sample_z, widths)
        design = PchipInterpolator(
            [8.85, 9.60, 10.25, 11.25, 12.25, 13.25, 14.25, 15.00, 15.60],
            [1.35, 1.34, 1.325, 1.30, 1.265, 1.226, 1.182, 1.135, 1.080]
        )
        radial_gain = PchipInterpolator(
            [8.86, 9.15, 9.75, 10.4, 11.8, 13.0, 14.25, 15.60],
            [1., 1., .82, .82, .86, .94, 1., 1.]
        )
        # Lock the entire under-seat and tip structure at and above 15.55 mm.
        # Smooth ramps leave the join to the band and the original tip tangent.
        def gain(z):
            ramp = smoothstep((z-9.08)/.56) * smoothstep((15.55-z)/.55)
            return 1.+ramp*(design(z)/original_width(z)-1.)
        src = ids[(p[ids, 2] > 9.08) & (p[ids, 2] < 15.55)]
        xy, z = p[src, :2], p[src, 2]
        r, t = xy @ radial, xy @ tangent
        mid = centre(z)
        sr, st = radial_gain(z), gain(z)
        out[src, :2] = (mid+sr*(r-mid))[:, None]*radial + (t*st)[:, None]*tangent
        # Inverse-transpose of the local refinement map. The original polished
        # surface normals survive instead of acquiring triangle-boundary lines.
        n0 = metal[src, 3:6].astype(np.float64)
        nr, nt = (n0[:, :2] @ radial)/sr, (n0[:, :2] @ tangent)/st
        dr = (1-sr)*centre.derivative()(z) + (r-mid)*radial_gain.derivative()(z)
        dt = t*(gain(z+.0001)-gain(z-.0001))/.0002
        normal = np.column_stack((nr[:, None]*radial+nt[:, None]*tangent,n0[:, 2]-nr*dr-nt*dt))
        out[src, 3:6] = normal/np.linalg.norm(normal, axis=1)[:, None]
    if stems != 4:
        raise ValueError(f"Expected four independent prongs, detected {stems}")
    return out


def run(source, output):
    original = source.read_bytes()
    data = gzip.decompress(original) if original[:2] == b'\x1f\x8b' else original
    if data[:4] != b'DN3D':
        raise ValueError("Expected a complete round 4 ct DN3D mounting")
    vertices, count, diamond = struct.unpack_from('<III', data, 4)
    if (vertices, count, diamond) != (23505, 140982, 1392):
        raise ValueError('Unexpected mounting geometry')
    ni = 16+24*vertices
    metal = np.frombuffer(data, '<f4', vertices*6, 16).reshape(-1, 6)
    faces = np.frombuffer(data, '<u2', count, ni).reshape(-1, 3)
    corrected = refit(metal, faces)
    output.write_bytes(gzip.compress(data[:16]+corrected.astype('<f4').tobytes()+data[ni:], mtime=0))
    print('Original',hashlib.sha256(original).hexdigest(),'corrected',hashlib.sha256(output.read_bytes()).hexdigest())


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path);parser.add_argument('output',type=Path)
    args=parser.parse_args();run(args.source,args.output)
