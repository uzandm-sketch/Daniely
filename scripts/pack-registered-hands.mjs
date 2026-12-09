import {readdir, readFile, stat, writeFile, rename} from "node:fs/promises";
import {join} from "node:path";
import sharp from "sharp";

// The worn series use one registered 1000 px hand photograph for each metal.
// A regular full-hand WebP is followed by a RIFF chunk with a native-resolution
// overlay. The background is available as a regular untouched catalogue image.
const root = process.argv[2] || "dist/client/images/ring-studio-v1";
const target = Number(process.argv[3] || 11)*1024**2;
const fileBytes = n => Math.ceil(n/512)*512;

const pad=12, thumbSize=192, metals=["yellow","white","rose"];

const handBase=metal=>join(root,"..","registered-hand-v1",metal+".webp");
const bases=new Map();
for(const metal of metals){
  const im=await sharp(handBase(metal)).toColourspace("srgb").removeAlpha().raw().toBuffer({resolveWithObject:true});
  if(im.info.width!==1000||im.info.height!==1000||im.info.channels!==3)throw Error("Unexpected reference hand");
  bases.set(metal,im.data);
}
const entries=await readdir(root,{recursive:true,withFileTypes:true}),files=[];
for(const e of entries)if(e.isFile()&&e.name.endsWith("-worn.webp")){
 const path=join(e.parentPath,e.name),metal=e.name.split("-")[0];
 if(!bases.has(metal)||path===handBase(metal))continue;
 files.push({path,metal,size:(await stat(path)).size});
}
files.sort((a,b)=>b.size-a.size||a.path.localeCompare(b.path));
sharp.cache(false);sharp.concurrency(1);
let saved=0,used=0,next=0;
// Measure where this setting differs from the registered reference photograph.
function settingBounds(data,base){
 let left=1000,top=1000,right=0,bottom=0;
 for(let y=240;y<640;y+=16)for(let x=192;x<624;x+=16){
  let err=0;
  for(let yy=y;yy<y+16;yy+=2)for(let xx=x;xx<x+16;xx+=2){
   const k=(yy*1000+xx)*3;
   for(let c=0;c<3;c++)err+=(data[k+c]-base[k+c])**2;
  }
  if(err/(64*3)<=45)continue;
  left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x+16);bottom=Math.max(bottom,y+16);
 }
 if(right<=left)return null;
 return {left:left-16,top:top-16,width:right-left+32,height:bottom-top+32};
}
function envelope(preview,patch,rect){
  const extra=Buffer.alloc(16+patch.length+(patch.length&1));
  extra.write("DNWH");extra.writeUInt32LE(8+patch.length,4);extra.writeUInt16LE(rect.left,8);
  extra.writeUInt16LE(rect.top,10);extra.writeUInt16LE(1000,12);extra.writeUInt16LE(1000,14);
  patch.copy(extra,16);const out=Buffer.concat([preview,extra]);out.writeUInt32LE(out.length-8,4);return out;
}
function verify(plate,base,patch,rect){
 let error=0,central=0,count=0,centralCount=0;
 const tiles=new Float64Array(32*32),pixels=new Uint16Array(32*32);
 for(let y=2;y<1000;y+=3)for(let x=2;x<1000;x+=3){
  const sx=x-rect.left,sy=y-rect.top,inside=sx>=0&&sy>=0&&sx<rect.width&&sy<rect.height;
  const p=(y*1000+x)*3,q=(sy*rect.width+sx)*4;
  const alpha=inside?patch[q+3]/255:0; let e=0;
  for(let c=0;c<3;c++){const value=alpha?Math.round(base[p+c]*(1-alpha)+patch[q+c]*alpha):base[p+c]; e+=(plate[p+c]-value)**2;}
  error+=e;count+=3;
  if(alpha>=.999){central+=e;centralCount+=3;}
  if(!inside){const k=(y>>5)*32+(x>>5);tiles[k]+=e;pixels[k]+=3;}
 }
 for(let i=0;i<tiles.length;i++)if(pixels[i]>=30&&tiles[i]/pixels[i]>60)return false;
 return error/count<=8.2 && central/centralCount<=16;
}
async function work(){
 while(next<files.length && saved<target){
  const {path,metal,size}=files[next++];
  const {data,info}=await sharp(path).toColourspace("srgb").removeAlpha().raw().toBuffer({resolveWithObject:true});
  if(info.width!==1000||info.height!==1000||info.channels!==3)continue;
  const base=bases.get(metal);
  const rect=settingBounds(data,base);if(!rect)continue;
  const raw={width:rect.width,height:rect.height,channels:4};
  const rgba=await sharp(data,{raw:info}).extract(rect).ensureAlpha().raw().toBuffer();
  for(let y=0;y<rect.height;y++)for(let x=0;x<rect.width;x++)
    rgba[(y*rect.width+x)*4+3]=Math.round(255*Math.min(1,(x+1)/pad,(y+1)/pad,(rect.width-x)/pad,(rect.height-y)/pad));
  const preview=await sharp(data,{raw:info}).resize(thumbSize,thumbSize).webp({quality:45,effort:4}).toBuffer();
  for(const quality of [68,74,80,86]){
    const crop=await sharp(rgba,{raw}).webp({quality,alphaQuality:100,effort:4,smartSubsample:true}).toBuffer();
    const result=envelope(preview,crop,rect), gain=fileBytes(size)-fileBytes(result.length);
    if(gain<1024)break;
    const decoded=await sharp(crop).toColourspace("srgb").ensureAlpha().raw().toBuffer({resolveWithObject:true});
    if(decoded.info.channels!==4||decoded.info.width!==rect.width||decoded.info.height!==rect.height)throw Error("Invalid hand crop "+path);
    if(!verify(data,base,decoded.data,rect))continue;
    await writeFile(path+".packing",result);await rename(path+".packing",path);
    saved+=gain;used++;break;
  }
 }
}
await Promise.all(Array.from({length:5},work));
console.log("Registered worn views:",used,"full-frame WebP previews with verified native-resolution jewelry, saving",(saved/1024**2).toFixed(2),"MiB");
