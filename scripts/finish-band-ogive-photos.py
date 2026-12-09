"""Reform the registered free tips on imported demi-tour photographs in the original exposure."""
import argparse
import io
import json
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, maximum_filter

BASE_REVISION = "87db39defd247697870900f4b328c21a251c5892"
ROOT = Path("public/images/demi-tour")
METALS = ["yellow", "white", "rose"]


def original(file):
    content = subprocess.check_output(["git","show",f"{BASE_REVISION}:{file.as_posix()}"])
    return np.asarray(Image.open(io.BytesIO(content)).convert("RGB"), float)


def smooth(t):
    t = np.clip(t,0,1)
    return t*t*(3-2*t)


def polish(images, points):
    yellow, white = images[:2]
    metal = (yellow[:,:,0]-yellow[:,:,2])-(white[:,:,0]-white[:,:,2])
    metal = np.clip((metal-7)/25,0,1)
    likelihood = gaussian_filter(maximum_filter(metal, 3), .65)
    height, width = metal.shape
    output = [a.copy() for a in images]
    for x,y,rv,dx,dy in points:
        x *= width/500
        y *= height/500
        rv *= width/500
        bound = int(np.ceil(rv*2.25))
        left,right = max(0,int(x)-bound),min(width,int(x)+bound+1)
        top,bottom = max(0,int(y)-bound),min(height,int(y)+bound+1)
        ys,xs = np.mgrid[top:bottom,left:right].astype(float)
        # Along the toe and across the wire. The lower hemisphere
        # remains registered on the photographed foot, with a continuous taper.
        s = ((xs-x)*dx+(ys-y)*dy)/rv
        t = (-(xs-x)*dy+(ys-y)*dx)/rv
        amount = smooth((s+.85)/1.66)*smooth((1.98-s)/.49)*smooth((1.38-np.abs(t))/.72)
        source_s = s-.64*amount
        source_t = t*(1+1.08*amount)
        source_x = x+rv*(source_s*dx-source_t*dy)
        source_y = y+rv*(source_s*dy+source_t*dx)
        coords = np.stack((source_y,source_x))
        original_coverage = likelihood[top:bottom,left:right]
        pulled_coverage = map_coordinates(likelihood,coords,order=1,mode="nearest")
        opacity = np.maximum(original_coverage,pulled_coverage)[:,:,None]
        for result, exposure in zip(output,images):
            warped = np.stack([map_coordinates(exposure[:,:,i],coords,order=1,mode="nearest")
                               for i in range(3)],axis=2)
            stable = exposure[top:bottom,left:right]
            changed = np.abs(warped-stable).max(2)>.2
            patch=result[top:bottom,left:right]
            patch[changed] = (stable*(1-opacity)+warped*opacity)[changed]
    return [Image.fromarray(np.clip(np.rint(a),0,255).astype(np.uint8)) for a in output]


def worn_round_points():
    # The fourteen gold claws of the approved 3.3 mm photograph are registered
    # in the same original hand tile as scripts/build-demi-tour-worn.mjs.
    locations=[(38,39,7),(37,80,9),(89,32,10),(87,74,10),(154,29,10),(153,72,10),
               (228,27,11),(228,70,11),(301,28,10),(301,71,10),(368,32,10),(368,74,10),
               (419,34,7),(417,86,7)]
    angle=np.deg2rad(19.8);c,s=np.cos(angle),np.sin(angle)
    points=[]
    for i,(u,v,r) in enumerate(locations):
        direction=1 if i%2==0 else -1
        x=441+c*(u-220)-s*(v-60)
        y=515+s*(u-220)+c*(v-60)
        points.append((x*500/1086,y*500/1086,r*500/1086,-s*direction,c*direction))
    return points


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--out",type=Path,default=ROOT)
    args=parser.parse_args()
    registrations=json.loads(Path("scripts/band-ogive-registrations.json").read_text())
    for group,points in [*registrations.items(),("round_worn",worn_round_points())]:
        cut,view=group.split("_")
        files=[Path("hand-v3",f"33-56-{m}.webp") if cut=="round" else
               Path("fancy",cut,f"{m}-{view}.webp") for m in METALS]
        masters=[original(ROOT/f) for f in files]
        for product,file in zip(polish(masters,points),files):
            destination=args.out/file
            destination.parent.mkdir(parents=True,exist_ok=True)
            product.save(destination,quality=89,method=6)
        print(cut,view,len(points),"registered visible tips",flush=True)
