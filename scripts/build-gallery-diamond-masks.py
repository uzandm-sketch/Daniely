"""Prepare diamond mattes for galleryPhoto's photographic #finish plates.

Run from any directory with Python, Pillow, NumPy and SciPy. The RGB channels
correspond to yellow, white and rose gold. Tiles are front, profile, three-
quarter and worn, in the same positions as the metal-finish atlas.
"""
import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parents[1]
IMAGES = ROOT / "public/images"
OUTPUT = IMAGES / "diamond-masks"
SIZE = 224
ANGLES = ("front", "profile", "threequarter", "worn")
METALS = ("yellow", "white", "rose")
FITTINGS = json.loads((ROOT / "lib/gallery-fittings.json").read_text())
Y, X = np.mgrid[:SIZE, :SIZE] * (1000 / SIZE)
CAD_ONLY = {"marquise", "emerald", "princess", "asscher", "radiant", "heart", "cushion", "round", "oval"}


# The four band collections predate gallery-fittings.json. Centres are traced
# on their worn 224 px plates, where light fabric can resemble white gold.
WORN_BANDS = {
    "round-eternity": ((77, 104), (119, 107), (105, 108)),
    "oval-eternity": ((91, 105), (91, 95), (102, 90)),
    "round-u-half": ((90, 99), (90, 99), (90, 99)),
    "oval-u-half": ((89, 99), (89, 99), (89, 99)),
}


def head_region(fitting):
    """Authored settings may describe a head, paired heads, or a line of stones."""
    region = np.zeros((SIZE, SIZE), dtype=bool)
    if len(fitting) == 5:
        x, y, rx, ry, width = fitting
        radial = np.sqrt(((X - x) / rx) ** 2 + ((Y - y) / ry) ** 2)
        return np.abs(radial - 1) < 1.6 * width / min(rx, ry)
    if len(fitting) == 16:
        left, right, radius, *centres = fitting
        height = np.interp(X, np.linspace(left, right, len(centres)), centres)
        return (X >= left - radius) & (X <= right + radius) & (np.abs(Y - height) <= radius)
    for x, y, rx, ry in np.reshape(fitting, (-1, 4)):
        region |= ((X - x) / max(rx, 1)) ** 2 + ((Y - y) / max(ry, 1)) ** 2 <= 1.08
    return region


def diamond_matte(photo, metal, fitting, product, angle, colour):
    rgb = np.asarray(photo.convert("RGB").resize((SIZE, SIZE), Image.Resampling.LANCZOS), dtype="float32")
    red, green, blue = rgb.transpose(2, 0, 1)
    light = .213 * red + .715 * green + .072 * blue
    warm = red - blue
    average = ndi.uniform_filter(light, 5)
    contrast = np.sqrt(np.maximum(0, ndi.uniform_filter(light * light, 5) - average ** 2))
    # Locate polished facets from their spectral neutrality and local tonal range.
    # Warm skin, ivory studio walls and the already traced metal are excluded.
    # The authored white-metal channel is intentionally translucent (its polish
    # needs a gentler adjustment). It still represents an opaque piece of gold.
    protection = np.minimum(1, metal * (2.2 if colour == "white" else 1))
    open_surface = protection < .55
    neutral = (warm < 18) & (light > 42) & (np.abs(green - (red + blue) / 2) < 15)
    if angle == "worn":
        # A stone only a few pixels wide picks up reflected skin and gold.
        # Compare those pixels to the skin around the setting.
        reflected = (warm < 54) & (light > average + 4) & (warm < ndi.uniform_filter(warm, 11) - 7)
        neutral |= reflected
    cool = (warm < 6) | (blue > 229)
    distance = ndi.distance_transform_edt(metal < .23)
    core = head_region(fitting)
    # On a plain shank, a white flash along the band is still metal. Only
    # search outside the setting on models with actual additional diamonds.
    rows = product.startswith(("tennis-", "necklace-")) or product.endswith(("-eternity", "-u-half"))
    pave = product.endswith(("-pave", "-halopave", "-hiddenhalopave", "-channel", "-splithalo", "-pavebail"))
    eligible = core.copy()
    if rows or pave:
        side_stones = distance < (3.4 if angle == "worn" else 6)
        if pave and fitting and angle == "profile":
            side_stones &= Y < fitting[1] + fitting[3] + 160
        elif pave and fitting and angle in ("threequarter", "worn"):
            reach = .14 if angle == "threequarter" else .12
            side_stones &= ndi.distance_transform_edt(~core) < SIZE * reach
        eligible |= side_stones
    if not fitting:
        eligible = distance < (3.6 if angle == "worn" else 46)
        if angle == "worn" and product in WORN_BANDS:
            cx, cy = WORN_BANDS[product][METALS.index(colour)]
            eligible = ((X * SIZE / 1000 - cx) / 40) ** 2 + ((Y * SIZE / 1000 - cy) / 18) ** 2 < 1
    seeds = eligible & open_surface & neutral & ((contrast > 12) | (cool & (contrast > 4)))
    # A large flat table can meet a highly textured crown. Recover that interior
    # while limiting expansion onto an adjacent sleeve or neutral studio surface.
    neighbours = ndi.maximum_filter(seeds, size=7)
    facets = seeds | (neighbours & eligible & open_surface & neutral & (cool | (contrast > 5)))
    facets = ndi.binary_closing(facets, structure=np.ones((3, 3)), border_value=0)
    facets = ndi.binary_fill_holes(facets)
    # Keep small pavé grains in their original positions and holes under prongs.
    supported = (ndi.uniform_filter(seeds.astype("float32"), 5) >= .075)
    facets &= ndi.binary_fill_holes(supported)
    edge = ndi.gaussian_filter(facets.astype("float32"), .50)
    # Redistribute soft mask edges without colouring the photographed gold.
    edge *= np.clip((.72 - protection) / .63, 0, 1)
    edge *= np.clip(((66 if angle == "worn" else 44) - warm) / 19, 0, 1)
    return (np.rint(15 * edge).astype("uint8") * 17)


def guide_white_gold(tile, positions, angle):
    """Register the two warm-metal views to disambiguate silver prongs and facets."""
    white = np.asarray(positions[1]).reshape(-1, 4)
    support = np.zeros((SIZE, SIZE), dtype=bool)
    for channel in (0, 2):
        source = np.asarray(positions[channel]).reshape(-1, 4)
        for (cx, cy, rx, ry), (sx, sy, srx, sry) in zip(white, source):
            px = sx + (X - cx) * srx / max(rx, 1)
            py = sy + (Y - cy) * sry / max(ry, 1)
            sample = ndi.map_coordinates(tile[:, :, channel], [py * SIZE / 1000, px * SIZE / 1000],
                                         order=1, mode="constant")
            support |= sample >= 51
    # Different photographs have slightly different camera and setting angles.
    # A padded guide vetoes reflections on the opposite shank without copying
    # the other image's facet boundaries into this one.
    radius = np.clip(.09 * np.max(white[:, 2:]) * SIZE / 1000, 2, 7)
    if angle != "front":
        radius *= 1.35
    distance = ndi.distance_transform_edt(~support)
    tile[:, :, 1] = np.rint(tile[:, :, 1] * np.clip(radius + 1 - distance, 0, 1))


def build(product):
    atlas = np.zeros((SIZE * 2, SIZE * 2, 3), dtype="uint8")
    finish = np.asarray(Image.open(IMAGES / "finishes" / (product + ".webp")).convert("RGB")) / 255.
    lead = "profile" if product.endswith(("-hiddenhalo", "-hiddenhalopave")) else "front"
    fittings = FITTINGS.get(product)
    near_empty = []
    for a, angle in enumerate(ANGLES):
        y, x = (a // 2) * SIZE, (a % 2) * SIZE
        for m, colour in enumerate(METALS):
            if colour == "yellow" and angle == lead:
                file = IMAGES / (product + ".webp")
            else:
                file = IMAGES / "gallery" / product / (colour + "-" + angle + ".webp")
            with Image.open(file) as photo:
                component = diamond_matte(photo, finish[y:y + SIZE, x:x + SIZE, m],
                                          fittings[a][m] if fittings else [], product, angle, colour)
            atlas[y:y + SIZE, x:x + SIZE, m] = component
        if fittings and all(len(v) in (4, 8) for v in fittings[a]) and not product.startswith(("tennis-", "necklace-")):
            guide_white_gold(atlas[y:y + SIZE, x:x + SIZE], fittings[a], angle)
        for m, colour in enumerate(METALS):
            if np.count_nonzero(atlas[y:y + SIZE, x:x + SIZE, m] >= 68) < 4:
                near_empty.append(colour + "-" + angle)
    Image.fromarray(atlas).save(OUTPUT / (product + ".png"), compress_level=8)
    return product, near_empty


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("products", nargs="*")
    parser.add_argument("--workers", type=int, default=3)
    args = parser.parse_args()
    products = args.products or sorted(p.stem for p in (IMAGES / "finishes").glob("*.webp")
                                       if p.stem not in {cut + "-plain" for cut in CAD_ONLY})
    OUTPUT.mkdir(exist_ok=True)
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        for product, sparse in pool.map(build, products):
            if sparse:
                print(product, ", ".join(sparse), flush=True)
    print(f"{len(products)} atlases / {len(products) * 12} plates", flush=True)
