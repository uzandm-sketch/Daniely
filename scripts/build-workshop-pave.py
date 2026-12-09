"""Extract the shoulder seats and finishing land from Daniel's EU54, 1.40 mm workshop STL."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import numpy as np
import vtk
from vtk.util import numpy_support as ns

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("stl", type=Path)
args = parser.parse_args()
reader = vtk.vtkSTLReader()
reader.SetFileName(str(args.stl))
reader.Update()
mesh = reader.GetOutput()
xyz = ns.vtk_to_numpy(mesh.GetPoints().GetData()).astype(float)
faces = ns.vtk_to_numpy(mesh.GetPolys().GetConnectivityArray()).reshape(-1, 3)
angle = np.rad2deg(np.arctan2(xyz[:, 0], xyz[:, 2]))
radius = np.hypot(xyz[:, 0], xyz[:, 2])
pitch = 1.660839
pitch_angle = 9.125

def words(a, dtype):
    return base64.b64encode(np.asarray(a, dtype=dtype).tobytes()).decode()

def extract(low, centre, high, rail, slope):
    position = np.column_stack(((angle-centre)*pitch/pitch_angle, xyz[:, 1],
                                radius-(rail+slope*(angle-centre))))
    # The seat and the U-shaped side apertures retain their full cut depth.
    # Only the solid stock beneath the cuts adapts to the catalogue's bore.
    bore = 8.5943-(rail+slope*(angle-centre))
    h = position[:, 2]
    h[:] = np.where(h > -.92, h, -.92+(h+.92)*(-1.6+.92)/(bore+.92))
    triangles = faces[np.all((angle[faces]>low-2)&(angle[faces]<high+2),axis=1)]
    source = vtk.vtkPolyData()
    points = vtk.vtkPoints()
    points.SetData(ns.numpy_to_vtk(position,deep=True))
    polygon = vtk.vtkCellArray()
    polygon.SetData(3,ns.numpy_to_vtkIdTypeArray(triangles.ravel().astype('int64'),deep=True))
    source.SetPoints(points)
    source.SetPolys(polygon)
    limits = [(low-centre)*pitch/pitch_angle,(high-centre)*pitch/pitch_angle]
    for sign,limit in zip((1,-1),limits):
        plane = vtk.vtkPlane()
        plane.SetOrigin(limit,0,0)
        plane.SetNormal(sign,0,0)
        clip = vtk.vtkClipPolyData()
        clip.SetInputData(source)
        clip.SetClipFunction(plane)
        clip.Update()
        source = clip.GetOutput()
    clean = vtk.vtkCleanPolyData()
    clean.SetInputData(source)
    clean.Update()
    simplify = vtk.vtkQuadricDecimation()
    simplify.SetInputData(clean.GetOutput())
    simplify.SetTargetReduction(.62)
    simplify.VolumePreservationOn()
    simplify.Update()
    u=simplify.GetOutput()
    p=ns.vtk_to_numpy(u.GetPoints().GetData()).copy()
    f=ns.vtk_to_numpy(u.GetPolys().GetConnectivityArray()).reshape(-1,3).copy()
    for limit in limits:
        p[np.abs(p[:,0]-limit)<.009,0]=limit
    # Boundary sequences drive the uninterrupted, manifold transition between
    # different triangulations of the workshop slit and the polished shank.
    edges=np.sort(np.concatenate([f[:,[0,1]], f[:,[1,2]], f[:,[2,0]]]),axis=1)
    ed,counts=np.unique(edges,axis=0,return_counts=True)
    boundary=ed[counts==1]
    loops=[]
    for limit in limits:
        edges=boundary[np.abs(p[boundary[:,0],0]-limit)<.003]
        adjacency={}
        for a,b in edges:
            adjacency.setdefault(a,[]).append(b)
            adjacency.setdefault(b,[]).append(a)
        assert all(len(neighbors)==2 for neighbors in adjacency.values())
        start=min(adjacency, key=lambda k:(p[k,1]-.9)**2+(p[k,2]+1.06)**2)
        loop=[start]
        while len(loop)<len(adjacency):
            options=adjacency[loop[-1]]
            next_id=options[0] if len(loop)==1 or options[0]!=loop[-2] else options[1]
            assert next_id not in loop
            loop.append(next_id)
        contour=p[loop,1:]
        signed=np.sum(contour[:,0]*np.roll(contour[:,1],-1)-contour[:,1]*np.roll(contour[:,0],-1))
        if signed<0:
            loop=loop[:1]+loop[:0:-1]
        loops.append([int(i) for i in loop])
    assert len(boundary)==sum(map(len,loops))
    return dict(position=words(np.rint(p*10000),'<i2'),indices=words(f,'<u2'),
                left=loops[0],right=loops[1])
# The final seat ends in the actual uncut land. Mirror it toward the head to
# form the first seat, keeping both ends of the row clean at every centre size.
out={'pitch':pitch,'diameter':1.4,'sourceSHA256':hashlib.sha256(args.stl.read_bytes()).hexdigest(),
     'cell':extract(67.375,71.9375,76.5,10.4284,-.00252),
     'end':extract(85.5,90.0625,96.75,10.3793,-.0039)}
target=Path(__file__).resolve().parents[1]/'lib/ring-studio/workshop-pave-section.json'
target.write_text(json.dumps(out,separators=(',',':'))+'\n')
