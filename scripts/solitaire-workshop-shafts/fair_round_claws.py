"""Generate the exterior claw finish of the round atelier solitaire from its DN3S masters."""
from pathlib import Path
import gzip
import struct

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import spsolve
from scipy.spatial import ConvexHull
from shaft_loft import section

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "public/models/solitaire-workshop-shafts-v1/round"
DEST = ROOT / "public/models/round-claw-finish-v1"
GAUGES = {100:1.12, 150:1.23, 200:1.26, 300:1.33, 400:1.42}
# Outer meridian of the approved 1 ct trial, registered to its bridge, girdle and tip.
HEIGHTS = [12.22,12.4,12.65,12.95,13.25,13.55,13.8,14,14.2,14.35,14.48,14.58,14.65,14.7,14.73,14.7428]
OUTER = PchipInterpolator(HEIGHTS,[3.63,3.726,3.765,3.779,3.775,3.754,3.727,3.682,3.6,3.493,3.346,3.186,3.024,2.878,2.73,2.59])


def smooth(x):
    x=np.clip(x,0,1)
    return x*x*x*(10-15*x+6*x*x)


def unit(v):
    return v/np.maximum(np.linalg.norm(v,axis=1)[:,None],1e-12)


def load(weight):
    data=gzip.decompress((SOURCE/f"{weight}.bin").read_bytes())
    tag,n,ni,ng=struct.unpack_from("<4sIII",data)
    if tag!=b"DN3S":
        raise ValueError("Expected the atelier round mounting")
    def unpack(offset,count,stride,dtype):
        planar=np.frombuffer(data,"u1",count*stride,offset).reshape(stride,count)
        return planar.T.copy().view(dtype).reshape(count,-1)
    metal=unpack(16,n,24,"<f4").astype(float)
    faces=unpack(16+24*n,ni//3,6,"<u2").astype(int)
    gems=unpack((16+n*24+2*ni+3)//4*4,ng,24,"<f4")[:,:3]
    edges=(faces.ravel(),faces[:,[1,2,0]].ravel())
    graph=coo_matrix((np.ones(faces.size),edges),shape=(n,n))
    _,labels=connected_components(graph,directed=False)
    return metal,faces,gems,labels


def diffuse(points,values,faces,time):
    a,b,c=(points[faces[:,i]] for i in range(3))
    area=np.maximum(np.linalg.norm(np.cross(b-a,c-a),axis=1),1e-12)
    mass=np.zeros(len(points)); row=[]; col=[]; weights=[]
    for j in range(3):
        i,a,b=faces[:,j],faces[:,(j+1)%3],faces[:,(j+2)%3]
        np.add.at(mass,i,area/6)
        cot=((points[a]-points[i])*(points[b]-points[i])).sum(1)/area/2
        row.extend([a,b]);col.extend([b,a]);weights.extend([cot,cot])
    matrix=coo_matrix((np.concatenate(weights),(np.concatenate(row),np.concatenate(col))),shape=(len(points),len(points))).tocsr()
    laplace=diags(np.asarray(matrix.sum(1)).ravel())-matrix
    density=diags(mass)
    return spsolve((density+time*laplace).tocsc(),density@values)


def fair(weight, reference):
    metal,faces,gems,labels=load(weight)
    original=metal.copy()
    groups=[np.flatnonzero(labels==i) for i in np.unique(labels)]
    ring,=[q for q in groups if metal[q,2].min()<0]
    rail,=[q for q in groups if np.ptp(metal[q,2])<2]
    stems=[q for q in groups if q is not ring and q is not rail]
    assert len(stems)==4
    radii=np.linalg.norm(gems[:,:2],axis=1)
    girdle=np.median(gems[radii>=radii.max()*.999,2])
    planes=np.unique(ConvexHull(gems).equations.round(7),axis=0)
    scale=GAUGES[weight]/GAUGES[100]
    last_ref=None
    for ids in stems:
        v=original[ids,:3];h=v[:,2]
        f=np.searchsorted(ids,faces[labels[faces[:,0]]==labels[ids[0]]])
        bridge=[metal[rail,2].min(),metal[rail,2].max()]
        marks=[h.min(),metal[ring,2].max(),*bridge,girdle,h.max()]
        ref_marks=[9.07134,10.19437,12.43135,13.37089,13.905667,14.74275]
        forward=PchipInterpolator(ref_marks,marks);invert=PchipInterpolator(marks,ref_marks)
        canonical=h if weight==100 else invert(h)
        axis=v[canonical>13,:2].mean(0);axis/=np.linalg.norm(axis)
        side=np.array([-axis[1],axis[0]])
        levels=np.r_[np.arange(12.15,14.69,.009),np.arange(14.69,14.7427,.0015),14.742749]
        actual=levels if weight==100 else forward(levels)
        actual=actual[actual<h.max()-1e-7]
        actual=np.r_[actual,h.max()-1e-7]
        Z=actual if weight==100 else invert(actual)
        profile=[]
        for z in actual:
            xy=section(v[f],z)[:,:2];r=xy@axis;s=xy@side
            profile.append([r.min(),r.max(),s.min(),s.max()])
        lo,hi,ll,rr=[np.interp(h,actual,column) for column in np.array(profile).T]
        mid=(lo+hi)/2;cy=(rr+ll)/2;radial=v[:,:2]@axis;transverse=v[:,:2]@side
        angle=np.arctan2((transverse-cy)/np.maximum((rr-ll)/2,1e-5),(radial-mid)/np.maximum((hi-lo)/2,1e-5))
        c,s=np.cos(angle),np.sin(angle)
        amount=smooth((canonical-12.35)/.63)*(1-smooth((canonical-14.65)/.09))
        exposed=smooth((c+.7)/1.1)
        # Fix every face that can meet the centre, including the interior of each triangle.
        distances=v@planes[:,:3].T+planes[:,3]
        gap=np.minimum(np.minimum(distances[f[:,0]],distances[f[:,1]]),distances[f[:,2]]).max(1)
        safe=distances.max(1)
        for j in range(3):np.minimum.at(safe,f[:,j],gap)
        amount*=smooth((safe/scale-.012)/.095)
        target=OUTER(np.clip(canonical,12.15,14.7428))
        # Register radial relief against the actual outer surface of this weight.
        if weight!=100:
            target=hi+scale*(target-np.interp(canonical,reference[0],reference[1]))
        radial_change=(target-hi)*np.maximum(0,(c+1)/2)**.9+((hi-mid)*c+mid-radial)*.72
        tangent_change=(cy+(rr-ll)*s/2-transverse)*.72
        shift=axis*radial_change[:,None]+side*tangent_change[:,None]
        P=v.copy();P[:,:2]+=shift*(exposed*amount)[:,None]
        P+=(amount*(.25+.75*exposed))[:,None]*(diffuse(P,P,f,.009*scale**2)-P)
        A=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])
        B=np.cross(P[f[:,1]]-P[f[:,0]],P[f[:,2]]-P[f[:,0]])
        if not np.all((A*B).sum(1)>0) or not np.array_equal(P[f[gap<=.012*scale]],v[f[gap<=.012*scale]]):
            raise ValueError(f"Invalid claw or bearing at {weight}")
        normals=np.zeros_like(v);face=unit(B)
        for j in range(3):
            e=unit(P[f[:,(j+1)%3]]-P[f[:,j]]);u=unit(P[f[:,(j+2)%3]]-P[f[:,j]])
            np.add.at(normals,f[:,j],np.arccos(np.clip((e*u).sum(1),-1,1))[:,None]*face)
        normals=unit(normals);old=original[ids,3:]
        normals[(normals*old).sum(1)<0]*=-1
        normals=unit(diffuse(P,normals,f,.005*scale**2));mix=(amount*smooth((c+.9)/.9))[:,None]
        metal[ids,3:]=np.where(mix>0,unit((1-mix)*old+mix*normals),old);metal[ids,:3]=P
        last_ref=(Z,np.array(profile)[:,1])
    # Byte-planar signed deltas compress long untouched runs to a few bytes.
    quant=np.rint((metal-original)*np.array([30000]*3+[12000]*3))
    assert np.abs(quant).max()<32767
    body=quant.astype("<i2").view("u1").reshape(len(metal),12).T.tobytes()
    data=struct.pack("<4sIII",b"DRF1",weight,len(metal),faces.size)+body
    out=DEST/f"{weight}.bin";out.write_bytes(gzip.compress(data,compresslevel=9,mtime=0))
    print(weight,len(out.read_bytes()),flush=True)
    return last_ref


if __name__=="__main__":
    DEST.mkdir(exist_ok=True)
    ref=fair(100,None)
    for weight in [150,200,300,400]:fair(weight,ref)
