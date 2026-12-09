"use client";
import StudioImage from "./studio-image";
import {fancyHalfPhoto,type FancyHalfCut} from "../lib/fancy-half";
import {fancyHalfCameraMm} from "../lib/fancy-half-layout";
import {buildFancyHalfRing} from "../lib/fancy-half-mesh";
import {useEffect,useRef,useState} from "react";
import {loadDemiTourMesh,loadDemiTourRoom} from "../lib/demi-tour-assets";
import {buildRing} from "../lib/demi-tour-mesh";
import {halfBandStudio,halfBandTone,type HalfBandMetal,type HalfBandView} from "../lib/half-band";
import {demiTourAngles,demiTourBackdrop,demiTourFrame} from "../lib/demi-tour-studio";
import {cameraBasis} from "../lib/orbit/model";
import {createSoftware} from "../lib/orbit/software";
import {bandGoldPalette} from "../lib/orbit/demi-tour-polish";
import DemiTourHand from "./demi-tour-hand";

type Props={cut?:FancyHalfCut;size:string;mm:number;gold:HalfBandMetal;view:Exclude<HalfBandView,"orbit">;alt:string;thumbnail?:boolean;enlarged?:boolean};
const photos=new Map<string,HTMLCanvasElement>();
let lastModel:{key:string;mesh:ReturnType<typeof buildRing>}|undefined;

function RenderedStill({cut,size,mm,gold,view,alt,thumbnail,enlarged}:Props){
 const canvas=useRef<HTMLCanvasElement>(null);
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  let active=true,frame=0;
  const target=canvas.current!;
  const width=thumbnail?160:enlarged?850:Math.max(480,Math.min(800,Math.ceil(target.clientWidth*(window.devicePixelRatio||1))));
  target.width=target.height=width;setFailed(false);
  const key=[cut,size,mm,gold,view,width].join("/");
  const ctx=target.getContext("2d");
  const cached=photos.get(key);
  if(cached&&ctx){ctx.drawImage(cached,0,0);return;}
  Promise.all([loadDemiTourMesh(),loadDemiTourRoom()]).then(([source,room])=>{
   if(!active)return;
   frame=requestAnimationFrame(()=>{
    if(!active||!ctx)return;
    try{
     const modelKey=[cut,size,mm].join("/");
     const cameraMm=cut?fancyHalfCameraMm(cut,mm):mm;
     if(lastModel?.key!==modelKey)lastModel={key:modelKey,mesh:cut?buildFancyHalfRing(source,Number(size),cut,mm):buildRing(source,Number(size),mm)};
     const still=document.createElement("canvas");still.width=still.height=width;
     const renderer=createSoftware(still.getContext("2d")!,room,bandGoldPalette,undefined,undefined,halfBandTone);
     try{
      renderer.setModel(lastModel.mesh);
      renderer.draw(cameraBasis(...demiTourAngles[view]),gold==="yellow"?0:gold==="white"?1:2,false,demiTourFrame(view,size,cameraMm));
     }finally{renderer.dispose();}
     ctx.drawImage(still,0,0);
     if(thumbnail){
      if(photos.size>=36)photos.delete(photos.keys().next().value!);
      photos.set(key,still);
     }
    }catch{setFailed(true);}
   });
  }).catch(()=>{if(active)setFailed(true);});
  return ()=>{active=false;cancelAnimationFrame(frame);};
 },[cut,size,mm,gold,view,thumbnail,enlarged]);
 return <><canvas ref={canvas} role={alt?"img":undefined} aria-label={alt||undefined} className="band-still" data-unavailable={failed||undefined} title={failed?alt:undefined} style={{background:demiTourBackdrop(view,size,mm)}}/>{failed&&alt&&<small className="band-image-message">{alt}</small>}</>;
}

export default function DemiTourImage(props:Props){
 const {cut,size,mm,gold,view,alt}=props;
 const [failedPhoto,setFailedPhoto]=useState("");
 if(cut){
  if(size==="56"&&(view==="top"||view==="front"||view==="profile"||view==="worn")){
   const src=fancyHalfPhoto(cut,gold,view==="top"?"front":view,mm);
   if(failedPhoto!==src)return <StudioImage studio={view!=="worn"} src={src} alt={alt} draggable={false} onError={()=>setFailedPhoto(src)}/>;
  }
  if(view==="worn")return <DemiTourHand {...{size,mm,gold,alt,cut}}/>;
  return <RenderedStill {...props}/>;
 }
 if(view==="worn")return <DemiTourHand {...{size,mm,gold,alt}}/>;
 const photo=halfBandStudio(mm,size,view,gold);
 if(photo)return <StudioImage src={photo} alt={alt} draggable={false}/>;
 return <RenderedStill {...props}/>;
}
