"""Finish one fitted marquise DN3D for the studio and orbit.

Use the mounted 1 ct ogive or the fitted basket export of the selected weight.
The output is a gzip DN3D accepted by pack-round.mjs.
"""
import argparse
import gzip
import runpy
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import ConvexHull

from shaft_loft import section, smooth, unit

cad = runpy.run_path(str(Path(__file__).resolve().parents[1] / "build-solitaire-ogives.py"))


def fair_rail(vertices):
    rings = vertices.reshape(13, -1, 6).copy()
    assert np.max(np.ptp(rings[:, :, 2], axis=1)) < 1e-4
    rim = rings[3, :, :2]
    edges = np.diff(np.vstack((rim, rim[0])), axis=0)
    arc = np.r_[0, np.cumsum(np.linalg.norm(edges, axis=1))]
    arc /= arc[-1]
    steps = 2048
    stations = np.arange(steps) / steps
    sigma = steps * .018

    def sample(columns):
        return np.column_stack([np.interp(stations, arc, np.r_[c, c[0]]) for c in columns.T])

    def restore(columns):
        return np.column_stack([np.interp(arc[:-1], np.r_[stations, 1], np.r_[c, c[0]])
                                for c in columns.T])

    for index, ring in enumerate(rings):
        path = sample(ring[:, :2])
        fair = gaussian_filter1d(path, sigma, axis=0, mode="wrap")
        tangent = gaussian_filter1d(path, sigma, order=1, axis=0, mode="wrap")
        outward = unit(np.c_[tangent[:, 1], -tangent[:, 0]])
        # Keep the pavilion bearing and the points covered by the end claws.
        if index < 7:
            tip = abs(path[:, 1]) / max(abs(path[:, 1]))
            ring[:, :2] = restore(path + (1 - smooth((tip - .92) / .075))[:, None] * (fair - path))
        nz = gaussian_filter1d(sample(ring[:, 5:6])[:, 0], sigma, mode="wrap")
        direction = np.sign((sample(ring[:, 3:5]) * outward).sum(axis=1))
        nxy = (np.sqrt(np.maximum(0, 1 - nz*nz)) * direction)[:, None] * outward
        ring[:, 3:] = unit(restore(np.column_stack((nxy, nz))))
    return rings.reshape(-1, 6)


def fair_claw(vertices, faces, planes, shoulder_z, rail_z):
    points = vertices[:, :3]
    triangles = points[faces]
    bottom, top = points[:, 2].min(), points[:, 2].max()
    radial = unit(points[points[:, 2] > top - .25, :2].mean(axis=0))
    across = np.array([-radial[1], radial[0]])
    levels = np.linspace(bottom + .025, top - .025, 151)
    sections = []
    for level in levels:
        xy = section(triangles, level)[:, :2]
        r, t = xy @ radial, xy @ across
        sections.append([r.min(), r.max(), t.min(), t.max()])
    sections = np.asarray(sections)
    shaft = CubicSpline(levels, gaussian_filter1d(sections, 4, axis=0, mode="nearest"), axis=0)
    contour = CubicSpline(levels, gaussian_filter1d(sections, 2, axis=0, mode="nearest"), axis=0)
    width = np.interp(shoulder_z, levels, sections[:, 3] - sections[:, 2])
    tip_z = top - .80 * width
    assert tip_z > rail_z

    def sweep(z, angle):
        z = np.clip(z, levels[0], levels[-1])
        stations = shaft(z)
        progress = np.clip((z - shoulder_z) / (tip_z - shoulder_z), 0, 1)
        half_width = width * (1 - .095*smooth(progress)) * .5
        # An inclined circular wire has an elliptical horizontal section.
        radius = half_width * np.hypot(1, shaft(z, 1)[:, 1])
        r = stations[:, 1] + radius * (np.cos(angle) - 1)
        t = (stations[:, 2] + stations[:, 3]) * .5 + half_width * np.sin(angle)
        return np.column_stack((r[:, None]*radial + t[:, None]*across, z))

    z = points[:, 2]
    inner, outer, left, right = contour(np.clip(z, levels[0], levels[-1])).T
    angle = np.arctan2((2*points[:, :2] @ across - left - right) / np.maximum(.01, right-left),
                       (2*points[:, :2] @ radial - inner - outer) / np.maximum(.01, outer-inner))
    distance = (points @ planes[:, :3].T + planes[:, 3]).max(axis=1)
    blend = (smooth((z - bottom - .25*width) / (.63*width))
             * smooth((top - .14*width - z) / (.88*width))
             * smooth((distance - .025) / (.35*width)))
    out = vertices.copy()
    out[:, :3] = points + blend[:, None] * (sweep(z, angle) - points)
    # Angular weighting avoids overemphasising the unevenly triangulated heel.
    triangles = out[faces, :3]
    blended_normals = np.zeros_like(points)
    for k in range(3):
        a = unit(triangles[:, (k+1) % 3] - triangles[:, k])
        b = unit(triangles[:, (k+2) % 3] - triangles[:, k])
        cross = np.cross(a, b)
        corner = np.arctan2(np.linalg.norm(cross, axis=1), (a*b).sum(axis=1))
        np.add.at(blended_normals, faces[:, k], unit(cross) * corner[:, None])
    blended_normals = unit(blended_normals)
    blended_normals[(blended_normals * vertices[:, 3:]).sum(axis=1) < 0] *= -1
    h = .00015
    exact = unit(np.cross(sweep(z, angle+h) - sweep(z, angle-h), sweep(z+h, angle) - sweep(z-h, angle)))
    body = smooth((blend - .75) / .25)[:, None]
    transition = smooth(blend / .45)[:, None]
    out[:, 3:] = unit((1-transition)*vertices[:, 3:] + transition*((1-body)*blended_normals + body*exact))
    return out


def finish(source, destination):
    data = source.read_bytes()
    metal, faces, stone = cad["unpack"](gzip.decompress(data) if data[:2] == b"\x1f\x8b" else data)
    metal = metal.astype(float)
    groups = cad["labels"](metal, faces)
    parts = np.unique(groups)
    assert len(parts) == 8
    rail, = [i for i in parts if np.ptp(metal[groups == i, 2]) < 2]
    shank, = [i for i in parts if metal[groups == i, 2].min() < 0]
    out = metal.copy()
    bridge = metal[groups == rail]
    out[groups == rail] = fair_rail(bridge)
    planes = np.unique(ConvexHull(stone[:, :3]).equations.round(8), axis=0)
    shoulder_z = metal[groups == shank, 2].max()
    rail_z = (bridge[:, 2].min() + bridge[:, 2].max()) / 2
    for group in parts:
        if group in (rail, shank):
            continue
        ids = np.flatnonzero(groups == group)
        local_faces = np.searchsorted(ids, faces[groups[faces[:, 0]] == group])
        out[ids] = fair_claw(metal[ids], local_faces, planes, shoulder_z, rail_z)
    assert np.isfinite(out).all()
    destination.write_bytes(gzip.compress(cad["native"](out, faces, stone), mtime=0))


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path)
    cli.add_argument("destination", type=Path)
    args = cli.parse_args()
    finish(args.source, args.destination)
