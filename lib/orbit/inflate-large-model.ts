import {inflateModelDelivery} from "./delivery-compression";

// The shared paired-jewellery archive is decoded once, off the UI thread.
export async function inflateLargeModel(data:Uint8Array):Promise<Uint8Array> {
  if (data.length < 1024*1024 || typeof Worker==="undefined") return inflateModelDelivery(data);
  try {
    const worker=new Worker(new URL("./model-inflate-worker.ts",import.meta.url),{type:"module"});
    try {
      return await new Promise<Uint8Array>((resolve,reject)=>{
        worker.onmessage=event=>resolve(event.data);
        worker.onerror=reject;
        worker.onmessageerror=reject;
        worker.postMessage(data);
      });
    } finally {worker.terminate();}
  } catch {
    return inflateModelDelivery(data);
  }
}
