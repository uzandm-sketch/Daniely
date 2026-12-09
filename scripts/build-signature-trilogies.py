"""Build the seven three-stone mounts, with the catalogue centre cut and matched sides."""
import json
import math
import subprocess
from pathlib import Path

import numpy as np
from scipy.spatial import ConvexHull

from trilogy_mount import C, R, Mount, add_shank, bridge, unit

DESIGNS = json.loads(Path("lib/trilogy-designs.json").read_text())
SIDE_WEIGHTS = {100: .20, 150: .30, 200: .50}
READ = """
import {readMounting} from './lib/orbit/model.ts';
import fs from 'node:fs';
const model=readMounting(Uint8Array.from(fs.readFileSync(process.argv[1])).buffer);
process.stdout.write(Buffer.from(model.diamond.buffer,model.diamond.byteOffset,model.diamond.byteLength));
"""

def solitaire(cut, code):
    path = f'public/models/solitaires-v1/{cut}/{code}.bin'
    raw = subprocess.check_output(['node', '--import', 'tsx', '--input-type=module', '-e', READ, path])
    return np.frombuffer(raw, dtype='<f4').reshape(-1,6).astype(float)

def girdle(gem):
    xy = np.unique(gem[:,:2], axis=0)
    outline = xy[ConvexHull(xy).vertices]
    edge = np.isin(gem[:,0], [outline[:,0].min(), outline[:,0].max()])
    return outline, np.median(gem[edge,2])

def custom_side(cut):
    """A step-cut trapezoid or tapered baguette, or a triangular brilliant."""
    outlines = {
        'trapezoid': [(0,-.62),(.88,-.40),(.88,.40),(0,.62)],
        'baguette': [(0,-.32),(1.36,-.20),(1.36,.20),(0,.32)],
        'trillion': [(0,-.63),(1.04,0),(0,.63)],
    }
    xy = np.array(outlines[cut])
    xy -= xy.mean(axis=0)
    brilliant = cut == 'trillion'
    if brilliant:
        # Divide each face along its bisector to carry the star and kite facets.
        xy = np.array([p for i,p0 in enumerate(xy) for p in (p0,(p0+xy[(i+1)%3])*.51)])
    rings=[]
    for radius,height,shift in [(.52,.17,0),(.79,.09,.36 if brilliant else 0),(1,.015,0),
                                (1,-.01,0),(.68,-.19,.33 if brilliant else 0),(.38,-.34,0)]:
        row = radius*((1-shift)*xy + shift*np.roll(xy,-1,axis=0))
        rings.append(np.column_stack([row, np.full(len(row),height)]))
    temp=Mount()
    inside=np.array([0,0,-.10])
    for i in range(len(xy)):
        j=(i+1)%len(xy)
        temp.facet(np.array([0,0,.17]),rings[0][i],rings[0][j],inside)
        for top,bot in zip(rings,rings[1:]):
            temp.facet(top[i],bot[i],bot[j],inside)
            temp.facet(top[i],bot[j],top[j],inside)
        # The step cuts finish at a keel along their longest dimension.
        keel = np.array([0.,0.,-.47])
        if not brilliant:
            axis = int(cut == 'trapezoid')
            keel[axis] = .16*np.sign(rings[-1][i,axis]+rings[-1][j,axis])
        temp.facet(rings[-1][i],keel,rings[-1][j],inside)
        if not brilliant:
            temp.facet(rings[-1][i],np.array([0,0,-.47]),keel,inside)
            temp.facet(rings[-1][j],keel,np.array([0,0,-.47]),inside)
    return np.array(temp.gems)

def side_stone(cut, weight):
    if cut in ('pear','round','princess'):
        gem = solitaire(cut,100)
        if cut == 'pear':
            # Rotate the long axis into the band. Find the narrow (pointed) end.
            points,_ = girdle(gem)
            lo,hi=np.min(points[:,1]),np.max(points[:,1])
            width_low=np.ptp(points[points[:,1]<lo+.19*(hi-lo),0])
            width_high=np.ptp(points[points[:,1]>hi-.19*(hi-lo),0])
            direction=1 if width_high<width_low else -1
            for i in [0,3]:
                x,y=gem[:,i].copy(),gem[:,i+1].copy()
                gem[:,i],gem[:,i+1]=direction*y,-direction*x
    else:
        gem=custom_side(cut)
    _,height=girdle(gem)
    gem[:,2]-=height
    triangles=gem[:,:3].reshape(-1,3,3)
    a,b,c=triangles.transpose(1,0,2)
    volume=abs(np.einsum('ij,ij->i',a,np.cross(b,c)).sum()/6)
    assert volume > .01
    gem[:,:3]*=(weight*200/3.52/volume)**(1/3)
    gem[:,0]-=gem[:,0].min()
    return gem

def nearest_ray(outline,origin,angle):
    v=np.array([math.cos(angle),math.sin(angle)])
    ends=np.roll(outline,-1,axis=0)
    for a,b in zip(outline,ends):
        matrix=np.column_stack((v,a-b))
        if abs(np.linalg.det(matrix))<1e-10: continue
        distance,fraction=np.linalg.solve(matrix,a-origin)
        if distance>=0 and -1e-7<=fraction<=1+1e-7: return origin+distance*v
    raise ValueError('Missing girdle intersection')

def mount(design,code,weight):
    ring=Mount()
    cut,side=design['cut'],design['side']
    centre=solitaire(cut,code)
    assert len(centre)==design['centreVertices']
    centre[:,2]+=C+R+.97-centre[:,2].min()
    outline,seat=girdle(centre)
    ring.gems.extend(centre.tolist())
    ring.rail([(x*.94,y*.94,seat-.55) for x,y in outline])
    if cut in ('princess','emerald','radiant','cushion'):
        ratio=np.ptp(outline[:,1])/np.ptp(outline[:,0])
        diagonal=math.atan(ratio)
    else:
        diagonal=math.radians(49 if cut=='marquise' else 46)
    angles=[diagonal, math.pi-diagonal, math.pi+diagonal, -diagonal]
    if cut=='marquise': angles.extend([math.pi/2,-math.pi/2])
    for angle in angles:
        xy=nearest_ray(outline,np.zeros(2),angle)
        outward=unit(np.r_[xy,0])
        footx=xy[0]*.79
        ring.claw((footx,xy[1]*.09,bridge(footx)),np.r_[xy,seat]+outward*.15,-outward,.34,.90)
    gem=side_stone(side,weight)
    side_outline,_=girdle(gem)
    origin=side_outline.mean(axis=0)
    theta=math.radians(20 if side=='pear' else 16)
    co,si=math.cos(theta),math.sin(theta)
    width=gem[:,0].max()
    inner=outline[:,0].max()+.23
    outer=inner+co*width
    add_shank(ring,outer-.20,seat-.48-si*width)
    for sign in [-1,1]:
        rotation=np.array([[sign*co,0,sign*si],[0,1,0],[-si,0,co]])
        offset=np.array([sign*inner,0,seat-.27])
        def world(x,y,z): return rotation@np.array([x,y,z])+offset
        placed=gem.copy()
        placed[:,:3]=gem[:,:3]@rotation.T+offset
        placed[:,3:]=gem[:,3:]@rotation.T
        if sign<0: placed=placed.reshape(-1,3,6)[:,[0,2,1]].reshape(-1,6)
        ring.gems.extend(placed.tolist())
        ring.rail([world(*(origin+.88*(xy-origin)),-.40) for xy in side_outline])
        if side=='pear': theta_deg=[0,125,-125]
        elif side=='trillion': theta_deg=[0,120,-120]
        elif side=='round': theta_deg=[50,130,230,310]
        else: theta_deg=[]
        contacts=[nearest_ray(side_outline,origin,math.radians(a)) for a in theta_deg]
        if not theta_deg:
            contacts=[max(side_outline,key=lambda pt: np.dot(unit((pt-origin)/np.ptp(side_outline,axis=0)),unit(np.array([sx,sy])))) for sx in (-1,1) for sy in (-1,1)]
        for xy in contacts:
            radial=unit(xy-origin)
            footx=min(inner+.66*xy[0],R-.38)
            foot=(sign*footx,xy[1]*.07,bridge(footx))
            target=world(*(xy+.085*radial),0)
            inward=unit(np.array([-sign*radial[0],-radial[1],0.]))
            ring.claw(foot,target,inward,.26,.70)
    ring.vertices=np.array(ring.vertices)
    ring.gems=np.array(ring.gems)
    drop=max(1.2,ring.gems[:,2].max()-15.90)
    ring.vertices[:,2]-=drop
    ring.gems[:,2]-=drop
    out=Path('public/models/trilogies')/design['id']
    out.mkdir(parents=True,exist_ok=True)
    ring.save(out/f'{code}.bin')
    print(design['id'],code,flush=True)

if __name__=='__main__':
    for design in DESIGNS:
        for code,weight in SIDE_WEIGHTS.items(): mount(design,code,weight)
