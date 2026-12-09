// The photographed pear is traced in the 1250 px studio master. The 6.5 mm
// round's girdle spans 97 px on its 320 px face-up mask at the same card width.
export function fitOneCaratPear(photo, dimensions, roundDiameterMm) {
  const {width, height, data} = photo;
  const pxPerMm = width * (97 / 320) / roundDiameterMm;
  const scaleX = dimensions.widthMm * pxPerMm / (348 * width / 1250);
  const scaleY = dimensions.lengthMm * pxPerMm / (556 * height / 1250);
  const result = new Uint8ClampedArray(data);
  const gridX = width / 1250, gridY = height / 1250;
  const anchorX = 625, anchorY = 611;
  const claws = [[484,817], [766,817], [624,318]];

  // Keep the full shank and background fixed. Inside the mounted head use the
  // CAD scale, easing out along the shoulders and into the contact shadow.
  function fade(distance, inside, outside) {
    const t = Math.max(0, Math.min(1, (outside-distance)/(outside-inside)));
    return t*t*(3-2*t);
  }
  for (let y=Math.floor((anchorY-425)*gridY); y<Math.ceil((anchorY+425)*gridY); y++) {
    const dy=(y+.5)/gridY-anchorY;
    for (let x=Math.floor((anchorX-335)*gridX); x<Math.ceil((anchorX+335)*gridX); x++) {
      const dx=(x+.5)/gridX-anchorX;
      const weight=fade(Math.abs(dx),164,335)*fade(Math.abs(dy),310,425);
      let sx=anchorX+dx+dx*(1/scaleX-1)*weight;
      let sy=anchorY+dy+dy*(1/scaleY-1)*weight;
      for (const [cx,cy] of claws) {
        const tx=dx-(cx-anchorX)*scaleX, ty=dy-(cy-anchorY)*scaleY;
        const tip=fade(Math.hypot(tx,ty),27,56);
        // Translate each claw with its seat at its original metal gauge.
        sx+=(cx+tx-sx)*tip;
        sy+=(cy+ty-sy)*tip;
      }
      sx=sx*gridX-.5; sy=sy*gridY-.5;
      const ix=Math.floor(sx), iy=Math.floor(sy), fx=sx-ix, fy=sy-iy;
      const a=4*(iy*width+ix), b=a+width*4, dest=4*(y*width+x);
      for(let c=0;c<3;c++) result[dest+c]=
        (data[a+c]*(1-fx)+data[a+4+c]*fx)*(1-fy) +
        (data[b+c]*(1-fx)+data[b+4+c]*fx)*fy;
    }
  }
  return {...photo,data:result};
}
