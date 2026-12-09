// Validate the actual storefront URL, each gold finish, and the media shipped to the client.
// node --import tsx scripts/check-bracelet-halo-profiles.mjs [public|dist/client]
import assert from "node:assert/strict";
import {join} from "node:path";
import sharp from "sharp";
import {byModelNumber} from "../lib/catalog.ts";
import {galleryPhoto, productAngles, gallerySpinDirectory} from "../lib/gallery.ts";
import {applyMetalFinish} from "../lib/material-finish.ts";

const root=process.argv[2]??"public";
const cuts=["round","oval","pear","marquise","emerald","princess","asscher","radiant","cushion","heart"];
const weights=[1,1.5,2,2.5,3];
const metals=["yellow","white","rose"];
const seen=new Set();
sharp.cache(false);sharp.concurrency(1);
async function preview(path){
  const img=sharp(join(root,path));
  const {width,height}=await img.metadata();
  assert.equal(width,1680,path);assert.equal(height,1680,path);
  return new Uint8ClampedArray(await img.resize(384,384).ensureAlpha().raw().toBuffer());
}
for(const [i,cut] of cuts.entries()){
 const id=cut+"-chainhalo";
 const p=byModelNumber(154+i);
 assert.equal(p?.id,id);
 assert.deepEqual([...p.ct],weights);
 assert.ok(productAngles(id).includes("profile"));
 for(const ct of weights){
   const dir="/images/paired-jewellery/bracelet/halo/"+cut+"/"+Math.round(ct*100);
   const plate=dir+"/yellow-profile-hd.avif";
   assert.ok(gallerySpinDirectory(id,ct));
   for(const [metal,name] of metals.entries()){
     const src=galleryPhoto(id,name,"profile",ct);
     assert.equal(src,plate+(metal?"#paired-gallery/"+name+"/profile":""));
     for (const view of ["front","threequarter"]) assert.notEqual(galleryPhoto(id,name,view,ct),src);
     seen.add(src);
   }
   const image=await preview(plate),matte=await preview(dir+"/profile-metal.webp");
   const white=image.slice(),rose=image.slice();
   applyMetalFinish(white,matte,1);applyMetalFinish(rose,matte,2);
   let count=0,yWarm=0,wWarm=0,rWarm=0,stone=0;
   for(let k=0;k<image.length;k+=4){
     if(matte[k]===0){
       for(let c=0;c<3;c++){
         assert.equal(white[k+c],image[k+c]);assert.equal(rose[k+c],image[k+c]);
       }
       if(image[k+2]<190)stone++;
     }
     if(matte[k]<245)continue;
     count++;yWarm+=image[k]-image[k+2];wWarm+=white[k]-white[k+2];rWarm+=rose[k]-rose[k+1];
   }
   assert.ok(stone>50 && count>500,dir+" mask");
   assert.ok(yWarm/count>30 && Math.abs(wWarm/count)<10 && rWarm/count>15,dir+" finish");
 }
}
assert.equal(seen.size,150);
console.log("150 bracelet halo profiles checked, 50 plates and 50 masks at 1680 px.");
