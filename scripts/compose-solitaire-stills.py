"""Compose gallery images using the same material curves as the orbit view."""
import argparse, gzip
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

S=800
PALETTES=('yellow','white','rose')
VIEWS=('front','profile','threequarter','worn')
def load_raw(path):
    compressed = path.with_suffix('.rgba.gz')
    data = gzip.decompress(compressed.read_bytes()) if compressed.exists() else path.read_bytes()
    return Image.frombytes('RGBA',(S,S),data)

def asscher_hand(metal):
    source = Image.open(f'public/images/gallery/asscher-plain/{metal}-worn.webp').convert('RGBA')
    # Traced at the original 356 px photograph resolution. Keep the shoulders,
    # including the curved contact shadows where the band disappears behind skin.
    mask = Image.new('L', source.size)
    ImageDraw.Draw(mask).polygon([(132,170), (163,159), (167,160), (177,190),
                                  (174,194), (144,203), (141,200), (132,174)], fill=255)
    donor = source.transform(source.size, Image.Transform.AFFINE, (1,0,13,0,1,39),
                             Image.Resampling.BICUBIC)
    plate = Image.composite(donor, source, mask.filter(ImageFilter.GaussianBlur(.7)))
    # Carry the photographed shoulders just under the replacement head. The near
    # shoulder climbs more steeply; the far shoulder is almost horizontal.
    for outline, shift in (
        ([(133,190),(146,182),(149,191),(136,200)], (-10,6)),
        ([(163,176),(176,173),(177,184),(163,186)], (12,-1)),
    ):
        join = Image.new('L',source.size)
        ImageDraw.Draw(join).polygon(outline,fill=255)
        blend = np.minimum(np.asarray(mask),np.asarray(join.filter(ImageFilter.GaussianBlur(.6))))
        sample = source.transform(source.size, Image.Transform.AFFINE,
                                  (1,0,shift[0],0,1,shift[1]), Image.Resampling.BICUBIC)
        plate = Image.composite(sample,plate,Image.fromarray(blend))
    return plate.resize((S,S), Image.Resampling.LANCZOS)


def asscher_worn(head, plate):
    # The original 1 ct head spans roughly 34 px along its edge. A fixed camera
    # scale keeps the band and finger still while the CAD stone grows by carat.
    image = head.crop(head.getbbox())
    camera_pixels_per_mm = S/34
    photo_pixels_per_mm = 34/6 * S/356
    scale = photo_pixels_per_mm / camera_pixels_per_mm
    image = image.resize(tuple(round(v*scale) for v in image.size), Image.Resampling.LANCZOS)
    image = image.rotate(28.9, Image.Resampling.BICUBIC, expand=True)
    x, y = (round(v*S/356) for v in (152.5,181.5))
    xy = (x-image.width//2, y-image.height//2)
    shadow = Image.new('RGBA', image.size, (53,32,19,0))
    shadow.putalpha(image.getchannel('A').point(lambda a:round(a*.34)).filter(ImageFilter.GaussianBlur(2.3)))
    out = plate.copy()
    out.alpha_composite(shadow,(xy[0]+1,xy[1]+3))
    out.alpha_composite(image,xy)
    return out.convert('RGB')


def studio(ring, view, preserve_basket_margin, placement=None):
    y,x=np.ogrid[:S,:S]
    shade=((x-S*.45)**2+(y-S*.39)**2)**.5/S
    d=np.clip(shade-.07,0,1)
    noise=np.random.default_rng(317).normal(0,.44,(S,S))
    rgb=np.stack([np.clip(c - d*k+noise,0,255).astype('uint8') for c,k in [(249,19),(242,22),(232,25)]],axis=-1)
    out=Image.fromarray(rgb).convert('RGBA')
    scale = 875 if preserve_basket_margin and view in ('profile', 'threequarter') else 1000
    if placement: scale = placement[0]
    ring=ring.resize((scale,scale),Image.Resampling.LANCZOS)
    # Same camera scale and centre for each carat.
    top=-125 if view=='profile' else -100
    if preserve_basket_margin and view in ('profile', 'threequarter'):
        top = -4 if view=='profile' else -25
    if placement: top = placement[1][1]
    ground=Image.new('L',(S,S)); g=ImageDraw.Draw(ground)
    ground_y = (ring.getbbox()[3]+top)/S if preserve_basket_margin else (.935 if view=='profile' else .86)
    g.ellipse((S*.33,S*ground_y,S*.67,S*(ground_y+.013)),fill=40)
    shadow=Image.new('RGBA',(S,S),(79,55,35,0));shadow.putalpha(ground.filter(ImageFilter.GaussianBlur(9)))
    if view!='front':out.alpha_composite(shadow)
    out.alpha_composite(ring,((S-scale)//2,top))
    return out.convert('RGB')

# Positions measured on each original 330 px hand plate. Angles follow the
# photographed shoulders. Millimetres map to the same pixels at every carat.
HAND_FIT = {
    'radiant': ((153.2,164.2), 14., (18.,28.), 4.85),
    'cushion': ((186.2,170.5), 25., (23.,27.), 5.65),
    'heart': ((235.2,170.6), 33., (17.5,26.), 4.45),
}

def cushion_shank_mask():
    from scipy.interpolate import PchipInterpolator
    # Upper and lower edges of the photographed shank in the 800 px exposure.
    # The common contour follows the band into both finger creases in all alloys.
    edges = np.array([
        (322,388,388), (326,382,392), (331,379,394), (341,377,393),
        (350,378,394), (370,383,402), (390,390,409), (410,399,417),
        (430,407,425), (450,416,434), (470,426,444), (490,435,453),
        (505,442,460), (515,448,467), (530,457,477), (545,468,491),
        (555,479,501), (565,489,512), (569,495,508), (571,501,501),
    ])
    x = np.arange(edges[0,0],edges[-1,0]+1)
    upper, lower = PchipInterpolator(edges[:,0], edges[:,1:],axis=0)(x).T
    mask = Image.new('L',(S*4,S*4))
    outline = [*zip(x,upper),*zip(x[::-1],lower[::-1])]
    ImageDraw.Draw(mask).polygon([(round(a*4),round(b*4)) for a,b in outline],fill=255)
    mask = mask.resize((S,S),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(.55))
    # The left shoulder disappears behind the near finger and the right one
    # turns into the crease. Soften only these two short occluded tips.
    x = np.arange(S)
    visible = np.clip((x-327)/10,0,1)*np.clip((571-x)/7,0,1)
    return Image.fromarray(np.uint8(np.rint(np.asarray(mask)*visible)))

def cushion_hand(shank):
    skin = Image.open('scripts/assets/cushion-hand.webp').convert('RGBA')
    band = cushion_shank_mask()
    contact = Image.new('RGBA', skin.size, (60,36,23,0))
    contact.putalpha(band.filter(ImageFilter.GaussianBlur(2.2)).point(lambda a:round(a*.29)))
    skin.alpha_composite(contact,(0,3))
    return Image.composite(shank,skin,band)

def finished_hand_plate(shape, metal):
    from scipy.ndimage import map_coordinates, gaussian_filter, convolve
    from scipy.sparse import coo_matrix
    from scipy.sparse.linalg import spsolve
    (cx,cy), roll, (hw,hh), _ = HAND_FIT[shape]
    photo = Image.open(f'public/images/gallery/{shape}-plain/{metal}-worn.webp')
    original = photo.convert('RGB').resize((S,S),Image.Resampling.LANCZOS)
    center = tuple(v*S/330 for v in (cx,cy))
    flat = original.rotate(roll,Image.Resampling.BICUBIC,center=center)
    arr = np.asarray(flat).astype(float)
    rows, cols = np.indices((S,S),dtype=float)
    x,y = cols*330/S-cx, rows*330/S-cy
    # Interpolate only across the old head. Donors are two photographed
    # shoulders and adjacent skin on this finger, with their contact shadows.
    lx, rx = (-hw-4), (hw+4)
    mix = np.clip((x-lx)/(rx-lx),0,1)
    sx = np.clip(np.abs(x)*.13,0,3)
    def sample(u):
        coords = [(cy+y)*S/330, (cx+u)*S/330]
        return np.stack([map_coordinates(arr[:,:,ch],coords,order=1,mode='nearest')
                         for ch in range(3)],axis=2)
    strip = sample(lx-sx)*(1-mix[:,:,None])+sample(rx+sx)*mix[:,:,None]
    # Keep pore texture by sampling skin further along this same finger.
    # Use shoulder cross-sections only in the narrow band and its shadow.
    skin_y = np.where(y<0,y-39,y+39)
    skin = np.stack([map_coordinates(arr[:,:,ch],[(cy+skin_y)*S/330,cols],
                                      order=1,mode='nearest') for ch in range(3)],axis=2)
    band_weight = np.exp(-(np.abs(y-1)/6.5)**4)[:,:,None]
    strip += (1-band_weight)*(skin-gaussian_filter(skin,(2.6,2.6,0)))
    distance = np.hypot(np.maximum(np.abs(x)-hw+3,0),np.maximum(np.abs(y)-hh+3,0))
    inside = distance < 7
    # Match skin exposure to the actual perimeter. Preserve the texture and the
    # shape of the reconstructed band while eliminating a rectangular patch.
    boundary = arr-strip
    border = np.where(inside[:,:,None],0,boundary)
    kernel = np.array([[0,1,0],[1,0,1],[0,1,0]])[:,:,None]
    target = convolve(border,kernel,mode='nearest')[inside]
    iy,ix = np.nonzero(inside)
    count = len(iy)
    lookup = np.full(inside.shape,-1,dtype=int)
    lookup[iy,ix] = np.arange(count)
    rows,cols,values = [np.arange(count)],[np.arange(count)],[np.full(count,4.)]
    for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)):
        neighbours = lookup[iy+dy,ix+dx]
        source = np.flatnonzero(neighbours >= 0)
        rows.append(source);cols.append(neighbours[source]);values.append(np.full(len(source),-1.))
    laplace = coo_matrix((np.concatenate(values),(np.concatenate(rows),np.concatenate(cols))),
                         shape=(count,count)).tocsc()
    strip[inside] += spsolve(laplace,target)
    alpha = np.clip((7-distance)/2,0,1)
    patch = Image.fromarray(np.uint8(np.clip(strip,0,255))).convert('RGBA')
    patch.putalpha(Image.fromarray(np.uint8(alpha*255)))
    result = original.convert('RGBA')
    result.alpha_composite(patch.rotate(-roll,Image.Resampling.BICUBIC,center=center))
    return cushion_hand(result) if shape=='cushion' else result

def hand_head(shape, head, plate, shadow=True):
    (cx,cy), angle, _, pixels_per_mm = HAND_FIT[shape]
    # The orbit camera is orthographic with a fixed field width of 34 mm.
    cropped = head.crop(head.getbbox())
    factor = pixels_per_mm*34/330
    size = tuple(max(1,round(v*factor)) for v in cropped.size)
    patch = cropped.resize(size,Image.Resampling.LANCZOS).rotate(-angle,Image.Resampling.BICUBIC,expand=True)
    xy = (round(cx*S/330-patch.width/2),round(cy*S/330-patch.height/2))
    result = plate.copy()
    if shadow:
        contact = Image.new('RGBA',patch.size,(55,33,25,0))
        contact.putalpha(patch.getchannel('A').point(lambda a:round(a*.28)).filter(ImageFilter.GaussianBlur(1.4)))
        result.alpha_composite(contact,(xy[0],xy[1]+2))
    result.alpha_composite(patch,xy)
    return result.convert('RGB')

def photographed_crown(shape, ring, mask):
    # Reuse the photographed cut. The depth-tested diamond mask keeps every
    # pixel of the four pointed metal claws in front of the crown.
    box = mask.getbbox()
    photo = Image.open(f'public/images/diamond-facets/{shape}.webp').convert('RGBA')
    photo = photo.resize((box[2]-box[0],box[3]-box[1]), Image.Resampling.LANCZOS)
    alpha = np.asarray(photo.getchannel('A'),dtype=float)*np.asarray(mask.crop(box))/255
    photo.putalpha(Image.fromarray(np.uint8(alpha)))
    ring.alpha_composite(photo,(box[0],box[1]))

def fitted_layer(ring, view):
    scale = 875 if view in ('profile','threequarter') else 1000
    top = {'profile':-4, 'threequarter':-25}.get(view,-100)
    if view in ('profile','threequarter'):
        # A 4 ct basket is taller. Reserve a real margin above its highest pixel.
        bbox = ring.getbbox()
        top = max(top, 30-round(bbox[1]*scale/S))
    return (scale, ((S-scale)//2,top))

def revised_stills(shape, weight, folder, plates, test=False):
    from scipy.ndimage import gaussian_filter
    version = 1 if shape=='heart' else 2
    dest = Path(f'public/images/gallery/{shape}-plain/cad-studio-v{version}/{weight}')
    if test:
        dest = folder/shape
    dest.mkdir(parents=True,exist_ok=True)
    for view in VIEWS:
        base = folder/f'{shape}-{weight}'
        mask = Image.frombytes('L',(S,S),gzip.decompress(Path(f'{base}-{view}.mask.gz').read_bytes()))
        for metal in PALETTES:
            name = f'{metal}-{view}.webp'
            raw = Path(f'{base}-{metal}-{view}.rgba.gz')
            ring = Image.frombytes('RGBA',(S,S),gzip.decompress(raw.read_bytes()))
            if view=='front' or (shape=='cushion' and view=='worn'):
                photographed_crown(shape,ring,mask)
            # RGB material ID pass undergoes the same crop, scale and placement
            # as the beauty pass. R is gold, G is the exposed diamond.
            alpha = ring.getchannel('A')
            ids = Image.merge('RGBA',(Image.fromarray(np.uint8(np.maximum(np.asarray(alpha,dtype=np.int16)-np.asarray(mask),0))),mask,Image.new('L',ring.size),alpha))
            if view=='worn':
                result = hand_head(shape,ring,plates[metal])
                if shape=='cushion':
                    band = cushion_shank_mask()
                    # Retain the dark photographic falloff inside both creases.
                    x = np.arange(S)
                    light = np.clip((x-332)/24,0,1)*np.clip((568-x)/20,0,1)
                    band = Image.fromarray(np.uint8(np.rint(np.asarray(band)*light)))
                else:
                    yellow = np.asarray(plates['yellow'].convert('RGB'),dtype=float)
                    white = np.asarray(plates['white'].convert('RGB'),dtype=float)
                    chroma = (yellow[:,:,0]-yellow[:,:,2])-(white[:,:,0]-white[:,:,2])
                    band = Image.fromarray(np.uint8(np.clip((gaussian_filter(chroma,.65)-5)/20,0,1)*255))
                band_plate = Image.merge('RGB',(band,Image.new('L',ring.size),Image.new('L',ring.size))).convert('RGBA')
                labels = hand_head(shape,ids,band_plate,False)
            else:
                scale, xy = fitted_layer(ring,view)
                result = studio(ring,view,True,placement=(scale,xy))
                labels = Image.new('RGB',(S,S))
                labels.paste(ids.convert('RGB').resize((scale,scale),Image.Resampling.LANCZOS),xy)
            clean_hand = shape=='cushion' and view=='worn'
            result.save(dest/name,quality=95,lossless=clean_hand,method=4)
            if test: continue
            relative = dest.relative_to('public/images')
            diamond_dest = Path('public/images/diamond-studio')/relative
            material_dest = Path('public/material-masks')/relative
            diamond_dest.mkdir(parents=True,exist_ok=True)
            material_dest.mkdir(parents=True,exist_ok=True)
            labels.getchannel('G').resize((320,320),Image.Resampling.LANCZOS).save(diamond_dest/(Path(name).stem+'.png'))
            material = labels if clean_hand else labels.resize((224,224),Image.Resampling.LANCZOS)
            material.save(material_dest/name,lossless=True,method=4)



def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('renders',type=Path)
    parser.add_argument('--test',action='store_true')
    parser.add_argument('--shapes',nargs='+',choices=['asscher',*HAND_FIT],default=['asscher',*HAND_FIT])
    args = parser.parse_args()
    for shape in args.shapes:
        weights = [150] if args.test else [100,150,200,300,400]
        if shape in HAND_FIT:
            plates = {metal:finished_hand_plate(shape,metal) for metal in PALETTES}
            for ct in weights:
                revised_stills(shape,ct,args.renders,plates,test=args.test)
            continue
        plates = {metal:asscher_hand(metal) for metal in PALETTES}
        if args.test: plates['yellow'].save(args.renders/f'{shape}-plate.png')
        for ct in weights:
            dest = args.renders/shape if args.test else Path(f'public/images/gallery/{shape}-plain/cad-studio-v2/{ct}')
            dest.mkdir(parents=True,exist_ok=True)
            for metal in PALETTES:
                for view in VIEWS:
                    ring = load_raw(args.renders/f'{shape}-{ct}-{metal}-{view}.rgba')
                    result = asscher_worn(ring,plates[metal]) if view=='worn' else studio(ring,view,True)
                    result.save(dest/f'{metal}-{view}.webp',quality=92,method=4)

if __name__=='__main__': main()
