// Rebuild the photographed 259 range from its own calibrated CAD mounting.
// Run at the site root with node --import tsx scripts/render-oval-halo-gallery.mjs.
import {composeHaloFront} from "../lib/halo-front-light.ts";
import {execFileSync} from "node:child_process";
import {mkdir, mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import sharp from "sharp";
import {haloStudioFrame, haloStudioViews, measureHaloHead} from "../lib/halo-studio-framing.ts";
import {applyMetalFinish} from "../lib/material-finish.ts";
import {cameraBasis, readMounting, setCrownPhoto} from "../lib/orbit/model.ts";
import {createSoftware} from "../lib/orbit/software.ts";
import {studioPolish} from "../lib/orbit/studio-polish.ts";

const [styleFilter, weightFilter] = process.argv.slice(2);
const yellowFrontsOnly=Boolean(process.env.DANIELY_YELLOW_FRONTS_ONLY);
const photos = process.env.DANIELY_OVAL_GALLERY || "public/images/pendant-oval-halo";
const models = "public/models/pendant-oval-halo";
const meta = JSON.parse(await readFile("lib/oval-halo-geometry.json"));
const golds = ["yellow", "white", "rose"];
const palette = JSON.parse(await readFile("lib/princess-gold.json"));
const grey = Uint8Array.from({length:768}, (_, i) => Math.floor(i / 3));
const size = 1200;
const temp = await mkdtemp(join(tmpdir(), "oval-halo-heads-"));
sharp.concurrency(1);

async function readImage(file) {
  const {data, info} = await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {data:new Uint8ClampedArray(data), width:info.width, height:info.height};
}
const [room, crown] = await Promise.all([
  readImage("public/images/orbit-studio.webp"), readImage("public/images/pendant-oval/couronne-e.webp"),
]);
let raster;
const ctx = {
  canvas:{width:size, height:size},
  createImageData:(w,h) => ({data:new Uint8ClampedArray(w * h * 4)}),
  putImageData:im => {raster=im.data;},
};
const engine = createSoftware(ctx, room, grey, undefined, studioPolish);
const raw = {width:size, height:size, channels:4};

function finishes() {
  const stone = engine.stoneMask();
  const mask = new Uint8ClampedArray(raster.length);
  for(let p=0, i=0; p<stone.length; p++, i+=4) mask[i] = raster[i+3] - stone[p];
  return golds.map((metal, index) => {
    const data = new Uint8ClampedArray(raster);
    for(let p=0, i=0; p<stone.length; p++, i+=4) {
      if(mask[i]) data.set(palette[metal][data[i]], i);
    }
    applyMetalFinish(data, mask, index);
    return data;
  });
}

try {
  for(const [style, weights] of Object.entries(meta)) {
    if(styleFilter && style!==styleFilter) continue;
    for(const [weight, geometry] of Object.entries(weights)) {
      if(weightFilter && weight!==weightFilter) continue;
      const folder = join(photos, style, weight);
      await mkdir(folder, {recursive:true});
      const bin = await readFile(join(models, style, weight+".bin"));
      const model = readMounting(bin.buffer.slice(bin.byteOffset, bin.byteOffset+bin.byteLength));
      setCrownPhoto(model, crown, 510, "xz", .76);
      engine.setModel(model);
      const head = measureHaloHead(model, geometry.chainStartVertex);
      for(const angle of (yellowFrontsOnly ? ["front"] : ["front","threequarter","profile"])) {
        const {yaw,pitch} = haloStudioViews[angle];
        const view = cameraBasis(yaw,pitch);
        const frame = haloStudioFrame(head,view);
        engine.draw(view,0,false,frame);
        const images = finishes();
        if (angle==="front") {
          const complete=images[0];
          const stone=engine.stoneMask();
          const all=model.indices;
          model.indices=all.subarray(0,geometry.chainStartIndex);
          try {engine.draw(view,0,false,frame);} finally {model.indices=all;}
          const head=raster;
          const tag=p=>{
            if (!complete[4*p+3]) return 0;
            if (stone[p]) return 255;
            return head[4*p+3] ? 180 : 92;
          };
          images[0]=composeHaloFront(size,{width:size,height:size,data:images[0]},tag);
        }
        await Promise.all((yellowFrontsOnly ? images.slice(0,1) : images).map((data,i) => sharp(data,{raw}).resize(800,800)
          .flatten({background:{r:246,g:242,b:235}}).avif({quality:77,effort:3,chromaSubsampling:"4:4:4"})
          .toFile(join(folder,golds[i]+"-"+angle+".avif"))));
        if(angle==="front" && !yellowFrontsOnly) {
          // The previous front pass left the head-only raster ready for the hand composition.
          const headImages=finishes();
          const heads = join(temp,style+"-"+weight);
          await mkdir(heads);
          await Promise.all(headImages.map((data,i)=>sharp(data,{raw}).png().toFile(join(heads,golds[i]+".png"))));
          await writeFile(join(heads,"placement.json"),JSON.stringify({
            center:[size*(.5+frame.x),size*(.5+frame.y)],
            pixelsPerMm:size*frame.scale/34*1.42, contactsMm:geometry.contactsMm
          }));
          execFileSync("python3",["scripts/compose-oval-halo-worn.py",heads,folder],{stdio:"inherit"});
        }
      }
      console.log(style,weight);
    }
  }
} finally {
  engine.dispose();
  await rm(temp,{recursive:true,force:true});
}
