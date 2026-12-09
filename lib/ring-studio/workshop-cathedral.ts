import type {SettingBuilder,Vec3} from "./builder";
import {parallelContour,normalized} from "./head-contours";
import {cathedralCurve} from "./halo-mount";

// Parameterize the existing cathedral by millimetres along its outside surface.
// A scanned setting and its stone use the same tangent at each seat.
export function workshopCathedral(b:SettingBuilder,offset:number,height:number) {
  const radius=b.bandRadius;
  const ends=parallelContour(b.outline,offset-.51,[0,Math.PI]);
  const sides=ends.map(([x],i)=>{
    const side=i===0?1:-1;
    const {startAngle,section}=cathedralCurve(radius-.55,side,Math.abs(x),height);
    let distance=0;
    const samples=Array.from({length:129},(_,j)=>{
      const t=1-j/128,q=section(t),h=.55+.07*t;
      return {x:q.x+q.nx*h,z:q.z+q.nz*h,nx:q.nx,nz:q.nz,d:0};
    });
    for(let j=1;j<samples.length;j++){
      const a=samples[j-1],c=samples[j];
      distance+=Math.hypot(c.x-a.x,c.z-a.z);c.d=distance;
    }
    return {samples,startAngle,rim:startAngle-distance/radius};
  });
  // The seat layout is symmetric about the XZ plane of the catalogue heads.
  const rim=(sides[0].rim+sides[1].rim)/2;
  function frame(angle:number) {
    const side=angle<0?-1:1,{startAngle,samples}=sides[side<0?1:0],a=Math.abs(angle);
    if(a>=startAngle){
      const nx=Math.sin(angle),nz=Math.cos(angle);
      return {x:radius*nx,z:radius*nz,nx,nz};
    }
    const d=Math.max(0,(a-rim)/(startAngle-rim))*samples[128].d;
    let lo=0,hi=128;
    while(hi-lo>1){const mid=(hi+lo)>>1;if(samples[mid].d<d)lo=mid;else hi=mid;}
    const p=samples[lo],q=samples[hi],u=(d-p.d)/(q.d-p.d);
    const [nx,,nz]=normalized(p.nx+u*(q.nx-p.nx),0,p.nz+u*(q.nz-p.nz));
    return {x:p.x+u*(q.x-p.x),z:p.z+u*(q.z-p.z),nx,nz};
  }
  // The finger bridge runs below the raised seats. Its tapered ends finish
  // inside the uncut lower stock of each shoulder, beneath the stone tips.
  const cols=28,rows=116,points:Vec3[]=[],normals:Vec3[]=[],indices:number[]=[];
  function point(u:number,t:number):Vec3 {
    const a=u*sides[u<0?1:0].startAngle;
    const q=Math.min(1,Math.max(0,(Math.abs(u)-.47)/.5)),blend=q*q*(3-2*q);
    const power=(v:number)=>Math.sign(v)*Math.abs(v)**.48;
    const r=radius-1.60+.11*blend+(.80-.53*blend)*(1+power(Math.sin(t)));
    return [r*Math.sin(a),(.90-.33*blend)*power(Math.cos(t)),r*Math.cos(a)];
  }
  for(let i=0;i<=rows;i++)for(let j=0;j<cols;j++){
    const u=2*i/rows-1,t=2*Math.PI*j/cols,k=i*cols+j,n=i*cols+(j+1)%cols;
    const l=point(u,t-.001),h=point(u,t+.001),p=point(u-.001,t),q=point(u+.001,t);
    const dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2],ex=h[0]-l[0],ey=h[1]-l[1],ez=h[2]-l[2];
    points.push(point(u,t));normals.push(normalized(ey*dz-ez*dy,ez*dx-ex*dz,ex*dy-ey*dx));
    if(i<rows)indices.push(k,n,k+cols,n,n+cols,k+cols);
  }
  for(let j=1;j<cols-1;j++){const k=rows*cols;indices.push(0,j+1,j,k,k+j,k+j+1);}
  b.metalMesh(points,normals,indices);
  return {rim,frame};
}
export type WorkshopCathedral=ReturnType<typeof workshopCathedral>;
