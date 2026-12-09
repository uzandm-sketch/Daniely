// Pre-render the lead images using the same geometry, cameras, crowns and
// metal palettes as the interactive gallery. node --import tsx scripts/render-2225-covers.mjs
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import sharp from 'sharp';
import {drawBezelStudio} from '../lib/bezel-studio.ts';
import {readMounting,setCrownPhoto} from '../lib/orbit/model.ts';
import {readPairedArchive,assemblePaired} from '../lib/orbit/paired-mesh.ts';
import {createSoftware} from '../lib/orbit/software.ts';
import {studioPolish} from '../lib/orbit/studio-polish.ts';
import {studioCamera} from '../lib/paired-gallery-render.ts';
import {pairedBasis} from '../lib/paired-settings.ts';
sharp.concurrency(1);
const metals=['yellow','white','rose'];
import {solitaireGoldPalette as palette} from '../lib/material-finish.ts';
const cuts='round oval pear marquise emerald princess asscher radiant cushion heart'.split(' ');
const root='public/images/',models='public/models/';
const b=gunzipSync(fs.readFileSync(models+'paired-jewellery-v1.bin'));
const archive=readPairedArchive(new DataView(b.buffer,b.byteOffset,b.byteLength));
async function pixels(file,rotation=0){
 const {data,info}=await sharp(root+file).rotate(rotation).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 return {...info,data};
}
const room=await pixels('orbit-studio.webp');
const size=800;
let data;
const ctx={canvas:{width:size,height:size},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:img=>data=img.data};
function shot(){return sharp(Buffer.from(data),{raw:{width:size,height:size,channels:4}})}
for(const cut of (process.argv.length>2?process.argv.slice(2):cuts)){
 const src='prong-studs/'+cut+'/crown.webp';
 const crown=await pixels(src);
 const v=fs.readFileSync(models+'pendant-bezel/'+cut+'/100-open.bin');
 const m=readMounting(v.buffer.slice(v.byteOffset,v.byteOffset+v.byteLength));
 setCrownPhoto(m,crown,m.diamond.length/6,'xz');
 for(let i=0;i<3;i++){
  drawBezelStudio(ctx,room,m,cut,i,'front');
  await shot().flatten({background:'#ffffff'}).resize(640).webp({quality:93}).toFile(root+'bezel-pendants/'+cut+'/'+metals[i]+'-face.webp');
 }
 for(const kind of ['ear','bracelet']){
  const key=kind+'/bezel/'+cut;
  const piece=archive.header.models[key+'/100'];
  const photo=piece.r?await pixels(src,-90):crown;
  const mount=assemblePaired(archive,piece,kind,'macro');
  setCrownPhoto(mount,photo,mount.diamond.length/6,'xy',.72);
  const cam=studioCamera(mount,kind,key,'front');
  const engine=createSoftware(ctx,room,palette,undefined,studioPolish,undefined,"bezel");
  engine.setModel(mount);engine.draw(cam.basis,0,false,cam.framing);
  await shot().flatten({background:'#f6f5f1'}).resize(640).webp({quality:93}).toFile(root+'paired-jewellery/'+key+'/100/front.webp');
  engine.dispose();
  if(kind==='bracelet'&&cut==='oval'){
   // Register the revised head on the original wrist at 10 px/mm.
   const bare=assemblePaired(archive,{...piece,m:piece.m.slice(0,1)},kind,'macro');
   setCrownPhoto(bare,photo,bare.diamond.length/6,'xy',.72);
   const rig=createSoftware(ctx,room,palette,undefined,studioPolish,undefined,"bezel");
   rig.setModel(bare);
   rig.draw(pairedBasis(0,0),0,false,{scale:34/(12*bare.mmScale),x:0,y:0});
   const overlay=await shot().rotate(74,{background:{r:0,g:0,b:0,alpha:0}}).resize(150).png().toBuffer();
   const path=root+'bracelets-forza-18/oval-chainbezel/';
   await sharp(path+'worn.webp').composite([{input:overlay,left:542,top:326}]).webp({quality:92}).toFile(path+'worn-2225.webp');rig.dispose();
  }
 }
 console.log(cut);
}
