import {facetTree} from "./model";

// The round 1 ct front photograph supplies the graphite, silver and white points.
export const diamondTone = { shadow: 0.24, fill: 0.50, blackPoint: 0.20, whitePoint: 0.89, midtone: 0.87 };

// A cool reflector on one side of the stone and a smaller warm one opposite.
function reflector(x: number, y: number, z: number) {
  const direction = .73*x - .56*y + .39*z;
  return Math.max(0, direction) ** 2 - .44 * Math.min(0, direction) ** 2;
}

export type DiamondTone=typeof diamondTone;

export function diamondOptics(mesh:Float32Array, studio:(x:number,y:number,z:number)=>number, tone:DiamondTone=diamondTone) {
  const {pixels, count} = facetTree(mesh);
  let hitX=0, hitY=0, hitZ=0;
  function intersect(x:number,y:number,z:number,dx:number,dy:number,dz:number) {
    const ix=1/(dx||1e-12), iy=1/(dy||1e-12), iz=1/(dz||1e-12);
    let nearest=Infinity, nearestFacet=-1, node=0;
    while(node<count) {
      const k=node*8;
      const ax=(pixels[k]-x)*ix, bx=(pixels[k+4]-x)*ix;
      const ay=(pixels[k+1]-y)*iy, by=(pixels[k+5]-y)*iy;
      const az=(pixels[k+2]-z)*iz, bz=(pixels[k+6]-z)*iz;
      const enter=Math.max(0,Math.min(ax,bx),Math.min(ay,by),Math.min(az,bz));
      const exit=Math.min(nearest,Math.max(ax,bx),Math.max(ay,by),Math.max(az,bz));
      if(exit+.00001<enter) {node=pixels[k+3]; continue;}
      node++;
      const leaf=pixels[k+7]; if(leaf<0) continue;
      const first=count*8+leaf*12;
      for(let t=first;t<first+48;t+=12) {
        const e1x=pixels[t+4],e1y=pixels[t+5],e1z=pixels[t+6];
        const e2x=pixels[t+8],e2y=pixels[t+9],e2z=pixels[t+10];
        const px=dy*e2z-dz*e2y, py=dz*e2x-dx*e2z, pz=dx*e2y-dy*e2x;
        const det=e1x*px+e1y*py+e1z*pz;
        if(Math.abs(det)<.0000001) continue;
        const tx=x-pixels[t],ty=y-pixels[t+1],tz=z-pixels[t+2];
        const u=(tx*px+ty*py+tz*pz)/det;
        if(u<-.00001||u>1.00001)continue;
        const qx=ty*e1z-tz*e1y,qy=tz*e1x-tx*e1z,qz=tx*e1y-ty*e1x;
        const v=(dx*qx+dy*qy+dz*qz)/det;
        if(v<-.00001||u+v>1.00001)continue;
        const distance=(e2x*qx+e2y*qy+e2z*qz)/det;
        if(distance>.00015&&distance<nearest){nearest=distance;nearestFacet=t;}
      }
    }
    if(nearestFacet!==-1) {
      const t=nearestFacet;
      const a=pixels[t+5]*pixels[t+10]-pixels[t+6]*pixels[t+9];
      const b=pixels[t+6]*pixels[t+8]-pixels[t+4]*pixels[t+10];
      const c=pixels[t+4]*pixels[t+9]-pixels[t+5]*pixels[t+8];
      const inv=(a*dx+b*dy+c*dz>0?-1:1)/Math.sqrt(a*a+b*b+c*c);
      hitX=a*inv;hitY=b*inv;hitZ=c*inv;
    }
    return nearest;
  }
  return function shade(x:number,y:number,z:number,face:number,b:Float32Array, rgb:Float32Array) {
    let nx=mesh[face*18+3],ny=mesh[face*18+4],nz=mesh[face*18+5];
    const vx=b[6],vy=b[7],vz=b[8];
    let cosine=nx*vx+ny*vy+nz*vz;
    if(cosine<0){nx=-nx;ny=-ny;nz=-nz;cosine=-cosine;}
    const ior=2.417;
    const entry=.172+.828*(1-cosine)**5;
    const rx=2*cosine*nx-vx, ry=2*cosine*ny-vy, rz=2*cosine*nz-vz;
    let result=entry*studio(rx,ry,rz);
    let tint=entry*reflector(rx,ry,rz);
    let power=1-entry;
    const bend=cosine/ior-Math.sqrt(1-(1-cosine*cosine)/(ior*ior));
    let dx=-vx/ior+bend*nx,dy=-vy/ior+bend*ny,dz=-vz/ior+bend*nz;
    for(let bounce=0;bounce<9&&power>.035;bounce++){
      x+=dx*.00055;y+=dy*.00055;z+=dz*.00055;
      const distance=intersect(x,y,z,dx,dy,dz);
      if(!Number.isFinite(distance)){
        result+=power*studio(dx,dy,dz);
        tint+=power*reflector(dx,dy,dz);
        power=0;break;
      }
      x+=dx*distance;y+=dy*distance;z+=dz*distance;
      const dot=-(dx*hitX+dy*hitY+dz*hitZ);
      const discriminant=1-ior*ior*(1-dot*dot);
      if(discriminant>0){
        const f=.172+.828*(1-dot)**5;
        const k=ior*dot-Math.sqrt(discriminant);
        const ex=ior*dx+k*hitX, ey=ior*dy+k*hitY, ez=ior*dz+k*hitZ;
        result+=power*(1-f)*studio(ex,ey,ez);
        tint+=power*(1-f)*reflector(ex,ey,ez);
        power*=f;
      }
      dx+=2*dot*hitX;dy+=2*dot*hitY;dz+=2*dot*hitZ;
    }
    const light = result / 255 + power * tone.fill;
    const level = Math.min(1, Math.max(0, (light - tone.blackPoint) / (tone.whitePoint - tone.blackPoint)));
    const contrast = level * level * (3 - 2 * level);
    const silver = 255 * (tone.shadow + (1 - tone.shadow) * contrast ** tone.midtone);
    const reflection = 4 * contrast * (1 - contrast) * tint;
    rgb[0] = silver - 14 * reflection;
    rgb[1] = silver;
    rgb[2] = silver + 22 * reflection;
  };
}
