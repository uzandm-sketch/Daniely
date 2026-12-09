// Reuse the studio-v4 photographs, their workshop masks and the storefront's gold finish.
import {mkdir} from "node:fs/promises";
import sharp from "sharp";
import {applyMetalFinish} from "../lib/material-finish.ts";
import {finishFaceupCrown} from "./faceup-studio-crown.mjs";
import {loadWornFinish} from "./worn-finish.mjs";

const {tone}=await loadWornFinish();
for (const weight of [100,150,200,300,400]) {
  const output="public/images/solitaire-studio/oval-plain/"+weight;
  await mkdir(output,{recursive:true});
  for (const [index,gold] of ["yellow","white","rose"].entries()) {
    const file=`gallery/oval-plain/studio-v4/${weight}-${gold}-front${weight===300?"-v2":""}`;
    const {data,info}=await sharp("public/images/"+file+".webp").ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const pixels=new Uint8ClampedArray(data);
    const resize={width:info.width,height:info.height};
    const mask=await sharp("public/images/diamond-studio/"+file+".png").resize(resize).greyscale().raw().toBuffer();
    const materials=await sharp("public/material-masks/"+file+".webp").resize(resize).ensureAlpha().raw().toBuffer();
    for (let i=0;i<mask.length;i++) materials[4*i]=Math.min(materials[4*i],255-mask[i]);
    applyMetalFinish(pixels,materials,index);
    await finishFaceupCrown(pixels,mask,info.width,info.height,"oval",tone);
    await sharp(pixels,{raw:info}).removeAlpha().webp({quality:92,smartSubsample:true}).toFile(output+"/"+gold+"-front.webp");
  }
}
