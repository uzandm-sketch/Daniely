import {buildStepBand} from "./step-half-bands";
import {buildRoundSignatureBand} from "./round-signature-bands";
import type { Mounting } from "./orbit/model";
import { buildRing, type parseMesh } from "./demi-tour-mesh";
import {straightHalfLayout, type FancySeat} from "./fancy-half-layout";
import {fancySetting} from "./fancy-half-settings";
import shapes from "./fancy-half-facets.json";

import type {FancyHalfCut} from "./fancy-half";
const ringCentreZ = 3.3;


type Profile = {value: number; slope: number};
function blend(x: number, from: number, to: number): Profile {
  const t = (x - from) / (to - from);
  if (t <= 0) return {value: 0, slope: 0};
  if (t >= 1) return {value: 1, slope: 0};
  return {value: t * t * (3 - 2 * t), slope: 6 * t * (1 - t) / (to - from)};
}

// Move the prong pairs outward to meet the girdle of the longer cut. The
// transformation fades into the original polished shank at both shoulders.
function fitGallery(metal: Float32Array, finger: number, end: number, pitch: number, widthScale: number) {
  const extra = widthScale - 1;
  for (let i = 0; i < metal.length; i += 6) {
    const x = metal[i], y = metal[i + 1], z = metal[i + 2] - ringCentreZ;
    const radius = Math.hypot(x, z);
    const angle = Math.atan2(x, z);
    const shoulder = blend(Math.abs(angle), end + .42 * pitch, end + 1.05 * pitch);
    const height = blend(radius - finger, .48, 1.90);
    const f = 1 + extra * (1 - shoulder.value) * height.value;
    const radial = extra * (1 - shoulder.value) * height.slope;
    const angular = -extra * Math.sign(angle) * shoulder.slope * height.value / radius;
    const sn = x / radius, cs = z / radius;
    const ny = metal[i + 4] / f;
    const nx = metal[i + 3] - ny * y * (radial * sn + angular * cs);
    const nz = metal[i + 5] - ny * y * (radial * cs - angular * sn);
    const norm = Math.hypot(nx, ny, nz);
    metal[i + 1] = y * f;
    metal[i + 3] = nx / norm;
    metal[i + 4] = ny / norm;
    metal[i + 5] = nz / norm;
  }
}

const gemCache = new Map<string, Float32Array>();
function catalogueStone(seat: FancySeat) {
  const {shape,width,length,eastWest,reversed} = seat;
  const key = `${shape}/${width}/${length}/${reversed}`;
  const saved = gemCache.get(key);
  if (saved) return saved;
  const {points, faces, width:baseWidth, length:baseLength} = shapes[shape];
  const sx=width/baseWidth, sy=length/baseLength;
  const vertices: number[] = [];
  for (let i=0; i<points.length; i+=3) {
    const x=points[i]*sx/1000, y=points[i+1]*sy/1000;
    const sign = reversed ? -1 : 1;
    vertices.push((eastWest ? y : x)*sign, (eastWest ? -x : y)*sign, points[i+2]*sx/1000);
  }
  const gem = new Float32Array(6*faces.length);
  for (let k=0; k<faces.length; k+=3) {
    const a=3*faces[k], b=3*faces[k+1], c=3*faces[k+2];
    const ux=vertices[b]-vertices[a], uy=vertices[b+1]-vertices[a+1], uz=vertices[b+2]-vertices[a+2];
    const vx=vertices[c]-vertices[a], vy=vertices[c+1]-vertices[a+1], vz=vertices[c+2]-vertices[a+2];
    const nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
    const norm=Math.hypot(nx,ny,nz);
    for (let j=0; j<3; j++) {
      const p=faces[k+j]*3;
      gem.set([vertices[p],vertices[p+1],vertices[p+2],nx/norm,ny/norm,nz/norm],(k+j)*6);
    }
  }
  gemCache.set(key,gem);
  return gem;
}

export function buildFancyHalfRing(geometry: ReturnType<typeof parseMesh>,size:number,cut:FancyHalfCut,mm=3.5):Mounting {
  if (cut==="fan" || cut==="asscher") return buildStepBand(cut,size);
  if (cut==="ribbon" || cut==="constellation") return buildRoundSignatureBand(cut,size);
  const layout=straightHalfLayout(cut,size,mm);
  const gems=layout.stones.map(catalogueStone);
  const diamond=new Float32Array(gems.reduce((n,g)=>n+g.length,0));
  let offset=0;
  for (let j=0; j<gems.length; j++) {
    const seat=layout.stones[j], gem=gems[j], cs=Math.cos(seat.angle), sn=Math.sin(seat.angle);
    for (let i=0; i<gem.length; i+=6) {
      const x=gem[i], z=layout.radius+gem[i+2], nx=gem[i+3], nz=gem[i+5];
      diamond[offset++]=x*cs+z*sn;
      diamond[offset++]=gem[i+1];
      diamond[offset++]=z*cs-x*sn+ringCentreZ;
      diamond[offset++]=nx*cs+nz*sn;
      diamond[offset++]=gem[i+4];
      diamond[offset++]=nz*cs-nx*sn;
    }
  }
  if (cut==="marquise" || cut==="princess" || cut==="alternating" || cut==="pear")
    return fancySetting(diamond,gems[0],layout,size,cut);

  const {width,length}=layout.stones[0];
  const {metal,indices,bandShank}=buildRing({parts:geometry.parts,gem:new Float32Array(0)},size,width);
  const last=layout.stones.at(-1)!.angle, pitch=layout.stones[1].angle-layout.stones[0].angle;
  fitGallery(metal,size/(2*Math.PI),last,pitch,(length/width)*(cut==="emerald"?1.148:1));
  return {metal,indices,diamond,bandShank,ringEngraving:true};
}
