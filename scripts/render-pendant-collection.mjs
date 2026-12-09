// From the repository root: node --import tsx scripts/render-pendant-collection.mjs [cut] [carat in hundredths]
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import {cameraBasis, readMounting, setCrownPhoto} from "../lib/orbit/model.ts";
import {createSoftware} from "../lib/orbit/software.ts";
import {studioPolish} from "../lib/orbit/studio-polish.ts";
import {applyMetalFinish} from "../lib/material-finish.ts";
import {gradeDiamondPhoto} from "../lib/diamond-photo.ts";
import {solitaireCrownPath} from "../lib/solitaire-crowns.ts";

const metals = ["yellow","white","rose"];
const shapes = ["oval","round","pear","emerald","princess","asscher","radiant","cushion","heart"];
const weights = [100,150,200,300,400];
const room = await sharp("public/images/orbit-studio.webp").ensureAlpha().raw().toBuffer({resolveWithObject:true});
globalThis.document = {createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:room.data})})})};
const goldPalette = JSON.parse(fs.readFileSync("lib/princess-gold.json"));
const grey = Uint8Array.from({length:256*3},(_,i)=>Math.floor(i/3));
const studioGround = {r:244,g:241,b:234};
sharp.concurrency(1);

function view(yaw,pitch,roll=0) {
  const b=cameraBasis(yaw,pitch), c=Math.cos(roll), s=Math.sin(roll);
  const out=new Float32Array(b);
  for(let i=0;i<3;i++) {
    out[i]=c*b[i]+s*b[3+i];
    out[3+i]=c*b[3+i]-s*b[i];
  }
  return out;
}

async function loadCrown(shape) {
  const portrait=solitaireCrownPath(shape);
  const source=portrait ? "public"+portrait : shape==="round" ? "public/images/ring-crowns-v1/round.webp" : "scripts/assets/worn-crowns/"+shape+".webp";
  // The XZ crown projection registers the top image row on the maximum CAD Z.
  const file="public/images/pendant-"+shape+"/couronne-e.webp";
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const {data,info}=await sharp(source).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const labels=new Uint8ClampedArray(data.length);
  for(let i=0;i<data.length;i+=4)labels[i+1]=data[i+3];
  const photo={width:info.width,height:info.height,data:new Uint8ClampedArray(data)};
  if(!portrait && shape!=="round")gradeDiamondPhoto(photo,labels,1);
  const encoded=await sharp(photo.data,{raw:{width:photo.width,height:photo.height,channels:4}}).webp({quality:96,effort:4}).toBuffer();
  if(!fs.existsSync(file) || !encoded.equals(fs.readFileSync(file))) {
    const temporary=file+"."+process.pid+".tmp";
    fs.writeFileSync(temporary,encoded);
    fs.renameSync(temporary,file);
  }
  return photo;
}

function makeRenderer(size) {
  let pixels;
  const canvas={canvas:{width:size,height:size},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:img=>{pixels=img.data;}};
  const engine=createSoftware(canvas,{naturalWidth:room.info.width,naturalHeight:room.info.height},grey,undefined,studioPolish);
  return {engine,raster:()=>pixels};
}

const studioSize = 900;
const studio = makeRenderer(studioSize);
const wornSize = 410;
const worn = makeRenderer(wornSize);
const bustWidth = 1184;
const bustCentreX = 592, bustCentreY = 823;
const mmScale = 6.05; // rendered pixels per CAD unit on the 1184 px master bust
const joinY = 650;


// The approved bust photograph carries the upper two thirds of the cable chain.
// Follow its photographed curve down to the junction with each new CAD chain.
const chainTrace = [[628,460],[646,469],[664,481],[682,494],[700,507],[718,518],[736,531],[754,546],[772,562],[790,575],[810,592]];
function leftChain(y) {
  const i=chainTrace.findIndex(p=>p[0]>=y);
  if(i<=0)return i===0?chainTrace[0][1]:592;
  const [y0,x0]=chainTrace[i-1],[y1,x1]=chainTrace[i];
  return x0+(x1-x0)*(y-y0)/(y1-y0);
}
const clamp = x=>Math.min(1,Math.max(0,x));
const smooth = x=>{const a=clamp(x);return a*a*(3-2*a);};
const bustPlates={};
async function loadBust(metal) {
  const base=await sharp("public/images/pendant-marquise/100/"+metal+"-worn-close.webp").removeAlpha().raw().toBuffer();
  const clean=Buffer.from(base);
  for(let y=joinY-7;y<893;y++)for(let x=426;x<=758;x++) {
    const dx=Math.min(Math.abs(x-leftChain(y)),Math.abs((bustWidth-1-x)-leftChain(y)));
    const chain=1-smooth((dx-5.5)/5.5);
    const head=smooth((y-749)/13)*(1-smooth((Math.abs(x-bustCentreX)-24)/9))*(1-smooth((y-877)/13));
    const amount=smooth((y-joinY+6)/12)*Math.max(y<805?chain:0,head);
    if(!amount)continue;
    const p=3*(y*bustWidth+x), source=p+3*(x<bustCentreX?-105:105);
    for(let c=0;c<3;c++)clean[p+c]=Math.round(base[p+c]+amount*(base[source+c]-base[p+c]));
  }
  return clean;
}
for(const metal of metals)bustPlates[metal]=await loadBust(metal);

async function displayWorn(file,pixels,metal) {
  const base=Buffer.from(bustPlates[metal]);
  const startX=bustCentreX-wornSize/2;
  const nominalTop=bustCentreY-wornSize/2;
  // Register a single rigid pendant and chain to the two photographed strands.
  // Measure above every stone and below the top edge of the rendered chain.
  const sampleTop=joinY+10, sampleBottom=joinY+65;
  const slope=.62;
  const offsets=[];
  for(let y=sampleTop;y<=sampleBottom;y++) {
    let left=0,right=0,leftCount=0,rightCount=0;
    for(let x=0;x<wornSize;x++) {
      if(!pixels[((y-nominalTop)*wornSize+x)*4+3])continue;
      if(x<wornSize/2){left+=x+startX;leftCount++;}
      else{right+=x+startX;rightCount++;}
    }
    if(!leftCount||!rightCount)throw new Error("Incomplete chain in bust registration");
    const halfGap=(right/rightCount-left/leftCount)/2;
    offsets.push((bustCentreX-halfGap-leftChain(joinY))/slope-(y-joinY));
  }
  offsets.sort((a,b)=>a-b);
  const top=nominalTop+Math.round(offsets[Math.floor(offsets.length/2)]);
  for(let y=joinY-7;y<top+wornSize;y++) {
    const row=y-top;
    if(row<0)continue;
    const blend=smooth((y-joinY+6)/12);
    for(let x=0;x<wornSize;x++) {
      const src=4*(row*wornSize+x);
      const alpha=blend*pixels[src+3]/255;
      if(!alpha)continue;
      const dest=3*(y*bustWidth+startX+x);
      for(let c=0;c<3;c++)base[dest+c]+=(pixels[src+c]-base[dest+c])*alpha;
    }
  }
  await sharp(base,{raw:{width:bustWidth,height:bustWidth,channels:3}}).resize(740,740).webp({quality:77,effort:4,smartSubsample:true}).toFile(file);
}
const views=[
  {name:"front", basis:view(0,0), px:.0300, y:.605, height:.99, output:760},
  {name:"threequarter",basis:view(.72,.18),px:.0320,y:.594,height:.94,output:760},
  {name:"profile",basis:view(1.48,-.085,Math.PI/2),px:.0360,y:.5,height:.57,output:800},
  {name:"worn-close",basis:view(0,0),px:mmScale/wornSize,y:.5,height:1,output:740}
];

// The B reference contains localized steel and champagne glints. Sample each colour
// through the same projected crown coordinates in the monochrome pendant rasterizer.
function crownChannels(photo) {
  return [1,2].map(channel=>{
    const data=Uint8ClampedArray.from(photo.data);
    for(let i=0;i<data.length;i+=4)data[i]=photo.data[i+channel];
    return {...photo,data};
  });
}

async function shoot(model,dir,shot,channels) {
  const isWorn=shot.name==="worn-close";
  const renderer=isWorn ? worn : studio;
  const size=isWorn ? wornSize : studioSize;
  const b=shot.basis;
  // Register the centre of the stone independently of height and pavilion depth.
  const centre=[0,0,0],min=[Infinity,Infinity,Infinity],max=min.map(()=>-Infinity);
  for(let i=0;i<model.diamond.length;i+=6)for(let j=0;j<3;j++) {
    min[j]=Math.min(min[j],model.diamond[i+j]);max[j]=Math.max(max[j],model.diamond[i+j]);
  }
  centre[0]=(min[0]+max[0])/2;centre[1]=(min[1]+max[1])/2;centre[2]=(min[2]+max[2])/2-3.3;
  const dot=offset=>centre.reduce((sum,v,j)=>sum+v*b[offset+j],0);
  const framing={scale:shot.px*34,x:-dot(0)*shot.px,y:shot.y-.5+dot(3)*shot.px};
  renderer.engine.draw(b,0,false,framing);
  const pixels=Uint8ClampedArray.from(renderer.raster()), stone=renderer.engine.stoneMask();
  if(channels) {
    const original=model.crown.image;
    for(const [index,channel] of channels.entries()) {
      model.crown.image=channel;
      renderer.engine.draw(b,0,false,framing);
      const sampled=renderer.raster();
      for(let p=0;p<stone.length;p++)if(stone[p])pixels[4*p+index+1]=sampled[4*p];
    }
    model.crown.image=original;
  }
  const labels=new Uint8ClampedArray(pixels.length), light=new Uint8Array(stone.length);
  for(let p=0,i=0;p<stone.length;p++,i+=4){light[p]=pixels[i];labels[i]=pixels[i+3]-stone[p];labels[i+1]=stone[p];}
  for(const [k,metal] of metals.entries()) {
    const data=new Uint8ClampedArray(pixels);
    for(let p=0,i=0;p<stone.length;p++,i+=4)if(labels[i]) {
      const rgb=goldPalette[metal][light[p]];
      data[i]=rgb[0];data[i+1]=rgb[1];data[i+2]=rgb[2];
    }
    applyMetalFinish(data,labels,k);
    const file=path.join(dir,metal+"-"+shot.name+".webp");
    if(isWorn){await displayWorn(file,data,metal);continue;}
    const height=Math.round(size*shot.height);
    await sharp(data,{raw:{width:size,height:size,channels:4}}).flatten({background:studioGround})
      .extract({left:0,top:Math.floor((size-height)/2),width:size,height})
      .resize({width:shot.output}).webp({quality:90,effort:4,smartSubsample:true}).toFile(file);
  }
}

for(const shape of (process.argv[2]?[process.argv[2]]:shapes)) {
  const crown=await loadCrown(shape);
  const channels=shape==="heart" ? crownChannels(crown) : null;
  for(const weight of (process.argv[3]?[Number(process.argv[3])]:weights)) {
    const filename="public/models/pendant-"+shape+"/"+weight+".bin";
    const bytes=fs.readFileSync(filename);
    const model=readMounting(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
    setCrownPhoto(model,crown,model.diamond.length/6,"xz");
    studio.engine.setModel(model);worn.engine.setModel(model);
    const dir="public/images/pendant-"+shape+"/"+weight;
    fs.mkdirSync(dir,{recursive:true});
    for(const shot of views)if(!process.argv.includes("--worn-only") || shot.name==="worn-close")await shoot(model,dir,shot,channels);
    console.log(shape,weight);
  }
}
