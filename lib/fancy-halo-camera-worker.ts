import {renderCamera,type CameraRequest} from "./fancy-halo-camera";

self.onmessage=async({data}:{data:{id:number;camera:CameraRequest}})=>{
  try{
    const plate=await renderCamera(data.camera);
    self.postMessage({id:data.id,plate},{transfer:[plate.pixels.data.buffer,plate.curves.buffer]});
  }catch{
    self.postMessage({id:data.id,error:true});
  }
};
