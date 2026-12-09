"""Register the new oval CAD terminals to the fifteen original on-hand exposures.

The tips directory holds the four visible claws rendered on transparent 1408 px
square plates. The permanent studio archives supply the HD hand and backdrop.
"""
from argparse import ArgumentParser
from io import BytesIO
import base64
import gzip
import json
from pathlib import Path
import runpy

import numpy as np
from PIL import Image
from scipy.ndimage import (binary_closing, binary_fill_holes, distance_transform_edt,
                           gaussian_filter, label, map_coordinates, shift)

ROOT = Path(__file__).resolve().parents[1]
METALS = ("yellow", "white", "rose")
# Centre, gemstone radii and roll fitted to the girdle in the native hand exposure.
CAMERAS = {
    100: (406.547, 444.485, 52.597, 69.964, 20.014),
    150: (406.241, 444.270, 56.968, 78.524, 19.138),
    200: (406.208, 444.406, 61.327, 87.255, 19.722),
    300: (406.359, 444.341, 74.662, 95.878, 19.777),
    400: (406.364, 444.241, 83.263, 104.616, 20.051),
}
LEFT, TOP, RIGHT, BOTTOM = 273, 306, 542, 582


def camera_plates():
    assets = ROOT / "scripts/assets"
    archive = assets / "ring-photo-cache"
    masks = json.loads(gzip.decompress((assets/"worn-studio-masks.json.gz").read_bytes()))
    result = {}
    with (archive/"oval-plain.pack").open("rb") as pack:
        # These fifteen photographs were archived in path order as complete
        # RIFF streams. Their own lengths survive changes to the delivery index.
        paths = sorted(f"{weight}/{metal}-worn.webp" for weight in CAMERAS for metal in METALS)
        for path in paths:
            header = pack.read(12)
            assert header[:4] == b"RIFF" and header[8:] == b"WEBP"
            remain = int.from_bytes(header[4:8], "little") - 4
            photo = Image.open(BytesIO(header+pack.read(remain))).convert("RGB")
            assert photo.size == (1000, 1000)
            key = "/images/ring-studio-v1/oval-plain/" + path
            matte = masks["masks"][masks["paths"][key]]
            decoded = Image.open(BytesIO(base64.b64decode(matte))).convert("L")
            # Use the same registered paper mask and vertical studio gradient
            # as worn-studio.mjs, before the delivery photograph is compressed.
            alpha = np.asarray(decoded.resize(photo.size, Image.Resampling.BICUBIC), dtype=float)[..., None]/255
            t = np.linspace(0, 1, photo.height)[:, None, None]
            paper = np.array([249., 246., 243.])-t*np.array([11., 13., 13.])
            camera = np.asarray(photo, dtype=float)
            composed = (camera+alpha*(paper-camera)).round().clip(0, 255).astype("uint8")
            weight, name = path.split("/")
            result[int(weight), name.split("-")[0]] = Image.fromarray(composed)
        assert not pack.read(1), "Unexpected additional oval workshop exposures"
    return result


def sample(photo, x, y):
    return np.stack([map_coordinates(plane, [y, x], order=1, mode="nearest")
                     for plane in photo.transpose(2, 0, 1)], axis=-1)


def fit(weight, photos):
    cx, cy, rx, ry, angle = CAMERAS[weight]
    cos, sin = np.cos(np.deg2rad(angle)), np.sin(np.deg2rad(angle))
    yy, xx = np.mgrid[TOP:BOTTOM, LEFT:RIGHT]
    x, y = xx-cx, yy-cy
    u, v = (cos*x+sin*y)/rx, (-sin*x+cos*y)/ry
    radius, theta = np.hypot(u, v), np.arctan2(v, u)
    # Differentiate the actual alloys at identical camera coordinates. Limit
    # restoration to the four metal islands around the central stone.
    delta = np.asarray(photos[0], dtype=float) - np.asarray(photos[1], dtype=float)
    chroma = gaussian_filter(delta[TOP:BOTTOM, LEFT:RIGHT, 0]-delta[TOP:BOTTOM, LEFT:RIGHT, 2], 1)
    metal = (chroma > 26) & (abs(u) > .31) & (abs(v) > .26) & (radius < 1.30)
    blobs, count = label(metal)
    regions = sorted(range(1, count+1), key=lambda k: np.sum(blobs == k), reverse=True)[:4]
    assert len(regions) == 4 and all((blobs == k).sum() > 100 for k in regions)
    repairs = []
    for index in regions:
        core = binary_fill_holes(binary_closing(blobs == index, iterations=2))
        angle = np.arctan2(v[core].mean(), u[core].mean())
        diff = np.arctan2(np.sin(theta-angle), np.cos(theta-angle))
        blend = np.clip((4.2-distance_transform_edt(~core))/2.0, 0, 1)
        repairs.append((angle, diff, blend))

    def pixels(phi):
        px, py = rx*radius*np.cos(phi), ry*radius*np.sin(phi)
        return cx + cos*px - sin*py, cy + sin*px + cos*py

    return u, v, radius, repairs, pixels


def restore_contacts(photo, radius, repairs, pixels):
    # Take any exposed facet from the neighbouring edge of the actual oval.
    # Both outer flanks at the same radius supply the local contact shadow on the skin.
    clean = photo[TOP:BOTTOM, LEFT:RIGHT].copy()
    inside = np.clip((1-radius)*62+.5, 0, 1)[..., None]
    for angle, delta, blend in repairs:
        left = sample(photo, *pixels(angle-.36))
        right = sample(photo, *pixels(angle+.36))
        t = np.clip(.5 + delta/.72, 0, 1)[..., None]
        skin = left*(1-t) + right*t
        nearer = np.clip(.5 + delta*24, 0, 1)[..., None]
        gem = left*(1-nearer) + right*nearer
        restored = skin + inside*(gem-skin)
        clean += blend[..., None]*(restored-clean)
    return clean


def register_tips(tips, u, v, dimensions):
    image = np.asarray(tips.convert("RGBA"), dtype=float)
    h, w = image.shape[:2]
    # Orthographic front camera of the oval studio series. Its upper left is
    # the same handedness as the registered oval in the on-finger photograph.
    sx = .5*w + .043*w*dimensions["widthMm"]*.5*u
    sy = .485*h + .043*h*dimensions["lengthMm"]*.5*v
    alpha = image[..., 3:4]/255
    premul = np.concatenate([image[..., :3]*alpha, alpha], axis=2)
    projected = sample(premul, sx, sy)
    return projected[..., :3], np.clip(projected[..., 3], 0, 1)


def render(args, project=register_tips):
    dimensions = json.loads((ROOT/"lib/solitaire-measurements.json").read_text())["oval"]
    cameras = camera_plates()
    hand_exposure = runpy.run_path(str(ROOT/"scripts/render-rounded-solitaire-worn.py"))["match_hand_exposure"]
    for weight in args.weights:
        images = [cameras[weight, metal] for metal in METALS]
        u, v, radius, repairs, pixels = fit(weight, images)
        for metal, image in zip(METALS, images):
            old = np.asarray(image, dtype=float)
            clean = restore_contacts(old, radius, repairs, pixels)
            tip = Image.open(args.tips/str(weight)/(metal+".png"))
            size = dimensions[f"{weight/100:g}"]
            premul, alpha = project(tip, u, v, size)
            assert label(alpha > .5)[1] == 4, (weight, metal)
            # Fit the studio reflection to this hand camera just as for the round.
            # Only luminance transfers from the old contact, never its silhouette.
            hand_exposure(premul, alpha, old[TOP:BOTTOM, LEFT:RIGHT])
            shadow = .16*gaussian_filter(shift(alpha, (1.4, .5), order=1), 1.15)
            composite = clean*((1-shadow)*(1-alpha))[..., None] + premul
            output = image.copy()
            output.paste(Image.fromarray(np.rint(composite).clip(0, 255).astype("uint8")), (LEFT, TOP))
            dest = args.output / str(weight)
            dest.mkdir(parents=True, exist_ok=True)
            output.save(dest/(metal+"-worn.webp"), quality=94, method=6)
            if args.review:
                args.review.mkdir(parents=True, exist_ok=True)
                box = (LEFT, TOP, RIGHT, BOTTOM)
                pair = Image.new("RGB", ((RIGHT-LEFT)*2, BOTTOM-TOP))
                pair.paste(image.crop(box)); pair.paste(output.crop(box), (RIGHT-LEFT, 0))
                pair.save(args.review/f"{weight}-{metal}.png")
        print(weight, "three registered oval hand photographs", flush=True)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("tips", type=Path)
    parser.add_argument("--weights", nargs="+", type=int, default=list(CAMERAS))
    parser.add_argument("--output", type=Path, default=ROOT/"public/images/gallery/oval-plain/pointes-9434-v1")
    parser.add_argument("--review", type=Path)
    render(parser.parse_args())
