"""Build the 54 FR presentation mounts. Dimensions in mm, Z up, shank in XZ."""
import math
from pathlib import Path
import subprocess
import numpy as np

from trilogy_mount import C, R, Mount, unit, bridge, add_shank
OUT = Path("public/models/emerald-trilogy")
OUT.mkdir(exist_ok=True)
READ = """
import {readMounting} from './lib/orbit/model.ts';
import fs from 'node:fs';
const data=fs.readFileSync('public/models/solitaires-v1/emerald/'+process.argv[1]+'.bin');
const gem=readMounting(Uint8Array.from(data).buffer).diamond;
process.stdout.write(Buffer.from(gem.buffer,gem.byteOffset,gem.byteLength));
"""

def mount(ct,length,width,depth):
    ring=Mount()
    raw=subprocess.check_output(['node','--import','tsx','--input-type=module','-e',READ,str(ct)])
    gem=np.frombuffer(raw,dtype='<f4').reshape(-1,6).copy()
    gem[:,2]+=C+R+.99-gem[:,2].min()
    half,tip=gem[:,:2].max(axis=0)
    # The compact format uses ±16 mm for the gems. Offset the whole ring down if needed.
    seat=gem[gem[:,0]==half,2].mean()
    ring.gems.extend(gem.tolist())
    cut=half*.30
    corners=[(half,tip-cut),(half-cut,tip),(-half+cut,tip),(-half,tip-cut),
             (-half,-tip+cut),(-half+cut,-tip),(half-cut,-tip),(half,-tip+cut)]
    ring.rail([(x*.95,y*.96,seat-.64) for x,y in corners])
    for sx in [-1,1]:
        for sy in [-1,1]:
            x,y=(half-.45*cut)*sx,(tip-.45*cut)*sy
            ring.claw((x*.76,sy*.47,bridge(x*.76)),(x,y,seat),unit(np.array([-sx,-sy,0.])),.34,diameter=.90)

    tilt=math.radians(14)
    co,si=math.cos(tilt),math.sin(tilt)
    inner=half+.075
    outer=inner+co*width
    add_shank(ring,outer,seat-.28-si*width-.06)

    for sign in [-1,1]:
        def world(x,y,z):
            return np.array([sign*(inner+co*x+si*z),y,seat-.28-si*x+co*z])
        # A straight inside edge and a faceted semicircular outer edge.
        arc=np.linspace(-math.pi/2,math.pi/2,13)
        outline=[(width*np.cos(a),.5*length*np.sin(a)) for a in arc]
        outline.extend([(0,length*.26),(0,0),(0,-length*.26)])
        cx=width*.42
        loops=[]
        for radius,z,stagger in [(.58,.18*depth,.0),(.82,.105*depth,.45),(1,.025*depth,0),
                                  (1,-.01*depth,0),(.65,-.34*depth,.45)]:
            pts=[]
            for i,(x,y) in enumerate(outline):
                x2,y2=outline[(i+1)%len(outline)]
                pts.append(world(cx+radius*(x+stagger*(x2-x)-cx),radius*(y+stagger*(y2-y)),z))
            loops.append(pts)
        inside=world(cx,0,-.15*depth)
        for i in range(len(outline)):
            j=(i+1)%len(outline)
            ring.facet(world(cx,0,.18*depth),loops[0][i],loops[0][j],inside)
            for high,low in zip(loops,loops[1:]):
                ring.facet(high[i],low[i],low[j],inside)
                ring.facet(high[i],low[j],high[j],inside)
            ring.facet(loops[-1][i],world(cx,0,-.82*depth),loops[-1][j],inside)
        ring.rail([world(cx+.87*(x-cx),y*.87,-.46) for x,y in outline])
        for sy in [-1,1]:
            ring.claw((sign*(inner-.3),sy*.65,bridge(inner-.3)),world(.18,sy*length*.48,0),
                      unit(np.array([.14*sign,-sy,0])),.245,diameter=.70)
        # Connect the lower bridge to the other end of each side gallery.
        # The short tip above the girdle is carried on this post and the shoulder.
        foot=outer-.66
        ring.tube([[sign*foot,0,bridge(foot)],world(width-.18,0,-.52),world(width-.035,0,.12)],
                  [(.38,.29),(.43,.28),(.44,.25)])
        # 38% of the half-moon's height. Rounded ends taper only at the tips.
        arc=np.linspace(-.39,.39,15)
        path=[world(width*np.cos(a)-.035,.5*length*np.sin(a),.13) for a in arc]
        widths=[math.sqrt(max(.018,1-(abs(a)/.39)**5)) for a in arc]
        ring.tube(path,[(.35*w,.35*w) for w in widths],axis=(0,0,1),sides=24)
    drop=1.2
    ring.vertices=np.array(ring.vertices)
    ring.vertices[:,2]-=drop
    ring.gems=np.array(ring.gems)
    ring.gems[:,2]-=drop
    ring.save(OUT/f'{ct}.bin')
    print(ct, 'center vertices',len(gem),'offset',drop)

for spec in [(100,4.55,2.50,2.18),(150,5.18,2.88,2.49),(200,6.05,3.38,2.96)]:
    mount(*spec)
