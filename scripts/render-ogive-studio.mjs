import {applyRoundClawFinish,roundClawFinishPath} from "../lib/orbit/round-claw-finish.ts";
import {readFile, mkdir, copyFile} from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {polishMarquiseRail} from "../lib/orbit/marquise-rail.ts";
import {readMounting, setCrownPhoto} from "../lib/orbit/model.ts";
import {createSoftware} from "../lib/orbit/software.ts";
import {studioPolish} from "../lib/orbit/studio-polish.ts";
import {gradeDiamondPhoto} from "../lib/diamond-photo.ts";
import {martiniTop, martiniBottom} from "../lib/martini-backdrop.ts";
import {rolledBasis, shankPose} from "./ring-photo-camera.mjs";
import {finishedWorkshopModels, mountingDirectory, solitaireCrownPath} from "../lib/solitaire-crowns.ts";
import {profilePolish} from "./solitaire-studio-light.mjs";
import {usesFinishedClaws} from "../lib/finished-claw-series.ts";
import {applyFinishedClaws} from "../lib/orbit/finished-claws.ts";
import {applySolitaireOgive} from "../lib/orbit/solitaire-ogive.ts";
import {hasFittedBasket} from "../lib/solitaire-basket.ts";
import {applyBasketProfile} from "../lib/solitaire-basket-profile.ts";

// The input and mirror curves were measured independently in each view from
// the registered yellow, white and rose oval plates. Keep the approved 4 ct
// exposure for every size: a change in framing cannot recolour the mounting.
const curves=JSON.parse(await readFile("scripts/assets/oval-pointes-studio-curves.json","utf8"));
for(const finishes of Object.values(curves)){
  for(const curve of Object.values(finishes)){
    curve.metal=Buffer.from(curve.metal,"base64");
    curve.tips=Buffer.from(curve.tips,"base64");
  }
}
// The seven refined solitaires use the same public workshop geometry as the orbit.
// For remaining cuts first run: python scripts/build-solitaire-ogives.py --export work/ogive-models
// Photograph one cut: node --import tsx scripts/render-ogive-studio.mjs CUT [WEIGHT] [VIEW].
const cut = process.argv[2];
const meshRoot=process.env.OGIVE_MESH_ROOT || "work/ogive-models";
const refinedSetting=usesFinishedClaws(cut);
const hdPear=refinedSetting && cut==="pear";
const outputRoot=process.env.OGIVE_PHOTO_ROOT || "public/images/solitaire-ogive-v1"+(hdPear?"/workshop-shafts-v1":"");
const approvedRoot=process.env.OGIVE_APPROVED_PHOTOS;
// A new shaft photograph uses its actual mounting and exports the same HD
// archive size for all three alloys, including the 4 ct yellow reference.
const hdWidth=Number(process.env.OGIVE_HD_WIDTH || (hdPear?1254:0));
const isPrototype=cut==="round" || cut==="oval";
const portrait=solitaireCrownPath(cut);
const crownPath=cut==="round"?"public/images/prong-studs/round/crown.webp"
  :cut==="oval"?"public/images/gallery/oval-plain/pointes-9434-v1/crown.webp"
  :portrait?"public"+portrait:"scripts/assets/worn-crowns/"+cut+".webp";
const portraitImage=sharp(crownPath);
if(cut==="pear")portraitImage.rotate(180);
const crown=await portraitImage.ensureAlpha().raw().toBuffer({resolveWithObject:true});
sharp.concurrency(1);
const room=await sharp("public/images/orbit-studio.webp").ensureAlpha().raw().toBuffer({resolveWithObject:true});
const illumination={data:room.data,width:room.info.width,height:room.info.height};
const grey=Uint8Array.from({length:256*3},(_,i)=>Math.floor(i/3));
let size,raw;
const cameras={
  front:{x:isPrototype?630/1254:.5,y:isPrototype?607/1254:.5,k:isPrototype?2*188/(6.5*1254):.0405,
    b:rolledBasis(0,Math.PI/2,0,cut==="pear"),crown:.96,width:928},
  profile:{...shankPose(cut,"profile",cut+"-plain"),crown:.39,width:864},
  threequarter:{...shankPose(cut,"threequarter",cut+"-plain"),crown:.83,width:928},
};
if(isPrototype)cameras.profile.b=rolledBasis(.36,.10,0,false);
const smooth=x=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t);};
const gaussian=x=>Math.exp(-x*x);

function capture(model,camera,lighting){
  let pixels;
  const ctx={canvas:{width:size,height:size},
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:frame=>{pixels=frame.data;},
  };
  const engine=createSoftware(ctx,illumination,grey,camera.crown,lighting);
  engine.setModel(model);
  engine.draw(camera.b,0,false,{
    scale:camera.k*34,x:camera.x-.5+3.3*camera.k*camera.b[2],
    y:camera.y-.5-3.3*camera.k*camera.b[5],
  });
  return {pixels,stone:engine.stoneMask(),depth:engine.surfaceDepth()};
}

function rayReflection(mesh,a,b,c,u,v,view){
  const t=1-u-v;
  const nx=t*mesh[a+3]+u*mesh[b+3]+v*mesh[c+3];
  const ny=t*mesh[a+4]+u*mesh[b+4]+v*mesh[c+4];
  const nz=t*mesh[a+5]+u*mesh[b+5]+v*mesh[c+5];
  const n=Math.hypot(nx,ny,nz)||1;
  const right=(nx*view[0]+ny*view[1]+nz*view[2])/n;
  const down=-(nx*view[3]+ny*view[4]+nz*view[5])/n;
  const towards=(nx*view[6]+ny*view[7]+nz*view[8])/n;
  // Reflected long flags and the facing stripbox show the polished convex
  // flank continuously from the rolled shoulder to the tip.
  const ndot=Math.max(.0001,towards);
  const rx=2*right*ndot,ry=2*down*ndot,rz=2*ndot*ndot-1;
  const angle=.46;
  const across=rx*Math.cos(angle)+ry*Math.sin(angle);
  const along=-rx*Math.sin(angle)+ry*Math.cos(angle);
  const span=.66+.34*Math.max(0,1-along*along);
  const flag=span*Math.exp(-((across+.30+.12*rz)**2)/.047);
  const returnFlag=.56*Math.exp(-((across-.84+.13*rz)**2)/.021);
  const room=profilePolish(mesh,a,b,c,u,v,view)/255;
  const lit=.54+.22*room+.22*ndot+.07*Math.exp(-((across-.16)**2)/.042);
  return Math.round(255*Math.max(.01,Math.min(1,lit*(1-.985*flag)*(1-returnFlag))));
}

function photograph(model,view,diameter){
  const camera=cameras[view],basis=camera.b;
  const metalLight=view==="profile"?profilePolish:studioPolish;
  const frame=capture(model,camera,metalLight);
  const tags=new Uint8ClampedArray(frame.pixels.length);
  for(let p=0,i=0;p<frame.stone.length;p++,i+=4){
    tags[i]=frame.pixels[i+3]-frame.stone[p];
    tags[i+1]=frame.stone[p];
  }
  gradeDiamondPhoto({data:frame.pixels,width:size,height:size},tags,1);

  if(refinedSetting){
    let visible;
    if(process.env.OGIVE_WORN_PLATES && view==="front"){
      const prongs=capture({...model, indices:model.indices.subarray(model.clawIndexStart),diamond:new Float32Array()},camera,metalLight);
      visible=Uint8Array.from(frame.stone,(_,p)=>prongs.pixels[4*p+3] && tags[4*p] && Math.abs(prongs.depth[p]-frame.depth[p])<.0001 ? 255 : 0);
    }
    return {pixels:frame.pixels,tags,visible};
  }
  // Compare the terminal pass to the complete setting's depth. This respects
  // every occlusion by a stone facet or by an overlapping wire on the far side.
  let apex=-Infinity;
  for(let i=2;i<model.metal.length;i+=6)apex=Math.max(apex,model.metal[i]);
  const cutoff=apex-.43*diameter-(view==="front"?.48:.14)*diameter;
  const top=[],z=i=>model.metal[6*i+2];
  for(let i=0;i<model.indices.length;i+=3){
    const a=model.indices[i],b=model.indices[i+1],c=model.indices[i+2];
    if(Math.max(z(a),z(b),z(c))>=cutoff)top.push(a,b,c);
  }
  const ends=capture({...model,indices:Uint16Array.from(top),diamond:new Float32Array()},camera,rayReflection);
  const count=size*size,finish=new Uint8Array(count),visible=new Uint8Array(count);
  for(let p=0,i=0;p<count;p++,i+=4){
    if(!ends.pixels[i+3]||!tags[i]||Math.abs(frame.depth[p]-ends.depth[p])>.0001)continue;
    visible[p]=255;
    const u=(p%size+.5-camera.x*size)/(size*camera.k);
    const v=(camera.y*size-(Math.floor(p/size)+.5))/(size*camera.k);
    const depth=frame.depth[p]+3.3*basis[8];
    const height=u*basis[2]+v*basis[5]+depth*basis[8];
    if(height>=cutoff)finish[p]=view==="front"?255:Math.round(255*smooth((height-cutoff)/(.18*diameter)));
  }
  return {pixels:frame.pixels,tags,finish,visible,tips:ends.pixels};
}

function floor(view,x,y,stone){
  const camera=cameras[view],dx=x-camera.x,dy=y-camera.y;
  if(view==="front"){
    const head=.5*stone.length*camera.k,shoulder=gaussian(dx/.27);
    return 11*gaussian(dx/(.40*stone.width*camera.k))*gaussian((dy-head-.007)/.023)
      +4*shoulder*gaussian((dy-.053)/.025);
  }
  if(view==="profile"){
    return 18*gaussian((x-.506)/.115)*gaussian((y-.949)/.0045)
      +9*gaussian((x-.53)/.17)*gaussian((y-.951)/.01);
  }
  const factor=stone.length/12;
  return 8*gaussian((x-.28)/.23)*gaussian((y-.475)/.024)
    +14*gaussian((x-.73)/(.17*factor))*gaussian((y-(.634+.22*factor))/.025);
}

async function exportWornTips(image,mask,weight,metal){
  if(!process.env.OGIVE_WORN_PLATES)return;
  const pixels=Buffer.alloc(image.length);
  for(let p=0,i=0;p<mask.length;p++,i+=4){
    if(!mask[p])continue;
    pixels[i]=image[i];pixels[i+1]=image[i+1];pixels[i+2]=image[i+2];pixels[i+3]=mask[p];
  }
  const target=path.join(process.env.OGIVE_WORN_PLATES,cut,String(weight));
  await mkdir(target,{recursive:true});
  await sharp(pixels,{raw}).resize(1408,1408).png().toFile(path.join(target,metal+".png"));
}

// The fitting modules fetch model patches by public URL in the browser.
if(refinedSetting && !process.env.OGIVE_MESH_ROOT)
  globalThis.fetch=async url=>new Response(await readFile(path.join("public",url)));

async function loadMounting(weight) {
  if(refinedSetting && !process.env.OGIVE_MESH_ROOT){
    const dir=hdPear?finishedWorkshopModels+"/pear":mountingDirectory(cut,cut+"-plain",weight/100);
    const bytes=await readFile(path.join("public",dir,weight+".bin"));
    let model=readMounting(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
    if(!hdPear){
      model=await applySolitaireOgive(model,cut,weight);
      if(hasFittedBasket(cut,weight))model=await applyBasketProfile(model,cut,weight);
    }
    const finished=applyFinishedClaws(model,cut,weight);
    if(finished.clawVertexStart===undefined)throw Error("No fitted claw recipe for "+cut+"/"+weight);
    return finished;
  }
  const bytes=await readFile(path.join(meshRoot,cut,weight+".bin"));
  const model=readMounting(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  if(refinedSetting){
    const meta=JSON.parse(await readFile(path.join(meshRoot,cut,weight+".json"),"utf8"));
    for(const field of ["clawIndexStart","clawVertexStart"]){
      if(!Number.isInteger(meta[field]) || meta[field]<1)throw Error("Missing prong boundary in "+cut+"/"+weight+": "+field);
      model[field]=meta[field];
    }
  }
  if(cut==="round" && meshRoot==="public/models/solitaire-workshop-shafts-v1" && process.env.OGIVE_BASELINE!=="1"){
    return applyRoundClawFinish(model,weight,await readFile(path.join("public",roundClawFinishPath(weight))));
  }
  return model;
}

function stoneDimensions(model) {
  const gem=model.diamond;
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(let i=0;i<gem.length;i+=6){
    minX=Math.min(minX,gem[i]);maxX=Math.max(maxX,gem[i]);
    minY=Math.min(minY,gem[i+1]);maxY=Math.max(maxY,gem[i+1]);
  }
  return {lengthMm:maxY-minY,widthMm:maxX-minX};
}

const measurements=JSON.parse(await readFile("lib/solitaire-measurements.json","utf8"))[cut];
const largest=measurements?.["4"] ?? stoneDimensions(await loadMounting(400));
for(const weight of process.argv[3]?[Number(process.argv[3])]:[400,100,150,200,300]){
  const referenceRun=isPrototype && weight===400;
  size=Number(process.env.OGIVE_STUDIO_SIZE || (referenceRun || hdPear ? 1600 : 1184));
  raw={width:size,height:size,channels:4};
  const rawModel=await loadMounting(weight);
  const model = cut === "marquise" && process.env.OGIVE_WORKSHOP_MARQUISE === "1" ? polishMarquiseRail(rawModel) : rawModel;
  model.ringEngraving=!referenceRun;
  setCrownPhoto(model,{data:crown.data,width:crown.info.width,height:crown.info.height});
  const {lengthMm:length,widthMm:width}=measurements?.[String(weight/100)] ?? stoneDimensions(model);
  const dest=path.join(outputRoot,cut,String(weight));
  const diameter=1.4*Math.sqrt(length*width/(largest.lengthMm*largest.widthMm));
  await mkdir(dest,{recursive:true});
  for(const view of process.argv[4]?[process.argv[4]]:Object.keys(cameras)){
    const shot=photograph(model,view,diameter);
    // Apply one shared backdrop before exposing each alloy.
    for(let y=0,p=0;y<size;y++){
      const gradient=y/(size-1),paper=martiniTop.map((v,c)=>v+gradient*(martiniBottom[c]-v));
      for(let x=0;x<size;x++,p++){
        const i=4*p;
        if(shot.pixels[i+3])continue;
        const shadow=floor(view,(x+.5)/size,(y+.5)/size,{length,width});
        for(let c=0;c<3;c++)shot.pixels[i+c]=paper[c]-shadow;
        shot.pixels[i+3]=255;
      }
    }
    for(const [metal,palette] of Object.entries(curves[view])){
      const result=new Uint8ClampedArray(shot.pixels);
      for(let p=0,i=0;i<result.length;p++,i+=4){
        if(!shot.tags[i])continue;
        const tone=3*shot.pixels[i];
        if(!shot.finish){
          for(let c=0;c<3;c++)result[i+c]=palette.metal[tone+c];
          continue;
        }
        const spec=3*shot.tips[i],mix=shot.finish[p]/255;
        for(let c=0;c<3;c++)result[i+c]=(1-mix)*palette.metal[tone+c]+mix*palette.tips[spec+c];
      }
      if(view==="front")await exportWornTips(result,shot.visible,weight,metal);
      const exact=referenceRun && metal==="yellow" && !hdWidth;
      const name=metal+"-"+view+(exact?".webp":".avif");
      if(exact && approvedRoot){
        await copyFile(path.join(approvedRoot,cut,"photo",name),path.join(dest,name));
      }else if(exact){
        // Restore the original resolution for a full-size reference export.
        if(size!==1600)throw Error("Use OGIVE_STUDIO_SIZE=1600 or provide the approved plates");
        const width={front:1254,profile:960,threequarter:1000}[view];
        await sharp(result,{raw}).resize(width).removeAlpha().webp({quality:95,effort:5,smartSubsample:true})
          .toFile(path.join(dest,name));
      }else{
        await sharp(result,{raw}).resize(hdWidth || cameras[view].width).removeAlpha()
          .avif({quality:hdWidth ? 60 : 54,effort:3,chromaSubsampling:"4:4:4"}).toFile(path.join(dest,name));
      }
    }
    console.log(cut,weight,view);
  }
}
