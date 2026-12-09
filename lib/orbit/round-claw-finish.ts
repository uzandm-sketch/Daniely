import {inflateModelDelivery} from "./delivery-compression";
import type {Mounting} from "./model";

export function roundClawFinishPath(weight:number) {
  return "/models/round-claw-finish-v1/"+weight+".bin";
}

// The patch is indexed against the native round solitaire of this exact weight.
// Indices, the stone, the inner bearing, the bridge and the band are retained.
export function applyRoundClawFinish(model:Mounting,weight:number,bytes:Uint8Array):Mounting {
  const data=inflateModelDelivery(bytes), header=new DataView(data.buffer,data.byteOffset,data.byteLength);
  const count=model.metal.length/6;
  if(data.length!==16+count*12 || header.getUint32(0)!==0x44524631 ||
     header.getUint32(4,true)!==weight || header.getUint32(8,true)!==count ||
     header.getUint32(12,true)!==model.indices.length)throw Error("Incorrect round claw finish for "+weight);
  const metal=model.metal.slice();
  for(let j=0;j<6;j++){
    const low=16+2*j*count,high=low+count,scale=j<3?30000:12000;
    for(let i=0;i<count;i++){
      const delta=(data[low+i]|(data[high+i]<<8))<<16>>16;
      metal[i*6+j]+=delta/scale;
    }
  }
  return {...model,metal};
}

export async function loadRoundClawFinish(model:Mounting,weight:number,signal?:AbortSignal) {
  const response=await fetch(roundClawFinishPath(weight),{signal});
  if(!response.ok)throw Error("Round claw finish unavailable");
  return applyRoundClawFinish(model,weight,new Uint8Array(await response.arrayBuffer()));
}
