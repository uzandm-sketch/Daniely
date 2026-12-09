import type {Mounting} from "../orbit/model";
import {SettingBuilder} from "./builder";
import {metalComponents} from "./metal-components";

import {fairHiddenClaws} from "./fair-hidden-claws";

function seat(model:Mounting,cut:string) {
  const b=new SettingBuilder(model,cut),x=b.outline.map(p=>p[0]),y=b.outline.map(p=>p[1]);
  return {low:[Math.min(...x),Math.min(...y)],high:[Math.max(...x),Math.max(...y)],z:b.girdle,heel:b.bandRadius-1};
}

// Cross-sections locate the gap already reserved for each central claw.
function claws(model:Mounting,girdle:number,level:number) {
  const {groups,links}=metalComponents(model);
  const cuts=new Map<number,{lo:number[];hi:number[]}>();
  for(const [id,g] of groups)if(g.lo[2]>0 && g.hi[2]-g.lo[2]>1 && g.hi[2]>girdle)
    cuts.set(id,{lo:[Infinity,Infinity],hi:[-Infinity,-Infinity]});
  const v=model.metal;
  for(let i=0;i<model.indices.length;i+=3){
    const group=cuts.get(links[model.indices[i]]);if(!group)continue;
    for(let j=0;j<3;j++){
      const a=6*model.indices[i+j],b=6*model.indices[i+(j+1)%3];
      if((v[a+2]<level)===(v[b+2]<level))continue;
      const u=(level-v[a+2])/(v[b+2]-v[a+2]);
      for(let k=0;k<2;k++){
        const p=v[a+k]+u*(v[b+k]-v[a+k]);
        group.lo[k]=Math.min(group.lo[k],p);group.hi[k]=Math.max(group.hi[k],p);
      }
    }
  }
  const centres=new Map([...cuts].map(([id,g])=>[id,g.lo.map((n,i)=>(n+g.hi[i])/2)]));
  return {links,centres};
}

// Replace only the original central claw castings after the hidden row and
// its bearing have been seated. The central stone and the halo keep their CAD.
export function fitHiddenClaws(model:Mounting,original:Mounting,reference:Mounting,cut:string,haloStart:number):Mounting {
  const src=seat(reference,cut),dst=seat(original,cut);
  let lo=Infinity,hi=-Infinity;
  for(let i=haloStart+2;i<model.diamond.length;i+=6){
    lo=Math.min(lo,model.diamond[i]);hi=Math.max(hi,model.diamond[i]);
  }
  const row=(lo+hi)/2,rise=(dst.z-dst.heel)/(src.z-src.heel);
  const old=claws(original,dst.z,row),ref=claws(reference,src.z,src.z+(row-dst.z)/rise);
  const sx=(dst.high[0]-dst.low[0])/(src.high[0]-src.low[0]),sy=(dst.high[1]-dst.low[1])/(src.high[1]-src.low[1]);
  const offsets=new Map<number,number[]>();
  for(const [id,p] of ref.centres){
    const x=dst.low[0]+(p[0]-src.low[0])*sx,y=dst.low[1]+(p[1]-src.low[1])*sy;
    let best=Infinity,delta=[0,0];
    for(const q of old.centres.values()){
      const dx=q[0]-x,dy=q[1]-y,d=dx*dx+dy*dy;
      if(d<best){best=d;delta=[dx,dy];}
    }
    offsets.set(id,delta);
  }
  const indices:number[]=[],extra:number[]=[],lookup=new Map<number,number>();
  const reflected=model.reflectedShankIndices,remapped:[number,number]=[0,0];
  for(let i=0;i<model.indices.length;i+=3){
    if(reflected && i===reflected[0])remapped[0]=indices.length;
    if(reflected && i===reflected[1])remapped[1]=indices.length;
    const a=model.indices[i];
    if(!old.centres.has(old.links[a]))indices.push(a,model.indices[i+1],model.indices[i+2]);
  }
  if(reflected && reflected[1]===model.indices.length)remapped[1]=indices.length;
  const start=indices.length,first=model.metal.length/6;
  const vertices=new Map<number,number[]>();
  for(const id of offsets.keys())vertices.set(id,[]);
  for(let i=0;i<reference.indices.length;i++) {
    const id=reference.indices[i],offset=offsets.get(ref.links[id]);if(!offset)continue;
    let index=lookup.get(id);
    if(index===undefined) {
      const k=6*id,v=reference.metal,z=v[k+2],slope=z<src.z?rise:1;
      const height=dst.z+(z-src.z)*slope;
      const span=height<row ? row-dst.heel : row-(dst.z+.20);
      const t=Math.max(0,Math.min(1,1+(height-row)/span)),weight=t*t*(3-2*t);
      const derivative=6*t*(1-t)/span;
      const nx=v[k+3]/sx,ny=v[k+4]/sy,nz=v[k+5]/slope-derivative*(offset[0]*nx+offset[1]*ny),n=Math.hypot(nx,ny,nz)||1;
      index=first+extra.length/6;lookup.set(id,index);vertices.get(ref.links[id])!.push(index);
      extra.push(dst.low[0]+(v[k]-src.low[0])*sx+weight*offset[0],dst.low[1]+(v[k+1]-src.low[1])*sy+weight*offset[1],
        height,nx/n,ny/n,nz/n);
    }
    indices.push(index);
  }
  const metal=new Float32Array(model.metal.length+extra.length);metal.set(model.metal);metal.set(extra,model.metal.length);
  const Index=metal.length/6>65536?Uint32Array:Uint16Array;
  const finished={...model,metal,indices:Index.from(indices),clawIndexStart:start,clawVertexStart:first,
    reflectedShankIndices:reflected?remapped:undefined};
  if(cut!=="round")fairHiddenClaws(finished,vertices,row,dst.z,original.diamond);
  return finished;
}
