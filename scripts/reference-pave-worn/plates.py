"""Register the two shoulder exposures on the original 1000 px worn photographs.

For both versions of the mounting, run render-ring-collection.mjs with
--studio-hand --surface-depth, then finish.mjs. The old camera is a geometry
registration only. The hand, head, and any hidden halo stay on the original.
"""
import argparse
from functools import lru_cache
import gzip
from io import BytesIO
from pathlib import Path
import struct

import numpy as np
from PIL import Image
from scipy.ndimage import binary_closing, binary_fill_holes, distance_transform_edt, gaussian_filter, label, map_coordinates, shift

FINISHES = ['yellow', 'white', 'rose']
BOX = (230, 343, 580, 548)
YY, XX = np.mgrid[BOX[1]:BOX[3], BOX[0]:BOX[2]]
# This is the same registered hand pose as ring-photo-camera, measured in the
# 1254 px reference exposure, with the finger channels at -191 and +177 px.
u = (np.cos(.346)*(XX*1.254-510) + np.sin(.346)*(YY*1.254-558))
v = (-np.sin(.346)*(XX*1.254-510) + np.cos(.346)*(YY*1.254-558))


def picture(data):
    return Image.fromarray(np.clip(np.rint(data), 0, 255).astype('uint8'))


def baseline(directory, model, weight, metal):
    path = directory / model / weight / (metal+'-worn.webp')
    raw = path.read_bytes()
    full = Image.open(BytesIO(raw)).convert('RGB')
    if full.size == (1000, 1000):
        return full.crop(BOX)
    assert full.size == (192, 192)
    pos = 12
    while pos + 8 < len(raw):
        name, length = struct.unpack_from('<4sI', raw, pos)
        if name == b'DNWH':
            left, top, width, height = struct.unpack_from('<4H', raw, pos+8)
            assert width == height == 1000
            original = Image.open(directory/'round-pave'/'100'/(metal+'-worn.webp')).convert('RGB')
            setting = Image.open(BytesIO(raw[pos+16:pos+8+length])).convert('RGBA')
            original.paste(setting, (left, top), setting)
            return original.crop(BOX)
        pos += 8 + length + length%2
    raise ValueError('Native worn image missing in '+str(path))


def changed_depth(original, revised):
    def read(path):
        return np.frombuffer(gzip.decompress(path.read_bytes()), dtype='<u2').reshape(1160, 1160)
    first, second = read(original), read(revised)
    changed = np.abs(first.astype('int32') - second) >= 3  # three microns, below the finish tolerance
    # The camera's silhouette distinguishes pavé from the central setting and finger.
    def coverage(mask):
        image = picture(255*mask).resize((1000, 1000), Image.Resampling.LANCZOS).crop(BOX)
        return np.asarray(image, dtype='float32') / 255
    # Deep inside the very same surface in both exposures, retain the exact
    # pixels of the original centre diamond, claw or concealed halo.
    shared = (~changed) & (first>0) & (second>0)
    interior = distance_transform_edt(shared)>1.6
    return coverage(changed), coverage(interior)


def fuse(negatives, finished, originals, layers):
    surface, protected = layers
    before = np.stack(negatives).astype('float32')
    after = np.stack(finished).astype('float32')
    live = np.stack(originals).astype('float32')
    changed = np.max(np.abs(after-before), axis=(0, 3))
    permitted = (u > -194-.07*v) & (u < 181+.04*v) & (v > -41) & (v < 55)
    improvement = (surface > .12) & (gaussian_filter(changed, .7) > 4.5) & permitted
    segments, _ = label(binary_closing(improvement,iterations=2))
    counts = np.bincount(segments.ravel()); counts[0] = 0
    visible = (counts[segments]>14) & permitted
    if not np.any(visible & (u<0)) or not np.any(visible & (u>0)):
        raise ValueError('Expected two visible shoulders')
    # Keep the old contact shadow where it is still shared, feather the little
    # area that the revised scallops reveal, and exclude the central surfaces.
    visible = binary_fill_holes(visible)
    vdist = distance_transform_edt(~visible)
    alpha = np.clip((3.7-vdist)/2.0,0,1) * permitted * (1-protected)
    metal_change = np.max(np.abs(before[0]-before[1]),axis=-1)
    new_colour = np.max(np.abs(after[0]-after[1]), axis=-1)
    # Preserve the tone of this exact hand even when an old shoulder exposes a
    # sliver of skin. Match only pixels near the restored shoulder footprint.
    skin = (vdist>4) & (metal_change<12) & (new_colour<12) & ((before[0,:,:,0]-before[0,:,:,2])>42)
    mass = gaussian_filter(skin.astype('float32'), 8)
    for i in range(3):
        correction = gaussian_filter(np.clip(live[i]-before[i],-45,45)*skin[...,None],(8,8,0)) / np.maximum(.08,mass[...,None])
        warm_skin = (after[i,:,:,0]-after[i,:,:,2]) > 42
        bl = np.clip((20-new_colour)/13,0,1) * warm_skin
        after[i] += correction*bl[...,None]
    return after, np.rint(alpha*255).astype('uint8')



def smooth(value):
    x = np.clip(value, 0, 1)
    return x*x*(3-2*x)


@lru_cache(maxsize=1)
def clear_hand():
    source = Path(__file__).resolve().parents[1]/'assets/round-studio-hand.webp'
    return np.asarray(Image.open(source).convert('RGB'), dtype='float32')


def clean_left_contact(result, mask, originals, native_contact):
    # The original contact exposure still contains a small crescent of its
    # plain ring on the left. The matching bare hand reveals the skin and the
    # gap behind it. Calibrate only that contact to three untouched rows above.
    cover = np.frombuffer(gzip.decompress(native_contact.read_bytes()), dtype='uint8').reshape(1160,1160)
    cover = np.asarray(Image.fromarray(cover).resize((1000,1000), Image.Resampling.LANCZOS).crop(BOX), dtype='float32')/255
    co, si = np.cos(.346), np.sin(.346)
    def sample(img, uu, vv, reference=False):
        x=510+co*uu-si*vv; y=558+si*uu+co*vv
        if not reference:
            x=x/1.254-BOX[0]; y=y/1.254-BOX[1]
        return np.stack([map_coordinates(ch,[y,x],order=1,mode='nearest') for ch in img.transpose(2,0,1)],axis=-1)
    donor = clear_hand()
    # The uncompressed finger has a slightly narrower interdigital gap.
    donor_u = u+2-8*smooth((u+204)/35)
    clean = sample(donor,donor_u,v,True)
    direct = smooth((u+218)/12)*smooth((-150-u)/10)*smooth((v+26)/12)*smooth((34-v)/12)
    restore = direct*(1-smooth(cover))*1.0
    shade = .17*shift(gaussian_filter(cover,2),shift=(2,.5),order=1)
    opacity = mask.astype('float32')/255
    merged = opacity+(1-opacity)*restore
    for i,original in enumerate(originals):
        live = np.asarray(original,dtype='float32')
        offsets=[]
        for row in [-36,-31,-26]:
            # Locate the same edge pixel at the calibration height (the two
            # photographed finger contours converge as v increases).
            uu = u + (.13-.29*smooth((u+205)/36))*(row-v)
            ru = uu+2-8*smooth((uu+204)/35)
            rv = np.full(u.shape,float(row))
            offsets.append(sample(live,uu,rv)-sample(donor,ru,rv,True))
        offset = gaussian_filter(np.median(offsets,axis=0),(1.8,1.8,0))
        restored = clean+offset
        restored += (np.array([71,47,31])-restored)*shade[...,None]
        result[i] = (result[i]*opacity[...,None]*(1-restore[...,None])+restored*restore[...,None])/np.maximum(.00001,merged[...,None])
    return result,np.uint8(np.rint(merged*255))

def exposure(args, id, weight):
    folders = [d/id/weight for d in (args.before,args.after,args.original_finish,args.revised_finish)]
    surface = changed_depth(folders[0]/'worn.depth.gz',folders[1]/'worn.depth.gz')
    originals = [baseline(args.published, id, weight, metal) for metal in FINISHES]
    grades = [[Image.open(d/(metal+'.png')).convert('RGB') for metal in FINISHES] for d in folders[2:]]
    result, mask = fuse(*grades, originals, surface)
    result, mask = clean_left_contact(result, mask, originals, folders[1]/'worn.contact.gz')
    dest = args.output / id / weight
    dest.mkdir(parents=True, exist_ok=True)
    for index, metal in enumerate(FINISHES):
        payload = picture(np.dstack([result[index],mask]))
        payload.save(dest/(metal+'.webp'), quality=93, alpha_quality=100, method=5)
    return np.count_nonzero(mask)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for key in ['before','after','original-finish','revised-finish','published','output']:
        p.add_argument('--'+key,type=Path,required=True)
    p.add_argument('--id',action='append'); p.add_argument('--weight'); args=p.parse_args()
    for id in args.id or sorted(f.name for f in args.revised_finish.iterdir()):
        for weight in ([args.weight] if args.weight else ['100','150','200','300','400']):
            print(id,weight,exposure(args,id,weight),flush=True)
