// Render the default 3.6 mm / 56 overlay for immediate gallery thumbnails.
// Run from the project root with node --import tsx scripts/render-demi-tour-hands.mjs.
import {mkdir,readFile} from "node:fs/promises";
import sharp from "sharp";
import {buildRing,parseMesh} from "../lib/demi-tour-mesh.ts";
import {demiTourCameraRadius,demiTourWornCrown} from "../lib/demi-tour-studio.ts";
import {halfBandTone} from "../lib/half-band.ts";
import {cameraBasis} from "../lib/orbit/model.ts";
import {createSoftware} from "../lib/orbit/software.ts";
import {bandGold as palette} from "../lib/orbit/demi-tour-polish.ts";
import {handTileWidth as tileWidth,handTileHeight as tileHeight,handRenderWidth as renderWidth,handPixelsPerMm,handCoverage} from "../lib/demi-tour-hand-fit.ts";

const folder="public/images/demi-tour/hand-v3";
await mkdir(folder,{recursive:true});

const input=await readFile("public/models/demi-tour/atelier.bin");
const geometry=parseMesh(input.buffer.slice(input.byteOffset,input.byteOffset+input.byteLength));
const crown=await sharp("public"+demiTourWornCrown).ensureAlpha().raw().toBuffer({resolveWithObject:true});
geometry.crown={width:crown.info.width,height:crown.info.height,data:crown.data};
const studio=await sharp("public/images/orbit-studio.webp").ensureAlpha().raw().toBuffer({resolveWithObject:true});
const room={width:studio.info.width,height:studio.info.height,data:studio.data};
const metals=["yellow","white","rose"];
const neutral=Uint8Array.from({length:256*3},(_,i)=>Math.floor(i/3));
let pixels;
const context={canvas:{width:renderWidth,height:renderWidth},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:im=>{pixels=im.data;}};
const engine=createSoftware(context,room,neutral,undefined,undefined,halfBandTone);
const basis=cameraBasis(0,1.47);
const mm=3.6,size="56";
const model=buildRing(geometry,Number(size),mm);
// The photographed finger conceals the underside. Keep the upper half of
// the actual mounting, including its two shoulders and all the stones.
const visible=[];
for(let j=0;j<model.indices.length;j+=3){
 const a=model.indices[j],b=model.indices[j+1],c=model.indices[j+2];
 if((model.metal[6*a+2]+model.metal[6*b+2]+model.metal[6*c+2])/3>3.3)visible.push(a,b,c);
}
engine.setModel({...model,indices:new model.indices.constructor(visible)});
// Register the selected inside diameter against the same finger width used
// by the solitaire photographs. Larger finger sizes reduce the apparent
// diameter of a fixed-calibre stone in this otherwise identical crop.
const pxPerMm=handPixelsPerMm(size);
const seatRadius=demiTourCameraRadius(size,mm);
engine.draw(basis,0,false,{scale:pxPerMm*34/renderWidth,x:0,y:pxPerMm*basis[5]*seatRadius/renderWidth});
const gems=engine.stoneMask();
for(const [m,metal] of metals.entries()){
 const tile=Buffer.alloc(tileWidth*tileHeight*4);
 for(let y=0;y<tileHeight;y++)for(let x=0;x<tileWidth;x++){
  const contact=handCoverage(x,y);
  const source=(y+(renderWidth-tileHeight)/2)*renderWidth+x+(renderWidth-tileWidth)/2;
  const from=4*source,to=4*(y*tileWidth+x);
  if(!pixels[from+3]||!contact)continue;
  const shade=gems[source]?pixels.subarray(from,from+3):palette[metal][pixels[from]];
  tile[to]=shade[0];tile[to+1]=shade[1];tile[to+2]=shade[2];tile[to+3]=Math.round(contact*255);
 }
 await sharp(tile,{raw:{width:tileWidth,height:tileHeight,channels:4}}).webp({quality:90,alphaQuality:100,effort:4})
  .toFile(folder+"/36-56-"+metal+".webp");
}
engine.dispose();
