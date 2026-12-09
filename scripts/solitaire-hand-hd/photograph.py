"""Register the current solitaire to the original 1254 px Daniely hand session.

project.mjs supplies surface correspondences for the worn and tabletop cameras.
The stock photograph supplies skin and shoulders. The local tile includes
contact shadows and only the head belonging to the selected shape and carat.
"""
from argparse import ArgumentParser
import gzip
from io import BytesIO
import os
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, distance_transform_edt, binary_fill_holes, label

ROOT=Path(__file__).resolve().parents[2]
PUBLIC=ROOT/'public'
CUTS='oval pear marquise emerald princess asscher radiant cushion heart'.split()
METALS=('yellow','white','rose')
TILE=(256,336,768,784)
SIZE=1254
PROJECTION=(306,354,714,762)
YY,XX=np.mgrid[TILE[1]:TILE[3],TILE[0]:TILE[2]]
H,W=XX.shape
SUPERSAMPLING=2
N=(PROJECTION[2]-PROJECTION[0])*SUPERSAMPLING


def smooth(x):
    t=np.clip(x,0,1)
    return t*t*(3-2*t)


def rgb(p):
    return Image.open(p).convert('RGB')


def image(a):
    return Image.fromarray(np.clip(np.rint(a),0,255).astype('uint8'))


def sample(a,x,y):
    x,y=np.broadcast_arrays(x,y)
    return np.stack([map_coordinates(c,[y,x],order=1,mode='nearest') for c in a.transpose(2,0,1)],axis=-1)


def base_photo():
    # One continuous, native exposure supplies the whole hand, including the
    # channels between the fingers. The original ring photograph is used only
    # for metal: its compressed finger has a different outline and skin tone.
    camera=np.asarray(rgb(ROOT/'scripts/assets/round-studio-hand.webp'),float)
    yy,xx=np.mgrid[:SIZE,:SIZE]
    colour=gaussian_filter(camera,(1.5,1.5,0))
    # Follow the photographed edges of the paper. A fixed paper mask from the
    # ring exposure stops well before the tip of the gap on the bare hand.
    eligible=(yy<575)|((xx>1020)&(yy>740))
    seeds=eligible & (colour[...,0]-colour[...,1]<33) & (colour[...,0]>133)
    groups,_=label(binary_fill_holes(seeds))
    paper_ids=np.unique(np.r_[groups[0,:],groups[900:,-1]])
    paper=np.isin(groups,paper_ids[paper_ids!=0])
    outside=distance_transform_edt(~paper)
    inside=distance_transform_edt(paper)
    _,bi=distance_transform_edt(inside<5,return_indices=True)
    _,fi=distance_transform_edt(outside<9,return_indices=True)
    bg=colour[tuple(bi)]; fg=colour[tuple(fi)]
    direction=bg-fg
    alpha=np.clip(np.sum((colour-fg)*direction,axis=2)/np.maximum(1,np.sum(direction**2,axis=2)),0,1)
    alpha=np.where(inside>=6,1,np.where(outside>=10,0,alpha))
    backdrop=np.array([249,246,243])-np.linspace(0,1,SIZE)[:,None,None]*[11,13,13]
    return image(camera+alpha[...,None]*(backdrop-bg))


def plain_band(metal):
    # Trace the photographed 1 ct shoulders in finger coordinates. Each
    # exposure includes different skin illumination; use just the gold inside
    # its silhouette. Both contact points align with the bare finger's edges.
    p=(PUBLIC/'images/gallery/round-plain/porte-calibre-v1/100/yellow-worn.webp'
       if metal=='yellow' else PUBLIC/f'images/9434/100/studio/{metal}-worn.webp')
    photo=np.asarray(rgb(p),dtype=float)
    cs,sn=np.cos(.346),np.sin(.346)
    u=cs*(XX-510)+sn*(YY-558);v=-sn*(XX-510)+cs*(YY-558)
    # The right finger gutter is 17 px closer to the centre on the bare hand.
    # Keep the centre scale and fade the adjustment into the shoulders.
    donor_u=u+17*smooth((u-79)/84)-5*smooth((-u-93)/93)
    def at(U,V):
        return sample(photo,510+cs*U-sn*V,558+sn*U+cs*V)
    native=at(donor_u,v)
    # Only the small section that used to be hidden by the round head needs
    # reconstructing. Match the photographed dome across the two shoulders.
    f=smooth((donor_u+88)/176)[...,None]
    centre=at(-100-.06*donor_u,v)*(1-f)+at(100+.06*donor_u,v)*f
    middle=smooth((90-abs(donor_u))/15)[...,None]
    surface=native+(centre-native)*middle
    # Upper/lower silhouette traced on the original, before finger registration.
    x=[-193,-191,-188,-184,-179,-170,-150,-125,-96,-72,0,75,100,125,145,158,169,176,181,183]
    upper=[5,-1,-5,-9,-11,-13,-14,-14,-13,-12,-12,-11,-10,-9,-7,-6,-5,-3,3,11]
    lower=[5,13,18,22,23,21,19,17,16,15,15,16,18,21,24,26,27,26,22,11]
    top=np.interp(donor_u,x,upper); bottom=np.interp(donor_u,x,lower)
    inset=np.minimum.reduce([v-top,bottom-v,donor_u-x[0],x[-1]-donor_u])
    metal_alpha=smooth((inset+1.2)/3.0)
    # The cast shadow follows the actual lower rail at the two contacts. It
    # darkens the original skin pixels and keeps the texture and creases.
    contact=smooth((abs(donor_u)-102)/56)
    cast=gaussian_filter(metal_alpha,3.3)*(.28+.13*contact)+gaussian_filter(metal_alpha,6.3)*.18
    return surface,metal_alpha,np.roll(cast,(5,1),axis=(0,1))


def source(cut,weight,metal):
    p=(PUBLIC/f'images/gallery/oval-plain/pointes-9434-v1/{weight}/{metal}-worn.webp'
       if cut=='oval' else PUBLIC/f'images/ring-studio-v1/{cut}-plain/{weight}/{metal}-worn.webp')
    return rgb(p)


def photograph(cut,weight,metal,mapping,base,band):
    surface,metal_alpha,band_shadow=band
    original=source(cut,weight,metal)
    old=np.asarray(original.resize((SIZE,SIZE),Image.Resampling.LANCZOS).crop(TILE),float)
    background=np.asarray(base.crop(TILE),float)
    if cut=='princess':
        cs,sn=np.cos(.41),np.sin(.41)
        u=cs*(XX-502)+sn*(YY-556);v=-sn*(XX-502)+cs*(YY-556)
        # Keep the Princess camera's shoulder angle beside its head. As the
        # shoulders enter the edges of the finger their pose converges to that
        # of the physically photographed contacts on the round master.
        cs0,sn0=np.cos(.346),np.sin(.346)
        follow=smooth((159-abs(u))/66)
        srcx=XX+follow*(510+cs0*u-sn0*v-XX)
        srcy=YY+follow*(558+sn0*u+cs0*v-YY)
        coords=[srcy-TILE[1],srcx-TILE[0]]
        surface=sample(surface,coords[1],coords[0])
        metal_alpha=map_coordinates(metal_alpha,coords,order=1,mode='nearest')
        band_shadow=map_coordinates(band_shadow,coords,order=1,mode='nearest')
    # Apply the photographic shadow to the skin at its original position.
    # Only the metal and its confined contact shadow follow the Princess pose.
    shoulder=background+(np.array([71.,40.,24.])-background)*band_shadow[...,None]
    shoulder=shoulder+(surface-shoulder)*metal_alpha[...,None]
    m=np.maximum(metal_alpha,np.minimum(1,band_shadow*70))
    front=Path(os.environ.get('SOLITAIRE_HAND_FRONT_ROOT', PUBLIC/'images/solitaire-ogive-v1'))/cut/str(weight)
    file=next(front.glob(metal+'-front.*'))
    studio=np.asarray(rgb(file),float)
    uv=mapping[...,:2]
    yy,xx=np.mgrid[:N,:N]; xx=(xx+.5)/SUPERSAMPLING+PROJECTION[0]-.5; yy=(yy+.5)/SUPERSAMPLING+PROJECTION[1]-.5
    fallback=sample(old,xx-TILE[0],yy-TILE[1])
    hit=mapping[...,2]>0
    registered=sample(studio,uv[...,0]*studio.shape[1]-.5,uv[...,1]*studio.shape[0]-.5)
    matched=mapping[...,3]*hit
    # Remove light fringes from antialiasing against the studio paper.
    # The original hand exposure supplies the real side of the setting where
    # the surface turns away from the camera that made the front photograph.
    ink=distance_transform_edt(matched)*.65
    mix=smooth(ink)
    gem=mapping[...,2]==2
    # Adapt the camera exposure only on surfaces that are sufficiently far
    # from a material edge to yield uncontaminated readings.
    for mat in (gem,hit & ~gem):
        core=(distance_transform_edt(mat)>4)&(matched>.99)
        if core.sum()<50:continue
        # Keep the measured contrast of the studio facet at hand scale. The
        # subdued warmth is sampled from the same alloy and worn exposure.
        delta=np.median(fallback[core],axis=0)-np.median(registered[core],axis=0)
        registered[mat]+=np.clip(delta,-15,15)*.55
    colors=fallback+mix[...,None]*(registered-fallback)
    rgba=np.concatenate((colors*hit[...,None],255*hit[...,None]),axis=2)
    fitted=np.asarray(image(rgba).resize((N//2,N//2),Image.Resampling.BOX),float)
    prefix=(PROJECTION[0]-TILE[0],PROJECTION[1]-TILE[1])
    head=np.zeros((H,W,4));x,y=prefix;head[y:y+fitted.shape[0],x:x+fitted.shape[1]]=fitted
    alpha=head[...,3]/255
    cast=gaussian_filter(alpha,3.2)*.13+gaussian_filter(alpha,6.0)*.10
    cast=np.roll(cast,(4,1),axis=(0,1))
    wood=np.array([67,41,26])
    colour=shoulder+(wood-shoulder)*cast[...,None]
    colour=colour*(1-alpha[...,None])+head[...,:3]*alpha[...,None]
    # A tightly supported photographic tile avoids encoding the same finger
    # 135 times while preserving shadows and the full photographed shoulders.
    opacity=np.maximum.reduce([m,alpha,np.minimum(1,cast*85)])
    result=image(colour)
    mask=image(opacity*255)
    return result,mask


def main():
    ap=ArgumentParser(description=__doc__)
    ap.add_argument('maps',type=Path);ap.add_argument('out',type=Path);ap.add_argument('keys',nargs='+')
    ap.add_argument('--full',type=Path)
    args=ap.parse_args();args.out.mkdir(parents=True,exist_ok=True)
    background=base_photo()
    dest=args.out/'base.webp'
    stream=BytesIO()
    background.save(stream,format='WEBP',quality=95,method=5)
    encoded=stream.getvalue()
    if not dest.exists() or dest.read_bytes()!=encoded:
        tmp=dest.with_name(f'.{dest.name}.{os.getpid()}.tmp')
        try:
            tmp.write_bytes(encoded)
            tmp.replace(dest)
        finally:
            tmp.unlink(missing_ok=True)
    bands={m:plain_band(m) for m in METALS}
    for key in args.keys:
        cut,weight=key.split('/')
        raw=gzip.decompress((args.maps/(key+'.gz')).read_bytes())
        mapping=np.frombuffer(raw,'<f4').reshape(N,N,4)
        for metal in METALS:
            tile,alpha=photograph(cut,int(weight),metal,mapping,background,bands[metal])
            dest=args.out/key/(metal+'.webp');dest.parent.mkdir(parents=True,exist_ok=True)
            # Leave baked colour opaque wherever it differs from the registered
            # base; feathering is already present in the photographic composite.
            alpha=alpha.point(lambda x:255 if x else 0)
            tile.putalpha(alpha);tile.save(dest,quality=94,method=4)
            if args.full:
                out=args.full/key/(metal+'.png');out.parent.mkdir(parents=True,exist_ok=True)
                frame=background.copy();frame.paste(tile,TILE[:2],alpha);frame.save(out)
        print(key,flush=True)


if __name__=='__main__':
    main()
