import {cameraBasis} from "../lib/orbit/model.ts";

export function rolledBasis(yaw,pitch,roll,turn) {
  const basis=cameraBasis(yaw,pitch), b=new Float32Array(basis), c=Math.cos(roll), s=Math.sin(roll);
  for(let i=0;i<3;i++) {b[i]=c*basis[i]+s*basis[3+i]; b[i+3]=c*basis[i+3]-s*basis[i];}
  if(turn) for(const i of [0,1,3,4,6,7]) b[i]*=-1;
  return b;
}

// Shared registration of the CAD studio photographs, including the mirrored
// presentation of the heart and extra room for the 4 ct double halo marquise.
export function shankPose(cut,angle,id) {
  if(angle==="threequarter") return {polished:true, b:rolledBasis(3.680198,2.109628,-.714823,cut==="heart"),
    x:.48,y:id==="marquise-doublehalo"?.372:.392,k:.039};
  return {b:rolledBasis(0,0,0,false),x:.5,y:.631,k:.031};
}
