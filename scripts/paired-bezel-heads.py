"""Export the open-backed DANIELY pendant bezels as independent earring/bracelet heads.

Arrays use physical millimetres: the table faces +Z and the pear point/heart lobes
face +Y. The lower girdle is at Z=0. Only the original bezel body and stone are
exported; the pendant loops, chain and optional solid cap are separate parts.
Each size uses the setback of the 2225 catalogue master. Circumferential
clearance is checked on 2,048 azimuths, including the tips and clipped corners.
The 2.50 ct head is fitted to the interpolated 2.00/3.00 ct stone, not to a
magnified casting; lip width, wall gauge and rear relief retain their own rules.
"""
import argparse
from functools import lru_cache
from importlib import import_module
from pathlib import Path

import numpy as np

pendant = import_module("build-bezel-pendants")
cad = pendant.cad
WEIGHTS = (100, 150, 200, 250, 300)
DEFAULT_OUTPUT = Path("/tmp/daniely-paired/heads/bezel")


@lru_cache
def calibrated_stone(cut, weight):
    return cad.stone(cut, weight)


def stone(cut, weight):
    if weight in cad.WEIGHTS:
        tri = calibrated_stone(cut, weight).copy()
    else:
        # The catalogue has direct workshop references at 2 and 3 ct. Keep the
        # 2 ct faceting intact and interpolate the three measured dimensions in
        # cube-root weight (linear dimensions scale with the cube root of mass).
        a, b = (calibrated_stone(cut, w) for w in (200, 300))
        t = (np.cbrt(weight)-np.cbrt(200)) / (np.cbrt(300)-np.cbrt(200))
        da, db = (np.ptp(stone, axis=(0,1)) for stone in (a, b))
        tri = a * ((1-t) + t*db/da)
    if cut == "princess":
        # The approved DANIELY princess bezel is set on point.
        x, y = tri[:,:,0].copy(), tri[:,:,1].copy()
        tri[:,:,0], tri[:,:,1] = (x-y)/np.sqrt(2), (x+y)/np.sqrt(2)
    return tri


def check_shell(tri, metal, faces, rear):
    # At the actual girdle height the outer wall interpolates between the two
    # authored shoulder rows. Test its polygon (including the closing seam)
    # against the original pavilion/crown contour at 2,048 actual azimuths.
    rows = metal.reshape(-1, pendant.SAMPLES, 3)
    z = .001
    k = next(k for k in range(len(rows)-1) if rows[k,0,2]<=z<=rows[k+1,0,2])
    t = (z-rows[k,0,2]) / (rows[k+1,0,2]-rows[k,0,2])
    outline = rows[k,:,:2]*(1-t) + rows[k+1,:,:2]*t
    edges = np.stack([outline, np.roll(outline, -1, axis=0)], axis=1)
    fitted_radii = cad.bearing.radii(edges, cad.RAYS)
    actual = cad.outline(tri)
    clearance = np.min(fitted_radii - actual)
    if clearance <= 0 or abs(tri[:,:,2].min()-rear-pendant.CULET_CLEARANCE) > 1.e-6:
        raise ValueError("The bezel crosses the outline or leaves the culet exposed")
    # Each edge belongs to two triangles, including the corner fillets and
    # the rear lip; there must be no capping face across the open back.
    lines = np.sort(np.stack([faces.ravel(),np.roll(faces,1,axis=1).ravel()],axis=1),axis=1)
    if not np.all(np.unique(lines, axis=0, return_counts=True)[1] == 2):
        raise ValueError("Open seam in bezel")
    if not (np.isfinite(metal).all() and np.isfinite(tri).all()):
        raise ValueError("Nonfinite coordinates in head")
    if np.linalg.norm(rows[-1,:,:2],axis=1).min() <= 0:
        raise ValueError("The open rear aperture has collapsed")
    return clearance


def export(cut, weight, dest):
    tri = stone(cut, weight)
    (mv, mf), _, _, rear, _ = pendant.bezel(tri, cut, weight)
    clearance = check_shell(tri, mv, mf, rear)
    # Compute symmetry registration from all girdle facets, including a heart
    # cleft or asymmetric pear, rather than taking the mean of facet vertices.
    sections = cad.section(tri, .001).reshape(-1,2)
    centre = (sections.min(axis=0) + sections.max(axis=0)) / 2
    mv[:,:2] -= centre
    tri[:,:,:2] -= centre
    gv, gf = np.unique(tri.reshape(-1,3), axis=0, return_inverse=True)
    gf = gf.reshape(-1,3)
    target = dest / cut / f"{weight}.npz"
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_suffix(".tmp.npz")
    np.savez_compressed(temporary, mv=mv.astype(np.float32), mf=mf.astype(np.int32),
                        gv=gv.astype(np.float32), gf=gf.astype(np.int32),
                        central_count=np.int32(len(gf)))
    temporary.replace(target)
    print(f"{cut} {weight/100:g}ct · radial wall margin {clearance:.3f} mm · culet "
          f"{-rear+gv[:,2].min():.3f} mm · {len(gf)} stone triangles",flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cut", choices=pendant.CUTS, nargs="+", default=pendant.CUTS)
    parser.add_argument("--weight", choices=WEIGHTS, nargs="+", type=int, default=WEIGHTS)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    for cut in args.cut:
        for weight in args.weight:
            export(cut, weight, args.out)
