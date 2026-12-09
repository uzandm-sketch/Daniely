// Intermediate transparent CAD heads for compose-burgundy-pendants.py.
// node --import tsx scripts/render-burgundy-pendant-heads.mjs <temporary directory> [cut] [weight]
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import {cameraBasis, readMounting, setCrownPhoto} from "../lib/orbit/model.ts";
import {createSoftware} from "../lib/orbit/software.ts";
import {studioPolish} from "../lib/orbit/studio-polish.ts";
import {applyMetalFinish} from "../lib/material-finish.ts";

const [target, onlyCut, onlyWeight] = process.argv.slice(2);
if (!target) throw new Error("Specify a working directory for the transparent heads");
const cuts = onlyCut ? [onlyCut] : ["round","oval","pear","marquise","emerald","princess","asscher","radiant","cushion","heart"];
const weights = onlyWeight ? [Number(onlyWeight)] : [100,150,200,300,400];
const metals = ["yellow","white","rose"];
const palette = JSON.parse(fs.readFileSync("lib/princess-gold.json"));
const room = await sharp("public/images/orbit-studio.webp").ensureAlpha().raw().toBuffer({resolveWithObject:true});
globalThis.document = {createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:room.data})})})};
const grey = Uint8Array.from({length:256*3},(_,i)=>Math.floor(i/3));
const basis = cameraBasis(0,0);
const pixelScale = 38;
sharp.concurrency(1);

// The design meshes store each cable-chain link as its own indexed, 256-vertex
// connected component. Weld coincident vertices before finding components, since
// the hand-built marquise head uses split vertices at some material boundaries.
function detachChain(model) {
  const count=model.metal.length/6, parent=Int32Array.from({length:count},(_,i)=>i);
  const root=i=>{ while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];} return i; };
  const weld=new Map();
  for(let i=0;i<count;i++){
    const k=Array.from(model.metal.subarray(6*i,6*i+3),v=>v.toFixed(5)).join(",");
    if(weld.has(k))parent[i]=root(weld.get(k));
    else weld.set(k,i);
  }
  for(let i=0;i<model.indices.length;i+=3){
    const a=root(model.indices[i]),b=root(model.indices[i+1]),c=root(model.indices[i+2]);
    parent[b]=a;parent[c]=a;
  }
  const groups=new Map();
  for(let i=0;i<count;i++){
    const id=root(i);
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id).push(i);
  }
  const links=new Set(),sides=[[],[]];
  for(const [id,points] of groups){
    if(points.length!==256)continue;
    links.add(id);
    const center=[0,0];
    for(const p of points){center[0]+=model.metal[6*p]/256;center[1]+=model.metal[6*p+2]/256;}
    sides[Number(center[0]>0)].push({center,points});
  }
  const contacts=sides.map(side=>{
    side.sort((a,b)=>a.center[1]-b.center[1]);
    if(side.length<2)throw new Error("Missing attachment links");
    const [first,next]=side;
    const dx=next.center[0]-first.center[0],dz=next.center[1]-first.center[1];
    // The inner wire of the first link terminates inside its own soldered seat.
    let best=Infinity,contact;
    for(const p of first.points){
      const x=model.metal[6*p],z=model.metal[6*p+2],dot=dx*x+dz*z;
      if(dot<best){best=dot;contact=[x,z];}
    }
    return contact;
  });
  model.indices=model.indices.filter(i=>!links.has(root(i)));
  return contacts;
}

async function paint(cut,weight,crown) {
  const dir=path.join(target,cut,String(weight));
  fs.mkdirSync(dir,{recursive:true});
  const buf=fs.readFileSync(`public/models/pendant-${cut}/${weight}.bin`);
  const model=readMounting(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength));
  const contacts=detachChain(model);
  setCrownPhoto(model,crown,model.diamond.length/6,"xz");
  const [left,top,sx,sy]=model.crown.bounds;
  const cx=left+.5/sx,cz=top+.5/sy;
  const size=2*Math.ceil((pixelScale*Math.max(1/sx,-1/sy)+140)/2);
  let raster;
  const ctx={canvas:{width:size,height:size},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:image=>{raster=image.data;}};
  const renderer=createSoftware(ctx,{naturalWidth:room.info.width,naturalHeight:room.info.height},grey,undefined,studioPolish);
  renderer.setModel(model);
  const frame={scale:34*pixelScale/size,x:-cx*pixelScale/size,y:(cz-3.3)*pixelScale/size};
  renderer.draw(basis,0,false,frame);
  const pixels=Uint8ClampedArray.from(raster), stone=renderer.stoneMask();
  // Preserve the photographed crown's actual colour from all three channels.
  for(let c=1;c<3;c++) {
    const data=Uint8ClampedArray.from(crown.data);
    for(let i=0;i<data.length;i+=4)data[i]=crown.data[i+c];
    model.crown.image={...crown,data};
    renderer.draw(basis,0,false,frame);
    for(let i=0;i<stone.length;i++)if(stone[i])pixels[4*i+c]=raster[4*i];
  }
  const mask=new Uint8ClampedArray(pixels.length);
  for(let i=0;i<stone.length;i++){mask[4*i]=pixels[4*i+3]-stone[i];mask[4*i+1]=stone[i];}
  for(const [index,metal] of metals.entries()){
    const data=Uint8ClampedArray.from(pixels);
    for(let i=0;i<data.length;i+=4)if(mask[i]){
      const rgb=palette[metal][pixels[i]];
      data[i]=rgb[0];data[i+1]=rgb[1];data[i+2]=rgb[2];
    }
    applyMetalFinish(data,mask,index);
    await sharp(data,{raw:{width:size,height:size,channels:4}}).png().toFile(path.join(dir,metal+".png"));
  }
  const metadata={size,pixelScale,contacts:contacts.map(([x,z])=>[(x-cx)*pixelScale+size/2,(cz-z)*pixelScale+size/2])};
  fs.writeFileSync(path.join(dir,"geometry.json"),JSON.stringify(metadata));
  renderer.dispose();
}
for(const cut of cuts){
  const {data,info}=await sharp(`public/images/pendant-${cut}/couronne-e.webp`).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const crown={width:info.width,height:info.height,data:new Uint8ClampedArray(data)};
  for(const weight of weights)await paint(cut,weight,crown);
}
