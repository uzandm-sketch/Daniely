import {applyMartiniBackdrop} from "./martini-backdrop";

self.onmessage=async ({data}:{data:{id:number;input:Blob}})=>{
  let bitmap:ImageBitmap|undefined;
  try{
    bitmap=await createImageBitmap(data.input);
    const canvas=new OffscreenCanvas(bitmap.width,bitmap.height);
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    if(!ctx)throw Error("Missing canvas");
    ctx.drawImage(bitmap,0,0);
    const frame=ctx.getImageData(0,0,bitmap.width,bitmap.height);
    applyMartiniBackdrop(frame.data,frame.width,frame.height);
    ctx.putImageData(frame,0,0);
    const blob=await canvas.convertToBlob({type:"image/png"});
    self.postMessage({id:data.id,blob});
  }catch{self.postMessage({id:data.id});}finally{bitmap?.close();}
};
