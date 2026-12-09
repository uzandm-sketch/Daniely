// Studio lighting: restore the solitaire's polished round crown, filling
// occluded areas from its corresponding facet in another octant.
import {mkdir} from "node:fs/promises";
import sharp from "sharp";
import {crownTexture} from "./ring-crown-source.mjs";
const folder="public/images/demi-tour/crowns";
await mkdir(folder,{recursive:true});
const source=await crownTexture("round"),size=256,mid=size/2;
const pixels=await sharp(source.data,{raw:{...source.info,channels:4}}).resize(size,size,{fit:"fill"}).raw().toBuffer();
const out=Buffer.from(pixels);
for(let y=0;y<size;y++)for(let x=0;x<size;x++){
 const dx=x+.5-mid,dy=y+.5-mid,k=(y*size+x)*4;
 if(Math.hypot(dx,dy)>mid+.5){out[k+3]=0;continue;}
 let best=k,confidence=pixels[k+3];
 if(confidence<245)for(const eighths of [4,2,6,1,7,3,5]){
  const angle=eighths*Math.PI/4,c=Math.cos(angle),s=Math.sin(angle);
  const col=Math.max(0,Math.min(size-1,Math.floor(mid+c*dx-s*dy)));
  const row=Math.max(0,Math.min(size-1,Math.floor(mid+s*dx+c*dy)));
  const j=4*(row*size+col);
  if(pixels[j+3]>confidence){best=j;confidence=pixels[j+3];}
  if(confidence>=245)break;
 }
 const weight=pixels[k+3]/255;
 for(let ch=0;ch<3;ch++)out[k+ch]=Math.round(pixels[k+ch]*weight+pixels[best+ch]*(1-weight));
 const level=.213*out[k]+.715*out[k+1]+.072*out[k+2];
 const correction=(level-202)*(level < 202 ? .075 : .055);
 for(let ch=0;ch<3;ch++)out[k+ch]=Math.round(Math.max(0,Math.min(255,out[k+ch]+correction)));
 out[k+3]=confidence;
}
await sharp(out,{raw:{width:size,height:size,channels:4}}).webp({lossless:true}).toFile(folder+"/studio.webp");
