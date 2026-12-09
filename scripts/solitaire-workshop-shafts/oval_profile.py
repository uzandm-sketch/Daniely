"""Rebuild an oval mounting's four finished stems from its decoded 9434 geometry.

python scripts/solitaire-workshop-shafts/oval_profile.py weight before.bin after.bin
The input is the mounted, ogive-tipped model including that carat's basket recipe.
"""
import argparse
import gzip
import struct
from pathlib import Path

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import ConvexHull

from shaft_loft import make, section


# Follow the increase in gold wire used on the five workshop round calibres.
# Only the transverse gauge is inherited. The rise, splay, stone bearing and
# four local directions are all measured independently on the actual oval.
WIRE_SCALES = {100: 1., 150: 1.23/1.12, 200: 1.26/1.12,
               300: 1.33/1.12, 400: 1.42/1.12}


class OvalProfile:
    def __init__(self, path, weight):
        data = gzip.decompress(path.read_bytes())
        tag, vertex_count, index_count, gem_count = struct.unpack_from("<4sIII", data)
        if tag != b"DN3D":
            raise ValueError("Expected the decoded, ogive-tipped mounting")
        vertices = np.frombuffer(data, "<f4", 6*vertex_count, 16).reshape(-1,6)[:,:3]
        index_offset = 16+24*vertex_count
        faces = np.frombuffer(data, "<u2", index_count, index_offset).reshape(-1,3)
        gem = np.frombuffer(data, "<f4", gem_count*6,
                            (index_offset + 2*index_count + 3)//4*4).reshape(-1,6)[:,:3]
        graph = coo_matrix((np.ones(faces.size), (faces.ravel(),faces[:,[1,2,0]].ravel())),
                           shape=(vertex_count,vertex_count))
        count, groups = connected_components(graph, directed=False)
        if count != 6:
            raise ValueError("Expected four separate shafts, a rail and a band")
        pieces = [vertices[groups == i] for i in range(count)]
        band, = [p for p in pieces if p[:,2].min() < 0]
        rail, = [p for p in pieces if p[:,2].min() > band[:,2].max()]
        stem_groups = [i for i, p in enumerate(pieces) if self.is_stem(p)]
        if len(stem_groups) != 4:
            raise ValueError("Expected four workshop oval claw components")
        planes = np.unique(ConvexHull(gem.astype(float)).equations.round(8),axis=0)
        shafts = [pieces[i] for i in stem_groups]
        first_contact = min(p[np.max(p @ planes[:,:3].T+planes[:,3],axis=1) < .025,2].min()
                            for p in shafts)
        rail_centre = (rail[:,2].min()+rail[:,2].max())/2
        self.width_scale = WIRE_SCALES[weight]
        self.tip_clearance = .025
        # These two bearings reach the pavilion within 0.3 mm above the rail
        # centre. Follow the external native profile there so this deep seat
        # cannot pull the visible wall inward. Include both ends of the native
        # triangles crossing the stitch when shaping the external upper bank.
        self.follow_outer = first_contact - rail_centre < .35
        self.cap_margin = 1.0 if self.follow_outer else .16*self.width_scale
        base = min(p[:,2].min() for p in shafts)
        head = min(p[:,2].max() for p in shafts)
        exit_height = band[:,2].max()
        self.seam = first_contact-.085*self.width_scale
        # Outer widths follow the same long, shallow taper to the centre of
        # the gallery for every diamond. Some large or deep ovals touch their
        # bearing below the girdle, so the top seam is fitted separately.
        source = [9.0713,10.18,13.73,14.62,14.743]
        target = [base,exit_height,self.seam,head-.135*self.width_scale,head]
        height_map = PchipInterpolator(source,target)
        self.z = lambda station: float(height_map(station))
        self.u = PchipInterpolator(target,source)
        self.width_station = lambda z: (10.18 + (12.90-10.18)*(z-exit_height)/(rail_centre-exit_height))
        # Calibrate flank growth on the external side of the actual upper
        # bank. Stone-contact vertices are excluded by shaft_loft.
        triangle = vertices[faces[groups[faces[:,0]]==stem_groups[0]]]
        outline = section(triangle,self.seam)
        radial = self.axis(shafts[0])
        tangent = np.array([-radial[1],radial[0]])
        available = np.ptp(outline[:,:2] @ tangent)
        design = np.interp(self.width_station(self.seam),
                           [12.9,13.16,13.38,13.59,13.79],[1.013,.995,.974,.951,.924])*self.width_scale
        self.cap_gain = float(np.clip((design/available-1)/.341,0,1.45))
        self.offset = .30*self.width_scale
        self.sides = 72
        self.steps = 62

    @staticmethod
    def is_stem(points):
        return 7 < points[:,2].min() < 10 and np.ptp(points[:,2]) > 3

    def axis(self, points):
        # The oval's corner is oblique. The original crown and bearing define
        # its azimuth; forcing 45 degrees displaces the upper flanks.
        near = points[np.abs(points[:,2]-(self.seam+.2))<.38,:2]
        centre = (near.min(0)+near.max(0))/2
        return centre/np.linalg.norm(centre)


if __name__ == "__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("weight",type=int,choices=WIRE_SCALES)
    cli.add_argument("source",type=Path)
    cli.add_argument("output",type=Path)
    args=cli.parse_args()
    make(args.source,args.output,OvalProfile(args.source,args.weight))
