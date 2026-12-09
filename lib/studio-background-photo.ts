import {applyMartiniBackdrop} from "./martini-backdrop";

const cache = new Map<string,Promise<Blob>>();
type Job = {resolve:(blob:Blob)=>void; reject:(reason:Error)=>void};
const jobs = new Map<number,Job>();
let worker: Worker | undefined;
let counter = 0;

function workerPhoto(input: Blob) {
  worker ??= new Worker(new URL("./studio-background.worker.ts",import.meta.url),{type:"module"});
  worker.onmessage = ({data}: MessageEvent<{id:number;blob?:Blob}>) => {
    const job=jobs.get(data.id);
    if(data.blob)job?.resolve(data.blob);else job?.reject(new Error("Studio image unavailable"));
    jobs.delete(data.id);
  };
  worker.onerror=()=>{
    for(const job of jobs.values())job.reject(new Error("Studio processing interrupted"));
    jobs.clear();worker?.terminate();worker=undefined;
  };
  return new Promise<Blob>((resolve,reject)=>{
    const id=++counter;jobs.set(id,{resolve,reject});worker!.postMessage({id,input});
  });
}

async function localPhoto(input:Blob) {
  const url=URL.createObjectURL(input);
  const canvas=document.createElement("canvas");
  try {
    const image=new Image();image.src=url;await image.decode();
    canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    if(!ctx)throw Error("Studio canvas unavailable");
    ctx.drawImage(image,0,0);
    const frame=ctx.getImageData(0,0,canvas.width,canvas.height);
    applyMartiniBackdrop(frame.data,frame.width,frame.height);
    ctx.putImageData(frame,0,0);
    return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Image unavailable")),"image/png"));
  } finally {URL.revokeObjectURL(url);canvas.width=canvas.height=0;}
}

export function studioBackgroundPhoto(key:string, getPhoto:()=>Promise<Blob>) {
  let result=cache.get(key);
  if(!result){
    result=getPhoto().then(async blob=>{
      if(typeof Worker!=="undefined" && typeof OffscreenCanvas!=="undefined"){
        try{return await workerPhoto(blob);}catch{/* Use HTML canvas on older browsers. */}
      }
      return localPhoto(blob);
    }).catch(error=>{cache.delete(key);throw error;});
    if(cache.size>=16)cache.delete(cache.keys().next().value!);
    cache.set(key,result);
  }
  return result;
}
