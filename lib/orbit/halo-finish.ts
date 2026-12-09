import {sampleBandCrown, type CrownFilter} from "./band-crown";
import {bandLight} from "./band-scintillation";

// Each tagged face points back to the round melee it belongs to. Shared face
// ranges exclude the centre stone and the pavé on the shoulders.
export type HaloSeat = {x:number; y:number; cosine:number; sine:number; band?:{z:number;nx:number;nz:number}};
export type CrownPixels = {data:ArrayLike<number>; width:number; height:number};

function localX(seat:HaloSeat,x:number,z:number) {
  return seat.band ? (x-seat.x)*seat.band.nz-(z-seat.band.z)*seat.band.nx : x-seat.x;
}
export function haloU(seat:HaloSeat,x:number,y:number,z=0) {
  return .5+localX(seat,x,z)*seat.cosine+(y-seat.y)*seat.sine;
}
export function haloV(seat:HaloSeat,x:number,y:number,z=0) {
  return .5+localX(seat,x,z)*seat.sine-(y-seat.y)*seat.cosine;
}

const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n));
function smooth(lo:number,hi:number,value:number) {
  const t=clamp((value-lo)/(hi-lo),0,1);
  return t*t*(3-2*t);
}

const sampledCrown = new Float32Array(4);

// Keep a broad dark studio reflection at grazing angles; towards face-up,
// blend in the photographed round cut, registered separately on each stone.
export function shadeHalo(
  data:Uint8ClampedArray, i:number, seat:HaloSeat, x:number, y:number,
  mesh:Float32Array, face:number, camera:Float32Array, crown?:CrownPixels|null, z=0, bandFilter?:CrownFilter,
) {
  const n=face*18+3, nx=mesh[n], ny=mesh[n+1], nz=mesh[n+2];
  const vx=camera[6],vy=camera[7],vz=camera[8];
  const dot=2*(nx*vx+ny*vy+nz*vz);
  const card=(nx*dot-vx)*-.42+(ny*dot-vy)*.82+(nz*dot-vz)*.39;
  // A band seat tilts around the finger. Register the same round crown in
  // each stone's own plane and let the traced facets change with the view.
  if(seat.band && crown) {
    const axis=seat.band, facing=axis.nx*vx+axis.nz*vz;
    if(facing>0 && nx*axis.nx+nz*axis.nz>.04){
      const u=haloU(seat,x,y,z), v=haloV(seat,x,y,z);
      sampleBandCrown(bandFilter ?? {low:crown, high:crown, fraction:0},u,v,sampledCrown);
      const weight=.975*smooth(.06,.76,facing)*sampledCrown[3]/255;
      const incident=(1-facing)*.36*(data[i+1]-168);
      const light=bandLight(u-.5,v-.5,axis.nx,axis.nz,vx,vy,vz,nx*dot-vx,ny*dot-vy,nz*dot-vz);
      const bright=Math.max(light,0)*(.42+.58*smooth(85,193,sampledCrown[1]));
      const shade=Math.max(-light,0)*(.29+.71*(1-smooth(153,242,sampledCrown[1])));
      for (let c=0;c<3;c++) {
        const base=clamp(sampledCrown[c]+incident,0,255);
        const value=base+bright*(255-base)-shade*(base-49-3*c);
        const tone=8*smooth(185,227,value)*(1-smooth(242,255,value))
          -12*smooth(23,82,value)*(1-smooth(141,197,value));
        data[i+c]+=(clamp(value+tone,0,255)-data[i+c])*weight;
      }
    }
    return;
  }
  let level=clamp((data[i+1]-170)*1.30+153-64*smooth(.42,.9,card),42,255);
  if(crown && vz>-.13 && nz>0) {
    const px=clamp(Math.floor(haloU(seat,x,y)*crown.width),0,crown.width-1);
    const py=clamp(Math.floor(haloV(seat,x,y)*crown.height),0,crown.height-1);
    const k=4*(py*crown.width+px), pixels=crown.data;
    const luma=.213*pixels[k]+.715*pixels[k+1]+.072*pixels[k+2];
    const bright=clamp((luma-189)*1.50+172,40,255);
    const weight=.94*smooth(-.13,.83,vz)*pixels[k+3]/255;
    level+=(bright-level)*weight;
  }
  const steel=3.2*(1-Math.abs(level-151)/151);
  data[i]=level-steel;data[i+1]=level;data[i+2]=level+steel;
}
