"""Build the oval halo pendant display meshes from the atelier CAD, in millimetres.

The central diamond comes from the measured oval block. The halo uses the
published round pendant's faceted melee and chain. Each central prong
and bearing is fitted to the actual pavilion, girdle and crown of its stone.
Run with Python, NumPy and SciPy from any working directory.
"""
from importlib import import_module
from math import pi
from pathlib import Path
import argparse
import gzip
import json

import numpy as np
from scipy.spatial import cKDTree

SITE = Path(__file__).resolve().parents[1]
DEFAULT_OUTPUT = SITE / "public/models/pendant-oval-halo"
setting = import_module("fancy-halo-settings")
cad = setting.cad
FACET_DIAMETER = 1.25
DIMS = json.loads((SITE / "lib/pendant-dimensions.json").read_text())["oval"]
TAU = 2 * pi


def stone_fitted_bearing(tri, scale):
    angles = np.linspace(0,2*np.pi,160,endpoint=False)
    rays = np.column_stack((np.cos(angles), np.sin(angles)))
    rows = []
    # The inner lip follows the actual pavilion, with relieved top and bottom edges.
    for phase in np.linspace(0,2*np.pi,32,endpoint=False):
        height = -.58*scale + .15*scale*np.sin(phase)
        inner = cad.bearing.radii(cad.section(tri,height), rays) + .004 + .020*np.sin(phase)**2
        radius = inner + .250*scale*(1+np.cos(phase))
        rows.append(cad.circle_row(rays, radius, height))
    return cad.periodic_surface(rows)


def ellipse(a, b, t):
    t = np.asarray(t)
    xy = np.stack((a * np.cos(t), b * np.sin(t)), axis=-1)
    normal = cad.unit(np.stack((b * np.cos(t), a * np.sin(t)), axis=-1))
    return (xy, normal)


def ellpos(a, b, ang, offset):
    xy, n = ellipse(a, b, ang)
    return xy + offset * n


def ring(a, b, offset, w, h, z):
    # Continuous rounded band with a broad polished outer face and small edge fillets.
    t = np.linspace(0, TAU, 144, endpoint=False)
    center, n = ellipse(a, b, t)
    r = min(0.085, w * 0.36, h * 0.36)
    cross = []
    for x, y, start in [(w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)]:
        for a0 in np.linspace(start, start + 90, 5, endpoint=True) * pi / 180:
            cross.append((x + r * np.cos(a0), y + r * np.sin(a0)))
    rows = [np.column_stack((center + (offset + o) * n, np.full(len(t), z + l))) for o, l in cross]
    return cad.periodic_surface(rows)


def halo_samples(a, b, offset):
    ts = np.linspace(0, TAU, 4097)
    xy = ellpos(a, b, ts, offset)
    arcs = np.r_[0, np.cumsum(np.linalg.norm(np.diff(xy, axis=0), axis=1))]
    count = int(arcs[-1] / 1.31) // 2 * 2
    inverse = lambda u: np.interp(u % arcs[-1], arcs, ts)
    mid = inverse(arcs[-1] * np.arange(count) / count)
    boundary = inverse(arcs[-1] * (np.arange(count) + 0.5) / count)
    pos = ellpos(a, b, mid, offset)
    closest = cKDTree(pos).query(pos, 2)[0][:, 1].min()
    assert closest > FACET_DIAMETER - 0.005
    return (mid, boundary, pos)


def gallery_plate(a, b, off, mid, pos, top, bottom, outer_width):
    # Each melee has its own circular opening cut through the upper rail.
    vertices = []
    faces = []

    def emit(points):
        i = len(vertices)
        vertices.extend(points)
        return np.arange(i, i + len(points))

    def strip(x, y, reverse=False, segments=None):
        for i in range(len(x)) if segments is None else segments:
            j = (i + 1) % len(x)
            ff = [(x[i], x[j], y[j]), (x[i], y[j], y[i])]
            faces.extend([t[::-1] for t in ff] if reverse else ff)
    n = len(mid)
    for j, c in enumerate(pos):
        m = mid[j]
        l = m - (m - mid[(j - 1) % n]) % TAU * 0.5
        r = m + (mid[(j + 1) % n] - m) % TAU * 0.5
        tn = np.linspace(l, r, 9)
        outer = ellpos(a, b, tn, off + outer_width)
        inner = ellpos(a, b, tn[::-1], off - .63)
        edge = np.vstack([outer, np.linspace(outer[-1], inner[0], 9)[1:-1], inner, np.linspace(inner[-1], outer[0], 9)[1:-1]])
        directions = cad.unit(edge - c)

        def lift(xy, z):
            return emit(np.column_stack((xy, np.full(len(xy), z))))
        outerwall = np.r_[np.arange(8), np.arange(16, 24)]
        E = lift(edge, top - 0.04)
        E2 = lift(edge, bottom + 0.04)
        inneredge = edge.copy()
        for xx, angles, sign in ((np.arange(9), tn, -1), (np.arange(16, 25), tn[::-1], 1)):
            _, nu = ellipse(a, b, angles)
            inneredge[xx] += sign * 0.05 * nu
        for h, first, last in ((np.arange(9, 16), 8, 16), (np.arange(25, 32), 24, 0)):
            inneredge[h] = np.linspace(inneredge[first], inneredge[last], 9)[1:-1]
        U = lift(inneredge, top)
        D = lift(inneredge, bottom)
        H = lift(c + directions * 0.48, top)
        I = lift(c + directions * 0.435, top - 0.07)
        J = lift(c + directions * 0.435, bottom + 0.06)
        K = lift(c + directions * 0.475, bottom)
        strip(E, U, segments=outerwall)
        strip(U, H)
        strip(H, I)
        strip(I, J)
        strip(J, K)
        strip(K, D)
        strip(D, E2, segments=outerwall)
        strip(E2, E, segments=outerwall)
    return (np.array(vertices), np.array(faces, dtype=int))


def stones_at(weight, mids, positions, melee_z, *, centre=None):
    tri = cad.stone('oval', weight) if centre is None else centre
    _, g = setting.round_components()
    # An original 110-facet melee from the published round halo.
    melee = g[330:660, :3]
    melee = np.column_stack([melee[:, 0], melee[:, 2], -melee[:, 1]])
    melee -= (melee.max(0) + melee.min(0)) / 2
    melee *= FACET_DIAMETER / max(np.ptp(melee[:, :2], axis=0))
    # align melee girdles in their seats independently from crown height
    r = np.linalg.norm(melee[:, :2], axis=1)
    melee[:, 2] -= np.median(melee[r > r.max() * 0.985, 2])
    melee[:, 2] += melee_z
    result = [tri]
    for i, ((x, y), m) in enumerate(zip(positions, mids)):
        q = melee.copy()
        phi = i * 2.39996 % TAU
        c, s = (np.cos(phi), np.sin(phi))
        q[:, :2] = q[:, :2] @ np.array([[c, s], [-s, c]]) + [x, y]
        result.append(q.reshape(-1, 3, 3))
    return result


def build_model(weight, gap, style, output, *, centre=None, frame=None, reference_grains=None, head_only=False):
    """Build the pendant, or return only the uncompressed head in workshop coordinates."""
    tri = cad.stone('oval', weight) if centre is None else centre
    xyz = tri.reshape(-1, 3)
    a, b = np.ptp(xyz[:, :2], axis=0) / 2
    if centre is None:
        length, width = DIMS[f'{weight / 100:g}']
        assert np.allclose([b * 2, a * 2], [length, width], atol=0.001)
    off = 0.625 + gap
    rscale = (weight / 100) ** 0.09
    melee_z = -0.32
    if frame is None:
        frame = setting.round_frame(style, weight)
    z_top = melee_z + frame.upperTop
    z_low = z_top - frame.upperHeight
    back = xyz[:, 2].min() - 0.25
    rear_mid = back + frame.rearHeight / 2
    mid, bound, positions = halo_samples(a, b, off)
    gems = stones_at(weight, mid, positions, melee_z, centre=tri)
    surfaces = [gallery_plate(a, b, off, mid, positions, z_top, z_low, frame.upperOuter),
                ring(a, b, off + frame.rearOffset, frame.rearWidth, frame.rearHeight, rear_mid)]
    # Straight, open gallery posts; the two high posts also carry the soldered chain.
    postangles = np.deg2rad([0, 39, 90, 141, 180, 219, 270, 321])
    for angle in postangles:
        c = ellpos(a, b, angle, off + frame.postOffset)
        _, n = ellipse(a, b, angle)
        surfaces.append(setting.frame_post(c, n, rear_mid, z_low + .14, frame))
    # Fit the central rim and rounded prong tips to the individual cut.
    surfaces.append(stone_fitted_bearing(tri, rscale))
    angle0 = bound[np.argmin(abs(bound - pi / 4))] if gap < 0.3 else pi / 4
    for angle in (angle0, pi - angle0, pi + angle0, TAU - angle0):
        xy, n = ellipse(a, b, angle)
        ray = cad.unit(xy)
        girdle = cad.bearing.radii(cad.section(tri, 0.001), np.array([ray]))[0]
        edge = ray * girdle
        claw, base = setting.round_central_claw(tri, edge, n, rear_mid, frame)
        foot = ellpos(a, b, angle, off + frame.rearOffset - .06)
        surfaces.append(setting.capsule([*foot, rear_mid], base, frame.clawDiameter * .45))
        surfaces.append(claw)
    if reference_grains is None:
        reference_grains = setting.round_halo_prongs(style, weight)
    polished_normals = {}
    for i, theta in enumerate(bound):
        joint = ellpos(a, b, theta, off)
        tangent = cad.unit(positions[(i+1) % len(positions)] - positions[i])
        normal = np.array([tangent[1], -tangent[0]])
        for reference in reference_grains:
            grain, normals = setting.place_halo_grain(reference, joint, normal, tangent, melee_z)
            polished_normals[len(surfaces)] = normals
            surfaces.append(grain)
    if head_only:
        return surfaces, gems, polished_normals
    body_vertices = sum(len(v) for v, _ in surfaces)
    body_indices = sum(f.size for _, f in surfaces)
    contacts = []
    for sign, theta in [(-1, 141), (1, 39)]:
        links = setting.source_chain(sign)
        pull = cad.unit(np.array([sign * 0.9, 1.0, 0.0]))
        first = links[0][0]
        near = first[first @ pull < (first @ pull).min() + 0.023].mean(0)
        angle = np.deg2rad(theta)
        pole = ellpos(a, b, angle, off + frame.postOffset)
        _, n = ellipse(a, b, angle)
        tangent = np.array([-n[1], n[0]])
        # Solder first link into the flank of the post between the gallery rails.
        target = np.r_[pole + (frame.postDepth / 2 - .12) * n,
                       (z_low + rear_mid + frame.rearHeight / 2) / 2]
        contacts.append([float(v) for v in target])
        placed = first + target - near
        delta = placed[:, :2] - pole
        ok = ((np.abs(delta @ n) < frame.postDepth / 2 - .02) & (np.abs(delta @ tangent) < frame.postWidth / 2 - .08)
              & (placed[:, 2] < z_top) & (placed[:, 2] > rear_mid))
        assert ok.any(), (weight, sign, 'soudure')
        for vertices, faces in links:
            surfaces.append((vertices + target - near, faces))
    verts = []
    fs = []
    k = 0
    scale = cad.DISPLAY_SCALE
    for i, (s, f) in enumerate(surfaces):
        norm = polished_normals[i] if i in polished_normals else cad.normals(s, f)
        ori = cad.orient(s) * scale
        ori[:, 2] += 3.3
        verts.append(np.column_stack([ori, cad.orient(norm)]))
        fs.append(f + k)
        k += len(s)
    assert k < 65536, k
    metal = np.vstack(verts)
    faces = np.vstack(fs)
    facets = []
    for ti in gems:
        norm = cad.unit(np.cross(ti[:, 1] - ti[:, 0], ti[:, 2] - ti[:, 0])).repeat(3, axis=0)
        pos = cad.orient(ti.reshape(-1, 3)) * scale
        pos[:, 2] += 3.3
        facets.append(np.column_stack([pos, cad.orient(norm)]))
    assert len(facets[0]) == 510  # the gemstone shader groups the centre separately
    gem = np.vstack(facets)
    data = cad.encode_mounting(metal, faces, gem)
    path = output / style / f'{weight}.bin'
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(gzip.compress(data, compresslevel=9, mtime=0))
    packed_metal, packed_faces, packed_gem = setting.decode(path)
    floor = -packed_metal[:body_vertices, 1].max() / scale
    assert abs(xyz[:, 2].min() - floor - .25) < .002
    assert packed_faces.max() < len(packed_metal) and len(packed_gem) == 510 + 330 * len(mid)
    assert np.allclose(packed_gem[:510, :3], cad.orient(xyz) * scale + [0, 0, 3.3], atol=.00025)
    return {"chainStartVertex": body_vertices, "chainStartIndex": body_indices,
            "contactsMm": np.round(contacts, 5).tolist()}


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--geometry", type=Path, default=SITE / "lib/oval-halo-geometry.json")
    args = parser.parse_args()
    framing = {}
    for style, gap in (("tight", .10), ("open", .50)):
        framing[style] = {}
        for weight in (100, 150, 200, 300, 400):
            framing[style][weight] = build_model(weight, gap, style, args.output_dir)
            print(style, weight, flush=True)
    args.geometry.write_text(json.dumps(framing, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
