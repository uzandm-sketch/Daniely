import type {SettingBuilder, Vec2, Vec3} from "./builder";
import type {ShoulderSurface} from "./accents";
import {length3, normalized, parallelContour} from "./head-contours";

const tau = 2 * Math.PI;
const signedPower = (x: number, exponent: number) => Math.sign(x) * Math.abs(x) ** exponent;

// A low saddle blends into the finger bridge. The side walls rise from it
// into the bearings, with arched windows kept open on both faces of the ring.
export function haloGallery(b: SettingBuilder, offset: number, girdle: number,
  stepHeight: number, double: boolean, split: boolean, haloOutline: Vec2[] = b.outline) {
  const rowHeight = girdle-.42-stepHeight;
  const joinHeight = rowHeight-.90;
  const collarHeight = girdle-.91;
  // The fitted gallery on the centre already supplies the collar and its bearing.
  const retainFrom = b.girdle - 1.30;
  if (split) {
    // Two curved galleries run from rim to rim and meet the bridge above the finger.
    for (const bank of [-1,1]) {
      const member:Vec3[]=[];
      const [[x,y]]=parallelContour(haloOutline,offset-.12,[Math.atan2(bank*.43,1)]);
      for(let i=0;i<=32;i++) {
        const u=(i-16)/16;
        const floor=b.bandRadius+.04;
        member.push([x*u,bank*(b.bandWidth*.28+(Math.abs(y)-b.bandWidth*.28)*u*u),
          floor+(joinHeight-floor)*u*u]);
      }
      b.tube(member,.30,false,12);
      for(const side of [-1,1]) {
        const angle=Math.atan2(bank*.43,side);
        const [rim]=parallelContour(haloOutline,offset-.12,[angle]);
        const [inside]=parallelContour(b.outline,-.15,[angle]);
        b.tube([[...inside,collarHeight],[...rim,joinHeight]],.27,false,12);
      }
    }
    b.keepMetal((_x,_y,z)=>z>=retainFrom);
    return joinHeight;
  }
  const halfX = Math.max(...b.outline.map(([x]) => Math.abs(x)));
  const footX = Math.min(1.68,halfX*(b.cut==="heart" ? .30 : .38));
  const footY = b.bandWidth*.39;
  const base = Array.from({length:40},(_,i): Vec3 => {
    const angle = tau*i/40, x = footX*Math.cos(angle);
    return [x,footY*Math.sin(angle),Math.sqrt(b.bandRadius**2-x*x)-.15];
  });
  b.tube(base,.36,true,12);
  // Curved gallery members on the round and heart. The step-cut gallery
  // has straighter flanks. Each upright finishes inside the bearing.
  for (const sx of [-1,1]) for (const sy of [-1,1]) {
    const angle = Math.atan2(sy*(b.cut==="heart" ? .88 : .68),sx);
    const [edge] = parallelContour(b.outline,offset,[angle]);
    const [inside] = parallelContour(b.outline,-.15,[angle]);
    const startX = footX*.80, startY = footY*.62;
    const startZ = Math.sqrt(b.bandRadius**2-startX**2)-.12;
    const run = Math.abs(edge[0])-startX, rise = joinHeight-startZ;
    const curved = ["round","heart","oval","pear","marquise"].includes(b.cut);
    const arch: Vec3[] = [], widths: number[] = [];
    for (let j=0; j<=16; j++) {
      const t = j/16;
      const travel = curved ? 1-(1-t)**1.48 : t;
      arch.push([sx*(startX+run*travel),sy*(startY+(Math.abs(edge[1])-startY)*t),
        startZ+rise*t**(curved ? 1.25 : 1)]);
      widths.push(.44+.10*Math.sin(Math.PI*t)+.055*t);
    }
    b.tube([[...inside,collarHeight],[...edge,joinHeight]],double ? .32 : .27,false,12);
    b.tube(arch,widths,false,14);
  }
  // Masks use the original CAD coordinates. The retained claw vertices have
  // already been moved together with their stone.
  b.keepMetal((x,y,z) => z >= retainFrom ||
    (!split && Math.hypot(x,z)<=b.bandRadius+.035 && Math.abs(y)<=b.bandWidth*.55));
  return joinHeight;
}

type ShoulderSection = {x:number; z:number; nx:number; nz:number; depth:number};

export function cathedralCurve(radius:number,side:number,endX:number,joinHeight:number) {
  const startAngle=Math.max(1.17, Math.asin(Math.min(.97,(endX+.7)/radius))+.13);
  const startX=radius*Math.sin(startAngle),startZ=radius*Math.cos(startAngle);
  const span=startX-endX,rise=joinHeight-startZ;
  const handle=Math.min(rise*.50,span*.65/Math.max(.16,Math.cos(startAngle)));
  const bx=startX-handle*Math.cos(startAngle),bz=startZ+handle*Math.sin(startAngle);
  const cx=endX+span*.22,cz=joinHeight-rise*.34;
  function section(t:number): ShoulderSection {
    const u=1-t;
    const x=u**3*startX+3*u*u*t*bx+3*u*t*t*cx+t**3*endX;
    const z=u**3*startZ+3*u*u*t*bz+3*u*t*t*cz+t**3*joinHeight;
    const dx=3*(u*u*(bx-startX)+2*u*t*(cx-bx)+t*t*(endX-cx));
    const dz=3*(u*u*(bz-startZ)+2*u*t*(cz-bz)+t*t*(joinHeight-cz));
    const len=Math.hypot(dx,dz);
    return {x:side*x,z,nx:side*dz/len,nz:-dx/len,depth:.53+.09*t};
  }
  return {startAngle,section};
}

// Follow a tangent from the original band up to the underside of the halo.
// Sample the actual curve by length so the eight calibrated shoulder stones
// remain equally spaced, including where they run onto the lower band.
export function cathedralShoulders(b: SettingBuilder, offset: number, joinHeight: number, paved: boolean, surfaces?:ShoulderSurface[]) {
  const radius = b.bandRadius-.55;
  const ends = parallelContour(b.outline,offset-.51,[0,Math.PI]);
  const diameter = Math.min(b.cut==="marquise" ? 1.5 : 1.35,b.bandWidth*.84);
  for (let hand=0;hand<2;hand++) {
    const side=hand===0 ? 1 : -1, endX=Math.abs(ends[hand][0]);
    const {startAngle,section}=cathedralCurve(radius,side,endX,joinHeight);
    // One rounded shank section grows in depth where the shoulder meets the
    // finger bridge. Its inside edge turns up under the rim to form the window.
    function shoulderSurface(t:number, angle:number):Vec3 {
      const s=section(t), co=Math.cos(angle), si=Math.sin(angle);
      const h=s.depth*signedPower(si,.78);
      let x=s.x+s.nx*h, z=s.z+s.nz*h;
      if(si<0) {
        const u=Math.max(0,Math.min(1,(t-.61)/.39));
        const peel=u*u*(3-2*u);
        const xInside=Math.abs(s.x)-.48;
        const zInside=Math.sqrt(Math.max(0,radius*radius-xInside*xInside));
        const weight=(-signedPower(si,.78))*(1-peel);
        x+=weight*(side*xInside-(s.x-s.nx*s.depth));
        z+=weight*Math.min(0,zInside-(s.z-s.nz*s.depth));
      }
      return [x,b.bandWidth*(.48+.012*t)*signedPower(co,.78),z];
    }
    const cols=20,rows=48, points:Vec3[]=[], normals:Vec3[]=[], indices:number[]=[];
    for(let i=0;i<=rows;i++) for(let j=0;j<cols;j++) {
      const t=i/rows,a=tau*j/cols;
      const l=shoulderSurface(t,a-.001),r=shoulderSurface(t,a+.001);
      const lo=shoulderSurface(Math.max(0,t-.001),a),hi=shoulderSurface(Math.min(1,t+.001),a);
      const dx=hi[0]-lo[0],dy=hi[1]-lo[1],dz=hi[2]-lo[2];
      const ex=r[0]-l[0],ey=r[1]-l[1],ez=r[2]-l[2];
      points.push(shoulderSurface(t,a));
      normals.push(normalized(side*(dy*ez-dz*ey),side*(dz*ex-dx*ez),side*(dx*ey-dy*ex)));
      if(i===rows) continue;
      const k=i*cols+j,n=i*cols+(j+1)%cols;
      if(side>0) indices.push(k,n+cols,n,k,k+cols,n+cols);
      else indices.push(k,n,n+cols,k,n+cols,k+cols);
    }
    b.metalMesh(points,normals,indices);
    if(surfaces) {
      // Register the editable seats on the outer surface of the same cathedral
      // shoulder used by the catalogue head. Continue around the original shank.
      const samples=Array.from({length:97},(_,i)=>{
        const q=section(1-i/96), x=q.x+q.nx*q.depth, z=q.z+q.nz*q.depth;
        return {angle:Math.atan2(Math.abs(x),z),radius:Math.hypot(x,z),nx:q.nx,nz:q.nz};
      });
      surfaces[hand]=(angle,above,y)=>{
        const a=Math.abs(angle), radial:Vec3=[Math.sin(angle),0,Math.cos(angle)];
        const at=samples.findIndex(sample=>sample.angle>=a);
        if(at<0) return [radial[0]*(b.bandRadius+above),y,radial[2]*(b.bandRadius+above)];
        const p=samples[Math.max(0,at-1)],q=samples[at];
        const u=p===q?0:(a-p.angle)/(q.angle-p.angle);
        const radius=Math.max(b.bandRadius,p.radius+u*(q.radius-p.radius));
        const n=normalized(p.nx+u*(q.nx-p.nx),0,p.nz+u*(q.nz-p.nz));
        return [radial[0]*radius+n[0]*above,y,radial[2]*radius+n[2]*above];
      };
    }
    if(!paved) continue;
    const samples=Array.from({length:97},(_,i)=>section(1-i/96));
    const distances=[0];
    for (let i=1;i<samples.length;i++) {
      const a=samples[i-1],c=samples[i];
      distances.push(distances[i-1]+length3([a.x,0,a.z],[c.x,0,c.z]));
    }
    function seat(distance:number):ShoulderSection {
      const full=distances[distances.length-1];
      if(distance>=full) {
        const angle=startAngle+(distance-full)/radius;
        return {x:side*radius*Math.sin(angle),z:radius*Math.cos(angle),
          nx:side*Math.sin(angle),nz:Math.cos(angle),depth:.55};
      }
      let i=1;
      while(i<distances.length-1 && distances[i]<distance) i++;
      const f=(distance-distances[i-1])/(distances[i]-distances[i-1]);
      return section(1-(i-1+f)/96);
    }
    for(let i=0;i<8;i++) {
      const distance=diameter*.54+i*(diameter+.07),s=seat(distance);
      b.gem([s.x+s.nx*(s.depth+.035),0,s.z+s.nz*(s.depth+.035)],diameter,[s.nx,0,s.nz]);
      for(const edge of [-1,1]) for(const end of [-1,1]) {
        const q=seat(distance+end*diameter*.36);
        const point=(above:number,y:number):Vec3=>[q.x+q.nx*(q.depth+above),edge*y,q.z+q.nz*(q.depth+above)];
        const top=point(.095,diameter*.345);
        b.tube([point(-.28,diameter*.419),point(-.035,diameter*.39),top],
          [diameter*.125,diameter*.119,diameter*.10],false,7);
        b.bead(top,diameter*.122);
      }
    }
  }
}
