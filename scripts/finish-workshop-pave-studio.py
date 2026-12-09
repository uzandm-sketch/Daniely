"""Transfer a measured shank between otherwise identical studio exposures.

Use render-ring-collection.mjs with --surface-depth on both mounted geometries,
also rendering each 1 ct catalogue cover with --catalogue. Pass the previous
release's image tree so the original central stone, claws, lighting, engraving
and native photographic framing carry forward in their respective views.
"""
import argparse
import gzip
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter


def load_rgb(path):
    with Image.open(path) as img:
        return np.asarray(img.convert("RGB"), dtype=np.uint8)


def load_depth(path):
    with gzip.open(path, "rb") as stream:
        raw = np.frombuffer(stream.read(), "<u2")
    side = int(raw.size ** .5)
    return raw.reshape(side, side)


def matte_from_depth(before, after, resolution):
    changed = np.abs(before.astype(np.int32) - after.astype(np.int32)) >= 2
    if not changed.any():
        raise ValueError("The two registered mountings have no visible sleeve difference")
    high = Image.fromarray(changed.astype(np.uint8) * 255)
    # Recover antialiased material boundaries and the original WebP chroma footprint.
    matte = high.filter(ImageFilter.MaxFilter(5)).resize(resolution, Image.Resampling.LANCZOS)
    return np.asarray(matte.filter(ImageFilter.GaussianBlur(.45)), dtype=np.float32) / 255


def visible_metal(yellow, white, depth):
    lum = yellow.astype(np.float32)
    warmth = lum[:,:,0] - lum[:,:,2]
    if white is not None:
        neutral = white.astype(np.float32)
        warmth -= neutral[:,:,0] - neutral[:,:,2]
    on_metal = Image.fromarray((warmth > 18).astype("uint8") * 255)
    inside = np.asarray(on_metal.filter(ImageFilter.MinFilter(3))) > 0
    visible = Image.fromarray((depth > 0).astype("uint8")).resize(
        (yellow.shape[1], yellow.shape[0]), Image.Resampling.NEAREST)
    return inside & (np.asarray(visible) > 0), np.clip((warmth-7)/14,0,1)


def match_finish(prior_render, prior_photo, candidate, original_mask, candidate_weight):
    # Use the unchanged shot's polished metal as the reference. The colour
    # correction is estimated in the corresponding metal, across a full range
    # of reflections. It must not colour the brilliant facets or the paper.
    y = prior_render.astype(np.float32) @ [.2126,.7152,.0722]
    new_y = candidate.astype(np.float32) @ [.2126,.7152,.0722]
    differences = prior_photo.astype(np.int16) - prior_render.astype(np.int16)
    levels, offsets = [], []
    for low in range(0,256,16):
        sel = original_mask & (y >= low) & (y < low + 16)
        if np.count_nonzero(sel) >= 12:
            levels.append(float(np.median(y[sel])))
            offsets.append(np.median(differences[sel],axis=0).clip(-28,28))
    out = candidate.astype(np.float32)
    if len(levels) > 1:
        curves = np.asarray(offsets)
        for channel in range(3):
            correction = np.interp(new_y, levels, curves[:,channel])
            out[:,:,channel] += correction * candidate_weight
    return out


def transfer(base_rel, stem, before, after, old_images, old_sources, dest, angle, catalogue):
    golds = ["yellow"] if catalogue else ["yellow","white","rose"]
    names = ([stem+".webp"] if catalogue else [m+"-"+angle+".webp" for m in golds])
    d0, d1 = [load_depth(root/(stem+".depth.gz")) for root in (before, after)]
    old = [load_rgb(before/name) for name in names]
    new = [load_rgb(after/name) for name in names]
    size = (new[0].shape[1], new[0].shape[0])
    mask = matte_from_depth(d0, d1, size)
    old_metal,_ = visible_metal(old[0],old[1] if len(old)>1 else None,d0)
    _, new_metal = visible_metal(new[0],new[1] if len(new)>1 else None,d1)
    for name, source, target in zip(names,old,new):
        rel = base_rel/name
        photo = old_images/rel
        if not photo.exists():
            # The 1 ct yellow gallery fallback is not shipped when a separate
            # catalogue exposure exists; keep the source fallback current too.
            photo = old_sources/rel
        base = load_rgb(photo)
        if source.shape != target.shape or source.shape != base.shape:
            raise ValueError(f"Camera dimensions do not agree for {rel}")
        corrected = match_finish(source,base,target,old_metal,new_metal)
        mixed = base + mask[:,:,None] * (corrected - base)
        destination = dest/rel
        destination.parent.mkdir(exist_ok=True,parents=True)
        quality = 72 if angle=="threequarter" else 69 if angle=="front" else 77
        Image.fromarray(mixed.round().clip(0,255).astype("uint8")).save(
            destination, format="WEBP", quality=quality, method=4, exact=True)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--before", type=Path, required=True)
    p.add_argument("--after", type=Path, required=True)
    p.add_argument("--cards-before", type=Path, required=True)
    p.add_argument("--cards-after", type=Path, required=True)
    p.add_argument("--previous-photos", type=Path, required=True)
    p.add_argument("--previous-sources", type=Path, required=True)
    p.add_argument("--output", type=Path, required=True)
    p.add_argument("ids", nargs="+")
    args=p.parse_args()
    for model in args.ids:
        for weight in [100,150,200,300,400]:
            key=Path(model)/str(weight)
            for angle in ["front","profile","threequarter"]:
                transfer(Path("ring-studio-v1")/key,angle,
                    args.before/key,args.after/key,args.previous_photos,args.previous_sources,
                    args.output,angle,False)
        transfer(Path("catalogue-front-v1"),model,args.cards_before,args.cards_after,
                 args.previous_photos,args.previous_sources,args.output,"front",True)
        print(model,flush=True)

if __name__=="__main__":
    main()
