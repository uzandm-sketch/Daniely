import type {Mounting} from "./model";
import {unzlibSync} from "fflate";
import signature from "./engraving-mask.json";

// Dimensions in millimetres, taken from the approved round solitaire.
export const engravingWidth = 5.9;
export const engravingHeight = engravingWidth * 105 / 591;
let pixels: Uint8Array | undefined;

export function engravingMask() {
  pixels ??= unzlibSync(Uint8Array.from(atob(signature.deflate), byte => byte.charCodeAt(0)));
  return {pixels, width: signature.width, height: signature.height};
}

function sample(x: number, y: number) {
  const {width, height} = signature;
  if (x < 0 || y < 0 || x >= width - 1 || y >= height - 1) return 0;
  const data = pixels!;
  const left = Math.floor(x), top = Math.floor(y), i = top * width + left;
  const dx = x - left, dy = y - top;
  return ((1-dy)*((1-dx)*data[i]+dx*data[i+1]) +
    dy*((1-dx)*data[i+width]+dx*data[i+width+1])) / 255;
}

// Interpolate in ring coordinates so the lettering follows the internal wall
// and only the visible metal fragments participate, even in a tilted view.
export function engravedLuminance(base: number, metal: Float32Array, a: number, b: number, c: number, u: number, v: number, view: Float32Array, placement?: Mounting["engravingPlacement"]) {
  const t = 1-u-v;
  const z = t*metal[a+2]+u*metal[b+2]+v*metal[c+2];
  const scale=placement?.scale ?? 1;
  const width=engravingWidth*scale, height=engravingHeight*scale;
  if (Math.abs(z) > width/2) return base;
  const x = t*metal[a]+u*metal[b]+v*metal[c];
  if (x <= 0) return base;
  const y = t*metal[a+1]+u*metal[b+1]+v*metal[c+1]-(placement?.centerY ?? 0);
  if (Math.abs(y) >= height/2) return base;
  const nx = t*metal[a+3]+u*metal[b+3]+v*metal[c+3];
  const nz = t*metal[a+5]+u*metal[b+5]+v*metal[c+5];
  if (nx*x+nz*z >= -5) return base;

  const arc = Math.atan2(z,x)*Math.hypot(x,z);
  if (Math.abs(arc) >= width/2) return base;
  if (!pixels) engravingMask();
  const px = (arc/width+.5)*signature.width-.5;
  const py = (.5-y/height)*signature.height-.5;
  const dx = 1.8*signature.width/591, dy = 1.5*signature.height/105;
  const groove = sample(px,py);
  const bevel = sample(px-dx,py-dy)-sample(px+dx,py+dy);
  const inside = Math.min(base-40,101+.10*base+7*view[6]);
  return Math.max(0,Math.min(255,Math.round(base+(inside-base)*groove+34*bevel)));
}
