import {fancyHaloPhotoRevision} from "./fancy-halo-pendants";
import {composeHaloFront} from "./halo-front-light";
import scenes from "./fancy-halo-scenes.json";

const base="/images/pendant-fancy-halo";
const metals=["yellow","white","rose"];
import type {CameraPlate as Plate,CameraRequest} from "./fancy-halo-camera";

let worker:Worker|undefined;
let sequence=0;
const waiting=new Map<number,{resolve:(plate:Plate)=>void;reject:()=>void}>();
function workerShot(camera:CameraRequest):Promise<Plate>{
  if(!worker){
    worker=new Worker(new URL("./fancy-halo-camera-worker.ts",import.meta.url),{type:"module"});
    worker.onmessage=({data}:{data:{id:number;plate?:Plate}})=>{
      const job=waiting.get(data.id);waiting.delete(data.id);
      if(data.plate)job?.resolve(data.plate);else job?.reject();
    };
    worker.onerror=()=>{
      worker?.terminate();worker=undefined;
      for(const job of waiting.values())job.reject();
      waiting.clear();
    };
  }
  return new Promise((resolve,reject)=>{
    const id=sequence++;waiting.set(id,{resolve,reject});
    worker!.postMessage({id,camera});
  });
}


function cache<K,V>(limit:number,load:(key:K)=>Promise<V>) {
  const entries=new Map<K,Promise<V>>();
  return (key:K)=>{
    let promise=entries.get(key);
    if(promise) { entries.delete(key); entries.set(key,promise); return promise; }
    promise=load(key).catch(error=>{entries.delete(key);throw error;});
    entries.set(key,promise);
    if(entries.size>limit)entries.delete(entries.keys().next().value as K);
    return promise;
  };
}

function canvas(width:number,height=width) {
  const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  if(!ctx)throw new Error("Canvas unavailable");
  return ctx;
}
function image(url:string) {
  return new Promise<HTMLImageElement>((resolve,reject)=>{
    const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error("Studio photograph unavailable"));
    img.src=url;
  });
}
const sceneImage=cache(16,(url:string)=>image(url+fancyHaloPhotoRevision));

const readPlate=cache(8,async(file:string):Promise<Plate>=>{
  const fields=file.match(/\/pendant-fancy-halo\/(\w+)\/(tight|open)\/(\d+)\/(front|profile|threequarter)\.plate$/);
  if(!fields)throw new Error("Unknown gallery camera");
  const [,cut,style,weight,view]=fields;
  if(view!=="front" || (style!=="tight" && weight!=="100")){
    const camera={cut,style,weight,view} as CameraRequest;
    if(typeof Worker!=="undefined" && typeof OffscreenCanvas!=="undefined" && typeof createImageBitmap==="function"){
      try{return await workerShot(camera);}catch{/* Fall back to the same camera on the main thread. */}
    }
    return (await import("./fancy-halo-camera")).renderCamera(camera);
  }
  const response=await fetch(file+fancyHaloPhotoRevision);
  if(!response.ok)throw new Error("Gallery plate unavailable");
  const data=await response.arrayBuffer();
  const headerBytes=new DataView(data).getUint16(0,true);
  const info=JSON.parse(new TextDecoder().decode(new Uint8Array(data,2,headerBytes)));
  const start=2+headerBytes,curves=new Uint8Array(data,start,3*768);
  const object=URL.createObjectURL(new Blob([data.slice(start+curves.length)],{type:"image/webp"}));
  try {
    const im=await image(object);
    const ctx=canvas(im.width,im.height);
    ctx.drawImage(im,0,0);
    const pixels=ctx.getImageData(0,0,im.width,im.height);
    let last=pixels.data.length-1;
    while(last>0 && pixels.data[last]<130)last-=4;
    const headBottom=info.top+Math.floor((last>>2)/im.width)+1;
    return {...info,centerY:info.centerY??.58*info.size,headBottom,curves,pixels};
  } finally {URL.revokeObjectURL(object);}
});

function applyFinish(plate:Plate,metal:number,removeChain:boolean,studioFront=false) {
  const {pixels}=plate;
  const ctx=canvas(pixels.width,pixels.height);
  const image=ctx.createImageData(pixels.width,pixels.height);
  for(let i=0;i<pixels.data.length;i+=4){
    const alpha=pixels.data[i+3],level=pixels.data[i];
    if(!alpha || (removeChain && alpha<130))continue;
    if(alpha>228) {
      // Colourless diamonds retain the same graphite-to-steel reflections in every finish.
      image.data[i]=level-1;image.data[i+1]=level;image.data[i+2]=level+2;
    } else {
      const q=metal*768+level*3;
      for(let j=0;j<3;j++)image.data[i+j]=plate.curves[q+j];
    }
    image.data[i+3]=255;
  }
  if(studioFront){
    const rendered=composeHaloFront(plate.size,{width:pixels.width,height:pixels.height,data:image.data},
      (p)=>pixels.data[4*p+3],plate.left,plate.top);
    const full=canvas(plate.size);
    const frame=full.createImageData(plate.size,plate.size);
    frame.data.set(rendered);
    full.putImageData(frame,0,0);
    return full.canvas;
  }
  ctx.putImageData(image,0,0);
  return ctx.canvas;
}

type Arm={origin:number[];start:number[];join:number[]};
function drawArm(ctx:CanvasRenderingContext2D,im:HTMLImageElement,arm:Arm,end:number[]) {
  const [sx,sy]=arm.start;
  const dx=arm.join[0]-sx,dy=arm.join[1]-sy,span=Math.hypot(dx,dy);
  const tx=end[0]-sx,ty=end[1]-sy,length=Math.hypot(tx,ty);
  const ux=dx/span,uy=dy/span,vx=tx/length,vy=ty/length,k=length/span;
  // Map the photographed strand's endpoints to the upper holding point and the
  // actual solder joint. Stretch along the strand only, retaining the wire gauge.
  const a=k*vx*ux+vy*uy,b=k*vy*ux-vx*uy,c=k*vx*uy-vy*ux,d=k*vy*uy+vx*ux;
  ctx.save();
  ctx.transform(a,b,c,d,sx-a*sx-c*sy,sy-b*sx-d*sy);
  ctx.drawImage(im,arm.origin[0],arm.origin[1]);
  ctx.restore();
}

export const renderFancyHalo=cache(30,async(src:string):Promise<Blob>=>{
  const match=src.match(/^\/images\/pendant-fancy-halo\/(\w+)\/(tight|open)\/(100|150|200|300|400)\/(yellow|white|rose)-(front|threequarter|profile|worn|detail)\.webp(?:\?.*)?$/);
  if(!match)throw new Error("Unknown halo photograph");
  const [,cut,style,weight,gold,view]=match;
  const lifestyle=view==="worn"||view==="detail";
  const plate=await readPlate(`${base}/${cut}/${style}/${weight}/${lifestyle?"front":view}.plate`);
  const studioFront=view==="front" && gold==="yellow";
  const head=applyFinish(plate,metals.indexOf(gold),lifestyle,studioFront);
  const ctx=canvas(lifestyle?820:plate.size);
  if(lifestyle){
    const scene=scenes[view];
    const [background,left,right]=await Promise.all([
      sceneImage(`${base}/scenes/${view}.webp`),sceneImage(`${base}/scenes/${view}-0-${gold}.webp`),sceneImage(`${base}/scenes/${view}-1-${gold}.webp`)
    ]);
    const factor=scene.scale/plate.pixelScale;
    // For long cuts keep the bottom of the halo above the edge of the velvet.
    const centreY=Math.min(scene.center[1],.92*1254-(plate.headBottom-plate.centerY)*factor);
    const ox=scene.center[0]-.5*plate.size*factor,oy=centreY-plate.centerY*factor;
    ctx.scale(ctx.canvas.width/1254,ctx.canvas.height/1254);
    ctx.drawImage(background,0,0,1254,1254);
    for(const [i,arm] of scene.arms.entries()){
      const [x,y]=plate.contacts[i];
      drawArm(ctx,i===0?left:right,arm,[ox+x*factor+(i===0?1:-1)*scene.scale*.075,oy+y*factor+scene.scale*.075]);
    }
    ctx.shadowColor="rgba(28,9,5,.46)";ctx.shadowBlur=3;ctx.shadowOffsetY=3;
    ctx.drawImage(head,ox+plate.left*factor,oy+plate.top*factor,head.width*factor,head.height*factor);
  }else if(studioFront){
    ctx.drawImage(head,0,0);
  }else{
    ctx.fillStyle="#f6f2eb";ctx.fillRect(0,0,plate.size,plate.size);
    ctx.drawImage(head,plate.left,plate.top);
  }
  return new Promise<Blob>((resolve,reject)=>ctx.canvas.toBlob(
    blob=>blob?resolve(blob):reject(new Error("Cannot encode studio photograph")),"image/webp",.92
  ));
});

