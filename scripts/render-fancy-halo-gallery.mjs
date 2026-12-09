// Render one material plate per camera, shared by the three gold finishes.
// node --import tsx scripts/render-fancy-halo-gallery.mjs [cut] [weight] [style]
import {composeHaloFront} from "../lib/halo-front-light.ts";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import {readMounting, cameraBasis, setCrownPhoto} from "../lib/orbit/model.ts";
import {haloStudioFrame, haloStudioViews, measureHaloHead} from "../lib/halo-studio-framing.ts";
import {createSoftware} from "../lib/orbit/software.ts";
import {studioPolish} from "../lib/orbit/studio-polish.ts";
import {applyMetalFinish} from "../lib/material-finish.ts";

const metadata=JSON.parse(fs.readFileSync("lib/fancy-halo-geometry.json"));
const [cutFilter, weightFilter, styleFilter]=process.argv.slice(2);
const palette=JSON.parse(fs.readFileSync("lib/princess-gold.json"));
const metals=["yellow","white","rose"];
const neutral=Uint8Array.from({length:768},(_,i)=>Math.floor(i/3));
const size=640;
const proofRoot=process.env.DANIELY_REVIEW_OUTPUT;
sharp.concurrency(1);
async function pixels(filename) {
  const {data,info}=await sharp(filename).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {width:info.width,height:info.height,data:new Uint8ClampedArray(data)};
}
const room=await pixels("public/images/orbit-studio.webp");
const {yaw,pitch}=haloStudioViews.front;
const view=cameraBasis(yaw,pitch);

for(const [cut,weights] of Object.entries(metadata)) {
  if(cutFilter && cut!==cutFilter)continue;
  const crown=await pixels("public/images/pendant-"+cut+"/couronne-e.webp");
  for(const [weight,options] of Object.entries(weights)) for(const [style,setting] of Object.entries(options.styles)) {
    if((weightFilter&&weightFilter!==weight)||(styleFilter&&styleFilter!==style))continue;
    if(!proofRoot && style==="open" && weight!=="100")continue;
    const folder=path.join(proofRoot || "public/images/pendant-fancy-halo",cut,style,weight);
    fs.mkdirSync(folder,{recursive:true});
    const b=fs.readFileSync("public/models/pendant-fancy-halo/"+cut+"/"+style+"/"+weight+".bin");
    const model=readMounting(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
    setCrownPhoto(model,crown,options.centralVertices,"xz");
    const headBounds=measureHaloHead(model,setting.chainStartVertex);
    let raster;
    const ctx={canvas:{width:size,height:size},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:im=>{raster=im.data;}};
    const engine=createSoftware(ctx,room,neutral,undefined,studioPolish);
    engine.setModel(model);
    // Front skins supply the initial studio view and each lifestyle framing.
    // Profile and three-quarter are rendered to the same scale inside the camera worker.
    {
      const angle="front";
      const focus=haloStudioFrame(headBounds,view);
      const scale=focus.scale/34;
      const targetY=.5+focus.y-headBounds.stoneMidZ*scale;
      engine.draw(view,0,false,focus);
      const gem=engine.stoneMask(), packed=new Uint8ClampedArray(raster);
      const source=new Uint8ClampedArray(raster);
      let head;
      if(angle==="front"){
        const indices=model.indices;
        model.indices=indices.subarray(0,setting.chainStartIndex);
        engine.draw(view,0,false,focus);
        head=raster;
        model.indices=indices;
      }
      const mask=new Uint8ClampedArray(packed.length);
      // The luma plane carries reflections; the lossless alpha plane stores the material ID.
      // Chain pixels are a separate ID so the same head fits both photographed scenes.
      for(let p=0,i=0;p<gem.length;p++,i+=4)if(packed[i+3]){
        if(gem[p]){
          // Retain the original graphite/steel/white diamond shading and a distinct tag.
          const l=packed[i+1];packed[i]=packed[i+1]=packed[i+2]=l;
        }else{
          mask[i]=255;packed[i+1]=packed[i+2]=packed[i];packed[i+3]=head && !head[i+3] ? 92 : 180;
        }
      }
      // Derive the very same per-shot gold curves used by gallery masters.
      const lut=[];
      for(const [index,metal] of metals.entries()){
        const rgb=Uint8ClampedArray.from(source);
        for(let i=0;i<rgb.length;i+=4)if(mask[i]){
          const c=palette[metal][packed[i]];for(let j=0;j<3;j++)rgb[i+j]=c[j];
        }
        applyMetalFinish(rgb,mask,index);
        const colors=Uint8Array.from(palette[metal].flat());
        for(let i=0;i<rgb.length;i+=4)if(mask[i])colors.set(rgb.subarray(i,i+3),3*packed[i]);
        lut.push(Buffer.from(colors).toString("base64"));
        if(angle==="front" && metal==="yellow" && (proofRoot || (weight==="100" && style==="tight"))) {
          const frame=composeHaloFront(size,{width:size,height:size,data:rgb},p=>packed[4*p+3]);
          await sharp(frame,{raw:{width:size,height:size,channels:4}}).webp({quality:85,effort:3}).toFile(path.join(folder,"yellow-front.webp"));
        }
      }
      // A tight rectangular crop is cheaper to ship/decode, particularly for profiles.
      let left=size,right=-1,top=size,bottom=-1;
      for(let p=0,i=3;p<gem.length;p++,i+=4)if(packed[i]){
        const x=p%size,y=Math.floor(p/size);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      }
      const crop={left,top,width:right-left+1,height:bottom-top+1};
      const plate=await sharp(packed,{raw:{width:size,height:size,channels:4}}).extract(crop).webp({quality:75,alphaQuality:100,effort:4}).toBuffer();
      // Pack header and WebP in one file. All metadata lengths are little-endian.
      const contacts=setting.chainContacts.map(([x,_y,z])=>[
        size*(.5+focus.x+x*scale),size*(.5+focus.y-(z-3.3)*scale)
      ]);
      const info=Buffer.from(JSON.stringify({size,left,top,contacts,pixelScale:size*scale,centerY:targetY*size}),"utf8");
      const block=Buffer.alloc(2);block.writeUInt16LE(info.length);
      fs.writeFileSync(path.join(folder,angle+".plate"),Buffer.concat([block,info,...lut.map(b=>Buffer.from(b,"base64")),plate]));
    }
    engine.dispose();
    console.log(cut,weight,style);
  }
}
