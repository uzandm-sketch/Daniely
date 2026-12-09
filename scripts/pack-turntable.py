"""Pack 72 final studio images per metal into the catalogue's interactive 360° format.

Usage: python pack_turntable.py frames/ destination/
Input: frames/{yellow,white,rose}/{00..71}.png (square, rectified, same camera).
"""
import argparse
from pathlib import Path

from PIL import Image

COLOURS = ("yellow", "white", "rose")
FRAME_SIZE = 560
FRAMES_PER_SHEET = 8
SHEETS = 9


def pack(images, output):
    for colour in COLOURS:
        for index in range(SHEETS * FRAMES_PER_SHEET):
            filename = images / colour / f"{index:02d}.png"
            with Image.open(filename) as frame:
                if frame.width != frame.height:
                    raise ValueError(f"Expected a square frame at {filename}")

    output.mkdir(parents=True, exist_ok=True)
    for colour in COLOURS:
        for sheet in range(SHEETS):
            atlas = Image.new("RGB", (FRAME_SIZE * 4, FRAME_SIZE * 2))
            for cell in range(FRAMES_PER_SHEET):
                index = sheet * FRAMES_PER_SHEET + cell
                with Image.open(images / colour / f"{index:02d}.png") as frame:
                    tile = frame.convert("RGB").resize(
                        (FRAME_SIZE, FRAME_SIZE), Image.Resampling.LANCZOS
                    )
                atlas.paste(tile, (cell % 4 * FRAME_SIZE, cell // 4 * FRAME_SIZE))
            filename = output / f"{colour}-{sheet}.webp"
            temporary = filename.with_suffix(".part")
            atlas.save(temporary, format="WEBP", quality=91, method=3)
            temporary.replace(filename)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("frames", type=Path)
    parser.add_argument("destination", type=Path)
    options = parser.parse_args()
    pack(options.frames, options.destination)
