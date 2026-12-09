"use client";
import {useEffect, useRef, useState, type ImgHTMLAttributes} from "react";
import RegisteredHandImage from "./registered-hand-image";
import {roundSolitaireGallery} from "../lib/round-solitaire";
import {ovalSolitaireGallery} from "../lib/oval-solitaire";
import {renderStudioPhoto} from "../lib/studio-photo";
import {studioBackgroundPhoto} from "../lib/studio-background-photo";
import {solitaireHandOverlay, solitaireHandPhoto} from "../lib/solitaire-hand";

type Plate = {source: string; url: string};
const blank="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

export default function StudioImage({src, studio, ...props}: ImgHTMLAttributes<HTMLImageElement> & {src:string; studio?:boolean}) {
  const imageRef=useRef<HTMLImageElement>(null);
  const [ready,setReady]=useState<Plate|null>(null);
  const [failed,setFailed]=useState<string|null>(null);
  const bezel=src.includes("#bezel/");
  const dynamicHalo=src.startsWith("/images/pendant-fancy-halo/") && !/\/tight\/100\/yellow-front\.webp(?:\?|$)/.test(src);
  const dynamicFinish=src.includes("#finish/");
  const prongStud=src.includes("#prong-stud/");
  const paired=src.includes("#paired-gallery/");
  const profile=src.includes("#studio-profile/");
  const roundWorn=src.includes("#round-worn/");
  const ringOgive=src.includes("#ring-ogive/");
  const handOverlay=solitaireHandOverlay(src);
  const composed=Boolean(handOverlay) || ringOgive || roundWorn || profile || dynamicHalo || bezel || prongStud || paired;
  const natural=/worn|burgundy|velours|porte-|au-poignet|sur-main|#bezel\/worn|fit=hand|-(?:hand|wrist)\b/.test(src);
  const finishedStudio=src.startsWith("/images/solitaire-ogive-v1/") || src.startsWith(roundSolitaireGallery) || src.startsWith(ovalSolitaireGallery);
  const background=(studio??!natural) && !natural && !prongStud && !finishedStudio && !src.startsWith("/images/calibres/");
  const render=composed || dynamicFinish || background;
  const key=String(background)+":"+src;
  useEffect(()=>{
    const image=imageRef.current;
    if(!image || !render)return;
    let active=true;
    async function source(){
      if(handOverlay)return solitaireHandPhoto(handOverlay);
      if(ringOgive)return (await import("../lib/ring-ogive-photo")).renderRingOgivePhoto(src);
      if(roundWorn)return (await import("../lib/round-worn-photo")).roundWornPhoto(src);
      if(profile)return (await import("../lib/profile-plate")).profilePhoto(src);
      if(paired)return (await import("../lib/paired-gallery-render")).renderPairedGalleryPhoto(src);
      if(prongStud)return (await import("../lib/prong-stud-photo")).renderProngStud(src);
      if(bezel)return (await import("../lib/bezel-photo")).renderBezelPhoto(src);
      if(dynamicHalo)return (await import("../lib/fancy-halo-photos")).renderFancyHalo(src);
      if(dynamicFinish)return renderStudioPhoto(src);
      const response=await fetch(src);
      if(!response.ok)throw Error("Studio photograph unavailable");
      return response.blob();
    }
    async function draw(){
      try{
        const blob=background?await studioBackgroundPhoto(src,source):await source();
        if(active){setReady({source:key,url:URL.createObjectURL(blob)});setFailed(null);}
      }catch{
        // A device can run out of canvas memory. Retain its finished jewellery
        // photograph even when applying the common studio backdrop fails.
        if(!active)return;
        if(background && (composed || dynamicFinish)){
          try{const blob=await source();if(active)setReady({source:key,url:URL.createObjectURL(blob)});return;}catch{}
        }
        if(active)setFailed(key);
      }
    }
    if(typeof IntersectionObserver!=="undefined" && (props.loading==="lazy" || image.closest("dialog:not([open])"))){
      const observer=new IntersectionObserver(entries=>{
        if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();void draw();}
      },{rootMargin:"180px"});
      observer.observe(image);
      return ()=>{active=false;observer.disconnect();};
    }
    void draw();
    return ()=>{active=false;};
  },[key,src,background,render,composed,handOverlay,ringOgive,roundWorn,profile,paired,prongStud,bezel,dynamicHalo,dynamicFinish,props.loading]);
  useEffect(()=>()=>{if(ready)URL.revokeObjectURL(ready.url);},[ready]);
  if(handOverlay && failed===key) return <StudioImage {...props} studio={false} src={src.split("#")[0]}/>;
  if(!handOverlay && !ringOgive && /^\/images\/ring-studio-v1\/[^/]+\/\d+\/(yellow|white|rose)-worn\.webp(?:[?#]|$)/.test(src))
    return <RegisteredHandImage key={src} {...props} src={src}/>;
  const displayed=ready?.source===key?ready.url:composed?(failed===key?(ringOgive?src.split("#ring-ogive/")[0]:undefined):blank):background && failed!==key?blank:src;
  return <img {...props} ref={imageRef} data-martini-studio={background||undefined} aria-busy={render && ready?.source!==key && failed!==key} src={displayed}/>;
}
