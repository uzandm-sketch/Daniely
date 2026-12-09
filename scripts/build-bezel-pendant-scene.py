"""Pack the original solitaire hand, its two photographed chain strands and their registration."""
from importlib import import_module
from pathlib import Path
import base64
import json

import numpy as np
from PIL import Image

solitaire=import_module("compose-burgundy-pendants")
scene=solitaire.SCENES["worn"]
out=solitaire.OUTPUT/"bezel-pendants"/"en-main"
out.mkdir(parents=True,exist_ok=True)
(out/"bordeaux.webp").write_bytes((solitaire.ASSETS/"worn.webp").read_bytes())
# Apply the calibrated face-view yellow to the photographed wire while preserving its lighting.
atlas=json.loads((solitaire.ROOT/"lib/orbit/bezel-yellow-front.json").read_text())
reference=np.frombuffer(base64.b64decode(atlas["rgb"]),dtype=np.uint8).reshape(-1,3)
luma_weights=np.array([.2126,.7152,.0722])
light=np.rint(reference@luma_weights).astype(np.uint8)
levels=np.unique(light)
chain_curve=np.asarray([np.median(reference[light==v],axis=0) for v in levels])
lookup=np.stack([np.interp(np.arange(256),levels,channel) for channel in chain_curve.T],axis=1)
arms=[]
for side,trace in enumerate(scene["arms"]):
    layers=[solitaire.strand("worn",side,metal) for metal in solitaire.METALS]
    box=layers[0].getchannel("A").getbbox()
    for metal,layer in zip(solitaire.METALS,layers):
        if metal=="yellow":
            rgba=np.asarray(layers[solitaire.METALS.index("white")].crop(box)).copy()
            luminance=np.rint(rgba[:,:,:3]@luma_weights).astype(np.uint8)
            rgba[:,:,:3]=np.rint(lookup[luminance]).astype(np.uint8)
            crop=Image.fromarray(rgba)
        else:
            crop=layer.crop(box)
        crop.save(out/f"{side}-{metal}.webp",quality=93,method=5)
    arms.append(dict(start=trace[0],join=trace[-1],origin=list(box[:2])))
# The solitaire studio projects 1.42 viewer units per millimetre.
registration=dict(center=scene["center"],size=solitaire.SIZE,pixelsPerMm=1.42*scene["scale"],arms=arms)
(solitaire.ROOT/"lib/bezel-pendant-scene.json").write_text(json.dumps(registration,indent=2)+"\n")
