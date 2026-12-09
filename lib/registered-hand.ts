// Full-frame preview files remain valid WebPs; their optional DNWH chunk is
// ignored by image decoders. Keep the fallback photograph while enhancing it.
export async function registeredHandPhoto(src:string,signal:AbortSignal):Promise<string> {
 const match=src.match(/^\/images\/ring-studio-v1\/[^/]+\/\d+\/(yellow|white|rose)-worn\.webp/);
 if(!match)throw Error("Unknown hand photograph");
 const response=await fetch(src,{signal});
 if(!response.ok)throw Error("Hand photograph unavailable");
 const buffer=await response.arrayBuffer(),d=new DataView(buffer);
 for(let off=12;off+8<=d.byteLength;){
   const length=d.getUint32(off+4,true),start=off+8,end=start+length;
   if(end>d.byteLength)break;
   if(d.getUint32(off)===0x444e5748&&length>=20){
     const left=d.getUint16(start,true),top=d.getUint16(start+2,true);
     const width=d.getUint16(start+4,true),height=d.getUint16(start+6,true);
     if(width!==1000||height!==1000)throw Error("Invalid hand layout");
     const base=new Image();base.decoding="async";
     base.src="/images/registered-hand-v1/"+match[1]+".webp";
     const patch=new Image();patch.decoding="async";
     const patchURL=URL.createObjectURL(new Blob([buffer.slice(start+8,end)],{type:"image/webp"}));
     try {
       patch.src=patchURL;await Promise.all([base.decode(),patch.decode()]);
       if(signal.aborted)throw Error("Hand selection changed");
       const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
       const ctx=canvas.getContext("2d");if(!ctx)throw Error("Hand composition unavailable");
       ctx.drawImage(base,0,0);ctx.drawImage(patch,left,top);
       const photo=await new Promise<Blob>((res,rej)=>canvas.toBlob(blob=>blob?res(blob):rej(Error("Hand encoding failed")),"image/png"));
       if(signal.aborted)throw Error("Hand selection changed");
       return URL.createObjectURL(photo);
     } finally {URL.revokeObjectURL(patchURL);}
   }
   off=end+(length&1);
 }
 throw Error("Full-resolution standalone hand photograph");
}
