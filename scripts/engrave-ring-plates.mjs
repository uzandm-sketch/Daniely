import {readFileSync} from "node:fs";
import {readMounting} from "../lib/orbit/model.ts";
import {createSoftware} from "../lib/orbit/software.ts";
import {composeRing} from "../lib/ring-studio/compose.ts";
import {mountingDirectory} from "../lib/solitaire-crowns.ts";
import {shankPose} from "./ring-photo-camera.mjs";
import {crownHeight} from "./worn-reference.mjs";

const light = 210;
const palette = Uint8Array.from({length:256*3}, (_,i)=>Math.floor(i/3));
const bases = new Map();

function mount(product,carat) {
  const file="public"+mountingDirectory(product.cut,product.id,carat)+"/"+Math.round(carat*100)+".bin";
  if(!bases.has(file)) {
    const bytes=readFileSync(file);
    bases.set(file,readMounting(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)));
  }
  const base=bases.get(file);
  return product.category==="plain" ? {...base} : composeRing(base,product.id,carat);
}

// Project a small crop at double the delivery resolution. The same depth
// buffer as the 360° hides the mark behind the shoulder, claws and diamonds.
export function photoEngraving(product,angle,carat,width,mounting) {
  if (angle!=="profile" && angle!=="threequarter") return [];
  const pose=shankPose(product.cut,angle,product.id), b=pose.b;
  const model=mounting ?? mount(product,carat);
  if (angle==="profile" && product.category==="hiddenhalo") {
    pose.k=.073;
    pose.y=.39+pose.k*crownHeight(model.diamond.subarray(0,model.headDiamondLength??model.diamond.length));
  }
  // Locate the centre of the engraving at the inner shank radius.
  let radius=Infinity;
  for(let i=0;i<model.metal.length;i+=6) {
    if(model.metal[i]>3 && Math.abs(model.metal[i+2])<1.5 && model.metal[i+3]<-.65)
      radius=Math.min(radius,Math.hypot(model.metal[i],model.metal[i+2]));
  }
  if(!Number.isFinite(radius)) throw Error("Missing ring shank: "+product.id);
  const pixelsPerMm=width*pose.k;
  const side=Math.ceil(8.5*pixelsPerMm);
  const left=Math.floor(width*pose.x+pixelsPerMm*radius*b[0]-side/2);
  const top=Math.floor(width*pose.y-pixelsPerMm*radius*b[3]-side/2);
  if(left>=width || top>=width || top+side<=0 || left+side<=0) return [];

  const resolution=side*2;
  let rgba;
  const context={canvas:{width:resolution,height:resolution},
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:image=>{rgba=image.data;}};
  // This pass measures only the recessed lettering. Keep all metal at the
  // reference luminance, including faces polished separately in the showroom.
  const room={width:1,height:1,data:new Uint8ClampedArray([light,light,light,255])};
  const renderer=createSoftware(context,room,palette,undefined,()=>light);
  const {metal,indices,diamond,engravingPlacement}=model;
  renderer.setModel({metal,indices,diamond,engravingPlacement,ringEngraving:true});
  renderer.draw(b,0,false,{
    scale:34*pixelsPerMm/side,
    x:(width*pose.x+3.3*pixelsPerMm*b[2]-left)/side-.5,
    y:(width*pose.y-3.3*pixelsPerMm*b[5]-top)/side-.5
  });
  const stones=renderer.stoneMask();
  const samples=[];
  for(let y=Math.max(0,-top);y<Math.min(side,width-top);y++)
    for(let x=Math.max(0,-left);x<Math.min(side,width-left);x++) {
      const p=2*x+2*y*resolution;
      let delta=0;
      for(const i of [p,p+1,p+resolution,p+resolution+1])
        if(rgba[4*i+3] && !stones[i]) delta+=rgba[4*i]-light;
      if(Math.abs(delta)>=3) samples.push([4*((top+y)*width+left+x),delta/(4*light)]);
    }
  renderer.dispose();
  return samples;
}

// Use the registered metal mask of the real photograph. Leave the approved
// reflection and colour intact everywhere outside the recessed strokes.
export function applyPhotoEngraving(pixels,mask,samples) {
  for(const [i,relative] of samples) {
    const factor=1+relative*mask[i]/255;
    for(let c=0;c<3;c++) pixels[i+c]*=factor;
  }
}
