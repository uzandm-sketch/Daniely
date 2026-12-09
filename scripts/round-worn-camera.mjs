// Reproduce the gallery's calibrated hand exposure for the local CAD overlays.
import {mkdir} from "node:fs/promises";
import {dirname, join} from "node:path";
import sharp from "sharp";
import {applyMetalFinish} from "../lib/material-finish.ts";
import {gradeDiamondPhoto} from "../lib/diamond-photo.ts";

const [input, output] = process.argv.slice(2);
for (const weight of [100,150,200,300,400]) for (const [index, gold] of ["yellow","white","rose"].entries()) {
  const selected = weight === 100 && gold === "yellow";
  const path = selected ? "images/gallery/round-plain/porte-calibre-v1/100/yellow-worn.webp"
    : `images/9434/${weight}/studio/${gold}-worn.webp`;
  const {data,info} = await sharp(join(input,path)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const plate = new Uint8ClampedArray(data);
  if (!selected) {
    const readMask = key => sharp(join(input,key)).resize(info.width,info.height,{kernel:"linear"})
      .toColourspace("srgb").ensureAlpha().raw().toBuffer();
    const [materials,diamond] = await Promise.all([
      readMask(path.replace("images/","material-masks/")),
      readMask(path.replace("images/","images/diamond-studio/").replace(".webp",".png")),
    ]);
    for (let i=0;i<materials.length;i+=4) materials[i] = Math.min(materials[i],255-diamond[i]);
    applyMetalFinish(plate,materials,index);
    gradeDiamondPhoto({width:info.width,height:info.height,data:plate},diamond,0);
  }
  const destination = join(output,path+".png");
  await mkdir(dirname(destination),{recursive:true});
  await sharp(plate,{raw:info}).png().toFile(destination);
}
