"""Compose both approved burgundy camera setups with each cut's CAD head.

Run at the repository root after rendering the intermediates with
node --import tsx scripts/render-burgundy-pendant-heads.mjs /tmp/pendant-heads
then python scripts/compose-burgundy-pendants.py /tmp/pendant-heads [cut] [weight].
All camera points below are in the 1254px approved photographs.
"""
import json
from functools import lru_cache
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "scripts/assets/pendant-scenes"
OUTPUT = ROOT / "public/images"
HEADS = Path(sys.argv[1]) if __name__ == "__main__" else None
MATERIALS = json.loads((ROOT / "lib/studio-materials.json").read_text())["metal"]
SIZE = 1254
EXPORT = 960
METALS = ("white", "yellow", "rose")
# Center, pixels per display unit, and the traced centerline of each chain.
SCENES = {
    "worn": {
        "center": (597, 748), "scale": 15.05,
        "arms": [
            [(-5,0),(59,96),(135,192),(210,287),(292,383),(384,478),(465,574),(548,670)],
            [(822,383),(808,398),(788,427),(755,468),(730,508),(707,549),(683,589),(663,630),(644,667)],
        ],
    },
    "detail": {
        "center": (628, 749), "scale": 32.65,
        "arms": [
            [(140,0),(189,83),(250,166),(301,248),(364,331),(419,413),(471,496),(521,571)],
            [(1118,0),(1078,83),(1012,166),(966,248),(903,331),(850,413),(787,496),(736,568)],
        ],
    },
}


@lru_cache(maxsize=None)
def studio(scene, approved=False):
    slug = "approved-" + scene if approved else scene
    return Image.open(ASSETS / (slug + ".webp")).convert("RGB")


@lru_cache(maxsize=None)
def strand(scene, side, metal):
    """Key the actual photographed metal out of the burgundy wool or velvet.

    A narrow tube follows the chain. Within it, silver wire is neutral relative
    to the wine cloth and warm skin, including at the pinching fingertip.
    """
    trace = np.asarray(SCENES[scene]["arms"][side], dtype=float)
    x0=max(0, int(trace[:,0].min())-32)
    x1=min(SIZE, int(trace[:,0].max())+33)
    y0=max(0, int(trace[0,1])-2)
    y1=int(trace[-1,1])+6
    photo=np.asarray(studio(scene,True).crop((x0,y0,x1,y1)), dtype=np.float32)
    yy,xx=np.mgrid[y0:y1,x0:x1]
    cx=np.interp(yy[:,0],trace[:,1],trace[:,0])[:,None]
    red,green,blue=photo.transpose(2,0,1)
    contrast=2.4*np.minimum(blue,green)-1.4*red
    radius=15 if scene=="worn" else 22
    if scene=="worn" and side==1:
        # The final links fade physically into the fingertips. Tightening the
        # matte here keeps neighbouring bright pores out of the metal layer.
        radius=np.interp(yy[:,0],[383,404,467],[5,7,15])[:,None]
    alpha=np.clip((contrast+4)/64,0,1)
    alpha*=np.clip((radius+1-abs(xx-cx))/2,0,1)
    direction=trace[-1]-trace[-2]
    direction/=np.linalg.norm(direction)
    distance=(xx-trace[-1,0])*direction[0]+(yy-trace[-1,1])*direction[1]
    alpha*=np.clip(1.5-distance,0,1)
    if scene=="worn" and side==1:
        alpha*=np.clip((yy-trace[0,1]+1)/3,0,1)
    if metal!="white":
        # Keep reflected shadow and highlight positions in the photographed
        # links; use the same gold curves as the studio heads and 360° viewer.
        light=np.rint(.2126*red+.7152*green+.0722*blue).astype(np.uint8)
        photo=np.asarray(MATERIALS[metal]["rgb"],dtype=np.uint8)[light]
    rgba=np.dstack((photo,np.rint(255*alpha))).astype(np.uint8)
    layer=Image.new("RGBA",(SIZE,SIZE))
    layer.paste(Image.fromarray(rgba),(x0,y0))
    return layer


def pose_strand(image, start, old_join, new_join):
    """Fix the upper endpoint (or pinching fingers); align the lower terminal
    with its own wire on the CAD. Preserve link gauge across the strand."""
    start=np.asarray(start,dtype=float)
    old_axis=np.asarray(old_join)-start
    new_axis=np.asarray(new_join)-start
    old_len=np.linalg.norm(old_axis)
    new_len=np.linalg.norm(new_axis)
    u=old_axis/old_len
    v=new_axis/new_len
    old_basis=np.array([u,[-u[1],u[0]]]).T
    new_basis=np.array([v,[-v[1],v[0]]]).T
    matrix=old_basis @ np.diag([old_len/new_len,1]) @ new_basis.T
    offset=start-matrix@start
    # Only resample the small region spanned by this branch.
    box=(max(0,int(min(start[0],new_join[0]))-45), max(0,int(min(start[1],new_join[1]))-20),
         min(SIZE,int(max(start[0],new_join[0]))+45),min(SIZE,int(max(start[1],new_join[1]))+20))
    local=matrix@np.array(box[:2])+offset
    coeff=(matrix[0,0],matrix[0,1],local[0],matrix[1,0],matrix[1,1],local[1])
    warped=image.transform((box[2]-box[0],box[3]-box[1]),Image.Transform.AFFINE,coeff,Image.Resampling.BICUBIC)
    return warped, box[:2]


# Contours of the four polished claws and terminal eyelets in the approved
# emerald photographs. Keep the diamond itself identical across the three
# metals, including the emerald's photographed hall-of-mirrors reflections.
PRONG_CONTOURS = {
    "worn": [
        [(535,665),(543,659),(553,660),(557,665),(560,671),(564,677),(563,684),(557,690),(548,691),(540,685),(536,676)],
        [(630,674),(634,667),(638,661),(647,658),(652,664),(654,676),(651,685),(646,690),(639,690),(633,686),(630,682)],
        [(541,807),(548,802),(555,802),(563,807),(563,814),(558,821),(553,825),(543,823),(537,820),(537,814)],
        [(632,811),(636,804),(642,802),(649,805),(653,813),(653,820),(649,824),(641,825),(635,820)],
    ],
    "detail": [
        [(504,562),(516,556),(529,560),(534,566),(542,571),(548,580),(553,593),(559,612),(556,617),(549,618),(535,615),(521,610),(513,602),(507,592),(505,583),(505,575)],
        [(696,605),(701,590),(706,577),(712,570),(721,565),(731,558),(748,553),(754,560),(751,577),(746,585),(743,595),(735,607),(722,614),(708,618),(701,616),(696,612)],
        [(514,892),(520,882),(532,876),(546,871),(556,872),(562,875),(561,884),(556,901),(552,912),(546,918),(531,922),(519,918),(512,911)],
        [(700,877),(703,873),(711,871),(720,874),(733,880),(740,885),(748,897),(749,906),(746,915),(739,918),(726,919),(713,915),(705,908),(702,899)],
    ],
}


def approved_emerald(scene, metal):
    base=studio(scene, True)
    if metal=="white":
        return base
    alpha=Image.new("L",(SIZE,SIZE))
    for side in (0,1):
        arm=strand(scene,side,"white").getchannel("A")
        alpha.paste(255,mask=arm)
    regions=Image.new("L",(SIZE,SIZE))
    pen=ImageDraw.Draw(regions)
    for contour in PRONG_CONTOURS[scene]:
        pen.polygon(contour,fill=255)
    photo=np.asarray(base,dtype=np.float32)
    red,green,blue=photo.transpose(2,0,1)
    neutrality=np.clip((2.4*np.minimum(blue,green)-1.4*red+8)/32,0,1)
    prongs=neutrality*np.asarray(regions.filter(ImageFilter.GaussianBlur(.7)))
    mask=Image.fromarray(np.maximum(np.asarray(alpha),prongs).astype(np.uint8))
    light=np.rint(.2126*red+.7152*green+.0722*blue).astype(np.uint8)
    finish=Image.fromarray(np.asarray(MATERIALS[metal]["rgb"],dtype=np.uint8)[light])
    return Image.composite(finish,base,mask)


def put_shadow(image, alpha, offset, softness, opacity):
    if not alpha.getbbox():
        return
    mask=alpha.filter(ImageFilter.GaussianBlur(softness)).point(lambda v:round(v*opacity))
    image.paste((12,3,5),offset,mask)


def deliver(image, file):
    image.resize((EXPORT,EXPORT),Image.Resampling.LANCZOS).save(file, quality=84, method=4)


def compose(cut, weight):
    directory=HEADS/cut/str(weight)
    geometry=json.loads((directory/"geometry.json").read_text())
    out=OUTPUT/("pendant-"+cut)/str(weight)
    for metal in METALS:
        head=Image.open(directory/(metal+".png")).convert("RGBA")
        for scene,settings in SCENES.items():
            destination=out/(metal+"-"+scene+"-burgundy.webp")
            if scene=="detail" and cut=="emerald" and weight==100:
                deliver(approved_emerald(scene,metal),destination)
                continue
            scale=settings["scale"]/geometry["pixelScale"]
            edge=round(geometry["size"]*scale)
            factor=edge/geometry["size"]
            xy=np.rint(np.array(settings["center"])-edge/2).astype(int)
            contacts=np.asarray(geometry["contacts"])*factor+xy
            layer=Image.new("RGBA",(SIZE,SIZE))
            for side, (trace, tip) in enumerate(zip(settings["arms"],contacts)):
                # Sink the photographic link's end into the claw by a few pixels,
                # under the head layer, so no light gap can open when sizes change.
                inward=np.array([1 if side==0 else -1,1])*settings["scale"]*.075
                branch,point=pose_strand(strand(scene,side,metal),trace[0],trace[-1],tip+inward)
                layer.alpha_composite(branch,point)
            scaled=head.resize((edge,edge),Image.Resampling.LANCZOS)
            background=studio(scene).copy()
            put_shadow(background,layer.getchannel("A"),(1,2),1.6,.34)
            background.paste(layer,(0,0),layer)
            if scene=="worn":
                shift,blur,strength=(3,7),4,.38
            else:
                shift,blur,strength=(2,6),3.7,.59
            put_shadow(background,scaled.getchannel("A"),tuple(xy+shift),blur,strength)
            background.paste(scaled,tuple(xy),scaled)
            deliver(background,destination)


if __name__=="__main__":
    cuts=[sys.argv[2]] if len(sys.argv)>2 else sorted(s.name for s in HEADS.iterdir() if s.is_dir())
    weights=[int(sys.argv[3])] if len(sys.argv)>3 else [100,150,200,300,400]
    for cut in cuts:
        for weight in weights:
            compose(cut,weight)
        print(cut,flush=True)
