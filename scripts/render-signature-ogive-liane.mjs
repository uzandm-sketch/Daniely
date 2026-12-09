// Render only the portion above the central bearing, registered to the actual photographs.
// The six posts are cast into the floral body. The side settings use the original STL.
import {mkdir,readFile} from "node:fs/promises";
import {join} from "node:path";
import sharp from "sharp";
import {readMounting,setCrownPhoto} from "../lib/orbit/model.ts";
import {createSoftware} from "../lib/orbit/software.ts";
import {rolledBasis} from "./ring-photo-camera.mjs";

const [oldFile,newFile,destination]=process.argv.slice(2);
if(!destination)throw new Error("Supply the original and finished models and an isolated output folder");
const cameras={
  front:[.00081,1.57032,.00013,28.5777,360.08,360.13,244,245,232],
  profile:[.01263,-.01198,-.00360,23.2863,360.57,85.83,247,3,228],
  threequarter:[-.57922,.50053,.00071,24.8922,360.04,86.80,243,0,234],
  worn:[-.05192,1.55475,.40096,23.4648,447.95,506.95,345,399,209],
};
const girdle=14.748, bearing=14.40, supersample=3;
async function readImage(file){
 const {data,info}=await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 return {data,width:info.width,height:info.height};
}
const room=await readImage("public/images/orbit-studio.webp");
const crown=await readImage("public/images/collection-crowns/round.webp");
for(const [variant,file] of Object.entries({old:oldFile,finished:newFile})){
 const model=readMounting(Uint8Array.from(await readFile(file)).buffer);
 setCrownPhoto(model,crown,model.diamond.length/(6*5),"xy",-.12);
 for(const [angle,params] of Object.entries(cameras)){
  const [yaw,pitch,roll,mm,cx,cy,left,top,size]=params;
  const width=size*supersample, raw={width,height:width,channels:4};
  const dir=join(destination,angle);await mkdir(dir,{recursive:true});
  let frame;
  const context={canvas:{width,height:width},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:image=>{frame=image.data}};
  const renderer=createSoftware(context,room,new Uint8Array(256*9),undefined,undefined,undefined,true);
  renderer.setModel(model);
  const b=rolledBasis(yaw,pitch,roll,false);
  const x=(cx-left-(girdle-3.3)*mm*b[2])/size-.5;
  const y=(cy-top+(girdle-3.3)*mm*b[5])/size-.5;
  for(const [index,metal] of ["yellow","white","rose"].entries()){
   renderer.draw(b,index,false,{scale:mm*34/size,x,y});
   await sharp(Buffer.from(frame),{raw}).resize(size,size).png().toFile(join(dir,(variant==="old"?"old-":"")+metal+".png"));
   if(index!==0)continue;
   const depth=renderer.surfaceDepth(),stone=renderer.stoneMask(),mask=Buffer.alloc(width*width);
   for(let row=0;row<width;row++)for(let col=0;col<width;col++){
    const i=row*width+col;
    if(!frame[4*i+3]||stone[i])continue;
    const dx=(col+.5-width*(.5+x))/(supersample*mm);
    const dy=(width*(.5+y)-row-.5)/(supersample*mm);
    const z=3.3+dx*b[2]+dy*b[5]+depth[i]*b[8];
    const height=Math.max(0,Math.min(1,(z-bearing+.02)/.36));
    mask[i]=Math.round(255*height*height*(3-2*height));
   }
   await sharp(mask,{raw:{width,height:width,channels:1}}).resize(size,size).png().toFile(join(dir,variant+"-tips.png"));
  }
  renderer.dispose();
 }
}
