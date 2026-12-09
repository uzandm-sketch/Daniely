// Retain native dimensions and verify each delivery encoding against the
// finished studio photograph, checking the setting separately from the backdrop.
import sharp from "sharp";
import {readFile,writeFile,readdir} from "node:fs/promises";
import {join} from "node:path";
const root="dist/client/images/ring-studio-v1";
const files=(await readdir(root,{recursive:true,withFileTypes:true}))
  .filter(e=>e.isFile() && /-(front|profile|threequarter)\.webp$/.test(e.name))
  .map(e=>join(e.parentPath,e.name));
sharp.cache(false);
sharp.concurrency(1);
let cursor=0, saved=0;

function faithful(a,b,w,h) {
  let frame=0, count=0, centre=0, sampled=0, outliers=0;
  for (let y=1;y<h;y+=3) for (let x=1;x<w;x+=3) {
    const k=3*(y*w+x);
    const error=(a[k]-b[k])**2 + (a[k+1]-b[k+1])**2 + (a[k+2]-b[k+2])**2;
    frame+=error;count++;
    if (x>=w*.24 && x<=w*.76 && y>=h*.20 && y<=h*.80) {
      centre+=error;sampled++;
      if (error>3*24**2) outliers++;
    }
  }
  return frame/(count*3)<=8.2 && centre/(sampled*3)<=16 && outliers/sampled<=.003;
}

async function encode() {
  while (cursor<files.length) {
    const path=files[cursor++], original=await readFile(path);
    const {data,info}=await sharp(original).removeAlpha().toColourspace("srgb").raw().toBuffer({resolveWithObject:true});
    for (const quality of [46,54,64,74]) {
      const next=await sharp(data,{raw:info}).webp({quality,effort:5,smartSubsample:true}).toBuffer();
      if (next.length+512>original.length) break;
      const decoded=await sharp(next).removeAlpha().toColourspace("srgb").raw().toBuffer();
      if (!faithful(data,decoded,info.width,info.height)) continue;
      await writeFile(path,next);
      saved+=original.length-next.length;
      break;
    }
  }
}
await Promise.all(Array.from({length:6},encode));
console.log("Verified native-resolution ring exposures, saving",saved,"bytes.");
