"""Build the bracelet's macro from its matching solitaire head and Forza 1.8 hardware."""
import numpy as np,sys,importlib.util
from pathlib import Path
def load(name):
 s=importlib.util.spec_from_file_location('src','scripts/'+name+'.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
cad=load('build-pendant-models');fit=load('paired-jewellery-fittings')
packer=load('paired-review/geometry').Geometry()
for path in Path(sys.argv[1]).glob('*.head'):
 cut=path.stem
 with path.open('rb') as h:
  a,b,c=np.fromfile(h,'<u4',3)
  raw=np.fromfile(h,'<f4',a).reshape(-1,6);f=np.fromfile(h,'<u4',b).reshape(-1,3);gem=np.fromfile(h,'<f4',c).reshape(-1,6)
 def xyz(p):return np.column_stack([p[:,0],p[:,2]-1.028,-p[:,1]])/1.42
 v=xyz(raw);g=xyz(gem)
 labels=cad.components(v,f)
 comps=[v[labels==j] for j in range(labels.max()+1)]
 # Necklace links run outward from the gallery above the two upper claws.
 ids=[j for j,q in enumerate(comps) if np.ptp(q[:,2])>1.7 or (np.ptp(q[:,0])>2.6 and np.ptp(q[:,1])>2.6)]
 keep=np.isin(labels,ids);v,f=cad.part(v,f,keep)
 print(cut,len(ids),v.min(0).round(2),v.max(0).round(2),g.min(0).round(2),g.max(0).round(2))
 # Extend the lower rail by a tenth of a millimetre for the marquise's shallow culet clearance.
 if cut=='marquise':
  v[:,2]-=.10*np.clip((-.6-v[:,2])/1.1,0,1)
 stem=path.parent/(cut+'-gallery.npz')
 gf=np.arange(len(g)).reshape(-1,3)
 np.savez(stem,mv=v,mf=f,gv=g,gf=gf,central_count=len(gf))
 target=stem.with_name('fitted-'+stem.name)
 fit.assemble(stem,target,'bracelet',cut)
 packer.shapes['bracelet/prong/'+cut+'/100']=packer.model(target)
assert len(packer.shapes)==10
packer.save(Path('public/models/bracelet-prong-studio.bin'))
