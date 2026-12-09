"""Prepare the catalogue's colour layers from the calibrated earring studio masters."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json

import numpy as np
from PIL import Image, ImageFilter

STUDIO = Path(__file__).resolve().parents[1] / "public/images/prong-studs"
RESAMPLE = Image.Resampling.LANCZOS


def avif(image, path, quality, chroma="4:4:4"):
    image.save(path, "AVIF", quality=quality, speed=5, subsampling=chroma, max_threads=1)


def face(folder):
    heights = json.loads((folder.parent / "calibration.json").read_text())
    studio_height = heights[folder.name] * 37
    white = Image.open(folder / "white-cutout.webp").convert("RGBA")
    h = round(studio_height * 1.08)
    size = (round(white.width * h / white.height), h)
    white = white.resize(size, RESAMPLE)
    avif(white, folder / "face.avif", 76)
    neutral = np.asarray(white, dtype="int16")
    for gold in ["yellow", "rose"]:
        original = Image.open(folder / (gold + "-cutout.webp")).convert("RGBA").resize(size, RESAMPLE)
        pixels = np.asarray(original, dtype="int16")
        difference = np.abs(neutral[:, :, :3] - pixels[:, :, :3]).max(axis=2)
        # The three registered renders share a diamond. Ignore isolated WebP noise
        # and retain a small rim around every genuinely different metal surface.
        changed = (difference > 7) & (pixels[:, :, 3] > 4)
        mask = Image.fromarray(changed.astype("uint8") * 255)
        mask = mask.filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.MaxFilter(5))
        overlay = np.array(original)
        overlay[:, :, 3] = np.asarray(mask)
        overlay[overlay[:, :, 3] == 0, :3] = 0
        avif(Image.fromarray(overlay), folder / (gold + "-metal.avif"), 72, "4:2:0")


def profile(master):
    image = Image.open(master).convert("RGB")
    source = np.asarray(image, dtype="int16")
    foreground = (source.mean(axis=2) < 180) | (abs(source[:, :, 0] - source[:, :, 2]) > 40)
    path = master.with_suffix(".avif")
    for quality in (58, 64, 70, 76, 84):
        avif(image, path, quality, "4:2:0")
        actual = np.asarray(Image.open(path).convert("RGB"), dtype="int16")
        error = np.square(source - actual, dtype="float32").mean(axis=2)
        if error.mean() <= 6 and error[foreground].mean() <= 45:
            return
    raise ValueError(f"Studio profile differs from its reference: {path}")


if __name__ == "__main__":
    weights = sorted(master.parent for master in STUDIO.glob("*/*/white-cutout.webp"))
    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(face, weights))
        list(pool.map(profile, sorted(STUDIO.glob("*/*/*-profile.webp"))))
