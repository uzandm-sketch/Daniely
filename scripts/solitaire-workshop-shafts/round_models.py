"""Rebuild the approved 9434 round shaft at the five catalogue sizes.

Starting with the five finished viewer mountings (see exporter-monture.mjs),
run this script with the input and output directories. Output DN3D files use
the catalogue coordinates in mm and retain the original stone for each size.
"""
import argparse
import gzip
from pathlib import Path
import struct

import numpy as np
from scipy.interpolate import PchipInterpolator

from shaft_loft import make


ROOT = Path(__file__).resolve().parents[2]
WORKSHOP = ROOT / "design/references/raccords-griffes-pave"
# Exact relief of the approved head. The 1 ct is the same fitted surface and
# the remaining gauges follow the actual wire of each Matrix 9434 workshop CAD.
CALIBRES = {100: 1.12, 150: 1.23, 200: 1.26, 300: 1.33, 400: 1.42}


class RoundShaft:
    def __init__(self, source, weight):
        data = gzip.decompress(source.read_bytes())
        magic, count, n_indices, n_gem = struct.unpack_from("<4sIII", data)
        if magic != b"DN3D" or not count or n_indices % 3:
            raise ValueError("Expected a placed workshop mounting")
        metal = np.frombuffer(data, "<f4", count*6, 16).reshape(-1,6)
        gem_offset = (16+24*count+2*n_indices+3)//4*4
        gem = np.frombuffer(data, "<f4", n_gem*6, gem_offset).reshape(-1,6)
        # All five 9434s preserve the original ring and continuous gallery as
        # independent components; use their triangles to find physical planes.
        from scipy.sparse import coo_matrix
        from scipy.sparse.csgraph import connected_components
        faces = np.frombuffer(data, "<u2", n_indices, 16+24*count).reshape(-1,3)
        edges = faces.ravel(), faces[:,[1,2,0]].ravel()
        labels = connected_components(coo_matrix((np.ones(faces.size), edges),
                                      shape=(count,count)), directed=False)[1]
        pieces = [metal[labels == i,:3] for i in np.unique(labels)]
        ring, = [p for p in pieces if p[:,2].min() < 0]
        rail, = [p for p in pieces if np.ptp(p[:,2]) < 2 and len(p) > 100]
        stems = [p for p in pieces if p is not ring and p is not rail]
        if len(stems) != 4:
            raise ValueError("Expected four independent workshop prongs")
        self.bottom, self.apex = stems[0][:,2].min(), stems[0][:,2].max()
        self.width_scale = CALIBRES[weight]/CALIBRES[100]
        self.offset = .346*self.width_scale
        self.sides, self.steps = (112,84) if weight == 100 else (80,72)
        self.cap_gain = 1.
        self.z = self.u = lambda value: value
        if weight == 100:
            return
        # Locate equivalent levels on the finished stone, rail and band. In
        # particular the gallery-to-girdle distance is not linear in carats.
        radii = np.linalg.norm(gem[:,:2],axis=1)
        girdle = np.median(gem[radii >= radii.max()*.999,2])
        levels = [9.07, 10.185, 12.43135, 13.37089, 13.905852, 14.742]
        placed = [self.bottom, ring[:,2].max(), rail[:,2].min(), rail[:,2].max(), girdle, self.apex]
        self.z = PchipInterpolator(levels,placed)
        self.u = PchipInterpolator(placed,levels)
        # Quantify exterior metal required at the bearing: it depends on the
        # original ogive width, rather than an arbitrary multiplier per carat.
        from shaft_loft import section
        stem = stems[0]
        axis = self.axis(stem)
        tangent = np.array([-axis[1],axis[0]])
        component = labels[np.argmin(np.linalg.norm(metal[:,:3]-stem[0],axis=1))]
        prong_faces = faces[labels[faces[:,0]] == component]
        xy = section(metal[prong_faces,:3],self.z(13.73))[:,:2]
        width = np.ptp(xy @ tangent)
        self.cap_gain = max(0.,(self.width_scale*.93/width-1)/.341)

    def is_stem(self, positions):
        return (abs(positions[:,2].min()-self.bottom)<.025
                and abs(positions[:,2].max()-self.apex)<.025)

    @staticmethod
    def axis(positions):
        return np.sign(np.mean(positions[:,:2],axis=0))/np.sqrt(2.)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--weight", type=int, choices=CALIBRES)
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    for weight in ([args.weight] if args.weight else CALIBRES):
        source = args.original / f"{weight}.bin"
        profile = RoundShaft(source,weight)
        if weight == 400:
            # The archived 4 ct tip trial corrected the exposed ogive elbow.
            # Its original bearing and contact with the diamond are protected.
            import runpy
            import tempfile
            with tempfile.TemporaryDirectory() as folder:
                tips = Path(folder)/"tips.bin"
                recipe=runpy.run_path(str(WORKSHOP/"pointe-ronde-4ct.py"))
                recipe["refine"](source,tips,WORKSHOP.parent/"griffes-ogive-4ct-apercu.npz")
                make(tips,args.output/f"{weight}.bin",profile)
        else:
            make(source,args.output/f"{weight}.bin",profile)


if __name__ == "__main__":
    main()
