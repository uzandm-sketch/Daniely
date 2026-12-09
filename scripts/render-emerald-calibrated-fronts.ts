// Run with node --import tsx scripts/render-emerald-calibrated-fronts.ts.
import {mkdir, readFile} from "node:fs/promises";
import sharp from "sharp";
import {applyMetalFinish} from "../lib/material-finish";
import {readMounting} from "../lib/orbit/model";

const studio = "public/images/gallery/emerald-plain";
const reference = studio + "/studio-hd-v1/100/";
const {data, info} = await sharp(reference + "yellow-front.webp").ensureAlpha().raw().toBuffer({resolveWithObject:true});
const white = await sharp(reference + "white-front.webp").ensureAlpha().raw().toBuffer();
if (info.width !== 1254 || info.height !== 1254) throw new Error("Re-measure the emerald studio reference");
const clamp = (n:number) => Math.max(0, Math.min(1, n));
const finish = new Uint8ClampedArray(data.length);
for (let i=0; i<data.length; i+=4) {
  const warm = data[i] - data[i+2];
  finish[i] = 255 * clamp((warm - (white[i]-white[i+2]) - 7)/17) * clamp((warm-7)/20);
}
const master = new Uint8ClampedArray(data);
applyMetalFinish(master, finish, 0);

function span(mesh:Float32Array, axis:number) {
  let lo=Infinity, hi=-Infinity;
  for (let i=axis; i<mesh.length; i+=6) {
    lo=Math.min(lo,mesh[i]);
    hi=Math.max(hi,mesh[i]);
  }
  return hi-lo;
}

// The 1254 px photograph has a 1108 px shank, a 392 × 531 px girdle
// and a 100 px wide band. Map the girdle and claws together. Beyond the
// girdle, extend the shoulders horizontally at their photographed thickness.
const cx=628, cy=637.5;
const smooth = (x:number) => {const t=clamp(x); return t*t*(3-2*t);};
async function mounting(weight:number) {
  const bytes = await readFile("public/models/solitaires-v1/emerald/" + weight + ".bin");
  return readMounting(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
}

// The approved 1 ct cover has its own framing and finish. Change only the
// horizontal girdle span. The 720 px shank and the stone's long axis set the scale.
async function renderOneCarat() {
  const {data: photo, info: size} = await sharp(studio+"/face-7x5/yellow-front.webp").removeAlpha().raw().toBuffer({resolveWithObject:true});
  if (size.width !== 810 || size.height !== 810) throw new Error("Re-measure the 1 ct cover");
  const model = await mounting(100);
  const halfWidth = 360 * span(model.diamond,0) / span(model.metal,0);
  const originalHalfWidth = 94;
  const center = 404.5;
  const result = Buffer.from(photo);
  for (let y=200; y<=610; y++) {
    const fadeY = 1-smooth((Math.abs(y-center)-150)/54);
    for (let x=185; x<=624; x++) {
      const dx=x-center, ax=Math.abs(dx);
      const fadeX=1-smooth((ax-halfWidth)/(219-halfWidth));
      const sx=x+Math.sign(dx)*(originalHalfWidth-halfWidth)*Math.min(1,ax/halfWidth)*fadeX*fadeY;
      const ix=Math.floor(sx), t=sx-ix;
      const src=(y*size.width+ix)*3, dst=(y*size.width+x)*3;
      for (let c=0;c<3;c++) result[dst+c]=Math.round(photo[src+c]*(1-t)+photo[src+3+c]*t);
    }
  }
  const dir=studio+"/face-calibree-v1/100";
  await mkdir(dir,{recursive:true});
  // The approved ivory plate contains only the background and contact shadow.
  const backdrop = "scripts/assets/emerald-1ct-ivory-backdrop.webp";
  await sharp(result,{raw:size}).composite([{input:backdrop}])
    .webp({lossless:true}).toFile(dir+"/yellow-front.webp");
}
await renderOneCarat();
for (const weight of [150,200,300,400]) {
  const model = await mounting(weight);
  const pxPerMm = 1108 / span(model.metal,0);
  const halfWidth = span(model.diamond,0) * pxPerMm / 2;
  const halfLength = span(model.diamond,1) * pxPerMm / 2;
  const output = Buffer.from(master);
  for (let y=0; y<info.height; y++) {
    const dy=y-cy, ay=Math.abs(dy);
    for (let x=0; x<info.width; x++) {
      const dx=x-cx, ax=Math.abs(dx);
      if (ax>=470 || ay>=470) continue;
      const surrounding = 1-smooth((ax-halfWidth)/(470-halfWidth));
      const sx = x + Math.sign(dx)*(196-halfWidth)*Math.min(1,ax/halfWidth)*surrounding;
      const outsideStone = smooth((ax-halfWidth+0.5)/2);
      const shoulder = outsideStone * (1-smooth((ay-57)/50));
      const vertical = (1-shoulder)*surrounding*(1-smooth((ay-halfLength-12)/(458-halfLength)));
      const sy = y + dy*(265.5/halfLength-1)*vertical;
      const ix=Math.floor(sx), iy=Math.floor(sy), fx=sx-ix, fy=sy-iy;
      const upper=4*(iy*info.width+ix), lower=upper+4*info.width, dest=4*(y*info.width+x);
      for (let c=0;c<3;c++) {
        const top=master[upper+c]*(1-fx)+master[upper+4+c]*fx;
        const bottom=master[lower+c]*(1-fx)+master[lower+4+c]*fx;
        output[dest+c]=Math.round(top*(1-fy)+bottom*fy);
      }
    }
  }
  const dir = studio + "/face-calibree-v1/" + weight;
  await mkdir(dir,{recursive:true});
  await sharp(output,{raw:info}).removeAlpha().webp({quality:94,smartSubsample:true}).toFile(dir+"/yellow-front.webp");
}
