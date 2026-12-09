// Register the native ogive geometry and studio exposures on the original plates.
// Export the original-size studio plates using render-ring-collection.mjs <cut>
// --collection --ring-ogive-final --output=work/ogive-scenes/scene. Repeating with
// --catalogue produces scene-covers; --view=worn produces the bare registered hand.
// node --import tsx scripts/build-ring-ogive-plates.mjs <cut> [weight]
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {gzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import sharp from "sharp";
import {readMounting} from "../lib/orbit/model.ts";
import {products,usesRingStudio} from "../lib/catalog.ts";
import {composeRing} from "../lib/ring-studio/compose.ts";
import {clawFinishes} from "./worn-reference.mjs";
import {camera,capture} from "./plate-ring-ogive.mjs";

const oldRoot=process.env.COLLECTION_OLD_ROOT??"public/models/solitaires-v1";
const standard=process.env.OGIVE_MESH_ROOT??"work/ogive-models";
const collection=process.env.COLLECTION_MESH_ROOT??"work/ogive-collection";
const cut=process.argv[2],weights=process.argv[3]?[Number(process.argv[3])]:[100,150,200,300,400];
const destination=join(process.env.COLLECTION_PLATE_ROOT??"public/images/ring-ogive-v1",cut);
const family=products.filter(p=>p.cut===cut && usesRingStudio(p));
if(family.length!==7)throw Error("Unexpected collection: "+cut);
mkdirSync(destination,{recursive:true});
const cap=(await clawFinishes())[0];cap.rgb=Buffer.alloc(41*41*3,255);
const curves=JSON.parse(readFileSync("scripts/assets/oval-pointes-studio-curves.json"));
for(const finish of Object.values(curves))for(const curve of Object.values(finish))curve.tips=Buffer.from(curve.tips,"base64");
const unpack=file=>{const b=readFileSync(file);return readMounting(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));};

for(const weight of weights){
  const dir=["round","oval","heart"].includes(cut)?collection:standard;
  const old=unpack(join(oldRoot,cut,weight+".bin")),finished=unpack(join(dir,cut,weight+".bin"));
  const meta=JSON.parse(readFileSync(join(dir,cut,weight+".json")));
  const rows={},content=[],dedup=new Map();let left=2,top=2,height=0;
  for(const product of family.filter(p=>!process.env.COLLECTION_PROOF_IDS||process.env.COLLECTION_PROOF_IDS.split(",").includes(p.id))){
    const id=product.id,before=composeRing(old,id,weight/100),after=composeRing(finished,id,weight/100,old);
    const views=["front","profile","threequarter","worn",...(weight===100?["catalogue"]:[])];
    for(const angle of views){
      const catalogue=angle==="catalogue",view=catalogue?"front":angle;
      const p=camera(cut,id,view,old,before,catalogue);
      const size=view==="worn"?640:(view==="profile"&&id.includes("-hiddenhalo"))?780:544;
      const patches=capture(before,after,old,finished,p,size,meta,cap,id);
      if(!patches.length)throw Error("Missing claws: "+[id,weight,view]);
      const folder=process.env.COLLECTION_SCENE_ROOT??"work/ogive-scenes";
      const metals=catalogue?["yellow"]:["yellow","white","rose"];
      const raw=await Promise.all(metals.map(gold=>{
        const source=catalogue?join(folder,"scene-covers",id+".webp"):join(folder,view==="worn"?"hand":"scene",id,String(weight),gold+"-"+view+".webp");
        return sharp(source).resize(size,size).removeAlpha().raw().toBuffer();
      }));
      const palettes=metals.map(g=>curves[view==="worn"?"front":view][g].tips);
      const boxes=patches.map(({x,y,w,h,data})=>{
        const rgb=Buffer.alloc(w*h*4),deltas=Array.from({length:2},()=>Buffer.alloc(w*h*3,128));
        for(let i=0;i<w*h;i++){
          const oldAlpha=data[4*i]/255,newAlpha=data[4*i+1]/255;
          const opacity=Math.max(oldAlpha,newAlpha);
          if(!opacity)continue;
          const pixel=3*((y+Math.floor(i/w))*size+x+i%w);
          const high=newAlpha*data[4*i+3]/255,reflect=3*data[4*i+2];
          // The full revised exposure restores the exact setting behind the old
          // terminal, including its original faceted stones and registered hand.
          const tones=raw.map((plate,m)=>[0,1,2].map(c=>
            plate[pixel+c]*(1-high)+palettes[m][reflect+c]*high));
          for(let c=0;c<3;c++)rgb[4*i+c]=Math.round(tones[0][c]);
          const luma=([r,g,b])=>(r+2*g+b)/4;
          const master=luma(tones[0]);
          for(let m=1;m<metals.length;m++){
            const target=tones[m],y=luma(target),shift=deltas[m-1];
            // Keep the absolute chroma of each photographed finish. Subtracting
            // three downsampled RGB channels would create false complementary
            // colours on the sharp boundary between a white prong and diamond.
            shift[3*i]=Math.round((y-master)/2)+128;
            shift[3*i+1]=Math.round((target[0]-y)/2)+128;
            shift[3*i+2]=Math.round((target[2]-y)/2)+128;
          }
          rgb[4*i+3]=Math.round(255*opacity);
        }
        if(metals.length>1){
          // Extend the local tint two pixels past transparent boundaries, so its
          // low-frequency encoding cannot leave a yellow border on white gold.
          for(let j=0;j<h;j++)for(let i=0;i<w;i++){
            const px=j*w+i;
            if(rgb[4*px+3])continue;
            let nearest=-1,distance=Infinity;
            for(let y=Math.max(0,j-2);y<Math.min(h,j+3);y++)for(let x=Math.max(0,i-2);x<Math.min(w,i+3);x++){
              const q=y*w+x,d=(x-i)**2+(y-j)**2;
              if(d<distance&&rgb[4*q+3]){nearest=q;distance=d;}
            }
            if(nearest>=0)for(const delta of deltas)delta.copy(delta,3*px,3*nearest,3*nearest+3);
          }
        }
        const key=createHash("sha256").update(w+"x"+h+"/").update(rgb).update(deltas[0]).update(deltas[1]).digest("hex");
        if(dedup.has(key))return [x,y,w,h,...dedup.get(key)];
        if(left+w+2>1024){left=2;top+=height+4;height=0;}
        const placed=[left,top];dedup.set(key,placed);
        content.push({rgb,deltas,w,h,left,top});left+=w+4;height=Math.max(height,h);
        return [x,y,w,h,...placed];
      });
      rows[id+"/"+angle]=[size,boxes];
    }
  }
  const sheetHeight=top+height+2;
  const rgba=Buffer.alloc(1024*sheetHeight*4),tints=Array.from({length:2},()=>Buffer.alloc(1024*sheetHeight*3,128));
  for(const item of content)for(let y=0;y<item.h;y++){
    const offset=(item.top+y)*1024+item.left;
    item.rgb.copy(rgba,4*offset,4*y*item.w,4*(y+1)*item.w);
    for(let m=0;m<2;m++)item.deltas[m].copy(tints[m],3*offset,3*y*item.w,3*(y+1)*item.w);
  }
  const slab=await sharp(rgba,{raw:{width:1024,height:sheetHeight,channels:4}})
    .webp({quality:83,alphaQuality:95,effort:6,smartSubsample:true}).toBuffer();
  const shifts=await Promise.all(tints.map(bitmap=>sharp(bitmap,{raw:{width:1024,height:sheetHeight,channels:3}})
    .resize(512,Math.ceil(sheetHeight/2),{fit:"fill"}).webp({quality:84,effort:5,smartSubsample:true}).toBuffer()));
  const header=Buffer.from(JSON.stringify(rows)),length=Buffer.alloc(20);
  length.write("RGO4");length.writeUInt32LE(header.length,4);
  [slab,...shifts].forEach((image,i)=>length.writeUInt32LE(image.length,8+4*i));
  const bytes=gzipSync(Buffer.concat([length,header,slab,...shifts]),{level:9,mtime:0});
  writeFileSync(join(destination,weight+".bin"),bytes);
  console.log(cut,weight,bytes.length);
}
