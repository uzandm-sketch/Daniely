// Encode delivery copies only. Do not resize, crop, change geometry, or touch
// approved primary images. Every candidate is decoded and compared before use.
import {readdir,readFile,writeFile,stat,rm} from "node:fs/promises";
import {join} from "node:path";
import sharp from "sharp";
const root="dist/client/images";
const studioDelivery=process.argv.includes("--studio");
const extra = process.argv.indexOf("--extra");
const target = extra < 0 ? (studioDelivery?1.9:6.6)*1024**2 : Number(process.argv[extra+1]);
if (!Number.isSafeInteger(Math.round(target)) || target<=0) throw Error("Invalid delivery budget");
// The original T56 plates are replaced by the approved three-metal trial;
 // keep the source assets and the unchanged size 50/64 plates.
for(const code of [36,43]) for(const view of ["dessus","face","profil"])
 await rm(join(root,"demi-tour",`p-56-${code}-${view}.webp`),{force:true});
// These full-size trial hand images are superseded by the registered solitaire hand.
const trial=join(root,"demi-tour","t56");
for(const name of await readdir(trial))if(name.startsWith("worn-"))await rm(join(trial,name));
const directories=studioDelivery
 ? ["solitaire-yellow-emerald-v1","solitaire-crowns-v2","collection-crowns","ring-crowns-v1","profiles-studio","catalogue-front-v1","paired-jewellery","rivieres"]
 : ["pendant-round-halo/open/100/orbit-rose-v1","ring-studio-v1","solitaire-studio"];
const exactSize=x=>Math.ceil(x/512)*512;
let files=[];
for(const name of directories){
 const dir=join(root,name);
 const entries=await readdir(dir,{recursive:true,withFileTypes:true}).catch(error=>{
   if(error.code==="ENOENT")return [];
   throw error;
 });
 for(const e of entries){
  const allowProfileAvif = extra>=0 && name==="profiles-studio" && e.name.endsWith(".avif");
  if(!e.isFile()||(!e.name.endsWith(".webp")&&!allowProfileAvif))continue;
  if(studioDelivery && /worn|velvet|poignet|burgundy|bordeaux|oreille|en-main/i.test(join(e.parentPath,e.name)))continue;
  if(!studioDelivery&&!name.includes("orbit-rose")&&!/-(profile|worn|threequarter)\.webp$/.test(e.name))continue;
  const path=join(e.parentPath,e.name), size=(await stat(path)).size;
  if(size>15000)files.push({path,size});
 }
}
files.sort((a,b)=>Number(a.path.endsWith(".avif"))-Number(b.path.endsWith(".avif")) || b.size-a.size);
sharp.cache(false);sharp.concurrency(1);
let cursor=0,saved=0,changed=0;
const wholeLimit=8.2, focusLimit=16;
async function work(){
 while(saved<target&&cursor<files.length){
  const {path}=files[cursor++];const old=await readFile(path);
  // A final budget pass can use only untouched studio masters. Never encode
  // an earlier lossy delivery copy a second time.
  if(extra>=0 && !old.equals(await readFile(path.replace(/^dist\/client\//,"public/"))))continue;
  const meta=await sharp(old).metadata();
  if(meta.hasAlpha)continue;
  const a=await sharp(old).toColourspace("srgb").raw().toBuffer({resolveWithObject:true});
  const avif=path.endsWith(".avif");
  for(const quality of (avif?[49,56,63]:[58,66,76,81,86])){
   const encoder=sharp(a.data,{raw:a.info});
   const next=await (avif?encoder.avif({quality,effort:4,chromaSubsampling:"4:4:4"}):encoder.webp({quality,effort:5,smartSubsample:true})).toBuffer();
   const delta=exactSize(old.length)-exactSize(next.length);
   if(delta<1024)continue;
   const dec=await sharp(next).toColourspace("srgb").raw().toBuffer({resolveWithObject:true});
   if(dec.info.width!==a.info.width||dec.info.height!==a.info.height||dec.info.channels!==a.info.channels)throw Error(path);
   const {width:w,height:h}=a.info;let error=0,centre=0,n=0,m=0;
   for(let y=2;y<h;y+=4)for(let x=2;x<w;x+=4){
    const o=(y*w+x)*a.info.channels;let e=0;
    for(let c=0;c<3;c++)e+=(a.data[o+c]-dec.data[o+c])**2;
    error+=e;n+=3;if(x>=w*.27&&x<=w*.73&&y>=h*.25&&y<=h*.75){centre+=e;m+=3;}
   }
   if(error/n>wholeLimit||centre/m>focusLimit)continue;
   await writeFile(path,next);saved+=delta;changed++;break;
  }
 }
}
await Promise.all(Array.from({length:5},work));
console.log({changed,saved,considered:cursor,remaining:files.length-cursor});
