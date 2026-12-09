"""Register the four workshop 9434 CAD prongs to the existing on-finger photographs.

Generate native front masks using ROUND_WORN_PLATES in the studio renderer,
then run this script with that directory. The delivered WebPs contain only
the four local retouches; the photographed hands are served from their
existing URLs, preserving the background and skin texture.
"""
import argparse
from io import BytesIO
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, shift, minimum_filter

ROOT = Path(__file__).resolve().parents[1]
CROP = (370, 420, 650, 700)
METALS = ("yellow", "white", "rose")
# Diamond edge fit on each individually exposed hand, (cx, cy, rx, ry, shear).
CAMERAS = {
    100: [(508.78,558.06,71.36,72.61,0), (508.23,558.25,71.09,72.05,0), (507.96,558.19,70.85,72.22,.01)],
    150: [(509.79,556.10,79.76,81.28,.01), (509.25,556.11,80.07,81.37,.01), (509.12,555.58,79.36,81.14,.01)],
    200: [(508.22,557.28,85.16,87.80,0), (507.43,556.71,85.29,87.33,0), (507.32,556.02,84.79,87.15,.01)],
    300: [(510.48,555.73,94.91,95.91,.01), (510.39,555.47,94.94,96.17,.01), (510.46,555.33,95.26,97.08,0)],
    400: [(508.59,552.58,99.90,102.14,.03), (508.32,552.57,99.89,102.01,.03), (507.49,552.14,99.97,101.99,.03)],
}
STONE_DIAMETER = {100:6.5, 150:7.4, 200:8.0, 300:9.2, 400:10.2}
ROLL = {100:18., 150:17., 200:16., 300:15., 400:14.5}


def hand_path(weight, metal):
    if (weight,metal) == (100,"yellow"):
        return "images/gallery/round-plain/porte-calibre-v1/100/yellow-worn.webp"
    return f"images/9434/{weight}/studio/{metal}-worn.webp"


def sample(image, y, x):
    return np.stack([map_coordinates(c, [y,x], order=1, mode="nearest")
                     for c in image.transpose(2,0,1)], axis=2)


LUMA = np.array([.2126, .7152, .0722])


def oval_worn_reference():
    # The registered 4 ct oval is the approved photograph on this same hand.
    # Read its finished studio exposures, before web compression or cropping.
    folder = ROOT / "scripts/assets/ring-photo-cache"
    spans = json.loads((folder/"index.json").read_text())["models"]["oval-plain"]["spans"]
    samples = {}
    with (folder/"oval-plain.pack").open("rb") as pack:
        for name, offset, size in spans:
            if not name.startswith("400/"):
                continue
            pack.seek(offset)
            metal = Path(name).name.split("-")[0]
            samples[metal] = np.array(Image.open(BytesIO(pack.read(size))).convert("RGB"), dtype=float)
    yellow, white = samples["yellow"], samples["white"]
    metal_contrast = (yellow[...,0]-yellow[...,2]) - (white[...,0]-white[...,2])
    y, x = np.mgrid[:yellow.shape[0],:yellow.shape[1]]
    # Isolate the native tips with the same mask across all three exposures.
    tips = np.zeros(y.shape, dtype=bool)
    for cx, cy in [(365,363),(491,411),(451,527),(319,481)]:
        tips |= np.hypot(x-cx,y-cy)<10
    distance = np.hypot(x-405,y-445)
    shoulder = (distance>107) & (distance<143)
    core = minimum_filter(metal_contrast, size=3)>11
    reference = {}
    for metal, photo in samples.items():
        # The original white-gold capture carries a warm skin reflection along
        # the outside edge. Sample its polished silver surface for the alloy.
        alloy = core & (np.ptp(photo,axis=2)<16) if metal=="white" else core
        reference[metal] = photo[tips&alloy], photo[shoulder&alloy]
    return reference


def polish_tint(samples, levels):
    brightness = samples @ LUMA
    tint = samples - brightness[:,None]
    anchors, tones = [], []
    for target in range(20,246,12):
        selected = np.abs(brightness-target)<11
        if selected.sum()>=8:
            anchors.append(np.median(brightness[selected]))
            tones.append(np.median(tint[selected],axis=0))
    return np.stack([np.interp(levels,anchors,c) for c in np.array(tones).T],axis=-1)


def match_worn_polish(material, cover, reference):
    # Transfer only chromaticity at equal camera exposure. The dome retains
    # its own photographed reflections, occlusion and native antialiasing.
    lit = material[...,:3]/np.maximum(cover[...,None],1e-7)
    light = lit @ LUMA
    levels = np.arange(256)
    local = polish_tint(lit[minimum_filter(cover,size=3)>.97], levels)
    oval_tip, oval_shoulder = (polish_tint(samples,levels) for samples in reference)
    correction = np.clip(.78*oval_tip + .22*oval_shoulder - local,-15,15)
    correction -= (correction @ LUMA)[:,None]
    # Near-black occlusions and white highlights must retain their neutrality.
    fade = np.minimum(np.clip((levels-18)/44,0,1),np.clip((251-levels)/28,0,1))
    shift = np.stack([np.interp(light,levels,c*fade) for c in correction.T],axis=-1)
    material[...,:3] += shift*cover[...,None]


def match_hand_exposure(material, cover, original):
    # Use the photographed metal to expose the new reflections to the hand
    # camera. Only their levels transfer, so the former split highlight and
    # dark seam cannot be drawn back onto the smooth button.
    core = minimum_filter(cover, size=5)>.98
    light = (material[...,:3] @ LUMA) / np.maximum(cover,1e-7)
    # The polished flank carries the dark reflection of the room. Expose the
    # flank to the hand, and taper the adjustment into the bright studio card.
    levels = [0,8,22,42,65,82,94,100]
    source = np.percentile(light[core],levels)
    photographed = np.percentile(original[core] @ LUMA,levels)
    influence = np.array([.85,.94,.92,.79,.63,.37,.10,0])
    shift = influence * np.clip(photographed-source,-100,16)
    target = np.maximum.accumulate(source+shift)
    material[...,:3] += np.interp(light,source,target-source)[...,None]*cover[...,None]


def worn_patch(photo, tips, camera, weight, reference):
    cx, cy, rx, ry, shear = camera
    yy, xx = np.mgrid[CROP[1]:CROP[3], CROP[0]:CROP[2]]
    dy = (yy-cy) / ry
    dx = (xx-cx) / rx + shear*dy
    radial, angle = np.hypot(dx,dy), np.arctan2(dy,dx)
    roll = np.deg2rad(ROLL[weight])
    # All four old photographic tips are teardrops. Reveal just the obscured
    # facet and finger immediately underneath, at their original diamond radius.
    cleanup = np.zeros_like(radial)
    # Assign each pixel the nearest claw direction, including clear skin just
    # beyond the patch, so its exposure can be matched to both flanks.
    near_angle = roll + np.pi/4 + (np.pi/2)*np.rint((angle-roll-np.pi/4)/(np.pi/2))
    turn = np.sign(np.sin(2*(near_angle-roll))) * np.pi/4
    for a in roll + np.deg2rad([45,135,225,315]):
        along = (dx*np.cos(a) + dy*np.sin(a)-1) * rx
        cross = (-dx*np.sin(a) + dy*np.cos(a)) * rx
        # The previous toe also cast a fine crescent onto the finger. Restore
        # through this outer contact shadow, keeping the smaller facet repair
        # on the diamond side of the girdle.
        skin_side = np.clip((radial-0.98)*rx/3,0,1)
        distance = np.hypot((along-1)/(22+4*skin_side), cross/(15.7+7.3*skin_side))
        brush = np.clip((1.1-distance)*9, 0, 1)
        cleanup = np.maximum(cleanup,brush)
    ca, sa = np.cos(angle+turn), np.sin(angle+turn)
    clean = sample(photo, cy+ry*radial*sa, cx+rx*radial*(ca-shear*sa))
    # Outside the girdle, local skin colour and the contact-shadow gradient
    # vary with azimuth. Interpolate two flanking samples at the same radius
    # to preserve the finger's natural tonal falloff right beside each tip.
    shoulder = 21.0 / rx
    offset = np.arctan2(np.sin(angle-near_angle),np.cos(angle-near_angle))
    mix = np.clip(.5 + .5*offset/shoulder, 0, 1)[...,None]
    skin = np.zeros_like(clean)
    for a, fraction in [(near_angle-shoulder,1-mix),(near_angle+shoulder,mix)]:
        sy, sx = np.sin(a), np.cos(a)
        skin += fraction*sample(photo, cy+ry*radial*sy, cx+rx*radial*(sx-shear*sy))
    original = photo[CROP[1]:CROP[3], CROP[0]:CROP[2]]
    surrounding = ((radial>1.02) & (cleanup<.001) & (np.abs(np.sin(angle-roll))>.4)).astype(float)
    mass = gaussian_filter(surrounding,5.5)
    difference = gaussian_filter((original-skin)*surrounding[...,None],(5.5,5.5,0))
    skin += difference / np.maximum(.01,mass)[...,None]
    texture = sample(photo, yy+29*np.sin(near_angle), xx+29*np.cos(near_angle))
    skin += .65*(texture-gaussian_filter(texture,(2.4,2.4,0)))
    out = np.clip((radial-1)*rx + .3,0,1)[...,None]
    clean = clean*(1-out)+skin*out

    # Reproject the metal-only face render to this camera. Premultiplied
    # interpolation avoids dark fringes around highlights and across the stone.
    height, width = tips.shape[:2]
    tip_radius = width*188/1254*STONE_DIAMETER[weight]/6.5
    u = width*630/1254 + tip_radius*(dx*np.cos(roll)+dy*np.sin(roll))
    v = height*607/1254 + tip_radius*(-dx*np.sin(roll)+dy*np.cos(roll))
    # The isolated buttons already carry their continuous polished reflections.
    # Sampling the old photographed toes here would reintroduce their split
    # highlight and cut into the round outline near the girdle.
    alpha = tips[...,3:4]/255
    material = sample(np.concatenate([tips[...,:3]*alpha,alpha], axis=2), v, u)
    cover = np.clip(material[...,3],0,1)
    match_hand_exposure(material, cover, original)
    match_worn_polish(material, cover, reference)
    # A subtle contact shadow beneath the newly exposed lower edges follows
    # the photographed light. Limit the darkening to the immediate contact.
    shade = .16*gaussian_filter(shift(cover,(1.7,.6),order=1),1.5)
    underlying = cleanup[...,None]*clean + (1-cleanup[...,None])*original
    composite = underlying*(1-shade[...,None])*(1-cover[...,None])+material[...,:3]
    # Preserve all untouched pixels and their base photograph's native encoding.
    mask = (cleanup>0) | (cover>0) | (shade>.002)
    result = np.dstack([np.where(mask[...,None],composite,0),255.*mask])
    return Image.fromarray(result.clip(0,255).round().astype("uint8"))


def main(args, out=ROOT/"public/images/gallery/round-plain/atelier-9434-v1"):
    references = oval_worn_reference()
    for weight in args.weights:
        for index, metal in enumerate(METALS):
            photo = Image.open(args.exposures/(hand_path(weight,metal)+".png")).convert("RGB")
            tips = Image.open(args.tips/str(weight)/(metal+".png")).convert("RGBA")
            patch = worn_patch(np.array(photo,dtype=float), np.array(tips,dtype=float),
                               CAMERAS[weight][index], weight, references[metal])
            folder = out/str(weight)
            folder.mkdir(parents=True, exist_ok=True)
            patch.save(folder/(metal+"-worn-patch.webp"), lossless=True, method=6)
            if args.review is not None:
                args.review.mkdir(parents=True,exist_ok=True)
                original = photo.convert("RGBA")
                corrected = original.copy()
                corrected.alpha_composite(patch, CROP[:2])
                pair = Image.new("RGB", (560,280))
                pair.paste(original.crop(CROP), (0,0))
                pair.paste(corrected.crop(CROP), (280,0))
                pair.save(args.review/f"{weight}-{metal}.png")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tips",type=Path)
    parser.add_argument("--weights",type=int,nargs="+",default=list(CAMERAS))
    parser.add_argument("--review",type=Path)
    parser.add_argument("--exposures",type=Path,required=True,help="Calibrated PNGs produced by round-worn-camera.mjs")
    main(parser.parse_args())
