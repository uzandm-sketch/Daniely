import type {Mounting} from "./orbit/model";
import type {riviereLayout,RiviereLink} from "./riviere";

type XYZ = [number,number,number];
type Frame = {position:XYZ; tangent:XYZ; across:XYZ; normal:XYZ};
const tau=2*Math.PI;

// Measure the arc around the oval so every hinge advances by its pitch in mm.
function strandFrame(length:number, necklace:boolean) {
  const a=necklace ? .72 : 1, b=necklace ? 1 : .79;
  const n=720, arc=[0];
  for(let i=1;i<=n;i++){
    const t=tau*(i-.5)/n;
    arc.push(arc[i-1]+tau/n*Math.hypot(a*Math.cos(t),b*Math.sin(t)));
  }
  const radius=length/arc[n];
  const renderScale=14.3/(radius*Math.max(a,b)+1.8);
  function frame(distance:number):Frame {
    const fraction=((distance/length+.5)%1+1)%1;
    const at=fraction*arc[n];
    let low=0,high=n;
    while(low+1<high){const mid=(low+high)>>1; if(arc[mid]<=at)low=mid;else high=mid}
    const t=tau*(low+(at-arc[low])/(arc[low+1]-arc[low]))/n;
    const s=Math.sin(t),c=Math.cos(t);
    const speed=Math.hypot(a*c,b*s),u=a*c/speed,v=b*s/speed;
    if (necklace) return {position:[a*s*radius,0,-b*c*radius],tangent:[u,0,v],across:[-v,0,u],normal:[0,-1,0]};
    return {position:[a*s*radius,-b*c*radius,0],tangent:[u,v,0],across:[0,0,1],normal:[v,-u,0]};
  }
  return {frame,renderScale};
}

// A chamfered box clasp with a hinged safety catch on its outer face.
function makeClasp(length:number,width:number) {
  const positions:number[]=[], indices:number[]=[];
  function block(l:number,w:number,h:number,x:number,y:number,z:number) {
    const rings = [[-h/2,.86],[-h*.29,1],[h*.29,1],[h/2,.86]];
    const start=positions.length/6;
    for(let j=0;j<rings.length;j++){
      const [height,f]=rings[j];
      const corners=[[-.5,-.33],[-.43,-.5],[.43,-.5],[.5,-.33],[.5,.33],[.43,.5],[-.43,.5],[-.5,.33]];
      for(const [cx,cy] of corners){
        const nx=cx*w/l,ny=cy,nz=j===0?-.75:j===3?.75:0,norm=Math.hypot(nx,ny,nz);
        positions.push(x+cx*l*f,y+cy*w*f,z+height,nx/norm,ny/norm,nz/norm);
      }
    }
    for(let j=0;j<3;j++)for(let k=0;k<8;k++){
      const i=start+j*8+k,next=start+j*8+(k+1)%8;
      indices.push(i,next,next+8,i,next+8,i+8);
    }
    for(let k=1;k<7;k++)indices.push(start,start+k+1,start+k,start+24,start+24+k,start+24+k+1);
  }
  block(length,width,width*.48,0,0,-width*.22);
  block(length*.62,width*.20,width*.15,0,width*.36,width*.054);
  block(length*.15,width*.37,width*.16,-length*.23,width*.34,width*.06);
  return {metal:new Float32Array(positions),indices:new Uint16Array(indices),diamond:new Float32Array()};
}
export function buildRiviere(layout:ReturnType<typeof riviereLayout>,masters:Partial<Record<RiviereLink,Mounting>>):Mounting {
  const {frame,renderScale}=strandFrame(layout.length,layout.necklace);
  let distance=layout.clasp/2;
  const parts=layout.links.map(link=>{
    const pitch=link.pitch*layout.spacing;
    const at=frame(distance+pitch/2);
    distance+=pitch;
    return {model:masters[link.key]!,scale:link.scale,at};
  });
  parts.push({model:makeClasp(layout.clasp,layout.links[0].scale*3),scale:1,at:frame(0)});
  const lengthOf=(field:"metal"|"diamond"|"indices")=>parts.reduce((n,p)=>n+p.model[field].length,0);
  const metal=new Float32Array(lengthOf("metal")), diamond=new Float32Array(lengthOf("diamond"));
  const indices=metal.length/6>65535?new Uint32Array(lengthOf("indices")):new Uint16Array(lengthOf("indices"));
  let m=0,d=0,k=0;
  for(const {model,scale,at:{position,tangent,across,normal}} of parts){
    for(const index of model.indices)indices[k++]=m/6+index;
    for(const [src,dst,start] of [[model.metal,metal,m],[model.diamond,diamond,d]] as const){
      for(let i=0;i<src.length;i+=6){
        const j=start+i;
        for(let a=0;a<3;a++){
          dst[j+a]=renderScale*(position[a]+scale*(tangent[a]*src[i]+across[a]*src[i+1]+normal[a]*src[i+2]))+(a===2?3.3:0);
          dst[j+3+a]=tangent[a]*src[i+3]+across[a]*src[i+4]+normal[a]*src[i+5];
        }
      }
    }
    m+=model.metal.length; d+=model.diamond.length;
  }
  return {metal,diamond,indices};
}
