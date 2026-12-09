"""Pack the review meshes, sharing identical chain links, clutches and topologies."""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np

QUANT = 250  # one unit is four microns
CUTS = ('round','oval','pear','marquise','emerald','princess','asscher','radiant','cushion','heart')
WEIGHTS = (100,150,200,250,300)


def weld(vertices, faces):
    rounded = np.rint(vertices * 10000).astype(np.int32)
    _, first, inverse = np.unique(rounded, axis=0, return_index=True, return_inverse=True)
    order = np.argsort(first)
    remap = np.argsort(order)
    return vertices[first[order]], remap[inverse][faces]


class Geometry:
    def __init__(self):
        self.binary = bytearray()
        self.topologies = []
        self.prototypes = []
        self.shapes = {}
        self.topology_ids = {}
        self.indexes = {}
        self.anchor_indices = {}
        self.max_error = 0

    def stream(self, array):
        offset = len(self.binary)
        self.binary.extend(array.tobytes())
        return offset

    def topology(self, faces):
        faces = np.asarray(faces,dtype='uint32')
        key = faces.tobytes()
        if key not in self.topology_ids:
            tid = len(self.topologies)
            self.topology_ids[key] = tid
            n = int(faces.max())+1
            size = 2 if n <= 65535 else 4
            delta = np.diff(faces, axis=0,prepend=np.zeros((1,3),dtype='uint32')).T.astype('<u'+str(size))
            self.topologies.append([self.stream(delta), len(faces), size])
        return self.topology_ids[key]

    def part(self, vertices, faces, normals=None):
        vertices = np.asarray(vertices,dtype='float64')
        tid = self.topology(faces)
        if tid not in self.anchor_indices:
            d = vertices-vertices[0]
            a = int(np.argmax((d*d).sum(axis=1)))
            b = int(np.argmax(np.linalg.norm(np.cross(d[a],d),axis=1)))
            self.anchor_indices[tid] = a,b
        a,b = self.anchor_indices[tid]
        center = vertices.mean(axis=0)
        x = vertices[a]-vertices[0]
        z = np.cross(x,vertices[b]-vertices[0])
        if min(np.linalg.norm(x),np.linalg.norm(z)) < 1e-7:
            basis=np.eye(3)
        else:
            x/=np.linalg.norm(x);z/=np.linalg.norm(z)
            basis=np.array([x,np.cross(z,x),z])
        local=(vertices-center)@basis.T
        selected=None
        for ix, candidate in self.indexes.get((tid,len(vertices)),[]):
            if np.max(abs(local[::max(1,len(local)//19)]-candidate[::max(1,len(local)//19)]))>.004:
                continue
            if np.max(abs(local-candidate))<=.004:
                selected=ix
                break
        if selected is None:
            q=np.rint(local*QUANT).astype('int32')
            if np.max(np.abs(q))>32766:raise ValueError("Review geometry exceeds local bounds")
            canonical=q.astype(float)/QUANT
            selected=len(self.prototypes)
            delta=np.diff(q,axis=0,prepend=np.zeros((1,3),dtype='int32')).T.astype('<i2')
            offset = self.stream(delta)
            normal_offset = -1
            if normals is not None:
                local_n = np.clip(np.asarray(normals) @ basis.T, -1, 1)
                normal_offset = self.stream(np.rint(local_n*127).T.astype('int8'))
            self.prototypes.append([tid,offset,len(q),normal_offset])
            self.indexes.setdefault((tid,len(vertices)),[]).append((selected,canonical))
        else:
            canonical=next(v for ix,v in self.indexes[(tid,len(vertices))] if ix==selected)
        recon=canonical@basis+center
        self.max_error=max(self.max_error,float(np.abs(recon-vertices).max()))
        return [selected,*np.round(basis.ravel(),7).tolist(),*np.round(center,5).tolist()]

    def model(self,file):
        with np.load(file) as src:
            mv,mf,gv,gf=(src[k] for k in ('mv','mf','gv','gf'))
            cc=int(src['central_count'])
            assert 0<cc<=len(gf)
            hv,hf=int(src['head_metal_vertices']),int(src['head_metal_faces'])
            normals=src['mn'] if 'mn' in src else None
            ranges=[(0,hv,0,hf),*src['hardware_ranges']]
            assert sum(int(row[3]) for row in ranges)==len(mf)
            metals=[]
            for start,n,first,count in ranges:
                vi=slice(start,start+n)
                metals.append(self.part(mv[vi],mf[first:first+count]-start,normals[vi] if normals is not None else None))
            gems=[]
            for faces in (gf[:cc],gf[cc:]):
                if len(faces):
                    # Keep the central diamond first so it can use its approved crown exposure.
                    vertices,faces=weld(gv[faces].reshape(-1,3),np.arange(len(faces)*3).reshape(-1,3))
                    gems.append(self.part(vertices,faces))
            return {'m':metals,'g':gems,'r':int(src['head_rotation_deg']),'h':np.round(src['head_bounds'],4).ravel().tolist(),'b':np.round(np.array([mv.min(0),mv.max(0)]),4).ravel().tolist()}

    def save(self,file):
        meta={'q':QUANT,'top':self.topologies,'geo':self.prototypes,'models':self.shapes}
        header=json.dumps(meta,separators=(',',':')).encode()
        with open(file,'wb') as dst:
            with gzip.GzipFile(fileobj=dst,mode='wb',compresslevel=7,mtime=0) as z:
                z.write(len(header).to_bytes(4,'little')); z.write(header);z.write(self.binary)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('models',type=Path);parser.add_argument('output',type=Path)
    parser.add_argument('--available', action='store_true')
    args=parser.parse_args()
    geo=Geometry()
    for style in ('halo','bezel'):
        for cut in CUTS:
            for w in WEIGHTS:
                for kind in ('ear','bracelet'):
                    f=args.models/kind/style/cut/(str(w)+'.npz')
                    if not f.exists() and args.available:continue
                    geo.shapes['/'.join((kind,style,cut,str(w)))]=geo.model(f)
    assert geo.shapes and geo.max_error<.008
    geo.save(args.output)
    print(len(geo.shapes),'models,',len(geo.prototypes),'shared meshes, maximum reconstruction error',round(geo.max_error,5),'mm;',args.output.stat().st_size,'bytes.',flush=True)

if __name__=='__main__':
    main()
