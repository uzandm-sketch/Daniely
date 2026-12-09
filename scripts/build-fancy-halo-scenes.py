"""Prepare the in-hand and velvet photographs for catalogue halo pendants."""
import importlib.util
import json
from pathlib import Path

import numpy as np
from PIL import Image

root=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("burgundy",Path(__file__).with_name("compose-burgundy-pendants.py"))
studio=importlib.util.module_from_spec(spec)
spec.loader.exec_module(studio)
gallery=root/"public/images/pendant-fancy-halo"
dest=gallery/"scenes"
dest.mkdir(parents=True,exist_ok=True)
gold_names=["yellow","white","rose"]


def original_velvet():
    layout=studio.SCENES["detail"]
    studio.studio("detail").resize((820,820),Image.Resampling.LANCZOS).save(dest/"detail.webp",quality=81,method=5)
    info={"center":layout["center"],"scale":layout["scale"],"arms":[]}
    for side,trace in enumerate(layout["arms"]):
        for metal in gold_names:
            strand=studio.strand("detail",side,metal)
            box=strand.getchannel("A").getbbox()
            strand.crop(box).save(dest/f"detail-{side}-{metal}.webp",quality=88,method=5)
        info["arms"].append({"origin":box[:2],"start":trace[0],"join":trace[-1]})
    return info


def round_halo_hand():
    # Measured on the published 620 px round 249 photo. The 1 ct reference has a
    # 6.50 mm diamond spanning 95 px across its girdle, independent of its halo.
    # Its centre is (290,367), with the photographed terminal links at the shoulders.
    root249=root/"public/images/pendant-round-halo/tight/100-forza-v2"
    width=620
    projection=1254/width
    center=np.array([290.,367.])
    px_per_mm=95/6.50
    scale=px_per_mm*projection/1.42
    traces=[
        np.array([[5,0],[25,30],[51,60],[80,100],[110,140],[138,180],[153,200],[176,230],[198,260],[212,280],[227,300],[241,319]]),
        np.array([[427,165],[419,179],[407,197],[396,214],[383,234],[371,256],[359,278],[347,299],[336,318]])
    ]
    yy,xx=np.mgrid[:width,:width]
    # Remove the ring head before extracting the strands. Only the contact tips
    # within this radial band belong to the original central head.
    radius=np.hypot(xx-center[0],yy-center[1])
    from scipy.ndimage import gaussian_filter
    arms=[]
    for metal in gold_names:
        # All three approved 1 ct studio pictures are independently framed. Use
        # their common yellow camera as the geometric master for every finish.
        if metal=="yellow":
            reference=np.asarray(Image.open(root249/"yellow-worn.avif").convert("RGB"),float)
            base=reference.copy()
            # Borrow the same continuous fabric on either side. Finger, crop
            # and all body pixels outside the masked region stay registered.
            head=np.clip((83-radius)/4,0,1)
            donor=np.roll(base,171,axis=1)
            base=base*(1-head[:,:,None])+donor*head[:,:,None]
            for side,trace in enumerate(traces):
                cy=trace[:,1];cx=np.interp(yy,cy,trace[:,0])
                span=np.abs(xx-cx)
                tube=np.clip((13-span)/3.0,0,1)*np.clip((yy-cy[0]+1)/3,0,1)*np.clip((cy[-1]+2-yy)/4,0,1)
                # At the right fingertip the last few original links sit in its
                # shadow. Sample the fabric to its left, blend into the skin edge.
                src=np.roll(reference,49,axis=1) if side==1 else np.roll(reference,-49,axis=1)
                # Remove any part of the old pendant from the donor cloth as well.
                donor_head=np.roll(head,49 if side==1 else -49,axis=1)
                src=np.where((donor_head>.001)[:,:,None],donor,src)
                if side==1:
                    # Before the chain emerges from the fingertip, sample from its velvet side.
                    src=np.where((yy<245)[:,:,None],np.roll(reference,30,axis=1),src)
                if side==1:
                    skin=reference[:,:,1]>75
                    fingers=skin & (reference[:,:,0]>reference[:,:,1]*1.38) & (reference[:,:,2]>reference[:,:,1]*.72)
                    tube*=1-gaussian_filter(fingers.astype(float),.65)*.96
                base=base*(1-tube[:,:,None])+src*tube[:,:,None]
            Image.fromarray(np.uint8(np.clip(base,0,255))).resize((820,820),Image.Resampling.LANCZOS).save(dest/"worn.webp",quality=92,method=5)
        for side,trace in enumerate(traces):
            cy=trace[:,1];cx=np.interp(yy,cy,trace[:,0])
            # Recover the actual wire and the dark interiors of the Forza links,
            # isolating local colour differences against the underlying cloth.
            r,g,b=reference.transpose(2,0,1)
            bright=np.clip((g-16)/59,0,1)
            band=np.clip((8.7-np.abs(xx-cx))/2,0,1)
            at_tip=np.clip((radius-71.0)/1.7,0,1)
            at_start=np.clip((yy-cy[0]+2)/3,0,1)
            inside=band*at_tip*at_start*np.clip((cy[-1]+2-yy)/3,0,1)
            if side==1:
                # Hand is bright and contiguous beside the chain. Select the
                # yellow reflection's green-to-blue difference near fingertip.
                yellow=np.clip((g-b-12)/24,0,1)
                inside*=np.where(yy<204, yellow,1.)
            alpha=inside*bright
            colored=reference.copy()
            if metal!="yellow":
                # Keep the texture and highlight positions of the actual chain.
                luminance=np.rint(.2126*r+.7152*g+.0722*b).astype(np.uint8)
                colored=np.asarray(studio.MATERIALS[metal]["rgb"],np.uint8)[luminance]
            layer=Image.fromarray(np.uint8(np.dstack([colored,255*alpha])),"RGBA")
            layer=layer.resize((1254,1254),Image.Resampling.LANCZOS)
            box=layer.getchannel("A").getbbox();layer.crop(box).save(dest/f"worn-{side}-{metal}.webp",quality=92,method=5)
            if metal=="yellow":
                arms.append({"origin":list(box[:2]),"start":(trace[0]*projection).tolist(),"join":(trace[-1]*projection).tolist()})
    return {"center":(center*projection).tolist(),"scale":scale,"arms":arms}


scenes={"worn":round_halo_hand(),"detail":original_velvet()}
(root/"lib/fancy-halo-scenes.json").write_text(json.dumps(scenes,separators=(",",":"))+"\n")
