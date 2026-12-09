import light from "./halo-front-stage.json";

function bell(x:number) {return Math.exp(-.5*x*x);}

// The sweep and the three shadow components were sampled from the front of No. 249.
// Each new pendant supplies its own lower contour in full-frame pixel coordinates.
export function paintHaloSweep(size:number, lowerEdge:Int32Array, left:number, right:number, bottom:number) {
  const frame=new Uint8ClampedArray(size*size*4);
  const radius=Math.max(.5,(right+1-left)/2), centre=left+radius;
  const [cw,decay,ex,sw,sh,sy,bw,bh,by]=light.shadowParameters;
  const [contact,soft,broad]=light.shadowRgbDeltas;
  const [base,dx,dy,xx,xy,yy]=light.baseRgbCoefficients;
  const contactX=new Float32Array(size), softX=new Float32Array(size), broadX=new Float32Array(size);
  const edge=new Float32Array(size);
  let last=lowerEdge[left] || bottom;
  for(let x=0;x<size;x++) {
    const clamped=Math.max(left,Math.min(right,x));
    if(lowerEdge[clamped]) last=lowerEdge[clamped];
    edge[x]=last;
    const t=(x+.5-centre)/radius;
    contactX[x]=bell(t/ex)*Math.exp(-(bottom-last)/(radius*decay));
    softX[x]=bell(t/sw);broadX[x]=bell(t/bw);
  }
  for(let y=0;y<size;y++) {
    const v=(y+.5-bottom)/radius;
    const softY=bell((v-sy)/sh), broadY=bell((v-by)/bh);
    const ny=(y+.5)/size-.5;
    for(let x=0;x<size;x++) {
      const nx=(x+.5)/size-.5,p=4*(y*size+x);
      const contactAmount=contactX[x]*bell((y+.5-edge[x])/(radius*cw));
      const softAmount=softX[x]*softY, broadAmount=broadX[x]*broadY;
      for(let c=0;c<3;c++)
        frame[p+c]=base[c]+nx*dx[c]+ny*dy[c]+nx*nx*xx[c]+nx*ny*xy[c]+ny*ny*yy[c]
          -contactAmount*contact[c]-softAmount*soft[c]-broadAmount*broad[c];
      frame[p+3]=255;
    }
  }
  return frame;
}
