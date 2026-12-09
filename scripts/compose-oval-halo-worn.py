"""Register one oval CAD head on the approved 259 velvet photograph.

The finger, camera, velvet and upper chain come from the original 1 ct master.
Only the old head and the last links get replaced. A millimetre occupies the
same 31.5 px in the 1254 px working photograph at all five carat weights.
"""
from importlib import import_module
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image

studio = import_module("compose-burgundy-pendants")
ROOT = Path(__file__).resolve().parents[1]
SIZE = 1254
PIXELS_PER_MM = 31.5
CENTER = np.array([583., 744.])
# Last links, after the chain clears the fingers, on the untouched 259 master.
TRACES = [
    np.array([[338,440],[370,480],[403,520],[435,560],[466,600],[483,623]],float),
    np.array([[788,440],[771,480],[746,520],[716,560],[694,600],[684,622]],float),
]


def compose(heads, output):
    pose = json.loads((heads/"placement.json").read_text())
    factor = PIXELS_PER_MM / pose["pixelsPerMm"]
    clean = np.asarray(Image.open(ROOT/"public/images/pendant-fancy-halo/scenes/worn.webp")
                       .convert("RGB").resize((SIZE,SIZE),Image.Resampling.LANCZOS))
    yy, xx = np.mgrid[:SIZE,:SIZE]
    ellipse = np.hypot((xx-CENTER[0])/139., (yy-CENTER[1])/179.)
    head_mask = np.clip((1.045-ellipse)/.035,0,1)
    tips = CENTER + np.asarray(pose["contactsMm"])[:,:2] * [PIXELS_PER_MM,-PIXELS_PER_MM]

    for metal in ("yellow", "white", "rose"):
        master = Image.open(ROOT/"scripts/assets/pendant-oval/velvet"/(metal+".webp"))
        source = np.asarray(master.convert("RGB").resize((SIZE,SIZE),Image.Resampling.LANCZOS))
        mask = head_mask.copy()
        layer = Image.new("RGBA",(SIZE,SIZE))
        for trace, tip in zip(TRACES,tips):
            row = yy[:,0]
            cx = np.interp(row,trace[:,1],trace[:,0])[:,None]
            dist = abs(xx-cx)
            ends = np.clip((yy-trace[0,1]+3)/5.,0,1)*np.clip((trace[-1,1]-yy+2)/3.,0,1)
            wire = np.clip((20-dist)/5,0,1)*ends
            # All three approved golds stand above the dark velvet in green.
            alpha = np.clip((source[:,:,1].astype(float)-14)/42,0,1)*wire
            fragment = Image.fromarray(np.uint8(np.dstack((source,alpha*255))))
            placed, point = studio.pose_strand(fragment,trace[0],trace[-1],tip)
            layer.alpha_composite(placed,point)
            mask = np.maximum(mask, np.clip((24-dist)/5,0,1)*ends)
        velvet = Image.fromarray(np.uint8(source*(1-mask[:,:,None])+clean*mask[:,:,None]))
        velvet.paste(layer,(0,0),layer)
        head = Image.open(heads/(metal+".png"))
        edge = round(head.width*factor)
        offset = np.rint(CENTER - np.asarray(pose["center"]) * edge/head.width).astype(int)
        head = head.resize((edge,edge),Image.Resampling.LANCZOS)
        studio.put_shadow(velvet,head.getchannel("A"),tuple(offset+[2,4]),3,.44)
        velvet.paste(head,tuple(offset),head)
        velvet.resize((960,960),Image.Resampling.LANCZOS).save(
            output/(metal+"-worn.avif"),quality=82,speed=7,subsampling="4:4:4")


if __name__ == "__main__":
    compose(Path(sys.argv[1]),Path(sys.argv[2]))
