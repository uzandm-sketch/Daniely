import type {Mounting} from "../orbit/model";
import {SettingBuilder, type Vec3} from "./builder";
import {shoulderStart} from "./accents";
import {metalComponents} from "./metal-components";
import template from "./workshop-pave-section.json";

import type {WorkshopCathedral} from "./workshop-cathedral";

type Section = typeof template.cell;
const pitch = template.pitch;
const diameter = template.diameter;
const girdle = -.215;
const count = 9;
const tau = 2 * Math.PI;

function decode(values: Section) {
  const words = (s:string) => Uint8Array.from(atob(s), byte => byte.charCodeAt(0)).buffer;
  return {points: new Int16Array(words(values.position)), faces: new Uint16Array(words(values.indices)),
    left: values.left, right: values.right};
}
const cell = decode(template.cell), end = decode(template.end);

type Bank = {index:number; phase:number}[];
const bankPhase = (y:number,h:number) => (Math.atan2(h + 1.06,y) + tau) % tau;

// Keep the selected solitaire's head and its original finish groups. Both
// lengths of plain shank are swept from the actual end of the pavé below.
function retainHead(base:Mounting) {
  const {links,groups} = metalComponents(base);
  const faces:number[]=[];
  const railFaces:number[] = [], clawFaces:number[] = [];
  const polished = base.studioPolishIndices;
  for(let i=0;i<base.indices.length;i+=3) {
    const a=base.indices[i],b=base.indices[i+1],c=base.indices[i+2];
    if(groups.get(links[a])!.lo[2]<0)continue;
    const group = polished && i>=polished[0] && i<polished[1] ? railFaces :
      base.clawIndexStart!==undefined && i>=base.clawIndexStart ? clawFaces : faces;
    group.push(a,b,c);
  }
  return {faces,railFaces,clawFaces};
}

export function workshopShoulder(b:SettingBuilder,source:Mounting=b.base,cathedral?:WorkshopCathedral):{base:Mounting;first:number} {
  const radius=b.bandRadius;
  const terminal=end.points[3*end.right[0]]*.0001*.995;
  const first=cathedral ? cathedral.rim+terminal/radius : Math.max(16.5*Math.PI/180,shoulderStart(b,diameter));
  const {faces,railFaces,clawFaces}=retainHead(source);
  const points:number[]=[],sourceCount=source.metal.length/6;
  // All additional faces are oriented as the right-hand (s, transverse, radial)
  // frame. Reverse a reflected strip once to keep the two shoulders symmetric.
  function stitch(a:Bank,c:Bank,side:number) {
    let i=0,j=0;
    while(i<a.length || j<c.length) {
      const current=a[i%a.length].index,next=c[j%c.length].index;
      const ai=i===a.length?Infinity:i+1===a.length?a[0].phase+tau:a[i+1].phase;
      const cj=j===c.length?Infinity:j+1===c.length?c[0].phase+tau:c[j+1].phase;
      const tri=ai<=cj?[current,a[++i%a.length].index,next]:[current,c[++j%c.length].index,next];
      if(side<0)tri.reverse();
      faces.push(...tri);
    }
  }
  function contour(indices:number[],shape:typeof cell,origin:number):Bank {
    const loop=indices.map(k=>({index:origin+k,
      phase:bankPhase(shape.points[3*k+1]*.0001,shape.points[3*k+2]*.0001)}));
    const cut=loop.findIndex((p,i)=>p.phase<loop[(i+loop.length-1)%loop.length].phase-Math.PI);
    const ordered=cut>0?[...loop.slice(cut),...loop.slice(0,cut)]:loop;
    // Some U-cuts overhang very slightly. Preserve their edge connectivity.
    for(let i=1;i<ordered.length;i++)ordered[i].phase=Math.max(ordered[i-1].phase,ordered[i].phase);
    return ordered;
  }
  const firstPolishedFace = faces.length;
  for (const vertex of railFaces) faces.push(vertex);
  const firstNewFace=faces.length;
  const innerEnds:Bank[]=[],outerEnds:Bank[]=[];
  for(const side of [-1,1]) {
    let previous:Bank=[];
    for(let j=0;j<count;j++) {
      const shape=j===0||j===count-1?end:cell;
      const direction=j===0?-1:j===count-1||j%2?1:-1;
      const origin=sourceCount+points.length/6;
      for(let k=0;k<shape.points.length;k+=3) {
        // The few microns between adjacent scans are joined below with indexed faces.
        const s=shape.points[k]*.0001*.995*direction, y=shape.points[k+1]*.0001,h=shape.points[k+2]*.0001;
        const angle=side*(first+(j*pitch+s)/radius),r=radius+h;
        points.push(r*Math.sin(angle),y,r*Math.cos(angle),0,0,0);
      }
      for(let k=0;k<shape.faces.length;k+=3) {
        const flip=side*direction<0;
        faces.push(origin+shape.faces[k],origin+shape.faces[k+(flip?2:1)],origin+shape.faces[k+(flip?1:2)]);
      }
      const border=(ids:number[])=>contour(ids,shape,origin);
      const left=border(direction>0?shape.left:shape.right);
      const right=border(direction>0?shape.right:shape.left);
      if(j===0)innerEnds.push(left);
      else stitch(previous,left,side);
      previous=right;
    }
    outerEnds.push(previous);
  }
  // Join matching terminal loops in increasing angular order. The section
  // under the basket uses exactly the same sweep and polish as the palm.
  function sweep(from:Bank,to:Bank,start:number,arc:number) {
    const steps=Math.max(1,Math.ceil(arc*radius/.34));
    let last=from;
    for(let step=1;step<=steps;step++) {
      const angle=start+arc*step/steps;
      const next=step===steps ? to : from.map(p=>{
        const i=(p.index-sourceCount)*6;
        const r=Math.hypot(points[i],points[i+2]),index=sourceCount+points.length/6;
        points.push(r*Math.sin(angle),points[i+1],r*Math.cos(angle),0,0,0);
        return {index,phase:p.phase};
      });
      for(let i=0;i<last.length;i++) {
        const j=(i+1)%last.length;
        faces.push(last[i].index,last[j].index,next[i].index,last[j].index,next[j].index,next[i].index);
      }
      last=next;
    }
  }
  const inner=first-terminal/radius;
  const outer=first+((count-1)*pitch+terminal)/radius;
  if(cathedral) {
    for(const [side,loop] of innerEnds.entries())for(let i=1;i<loop.length-1;i++){
      const a=loop[i].index,c=loop[i+1].index;
      faces.push(loop[0].index,side?c:a,side?a:c);
    }
  } else sweep(innerEnds[0],innerEnds[1],-inner,2*inner);
  sweep(outerEnds[1],outerEnds[0],outer,tau-2*outer);
  splitFlankMidline(points,faces,firstNewFace,sourceCount,radius);
  const metal=finishSurface(source.metal,points,faces,firstNewFace,sourceCount);
  softenFlanks(metal,sourceCount,radius);
  if(cathedral)for(let k=6*sourceCount;k<metal.length;k+=6){
    const x=metal[k],z=metal[k+2],r=Math.hypot(x,z),q=cathedral.frame(Math.atan2(x,z));
    const radial=(x*metal[k+3]+z*metal[k+5])/r,along=(z*metal[k+3]-x*metal[k+5])/r;
    metal[k]=q.x+(r-radius)*q.nx;metal[k+2]=q.z+(r-radius)*q.nz;
    metal[k+3]=radial*q.nx+along*q.nz;metal[k+5]=radial*q.nz-along*q.nx;
  }
  const Index=metal.length/6>65536?Uint32Array:Uint16Array;
  const endPolishedFace = faces.length;
  for (const vertex of clawFaces) faces.push(vertex);
  return {base:{...source,metal,indices:Index.from(faces),
    clawIndexStart:clawFaces.length ? endPolishedFace : undefined,
    studioPolishIndices:railFaces.length ? [firstPolishedFace,firstNewFace] : undefined,
    reflectedShankIndices:[firstNewFace,endPolishedFace]},first};
}

// The scanned vertical walls can be one tall triangle. Insert a shared
// mid-height edge before crowning them so the real section reaches full width.
function splitFlankMidline(points:number[],faces:number[],firstFace:number,baseCount:number,radius:number) {
  const offsets=Float32Array.from({length:points.length/6},(_,i)=>
    Math.hypot(points[6*i],points[6*i+2])-radius+.80);
  const added=new Map<number,number>(),stride=baseCount+offsets.length;
  function midpoint(a:number,b:number) {
    const i=a-baseCount,j=b-baseCount;
    if(offsets[i]*offsets[j]>=0 ||
       points[6*i+1]*points[6*j+1]<.80*.80)return -1;
    const key=Math.min(a,b)*stride+Math.max(a,b),old=added.get(key);
    if(old!==undefined)return old;
    const t=offsets[i]/(offsets[i]-offsets[j]),index=baseCount+points.length/6;
    for(let axis=0;axis<3;axis++)points.push(points[6*i+axis]+t*(points[6*j+axis]-points[6*i+axis]));
    points.push(0,0,0);added.set(key,index);
    return index;
  }
  const originalEnd=faces.length;
  for(let f=firstFace;f<originalEnd;f+=3) {
    const ids=faces.slice(f,f+3),edges=ids.map((a,i)=>midpoint(a,ids[(i+1)%3]));
    const i=edges.findIndex((e,k)=>e>=0 && edges[(k+2)%3]<0);
    if(i<0)continue;
    const a=ids[i],b=ids[(i+1)%3],c=ids[(i+2)%3],m=edges[i],n=edges[(i+1)%3];
    faces[f]=a;faces[f+1]=m;faces[f+2]=c;
    if(n<0)faces.push(m,b,c);
    else faces.push(m,b,n,m,n,c);
  }
}

// A shallow crown on the two polished flanks keeps a moving studio reflection
// on a soft-square section. Apply the inverse-transpose of the same local warp
// to the normals, including sparse scan triangles along the straight walls.
function softenFlanks(metal:Float32Array,first:number,radius:number) {
  for(let i=first*6;i<metal.length;i+=6) {
    const y=metal[i+1],r=Math.hypot(metal[i],metal[i+2]);
    const x=metal[i]/r,z=metal[i+2]/r,height=r-radius,sign=Math.sign(y);
    let nx=metal[i+3],ny=metal[i+4],nz=metal[i+5];
    // Use the continuous turned surface wherever a scan triangle belongs to
    // the bore or the flank. Keep the independent normals of all setting cuts.
    const side=Math.max(0,Math.abs(y)-.70), low=Math.min(0,height+1.40);
    const profile=Math.hypot(side,low);
    if(profile>.16 && height<-.18) {
      const across=sign*side/profile, radial=low/profile;
      if(across*ny+radial*(x*nx+z*nz)>.84) {
        nx=radial*x;ny=across;nz=radial*z;
      }
    }
    const t=Math.min(1,Math.max(0,(Math.abs(y)-.54)/.36));
    const wall=t*t*(3-2*t),h=(height+.80)/.80;
    const dy=.078*h*h*6*t*(1-t)/.36,dr=sign*.156*h*wall/.80;
    metal[i+1]-=sign*.078*h*h*wall;
    ny/=1-dy;
    nx+=dr*ny*x;nz+=dr*ny*z;
    const length=Math.hypot(nx,ny,nz)||1;
    metal[i+3]=nx/length;metal[i+4]=ny/length;metal[i+5]=nz/length;
  }
}

// An STL cut leaves a crisp angle between the bright outside wall and the
// inner face of a U. Smoothing both into one vertex casts a dark triangle
// across the whole polished wall. Split the shading there while keeping
// the coincident vertices on the same physical edge.
function finishSurface(base:Float32Array, extra:number[], faces:number[], firstFace:number, firstVertex:number) {
  const points=new Float32Array(base.length+extra.length);
  points.set(base);points.set(extra,base.length);
  type Group={index:number; direction:Vec3; weighted:Vec3};
  const groups=new Map<number,Group[]>(),duplicates:number[]=[];
  let next=points.length/6;
  const dot=(a:number[],b:number[])=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  for(let i=firstFace;i<faces.length;i+=3) {
    const ids=faces.slice(i,i+3);
    const edges=ids.map((v,k)=>[0,1,2].map(axis=>points[6*ids[(k+1)%3]+axis]-points[6*v+axis]));
    const [u,v]=edges;
    const normal:Vec3=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const area=Math.hypot(...normal);
    if(area<1e-12)continue;
    for(let axis=0;axis<3;axis++)normal[axis]/=area;
    for(let k=0;k<3;k++) {
      const original=ids[k];
      if(original<firstVertex)continue;
      const list=groups.get(original) ?? [];
      let group=list.find(g=>dot(g.direction,normal)>.80);
      if(!group) {
        const index=list.length?next++:original;
        if(list.length)duplicates.push(original);
        group={index,direction:normal,weighted:[0,0,0]};
        list.push(group);groups.set(original,list);
      }
      const angle=Math.atan2(area,-dot(edges[(k+2)%3],edges[k]));
      for(let axis=0;axis<3;axis++)group.weighted[axis]+=angle*normal[axis];
      faces[i+k]=group.index;
    }
  }
  const metal=new Float32Array(6*next);
  metal.set(points);
  duplicates.forEach((id,i)=>metal.set(points.subarray(6*id,6*id+3),points.length+6*i));
  for(const list of groups.values())for(const {index,weighted} of list) {
    const length=Math.hypot(...weighted)||1;
    for(let j=0;j<3;j++)metal[index*6+j+3]=weighted[j]/length;
  }
  return metal;
}

export function setWorkshopStones(b:SettingBuilder,first:number,cathedral?:WorkshopCathedral) {
  const radius=b.bandRadius;
  for(const side of [-1,1]) for(let i=0;i<count;i++) {
    const angle=side*(first+i*pitch/radius);
    const normal:Vec3=[Math.sin(angle),0,Math.cos(angle)];
    const q=cathedral?.frame(angle);
    const centre:Vec3=q?[q.x+q.nx*girdle,0,q.z+q.nz*girdle]:[normal[0]*(radius+girdle),0,normal[2]*(radius+girdle)];
    b.gem(centre,1.50,q?[q.nx,0,q.nz]:normal);
  }
}
