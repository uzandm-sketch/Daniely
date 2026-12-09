import type {Mounting} from "./orbit/model";
import type {Framing} from "./orbit/framing";

export const haloStudioViews = {
  front: {yaw:0, pitch:0},
  threequarter: {yaw:0, pitch:-.72},
  profile: {yaw:0, pitch:-Math.PI/2},
  back: {yaw:Math.PI, pitch:0},
} as const;

export type HaloHead = {min:number[]; max:number[]; stoneMidZ:number};

export function measureHaloHead(model:Mounting, chainStartVertex?:number):HaloHead {
  const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
  function include(vertices:Float32Array,end:number,depthOnly=false) {
    for(let i=0;i<end;i+=6) {
      for(let axis=0;axis<3;axis++) {
        if(depthOnly && axis!==1)continue;
        const v=vertices[i+axis]-(axis===2?3.3:0);
        min[axis]=Math.min(min[axis],v);
        max[axis]=Math.max(max[axis],v);
      }
    }
  }
  include(model.diamond,model.diamond.length);
  const stoneMidZ=(min[2]+max[2])/2;
  include(model.metal,chainStartVertex===undefined?model.metal.length:6*chainStartVertex,chainStartVertex===undefined);
  return {min,max,stoneMidZ};
}

// The round n°249 studio photograph provides the field of view in physical mm.
// Exclude the chain from crop protection so it naturally leaves the image.
export function haloStudioFrame(head:HaloHead, basis:Float32Array, unitsPerMm=1.42):Framing {
  const facing=Math.abs(basis[7]);
  const quarter=Math.cos(.72);
  const mix=facing>quarter ? (facing-quarter)/(1-quarter) : facing/quarter;
  const normalizedMm=facing>quarter ? .067+(.056-.067)*mix : .0695+(.067-.0695)*mix;
  const centerY=facing>quarter ? .53+(.50-.53)*mix : .475+(.53-.475)*mix;
  const middle=head.min.map((a,j)=>(a+head.max[j])/2);
  const span=head.min.map((a,j)=>head.max[j]-a);
  const axis=(v:number[],k:number,absolute=false)=>v.reduce((sum,n,j)=>sum+n*(absolute?Math.abs(basis[k+j]):basis[k+j]),0);
  const scale=Math.min(normalizedMm/unitsPerMm,.88/axis(span,0,true),.88/axis(span,3,true));
  return {scale:34*scale,x:-scale*axis(middle,0),y:centerY-.5+scale*axis(middle,3)};
}
