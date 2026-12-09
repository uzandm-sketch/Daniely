// Studio and registered hand views rendered from the exact meshes used by the 360 viewer.
// Run after build-emerald-trilogy.py using node --import tsx.
import {mkdir, readFile} from "node:fs/promises";
import sharp from "sharp";
import {trilogyDesign} from "../lib/emerald-trilogy.ts";
import {readMounting, setCrownPhoto, cameraBasis} from "../lib/orbit/model.ts";
import {createSoftware} from "../lib/orbit/software.ts";
import {shankPose} from "./ring-photo-camera.mjs";
// Registration on the 1254 px catalogue hand.
const handTileWidth=414, handTileHeight=174;
const handPixelsPerMm=size=>343*Math.PI/Number(size);
function handCoverage(x,y){
 const u=x+.5-handTileWidth/2, v=y+.5-handTileHeight/2;
 return Math.max(0,Math.min(1,Math.min(u+172+.18*v,172-.05*v-u)/7));
}

async function image(file) {
  const {data,info}=await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {data, width:info.width, height:info.height};
}
const room=await image("public/images/orbit-studio.webp");
// An optional third argument selects another catalogue trilogy.
const design=process.argv[3] ? trilogyDesign(process.argv[3]) : undefined;
if(process.argv[3] && !design) throw new Error("Unknown trilogy design");
const cut=design?.cut ?? "emerald";
const folder=design ? "trilogies/"+design.id : "emerald-trilogy";
const crown=await image("public/images/collection-crowns/"+cut+".webp");
const width=1160;
const paper=await sharp("public/images/demi-tour/papier-studio.webp").resize(width,width).png().toBuffer();
const hand=await sharp("scripts/assets/round-studio-hand.webp").resize(1254,1254).png().toBuffer();
const neutral=Uint8Array.from({length:256*3},(_,i)=>Math.floor(i/3));
let raster;
const context={
 canvas:{width,height:width},
 createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
 putImageData:im=>{raster=im.data}
};
const renderer=createSoftware(context,room,neutral,undefined,undefined,undefined,true);
const poses={
 front:cameraBasis(0,Math.PI/2),
 profile:cameraBasis(0,.025),
 threequarter:shankPose(cut,"threequarter","trilogy").b,
 worn:cameraBasis(0,1.47),
};
for(const ct of (process.argv[2] ? [Number(process.argv[2])] : [150,100,200])){
 const out='public/images/'+folder+'/'+ct;
 await mkdir(out,{recursive:true});
 const buf=await readFile('public/models/'+folder+'/'+ct+'.bin');
 const model=readMounting(Uint8Array.from(buf).buffer);
 model.ringEngraving=true;
 setCrownPhoto(model,crown,design?.centreVertices ?? 834,"xy",.33);
 renderer.setModel(model);
 for(const [name,basis] of Object.entries(poses)){
  if(process.argv[4] && !process.argv[4].split(",").includes(name)) continue;
  const worn=name==="worn";
  if(worn){
   const indices=[];
   for(let i=0;i<model.indices.length;i+=3){
    const tri=model.indices.subarray(i,i+3);
    if(tri.every(j=>model.metal[j*6+2]>=2.8))indices.push(...tri);
   }
   renderer.setModel({...model,indices:Uint16Array.from(indices)});
  }
  const px=worn?2*handPixelsPerMm("54"):width*(name==="profile"?.034:.041);
  const scale=34*px/width;
  let top=-Infinity, bottom=Infinity;
  for(const part of [model.diamond,model.metal]) for(let i=0;i<part.length;i+=6){
    const v=basis[3]*part[i]+basis[4]*part[i+1]+basis[5]*(part[i+2]-3.3);
    top=Math.max(top,v);bottom=Math.min(bottom,v);
  }
  const y=px/width*(worn?basis[5]*12:(top+bottom)/2);
  for(const [colour,metal] of ["yellow","white","rose"].entries()){
   renderer.draw(basis,colour,false,{scale,x:0,y});
   const data=Buffer.from(raster);

   const raw={width,height:width,channels:4};
   let photo;
   if(worn){
    const w=design ? 510 : handTileWidth,h=220;
    // A wide setting can overhang the edge of the finger. Occlude only the
    // lower shank, recovering each visible surface height from the depth buffer.
    if(design){
     const depth=renderer.surfaceDepth();
     for(let row=width/2-h;row<width/2+h;row++)for(let col=width/2-w;col<width/2+w;col++){
      const i=row*width+col;
      if(!data[i*4+3])continue;
      const screenUp=(width*(.5+y)-row-.5)/px;
      const z=3.3+screenUp*basis[5]+depth[i]*basis[8];
      const top=Math.min(1,Math.max(0,(z-8.4)/.6));
      const skin=handCoverage((col-width/2)/2+handTileWidth/2,(row-width/2)/2+handTileHeight/2);
      data[i*4+3]*=Math.max(top,skin);
     }
    }
    const tile=await sharp(data,{raw}).extract({left:width/2-w,top:width/2-h,width:2*w,height:2*h})
      .resize(w,h).raw().toBuffer();
    if(!design)for(let v=0;v<h;v++)for(let u=0;u<w;u++)tile[(v*w+u)*4+3]*=handCoverage(u,v-(h-handTileHeight)/2);
    const rotated=await sharp(tile,{raw:{width:w,height:h,channels:4}}).rotate(19.824,{background:'#00000000'}).png().toBuffer({resolveWithObject:true});
    const left=Math.round(502-rotated.info.width/2),top=Math.round(555-rotated.info.height/2);
    const shadow=await sharp(rotated.data).linear([0,0,0,.20],[60,42,30,0]).blur(2).png().toBuffer();
    photo=sharp(hand).composite([{input:shadow,left,top:top+3},{input:rotated.data,left,top}]);
   }else{
    const sy=(.5+y-bottom*px/width)*width;
    const rx=width*(name==='profile'?.105:.24);
    const shadow=Buffer.from('<svg width="'+width+'" height="'+width+'"><defs><radialGradient id="s"><stop offset="0" stop-color="#725846" stop-opacity=".19"/><stop offset="1" stop-color="#725846" stop-opacity="0"/></radialGradient></defs><ellipse cx="'+width/2+'" cy="'+sy+'" rx="'+rx+'" ry="22" fill="url(#s)"/></svg>');
    photo=sharp(paper).composite([{input:shadow},{input:data,raw}]);
   }
   await sharp(await photo.png().toBuffer()).resize(800).webp({quality:83,effort:4}).toFile(out+'/'+metal+'-'+name+'.webp');
  }
  console.log(ct,name);
 }
}
renderer.dispose();
