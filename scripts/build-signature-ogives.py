"""Fit the approved polished tips to the existing prong stations on the signature rings."""
import argparse
import gzip
import struct
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

TEMPLATE = Path("design/references/griffes-ogive-4ct-apercu.npz")


def read_mount(file):
    data = gzip.decompress(file.read_bytes())
    magic, vertices, elements, facets = struct.unpack_from("<4sIII", data)
    assert magic == b"DN3Q"
    offset = 16

    def table(count, signed=True):
        nonlocal offset
        columns = []
        for _ in range(3):
            lo, hi = np.frombuffer(data, np.uint8, count=count * 2, offset=offset).reshape(2, count)
            offset += count * 2
            values = np.cumsum(lo.astype(np.uint16) + (hi.astype(np.uint16) << 8), dtype=np.uint16)
            columns.append(values.view(np.int16) if signed else values)
        return np.column_stack(columns)
    xyz = table(vertices) / 512
    normals = table(vertices) / 32767
    triangles = table(elements // 3, False)
    return xyz, normals, triangles, facets, data[offset:]


def components(xyz, faces):
    edges = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]]])
    matrix = coo_matrix((np.ones(len(edges), dtype=np.uint8), edges.T), (len(xyz), len(xyz)))
    count, labels = connected_components(matrix, directed=False)
    return [np.flatnonzero(labels == i) for i in range(count)]


def write_mount(file, xyz, normals, tris, facets, diamond_bytes):
    assert len(xyz) < 65536 and np.isfinite(normals).all() and tris.max() < len(xyz)
    data = bytearray(struct.pack("<4sIII", b"DN3Q", len(xyz), tris.size, facets))
    for array, scale in ((xyz, 512), (normals, 32767), (tris, 1)):
        values = np.rint(array*scale).astype(np.int64)
        for col in values.T:
            packed = np.diff(col, prepend=0).astype("<u2").view(np.uint8).reshape(-1, 2).T
            data += packed.tobytes()
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_bytes(gzip.compress(data + diamond_bytes, compresslevel=9, mtime=0))


def unit(value):
    return value / np.linalg.norm(value)


def boundary(faces):
    edges = np.sort(np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]]), axis=1)
    unique, counts = np.unique(edges, axis=0, return_counts=True)
    return np.unique(unique[counts == 1])


def compact_template():
    # Preserve the photographed outline while reducing redundant coplanar ring samples.
    import vtk
    from vtk.util.numpy_support import numpy_to_vtk, numpy_to_vtkIdTypeArray, vtk_to_numpy
    source = np.load(TEMPLATE)
    p = vtk.vtkPoints()
    p.SetData(numpy_to_vtk(source["vertices_mm"], deep=True))
    f = source["faces"]
    ids = np.column_stack((np.full(len(f), 3), f)).astype(np.int64).ravel()
    cells = vtk.vtkCellArray()
    cells.SetCells(len(f), numpy_to_vtkIdTypeArray(ids, deep=True))
    body = vtk.vtkPolyData()
    body.SetPoints(p)
    body.SetPolys(cells)
    simplify = vtk.vtkDecimatePro()
    simplify.SetInputData(body)
    simplify.SetTargetReduction(.83)
    simplify.PreserveTopologyOn()
    simplify.BoundaryVertexDeletionOff()
    simplify.SplittingOff()
    simplify.Update()
    output = simplify.GetOutput()
    v = vtk_to_numpy(output.GetPoints().GetData()).copy().astype(float)
    f = vtk_to_numpy(output.GetPolys().GetData()).reshape(-1, 4)[:, 1:].copy()
    b = boundary(f)
    assert len(b) == 48 and np.ptp(v[b, 2]) < .01
    return v, f, b


def ring_angles(xyz, origin, outward):
    tangent = np.array([-outward[1], outward[0]])
    xy = xyz[:, :2] - origin[:2]
    return np.mod(np.arctan2(xy @ tangent, xy @ outward), 2*np.pi)


def add_tip(all_xyz, all_faces, rim, outward, template, seat):
    xyz = np.concatenate(all_xyz)
    tip, faces, bottom = template
    origin = xyz[rim].mean(0)
    basis = np.array([[*outward, 0], [-outward[1], outward[0], 0], [0, 0, 1.]])
    local_rim = (xyz[rim] - origin) @ basis.T
    width = np.ptp(local_rim[:, 1])
    # Each stem keeps the section of its own stock, including the finer side claws.
    scale = np.array([.71*width, width/np.ptp(tip[bottom, 1]), .73*width])
    relative = tip.copy()
    relative[:, :2] -= tip[bottom, :2].mean(0)
    target = origin + (relative*scale) @ basis
    target[:, 2] += seat - origin[2]
    old_angles = ring_angles(xyz[rim], origin, outward)
    old_order = np.argsort(old_angles)
    sorted_rim, old_angles = rim[old_order], old_angles[old_order]
    bottom_origin = target[bottom].mean(0)
    tip_angles = ring_angles(target, bottom_origin, outward)
    # Match the entire old cut edge, including its inclination. Fade this fit
    # below the bearing; the polished shoulder and beak retain the reference shape.
    circular = np.r_[old_angles[-1]-2*np.pi, old_angles, old_angles[0]+2*np.pi]
    points = xyz[np.r_[sorted_rim[-1], sorted_rim, sorted_rim[0]]]
    old_curve = np.column_stack([np.interp(tip_angles, circular, p) for p in points.T])
    bottom_angles = tip_angles[bottom]
    bottom_order = np.argsort(bottom_angles)
    sorted_bottom = bottom[bottom_order]
    circular_bottom = np.r_[bottom_angles[bottom_order][-1]-2*np.pi, bottom_angles[bottom_order], bottom_angles[bottom_order][0]+2*np.pi]
    new_curve = target[np.r_[sorted_bottom[-1], sorted_bottom, sorted_bottom[0]]]
    source_edge = np.column_stack([np.interp(tip_angles, circular_bottom, p) for p in new_curve.T])
    blend = np.clip(1-(tip[:, 2]-tip[bottom, 2].mean())/.72, 0, 1)
    blend *= blend
    target += blend[:, None]*(old_curve-source_edge+[0, 0, .036*width])
    offset = len(xyz)
    all_xyz.append(target)
    all_faces.append(faces+offset)
    # Walk both periodic loops together to triangulate the narrow joining strip.
    n, m = len(sorted_rim), len(sorted_bottom)
    start = old_angles[0]
    rolled = np.mod(bottom_angles[bottom_order]-start, 2*np.pi)
    order = np.argsort(rolled)
    bs = sorted_bottom[order] + offset
    ba = np.r_[rolled[order], rolled[order][0]+2*np.pi]
    oa = np.r_[old_angles-start, 2*np.pi]
    i = 0
    j = -1
    strip = []
    while i < n or j < m-1:
        if i < n and (j == m-1 or oa[i+1] < ba[j+1]):
            strip.append((sorted_rim[i % n], sorted_rim[(i+1) % n], bs[j % m]))
            i += 1
        else:
            strip.append((sorted_rim[i % n], bs[(j+1) % m], bs[j % m]))
            j += 1
    all_faces.append(np.array(strip))


def floral_rims(xyz, faces):
    # A horizontal workshop section below the central girdle cuts exactly six
    # separate floral stems. Side stones and their supports stay below it.
    plane = 14.40
    cut = xyz[:, 2] > plane
    points = list(xyz)
    crossing = {}
    def intersect(a, b):
        edge = tuple(sorted((a, b)))
        if edge not in crossing:
            p, q = xyz[a], xyz[b]
            crossing[edge] = len(points)
            points.append(p+(plane-p[2])/(q[2]-p[2])*(q-p))
        return crossing[edge]
    kept = list(faces[~cut[faces].any(1)])
    for face in faces[cut[faces].any(1) & ~cut[faces].all(1)]:
        polygon = []
        for a, b in zip(face, np.roll(face, -1)):
            if not cut[a]:
                polygon.append(a)
            if cut[a] != cut[b]:
                polygon.append(intersect(a, b))
        for j in range(1, len(polygon)-1):
            kept.append([polygon[0], polygon[j], polygon[j+1]])
    xyz = np.array(points)
    faces = np.array(kept)
    edges = np.asarray(list(crossing.values()))
    polar = np.arctan2(xyz[edges, 1], xyz[edges, 0])
    labels = np.rint((polar-np.pi/6)/(np.pi/3)).astype(int) % 6
    rims = []
    for i in range(6):
        ids = edges[labels == i]
        assert len(ids) >= 10
        rims.append((ids, unit(xyz[ids, :2].mean(0)), 14.748))
    return xyz, faces, rims


def rebuild(path, out, template):
    xyz, normals, tris, facets, diamonds = read_mount(path)
    original_count = len(xyz)
    if path.parent.name == "bague-liane":
        xyz, retained, rims = floral_rims(xyz, tris)
    else:
        claws = [ids for ids in components(xyz, tris) if len(ids) == 338]
        assert len(claws) in [8, 10, 12, 14], (path, len(claws))
        keep = np.ones(len(xyz), dtype=bool)
        rims = []
        for ids in claws:
            assert np.all(np.diff(ids) == 1)
            rings = xyz[ids[:336]].reshape(14, 24, 3)
            toward = rings[13].mean(0)-rings[4].mean(0)
            keep[ids[96:336]] = False
            keep[ids[-1]] = False
            rims.append((ids[72:96], -unit(toward[:2]), rings[4, :, 2].mean()))
        retained = tris[keep[tris].all(1)]
    sets = [xyz]
    faces = [retained]
    for rim, outward, seat in rims:
        add_tip(sets, faces, rim, outward, template, seat)
    v = np.concatenate(sets)
    f = np.concatenate(faces).astype(np.int64)
    ids, inverse = np.unique(f, return_inverse=True)
    f = inverse.reshape(-1, 3)
    v = v[ids]
    weighted = np.cross(v[f[:,1]]-v[f[:,0]], v[f[:,2]]-v[f[:,0]])
    new_normals = np.zeros_like(v)
    for col in f.T:
        np.add.at(new_normals, col, weighted)
    new_normals /= np.maximum(np.linalg.norm(new_normals, axis=1, keepdims=True), 1e-12)
    old = ids < original_count
    new_normals[old] = normals[ids[old]]
    # No holes or boundary seams introduced into the source, including the STL-derived Liane.
    assert len(boundary(f)) <= len(boundary(tris))
    write_mount(out, v, new_normals, f, facets, diamonds)
    out_xyz, _, _, out_facets, out_diamonds = read_mount(out)
    assert facets == out_facets and diamonds == out_diamonds
    assert np.array_equal(out_xyz[old], xyz[ids[old]])
    print(out, len(rims), "finished claws", flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--source", type=Path, help="Directory containing the original workshop DN3Q files")
    p.add_argument("--out", type=Path, required=True)
    args = p.parse_args()
    # Keep the signed CAD plates accessible when the public versions are already
    # finished. The original Liane is a single connected casting in this revision.
    original = "e25a72f892e70b1bbd4a364ef3989f2d7f68959d"
    master = Path("public/models")
    paths = sorted(master.glob("trilogies/**/*.bin")) + sorted(master.glob("emerald-trilogy/*.bin")) + [master/"bague-liane/eu53.bin"]
    template = compact_template()
    with tempfile.TemporaryDirectory() as scratch:
        for path in paths:
            relative = path.relative_to(master)
            if args.source:
                source = args.source/relative
            else:
                source = Path(scratch)/relative
                source.parent.mkdir(parents=True, exist_ok=True)
                source.write_bytes(subprocess.check_output(["git", "show", f"{original}:{path.as_posix()}"]))
            rebuild(source, args.out/relative, template)
