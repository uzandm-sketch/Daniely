# Merge new bezel archive and existing halo archive losslessly.
import gzip,json,struct,sys
from pathlib import Path
def load(path):
 b=gzip.decompress(path.read_bytes());n=struct.unpack_from('<I',b)[0];return json.loads(b[4:4+n]),b[4+n:]
root=Path('public/models');dst=root/'paired-jewellery-v1.bin'
out=dict(q=250,top=[],geo=[],models={});data=bytearray()
for source,style in [(dst,'halo'),(Path(sys.argv[1]),'bezel')]:
 meta,b=load(source);assert meta['q']==250
 ts={};gs={}
 def cp(o,n):
  pos=len(data);data.extend(b[o:o+n]);return pos
 for key,piece in meta['models'].items():
  if key.split('/')[1]!=style:continue
  for item in piece['m']+piece['g']:
   idx=item[0]
   if idx not in gs:
    tid,offset,num,*extras=meta['geo'][idx]
    if tid not in ts:
     start,count,size=meta['top'][tid];ts[tid]=len(out['top'])
     out['top'].append([cp(start,count*3*size),count,size])
    normal=extras[0] if extras else -1
    gs[idx]=len(out['geo'])
    out['geo'].append([ts[tid],cp(offset,num*6),num,cp(normal,num*3) if normal>=0 else -1])
   item[0]=gs[idx]
  out['models'][key]=piece
assert len(out['models'])==200
head=json.dumps(out,separators=(',',':')).encode()
dst.write_bytes(gzip.compress(struct.pack('<I',len(head))+head+data,compresslevel=7,mtime=0))
