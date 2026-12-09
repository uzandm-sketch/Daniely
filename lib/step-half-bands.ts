import asscherSource from "./asscher-band-facets.json";
import {SettingBuilder, type Vec2, type Vec3} from "./ring-studio/builder";
import type {Mounting} from "./orbit/model";

export type StepBandCut = "fan" | "asscher";
type Stone = {angle:number; turn:number; side:number; length:number; width:number};
type Triangle = [Vec3,Vec3,Vec3];
const tau=2*Math.PI, centreZ=3.3;
const ctPerCubicMm=3.52/200;
const asscher=asscherSource.asscher;
const asscherOutline:Vec2[]=[];
for(let i=0;i<asscher.outline.length;i+=2)asscherOutline.push([asscher.outline[i]/1000,asscher.outline[i+1]/1000]);
const asscherDepth=-Math.min(...asscher.points.filter((_,i)=>i%3===2))/1000;
const baguetteDepth=.95;
const localRadius=(cut:StepBandCut)=>.56+(cut==="asscher"?asscherDepth:baguetteDepth);
export const stepBandCameraMm=(cut:StepBandCut)=>localRadius(cut)*3.6/(11.26-56/tau);

function asscherFacets():Triangle[]{
  const point=(i:number):Vec3=>[asscher.points[3*i]/1000,asscher.points[3*i+1]/1000,asscher.points[3*i+2]/1000];
  const result:Triangle[]=[];
  for(let i=0;i<asscher.faces.length;i+=3)result.push([point(asscher.faces[i]),point(asscher.faces[i+1]),point(asscher.faces[i+2])]);
  return result;
}
const asscherStone=asscherFacets();
function baguetteFacets(length:number):Triangle[]{
  // Straight parallel sides, a rectangular table, parallel crown and pavilion
  // steps and a longitudinal keel. All levels are given in millimetres.
  const levels=[[.69,.91,.235],[.81,.947,.165],[.92,.98,.082],[1,1,.023],
      [1,1,-.024],[.81,.925,-.32],[.55,.82,-.58],[.25,.67,-.80]];
  const rings=levels.map(([x,y,z])=>[[-x,-y*length/2,z],[x,-y*length/2,z],[x,y*length/2,z],[-x,y*length/2,z]] as Vec3[]);
  const result:Triangle[]=[[rings[0][0],rings[0][1],rings[0][2]],[rings[0][0],rings[0][2],rings[0][3]]];
  for(let k=1;k<rings.length;k++) for(let j=0;j<4;j++) {
    const i=(j+1)%4,top=rings[k-1],bottom=rings[k];
    result.push([top[j],bottom[j],bottom[i]],[top[j],bottom[i],top[i]]);
  }
  const b=rings[rings.length-1],near:Vec3=[0,-length*.27,-baguetteDepth],far:Vec3=[0,length*.27,-baguetteDepth];
  result.push([b[0],near,b[1]],[b[1],near,far],[b[1],far,b[2]],[b[2],far,b[3]],[b[3],far,near],[b[3],near,b[0]]);
  return result;
}
function determinant(a:Vec3,b:Vec3,c:Vec3) {
  return a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]);
}
const baguetteCtPerMm=Math.abs(baguetteFacets(1).reduce((vol,[a,b,c])=>vol+determinant(a,b,c),0))/6*ctPerCubicMm;

export function stepBandLayout(cut:StepBandCut,size:number) {
  const finger=size/tau,radius=finger+localRadius(cut);
  const isFan=cut==="fan",nominal=isFan?2.30:4.12;
  const pairs=Math.max(2,Math.round((tau*.455*radius/nominal-1)/2));
  const half:Stone[]=[];
  for(let j=0;j<=pairs;j++) {
    const t=j/pairs;
    const width=isFan?2:3.5,length=isFan?4-1.5*t:3.5;
    const turn=isFan?.39*t:0,side=isFan?1.52*(1-t*t):0;
    const previous=half[j-1];
    let angle=0;
    if(previous){
      const middle=(turn+previous.turn)/2,diff=(turn-previous.turn)/2;
      const support=width*Math.cos(diff)+(length+previous.length)*Math.sin(diff)/2;
      // The adjacent baguettes are separated perpendicular to their facing
      // long edges. Account for their axial displacement along the curved row.
      const pitch=isFan?(support+.16+(side-previous.side)*Math.sin(middle))/Math.cos(middle):nominal;
      angle=previous.angle+2*Math.atan(pitch/(2*radius));
    }
    half.push({width,length,angle,turn,side});
  }
  const stones=[...half.slice(1).reverse().map(s=>({...s,angle:-s.angle,turn:-s.turn})),...half];
  const end=half[half.length-1];
  const projectedWidth=end.width*Math.cos(end.turn)+end.length*Math.sin(end.turn);
  const endAngle=end.angle+Math.atan((projectedWidth/2+(isFan?.19:.21))/radius);
  const totalCt=stones.reduce((ct,s)=>ct+(isFan?s.length*baguetteCtPerMm:asscher.carats),0);
  return {count:stones.length,totalCt,coverage:200*endAngle/tau,counts:{emerald:0,round:0},stones,radius,endAngle};
}

const around=(angle:number,r:number,y:number):Vec3=>[r*Math.sin(angle),y,centreZ+r*Math.cos(angle)];
function place(s:Stone,r:number,u:number,v:number,z:number):Vec3 {
  const ct=Math.cos(s.turn),st=Math.sin(s.turn),x=u*ct+v*st,y=s.side-u*st+v*ct;
  const a=Math.cos(s.angle),b=Math.sin(s.angle);
  return [x*a+(r+z)*b,y,centreZ+(r+z)*a-x*b];
}
function metalFace(b:SettingBuilder,a:Vec3,p:Vec3,c:Vec3,d:Vec3) {
  const x=p.map((v,i)=>v-a[i]),y=c.map((v,i)=>v-a[i]);
  const n:Vec3=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
  const l=Math.hypot(...n);if(l<1e-9)return;
  for(let i=0;i<3;i++)n[i]/=l;
  b.metalMesh([a,p,c,d],[n,n,n,n],[0,1,2,0,2,3]);
}
function octagonOffset(amount:number):Vec2[]{
  return asscherOutline.map(([x,y],i)=>{
    const edgeNormal=(a:Vec2,b:Vec2):Vec2=>{
      const dx=b[0]-a[0],dy=b[1]-a[1],h=Math.hypot(dx,dy);
      return [dy/h,-dx/h];
    };
    const prev=edgeNormal(asscherOutline[(i+7)%8],[x,y]),next=edgeNormal([x,y],asscherOutline[(i+1)%8]);
    const k=amount/(1+prev[0]*next[0]+prev[1]*next[1]);
    return [x+k*(prev[0]+next[0]),y+k*(prev[1]+next[1])];
  });
}
function bezel(b:SettingBuilder,s:Stone,radius:number){
  // Parallel octagonal offsets preserve the same rim width on faces and corners.
  // The outer wall tapers to a pierced base below the stone bearing.
  const sections=[[-.105,.16],[-.06,.09],[-.015,.005],[-.085,-.18],[-.51,-1.03],[-.50,-1.12],[-.30,-1.12],[.155,-.28],[.20,-.11],[.20,.055],[.17,.115],[.115,.154],[.02,.173]];
  const loops=sections.map(([d,z])=>octagonOffset(d).map(([x,y])=>place(s,radius,x,y,z)));
  for(let j=0;j<loops.length;j++)for(let i=0;i<8;i++){
    const next=(i+1)%8,here=loops[j],there=loops[(j+1)%loops.length];
    metalFace(b,here[i],here[next],there[next],there[i]);
  }
}

const mixPoint=(a:Vec3,b:Vec3,t:number):Vec3=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
function bar(builder:SettingBuilder,left:Stone|undefined,right:Stone|undefined,r:number) {
  const a=left??right!,b=right??left!;
  const ax=left?1:-1.21,bx=right?-1:1.21;
  // The outer edge of a bearing projects over the neighbouring girdle. The
  // top is lightly bevelled; from the side the bar descends onto both rails.
  const section=[[-.12,-.86],[1.12,-.86],[1.09,-.32],[1.04,.04],[.90,.105],[.65,.134],[.35,.134],[.10,.105],[-.04,.04],[-.09,-.32]];
  const cross=(v:number)=>section.map(([t,z])=>{
    const lo=place(a,r,ax,(a.length/2+.045)*v,z);
    const hi=place(b,r,bx,(b.length/2+.045)*v,z);
    return mixPoint(lo,hi,t);
  });
  const low=cross(-1),high=cross(1);
  for(let i=0;i<section.length;i++){
    const j=(i+1)%section.length;
    metalFace(builder,low[i],high[i],high[j],low[j]);
  }
  for(let i=1;i<section.length-1;i++){
    metalFace(builder,low[0],low[i],low[i+1],low[i+1]);
    metalFace(builder,high[0],high[i+1],high[i],high[i]);
  }
}

function shoulders(builder:SettingBuilder,from:number,finger:number,axial:number,shoulderWidth:number,shoulderHeight:number) {
  const vertices:Vec3[]=[],normals:Vec3[]=[],faces:number[]=[];
  const rows=126,columns=28;
  for(let i=0;i<=rows;i++) {
    const angle=from+(tau-2*from)*i/rows,distance=Math.min(angle-from,tau-from-angle);
    const t=Math.max(0,Math.min(1,distance/.43)),blend=t*t*(3-2*t);
    const width=2.05+(shoulderWidth-2.05)*(1-blend),h=1.30+(shoulderHeight-1.30)*(1-blend),side=axial*(1-blend);
    for(let j=0;j<columns;j++) {
      const phase=tau*j/columns,cs=Math.cos(phase),sn=Math.sin(phase);
      // A gently rounded rectangular stock keeps a polished ledge and a broad inner face.
      const c=Math.sign(cs)*Math.pow(Math.abs(cs),.55),s=Math.sign(sn)*Math.pow(Math.abs(sn),.55);
      const ny=Math.sign(c)*Math.pow(Math.abs(c),2/.55-1)/width,nr=Math.sign(s)*Math.pow(Math.abs(s),2/.55-1)/h;
      const scale=Math.hypot(nr,ny);
      vertices.push(around(angle,finger+h*(s+1)/2,side+width*c/2));normals.push([nr*Math.sin(angle)/scale,ny/scale,nr*Math.cos(angle)/scale]);
      if(i<rows){const k=i*columns+j,l=i*columns+(j+1)%columns;faces.push(k,l,l+columns,k,l+columns,k+columns);}
    }
  }
  for(const i of [0,rows])for(let j=1;j<columns-1;j++) {
    const k=i*columns;
    if(i===0)faces.push(k,k+j+1,k+j);else faces.push(k,k+j,k+j+1);
  }
  builder.metalMesh(vertices,normals,faces);
}

export function buildStepBand(cut:StepBandCut,size:number):Mounting {
  const layout=stepBandLayout(cut,size),finger=size/tau,{stones,radius,endAngle}=layout;
  const isFan=cut==="fan";
  const seed=new Float32Array([0,0,0,0,0,1,1,0,0,0,0,1,0,1,0,0,0,1]);
  const b=new SettingBuilder({metal:new Float32Array(),indices:new Uint16Array(),diamond:seed},cut);
  for(const s of stones) for(const triangle of isFan?baguetteFacets(s.length):asscherStone){
    const points=triangle.map(p=>place(s,radius,...p));
    b.facet(points[0],points[1],points[2]);
  }
  if(isFan){
    for(let i=0;i<=stones.length;i++)bar(b,stones[i-1],stones[i],radius);
  }else{
    for(const s of stones)bezel(b,s,radius);
  }
  for(const sign of [-1,1]){
    const rail:Vec3[]=[];
    for(const s of stones){
      // Under-gallery contacts sit well below the table, leaving the pavilions exposed.
      const y=sign*(isFan?s.length*.31:1.16),z=isFan?-.74:-.98;
      for(const u of [-s.width*.47,0,s.width*.47])rail.push(place(s,radius,u,y,z));
    }
    b.tube(rail,isFan?.165:.18,false,12);
  }
  shoulders(b,endAngle-(isFan?.068:.061),finger,0,isFan?2.22:2.60,localRadius(cut)-(isFan?.14:.68));
  const result=b.finish();result.diamond=result.diamond.slice(seed.length);
  result.ringEngraving=true;result.bandShank=[finger,1.30,2.05];
  return result;
}
