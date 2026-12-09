// SettingBuilder.gem emits eight sectors with eight triangles in each sector.
const facesPerBrilliant = 64;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const unit = vector => vector.map(value => value / Math.hypot(...vector));
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const lightness = (pixels, k) => .213*pixels[k] + .715*pixels[k+1] + .072*pixels[k+2];

function stoneSeat(mesh, face) {
  const start = face*18;
  const table = Array.from(mesh.subarray(start, start+3));
  const edge = table.map((value, i) => mesh[start+6+i]-value);
  const next = table.map((value, i) => mesh[start+12+i]-value);
  const diameter = Math.hypot(...edge)/.277;
  const u = unit(edge), normal = unit(cross(edge, next)), v = cross(normal, u);
  const centre = table.map((value, i) => value-.155*diameter*normal[i]);
  const phase = centre[0]*1.91 + centre[1]*1.47 + centre[2]*.39;
  const angle = phase + Math.sin(phase*1.61)*.72;
  return {centre, u, v, diameter, cos:Math.cos(angle), sin:Math.sin(angle), histogram:new Uint32Array(256), count:0};
}

function crownLevel(seat, x, y, z, texture, baseLevel) {
  const dx=x-seat.centre[0], dy=y-seat.centre[1], dz=z-seat.centre[2];
  const a=(dx*seat.u[0]+dy*seat.u[1]+dz*seat.u[2])/seat.diameter;
  const b=(dx*seat.v[0]+dy*seat.v[1]+dz*seat.v[2])/seat.diameter;
  const tx=clamp(.5+seat.cos*a+seat.sin*b,0,.99999), ty=clamp(.5+seat.sin*a-seat.cos*b,0,.99999);
  const k=4*(Math.floor(ty*texture.height)*texture.width + Math.floor(tx*texture.width));
  return Math.round(clamp(baseLevel+(lightness(texture.data,k)-baseLevel)*(texture.data[k+3]/255),0,255));
}

function centrePalette(bins, count) {
  let seen=0;
  return bins.filter(bin=>bin.count).map(bin=>{
    const rank=(seen+bin.count/2)/count;
    seen+=bin.count;
    return {rank, rgb:bin.sum.map(total=>total/bin.count)};
  });
}

// Each separate brilliant receives the same centre-stone colours at the same
// percentiles while retaining its own round facets and orientation.
function stonePalette(seat, palette) {
  const lookup=new Uint8ClampedArray(256*3);
  let seen=0, index=0;
  for(let level=0;level<256;level++) {
    const rank=(seen+seat.histogram[level]/2)/Math.max(1,seat.count);
    while(index+1<palette.length-1 && palette[index+1].rank<rank) index++;
    const low=palette[index], high=palette[Math.min(index+1,palette.length-1)];
    const mix=clamp((rank-low.rank)/(high.rank-low.rank||1),0,1);
    for(let c=0;c<3;c++) lookup[3*level+c]=low.rgb[c]+mix*(high.rgb[c]-low.rgb[c]);
    seen+=seat.histogram[level];
  }
  return lookup;
}

export function matchMeleeColour({rgba, material, depth, model, centreFaces, camera, width, crown, catalogue, calibrated=false}) {
  const seats=[];
  for(let face=centreFaces;face<model.diamond.length/18;face+=facesPerBrilliant) seats.push(stoneSeat(model.diamond,face));
  if(!seats.length) return;

  const levels=new Uint8Array(material.length);
  const bins=Array.from({length:256},()=>({count:0, sum:[0,0,0]}));
  const basis=camera.b, stride=1/(camera.k*width);
  let centreCount=0;
  for(let i=0;i<material.length;i++) {
    const face=material[i];
    if(face<0) continue;
    const k=i*4, level=lightness(rgba,k);
    if(face<centreFaces) {
      const contrast=!calibrated && catalogue ? (level-177)*.31+3 : 0;
      for(let c=0;c<3;c++) {
        const value=clamp(rgba[k+c]+contrast,0,255);
        rgba[k+c]=calibrated ? value : value+.13*(255-value);
      }
      const bin=bins[Math.round(lightness(rgba,k))];
      bin.count++;
      for(let c=0;c<3;c++) bin.sum[c]+=rgba[k+c];
      centreCount++;
      continue;
    }
    const seat=seats[Math.floor((face-centreFaces)/facesPerBrilliant)];
    const u=(i%width+.5-width*camera.x)*stride;
    const v=(width*camera.y-Math.floor(i/width)-.5)*stride;
    const d=depth[i];
    const value=crownLevel(seat,u*basis[0]+v*basis[3]+d*basis[6],u*basis[1]+v*basis[4]+d*basis[7],u*basis[2]+v*basis[5]+d*basis[8],crown,level);
    levels[i]=value;
    seat.histogram[value]++;
    seat.count++;
  }
  if(!centreCount) return;
  const reference=centrePalette(bins,centreCount);
  const palettes=seats.map(seat=>stonePalette(seat,reference));
  for(let i=0;i<material.length;i++) {
    if(material[i]<centreFaces) continue;
    const palette=palettes[Math.floor((material[i]-centreFaces)/facesPerBrilliant)];
    const sample=3*levels[i];
    for(let c=0;c<3;c++) rgba[4*i+c]=palette[sample+c];
  }
}
