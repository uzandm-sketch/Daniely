import type {HaloSeat} from "../orbit/halo-finish";
import type {Mounting} from "../orbit/model";

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];
const add = (a:Vec3,b:Vec3):Vec3 => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub = (a:Vec3,b:Vec3):Vec3 => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const scale = (v:Vec3,s:number):Vec3 => [v[0]*s,v[1]*s,v[2]*s];
const dot = (a:Vec3,b:Vec3) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a:Vec3,b:Vec3):Vec3 => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = (v:Vec3) => scale(v,1/(Math.hypot(...v)||1));
const perpendicular = (v:Vec3) => unit(cross(v,Math.abs(v[2])<.85?[0,0,1]:[0,1,0]));
const tau = 2*Math.PI;

// The widest horizontal facet loop is the actual girdle, including the heart cleft.
function girdleLoop(gem:Float32Array) {
  const levels = new Map<number,Map<string,Vec2>>();
  for(let i=0;i<gem.length;i+=6) {
    const x=gem[i],y=gem[i+1],z=Math.round(gem[i+2]*1000);
    let loop=levels.get(z);
    if(!loop) {loop=new Map();levels.set(z,loop);}
    loop.set(Math.round(x*10000)+","+Math.round(y*10000),[x,y]);
  }
  const loops=[...levels].map(([height,points])=>{
    const vertices=[...points.values()].sort((a,b)=>Math.atan2(a[1],a[0])-Math.atan2(b[1],b[0]));
    const area=vertices.reduce((sum,a,i)=>{const b=vertices[(i+1)%vertices.length];return sum+a[0]*b[1]-b[0]*a[1];},0)/2;
    return {height:height/1000,vertices,area};
  }).sort((a,b)=>b.area-a.area);
  const widest=loops[0];
  const edges=loops.filter(loop=>loop.area>=widest.area*.997);
  return {outline:widest.vertices,lowerGirdle:Math.min(...edges.map(edge=>edge.height)),girdle:edges.reduce((sum,edge)=>sum+edge.height,0)/edges.length};
}

export class SettingBuilder {
  readonly base:Mounting;
  readonly cut:string;
  readonly outline:Vec2[];
  readonly girdle:number;
  readonly lowerGirdle:number;
  readonly bandRadius:number;
  readonly bandWidth:number;
  private metal:number[]=[];
  private editedBaseMetal?:Float32Array;
  private elements:number[]=[];
  private stones:number[]=[];
  private haloFaces?:HaloSeat[];
  private centerOffset=0;
  private masks:((x:number,y:number,z:number)=>boolean)[]=[];

  constructor(base:Mounting,cut:string) {
    this.base=base;
    this.cut=cut;
    const {outline,girdle,lowerGirdle}=girdleLoop(base.diamond);
    this.outline=outline;
    this.girdle=girdle;
    this.lowerGirdle=lowerGirdle;
    let radius=0,halfWidth=0;
    for(let i=0;i<base.metal.length;i+=6) {
      const x=base.metal[i],y=base.metal[i+1],z=base.metal[i+2];
      if(z>0) continue;
      radius=Math.max(radius,Math.hypot(x,z));
      halfWidth=Math.max(halfWidth,Math.abs(y));
    }
    this.bandRadius=radius;
    this.bandWidth=halfWidth*2;
  }

  // Only a composed setting can edit this copy. The shared solitaire asset
  // continues to supply the original gallery section for stone placement.
  editBaseMetal() {return this.editedBaseMetal ??= this.base.metal.slice();}

  keepMetal(test:(x:number,y:number,z:number)=>boolean) {this.masks.push(test);}
  shiftCenterZ(delta:number) {this.centerOffset+=delta;}

  metalMesh(points:Vec3[],normals:Vec3[],indices:number[]) {
    const start=(this.base.metal.length+this.metal.length)/6;
    for(let i=0;i<points.length;i++) this.metal.push(...points[i],...normals[i]);
    for(const index of indices) this.elements.push(start+index);
  }

  tube(points:Vec3[],radius:number|number[],closed=false,sides=8) {
    if(points.length<2) return;
    const rings=points.length,verts:Vec3[]=[],normals:Vec3[]=[],indices:number[]=[];
    let across:Vec3|undefined;
    for(let i=0;i<rings;i++) {
      const prev=points[i===0?(closed?rings-1:0):i-1];
      const next=points[i===rings-1?(closed?0:i):i+1];
      const tangent=unit(sub(next,prev));
      // A transported frame avoids flips when a curved prong crosses vertical.
      across=across?unit(sub(across,scale(tangent,dot(across,tangent)))):perpendicular(tangent);
      if(Math.hypot(...across)<.5) across=perpendicular(tangent);
      const up=cross(tangent,across);
      const r=typeof radius==="number"?radius:radius[i];
      for(let j=0;j<sides;j++) {
        const a=tau*j/sides,n=add(scale(across,Math.cos(a)),scale(up,Math.sin(a)));
        verts.push(add(points[i],scale(n,r)));normals.push(n);
        if(closed||i+1<rings) {
          const k=i*sides+j,l=i*sides+(j+1)%sides;
          const m=((i+1)%rings)*sides+j,v=((i+1)%rings)*sides+(j+1)%sides;
          indices.push(k,l,v,k,v,m);
        }
      }
    }
    if(!closed) {
      const end=(rings-1)*sides;
      for(let j=1;j<sides-1;j++) indices.push(0,j+1,j,end,end+j,end+j+1);
    }
    this.metalMesh(verts,normals,indices);
  }

  bead(center:Vec3,radius:number) {
    const vertices:Vec3[]=[],normals:Vec3[]=[],indices:number[]=[];
    const sides=7,rings=4;
    for(let i=0;i<=rings;i++) for(let j=0;j<sides;j++) {
      const a=tau*j/sides,t=Math.PI*i/rings;
      const normal:Vec3=[Math.sin(t)*Math.cos(a),Math.sin(t)*Math.sin(a),Math.cos(t)];
      vertices.push(add(center,scale(normal,radius)));normals.push(normal);
      if(i<rings) {
        const k=i*sides+j,l=i*sides+(j+1)%sides;
        if(i) indices.push(k,k+sides,l);
        if(i<rings-1) indices.push(l,k+sides,l+sides);
      }
    }
    this.metalMesh(vertices,normals,indices);
  }

  facet(a:Vec3,b:Vec3,c:Vec3) {
    const n=unit(cross(sub(b,a),sub(c,a)));
    this.stones.push(...a,...n,...b,...n,...c,...n);
  }

  gem(center:Vec3,diameter:number,normal:Vec3=[0,0,1]) {
    const z=unit(normal),x=perpendicular(z),y=cross(z,x);
    const point=(r:number,angle:number,height:number)=>add(center,
      add(scale(z,height*diameter),add(scale(x,r*diameter*Math.cos(angle)),scale(y,r*diameter*Math.sin(angle)))));
    const sides=8, tip=point(0,0,-.41), tableCenter=point(0,0,.155);
    const table:Vec3[]=[],stars:Vec3[]=[],girdle:Vec3[]=[];
    for(let j=0;j<sides;j++) {
      const angle=tau*j/sides;
      table.push(point(.277,angle,.155));stars.push(point(.39,angle+Math.PI/sides,.093));
      girdle.push(point(.5,angle,0),point(.5,angle+Math.PI/sides,0));
    }
    for(let j=0;j<sides;j++) {
      const k=(j+1)%sides,g=girdle[2*j],h=girdle[2*j+1],next=girdle[2*k];
      this.facet(tableCenter,table[j],table[k]);
      this.facet(table[j],stars[j],table[k]);
      this.facet(table[j],g,stars[j]);this.facet(g,h,stars[j]);
      this.facet(stars[j],h,next);this.facet(stars[j],next,table[k]);
      this.facet(g,tip,h);this.facet(h,tip,next);
    }
  }

  haloGem(center:Vec3,diameter:number) {
    const first=(this.base.diamond.length+this.stones.length)/18;
    this.gem(center,diameter);
    const end=(this.base.diamond.length+this.stones.length)/18;
    const rotation=Math.atan2(center[1],center[0]);
    const seat={x:center[0],y:center[1],cosine:Math.cos(rotation)/diameter,sine:Math.sin(rotation)/diameter};
    const faces=this.haloFaces ??= [];
    faces.length=end;
    faces.fill(seat,first,end);
  }

  get diamondLength() {return this.base.diamond.length+this.stones.length;}

  finish():Mounting {
    const base=this.base,retained:number[]=[];
    if(this.masks.length) {
      for(let i=0;i<base.indices.length;i+=3) {
        const a=base.indices[i]*6,b=base.indices[i+1]*6,c=base.indices[i+2]*6,m=base.metal;
        const x=(m[a]+m[b]+m[c])/3,y=(m[a+1]+m[b+1]+m[c+1])/3,z=(m[a+2]+m[b+2]+m[c+2])/3;
        if(this.masks.every(keep=>keep(x,y,z))) retained.push(a/6,b/6,c/6);
      }
    }
    const original=this.masks.length?retained:base.indices;
    const metal=new Float32Array(base.metal.length+this.metal.length);
    metal.set(this.editedBaseMetal ?? base.metal);metal.set(this.metal,base.metal.length);
    const IndexArray=metal.length/6>65536?Uint32Array:Uint16Array;
    const indices=new IndexArray(original.length+this.elements.length);
    indices.set(original);indices.set(this.elements,original.length);
    const diamond=new Float32Array(base.diamond.length+this.stones.length);
    diamond.set(base.diamond);diamond.set(this.stones,base.diamond.length);
    if(this.centerOffset) for(let i=2;i<base.diamond.length;i+=6) diamond[i]+=this.centerOffset;
    return {metal,indices,diamond,haloFaces:this.haloFaces};
  }
}
