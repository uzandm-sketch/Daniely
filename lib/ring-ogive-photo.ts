import {usesWorkshopPave} from "./workshop-pave";
import type {GalleryAngle} from "./gallery";

const selections=new Set(["front","profile","threequarter","worn"]);
const metals=new Set(["yellow","white","rose"]);
const designs=/^(round|oval|pear|marquise|emerald|princess|asscher|radiant|cushion|heart)-(pave|channel|halo|doublehalo|halopave|hiddenhalo|hiddenhalopave)$/;
const weights=new Set([100,150,200,300,400]);
type Pose=[number,number[][]];
type Exposures={rows:Record<string,Pose>;images:HTMLImageElement[]};
const books=new Map<string,Promise<Exposures>>();

export function ringOgivePhotoSource(url:string,id:string,gold:string,angle:GalleryAngle,ct:number|null) {
  const weight=Math.round((ct??1)*100);
  if(!designs.test(id)||!metals.has(gold)||!selections.has(angle)||!weights.has(weight))return url;
  const frame=url.startsWith("/images/catalogue-front-v1/")?"catalogue":angle;
  return url+"#ring-ogive/"+[id,weight,frame,gold].join("/");
}

async function decode(url:string){
  const image=new Image();image.decoding="async";image.src=url;await image.decode();return image;
}
async function exposures(cut:string,weight:number):Promise<Exposures>{
  const path="/images/ring-ogive-v1/"+cut+"/"+weight+".bin";
  let job=books.get(path);
  if(!job){
    job=(async()=>{
      const response=await fetch(path);
      if(!response.ok)throw Error("Missing registered claw exposures");
      let bytes:Uint8Array<ArrayBufferLike>=new Uint8Array(await response.arrayBuffer());
      if(bytes[0]===31&&bytes[1]===139){
        const {inflateModelDelivery}=await import("./orbit/delivery-compression");
        bytes=inflateModelDelivery(bytes);
      }
      const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
      if(view.getUint32(0)!==0x52474f34)throw Error("Invalid claw exposures");
      const length=view.getUint32(4,true);
      let start=20+length;
      if(start>=bytes.byteLength)throw Error("Incomplete claw exposures");
      const rows=JSON.parse(new TextDecoder().decode(bytes.subarray(20,start))) as Record<string,Pose>;
      const parts:Promise<HTMLImageElement>[]=[];
      for(let i=0;i<3;i++){
        const end=start+view.getUint32(8+4*i,true);
        if(end>bytes.byteLength||end<=start)throw Error("Invalid exposure bounds");
        const url=URL.createObjectURL(new Blob([new Uint8Array(bytes.subarray(start,end))],{type:"image/webp"}));
        parts.push(decode(url).finally(()=>URL.revokeObjectURL(url)));
        start=end;
      }
      return {rows,images:await Promise.all(parts)};
    })().catch(e=>{books.delete(path);throw e;});
    if(books.size>=4)books.delete(books.keys().next().value!);
    books.set(path,job);
  }
  return job;
}
async function plate(src:string,worn:boolean){
  const image=await decode(src);
  if(worn&&image.naturalWidth===192){
    const {registeredHandPhoto}=await import("./registered-hand");
    const url=await registeredHandPhoto(src,new AbortController().signal);
    try{return await decode(url);}finally{URL.revokeObjectURL(url);}
  }
  return image;
}

export async function renderRingOgivePhoto(src:string):Promise<Blob>{
  const [source,key]=src.split("#ring-ogive/");
  const [id,code,angle,gold]=key.split("/");
  const [book,image]=await Promise.all([exposures(id.split("-")[0],Number(code)),plate(source,angle==="worn")]);
  const pose=book.rows[id+"/"+angle];
  if(!pose)throw Error("Missing claw exposure for "+key);
  const [size,boxes]=pose,canvas=document.createElement("canvas");
  canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
  const ctx=canvas.getContext("2d");
  if(!ctx)throw Error("Photograph composition unavailable");
  const sx=canvas.width/size,sy=canvas.height/size;
  ctx.drawImage(image,0,0);
  if(angle==="worn" && id.endsWith("-pave") && usesWorkshopPave(id)) {
    const {drawReferencePaveWorn}=await import("./reference-pave-worn");
    await drawReferencePaveWorn(ctx,id,Number(code),gold);
  }
  const original=book.images[0],tint=gold==="yellow"?null:book.images[gold==="white"?1:2];
  for(const [x,y,w,h,left,top] of boxes){
    if(!tint){ctx.drawImage(original,left,top,w,h,x*sx,y*sy,w*sx,h*sy);continue;}
    const tile=document.createElement("canvas");tile.width=w;tile.height=h;
    const paint=tile.getContext("2d",{willReadFrequently:true});
    if(!paint)throw Error("Metal finish unavailable");
    paint.drawImage(original,left,top,w,h,0,0,w,h);
    const pixels=paint.getImageData(0,0,w,h);
    const tx=tint.naturalWidth/original.naturalWidth,ty=tint.naturalHeight/original.naturalHeight;
    paint.drawImage(tint,left*tx,top*ty,w*tx,h*ty,0,0,w,h);
    const channels=paint.getImageData(0,0,w,h).data;
    for(let i=0;i<pixels.data.length;i+=4){
      if(!pixels.data[i+3])continue;
      const master=(pixels.data[i]+2*pixels.data[i+1]+pixels.data[i+2])/4;
      const luma=master+2*(channels[i]-128);
      const red=2*(channels[i+1]-128),blue=2*(channels[i+2]-128);
      pixels.data[i]=luma+red;
      pixels.data[i+1]=luma-(red+blue)/2;
      pixels.data[i+2]=luma+blue;
    }
    paint.putImageData(pixels,0,0);ctx.drawImage(tile,x*sx,y*sy,w*sx,h*sy);tile.width=0;
  }
  try{return await new Promise<Blob>((ok,fail)=>canvas.toBlob(blob=>blob?ok(blob):fail(Error("Missing photograph")),"image/png"));}
  finally{canvas.width=0;}
}
