// node --import tsx scripts/render-engraving-details.mjs [ring-id ...]
// Crop the three-o'clock inner wall of each real mounting. Reuse a delivered
// detail only when its rendered pixels are identical at the gallery resolution.
import {createHash} from "node:crypto";
import {existsSync,mkdirSync,readFileSync,readdirSync,unlinkSync,writeFileSync} from "node:fs";
import sharp from "sharp";
import {products,isRing,usesRingStudio} from "../lib/catalog.ts";
import {mountingDirectory} from "../lib/solitaire-crowns.ts";
import {composeRing} from "../lib/ring-studio/compose.ts";
import {cameraBasis,readMounting} from "../lib/orbit/model.ts";
import {studioPolish} from "../lib/orbit/studio-polish.ts";
import {createSoftware} from "../lib/orbit/software.ts";
import materials from "../lib/studio-materials.json" with {type:"json"};

const output="public/images/engraving-detail";
const index="lib/engraving-details.json";
const selection=new Set(process.argv.slice(2));
const catalogue=products.filter(isRing);
for(const id of selection){
  if(!catalogue.some(ring=>ring.id===id))throw Error("Unknown ring: "+id);
}
const rings=selection.size ? catalogue.filter(ring=>selection.has(ring.id)) : catalogue;
const photos=selection.size ? JSON.parse(readFileSync(index,"utf8")) : {};
const previous=new Set(rings.flatMap(ring=>Object.values(photos[ring.id] ?? {})));
mkdirSync(output,{recursive:true});
const resolution=768, delivery=588;
const finish=["yellow","white","rose"];
const grey=Uint8Array.from({length:256*3},(_,i)=>Math.floor(i/3));
const room=await sharp("public/images/orbit-studio.webp").ensureAlpha().raw().toBuffer({resolveWithObject:true});
globalThis.document={createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:room.data})})})};
let pixels;
const canvas={canvas:{width:resolution,height:resolution},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:image=>{pixels=image.data}};
const engine=createSoftware(canvas,{naturalWidth:room.info.width,naturalHeight:room.info.height},grey,undefined,studioPolish);
const projected=cameraBasis(-.82,.12),basis=Float32Array.from(projected);
for (let k=0;k<3;k++){basis[k]=projected[k+3];basis[k+3]=-projected[k];}
const rendered=new Map();
const content=new Set();
function decode(file){
  const buffer=readFileSync(file);
  return readMounting(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength));
}
function detailMesh(model) {
  // Avoid tracing the faceted crown, far outside this macro exposure. Include
  // every intersecting metal/stone triangle, even when it can obscure a letter.
  let wall=Infinity;
  for(let i=0;i<model.metal.length;i+=6){
    const x=model.metal[i],y=model.metal[i+1],z=model.metal[i+2],nx=model.metal[i+3];
    if(x>4 && Math.abs(y)<.65 && Math.abs(z)<.45 && nx<-.65)wall=Math.min(wall,Math.hypot(x,z));
  }
  if(!Number.isFinite(wall))throw Error("Could not locate inner wall");
  const placement=model.engravingPlacement;
  const centreY=placement?.centerY ?? 0;
  const scale=34/(9.5*(placement?.scale ?? 1));
  const framing={scale,x:-(wall*basis[0]+centreY*basis[1]-3.3*basis[2])*scale/34,
    y:(wall*basis[3]+centreY*basis[4]-3.3*basis[5])*scale/34};
  const kept=[];
  function within(x,y,z,axis){
    const offset=axis*3;
    return ((x-wall)*basis[offset]+(y-centreY)*basis[offset+1]+z*basis[offset+2])*scale/34;
  }
  function select(mesh,indices){
    const compact=[],remapped=[],vertices=new Map();
    for(let i=0,n=indices?.length??mesh.length/6;i<n;i+=3){
      const triangle=[0,1,2].map(k=>(indices?indices[i+k]:i+k));
      let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity;
      for(const vertex of triangle) {
        const p=6*vertex,x=mesh[p],y=mesh[p+1],z=mesh[p+2];
        const u=within(x,y,z,0),v=within(x,y,z,1);
        left=Math.min(left,u);right=Math.max(right,u);bottom=Math.min(bottom,v);top=Math.max(top,v);
      }
      if(left>.51||right<-.51||top<-.51||bottom>.51)continue;
      for(const vertex of triangle) {
        let j=vertices.get(vertex);
        if(j===undefined) {
          j=compact.length/6;
          for(let k=0;k<6;k++)compact.push(mesh[6*vertex+k]);
          vertices.set(vertex,j);
        }
        if(indices)remapped.push(j);
      }
    }
    const buffer=Float32Array.from(compact);
    kept.push(Buffer.from(buffer.buffer));
    return {buffer,indices:Uint32Array.from(remapped)};
  }
  const band=select(model.metal,model.indices),stones=select(model.diamond);
  // The optical renderer accepts an empty gemstone array for a plain shank.
  const key=createHash("sha256").update(JSON.stringify([wall,placement])).update(kept[0]).update(Buffer.from(band.indices.buffer)).update(kept[1]).digest("hex");
  return {key,framing,mesh:{metal:band.buffer,indices:band.indices,diamond:stones.buffer,ringEngraving:true,engravingPlacement:placement}};
}
const background=Buffer.alloc(resolution*resolution*3);
for(let y=0;y<resolution;y++)for(let x=0;x<resolution;x++){
  const i=3*(y*resolution+x),edge=Math.min(.95,Math.hypot(x/resolution-.42,y/resolution-.36));
  for(let c=0;c<3;c++)background[i+c]=[251,247,240][c]-edge*[9,11,12][c];
}
async function photograph(model) {
  const {mesh,key,framing}=detailMesh(model);
  if(rendered.has(key))return rendered.get(key);
  engine.setModel(mesh);engine.draw(basis,0,false,framing);
  const gem=engine.stoneMask(),signed=createHash("sha256").update(pixels).update(gem).digest("hex").slice(0,14);
  if(!content.has(signed)){
    for(const metal of finish){
      const destination=output+"/"+signed+"-"+metal+".webp";
      if(selection.size && existsSync(destination))continue;
      const rgb=Buffer.from(background),lookup=materials.metal[metal].rgb;
      for(let i=0;i<gem.length;i++){
        const src=i*4,dst=i*3;
        if(!pixels[src+3])continue;
        const swatch=gem[i]?pixels.subarray(src,src+3):lookup[pixels[src]];
        rgb[dst]=swatch[0];rgb[dst+1]=swatch[1];rgb[dst+2]=swatch[2];
      }
      await sharp(rgb,{raw:{width:resolution,height:resolution,channels:3}}).resize(delivery,delivery)
        .webp({quality:89,effort:4,smartSubsample:true}).toFile(destination);
    }
    content.add(signed);
  }
  rendered.set(key,signed);
  return signed;
}
const bases=new Map();
for(const ring of rings){
  const variants={};
  for(const ct of ring.ct){
    const directory=mountingDirectory(ring.cut,ring.id,ct);
    const weight=Math.round(ct*100),file="public"+directory+"/"+weight+".bin";
    if(!bases.has(file))bases.set(file,decode(file));
    const original=bases.get(file);
    variants[weight]=await photograph(usesRingStudio(ring)?composeRing(original,ring.id,ct):original);
  }
  photos[ring.id]=variants;
  console.log(ring.id);
}
writeFileSync(index,JSON.stringify(photos)+"\n");
const referenced=new Set(Object.values(photos).flatMap(variants=>Object.values(variants)));
for(const name of readdirSync(output)) {
  const match=/^([0-9a-f]{14})-(?:yellow|white|rose)\.webp$/.exec(name);
  if(match && !referenced.has(match[1]) && (!selection.size || previous.has(match[1])))unlinkSync(output+"/"+name);
}
