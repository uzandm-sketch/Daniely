"""Pack a 1680 px neutral luminance strip with its material classification.
R and G carry luminance, blue difference marks gold versus diamond or backdrop.
All three finishes share identical registration, visibility and optical paths.
"""
import os, subprocess, sys, json, re, concurrent.futures
from pathlib import Path
from PIL import Image, ImageFilter
import numpy as np
folder=Path(sys.argv[1]); target=Path(sys.argv[2]); trace=sys.argv[3]
N=1780;W=1680
lut=json.load(open('lib/studio-materials.json'))['metal']
target.mkdir(exist_ok=True,parents=True)
def build(path):
 raw=subprocess.run([trace,str(N)],stdin=path.open('rb'),stdout=subprocess.PIPE,env={**os.environ,'OMP_NUM_THREADS':'1'},check=True).stdout
 im=Image.frombytes('RGB',(N,N),raw)
 box=im.getchannel(2).getbbox()
 if not box:raise ValueError(path)
 # Symmetric strip preserves the exact screen coordinates without per-file offsets.
 margin=int(min(box[1],N-box[3])*W/N)-42
 t=max(0,margin//8*8)
 im=im.resize((W,W),Image.Resampling.LANCZOS).crop((0,t,W,W-t))
 l,m,a=im.split()
 shadow=a.filter(ImageFilter.GaussianBlur(16))
 shadow=Image.fromarray((245-np.array(shadow)*.10).astype('uint8'))
 light=np.array(l,dtype='float32')
 alpha=np.array(a,dtype='float32')/255
 metal=np.minimum(alpha,np.array(m,dtype='float32')/255)
 light=np.clip(light+(1-alpha)*np.asarray(shadow),0,255)
 # Limit blue offset for dark areas by storing values in 52..251.
 value=52+light*.78
 blue=value-49*metal-22*(1-alpha)
 packed=np.stack([value,value,blue],axis=2).round().astype('uint8')
 out=target/(path.stem+'.avif')
 Image.fromarray(packed).save(out,quality=48,speed=7,max_threads=1,subsampling='4:2:0')
 print(path.stem,box,out.stat().st_size,flush=True)
if __name__=='__main__':
 files=[p for p in sorted(folder.glob('*.mesh')) if len(sys.argv)<5 or re.search(sys.argv[4],p.stem)]
 with concurrent.futures.ThreadPoolExecutor(int(os.environ.get('PROFILE_JOBS',4))) as ex:list(ex.map(build,files))
