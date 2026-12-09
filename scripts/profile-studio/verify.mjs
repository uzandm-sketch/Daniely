// Verify the gallery selection for every offered pendant/bracelet configuration.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import sharp from 'sharp';
import {createHash} from 'node:crypto';
import {products,numberedCatalogue} from '../../lib/catalog.ts';
import {galleryPhoto,gallerySpinDirectory} from '../../lib/gallery.ts';
import {finishProfile} from '../../lib/profile-plate.ts';
import {pairedModelKey} from '../../lib/paired-settings.ts';
import {readPairedArchive} from '../../lib/orbit/paired-mesh.ts';
import {gunzipSync} from 'node:zlib';

const root=process.argv[2]||'public', proofs=process.argv[3];
const cats=['pendant','pendanthalo','bezelpendant','chainbracelet'];
const allowed=p=>cats.includes(p.category)&&(!process.env.PROFILE_MATCH || p.id.includes(process.env.PROFILE_MATCH));sharp.concurrency(1);
const archives={},values=new Set(),images=new Set();
let profiles=0,dynamic=0,models=0;
for(const p of products.filter(allowed))for(const ct of p.ct)for(const back of ['open']){
 const spin=gallerySpinDirectory(p.id,ct,back)?.split('?')[0];assert(spin,p.id);
 const key=pairedModelKey(spin);
 if(key){
   const name=key.includes('/prong/')?'bracelet-prong-studio':key.includes('/halo-open/')?'bracelet-open-halos':'paired-jewellery-v1';
   if(!archives[name]){let raw=fs.readFileSync(root+'/models/'+name+'.bin');if(raw[0]===31)raw=gunzipSync(raw);archives[name]=readPairedArchive(new DataView(raw.buffer,raw.byteOffset,raw.byteLength));}
   const piece=archives[name].header.models[key.replace('/halo-open/','/halo/')];assert(piece&&piece.g.length&&piece.m.length,spin);
 }else{const real=root+spin;assert(fs.existsSync(real)||spin.includes('/pendant-fancy-halo/')&&fs.existsSync(real.replace(/\/(open|tight)\/\d+.bin$/,'.pack')),spin)}
 models++;
 let metalSamples=[],gemSamples=[];
 for(const gold of p.setting==='chainprong'?['yellow']:['yellow','white','rose']){
   const photo=galleryPhoto(p.id,gold,'profile',ct,back);assert(!values.has(photo),'duplicate '+photo);values.add(photo);
   if(p.category==='bezelpendant'){assert(photo.includes('#bezel/profile/'+ct*100+'/'+back),photo);dynamic++;continue;}
   if(p.id.endsWith('-chainbezel')){assert.equal(photo,spin+'#paired-gallery/'+gold+'/profile');dynamic++;continue;}
   if(p.id.endsWith('-chainhalo')){
     const base='/images/paired-jewellery/bracelet/halo/'+p.id.split('-')[0]+'/'+Math.round(ct*100)+'/';
     assert.equal(photo,base+'yellow-profile-hd.avif'+(gold==='yellow'?'':'#paired-gallery/'+gold+'/profile'));
     for (const file of ['yellow-profile-hd.avif','profile-metal.webp'])assert.equal((await sharp(root+base+file).metadata()).width,1680);
     profiles++;continue;
   }
   assert(photo.includes('#studio-profile/'+gold),photo);
   const path=photo.split('?')[0];assert(path.includes(p.id+'-'+ct*100),photo);
   const file=fs.readFileSync(root+path),hash=createHash('sha256').update(file).digest('hex').slice(0,10);assert(photo.includes(hash));
   const {data,info}=await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});assert(info.width===1680&&info.height<=1680&&info.height>200,photo);
   const patches=new Uint8ClampedArray(Math.ceil(data.length/764)*4);for(let t=0,n=0;t<data.length;t+=764,n+=4)patches.set(data.subarray(t,t+4),n);const before=patches.slice();
   finishProfile(patches,gold);let gems=[],metal=[];
   for(let i=0;i<before.length;i+=4){const band=(before[i]+before[i+1])/2-before[i+2];if(band<9)gems.push(patches[i],patches[i+1],patches[i+2]);if(band>=42)metal.push(patches[i],patches[i+1],patches[i+2]);}
   assert(metal.length>15&&gems.length>12,photo);
   const digest=a=>createHash('sha1').update(Uint8Array.from(a)).digest('hex');
   gemSamples.push(digest(gems));metalSamples.push(digest(metal));
   if(gold==='yellow'){assert(!images.has(hash),'duplicate image '+photo);images.add(hash);}
   if(proofs&&gold==='yellow'&&ct===1){
     const a=new Uint8ClampedArray(data.buffer,data.byteOffset,data.length);finishProfile(a,gold);
     await sharp(a,{raw:info}).resize(310).jpeg({quality:92}).toFile(proofs+'/'+p.id+'.jpg')
   }
   profiles++;
 }
 if(metalSamples.length){assert.equal(new Set(metalSamples).size,metalSamples.length);assert.equal(new Set(gemSamples).size,1)}
}
console.log({pages:numberedCatalogue.filter(allowed).length,models,profiles,dynamic,unique:values.size});
