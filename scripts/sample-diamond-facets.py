"""Prepare face-up optical references from each cut's own studio photograph."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt

photos = Path("public/images")
dest = photos / "diamond-facets"
dest.mkdir(exist_ok=True)

# Bounds in the original face-up image, measured on a 500 px proof.
boxes = {
    "princess": (184, 193, 318, 327), "cushion": (159, 170, 342, 343),
    "asscher": (158, 169, 339, 350), "radiant": (172, 146, 329, 367),
    "heart": (157, 167, 343, 341), "marquise": (188, 121, 312, 362),
}
# Leave a soft margin inside the girdle, clear of the photographed prongs.
square = [(0,.19),(.19,0),(.81,0),(1,.19),(1,.81),(.81,1),(.19,1),(0,.81)]
heart = [(.06,.23),(.17,.10),(.30,.06),(.42,.12),(.50,.22),(.57,.13),(.72,.05),
         (.85,.09),(.94,.23),(.94,.46),(.85,.61),(.50,.92),(.16,.61),(.06,.43)]
marquise = [(.5,.03),(.73,.21),(.89,.37),(.96,.50),(.89,.66),(.70,.84),
            (.50,.97),(.28,.82),(.11,.66),(.04,.50),(.12,.34),(.30,.16)]
for cut, bounds in boxes.items():
    photo = Image.open(photos / f"{cut}-plain.webp").convert("RGB")
    patch = photo.crop(tuple(round(k*photo.width/500) for k in bounds))
    w, h = patch.size
    polygon = {"heart": heart, "marquise": marquise}.get(cut, square)
    mask = Image.new("L", (w,h))
    ImageDraw.Draw(mask).polygon([(round(x*(w-1)),round(y*(h-1))) for x,y in polygon], fill=255)
    rgb = np.asarray(patch).astype(float)
    warm = (rgb[:,:,0]-rgb[:,:,2]) > 28
    # Protect the side prongs on the marquise as well as the four corner tips.
    valid = (np.asarray(mask)>0) & ~warm
    dist = distance_transform_edt(valid)
    edge = distance_transform_edt(np.pad(np.asarray(mask)>0,1))[1:-1,1:-1]
    alpha = np.minimum(np.clip((edge/min(w,h)-.022)/.060,0,1),np.clip((dist-.6)/2.5,0,1))
    patch.putalpha(Image.fromarray(np.round(255*alpha).astype("uint8")))
    patch.save(dest / f"{cut}.webp", quality=97, method=6)
