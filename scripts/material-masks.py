"""Prepare per-photo metal and diamond mattes for the shared gallery finish.
Run from the site root with the catalogue-material-photos.ts JSON on stdin.
Red marks metal, green marks diamonds. Source images and their geometry stay intact.
"""
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import json
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

PUBLIC = Path('public')
SIZE = 288
COLOURS = ('yellow', 'white', 'rose')
LUMA = np.array([.2126, .7152, .0722], dtype=np.float32)


def ramp(value, lower, upper):
    return np.clip((value - lower) / (upper - lower), 0, 1)


def read_photo(file):
    with Image.open(PUBLIC / file.lstrip('/')) as src:
        return np.asarray(src.convert('RGBA').resize((SIZE, SIZE), Image.Resampling.LANCZOS), dtype=np.float32)


def photographed_hand_metal(plates, band_intercept):
    # These are three exposures of the same pose. Gold-to-white differences
    # extend onto the skin, particularly above the right shoulder at 4 ct.
    # Trace the neutral white-gold silhouette, including the four prongs.
    yellow, white = [plate[:, :, :3] for plate in plates[:2]]
    y, x = np.indices(white.shape[:2]) / SIZE
    in_head = (abs(x - .408) < .103) & (abs(y - .447) < .128)
    yellow_neutral = yellow[:, :, 0] - yellow[:, :, 2] < 28
    seeds = nd.binary_closing(in_head & yellow_neutral, iterations=2)
    labels, count = nd.label(seeds)
    if not count:
        raise ValueError('Cannot identify the diamond on the photographed hand')
    head = labels == (1 + np.argmax(np.bincount(labels.ravel())[1:]))
    near_head = nd.distance_transform_edt(~nd.binary_fill_holes(head)) <= 3
    # Both shoulders run normal to the local finger axis, with the right
    # contact lower in frame. The strip excludes the adjacent pale finger gap.
    in_band = (x > .25) & (x < .55) & (abs(y - (.38*x + band_intercept)) < .023)
    neutral = ramp(49 - (white[:, :, 0] - white[:, :, 2]), 6, 24)
    silhouette = neutral * (near_head | in_band)
    # The exposures agree to within one matte pixel. A soft interior boundary
    # keeps edge reflections from tinting neighbouring skin after resampling.
    interior = nd.minimum_filter(silhouette, 3)
    yellow_delta = yellow[:, :, 0] - yellow[:, :, 2] - (white[:, :, 0] - white[:, :, 2])
    contrast = ramp(yellow_delta, 3, 16)
    metal = (.65*interior + .35*silhouette) * contrast
    return [metal]*3


def prepared_metal(rec, plates):
    if rec['legacy']:
        with Image.open(PUBLIC / 'images/finishes' / (rec['id']+'.webp')) as src:
            x, y = (rec['idx'] % 2)*224, (rec['idx']//2)*224
            atlas = src.convert('RGB').crop((x,y,x+224,y+224)).resize((SIZE,SIZE), Image.Resampling.BILINEAR)
            return np.moveaxis(np.asarray(atlas, dtype=np.float32)/255, 2, 0)
    if rec['id'] == 'oval-plain' and rec['angle'] == 'worn' and '/studio-v4/' in rec['files'][0]:
        return photographed_hand_metal(plates, .298)
    if rec['id'] == 'round-plain' and rec['angle'] == 'worn' and '/studio/' in rec['files'][0]:
        return photographed_hand_metal(plates, .294)
    # CAD and studio variants share framing. A change in gold colour identifies
    # the mounting even on a hand or through an opening in the basket.
    yellow, white, rose = [plate[:,:,:3] for plate in plates]
    def rb(a):
        return a[:,:,0]-a[:,:,2]
    diff = np.maximum(rb(yellow)-rb(white), rb(rose)-rb(white))
    candidate = ramp(diff, 4, 19)
    if rec['angle'] == 'worn':
        # Some three-colour worn masters have minute differences in skin texture.
        # Follow the connected shank and its head before detecting the metal.
        labels, count = nd.label(nd.binary_closing(candidate > .60, iterations=2))
        inside = labels[SIZE//4:3*SIZE//4, SIZE//4:3*SIZE//4]
        votes = np.bincount(inside.ravel(), minlength=count+1)
        if count and np.max(votes[1:]) > 8:
            main = labels == 1+np.argmax(votes[1:])
            candidate *= nd.maximum_filter(main, size=11)
    core = candidate > .44
    # Close tiny neutral specular gaps within the outline of the mounting.
    closed = nd.binary_closing(core, iterations=2)
    m = np.maximum(candidate, closed * nd.maximum_filter(candidate, size=3))
    return [nd.gaussian_filter(m, .35)]*3


def stone_mask(rgb, metal, rec, gold, contours, alpha):
    # Nearby facets have local contrast and appear less warm than skin, paper,
    # or yellow metal. The perimeter and the mounting constrain loose highlights.
    lum = rgb @ LUMA
    spread = np.ptp(rgb, axis=2)
    warm = rgb[:,:,0]-rgb[:,:,2]
    low, high = nd.minimum_filter(lum,5), nd.maximum_filter(lum,5)
    neutral = np.minimum(ramp(40-warm, 4, 32), ramp(50-spread, 3, 31))
    detail = ramp(high-low, 13, 42)
    near = nd.distance_transform_edt(metal<.21)
    seeds = (neutral>.48)&(detail>.5)&(near<38)&(metal<.6)&(alpha>.8)
    regions = nd.binary_closing(seeds, iterations=2)
    regions = nd.binary_fill_holes(regions) | seeds
    stone = np.maximum(regions*neutral, neutral*detail*(near<16))
    # The traced centre includes bright, quiet table facets inside its outline.
    pose = contours.get(rec['angle'],{}).get(gold,{})
    if pose.get('polygon'):
        trace = Image.new('L',(SIZE,SIZE))
        ImageDraw.Draw(trace).polygon([(round(x*SIZE),round(y*SIZE)) for x,y in pose['polygon']],fill=255)
        stone = np.maximum(stone, (np.asarray(trace)/255) * ramp(75-spread, 2, 30))
    # Limit spill into cloth or paper adjacent to a jewellery silhouette.
    stone *= np.maximum(neutral, ramp(30-near, 2, 22)) * (1-metal)
    return np.clip(nd.gaussian_filter(stone, .42)*alpha, 0, 1)


def prepare(rec):
    plates=[read_photo(file) for file in rec['files']]
    metals=prepared_metal(rec,plates)
    trace = PUBLIC / 'images/stone-contours' / (rec['id']+'.json')
    contours = json.loads(trace.read_text()) if rec['legacy'] and trace.is_file() else {}
    for gold, file, plate, metal in zip(COLOURS,rec['files'],plates,metals):
        alpha = plate[:,:,3]/255
        diamond = stone_mask(plate[:,:,:3], metal, rec, gold, contours, alpha)
        if rec['id']=='pear-plain' and '/9434-1ct/' in file and rec['angle']=='profile':
            metal = np.zeros_like(metal)  # The approved metal master is displayed verbatim.
        if rec['id']=='asscher-plain' and rec['angle']=='worn' and '/cad-studio-v2/' in file:
            # Each photographed band already has its own finish and contact shadow.
            # The grafted CAD head is rendered in the same calibrated studio gold.
            # A difference between the three exposures also picks up adjacent skin.
            metal = np.zeros_like(metal)
        mask = np.zeros((SIZE,SIZE,3),'uint8')
        mask[:,:,0]=np.rint(255*metal*alpha)
        mask[:,:,1]=np.rint(255*diamond)
        out=PUBLIC / 'material-masks' / file.removeprefix('/images/')
        out.parent.mkdir(parents=True,exist_ok=True)
        # Sixteen alpha levels keep the matte compact and remove compression noise
        # in smooth, unmodified background areas.
        mask = (np.rint(mask.astype(np.float32)/17)*17).astype('uint8')
        Image.fromarray(mask).save(out, lossless=True, method=4)
    return len(rec['files'])


if __name__=='__main__':
    records = json.load(sys.stdin)
    with ProcessPoolExecutor(max_workers=4) as pool:
        print(sum(pool.map(prepare, records, chunksize=3)), 'photo mattes')
