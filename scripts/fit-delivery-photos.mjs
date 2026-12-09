// Keep the camera, full pixel dimensions and catalogue masters intact. Only encode
// alternate gallery delivery copies when the hosted archive would exceed its limit.
import {readdir, readFile, stat, writeFile} from "node:fs/promises";
import {availableParallelism} from "node:os";
import {join} from "node:path";
import sharp from "sharp";

const client = "dist/client";
const MiB = 1024 ** 2;
const archiveBytes = bytes => 512 + Math.ceil(bytes / 512) * 512;
const target = 246 * MiB;
const entries = await readdir(client, {recursive:true, withFileTypes:true});
const files = entries.filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name));
const sizes = new Map();
let size = entries.filter(entry => entry.isDirectory()).length * 512;
for (const file of files) {
  const length = (await stat(file)).size;
  sizes.set(file, length);
  size += archiveBytes(length);
}
if (size <= target) {
  console.log("Gallery fits the publication archive.");
  process.exit(0);
}

// Prefer the photographic backgrounds. Keep every front, the earrings,
// small engraving details and all 360° meshes at their approved encoding.
function priority(file) {
  if (file.includes("/images/trilogies/") && file.endsWith(".webp")) return 0.5;
  if (file.includes("/bracelets-forza-18/") && file.endsWith("/worn.webp")) return 1;
  if (file.includes("/ring-studio-v1/") && file.endsWith("-worn.webp")) return 2;
  if (file.includes("/ring-studio-v1/") && file.endsWith("-profile.webp")) return 3;
  if (file.includes("/ring-studio-v1/") && file.endsWith("-threequarter.webp")) return 4;
  if (/\/pendant-[a-z]+\/\d+\/\w+-worn-burgundy\.webp$/.test(file)) return 5;
  if (file.includes("/bracelets-forza-18/") && /\/(full|macro)-\d+\.webp$/.test(file)) return 6;
  if (/\/pendant-[a-z]+\/\d+\/\w+-(profile|threequarter)\.webp$/.test(file)) return 7;
  if (file.includes("/solitaire-studio/") && /-(profile|threequarter)\.webp$/.test(file)) return 8;
  if (file.includes("/pendant-round-halo/open/100/orbit-rose-v1/") && file.endsWith(".webp")) return 9;
  return 0;
}

// Compare decoded sRGB at native size, including a separate centre check
// for the jewellery. A plate that misses either check keeps its original bytes.
function faithful(a, b, width, height) {
  let error = 0, centre = 0, count = 0, centreCount = 0;
  for (let y=1; y<height; y+=3) {
    for (let x=1; x<width; x+=3) {
      const offset=(y*width+x)*3;
      let square=0;
      for (let channel=0;channel<3;channel++) square+=(a[offset+channel]-b[offset+channel])**2;
      error+=square; count+=3;
      if (x>width*.28 && x<width*.72 && y>height*.28 && y<height*.72) {centre+=square;centreCount+=3;}
    }
  }
  return error/count <= 8.2 && centre/centreCount <= 22;
}

const candidates = files.filter(file=>priority(file)).sort((a,b)=>priority(a)-priority(b) || sizes.get(b)-sizes.get(a) || a.localeCompare(b));
let next=0, changed=0;
const initial=size;
sharp.cache(false);
sharp.concurrency(1);
async function fit() {
  while (size>target && next<candidates.length) {
    const file=candidates[next++], original=await readFile(file);
    const {data,info}=await sharp(original).toColourspace("srgb").removeAlpha().raw().toBuffer({resolveWithObject:true});
    const rank=priority(file);
    const quality=rank===0.5 ? 66 : rank===1 || rank===9 ? 77 : 60;
    const compact=await sharp(data,{raw:info}).webp({quality,effort:5,smartSubsample:true}).toBuffer();
    const saving=archiveBytes(original.length)-archiveBytes(compact.length);
    if (saving<1024) continue;
    const decoded=await sharp(compact).toColourspace("srgb").removeAlpha().raw().toBuffer();
    if (!faithful(data,decoded,info.width,info.height)) continue;
    await writeFile(file,compact);
    size-=saving;
    changed++;
  }
}
await Promise.all(Array.from({length:Math.min(6,availableParallelism())},fit));
console.log("Verified",changed,"gallery delivery copies, saving",((initial-size)/MiB).toFixed(1),"MiB. Client archive estimate:",(size/MiB).toFixed(1),"MiB.");
