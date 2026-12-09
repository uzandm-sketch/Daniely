"""Fit the gallery rail and the lower branches of the plain solitaire baskets.

Use the complete finished-ogive DN3D meshes as the input directory. The written
recipes use the same coordinates and connected component seeds as those meshes.
"""
import argparse
import json
import runpy
from pathlib import Path

import numpy as np
from scipy.interpolate import PPoly, UnivariateSpline

CAD = runpy.run_path(str(Path(__file__).with_name("build-solitaire-ogives.py")))
CUTS = ("emerald", "princess", "asscher", "radiant", "cushion", "heart", "oval", "pear", "marquise")
WEIGHTS = (150, 200, 300, 400)


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def cross_section(edges, ends, axis, origin):
    lo = (edges - origin) @ axis
    hi = (ends - origin) @ axis
    hit = lo * hi < 0
    return edges[hit] + (ends[hit] - edges[hit]) * (lo[hit] / (lo[hit] - hi[hit]))[:, None]


def horizontal(edges, ends, z):
    rim = cross_section(edges, ends, [0, 0, 1], [0, 0, z])
    return (rim.min(0) + rim.max(0)) * .5


def branch_stock(edges, ends, z):
    centre = horizontal(edges, ends, z)
    tangent = horizontal(edges, ends, z + .12) - horizontal(edges, ends, z - .12)
    tangent /= np.linalg.norm(tangent)
    across = np.cross(tangent, [0, 0, 1])
    across /= np.linalg.norm(across)
    rim = cross_section(edges, ends, tangent, centre)
    rim = rim[np.linalg.norm(rim - centre, axis=1) < 2]
    return np.sqrt(np.ptp(rim @ across) * np.ptp(rim @ np.cross(tangent, across)))


def triangle_edges(vertices, faces):
    triangles = vertices[faces, :3].astype(float)
    return triangles.reshape(-1, 3), np.roll(triangles, 1, axis=1).reshape(-1, 3)


def inspect(file):
    vertices, faces, gem = CAD["unpack"](file.read_bytes())
    groups = CAD["labels"](vertices, faces)
    bounds = [(vertices[groups == i, :3].min(0), vertices[groups == i, :3].max(0))
              for i in range(groups.max() + 1)]
    rail, = [i for i, (low, high) in enumerate(bounds)
             if low[2] > 10 and high[2] - low[2] < 1.3]
    shank, = [i for i, (low, high) in enumerate(bounds) if low[2] < 0]
    branches = [i for i in range(len(bounds)) if i not in (rail, shank)]
    rail_low, rail_high = bounds[rail][0][2], bounds[rail][1][2]
    # A section perpendicular to the wire avoids counting the slope of a V as extra stock.
    gauge_z = bounds[shank][1][2] + .4 * (rail_low - bounds[shank][1][2])
    sections = []
    for group in branches:
        faces_of_branch = faces[groups[faces[:, 0]] == group]
        a, b = triangle_edges(vertices, faces_of_branch)
        sections.append((group, faces_of_branch, a, b, branch_stock(a, b, gauge_z)))
    span = float(np.sqrt(np.prod(np.ptp(gem[:, :2].astype(float), axis=0))))
    return dict(vertices=vertices, faces=faces, gem=gem, groups=groups, bounds=bounds,
                rail=rail, rail_low=rail_low, rail_high=rail_high, shank=shank, span=span,
                gauge_z=gauge_z, sections=sections)


def coefficients(spline):
    knots = PPoly.from_spline(spline._eval_args)
    return [[float(start), *map(float, knots.c[:, i])] for i, start in enumerate(knots.x[:-1])
            if start < knots.x[i + 1]]


def shape_branch(vertices, mask, edges, ends, sample_low, sample_high, lower, upper, fade, reduction):
    heights = np.linspace(sample_low, sample_high, 95)
    centres = np.array([horizontal(edges, ends, z) for z in heights])
    cx, cy = [UnivariateSpline(heights, centres[:, k], s=.003) for k in (0, 1)]
    recipe = dict(seed=int(np.flatnonzero(mask)[0]), lower=lower, upper=upper, fade=fade,
                  reduction=reduction, x=coefficients(cx), y=coefficients(cy))

    def section_scale(z):
        return 1 - reduction * smooth((z - lower) / fade) * smooth((upper - z) / fade)

    branch = vertices[mask].copy()
    x, y, z = branch[:, :3].astype(float).T
    sc = section_scale(z)
    ds = (section_scale(z + .0005) - section_scale(z - .0005)) / .001
    xv, yv = cx(z), cy(z)
    branch[:, 0] = xv + (x - xv) * sc
    branch[:, 1] = yv + (y - yv) * sc
    # Inverse transpose of the local position Jacobian. Retains the polished
    # highlight through both blends and the original curvature of the branch.
    nx, ny, nz = vertices[mask, 3:].astype(float).T
    xn, yn = nx / sc, ny / sc
    zn = nz - xn * (ds * (x - xv) + (1 - sc) * cx.derivative()(z)) \
            - yn * (ds * (y - yv) + (1 - sc) * cy.derivative()(z))
    normals = np.stack((xn, yn, zn), axis=-1)
    branch[:, 3:] = normals / np.linalg.norm(normals, axis=1)[:, None]
    return branch, recipe


def fit(cut, weight, source, first, last, reference):
    v, f, gem, groups = [source[k] for k in ("vertices", "faces", "gem", "groups")]
    out = v.copy()
    span_gain = source["span"] - first["span"]
    fraction = span_gain / (last["span"] - first["span"])
    reference_span, stock_gain = reference
    # The oval's workshop galleries already grow from .77 to 1.17 mm.
    # For the other shapes the starting section is .80 mm at all five weights.
    rail_height = float(source["rail_high"] - source["rail_low"])
    target = rail_height if cut == "oval" else .8 + .18 * span_gain / reference_span
    accepted = cut == "emerald" and weight == 400
    if accepted:
        target = .98

    rail = groups == source["rail"]
    mask = rail.copy()
    top = source["rail_high"]
    scale = target / (top - source["rail_low"])
    if cut != "oval":
        # Lower the underside while keeping the top at its native height relative to the girdle.
        out[rail, 2] = top + (v[rail, 2] - top) * scale
        normals = v[rail, 3:].copy()
        normals[:, 2] /= scale
        out[rail, 3:] = normals / np.linalg.norm(normals, axis=1)[:, None]
    recipe = dict(vertices=len(v), indices=f.size, prongs=[],
                  rail=dict(seed=int(np.flatnonzero(rail)[0]), top=float(top), scale=float(scale)))
    measurements = []
    for station, (group, faces, edges, ends, stock) in enumerate(source["sections"]):
        baseline = first["sections"][station][-1]
        largest = last["sections"][station][-1]
        # Preserve the cut-specific stock where a long span needs it, e.g.
        # the single tip of a pear. Retain a rising series even when original
        # workshop models have stock reversals at intermediate weights.
        endpoint = max(.85 * largest, baseline + stock_gain * (last["span"] - first["span"]) / reference_span)
        desired = baseline + fraction * (endpoint - baseline)
        bottom = float(source["bounds"][group][0][2])
        depth = float(source["rail_low"]) - bottom
        lower, upper = bottom + .06 * depth, float(source["rail_low"]) - .03 * depth
        fade = .245 * depth
        sample_low, sample_high = bottom + .025 * depth, float(source["rail_low"])
        reduction = float(1 - desired / stock)
        if accepted:
            # Registration values of the approved 4 ct profile.
            lower, upper, fade, sample_low, sample_high, reduction = 9.25, 14.68, 1.45, 9.05, 14.85, .15
        assert 0 < reduction < .30, (cut, weight, stock, desired)

        index = groups == group
        branch, prong_recipe = shape_branch(v, index, edges, ends, sample_low, sample_high, lower, upper, fade, reduction)
        if not accepted:
            # Preserve exact values on symmetry axes outside the tapered zone.
            inactive = (branch[:, 2] <= lower) | (branch[:, 2] >= upper)
            branch[inactive] = v[index][inactive]
        out[index] = branch
        recipe["prongs"].append(prong_recipe)
        mask |= index & (v[:, 2] > lower) & (v[:, 2] < upper)
        aa, bb = triangle_edges(out, faces)
        after = branch_stock(aa, bb, source["gauge_z"])
        measurements.append([float(stock), float(after), float(reduction)])
        assert after < stock and abs(after - desired) < .012, (cut, weight, stock, after, desired)

    assert np.array_equal(out[~mask, :3], v[~mask, :3])
    assert np.array_equal(out[groups == source["shank"]], v[groups == source["shank"]])
    assert np.isfinite(out).all() and np.max(abs(np.linalg.norm(out[:, 3:], axis=1) - 1)) < .002
    delta = out[f[:, 1], :3] - out[f[:, 0], :3]
    cross = np.cross(delta, out[f[:, 2], :3] - out[f[:, 0], :3])
    old = np.cross(v[f[:, 1], :3] - v[f[:, 0], :3], v[f[:, 2], :3] - v[f[:, 0], :3])
    assert np.all(np.einsum("ij,ij->i", old, cross) > 0), (cut, weight, "collapsed or flipped triangle")
    return CAD["native"](out, f, gem), recipe, dict(rail=[rail_height, target], branches=measurements)


def atomic(file, data):
    file.parent.mkdir(parents=True, exist_ok=True)
    tmp = file.with_suffix(".partial")
    tmp.write_bytes(data)
    tmp.replace(file)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    baseline = inspect(args.source / "emerald/100.bin")
    master = inspect(args.source / "emerald/400.bin")
    reference = (master["span"] - baseline["span"], .85 * master["sections"][0][-1] - baseline["sections"][0][-1])
    report = {}
    for cut in CUTS:
        first = inspect(args.source / cut / "100.bin")
        last = inspect(args.source / cut / "400.bin")
        previous = [section[-1] for section in first["sections"]]
        for weight in WEIGHTS:
            source = last if weight == 400 else inspect(args.source / cut / f"{weight}.bin")
            data, params, measures = fit(cut, weight, source, first, last, reference)
            new = np.array(measures["branches"])[:, 1]
            assert np.all(new > previous), (cut, weight, "diameter progression", new, previous)
            previous = new
            key = f"{cut}/{weight}"
            atomic(args.output / f"meshes/{key}.bin", data)
            atomic(args.output / f"recipes/{key}.json", json.dumps(params, separators=(",", ":")).encode())
            report[key] = measures
            atomic(args.output / f"ready/{cut}-{weight}.ok", b"")
            print(key, round(measures["rail"][1], 3), "mm", np.round(new, 3), flush=True)
    atomic(args.output / "measurements.json", json.dumps(report, indent=2).encode())


if __name__ == "__main__":
    main()
