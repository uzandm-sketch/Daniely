"""Generate articulated emerald and round link masters in millimetres for the viewer."""
from pathlib import Path
import subprocess
import numpy as np
from trilogy_mount import Mount, unit

reader = """
import fs from 'node:fs';
import {readMounting} from './lib/orbit/model.ts';
const mesh = readMounting(Uint8Array.from(fs.readFileSync(process.argv[1])).buffer);
process.stdout.write(Buffer.from(mesh.diamond.buffer,mesh.diamond.byteOffset,mesh.diamond.byteLength));
"""
mount = Mount()
for emerald in (True, False):
    cut = 'emerald' if emerald else 'round'
    centre = -6 if emerald else 6
    raw = subprocess.check_output(['node','--import','tsx','--input-type=module','-e',reader,f'public/models/solitaires-v1/{cut}/100.bin'])
    gem = np.frombuffer(raw,dtype='<f4').reshape(-1,6).astype(float)
    if emerald:
        for start in (0,3):
            x = gem[:,start].copy()
            gem[:,start] = gem[:,start+1]
            gem[:,start+1] = -x
    width = 4 if emerald else 3
    half = width / 2
    xyz = gem[:,:3]
    scale = [width/np.ptp(xyz[:,0]),3/np.ptp(xyz[:,1]),3/np.ptp(xyz[:,1])]
    xyz *= scale
    xyz[:,:2] -= (xyz[:,:2].max(axis=0)+xyz[:,:2].min(axis=0))/2
    xyz[:,2] -= np.median(xyz[np.abs(xyz[:,0])>half-.015,2])
    gem[:,3:] /= scale
    gem[:,3:] /= np.linalg.norm(gem[:,3:],axis=1)[:,None]
    a,b,c = xyz.reshape(-1,3,3).transpose(1,0,2)
    print(cut,'ct',abs(np.einsum('ij,ij->i',a,np.cross(b,c)).sum())/6*.0176)
    xyz[:,0] += centre
    mount.gems.extend(gem.tolist())
    if emerald:
        contour = [(2,1.10),(1.60,1.5),(-1.60,1.5),(-2,1.10),(-2,-1.10),(-1.60,-1.5),(1.60,-1.5),(2,-1.10)]
        corner = np.array([1.80,1.30])
    else:
        contour = [(1.5*np.cos(t),1.5*np.sin(t)) for t in np.arange(24)*np.pi/12]
        corner = np.array([1.06,1.06])
    bottom = min(-1.55,xyz[:,2].min()-.20)
    for factor,z,gauge in [(.97,-.20,.14),(.88,bottom,.17)]:
        path = [(centre+x*factor,y*factor,z) for x,y in contour]
        mount.tube(path,[(gauge,gauge)]*len(path),axis=(0,0,1),closed=True,sides=8)
    for sx in (-1,1):
        for sy in (-1,1):
            xy = np.array([sx,sy])*corner
            normal = unit(np.r_[xy,0])
            origin = np.array([centre,0,0])
            mount.claw(origin+np.r_[xy*.88,bottom],origin+np.r_[xy,0]+normal*.05,-normal,.21,.38)
    hinge = centre+half+.22
    for y in (-.78,.78):
        path = [(centre+half*.83,y,bottom+.08),(hinge,y,bottom+.46)]
        mount.tube(path,[(.20,.23)]*2,axis=(0,1,0),sides=10)
    mount.tube([(hinge,-1,bottom+.46),(hinge,1,bottom+.46)],[(.16,.16)]*2,axis=(0,0,1),sides=12)
    mount.tube([(centre-half*.85,0,bottom+.08),(centre-half-.22,0,bottom+.46)],[(.47,.22)]*2,axis=(0,1,0),sides=12)

# The clasp is the last contiguous metal component. The viewer uses it once.
box = [(.5,.78),(.4,.91),(-.4,.91),(-.5,.78),(-.5,-.78),(-.4,-.91),(.4,-.91),(.5,-.78)]
for z in (-1.05,-.82,-.59,-.36,-.13):
    mount.tube([(12+x,y,z) for x,y in box],[(.15,.15)]*8,axis=(0,0,1),closed=True,sides=8)
mount.tube([(11.70,.93,-.53),(12.30,.93,-.53)],[(.19,.17)]*2,axis=(0,1,0),sides=12)
out = Path('public/models/tennis-emerald-round')
out.mkdir(parents=True,exist_ok=True)
mount.save(out/'links.bin')
