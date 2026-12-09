import {inflateModelDelivery} from "./orbit/delivery-compression";
import type {HaloSeat} from "./orbit/halo-finish";
import type {Mounting} from "./orbit/model";
import {halfBandEstimate,halfBandShank,halfBandStoneRadius,masterBandBore,masterBandCalibre,masterBandWidth,masterBandThickness} from "./half-band";
import {calibreSection} from "./demi-tour-calibre";
type Part={p:Int16Array,idx:Uint16Array};
const rad=(x:number)=>x*Math.PI/180;
export function parseMesh(data:ArrayBuffer):{parts:Part[];gem:Float32Array;crown?:ImageData}{
 const bytes=new Uint8Array(data);
 const raw=bytes[0]===31&&bytes[1]===139?inflateModelDelivery(bytes):bytes;
 const view=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
 let offset=4;
 const i32=()=>{const x=view.getUint32(offset,true);offset+=4;return x};
 if(String.fromCharCode(...raw.slice(0,4))!=='ALV1')throw Error('invalid mesh');
 const parts:Part[]=[];
 for(let k=0;k<4;k++){
  const length=i32(), n=i32();
  const p=Int16Array.from({length:length*6},()=>{const v=view.getInt16(offset,true);offset+=2;return v});
  const idx=Uint16Array.from({length:n},()=>{const v=view.getUint16(offset,true);offset+=2;return v});
  parts.push({p,idx});
 }
 const n=i32(),gem=Float32Array.from({length:n*6},()=>{const v=view.getFloat32(offset,true);offset+=4;return v});
 if(offset!==raw.byteLength)throw Error('corrupt mesh');
 return {parts,gem};
}
export function buildRing(geometry:ReturnType<typeof parseMesh>,size:number,mm:number):Mounting{
 const {count:n,pitch:step,referencePitch}=halfBandEstimate(mm,String(size));
 const dr=(size-56)/(2*Math.PI),finger=size/(2*Math.PI),scale=mm/masterBandCalibre;
 const root=halfBandStoneRadius(size,mm),referenceRoot=halfBandStoneRadius(56,masterBandCalibre);
 const lim=step*(n-1)/2,shoulder=mm===masterBandCalibre?rad(21):rad(21)*step/referencePitch;
 const b=(Math.PI-lim-shoulder)/rad(102),sk=shoulder/rad(21);
 const {width,thickness}=halfBandShank(mm);
 const widthFactor=width/masterBandWidth,depthFactor=thickness/masterBandThickness;
 const {parts,gem}=geometry;
 const sections:Array<[number,number,number]>=Array.from({length:n-1},(_,i)=>[0,i*step-lim,step/rad(19)]);
 sections.push([1,lim-rad(57)*sk,sk],[2,-lim+rad(57)*sk,sk],[3,Math.PI*(1-b),b]);
 const nv=sections.reduce((p,[j])=>p+parts[j].p.length,0);
 const ni=sections.reduce((p,[j])=>p+parts[j].idx.length,0);
 const metal=new Float32Array(nv),indices=nv/6>65535 ? new Uint32Array(ni) : new Uint16Array(ni);
 let v=0,f=0;
 for(const [j,offset,multiplier] of sections){
  const {p,idx}=parts[j], start=v/6;
  const fit=mm!==masterBandCalibre&&j!==3 ? calibreSection(
   {part:j,offset,turn:multiplier,referenceTurn:j===0?referencePitch/rad(19):1},
   finger,scale,root,referenceRoot,widthFactor,depthFactor
  ):undefined;
  for (let i=0;i<p.length;i+=6){
   const x=p[i]/2048,y=p[i+1]/2048,z=p[i+2]/2048,r=Math.hypot(x,z),old=Math.atan2(x,z);
   const oa=Math.cos(old),ob=Math.sin(old);
   const tangent=(p[i+3]*oa-p[i+5]*ob)/32760,radial=(p[i+3]*ob+p[i+5]*oa)/32760,yn=p[i+4]/32760;
   if(fit){
    fit(metal,v,old,r,y,tangent,yn,radial);v+=6;
   }else{
    const a=(j===3&&old<0?old+2*Math.PI:old)*multiplier+offset,c=Math.cos(a),s=Math.sin(a);
    const master=mm===masterBandCalibre;
    const radius=master?r+dr:finger+(r-masterBandBore)*depthFactor;
    const tang=master?tangent/multiplier:tangent*r/(radius*multiplier);
    const rn=radial/depthFactor,sideNormal=yn/widthFactor,norm=Math.hypot(tang,rn,sideNormal)||1;
    metal[v++]=radius*s;metal[v++]=y*widthFactor;metal[v++]=radius*c+3.3;
    metal[v++]=(tang*c+rn*s)/norm;metal[v++]=sideNormal/norm;metal[v++]=(rn*c-tang*s)/norm;
   }
  }
  for(const i of idx)indices[f++]=start+i;
 }
 const diamond=new Float32Array(gem.length*n),k=mm/6.5;
 const seats:HaloSeat[]=[],facesPerStone=gem.length/18;
 let a=0;
 // Independent clocking of the round cuts breaks repeated facet reflections.
 for(let j=0;j<n;j++){
  const t=(j-(n-1)/2)*step,c=Math.cos(t),s=Math.sin(t),u=(j*2.3999632)%(2*Math.PI),cs=Math.cos(u),ss=Math.sin(u);
  if(geometry.crown){
   // Stagger the eightfold pattern of the photographed crown by 17.19°
   // modulo 45° to separate the dark arrows on adjacent stones.
   const photoTurn=j*(135+17.19)*Math.PI/180;
   const seat={x:root*s,y:0,cosine:Math.cos(photoTurn)/mm,sine:Math.sin(photoTurn)/mm,band:{z:root*c+3.3,nx:s,nz:c}};
   for(let f=0;f<facesPerStone;f++)seats.push(seat);
  }
  for(let i=0;i<gem.length;i+=6){
   const x=k*(gem[i]*cs-gem[i+1]*ss),y=k*(gem[i]*ss+gem[i+1]*cs),z=k*gem[i+2]+root;
   const nx=gem[i+3]*cs-gem[i+4]*ss,ny=gem[i+3]*ss+gem[i+4]*cs,nz=gem[i+5];
   diamond[a++]=x*c+z*s;diamond[a++]=y;diamond[a++]=z*c-x*s+3.3;
   diamond[a++]=nx*c+nz*s;diamond[a++]=ny;diamond[a++]=nz*c-nx*s;
  }
 }
 return {metal,indices,diamond,bandShank:[finger,thickness,width],haloFaces:geometry.crown?seats:undefined,haloCrown:geometry.crown};
}
