"""Produce the catalogue halo pendants in physical mm, using the existing pendant centre stones.

Each binary contains a gold mesh followed by a triangle soup with the centre stone first.
The final two connected groups of links are the original catalogue Forza chain. No
part of the centre diamond is reshaped for a lower basket or a larger face-up view.
"""
from functools import lru_cache
from importlib import import_module
from pathlib import Path
import argparse
import gzip
import json
import os
import struct

import numpy as np
from scipy.spatial import cKDTree

setting = import_module("fancy-halo-settings")
cad = setting.cad
ROOT = setting.SITE
OUT = ROOT / 'public/models/pendant-fancy-halo'
META = ROOT / 'lib/fancy-halo-geometry.json'
CUTS = ('pear','marquise','emerald','princess','asscher','radiant','cushion','heart')
TAU = 2*np.pi
ANGLES = np.arange(800)*TAU/800
RAYS = np.column_stack((np.cos(ANGLES),np.sin(ANGLES)))
MELEE = 1.25
BACK_CLEARANCE = .25
DISPLAY_SHIFT = 3.3


def source_stone(cut, weight):
    path = ROOT / f'public/models/pendant-{cut}/{weight}.bin'
    if cut == 'marquise':
        _, _, stone = cad.read_dn3d(path)
    else:
        _, _, stone = setting.decode(path)
    p = stone[:, :3]
    xyz = np.column_stack((p[:,0],p[:,2]-cad.DISPLAY_Z,-p[:,1])) / cad.DISPLAY_SCALE
    if cut=='marquise':
        xyz[:,2] -= cad.bearing.lower_girdle(xyz)
    return xyz.reshape(-1,3,3)


class Perimeter:
    """Radial profile of the centre stone and its constant-distance offset curves.

    Taking the outer envelope of discs on the girdle handles pointed corners and
    the heart cleft without self-crossing offset splines.
    """
    def __init__(self, tri):
        edge = cad.bearing.radii(cad.section(tri,.001),RAYS)
        self.outline = edge.copy()
        xy=edge[:,None]*RAYS
        self.projections=RAYS@xy.T
        self.normal2=np.maximum(0, np.sum(xy*xy,axis=1)-self.projections**2)
        self.offsets={0.:edge}

    def positions(self, angle, distance):
        key=round(float(distance),6)
        if key not in self.offsets:
            sq=key**2-self.normal2
            r=np.where(sq>=0,self.projections+np.sqrt(np.maximum(0,sq)),0).max(axis=1)
            self.offsets[key]=np.maximum(r,self.outline)
        t=np.asarray(angle)
        radius=np.interp(t,ANGLES,self.offsets[key],period=TAU)
        return np.stack((radius*np.cos(t),radius*np.sin(t)),axis=-1)

    def normal(self, theta, off):
        tangent=self.positions(theta+.004,off)-self.positions(theta-.004,off)
        return cad.unit(np.stack((tangent[...,1],-tangent[...,0]),axis=-1))

    def stones(self,off):
        # Symmetry axis passes through a stone at each sharp pole/heart cleft.
        dense=np.linspace(np.pi/2,np.pi/2+TAU,2401)
        xy=self.positions(dense,off)
        arc=np.r_[0,np.cumsum(np.linalg.norm(np.diff(xy,axis=0),axis=1))]
        count=2*(int(arc[-1]/1.30)//2)
        while count>=10:
            mids=np.interp(arc[-1]*np.arange(count)/count,arc,dense)
            pos=self.positions(mids,off)
            nearest=cKDTree(pos).query(pos,k=2)[0][:,1]
            if min(nearest)>=MELEE-.002:
                bounds=np.interp(arc[-1]*(np.arange(count)+.5)/count,arc,dense)
                return mids,bounds,pos
            count-=2
        raise ValueError('Centre outline too small for melee')


def rear_band(contour,off,frame,z):
    width=frame.rearWidth; height=frame.rearHeight
    off+=frame.rearOffset
    radius=.073
    rows=[]
    t=ANGLES[::5]
    for cx,cy,start in [(width/2-radius,height/2-radius,0),(-width/2+radius,height/2-radius,90),
                        (-width/2+radius,-height/2+radius,180),(width/2-radius,-height/2+radius,270)]:
        for phi in np.deg2rad(np.linspace(start,start+90,5)):
            rows.append(np.column_stack((contour.positions(t,off+cx+radius*np.cos(phi)),
                                        np.full(len(t),z+cy+radius*np.sin(phi)))))
    return cad.periodic_surface(rows)


def perforated_seats(contour,off,mids,bounds,positions,top,bottom,outer_edge):
    # Tile the upper rail between the bisectors of consecutive seats. Open
    # top/bottom bearing holes leave each melee's pavilion visible from behind.
    v=[];f=[]
    def row(xy,z):
        base=len(v)
        v.extend(np.column_stack((xy,np.full(len(xy),z))))
        return np.arange(base,base+len(xy))
    def strip(a,b,parts=None):
        for j in (range(len(a)) if parts is None else parts):
            k=(j+1)%len(a)
            f.extend(((a[j],a[k],b[k]),(a[j],b[k],b[j])))
    for i,centre in enumerate(positions):
        t=np.linspace(bounds[i-1]-(TAU if i==0 else 0),bounds[i],9)
        outer=contour.positions(t,off+outer_edge); inner=contour.positions(t,off-.63)
        def boundary(o,ii):
            inside=ii[::-1]
            return np.vstack((o,np.linspace(o[-1],inside[0],9)[1:-1],inside,np.linspace(inside[-1],o[0],9)[1:-1]))
        edge=boundary(outer,inner)
        bevel=boundary(.96*outer+.04*inner,.96*inner+.04*outer)
        rays=cad.unit(edge-centre)
        a=row(edge,top-.05);b=row(bevel,top);d=row(centre+.48*rays,top)
        e=row(centre+.435*rays,top-.08);g=row(centre+.435*rays,bottom+.06)
        h=row(centre+.47*rays,bottom);j=row(bevel,bottom);k=row(edge,bottom+.05)
        exterior=np.r_[0:8,16:24]
        strip(a,b,exterior);strip(b,d);strip(d,e);strip(e,g);strip(g,h);strip(h,j)
        strip(j,k,exterior);strip(k,a,exterior)
    return np.asarray(v),np.asarray(f,dtype=int)


def bearing(tri,sc):
    t=ANGLES[::5]; rays=RAYS[::5]
    rows=[]
    for phi in np.linspace(0,TAU,24,endpoint=False):
        z=-.46*sc+.14*sc*np.sin(phi)
        inner=cad.bearing.radii(cad.section(tri,z),rays)+.004+.017*np.sin(phi)**2
        r=inner+.20*sc*(1+np.cos(phi))
        rows.append(cad.circle_row(rays,r,z))
    return cad.periodic_surface(rows)


def prong_angles(cut,xyz):
    x,y=np.max(np.abs(xyz[:,:2]),axis=0)
    if cut=='pear': return np.deg2rad([90,218,322])
    if cut=='heart': return np.deg2rad([38,142,270])
    if cut=='marquise': return np.deg2rad([90,180,270,0])
    a=np.arctan2(y,x)
    return (a,np.pi-a,np.pi+a,TAU-a)


@lru_cache
def melee_template():
    _,g=setting.round_components()
    q=g[330:660,:3]
    stone=np.column_stack((q[:,0],q[:,2],-q[:,1]))
    stone-=(stone.max(0)+stone.min(0))/2
    stone*=MELEE/max(np.ptp(stone[:,:2],axis=0))
    r=np.linalg.norm(stone[:,:2],axis=1)
    stone[:,2]-=np.median(stone[r>.985*r.max(),2])
    return stone


@lru_cache
def chain(sign):
    return setting.source_chain(sign)


def display(x):
    return cad.orient(x)*cad.DISPLAY_SCALE+[0.,0.,DISPLAY_SHIFT]


def mesh_data(surfaces,stones,polished_normals):
    blocks=[];indices=[];n=0
    for index,(coords,facets) in enumerate(surfaces):
        normals=polished_normals[index] if index in polished_normals else cad.normals(coords,facets)
        blocks.append(np.column_stack((display(coords),cad.orient(normals))))
        indices.append(facets+n);n+=len(coords)
    assert n<65536,n
    diamonds=[]
    for tri in stones:
        normals=cad.unit(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])).repeat(3,axis=0)
        diamonds.append(np.column_stack((display(tri.reshape(-1,3)),cad.orient(normals))))
    metal, faces, gems = np.vstack(blocks), np.vstack(indices), np.vstack(diamonds)
    if np.max(np.abs(gems[:,:3])) < 32767/2048:
        packed = cad.encode_mounting(metal, faces, gems)
    else:
        # Long marquises and pears cross the signed 16-bit range at the
        # standard framing origin. Preserve the framing and all dimensions.
        # Use the same authored grid as DN3Q. A wide coordinate origin changes
        # the storage layout only, never the precision or normalized shading.
        for data, pos_scale in ((metal,512),(gems,2048)):
            data[:,:3] = np.rint(data[:,:3]*pos_scale)/pos_scale
            data[:,3:] = np.rint(data[:,3:]*32767)/32767
        header = struct.pack("<4sIII", b"DN3D", len(metal), faces.size, len(gems))
        padding = bytes((-faces.size*2) % 4)
        packed = b"".join((header, metal.astype("<f4").tobytes(),
                            faces.astype("<u2").tobytes(), padding, gems.astype("<f4").tobytes()))
    return gzip.compress(packed,compresslevel=7,mtime=0)


def build(cut,weight,style,*,centre=None,frame=None,reference_grains=None,head_only=False,
          clearance=BACK_CLEARANCE,z_girdle=-.33):
    """Build the pendant, or return only the uncompressed head in workshop coordinates."""
    tri=source_stone(cut,weight) if centre is None else centre
    xyz=tri.reshape(-1,3)
    width,length,height=np.ptp(xyz,axis=0)
    sc=(weight/100)**.09
    gap=.1 if style=='tight' else .5
    off=.5*MELEE+gap
    contour=Perimeter(tri)
    mids,bounds,pos=contour.stones(off)
    if frame is None:
        frame = setting.round_frame(style,weight)
    top=z_girdle+frame.upperTop;low=top-frame.upperHeight
    underside=xyz[:,2].min()-clearance
    rear_z=underside+frame.rearHeight/2
    metal=[perforated_seats(contour,off,mids,bounds,pos,top,low,frame.upperOuter),
           rear_band(contour,off,frame,rear_z),bearing(tri,sc)]
    assert abs(metal[1][0][:,2].min()-underside)<1e-6
    for angle in prong_angles(cut,xyz):
        direction=np.array([np.cos(angle),np.sin(angle)])
        r=cad.bearing.radii(cad.section(tri,.001),np.atleast_2d(direction))[0]
        edge=r*direction
        n=contour.normal(angle,0)
        # At vertices (especially heart lobes), a radial direction always heads
        # toward the centre and away from the clipped plane in opposite directions.
        claw,base=setting.round_central_claw(tri,edge,n,rear_z,frame)
        assert np.isfinite(claw[0]).all()
        foot_radius = frame.clawDiameter*.45
        foot_z = max(rear_z, underside+foot_radius+.012)
        foot = np.r_[contour.positions(angle,off+frame.rearOffset-.06),foot_z]
        base = np.r_[base[:2],foot_z]
        metal.extend((setting.capsule(foot,base,foot_radius),claw))
    for angle in np.deg2rad([0,39,90,141,180,222,270,318]):
        c=contour.positions(angle,off+frame.postOffset)
        n=contour.normal(angle,off+frame.postOffset)
        metal.append(setting.frame_post(c,n,rear_z,low+.14,frame))
    if reference_grains is None:
        reference_grains = setting.round_halo_prongs(style, weight)
    polished_normals = {}
    for i,t in enumerate(bounds):
        # The line between neighbouring melee defines the local tangent even
        # beside an emerald-cut corner or in the heart cleft. Orient its normal
        # outward; on the straight sides it equals the contour normal exactly.
        tangent = cad.unit(pos[(i+1)%len(pos)]-pos[i])
        normal = np.array([tangent[1],-tangent[0]])
        assert np.dot(normal,contour.normal(t,off))>.5
        joint = contour.positions(t,off)
        for reference in reference_grains:
            grain, normals = setting.place_halo_grain(reference, joint, normal, tangent, z_girdle)
            polished_normals[len(metal)] = normals
            metal.append(grain)
    stones=[tri]
    for i,centre in enumerate(pos):
        q=melee_template().copy()
        phi=i*2.399963
        cs,sn=np.cos(phi),np.sin(phi)
        q[:,:2]=q[:,:2]@np.array([[cs,sn],[-sn,cs]])+centre
        q[:,2]+=z_girdle
        stones.append(q.reshape(-1,3,3))
    if head_only:
        return metal,stones,polished_normals
    chain_start=sum(len(s) for s,_ in metal)
    chain_index=sum(f.size for _,f in metal)
    contacts=[]
    for sign,angle in ((-1,141),(1,39)):
        links=chain(sign)
        theta=np.deg2rad(angle)
        seat=contour.positions(theta,off+frame.postOffset)
        normal=contour.normal(theta,off+frame.postOffset)
        tangent=np.array([-normal[1],normal[0]])
        pull=cad.unit(np.array([sign*.9,1.,0.]))
        first=links[0][0]
        near=first[first@pull<(first@pull).min()+.023].mean(0)
        target=np.r_[seat+(frame.postDepth/2-.12)*normal,(low+rear_z+frame.rearHeight/2)/2]
        shifted=first+target-near
        delta=shifted[:,:2]-seat
        assert np.any((np.abs(delta@normal)<frame.postDepth/2-.02)&(np.abs(delta@tangent)<frame.postWidth/2-.08)
                      &(shifted[:,2]>rear_z)&(shifted[:,2]<top))
        contacts.append(display(np.atleast_2d(target))[0].round(5).tolist())
        metal.extend((v+target-near,f) for v,f in links)
    path=OUT/cut/style/f'{weight}.bin'
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_bytes(mesh_data(metal,stones,polished_normals))
    # Check the published binary after quantization, independently of the construction.
    packed_metal,_,gem=setting.decode(path)
    support_plane = -packed_metal[:chain_start,1].max()/cad.DISPLAY_SCALE
    assert abs(xyz[:,2].min()-support_plane-clearance)<.002
    centre_count=len(xyz)
    assert len(gem)==centre_count+len(pos)*330 and np.allclose(gem[:centre_count,:3],display(xyz),atol=.00025)
    assert abs(xyz[:,2].min()-np.min(metal[1][0][:,2])-clearance)<1e-6
    return {'centralVertices':centre_count,'lengthMm':round(float(length),4),'widthMm':round(float(width),4),
            'heightMm':round(float(height),4),'culetClearanceMm':clearance,'pavilionMm':round(float(-xyz[:,2].min()),4)}, {
            'stones':len(pos),'chainStartVertex':chain_start,'chainStartIndex':chain_index,'chainContacts':contacts}


def main():
    parser=argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--cuts',nargs='+',choices=CUTS,default=list(CUTS))
    parser.add_argument('--weights',nargs='+',type=int,choices=setting.WEIGHTS,default=setting.WEIGHTS)
    args=parser.parse_args()
    meta=json.loads(META.read_text()) if META.exists() else {}
    for cut in args.cuts:
        data=meta.setdefault(cut,{})
        for weight in args.weights:
            styles={}
            for style in ('tight','open'):
                info,styles[style]=build(cut,weight,style)
            data[str(weight)]=dict(info,styles=styles)
            temp=META.with_suffix('.json.tmp')
            temp.write_text(json.dumps(meta,separators=(',',':'))+'\n')
            os.replace(temp,META)
            print(cut,weight,flush=True)

if __name__=='__main__': main()
