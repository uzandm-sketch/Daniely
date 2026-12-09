import sharp from 'sharp';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {products} from '../../lib/catalog.ts';
import {bezelDepthMm,bezelModelUrl} from '../../lib/bezel-settings.ts';
import {readMounting} from '../../lib/orbit/model.ts';
import {drawBezelProfile} from '../../lib/bezel-profile.ts';
const {data,info}=await sharp('public/images/orbit-studio.webp').ensureAlpha().raw().toBuffer({resolveWithObject:true});
let count=0;
for(const p of products.filter(p=>p.category==='bezelpendant'))for(const ct of p.ct)for(const back of ['open']){
 const buffer=fs.readFileSync('public'+bezelModelUrl(p.cut,ct*100,back).split('?')[0]);
 const model=readMounting(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength));
 const depth=bezelDepthMm(p.cut,ct*100);assert(depth>0);
 let colors=new Set();
 for(const metal of ['yellow','white','rose']){
  const size=p.cut==='round'&&ct===1&&back==='open'?1680:200;
  let image,text;
  const noop=()=>{};
  const ctx={canvas:{width:size,height:size},save:noop,restore:noop,stroke:noop,beginPath:noop,moveTo:noop,lineTo:noop,fillText:t=>text=t,createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:im=>image=im.data};
  drawBezelProfile(ctx,{data,...info},model,ct*100,metal,depth);
  assert(text.endsWith(' mm'));assert(image.some(x=>x>0));
  colors.add(createHash('sha1').update(image).digest('hex'));count++;
 }
 assert.equal(colors.size,3);
}
console.log(count+' rendered measured bezel profiles');
