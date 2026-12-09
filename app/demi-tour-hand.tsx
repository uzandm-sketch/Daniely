"use client";
import {buildFancyHalfRing} from "../lib/fancy-half-mesh";
import {fancyHalfCameraMm} from "../lib/fancy-half-layout";
import type {FancyHalfCut} from "../lib/fancy-half";
import {useEffect,useRef,useState} from "react";
import {handTileWidth as width,handTileHeight as height,handRenderWidth as renderWidth,handPixelsPerMm,handCoverage} from "../lib/demi-tour-hand-fit";
import {demiTourCameraRadius} from "../lib/demi-tour-studio";
import {buildRing} from "../lib/demi-tour-mesh";
import {loadDemiTourMesh,loadDemiTourRoom} from "../lib/demi-tour-assets";
import {halfBandTone,type HalfBandMetal} from "../lib/half-band";
import {cameraBasis} from "../lib/orbit/model";
import {createSoftware} from "../lib/orbit/software";
import {bandGoldPalette} from "../lib/orbit/demi-tour-polish";

const basis=cameraBasis(0,1.47);
const cache=new Map<string,ImageData>();

async function wornTile(size:string,mm:number,gold:HalfBandMetal,cut?:FancyHalfCut){
 const key=[cut,size,mm,gold].join("-");
 const hit=cache.get(key);
 if(hit)return hit;
 const [room,geometry]=await Promise.all([loadDemiTourRoom(),loadDemiTourMesh("worn")]);
 const model=cut?buildFancyHalfRing(geometry,Number(size),cut,mm):buildRing(geometry,Number(size),mm);
 // Remove the underside of the mounting concealed behind the finger.
 const visible=[];
 for(let i=0;i<model.indices.length;i+=3){
  const a=model.indices[i],b=model.indices[i+1],c=model.indices[i+2];
  if((model.metal[a*6+2]+model.metal[b*6+2]+model.metal[c*6+2])/3>3.3)visible.push(a,b,c);
 }
 const canvas=document.createElement("canvas");
 canvas.width=canvas.height=renderWidth;
 const ctx=canvas.getContext("2d",{willReadFrequently:true});
 if(!ctx)throw Error("Canvas");
 const renderer=createSoftware(ctx,room,bandGoldPalette,undefined,undefined,halfBandTone);
 const pxPerMm=handPixelsPerMm(size);
 const seatRadius=demiTourCameraRadius(size,cut?fancyHalfCameraMm(cut,mm):mm);
 try{
  renderer.setModel({...model,indices:Uint32Array.from(visible)});
  renderer.draw(basis,gold==="yellow"?0:gold==="white"?1:2,false,{
   scale:pxPerMm*34/renderWidth,x:0,y:pxPerMm*basis[5]*seatRadius/renderWidth
  });
  const tile=ctx.getImageData((renderWidth-width)/2,(renderWidth-height)/2,width,height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   tile.data[4*(y*width+x)+3]*=handCoverage(x,y);
  }
  if(cache.size>=18)cache.delete(cache.keys().next().value!);
  cache.set(key,tile);
  return tile;
 }finally{renderer.dispose();}
}

function RenderedHand({size,mm,gold,alt,cut}:{
 size:string;mm:number;gold:HalfBandMetal;alt:string;cut?:FancyHalfCut
}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const [failure,setFailure]=useState(false);
 useEffect(()=>{
  let active=true;
  const ctx=canvas.current?.getContext("2d");
  ctx?.clearRect(0,0,width,height);setFailure(false);
  const paint=()=>wornTile(size,mm,gold,cut).then(tile=>{if(active){ctx?.putImageData(tile,0,0);setFailure(false);}})
   .catch(()=>{if(active)setFailure(true);});
  void paint();window.addEventListener("online",paint);
  return ()=>{active=false;window.removeEventListener("online",paint);};
 },[size,mm,gold,cut]);
 return <span className="demi-tour-hand" role="img" aria-label={alt}>
  <canvas ref={canvas} width={width} height={height} aria-hidden="true" className="demi-tour-hand-ring"/>
  {failure&&alt&&<span className="band-image-message">{alt}</span>}
 </span>;
}

export default function DemiTourHand({size,mm,gold,alt,cut}:{
 size:string;mm:number;gold:HalfBandMetal;alt:string;cut?:FancyHalfCut
}){
 if(!cut&&mm===3.3&&size==="56"){
  return <span className="demi-tour-hand" role="img" aria-label={alt}
   style={{backgroundImage:`url(/images/demi-tour/hand-v3/33-56-${gold}.webp?v=ogive-1)`}}/>;
 }
 if(!cut&&mm===3.6&&size==="56"){
  return <span className="demi-tour-hand" role="img" aria-label={alt}>
   <span aria-hidden="true" className="demi-tour-hand-ring" style={{backgroundImage:`url(/images/demi-tour/hand-v3/36-56-${gold}.webp?v=ogive-1)`,backgroundSize:"cover"}}/>
  </span>;
 }
 return <RenderedHand cut={cut} size={size} mm={mm} gold={gold} alt={alt}/>;
}
