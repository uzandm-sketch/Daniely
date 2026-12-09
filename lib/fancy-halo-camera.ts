import {readMounting,setCrownPhoto,cameraBasis} from "./orbit/model";
import {haloStudioFrame, haloStudioViews, measureHaloHead} from "./halo-studio-framing";
import {createSoftware} from "./orbit/software";
import {studioPolish} from "./orbit/studio-polish";
import {loadFancyHaloBuffer} from "./orbit/fancy-halo-pack";
import {applyMetalFinish} from "./material-finish";
import palette from "./princess-gold.json";
import metrics from "./fancy-halo-geometry.json";

export type CameraRequest = {cut:string;style:"tight"|"open";weight:string;view:"front"|"profile"|"threequarter"};
export type CameraPlate = {
  size:number;left:number;top:number;contacts:number[][];pixelScale:number;centerY:number;headBottom:number;
  pixels:{width:number;height:number;data:Uint8ClampedArray};curves:Uint8Array;
};
type Pose = {centralVertices:number;styles:Record<string,{chainStartIndex:number;chainStartVertex:number;chainContacts:number[][]}>};
const dims:Record<string,Record<string,Pose>>=metrics;
const metals=["yellow","white","rose"] as const;
const grey=Uint8Array.from({length:768},(_,i)=>Math.floor(i/3));
const size=820;
const photos=new Map<string,Promise<ImageData>>();
function photo(url:string) {
  const cached=photos.get(url);
  if(cached)return cached;
  const p=(async()=>{
    const res=await fetch(url);
    if(!res.ok)throw new Error("Studio environment unavailable");
    const blob=await res.blob();
    if(typeof OffscreenCanvas!=="undefined" && typeof createImageBitmap==="function"){
      const im=await createImageBitmap(blob);
      try{
        const ctx=new OffscreenCanvas(im.width,im.height).getContext("2d")!;
        ctx.drawImage(im,0,0);
        return ctx.getImageData(0,0,im.width,im.height);
      }finally{im.close();}
    }
    const obj=URL.createObjectURL(blob);
    try{
      const im=new Image();im.src=obj;await im.decode();
      const target=document.createElement("canvas");target.width=im.width;target.height=im.height;
      const ctx=target.getContext("2d")!;ctx.drawImage(im,0,0);return ctx.getImageData(0,0,im.width,im.height);
    }finally{URL.revokeObjectURL(obj);}
  })().catch(e=>{photos.delete(url);throw e;});
  photos.set(url,p);
  if(photos.size>5)photos.delete(photos.keys().next().value!);
  return p;
}

async function prepare(q:CameraRequest) {
  const opts=dims[q.cut][q.weight],style=opts.styles[q.style];
  const [buffer,room,crown]=await Promise.all([
    loadFancyHaloBuffer(`/models/pendant-fancy-halo/${q.cut}/${q.style}/${q.weight}.bin`,new AbortController().signal),
    photo("/images/orbit-studio.webp"),photo("/images/pendant-"+q.cut+"/couronne-e.webp")
  ]);
  const model=readMounting(buffer);setCrownPhoto(model,crown,opts.centralVertices,"xz");
  const headBounds=measureHaloHead(model,style.chainStartVertex);
  let raster:Uint8ClampedArray=new Uint8ClampedArray(0);
  const ctx={canvas:{width:size,height:size},createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:(im:ImageData)=>{raster=im.data;}};
  const engine=createSoftware(ctx as unknown as CanvasRenderingContext2D,room,grey,undefined,studioPolish);
  engine.setModel(model);
  return {model,style,headBounds,engine,pixels:()=>raster};
}
let recent:{key:string;model:ReturnType<typeof prepare>}|undefined;

export async function renderCamera(q:CameraRequest):Promise<CameraPlate> {
  const key=q.cut+"/"+q.style+"/"+q.weight;
  if(recent?.key!==key){
    const model=prepare(q).catch(error=>{if(recent?.key===key)recent=undefined;throw error;});
    recent={key,model};
  }
  const {model,engine,pixels,headBounds,style}=await recent.model;
  const pose=haloStudioViews[q.view],view=cameraBasis(pose.yaw,pose.pitch);
  const focus=haloStudioFrame(headBounds,view),scale=focus.scale/34;
  const y=.5+focus.y-headBounds.stoneMidZ*scale;
  engine.draw(view,0,false,focus);
  const source=new Uint8ClampedArray(pixels()),gem=engine.stoneMask(),mask=new Uint8ClampedArray(source.length);
  let head:Uint8ClampedArray|undefined;
  if(q.view==="front"){
    const original=model.indices;
    try{
      model.indices=original.subarray(0,style.chainStartIndex);
      engine.draw(view,0,false,focus);head=pixels();
    }finally{model.indices=original;}
  }
  const raw=new Uint8ClampedArray(source),curves=new Uint8Array(metals.length*768);
  let left=size,right=-1,top=size,bottom=-1,headBottom=0;
  for(let p=0,i=0;p<gem.length;p++,i+=4)if(raw[i+3]){
    const x=p%size,row=Math.floor(p/size);
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,row);bottom=Math.max(bottom,row);
    if(gem[p]){
      raw[i]=raw[i+1];raw[i+2]=raw[i+1];
    }else{
      mask[i]=255;raw[i+1]=raw[i+2]=raw[i];
      raw[i+3]=head&&!head[i+3]?92:180;
    }
    if(raw[i+3]>130)headBottom=Math.max(headBottom,row+1);
  }
  for(const [index,metal] of metals.entries()){
    const rgba=new Uint8ClampedArray(source);curves.set(palette[metal].flat(),index*768);
    for(let i=0;i<rgba.length;i+=4)if(mask[i]) {
      const c=palette[metal][raw[i]];
      rgba[i]=c[0];rgba[i+1]=c[1];rgba[i+2]=c[2];
    }
    applyMetalFinish(rgba,mask,index);
    for(let i=0;i<rgba.length;i+=4)if(mask[i])curves.set(rgba.subarray(i,i+3),index*768+raw[i]*3);
  }
  const w=right-left+1,h=bottom-top+1,data=new Uint8ClampedArray(w*h*4);
  for(let i=0;i<h;i++)data.set(raw.subarray(4*((top+i)*size+left),4*((top+i)*size+right+1)),4*i*w);
  const contacts=style.chainContacts.map(([x,,z])=>[size*(.5+focus.x+x*scale),size*(.5+focus.y-(z-3.3)*scale)]);
  return {size,left,top,contacts,pixelScale:size*scale,centerY:y*size,headBottom,pixels:{width:w,height:h,data},curves};
}
