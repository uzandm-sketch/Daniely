import {inflateModelDelivery} from "./delivery-compression";

self.onmessage=(event:MessageEvent<Uint8Array>)=>{
  const decoded=inflateModelDelivery(event.data);
  self.postMessage(decoded,{transfer:[decoded.buffer as ArrayBuffer]});
};
