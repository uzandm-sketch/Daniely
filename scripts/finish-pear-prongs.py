"""Finish the two lower claws of the original pear render mountings in DN3D."""
import argparse
from pathlib import Path
import runpy
import struct

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

mesh_tools = runpy.run_path(str(Path(__file__).with_name('build-solitaire-assets.py')))


def finish(source, destination):
    data = source.read_bytes()
    magic, n, nindices, nfacets = struct.unpack_from('<4sIII', data)
    assert magic == b'DN3D'
    points = np.frombuffer(data, '<f4', count=n*6, offset=16).reshape(-1,6)[:,:3].astype(float)
    faces = np.frombuffer(data, '<u2', count=nindices, offset=16+24*n).reshape(-1,3)
    gem_offset = (16+24*n+2*nindices+3)//4*4
    diamond = np.frombuffer(data, '<f4', count=nfacets*6, offset=gem_offset).reshape(-1,6)[:,:3]
    centre = (diamond.min(axis=0) + diamond.max(axis=0))[:2]/2
    widest = diamond[diamond[:,0]==diamond[:,0].max(),2]
    girdle = float(widest.max()+widest.min())/2

    # Select the two independent side claws. Retain the tip guard, gallery rail
    # and shank at their original coordinates. The diamond is copied byte-for-byte.
    unique, inverse = np.unique(points.round(4),axis=0,return_inverse=True)
    triangles = inverse[faces]
    graph = coo_matrix((np.ones(triangles.size),(triangles.ravel(),np.roll(triangles,1,axis=1).ravel())),shape=(len(unique),)*2)
    _, labels = connected_components(graph,directed=False)
    labels = labels[inverse]
    sides = []
    for label in set(labels):
        group = points[labels==label]
        if group[:,2].max() > girdle and group[group[:,2].argmax(),1] > centre[1]:
            sides.append(label)
    assert len(sides)==2
    vertices, new_faces = mesh_tools['finish_corner_claws'](
        points,faces,np.isin(labels,sides),centre,girdle,diamond.reshape(-1,3,3),
        points,'pear',corners=((1,1),(-1,1)))
    cross,_ = mesh_tools['normals'](vertices[new_faces])
    normals = np.zeros_like(vertices)
    for col in range(3):
        np.add.at(normals,new_faces[:,col],cross)
    normals /= np.maximum(np.linalg.norm(normals,axis=1,keepdims=True),1.e-12)
    assert len(vertices) < 65536
    pad = bytes((-new_faces.size*2)%4)
    destination.write_bytes(struct.pack('<4sIII',b'DN3D',len(vertices),new_faces.size,nfacets)
                            + np.c_[vertices,normals].astype('<f4').tobytes()
                            + new_faces.astype('<u2').tobytes()+pad+data[gem_offset:])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source_dir',type=Path,help='Directory of original pear DN3D mountings')
    parser.add_argument('output_dir',type=Path)
    args = parser.parse_args()
    args.output_dir.mkdir(parents=True,exist_ok=True)
    for weight in (100,150,200,300,400):
        name = f'{weight}.bin'
        finish(args.source_dir/name,args.output_dir/name)
