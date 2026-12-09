"""Seat the studio's polished ogive ends in the existing on-hand photographs.

Supply the front transparency directory from OGIVE_WORN_PLATES and the clean
contacts captured with render-ring-collection.mjs --studio-hand --uncovered-hand.
For every fancy shape, render the original worn exposures without --uncovered-hand
to a separate folder first. Pass its parent as --masters, arranged under
images/ring-studio-v1. The original photos and the clean contacts are read-only
inputs. The round uses its own 15 native 9434 camera exposures. The oval uses
its fitted elliptical registration.
"""
import argparse
from io import BytesIO
from pathlib import Path
import runpy
import struct

import numpy as np
from PIL import Image
from scipy.ndimage import binary_fill_holes, binary_closing, binary_dilation, distance_transform_edt, gaussian_filter, label, map_coordinates, minimum_filter, shift

ROOT = Path(__file__).resolve().parents[1]
ROUND = runpy.run_path(str(ROOT / "scripts/render-rounded-solitaire-worn.py"))
OVAL = runpy.run_path(str(ROOT / "scripts/render-oval-solitaire-worn.py"))
METALS = ROUND["METALS"]
WEIGHTS = [100, 150, 200, 300, 400]
CUTS = "round oval pear emerald princess marquise cushion asscher heart radiant".split()


def riff(data):
    offset = 12
    while offset + 8 <= len(data):
        name, count = struct.unpack_from("<4sI", data, offset)
        if name == b"DNWH":
            left, top, width, height = struct.unpack_from("<4H", data, offset+8)
            assert width == height == 1000
            return left, top, Image.open(BytesIO(data[offset+16:offset+8+count])).convert("RGBA")
        offset += 8 + count + count % 2
    return None


def encoded(image, quality, method=4):
    buffer = BytesIO()
    image.save(buffer, format="WEBP", quality=quality, method=method)
    return buffer.getvalue()


def register(tip_path, width, crop, cut, weight):
    with Image.open(tip_path) as picture:
        # A premultiplied resize keeps the gold reflection right up to the edge.
        tip = np.asarray(picture.convert("RGBa"), dtype=float)
    yy, xx = np.mgrid[crop[1]:crop[3], crop[0]:crop[2]]
    cx, cy, roll = (502, 556, .41) if cut == "princess" else (510, 558, .346)
    cx, cy = cx*width/1254, cy*width/1254
    k, pitch = 22*width/1254, 1.47
    if cut == "princess":
        # This camera is registered to z=9 rather than the centre's girdle.
        model = (ROOT/"public/models/solitaires-v1/princess"/f"{weight}.bin").read_bytes()
        signature, n, f, _ = struct.unpack_from("<4sIII", model)
        assert signature == b"DN3D"
        diamond = np.frombuffer(model, dtype="<f4", offset=(16+24*n+2*f+3)//4*4).reshape(-1,6)
        dz = diamond[np.argmin(diamond[:,0]),2] - 9
    else:
        dz = 0
    height = dz + .55
    sn, cs = np.sin(roll), np.cos(roll)
    cx += sn*np.cos(pitch)*k*height
    cy -= cs*np.cos(pitch)*k*height
    x = cs*(xx-cx)+sn*(yy-cy)
    y = (-sn*(xx-cx)+cs*(yy-cy))/np.sin(pitch)
    scale = tip.shape[1]*.0405/k
    px, py = .5*tip.shape[1]+x*scale, .5*tip.shape[0]+y*scale
    # The artist's studio plate has roughly 3 px per camera pixel. Low-pass
    # its premultiplied channels before sampling at the camera resolution.
    sigma = max(.5, .34*scale)
    blurred = gaussian_filter(tip, (sigma, sigma, 0), truncate=3)
    sample = np.stack([map_coordinates(c,[py,px],order=1,mode="constant")
                       for c in blurred.transpose(2,0,1)], axis=2)
    return sample[...,:3].copy(), sample[...,3]/255


def contacts(native, donor, metal_diff, color, alpha, cut):
    # The two original alloy exposures register to exactly the same pixels.
    # Constrain the colour cue to each projected CAD tip and seal specular holes.
    parts, count = label(alpha>.38)
    mask = np.zeros(alpha.shape, bool)
    for index in range(1,count+1):
        shape = parts == index
        if shape.sum()<6:
            continue
        limit = 22 if cut=="princess" else 13
        near = distance_transform_edt(~shape) < limit
        gold = (metal_diff > (12 if cut=="princess" else 18)) & near
        core = binary_fill_holes(binary_closing(binary_dilation(gold, iterations=1), iterations=2))
        mask |= core
    remove = np.clip((3-distance_transform_edt(~mask))/2.2,0,1)
    base = np.asarray(native, dtype=float)
    revealed = np.asarray(donor, dtype=float)
    # Match the independently graded camera plate by its immediate neighbours.
    # Exclude metal and include only the same side of a strong facet edge.
    stable = (remove==0) & (alpha<.01)
    difference = np.clip(base-revealed, -24, 24)
    mass = gaussian_filter(stable.astype(float),4.5)
    correction = gaussian_filter(difference*stable[...,None],(4.5,4.5,0)) / np.maximum(.05,mass)[...,None]
    corrected = base + remove[...,None]*(revealed+correction-base)
    # Retain the CAD reflections. A few tiny contacts have no fully covered
    # core at this print size, and use their unmodified studio exposure.
    if (minimum_filter(alpha,size=5)>.98).sum()>0 and (alpha>.99).sum()>75:
        ROUND["match_hand_exposure"](color,alpha,base)
    shadow = .14*gaussian_filter(shift(alpha,(1.2,.4),order=1),1)
    new = corrected*(1-shadow[...,None])*(1-alpha[...,None])+color
    cover = (remove>.001) | (alpha>.001) | (shadow>.001)
    return Image.fromarray(np.dstack([new.clip(0,255).round().astype("uint8"), (255*cover).astype("uint8")]), "RGBA")


def applied(original, patch, crop):
    changed=original.copy().convert("RGB")
    changed.paste(patch.convert("RGB"),crop[:2],patch.getchannel("A"))
    return changed


def volume_envelope(picture, native_patch, left, top):
    preview=encoded(picture.resize((192,192),Image.Resampling.LANCZOS),45)
    patch=encoded(native_patch,82)
    chunk=struct.pack("<4sI4H",b"DNWH",len(patch)+8,left,top,1000,1000)+patch
    out=bytearray(preview+chunk+b"\0"*(len(patch)%2))
    struct.pack_into("<I",out,4,len(out)-8)
    return bytes(out)


def generic(args, cut, weight):
    relative=Path("images/ring-studio-v1")/(cut+"-plain")/str(weight)
    src=args.masters/relative
    photos=[Image.open(src/(m+"-worn.webp")).convert("RGB") for m in METALS]
    width=photos[0].width
    crop=tuple(round(x*width/1000) for x in (244,270,567,607))
    source=[np.asarray(p.crop(crop),dtype=float) for p in photos]
    difference=source[0]-source[1]
    chroma=gaussian_filter(difference[...,0]-difference[...,2],.65)
    for index,metal in enumerate(METALS):
        name=metal+"-worn.webp"
        path=relative/name
        donor=Image.open(args.clean/(cut+"-plain")/str(weight)/name).convert("RGB").crop(crop)
        mat,alpha=register(args.tips/cut/str(weight)/(metal+".png"),width,crop,cut,weight)
        assert (alpha>.5).sum()>40, (cut,weight,metal,"empty projection")
        patch=contacts(photos[index].crop(crop),donor,chroma,mat.copy(),alpha,cut)
        full=applied(photos[index],patch,crop)
        output=args.output/path
        output.parent.mkdir(parents=True,exist_ok=True)
        output.write_bytes(encoded(full,92))
        if args.release:
            old=(args.release/path).read_bytes()
            packed=riff(old)
            if packed:
                left,top,frame=packed
                base=Image.open(args.release/"images/ring-studio-v1/round-pave/100"/name).convert("RGBA")
                base.alpha_composite(frame,(left,top))
                original=base.convert("RGB")
            else:
                original=Image.open(BytesIO(old)).convert("RGB")
            assert original.size==full.size
            patch=contacts(original.crop(crop),donor,chroma,mat.copy(),alpha,cut)
            updated=applied(original,patch,crop)
            out=args.release_output/path
            out.parent.mkdir(parents=True,exist_ok=True)
            if packed:
                # Replace only the small photographic field within the registered
                # alpha tile and retain its feathering into the reference hand.
                box=patch.getbbox()
                bounds=(crop[0]+box[0]-left,crop[1]+box[1]-top,crop[0]+box[2]-left,crop[1]+box[3]-top)
                if min(bounds[0],bounds[1],frame.width-bounds[2],frame.height-bounds[3])>=0:
                    frame.paste(patch.convert("RGB"),(crop[0]-left,crop[1]-top),patch.getchannel("A"))
                else:
                    # A former setting can have a narrow patch at the cut's apex.
                    # Grow that RGBA patch just enough for its new footprint.
                    x0=min(0,bounds[0]);y0=min(0,bounds[1])
                    large=Image.new("RGBA",(max(frame.width,bounds[2])-x0,max(frame.height,bounds[3])-y0))
                    large.alpha_composite(frame,(-x0,-y0))
                    left+=x0;top+=y0
                    large.alpha_composite(patch,(crop[0]-left,crop[1]-top))
                    frame=large
                out.write_bytes(volume_envelope(updated,frame,left,top))
            else:
                out.write_bytes(encoded(updated,91))
        if args.review and metal=="yellow":
            compare=Image.new("RGB",(2*(crop[2]-crop[0]),crop[3]-crop[1]))
            compare.paste(photos[index].crop(crop));compare.paste(full.crop(crop),(crop[2]-crop[0],0))
            compare.save(args.review/f"{cut}-{weight}.jpg",quality=93)


def process(args):
    if args.review:args.review.mkdir(parents=True,exist_ok=True)
    if "round" in args.cuts:
        for weight in args.weights:
            ns=argparse.Namespace(weights=[weight],exposures=args.exposures,tips=args.tips/"round",review=args.review)
            ROUND["main"](ns,args.output/"images/gallery/round-plain/atelier-9434-v1")
    if "oval" in args.cuts:
        def registered(tips,u,v,dimensions):
            # Round & oval share the validated reference camera for this run.
            w,h=tips.size; k=2*188/(6.5*1254)
            sx=w*(630/1254+k*dimensions["widthMm"]*.5*u)
            sy=h*(607/1254+k*dimensions["lengthMm"]*.5*v)
            rgba=np.asarray(tips.convert("RGBa"),dtype=float)
            projected=OVAL["sample"](rgba,sx,sy)
            return projected[...,:3], projected[...,3]/255
        OVAL["render"](argparse.Namespace(weights=args.weights,tips=args.tips/"oval",output=args.output/"images/gallery/oval-plain/pointes-9434-v1",review=args.review),project=registered)
    for cut in args.cuts:
        if cut in ("round","oval"):continue
        for weight in args.weights:
            generic(args,cut,weight)
            print(cut,weight,"three registered ogive exposures",flush=True)


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("tips",type=Path)
    p.add_argument("--clean",type=Path,required=True)
    p.add_argument("--exposures",type=Path,required=True)
    p.add_argument("--masters",type=Path,help="Root containing original full-resolution fancy on-hand exposures")
    p.add_argument("--output",type=Path,default=ROOT/"public")
    p.add_argument("--release",type=Path)
    p.add_argument("--release-output",type=Path)
    p.add_argument("--review",type=Path)
    p.add_argument("--cuts",nargs="+",choices=CUTS,default=CUTS)
    p.add_argument("--weights",nargs="+",type=int,choices=WEIGHTS,default=WEIGHTS)
    args=p.parse_args()
    if args.release and not args.release_output:p.error("--release needs --release-output")
    if any(cut not in ("round","oval") for cut in args.cuts):
        if args.masters is None:p.error("Fancy exposures need --masters containing their original photographs")
        if args.masters.resolve()==args.output.resolve():p.error("Use separate original and output folders")
    process(args)
