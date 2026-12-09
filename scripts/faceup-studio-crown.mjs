import sharp from "sharp";
import {gradeDiamondPhoto} from "../lib/diamond-photo.ts";
import {matchWornDiamond} from "./worn-finish.mjs";

// Register the approved crown inside the photographed stone, excluding the claws.
export async function finishFaceupCrown(pixels, mask, width, height, cut, tone) {
  let left=width, top=height, right=-1, bottom=-1;
  for (let i=0;i<mask.length;i++) {
    if (mask[i]<128) continue;
    const x=i%width, y=Math.floor(i/width);
    left=Math.min(left,x); right=Math.max(right,x);
    top=Math.min(top,y); bottom=Math.max(bottom,y);
  }
  if (right<=left || bottom<=top) throw Error("Empty face-up stone mask for "+cut);
  const w=right-left+1, h=bottom-top+1;
  const crop=await sharp("scripts/assets/worn-crowns/"+cut+".webp")
    .resize(w,h,{fit:"fill"}).ensureAlpha().raw().toBuffer();
  const stone=new Uint8ClampedArray(crop);
  const coverage=new Uint8Array(w*h), labels=new Uint8ClampedArray(w*h*4);
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const i=y*w+x, src=(top+y)*width+left+x;
    coverage[i]=mask[src]; labels[4*i+1]=mask[src];
    for (let c=0;c<3;c++) stone[4*i+c]=.985*stone[4*i+c]+.015*pixels[4*src+c];
  }
  gradeDiamondPhoto({width:w,height:h,data:stone},labels,1);
  matchWornDiamond(stone,Int8Array.from(coverage,a=>a>127?0:-1),coverage,1,tone);
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const i=y*w+x, dest=4*((top+y)*width+left+x);
    for (let c=0;c<3;c++) pixels[dest+c]+=(stone[4*i+c]-pixels[dest+c])*coverage[i]/255;
  }
}
