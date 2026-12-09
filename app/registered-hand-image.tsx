"use client";
import {useEffect, useRef, useState, type ImgHTMLAttributes} from "react";
import {registeredHandPhoto} from "../lib/registered-hand";

export default function RegisteredHandImage({src,...props}:ImgHTMLAttributes<HTMLImageElement>&{src:string}) {
  const image=useRef<HTMLImageElement>(null);
  const [full,setFull]=useState<string>();
  useEffect(()=>{
    const element=image.current;
    if (!element) return;
    const controller=new AbortController();
    let started=false,objectUrl:string|undefined;
    function enhance() {
      if(started || !element || element.naturalWidth!==192) return;
      started=true;
      registeredHandPhoto(src,controller.signal).then(url=>{
        if(controller.signal.aborted) URL.revokeObjectURL(url);
        else {objectUrl=url;setFull(url);}
      }).catch(()=>{});
    }
    element.addEventListener("load",enhance);
    if(element.complete) enhance();
    return ()=>{
      element.removeEventListener("load",enhance);
      controller.abort();
      if(objectUrl) URL.revokeObjectURL(objectUrl);
    };
  },[src]);
  return <img {...props} ref={image} src={full??src}/>;
}
