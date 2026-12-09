"""Update the registered worn tiles from the two finished mountings.

The staging directory contains tip-{old,new}/{round,oval}/WEIGHT/GOLD.png
from render-ogive-studio.mjs, map-{old,new}/oval/WEIGHT.gz from the HD hand
projector, old and new front photographs, and hand-exposure/ camera PNGs
from round-worn-camera.mjs. originals/images contains the unmodified tiles
from the previous publication. Keeping those inputs separate makes the export
idempotent. The original finger exposure stays common.
"""
import argparse
import gzip
import os
from pathlib import Path
import runpy

import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation

ROOT = Path(__file__).resolve().parents[2]
ROUND = runpy.run_path(str(ROOT / 'scripts/render-rounded-solitaire-worn.py'))
OVAL = runpy.run_path(str(ROOT / 'scripts/solitaire-hand-hd/photograph.py'))
STATES = ('old', 'new')


def read(image):
    return np.asarray(image.convert('RGBA'), dtype=np.int16)


def round_tile(work, weight, metal, references):
    camera = ROUND['CAMERAS'][weight][ROUND['METALS'].index(metal)]
    path = work / 'hand-exposure' / (ROUND['hand_path'](weight, metal) + '.png')
    original = np.asarray(Image.open(path).convert('RGB'), dtype=float)
    cx, cy, rx, ry, shear = camera
    left, top, right, bottom = ROUND['CROP']
    yy, xx = np.mgrid[top:bottom, left:right]
    y = (yy-cy)/ry
    x = (xx-cx)/rx + shear*y
    roll = np.deg2rad(ROUND['ROLL'][weight])
    before_after = []
    for state in STATES:
        path = work / ('tip-'+state) / 'round' / str(weight) / (metal+'.png')
        face = np.asarray(Image.open(path).convert('RGBA'), dtype=float)
        side = face.shape[0]
        radius = side*188/1254*ROUND['STONE_DIAMETER'][weight]/6.5
        u = side*630/1254 + radius*(x*np.cos(roll)+y*np.sin(roll))
        v = side*607/1254 + radius*(-x*np.sin(roll)+y*np.cos(roll))
        coverage = ROUND['sample'](face[...,3:4], v, u)[...,0]/255
        tile = ROUND['worn_patch'](original, face, camera, weight, references[metal])
        before_after.append((read(tile), coverage))
    return before_after


def oval_tile(work, weight, metal, background, band, maps):
    x = OVAL['PROJECTION'][0]-OVAL['TILE'][0]
    y = OVAL['PROJECTION'][1]-OVAL['TILE'][1]
    n = OVAL['N']//2
    before_after = []
    for state, mapping in zip(STATES, maps):
        os.environ['SOLITAIRE_HAND_FRONT_ROOT'] = str(work / state)
        tile, alpha = OVAL['photograph']('oval', weight, metal, mapping, background, band)
        tile.putalpha(alpha.point(lambda level: 255 if level else 0))
        # Include both sides of the metal silhouette in the registered hand
        # camera, including antialiased boundary pixels and contact shadows.
        coverage = np.zeros((tile.height,tile.width))
        coverage[y:y+n,x:x+n] = (mapping[...,2] == 1).reshape(n,2,n,2).mean(axis=(1,3))
        before_after.append((read(tile), coverage))
    return before_after


def apply_tile(original_path, destination, before_after):
    original = read(Image.open(original_path))
    (before, old_metal), (after, new_metal) = before_after
    support = binary_dilation((old_metal > .002) | (new_metal > .002), iterations=2)
    visible = (original[...,3] != 0) | (after[...,3] != 0)
    difference = after-before
    changed = support & visible & np.any(difference != 0, axis=2)
    # Keep the original exposure's grain for continuous surfaces. A newly
    # visible surface gets its own pixels instead of the former metal's grain.
    moved = np.maximum(np.abs(new_metal-old_metal), (after[...,3] != before[...,3]).astype(float))
    result = original.copy()
    rgb = original[...,:3] + difference[...,:3] + moved[...,None]*(before[...,:3]-original[...,:3])
    result[changed,:3] = np.clip(np.rint(rgb[changed]), 0, 255).astype(np.int16)
    result[changed,3] = after[changed,3]
    destination.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(result.astype(np.uint8)).save(destination, lossless=True, method=5)
    decoded = read(Image.open(destination))
    outside = ~support & ((original[...,3]!=0) | (decoded[...,3]!=0))
    assert np.array_equal(decoded[outside],original[outside])
    assert np.array_equal(decoded[...,3],result[...,3])
    return int(changed.sum())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('work', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('cut', choices=['round','oval'])
    parser.add_argument('weights', type=int, nargs='+')
    args = parser.parse_args()
    work = args.work.resolve()
    if args.cut == 'round':
        references = ROUND['oval_worn_reference']()
    else:
        base = OVAL['base_photo']()
        band = {gold: OVAL['plain_band'](gold) for gold in ROUND['METALS']}
    for weight in args.weights:
        if args.cut == 'oval':
            n = OVAL['N']
            maps = [np.frombuffer(gzip.decompress((work/('map-'+state)/'oval'/f'{weight}.gz').read_bytes()), '<f4').reshape(n,n,4) for state in STATES]
        for gold in ROUND['METALS']:
            if args.cut == 'round':
                pairs = round_tile(work, weight, gold, references)
                file = Path('images/gallery/round-plain/atelier-9434-v1')/str(weight)/(gold+'-worn-patch.webp')
            else:
                pairs = oval_tile(work, weight, gold, base, band[gold], maps)
                file = Path('images/solitaire-hand-hd-v1/oval')/str(weight)/(gold+'.webp')
            count = apply_tile(work/'originals'/file, args.output/file, pairs)
            print(args.cut, weight, gold, count, 'visible pixels', flush=True)


if __name__ == '__main__':
    main()
