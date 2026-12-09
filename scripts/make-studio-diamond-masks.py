"""Generate diamond material mattes for the direct solitaire studio photographs.

The CAD plates share a camera across the three metals. Their common neutral
surface identifies the diamond through the openings between the claws. For
photographed settings, register a yellow-gold guide to each individual plate.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from itertools import product

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
from scipy.signal import correlate
from scipy.spatial import ConvexHull


IMAGES = Path(__file__).resolve().parents[1] / 'public' / 'images'
VIEWS = ('front', 'profile', 'threequarter', 'worn')
METALS = ('yellow', 'white', 'rose')
CAD = {'asscher': 2, 'princess': 3, 'radiant': 2, 'cushion': 2, 'marquise': 1, 'heart': 1}
SHAPES = (*CAD, 'oval', 'emerald', 'pear', 'round')
WEIGHTS = (100, 150, 200, 300, 400)
RESOLUTION = 320

# Fractions of frame width and height. These windows bound the head at every
# carat and exclude the other side of the ring, fingers, fabric and props.
THREE_QUARTER = {
    'asscher': (.34, .03, .89, .55), 'radiant': (.34, .03, .89, .55),
    'cushion': (.34, .03, .89, .55), 'princess': (.39, .42, .97, .94),
    'marquise': (.37, .19, .96, .98), 'heart': (.40, .49, .99, .98),
    'oval': (.08, .45, .66, .99), 'emerald': (.04, .15, .67, .99),
    'round': (.005, .025, .995, .78),
}
WORN = {
    'asscher': (.28, .31, .57, .65), 'heart': (.57, .36, .82, .66),
    'cushion': (.4, .35, .76, .70), 'princess': (.32, .39, .61, .70),
    'radiant': (.33, .36, .62, .66), 'marquise': (.30, .29, .63, .69),
    'oval': (.25, .30, .57, .61), 'round': (.25, .27, .55, .6),
    'emerald': (.54, .32, .80, .72),
}


def photo(shape, weight, metal, view):
    p = IMAGES / 'gallery' / (shape + '-plain')
    if shape == 'round':
        return IMAGES / '9434' / str(weight) / 'studio' / f'{metal}-{view}.webp'
    if shape == 'oval':
        folder = 'cad-v3' if view == 'threequarter' else 'studio-v4'
        revised = (weight == 300 and view == 'front') or (metal == 'yellow' and view == 'threequarter')
        ending = '-v2' if revised else ''
        return p / folder / f'{weight}-{metal}-{view}{ending}.webp'
    if shape == 'emerald' and (view != 'profile' or weight == 200):
        return p / 'studio-matched-v1' / str(weight) / f'{metal}-{view}.webp'
    if shape in ('pear', 'emerald'):
        return p / f'9434-{weight/100:g}ct' / f'{metal}-{view}.webp'
    folder = 'atelier-9434-v1' if shape == 'princess' and view == 'worn' else f'cad-studio-v{CAD[shape]}'
    return p / folder / str(weight) / f'{metal}-{view}.webp'


def studio_frame(path):
    with Image.open(path) as image:
        image = image.convert('RGB')
        image.thumbnail((RESOLUTION, RESOLUTION), Image.Resampling.LANCZOS)
        return np.asarray(image, dtype='float32')


def head_window(shape, view, image):
    if view == 'front':
        bounds = (.17, .07, .83, .94)
    elif view == 'profile':
        bounds = (.25, .00, .75, .34)
    else:
        bounds = (WORN if view == 'worn' else THREE_QUARTER)[shape]
    h, w = image.shape[:2]
    x0, y0, x1, y1 = np.rint(np.array(bounds) * [w, h, w, h]).astype(int)
    return np.s_[y0:y1, x0:x1]


def filter_regions(mask, view):
    # Multiple islands on a profile are expected: the gallery rail can cross the stone.
    labels, count = nd.label(mask, structure=np.ones((3, 3)))
    if not count:
        return mask
    sizes = np.bincount(labels.ravel())
    threshold = max(4, np.max(sizes[1:]) * (.05 if view == 'profile' else .075))
    keep = sizes >= threshold
    keep[0] = False
    return keep[labels]


def diamond_seed(image):
    red, green, blue = np.moveaxis(image, -1, 0)
    # Diamond whites and silver reflections are neutral to slightly cool.
    # The warm studio sweep, skin and yellow gold all have a red-blue offset.
    return (red - blue < 9.5) & (green - blue < 8) & (red - green < 9)


def shared_matte(patches, view):
    spread = np.ptp(np.stack(patches), axis=0).max(axis=-1)
    neutral = diamond_seed(patches[0]) & diamond_seed(patches[2])
    seed = neutral & (spread < 16)
    # Remove isolated white glints on metal before filling subpixel gaps within facets.
    supported = seed & (nd.uniform_filter(seed.astype('float32'), 3) > .37)
    core = filter_regions(supported, view)
    solid = nd.binary_closing(core, iterations=1) | core
    # One-pixel glints on the shank also coincide across metals. They do
    # not survive a two-dimensional opening, unlike a polished diamond facet.
    solid = nd.binary_opening(solid, structure=np.ones((2, 2)))
    return filter_regions(solid & ((spread < 23) | core), view)


def registered_guide(source, target, mask):
    # Estimate local translation on the actual facets, independently of the band.
    # High-pass matching lets gold highlights and warm skin differ between plates.
    if np.count_nonzero(mask) < 8:
        return mask
    a, b = source.mean(axis=-1), target.mean(axis=-1)
    a -= nd.gaussian_filter(a, 2)
    b -= nd.gaussian_filter(b, 2)
    search = 16
    scores = correlate(b, a * mask, mode='same', method='fft')
    origin = np.array(scores.shape) // 2
    slices = tuple(slice(c - search, c + search + 1) for c in origin)
    patch = scores[slices]
    if not patch.size:
        return mask
    shift = np.array(np.unravel_index(np.argmax(patch), patch.shape)) - search
    if np.max(patch) <= 0:
        return mask
    return nd.shift(mask.astype('uint8'), shift, order=0, mode='constant') > 0


def traced_pear(weight, size):
    # The gold rail crosses the pavilion. Its two exposed windows were traced
    # separately on the common camera frame for each carat.
    profiles = {
        100: (36, 54, 62, 74, 20),
        150: (26, 47, 57, 75, 25),
        200: (21, 45, 56, 75, 28),
        300: (17, 43, 54, 75, 30),
        400: (14, 41, 53, 75, 32),
    }
    top, girdle, rail, culet, width = profiles[weight]
    cx = 160
    outline = [
        (cx-width*.60,top+1), (cx-width*.28,top), (cx+width*.37,top),
        (cx+width*.66,top+2), (cx+width*.96,girdle-5),
        (cx+width*.92,girdle-1), (cx-width*.91,girdle-1), (cx-width*.97,girdle-5),
    ]
    matte = Image.new('L', size)
    draw = ImageDraw.Draw(matte)
    draw.polygon(outline, fill=255)
    draw.polygon([(cx-width*.77,rail), (cx+width*.76,rail), (cx,culet)], fill=255)
    return np.asarray(matte) > 0


def complete_steps(seed):
    points = np.argwhere(seed)
    if len(points) < 4:
        return seed
    vertices = points[ConvexHull(points).vertices]
    matte = Image.new('1', (seed.shape[1], seed.shape[0]))
    ImageDraw.Draw(matte).polygon([(int(x), int(y)) for y, x in vertices], fill=1)
    return np.asarray(matte)


def emerald_on_hand(yellow):
    # This pose is rotated 13.6° on the finger. Use its two rows of
    # parallel steps to bound the table, including warm reflected skin.
    y, x = np.indices(yellow.shape[:2])
    r, _, b = np.moveaxis(yellow, -1, 0)
    candidate = (r - b < 35) & (r > 60)
    along = .972 * x + .235 * y
    down = -.235 * x + .972 * y
    u0, u1 = np.percentile(along[candidate], [2, 98])
    v0, v1 = np.percentile(down[candidate], [2, 98])
    u = np.abs(2 * (along - u0) / (u1 - u0) - 1)
    v = np.abs(2 * (down - v0) / (v1 - v0) - 1)
    return (u < 1) & (v < 1) & (u + v < 1.76) & (r - b < 44)


def photographic_mattes(patches, view, shape):
    yellow = patches[0]
    seed = diamond_seed(yellow)
    lum = yellow.mean(axis=-1)
    # Low-texture neutral areas may be a cloth or sweep; diamonds have adjacent
    # specular edges. Keep interior smooth facets enclosed by those edges.
    textured = (nd.maximum_filter(lum, 5) - nd.minimum_filter(lum, 5)) > 16
    core = filter_regions(seed & nd.maximum_filter(textured, 3), view)
    yellow_mask = nd.binary_closing(core, iterations=1) | core
    yellow_mask = filter_regions(nd.binary_opening(yellow_mask, structure=np.ones((3, 3))), view)
    if shape == 'emerald' and view == 'worn':
        yellow_mask = emerald_on_hand(yellow)
    elif shape == 'emerald' and view != 'profile':
        # Octagonal step cuts have broad, almost flat internal reflections
        # which are invisible to a texture-only mask.
        support = complete_steps(yellow_mask)
        yellow_mask = support & (yellow[..., 0] - yellow[..., 2] < 34)
    masks = [yellow_mask]
    for i in (1, 2):
        image = patches[i]
        guide = registered_guide(yellow, image, yellow_mask)
        support = nd.maximum_filter(guide, 5)
        neutral = diamond_seed(image)
        # Yellow/rose gold is a reliable material discriminator. A white-gold
        # photograph requires the registered boundary to protect neutral prongs.
        interior = nd.binary_erosion(guide)
        eligible = (neutral & support) | (interior & (image[..., 0] - image[..., 2] < 18))
        if i == 1:
            eligible &= guide
        if shape == 'emerald' and view != 'profile':
            eligible = guide & (image[..., 0] - image[..., 2] < 36)
        masks.append(filter_regions(eligible, view))
    return masks


def master_round_matte():
    """Trace the original 1 ct round's girdle and the four tips in front of it."""
    scale = 4
    matte = Image.new('L', (RESOLUTION * scale, RESOLUTION * scale))
    draw = ImageDraw.Draw(matte)
    draw.ellipse(tuple(round(v * scale) for v in (112.6, 105.6, 209.0, 203.0)), fill=255)
    # The stone has naturally warm flash facets. Only physical claw silhouettes
    # can be removed here: a colour threshold would expose those facets to gold.
    claws = (
        ((115,115), (120,111), (124,110.5), (129,112.8), (132.8,116.7), (131.5,118.5),
         (131.4,122.6), (129,125.8), (125.8,127.0), (123,126.7), (121.1,128.0), (116.0,121.3)),
        ((205.5,113), (201,110.6), (197,110.8), (193.9,112.4), (189.0,115.7),
         (190.8,117.5), (190.2,121.1), (191.4,124.8), (194.4,126.8), (197.0,127.2),
         (199.7,126.6), (201.1,127.6), (205.7,121.1)),
        ((115.3,197), (115.7,189), (116.8,186.9), (119.3,183.8), (121.8,181.8),
         (123.6,183.2), (126.1,182.7), (129.3,183.6), (131.8,186.1), (132.2,189.7),
         (131.6,191.9), (132.9,193.6), (129.1,197.8), (125.8,199.8)),
        ((205.4,197.5), (205.3,189.4), (202.9,186.5), (200.7,183.6), (198.2,182.0),
         (196.6,183.5), (194.0,182.8), (191.4,183.7), (189.4,186.0), (189.2,189.0),
         (190.2,192.0), (188.9,193.8), (192.7,197.8), (196.7,199.5)),
    )
    for claw in claws:
        draw.polygon([(round(x * scale), round(y * scale)) for x, y in claw], fill=0)
    return matte.resize((RESOLUTION, RESOLUTION), Image.Resampling.LANCZOS)


def process(job):
    shape, weight, view = job
    paths = [photo(shape, weight, metal, view) for metal in METALS]
    frames = [studio_frame(path) for path in paths]
    region = head_window(shape, view, frames[0])
    patches = [frame[region] for frame in frames]
    if shape == 'pear':
        trace = traced_pear(weight, (frames[0].shape[1], frames[0].shape[0]))[region]
        masks = [trace] * 3
    elif shape in CAD:
        masks = [shared_matte(patches, view)] * len(paths)
    else:
        masks = photographic_mattes(patches, view, shape)
    for path, frame, mask in zip(paths, frames, masks):
        if view == 'front':
            # Exclude any one-pixel neutral reflection running along the band.
            # The diamond occupies several rows even at its lateral edge.
            columns = np.flatnonzero(mask.sum(axis=0) >= 6)
            if columns.size:
                mask = mask.copy()
                mask[:, :max(0, columns[0] - 1)] = False
                mask[:, columns[-1]+2:] = False
        if not mask.any():
            raise ValueError(f'Empty diamond matte for {path}')
        full = np.zeros(frame.shape[:2], dtype='uint8')
        full[region] = mask * 255
        matte = Image.fromarray(full).filter(ImageFilter.GaussianBlur(.45))
        if shape == 'round' and weight == 100 and path.stem == 'yellow-front':
            matte = master_round_matte()
        out = IMAGES / 'diamond-studio' / path.relative_to(IMAGES).with_suffix('.png')
        out.parent.mkdir(parents=True, exist_ok=True)
        matte.save(out, optimize=True)


if __name__ == '__main__':
    jobs = [job for job in product(SHAPES, WEIGHTS, VIEWS) if job[0] != 'pear' or job[2] == 'profile']
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(process, jobs))
