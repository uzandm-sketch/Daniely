import {masterBandBore} from "./half-band";

const radians=(degrees:number)=>degrees*Math.PI/180;
function ease(from:number,to:number,value:number){
 const t=Math.max(0,Math.min(1,(value-from)/(to-from)));
 return t*t*(3-2*t);
}

type Section={part:number;offset:number;turn:number;referenceTurn:number};
type Point=[number,number,number,number];

// Copy the 3.6 mm shared and terminal prongs as solids with uniform scale.
// The same stock as the lower shank continues into the foot of each end
// setting. Only the buried junction blends into the calibre-scaled gallery.
export function calibreSection(section:Section,finger:number,scale:number,root:number,referenceRoot:number,widthFactor:number,depthFactor:number){
 const {part,offset,turn,referenceTurn}=section;
 const pegAngle=radians(part===0?9.5:part===1?66.5:-66.5);
 const halfCell=radians(9.5);
 const pegDirection=offset+pegAngle*turn;
 const pegCos=Math.cos(pegDirection),pegSin=Math.sin(pegDirection);
 const referenceAxis=referenceRoot*Math.cos(halfCell*referenceTurn);
 const axis=root*Math.cos(halfCell*turn);
 function project(angle:number,r:number,side:number):Point{
  const heightFromBore=r-masterBandBore;
  let stock=0;
  if(part!==0){
   const theta=Math.abs(angle);
   const bare=ease(radians(67.5),radians(70),theta);
   const underClaw=1-ease(0,2.02,heightFromBore);
   const edge=1-ease(1.30,2.60,heightFromBore);
   stock=ease(radians(60),radians(65),theta)*(underClaw+(edge-underClaw)*bare);
  }
  const widthScale=scale+(widthFactor-scale)*stock;
  const direction=angle*turn+offset;
  const radius=finger+heightFromBore*scale;
  const sin=Math.sin(direction),cos=Math.cos(direction);
  let x=radius*sin,z=radius*cos;
  const offsetFromPeg=angle-pegAngle;
  const rigid=(1-ease(radians(4.6),radians(9.4),Math.abs(offsetFromPeg)))*ease(.45,1.05,heightFromBore);
  if(rigid>0){
   const a=offsetFromPeg*referenceTurn;
   const tangent=scale*r*Math.sin(a);
   const height=axis+scale*(r*Math.cos(a)-referenceAxis);
   x+=rigid*(height*pegSin+tangent*pegCos-x);
   z+=rigid*(height*pegCos-tangent*pegSin-z);
  }
  if(stock>0){
   // Cap the wall displacement above the outer stock surface to keep
   // the post round where it rises out of the shank.
   const wall=heightFromBore<=1.31?heightFromBore:1.31+.10*(1-Math.exp(-(heightFromBore-1.31)/.10));
   const stockRadius=radius+wall*(depthFactor-scale);
   x+=stock*(stockRadius*sin-x);
   z+=stock*(stockRadius*cos-z);
  }
  return [x,side*widthScale,z,widthScale];
 }
 // Transform the surface normal with the local derivative of the bend, so
 // reflections follow the blend between the rigid claw and its gallery.
 const eps=.00008;
 return (out:Float32Array,index:number,angle:number,r:number,y:number,tangent:number,ny:number,radial:number)=>{
  const p=project(angle,r,y);
  const a=project(angle+eps,r,y),b=project(angle-eps,r,y);
  const c=project(angle,r+eps,y),d=project(angle,r-eps,y);
  const inv=1/(2*eps);
  const xt=(a[0]-b[0])*inv,yt=(a[1]-b[1])*inv,zt=(a[2]-b[2])*inv;
  const xr=(c[0]-d[0])*inv,yr=(c[1]-d[1])*inv,zr=(c[2]-d[2])*inv;
  const normalY=ny/p[3];
  const along=tangent*r-normalY*yt;
  const across=radial-normalY*yr;
  const det=xt*zr-zt*xr;
  const nx=(along*zr-zt*across)/det,nz=(xt*across-along*xr)/det;
  const length=Math.hypot(nx,normalY,nz)||1;
  out[index]=p[0];out[index+1]=p[1];out[index+2]=p[2]+3.3;
  out[index+3]=nx/length;out[index+4]=normalY/length;out[index+5]=nz/length;
 };
}
