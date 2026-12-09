"""Polish the four upper ogives on the approved tapered round 4 ct preview.

python pointe-ronde-4ct.py catalogue-template.npz previous.ogv refined.ogv
"""
import argparse,gzip,struct
from pathlib import Path
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra,connected_components
from scipy.spatial import cKDTree


def read_mesh(path):
    data=gzip.decompress(path.read_bytes())
    magic,n,ni,ng=struct.unpack_from('<4sIII',data)
    if (magic,n,ni,ng)!=(b'DN3D',23505,140982,1392):
        raise ValueError('Expected the Daniely round 4 ct mounting before polishing the tips')
    metal=np.frombuffer(data,'<f4',6*n,16).reshape(-1,6).copy()
    faces=np.frombuffer(data,'<u2',ni,16+24*n).reshape(-1,3).copy()
    gem=data[(16+24*n+2*ni+3)//4*4:]
    return metal,faces,gem


def write_mesh(path,metal,faces,gem):
    n=len(metal)
    if n>65535: raise ValueError('Native viewer supports 16-bit indices on this asset')
    raw=struct.pack('<4sIII',b'DN3D',n,faces.size,len(gem)//24)+metal.astype('<f4').tobytes()+faces.astype('<u2').tobytes()
    path.write_bytes(gzip.compress(raw+bytes(-len(raw)%4)+gem,mtime=0))


def mesh_edges(f):
    return np.unique(np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),axis=1),axis=0,return_counts=True)


def rings(v,f):
    edge,count=mesh_edges(f)
    adjacency=coo_matrix((np.ones(len(edge)),edge.T),shape=(len(v),len(v))).tocsr()
    level=dijkstra(adjacency,directed=False,indices=np.unique(edge[count==1]),min_only=True,unweighted=True).astype(int)
    rows=[]
    for h in range(level.max()):
        ids=np.flatnonzero(level==h)
        ne={i:[] for i in ids}
        for a,b in edge[(level[edge]==h).all(1)]:
            ne[a].append(b);ne[b].append(a)
        at_seam=ids[np.abs(v[ids,1])<.0002]
        a=at_seam[np.argmax(v[at_seam,0])]
        row=[a,max(ne[a],key=lambda b:v[b,1])]
        while len(row)<len(ids):row.append(next(i for i in ne[row[-1]] if i!=row[-2]))
        if len(set(row))!=48 or row[0] not in ne[row[-1]]: raise ValueError('Unrecognised donor net')
        rows.append(row)
    return np.array(rows),int(np.flatnonzero(level==level.max())[0]),level


def unit(v):
    return v/np.maximum(1e-12,np.linalg.norm(v,axis=-1,keepdims=True))


def upper_patch(grid,peak):
    # Preserve the folded nose and bearing. Remove the 0.040 mm outward
    # swelling in the heel that interrupts its polished outer silhouette.
    g=grid.copy()
    angle=np.arange(48)*2*np.pi/48
    phase=np.clip((g[:,:,2]-.01)/.94,0,1)
    g[:,:,0]-=.0405*np.maximum(0,np.cos(angle))**2*np.sin(np.pi*phase)**2
    # Add reflected rows beyond the pole for a continuous tangent at the cap.
    ext=np.concatenate([g,np.repeat(peak[None,None,:],48,axis=1),np.roll(g[-1:-5:-1],24,axis=1)])
    # Keep rounded outer highlights and restore symmetric optics on the two flanks.
    ext=(ext+ext[:,(-np.arange(48))%48,:]*[1,-1,1])/2
    az=np.arange(49)
    long=CubicSpline(az,np.concatenate([ext,ext[:,:1]],axis=1),axis=1,bc_type='periodic')
    u=np.arange(96)*.5
    def spline(du):
        ar=long(u,nu=du)
        return CubicSpline(np.arange(len(ext)),ar,axis=0)
    xyz=spline(0);around=spline(1)
    levels=np.arange(3,31,.5)
    points=xyz(levels)
    normals=unit(np.cross(around(levels),xyz(levels,nu=1)))
    pole_n=unit(normals[-1].mean(0))
    return points,normals,pole_n


def refine(source,dest,template):
    metal,faces,gem=read_mesh(source)
    with np.load(template) as d:
        donor=d['vertices_mm'].astype(float);df=d['faces'].astype(int)
    grid,peak,level=rings(donor,df)
    keep=np.ones(len(faces),dtype=bool)
    blocks=[];new_faces=[]
    count=len(metal)
    edges=faces[:,[0,1,2]].ravel(),faces[:,[1,2,0]].ravel()
    _,groups=connected_components(coo_matrix((np.ones(faces.size),edges),shape=(len(metal),)*2),directed=False)
    protected=metal.copy()
    for label in np.unique(groups):
        ids=np.flatnonzero(groups==label);p=metal[ids,:3].astype(float)
        if not (8.5<p[:,2].min()<8.9 and 17.0<p[:,2].max()<17.2):continue
        outward=np.sign(p[:,:2].mean(0))/np.sqrt(2)
        basis=np.array([[*outward,0],[-outward[1],outward[0],0],[0,0,1.]])
        local=p@basis.T;offset=np.array([local[:,0].max()-donor[:,0].max(),0,local[:,2].max()-donor[:,2].max()])
        dd,ii=cKDTree(local).query(donor+offset)
        if np.max(dd[level>=3])>.0001: raise ValueError('Tip does not match template for this mounting')
        ii=ids[ii]; coords=metal[ii,:3]@basis.T-offset
        # Preserve vertices up to and including the seam; regenerating the cap
        # from the exact local donor avoids fitting arbitrary colours or pixels.
        points,nn,pole_n=upper_patch(coords[grid],coords[peak])
        is_upper=np.zeros(len(metal),bool);is_upper[ii[level>=3]]=True
        keep&=~(is_upper[faces].all(1))
        original=metal[ii[grid[3]],3:]@basis.T
        if (original*nn[0,::2]).sum()/48<.6:raise ValueError('Surface orientation')
        rows=[];block=[]
        for j,(points_row,norm_row) in enumerate(zip(points,nn)):
            if j==0:
                rows.append(ii[grid[3]])
                continue
            ids_row=[]
            for k,(point,nrm) in enumerate(zip(points_row,norm_row)):
                u=(j+6)/2
                v=np.r_[(point+offset)@basis,nrm@basis]
                if j%2==0 and k%2==0:
                    ix=ii[grid[int(u),k//2]];metal[ix]=v
                else:
                    ix=count+len(block);block.append(v)
                ids_row.append(ix)
            rows.append(np.array(ids_row))
        for r,(a,b) in enumerate(zip(rows,rows[1:])):
            for k in range(len(a)):
                q=(k+1)%len(a)
                if r==0:new_faces.extend([[a[k],a[q],b[2*k+1]],[a[q],b[2*q],b[2*k+1]],[a[k],b[2*k+1],b[2*k]]])
                else:new_faces.extend([[a[k],a[q],b[q]],[a[k],b[q],b[k]]])
        apex=ii[peak];metal[apex,3:]=pole_n@basis
        new_faces.extend([[rows[-1][i],rows[-1][(i+1)%96],apex] for i in range(96)])
        blocks.append(np.array(block));count+=len(block)
    if len(blocks)!=4:raise ValueError('Expected four claws')
    f=np.concatenate([faces[keep],new_faces]);m=np.vstack([metal,*blocks])
    _,counts=mesh_edges(f)
    if not np.all(counts==2):raise ValueError('Mesh no longer closed')
    face_norm=np.cross(m[f[:,1],:3]-m[f[:,0],:3],m[f[:,2],:3]-m[f[:,0],:3])
    added=face_norm[len(faces[keep]):]
    inverted=(added*m[f[len(faces[keep]):],3:].mean(1)).sum(1)<-1.e-9
    if np.any(inverted):raise ValueError(f'{inverted.sum()} inverted cap triangles')
    diff=np.linalg.norm((metal-protected)[:,:3],axis=1)
    print('vertices, triangles:',len(m),len(f),'maximum adjustment on original stations:',diff.max(),'mm')
    write_mesh(dest,m,f,gem)


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    for k in ['template','source','output']:cli.add_argument(k,type=Path)
    a=cli.parse_args();refine(a.source,a.output,a.template)
