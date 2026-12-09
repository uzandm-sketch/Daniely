// Publish square studio plates from the same camera, CAD, crowns and palette as the viewer.
// Run with node --import tsx scripts/render-demi-tour-studio.mjs.
import {mkdir,readFile} from "node:fs/promises";
import sharp from "sharp";
import {buildRing,parseMesh} from "../lib/demi-tour-mesh.ts";
import {demiTourAngles,demiTourFrame,demiTourShadow,demiTourPaper,demiTourCrown} from "../lib/demi-tour-studio.ts";
import {halfBandTone} from "../lib/half-band.ts";
import {cameraBasis} from "../lib/orbit/model.ts";
import {createSoftware} from "../lib/orbit/software.ts";
import {bandGold as palettes} from "../lib/orbit/demi-tour-polish.ts";

const dir="public/images/demi-tour";
const delivery=760,width=1080;
const raw=await readFile("public/models/demi-tour/atelier.bin");
const geometry=parseMesh(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
const readPhoto=async(path)=>{
 const {data,info}=await sharp(path).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 return {data,width:info.width,height:info.height};
};
const [room,crown,paper]=await Promise.all([
 readPhoto("public/images/orbit-studio.webp"),readPhoto("public"+demiTourCrown),
 sharp("public"+demiTourPaper).resize(width,width).removeAlpha().raw().toBuffer()
]);
geometry.crown=crown;
const neutral=Uint8Array.from({length:256*3},(_,i)=>Math.floor(i/3));
let raster;
const ctx={canvas:{width,height:width},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:im=>{raster=im.data;}};
const engine=createSoftware(ctx,room,neutral,undefined,undefined,halfBandTone);
await mkdir(dir+"/t56",{recursive:true});
for(const [size,mm] of [["56",3.6],["56",4.3],["50",4.3],["64",4.3]]){
 engine.setModel(buildRing(geometry,Number(size),mm));
 const views=size==="56"?["top","profile","threequarter","front",...(mm===3.6?["detail"]:[])]:["threequarter"];
 for(const view of views){
  engine.draw(cameraBasis(...demiTourAngles[view]),0,false,demiTourFrame(view,size,mm));
  const mask=engine.stoneMask();
  const shadow=demiTourShadow(view,size,mm);
  const base=Buffer.from(paper);
  for(let y=0;y<width;y++)for(let x=0;x<width;x++){
   const d=Math.hypot((x/width-shadow.x)/shadow.rx,(y/width-shadow.y)/shadow.ry);
   if(d>=1)continue;
   const fade=d<.46?1-.52*d/.46:.48*(1-d)/.54;
   const a=shadow.opacity*fade,k=3*(y*width+x);
   for(let c=0;c<3;c++)base[k+c]=Math.round(base[k+c]*(1-a)+[92,69,51][c]*a);
  }
  for(const metal of (size==="56"?["yellow","white","rose"]:["white"])){
   const rgb=Buffer.from(base),palette=palettes[metal];
   for(let p=0;p<mask.length;p++){
    const i=4*p;if(!raster[i+3])continue;
    const color=mask[p]?raster.subarray(i,i+3):palette[raster[i]];
    rgb.set(color,3*p);
   }
   const path=size==="56"?"t56/"+(view==="threequarter"?"studio":view)+"-"+Math.round(mm*10)+"-"+metal+".webp":"p-"+size+"-43-trois-quarts.webp";
   await sharp(rgb,{raw:{width,height:width,channels:3}}).resize(delivery,delivery).webp({quality:82,effort:6,smartSubsample:true}).toFile(dir+"/"+path);
  }
 }
 console.log(size,mm,views.join(","));
}
engine.dispose();
