import colour from "./halo-front-lut.json";
import {paintHaloSweep} from "./halo-front-sweep";

type Pixels = {width:number; height:number; data:Uint8ClampedArray};

// A continuous stone face has the same material ID across its facet boundaries.
// Start inside the largest central area and follow its silhouette up to its prongs.
function markCentre(tags:Uint8Array, width:number, cx:number, cy:number) {
  let seed=-1, closest=Infinity;
  for (let p=0;p<tags.length;p++) {
    if (tags[p]!==3) continue;
    const dx=p%width-cx, dy=Math.floor(p/width)-cy;
    const distance=dx*dx+dy*dy;
    if (distance<closest) {closest=distance;seed=p;}
  }
  if (seed<0) return;
  const queue=new Int32Array(tags.length);
  tags[seed]=4;queue[0]=seed;
  let end=1;
  function visit(p:number) {
    if (tags[p]===3) {tags[p]=4;queue[end++]=p;}
  }
  for(let i=0;i<end;i++) {
    const p=queue[i], x=p%width;
    visit(p-width);visit(p+width);
    if (x>0) {visit(p-1);visit(p-1-width);visit(p-1+width);}
    if (x+1<width) {visit(p+1);visit(p+1-width);visit(p+1+width);}
  }
}

// The CAD plate distinguishes background, chain (92), mounting (180) and stone (255).
// Yellow gold, centre and pavé are calibrated separately against the 1 ct n° 249.
export function composeHaloFront(size:number, pixels:Pixels, materialAt:(pixel:number)=>number, left=0, top=0) {
  const {width,height,data}=pixels;
  const tags=new Uint8Array(width*height);
  const edge=new Int32Array(size);
  let minX=width, maxX=-1, minY=height, maxY=-1;
  for(let p=0;p<tags.length;p++) {
    const material=materialAt(p);
    if (!material) continue;
    tags[p]=material>228 ? 3 : 1;
    if (material<130) continue;
    const x=p%width, y=Math.floor(p/width);
    edge[left+x]=top+y+1;
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);
    minY=Math.min(minY,y);maxY=Math.max(maxY,y);
  }
  const cx=(maxX+minX)/2;
  markCentre(tags,width,cx,(minY+maxY)/2);
  const frame=paintHaloSweep(size,edge,left+minX,left+maxX,top+maxY+1);
  for(let y=0;y<height;y++) {
    for(let x=0;x<width;x++) {
      const p=y*width+x, tag=tags[p];
      if (!tag) continue;
      const src=4*p,dest=4*((top+y)*size+left+x);
      const level=Math.round(.2126*data[src]+.7152*data[src+1]+.0722*data[src+2]);
      if (tag===1) {
        const gold=colour.yellow[level];
        frame[dest]=gold[0];frame[dest+1]=gold[1];frame[dest+2]=gold[2];
      } else {
        const neutral=(tag===4?colour.center:colour.melee)[level];
        frame[dest]=frame[dest+1]=frame[dest+2]=neutral;
      }
    }
  }
  return frame;
}
