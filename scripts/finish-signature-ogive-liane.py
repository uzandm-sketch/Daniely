"""Apply the registered six-claw CAD patches to Liane's original photographs."""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, maximum_filter, distance_transform_edt

CROPS = {"front":(244,245), "profile":(247,3), "threequarter":(243,0), "worn":(345,399)}


def compose(source, layers, destination):
    destination.mkdir(parents=True, exist_ok=True)
    for angle, (x, y) in CROPS.items():
        folder = layers/angle
        old_mask = np.asarray(Image.open(folder/"old-tips.png").convert("L"))/255.
        new_mask = np.asarray(Image.open(folder/"finished-tips.png").convert("L"))/255.
        side = len(old_mask)
        for metal in ("yellow", "white", "rose"):
            name = f"{metal}-{angle}.webp"
            image = np.asarray(Image.open(source/name).convert("RGB")).copy()
            photo = image[y:y+side, x:x+side].astype(float)
            target = np.asarray(Image.open(folder/(metal+".png")).convert("RGBA")).astype(float)
            old_render = np.asarray(Image.open(folder/("old-"+metal+".png")).convert("RGB")).astype(float)
            solid = old_mask > .96
            # Transfer the local studio exposure of this metal and this view. The
            # original workshop band provides the colours of the polished gold.
            weights = np.array([.2126, .7152, .0722])
            source_light = old_render[solid] @ weights
            sample = photo[solid]
            order = np.argsort(sample @ weights)
            anchors = np.linspace(0, 1, 25)
            levels = np.quantile(source_light, anchors)
            colors = []
            for t in anchors:
                first = int(max(0, t-.025)*(len(order)-1))
                last = int(min(1, t+.025)*(len(order)-1))+1
                colors.append(np.median(sample[order[first:last]], axis=0))
            light = target[:,:,:3] @ weights
            gold = np.stack([np.interp(light, levels, ch) for ch in np.array(colors).T], axis=2)
            target[:,:,:3] += new_mask[:,:,None]*(gold-target[:,:,:3])
            # Reuse actual paper or skin next to the original claw when the narrower
            # top reveals that surface; inside the crown use the mounted stone's facets.
            cover = maximum_filter(old_mask, 5) > .035
            donors = cover | (target[:,:,3] > 6)
            near = distance_transform_edt(donors, return_distances=False, return_indices=True)
            substrate = photo[tuple(near)]
            alpha = target[:,:,3,None]/255
            render = target[:,:,:3]*alpha + substrate*(1-alpha)
            # Optical antialiasing at the boundary of the unchanged original stem.
            opacity = np.maximum(new_mask, gaussian_filter(maximum_filter(old_mask, 3), .48))
            opacity = np.clip(opacity, 0, 1)[:,:,None]
            patch = opacity*render + (1-opacity)*photo
            image[y:y+side, x:x+side] = np.clip(np.rint(patch),0,255).astype(np.uint8)
            Image.fromarray(image).save(destination/name, quality=91, method=6)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("source", type=Path)
    p.add_argument("layers", type=Path)
    p.add_argument("destination", type=Path)
    args = p.parse_args()
    compose(args.source, args.layers, args.destination)
