// Run from the checkout with node --import tsx scripts/render-solitaire-threequarters.mjs [cut] [weight in hundredths].
import {readFileSync, mkdirSync} from "node:fs";
import path from "node:path";
import sharp from "sharp";
import {shankPose} from "./ring-photo-camera.mjs";
import {readMounting, setCrownPhoto} from "../lib/orbit/model.ts";
import {studioPolish} from "../lib/orbit/studio-polish.ts";
import {createSoftware} from "../lib/orbit/software.ts";
import {applyMetalFinish} from "../lib/material-finish.ts";
import {gradeDiamondPhoto} from "../lib/diamond-photo.ts";

import {mountingDirectory, solitaireCrownPath} from "../lib/solitaire-crowns.ts";
import {matchedSolitairePhotos} from "../lib/gallery.ts";
import {loadWornFinish, matchWornDiamond} from "./worn-finish.mjs";

const shapes = ["round","oval","pear","marquise","emerald","princess","asscher","radiant","cushion","heart"];
const weights = [100,150,200,300,400];
const metals = ["yellow","white","rose"];
const palette = JSON.parse(readFileSync("lib/princess-gold.json"));
const calibration = Uint8Array.from({length:256*3},(_,i)=>Math.floor(i/3));
const size = 1280, deliverySize = 896, shadowSize = 400;

// The photographed Poire n° 3 gives the projected shank ellipse, shoulder
// direction and girdle endpoints. One slightly wider field fits the 4 ct marquise.
const reference = shankPose("pear","threequarter","pear-plain");
const pxPerUnit = reference.k;
const shankCentre = [reference.x,reference.y];
const room = await sharp("public/images/orbit-studio.webp").ensureAlpha().raw().toBuffer({resolveWithObject:true});
globalThis.document = {createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:room.data})})})};
let raster;
const canvas = {canvas:{width:size,height:size},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:img=>{raster=img.data;}};
const engine = createSoftware(canvas,{naturalWidth:room.info.width,naturalHeight:room.info.height},calibration,.90,studioPolish);
const wornFinish=await loadWornFinish();

function projectedShadow(model,basis) {
  // The back of the band and the lower rim of the setting rest on the same
  // slightly inclined plane. Find their supporting tangent in model space.
  const side = Math.sign(basis[7]);
  const support = (slope,zMin,zMax) => {
    let low = Infinity;
    for (const vertices of [model.metal,model.diamond]) for (let i=0;i<vertices.length;i+=6) {
      const z=vertices[i+2];
      if (z>=zMin && z<=zMax) low=Math.min(low,side*vertices[i+1]+slope*z);
    }
    return low;
  };
  let lo=-.2, hi=.6;
  for (let j=0;j<22;j++) {
    const s=(lo+hi)/2;
    if(support(s,-Infinity,0)<support(s,8,Infinity)) hi=s; else lo=s;
  }
  const tilt=(lo+hi)/2, floor=support(tilt,-Infinity,Infinity);
  const buffer=new Float32Array(shadowSize*shadowSize).fill(Infinity);
  const px=pxPerUnit*shadowSize;
  function project(vertices) {
    const p=new Float32Array(vertices.length/2);
    for(let i=0,j=0;i<vertices.length;i+=6,j+=3) {
      const h=(vertices[i+1]*side+tilt*vertices[i+2]-floor)/(1+.16*tilt);
      const x=vertices[i]+h*.25, y=vertices[i+1]-side*h, z=vertices[i+2]-.16*h;
      p[j]=shadowSize*shankCentre[0]+px*(basis[0]*x+basis[1]*y+basis[2]*z);
      p[j+1]=shadowSize*shankCentre[1]-px*(basis[3]*x+basis[4]*y+basis[5]*z);
      p[j+2]=h;
    }
    return p;
  }
  function triangles(vertices,indices) {
    const p=project(vertices);
    const n=indices?.length??p.length/3;
    for(let i=0;i<n;i+=3) {
      const a=3*(indices?indices[i]:i),b=3*(indices?indices[i+1]:i+1),c=3*(indices?indices[i+2]:i+2);
      const ax=p[a],ay=p[a+1],dx1=p[b]-ax,dy1=p[b+1]-ay,dx2=p[c]-ax,dy2=p[c+1]-ay;
      const det=dx1*dy2-dx2*dy1;
      if(Math.abs(det)<.0001) continue;
      const left=Math.max(0,Math.floor(Math.min(ax,p[b],p[c]))),right=Math.min(shadowSize-1,Math.ceil(Math.max(ax,p[b],p[c])));
      const top=Math.max(0,Math.floor(Math.min(ay,p[b+1],p[c+1]))),bottom=Math.min(shadowSize-1,Math.ceil(Math.max(ay,p[b+1],p[c+1])));
      for(let y=top;y<=bottom;y++) for(let x=left;x<=right;x++) {
        const u=((x+.5-ax)*dy2-(y+.5-ay)*dx2)/det,v=(dx1*(y+.5-ay)-dy1*(x+.5-ax))/det;
        if(u<0||v<0||u+v>1) continue;
        const k=y*shadowSize+x;
        buffer[k]=Math.min(buffer[k],p[a+2]+u*(p[b+2]-p[a+2])+v*(p[c+2]-p[a+2]));
      }
    }
  }
  triangles(model.metal,model.indices); triangles(model.diamond);
  return buffer;
}

async function studioFloor(model,basis) {
  const height = projectedShadow(model,basis);
  const layers=await Promise.all([[.035,8,1],[.12,3,2.3],[.25,1.35,.6]].map(async ([opacity,blur,falloff])=>{
    const mask=Uint8Array.from(height,h=>Math.round(255*opacity*Math.exp(-Math.max(0,h)/falloff)));
    return sharp(mask,{raw:{width:shadowSize,height:shadowSize,channels:1}}).blur(blur).resize(deliverySize,deliverySize).greyscale().raw().toBuffer();
  }));
  const data=Buffer.alloc(deliverySize*deliverySize*3);
  let seed=9434;
  for(let y=0;y<deliverySize;y++) for(let x=0;x<deliverySize;x++) {
    const i=y*deliverySize+x;
    const edge=Math.min(.85,Math.hypot(x/deliverySize-.41,y/deliverySize-.36));
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const grain=((seed>>>20)/4096-.5)*1.8;
    const opacity=layers.reduce((sum,layer)=>sum+layer[i]/255,0);
    for(let k=0;k<3;k++) {
      const paper=[247,241,232][k]-edge*[11,13,15][k]+grain;
      data[3*i+k]=Math.round(paper*(1-opacity)+[83,61,42][k]*opacity);
    }
  }
  return data;
}

async function render(shape,weight) {
  const basis=shankPose(shape,"threequarter",shape+"-plain").b;
  const bytes=readFileSync("public" + mountingDirectory(shape, shape+"-plain", weight/100) + "/" + weight + ".bin");
  const model=readMounting(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  const matched = matchedSolitairePhotos.has(shape+"-plain");
  const portrait = solitaireCrownPath(shape);
  if (matched) {
    const crown = sharp(portrait ? "public"+portrait : "scripts/assets/worn-crowns/"+shape+".webp");
    if (shape === "pear") crown.rotate(180);
    const {data,info} = await crown.ensureAlpha().raw().toBuffer({resolveWithObject:true});
    setCrownPhoto(model, {data,width:info.width,height:info.height});
  }
  engine.setModel(model);
  engine.draw(basis,0,false,{
    scale:pxPerUnit*34,
    x:shankCentre[0]-.5+pxPerUnit*3.3*basis[2],
    y:shankCentre[1]-.5-pxPerUnit*3.3*basis[5]
  });
  const stone=engine.stoneMask();
  const labels=new Uint8ClampedArray(raster.length);
  const light=new Uint8Array(stone.length);
  let left=size,top=size,right=0,bottom=0;
  for(let p=0,i=0;p<stone.length;p++,i+=4) {
    light[p]=raster[i]; labels[i]=raster[i+3]-stone[p]; labels[i+1]=stone[p];
    if(raster[i+3]) {const x=p%size,y=Math.floor(p/size);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
  }
  if (Math.min(left,top,size-1-right,size-1-bottom)<size*.025) throw new Error(`Cropping ${shape} ${weight}`);
  if (!portrait) gradeDiamondPhoto({width:size,height:size,data:raster},labels,1);
  if (matched && !portrait) matchWornDiamond(raster,Int8Array.from(stone,a=>a?0:-1),stone,1,wornFinish.tone);
  const floor=await studioFloor(model,basis);
  const dir=matched ? path.join("public/images/solitaire-studio",shape+"-plain",String(weight))
    : path.join("public/images/gallery",shape+"-plain","pear-angle-v1",String(weight));
  mkdirSync(dir,{recursive:true});
  for(const [index,metal] of metals.entries()) {
    const photo=new Uint8ClampedArray(raster);
    for(let p=0,i=0;p<light.length;p++,i+=4) if(labels[i]) {
      const rgb=palette[metal][light[p]];
      photo[i]=rgb[0];photo[i+1]=rgb[1];photo[i+2]=rgb[2];
    }
    applyMetalFinish(photo,labels,index);
    const ring=await sharp(photo,{raw:{width:size,height:size,channels:4}}).resize(deliverySize,deliverySize).png().toBuffer();
    await sharp(floor,{raw:{width:deliverySize,height:deliverySize,channels:3}}).composite([{input:ring}]).webp({quality:94,effort:4}).toFile(path.join(dir,metal+"-threequarter.webp"));
  }
  console.log(shape,weight,[left,top,right,bottom].map(n=>(n/size).toFixed(3)).join(" "));
}
for(const shape of process.argv[2]?[process.argv[2]]:shapes)
  for(const weight of process.argv[3]?[Number(process.argv[3])]:weights) await render(shape,weight);
