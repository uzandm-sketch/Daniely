// From the checkout: node --import tsx scripts/render-pointed-oval-studio.mjs [weight] [view].
// Optionally export the four native claws for the hand photographer with OVAL_WORN_PLATES.
import {readFile, mkdir} from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {readMounting, setCrownPhoto} from "../lib/orbit/model.ts";
import {createSoftware} from "../lib/orbit/software.ts";
import {studioPolish} from "../lib/orbit/studio-polish.ts";
import {gradeDiamondPhoto} from "../lib/diamond-photo.ts";
import {martiniTop, martiniBottom} from "../lib/martini-backdrop.ts";
import {rolledBasis, shankPose} from "./ring-photo-camera.mjs";
import {profilePolish, mirrorLight} from "./solitaire-studio-light.mjs";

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
const folder="public/images/gallery/oval-plain/pointes-9434-v1";
const modelFolder="public/models/oval-solitaire-9434-v1";
const crown=await sharp(path.join(folder,"crown.webp")).ensureAlpha().raw().toBuffer({resolveWithObject:true});
const room=await sharp("public/images/orbit-studio.webp").ensureAlpha().raw().toBuffer({resolveWithObject:true});
const illumination={data:room.data,width:room.info.width,height:room.info.height};
const grey=Uint8Array.from({length:256*3},(_,i)=>Math.floor(i/3));
const size=1800,raw={width:size,height:size,channels:4};
const cameras={
  front:{x:.5,y:.485,k:.043,b:rolledBasis(0,Math.PI/2,0,false),crown:.96,width:1254},
  profile:{x:.5,y:.631,k:.031,b:rolledBasis(0,0,0,false),crown:.39,width:960},
  threequarter:{...shankPose("oval","threequarter","oval-plain"),crown:.83,width:1000},
};
const smooth=x=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t);};
const gaussian=x=>Math.exp(-x*x);

function girdleHeight(mounting){
  const gem=mounting.diamond;
  let radius=0,low=Infinity,high=-Infinity;
  for(let i=0;i<gem.length;i+=6)radius=Math.max(radius,Math.abs(gem[i]));
  for(let i=0;i<gem.length;i+=6){
    if(Math.abs(gem[i])<radius-.015)continue;
    low=Math.min(low,gem[i+2]);
    high=Math.max(high,gem[i+2]);
  }
  return (low+high)/2;
}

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
  return Math.round(255*mirrorLight(right,down,Math.max(0,towards)));
}

function photograph(model,view){
  const camera=cameras[view],basis=camera.b,girdle=girdleHeight(model);
  const frame=capture(model,camera,view==="profile"?profilePolish:studioPolish);
  const tags=new Uint8ClampedArray(frame.pixels.length);
  for(let p=0,i=0;p<frame.stone.length;p++,i+=4){
    tags[i]=frame.pixels[i+3]-frame.stone[p];
    tags[i+1]=frame.stone[p];
  }
  gradeDiamondPhoto({data:frame.pixels,width:size,height:size},tags,1);

  // Compare the terminal pass to the complete setting's depth. This respects
  // every occlusion by a stone facet or by an overlapping wire on the far side.
  const top=[],z=i=>model.metal[6*i+2];
  for(let i=0;i<model.indices.length;i+=3){
    const a=model.indices[i],b=model.indices[i+1],c=model.indices[i+2];
    if(Math.max(z(a),z(b),z(c))>=girdle-.02)top.push(a,b,c);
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
    finish[p]=Math.round(255*smooth((height-girdle+.01)/.35));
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
  if(!process.env.OVAL_WORN_PLATES)return;
  const pixels=Buffer.alloc(image.length);
  for(let p=0,i=0;p<mask.length;p++,i+=4){
    if(!mask[p])continue;
    pixels[i]=image[i];pixels[i+1]=image[i+1];pixels[i+2]=image[i+2];pixels[i+3]=mask[p];
  }
  const target=path.join(process.env.OVAL_WORN_PLATES,String(weight));
  await mkdir(target,{recursive:true});
  await sharp(pixels,{raw}).resize(1408,1408).png().toFile(path.join(target,metal+".png"));
}

const dimensions=JSON.parse(await readFile("lib/solitaire-measurements.json","utf8")).oval;
for(const weight of process.argv[2]?[Number(process.argv[2])]:[400,100,150,200,300]){
  const src=await readFile(path.join(modelFolder,weight+".bin"));
  const model=readMounting(src.buffer.slice(src.byteOffset,src.byteOffset+src.byteLength));
  setCrownPhoto(model,{data:crown.data,width:crown.info.width,height:crown.info.height});
  const {lengthMm:length,widthMm:width}=dimensions[String(weight/100)];
  const dest=path.join(folder,String(weight));
  await mkdir(dest,{recursive:true});
  for(const view of process.argv[3]?[process.argv[3]]:Object.keys(cameras)){
    const shot=photograph(model,view);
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
      for(let p=0,i=0;p<shot.finish.length;p++,i+=4){
        if(!shot.tags[i])continue;
        const tone=3*shot.pixels[i],spec=3*shot.tips[i],mix=shot.finish[p]/255;
        for(let c=0;c<3;c++)result[i+c]=(1-mix)*palette.metal[tone+c]+mix*palette.tips[spec+c];
      }
      if(view==="front")await exportWornTips(result,shot.visible,weight,metal);
      await sharp(result,{raw}).resize(cameras[view].width).removeAlpha()
        .webp({quality:88,effort:5,smartSubsample:true}).toFile(path.join(dest,metal+"-"+view+".webp"));
    }
    console.log("Oval solitaire",weight,view);
  }
}
