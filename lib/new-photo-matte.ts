// A first display of a newly added photograph can precede the prepared matte.
// Estimate the masks at thumbnail resolution, using matching studio exposures
// or a metal matte supplied with the photograph. Prepared masks take precedence.
export function newPhotoMatte(photo: ImageData, metal: Float32Array) {
  const {data, width:w, height:h} = photo;
  const output = new ImageData(w,h), distance = new Float32Array(w*h);
  const level = new Uint8Array(w*h);
  for (let p=0;p<level.length;p++) {
    const i=p*4;
    level[p] = .2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
    distance[p] = metal[p]>.3 ? 0 : 500;
    if (p%w) distance[p] = Math.min(distance[p],distance[p-1]+1);
    if (p>=w) distance[p] = Math.min(distance[p],distance[p-w]+1);
  }
  for (let p=level.length-1;p>=0;p--) {
    const x=p%w, y=Math.floor(p/w), i=p*4;
    if (x+1<w) distance[p]=Math.min(distance[p],distance[p+1]+1);
    if (y+1<h) distance[p]=Math.min(distance[p],distance[p+w]+1);
    let min=level[p], max=min;
    for (let dy=-2;dy<=2;dy++) for (let dx=-2;dx<=2;dx++) {
      if (x+dx<0||x+dx>=w||y+dy<0||y+dy>=h) continue;
      const l=level[p+dy*w+dx]; min=Math.min(min,l); max=Math.max(max,l);
    }
    const chroma=Math.max(data[i],data[i+1],data[i+2])-Math.min(data[i],data[i+1],data[i+2]);
    const facet=Math.max(0, Math.min(1,(38-chroma)/22,(max-min-9)/27,(37-distance[p])/12));
    output.data[i]=255*metal[p];
    output.data[i+1]=(1-metal[p])*facet*data[i+3];
    output.data[i+3]=255;
  }
  return output;
}
