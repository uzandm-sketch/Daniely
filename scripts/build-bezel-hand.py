"""Register the collection photographs to the physical scale of the studio hand.
Run from the checkout with NumPy, SciPy and Pillow. Existing calibrated front and
chain photos are shared for all carats. Only silhouettes and a background are added.
"""
from importlib import import_module
from pathlib import Path
import json
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public/images"
DEST = PUBLIC / "bezel-hand"
cad = import_module("build-pendant-models")

# Original 360 px face photograph: stone box, two terminal contacts, top of
# each eyelet and clear interval containing the crown above the shoulders.
# Terminal contacts are measured where the moving link passes the fixed ring.
REGISTRATION = {
    "asscher": ((104,139,256,296), (89,128,270,128), 119, (115,239)),
    "cushion": ((95,137,264,307), (87,127,273,127), 119, (116,241)),
    "emerald": ((123,123,238,305), (160,88,201,88), 101, (157,204)),
    "heart": ((91,134,272,304), (78,124,286,124), 116, (109,255)),
    "marquise": ((121,86,219,315), (105,120,233,120), 113, (128,211)),
    "oval": ((113,98,247,311), (92,129,269,129), 120, (114,247)),
    "pear": ((112,88,248,311), (100,143,259,143), 134, (123,237)),
    "princess": ((74,101,285,312), (93,114,268,114), 106, (132,228)),
    "radiant": ((110,111,251,307), (93,117,268,117), 112, (104,254)),
    "round": ((100,143,262,308), (92,142,269,142), 134, (122,238)),
}


def silhouette(cut, eyes, top, crown):
    photo = Image.open(PUBLIC / "bezel-pendants" / cut / "yellow-face.webp").convert("RGB")
    rgb = np.asarray(photo, dtype=float)
    rows, cols = np.mgrid[:photo.height, :photo.width]
    allowed = (rows >= top) | ((cols >= crown[0]) & (cols < crown[1]))
    # The emerald has a single bail. The chain beside the bail is excluded.
    if cut == "emerald":
        allowed |= (rows >= 80) & (rows <= 96) & (cols >= 153) & (cols <= 208)
    chroma = rgb.max(axis=2) - rgb.min(axis=2)
    edge = np.clip((chroma - 4.0) / 55.0, 0, 1) * allowed
    outline = ndimage.binary_closing((edge > .27), iterations=1)
    filled = ndimage.binary_fill_holes(outline)
    labels, _ = ndimage.label(filled)
    filled = labels == labels[220, int(np.mean(crown))]
    holes, n = ndimage.label(filled & ~outline)
    for hole in range(1, n + 1):
        ys, xs = np.nonzero(holes == hole)
        if cut == "emerald" or len(xs) < 6:
            continue
        # Empty middles of the two jump rings show the scene behind the metal.
        if any(np.hypot(xs.mean() - x, ys.mean() - y) < 30 for x, y in zip(eyes[::2], eyes[1::2])) and len(xs)<620:
            filled[ys, xs] = False
    inner = ndimage.binary_erosion(filled)
    near = ndimage.binary_dilation(filled, iterations=3) & allowed
    alpha = np.maximum(inner.astype(float), edge * near)
    # Keep all faceted crown highlights and transparent eyelet openings.
    output = Image.new("RGBA", photo.size, "white")
    output.putalpha(Image.fromarray(np.rint(alpha * 255).astype("uint8")))
    return output


def studio_hand():
    # A neutral charcoal fabric retains the shadows and textile detail of the
    # approved photograph. The registered fingertip and natural skin remain in colour.
    source = Image.open(PUBLIC / "pendant-fancy-halo/scenes/worn.webp").convert("RGB")
    rgb = np.asarray(source, dtype=float)
    r, g, b = rgb.transpose(2, 0, 1)
    # Include shadowed skin in the edge transition but exclude the red woven cloth.
    skin = np.clip((g - 10) / 25, 0, 1) * np.clip((g / np.maximum(r,1) - .235) / .105, 0, 1)
    yy, xx = np.mgrid[:source.height, :source.width]
    skin *= (xx / source.width > .50)
    skin = ndimage.gaussian_filter(skin, .7)
    textile = .38 * r + .54 * g + .08 * b
    # Remove the studio's old halo retouch beneath the smaller bezel. Rebuild
    # the broad light gradient from the surrounding textile, then borrow its
    # fine weave from a nearby, unretouched area of the same photograph.
    radius = np.hypot(xx - 290 * source.width / 620, yy - 367 * source.height / 620)
    low = ndimage.gaussian_filter(textile, 5)
    field = low[::8,::8].copy()
    disc = radius[::8,::8] < 128
    kernel = np.array([[0,.25,0],[.25,0,.25],[0,.25,0]])
    for _ in range(450):
        field[disc] = ndimage.convolve(field, kernel, mode="nearest")[disc]
    gradient = np.asarray(Image.fromarray(field.astype("float32")).resize(source.size, Image.Resampling.BICUBIC))
    weave = np.roll(textile - low, (-176, 104), axis=(0, 1))
    blend = np.clip((132-radius) / 23, 0, 1)
    blend = blend*blend*(3-2*blend)
    textile = textile*(1-blend) + (gradient+weave)*blend
    neutral = np.stack((18+.87*textile, 17+.84*textile, 16+.80*textile), axis=-1)
    corrected = rgb*skin[:,:,None] + neutral*(1-skin[:,:,None])
    Image.fromarray(np.uint8(np.clip(corrected,0,255))).save(DEST/"studio.webp", quality=86, method=6)


def dimensions(cut, weight):
    stone = cad.stone(cut, weight).reshape(-1,3)[:,:2]
    if cut == "princess":
        stone = stone @ (np.array([[1,1],[-1,1]]) / np.sqrt(2))
    return np.ptp(stone, axis=0)


def main():
    DEST.mkdir(parents=True, exist_ok=True)
    studio_hand()
    layout = {}
    for cut, (girdle, eyes, top, crown) in REGISTRATION.items():
        head = silhouette(cut, eyes, top, crown)
        head.save(DEST / f"{cut}.webp", lossless=True, method=6)
        w, h = girdle[2]-girdle[0], girdle[3]-girdle[1]
        # Use one uniform scale. The face photograph's facets and shape are
        # never stretched. The projected stone area follows the actual CAD axes.
        scale = [round(float(np.sqrt(dimensions(cut, weight).prod() / (w*h))), 6)
                 for weight in cad.WEIGHTS]
        layout[cut] = {"center":[(girdle[0]+girdle[2])/2, (girdle[1]+girdle[3])/2],
                       "contact":[list(eyes[:2]), list(eyes[2:])], "mmPerPixel":scale}
    (ROOT/"lib/bezel-hand-layout.json").write_text(json.dumps(layout, indent=2) + "\n")


if __name__ == "__main__":
    main()
