// Bake the same solitaire-metal and diamond curves as the interactive photo finisher.
// This lets each gallery and thumbnail open directly on its finished exposure.
import {mkdir} from "node:fs/promises";
import {join} from "node:path";
import sharp from "sharp";
import {products} from "../lib/catalog.ts";
import {applyMetalFinish} from "../lib/material-finish.ts";
import {gradeDiamondPhoto} from "../lib/diamond-photo.ts";
import {tennisEmeraldRoundId} from "../lib/tennis-emerald-round.ts";

const productsWithPlates=products.filter(p=>(p.necklace || p.category==="tennis") &&
  p.id!==tennisEmeraldRoundId && !(p.necklace?.style==="graduated" && p.necklace.centreCt>2));
const metals=["yellow","white","rose"], angles=["front","profile","threequarter","worn"];
const jobs=productsWithPlates.flatMap(p=>angles.flatMap((angle,i)=>metals.map((metal,g)=>({id:p.id,angle,i,metal,g}))));
sharp.cache(false);
sharp.concurrency(1);
async function finish() {
  for(let job; (job=jobs.pop());){
    const {id,angle,i,metal,g}=job;
    const path=metal==="yellow" && angle==="front" ? id+".webp" : join("gallery",id,metal+"-"+angle+".webp");
    const {data,info}=await sharp(join("public/images",path)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const {width,height}=info;
    const {data:material}=await sharp(join("public/material-masks",path)).resize(width,height,{fit:"fill"}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const {data:stone}=await sharp("public/images/diamond-masks/"+id+".png").extract({left:(i%2)*224,top:Math.floor(i/2)*224,width:224,height:224}).resize(width,height,{fit:"fill"}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    for(let k=0;k<material.length;k+=4)material[k]=Math.min(material[k],255-stone[k+g]);
    const pixels=new Uint8ClampedArray(data.buffer,data.byteOffset,data.byteLength);
    applyMetalFinish(pixels,material,g);
    gradeDiamondPhoto({data:pixels,width,height},stone,g);
    const dir=join("public/images/rivieres",id);
    await mkdir(dir,{recursive:true});
    await sharp(data,{raw:info}).removeAlpha().avif({quality:66,effort:4,chromaSubsampling:"4:4:4"}).toFile(join(dir,metal+"-"+angle+".avif"));
  }
}
await Promise.all(Array.from({length:4},finish));
console.log("Finished photographic variants for",productsWithPlates.length,"rivières.");
