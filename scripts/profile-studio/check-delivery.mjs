import fs from 'node:fs';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {products} from '../../lib/catalog.ts';
import {galleryPhoto,gallerySpinDirectory} from '../../lib/gallery.ts';
import {readMounting} from '../../lib/orbit/model.ts';
import {expandCatalogueMesh} from '../../lib/orbit/catalogue-transfer.ts';
import {loadFancyHaloBuffer} from '../../lib/orbit/fancy-halo-pack.ts';
import {pairedModelKey} from '../../lib/paired-settings.ts';
import {readPairedArchive} from '../../lib/orbit/paired-mesh.ts';
const src='public',out=process.argv[2]||'dist/client';
const raw=path=>fs.readFileSync(path);
function array(b){return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)}
function unpack(b){return b[0]===31?gunzipSync(b):b}
globalThis.window={location:{origin:'https://catalogue.invalid'}};
globalThis.fetch=async path=>new Response(raw(out+new URL(path,window.location.origin).pathname));
const signal=new AbortController().signal;
let count=0,photos=0;const cache={};
for(const p of products.filter(p=>['chainbracelet','pendant','pendanthalo','bezelpendant'].includes(p.category)))for(const ct of p.ct)for(const back of ['open']){
 const path=gallerySpinDirectory(p.id,ct,back).split('?')[0],key=pairedModelKey(path);
 if(key){
   const file='/models/'+(key.includes('/prong/')?'bracelet-prong-studio':key.includes('/halo-open/')?'bracelet-open-halos':'paired-jewellery-v1')+'.bin';
   if(!cache[file]){
    const a=unpack(raw(src+file)),b=unpack(raw(out+file));
    assert(a.equals(b));cache[file]=readPairedArchive(new DataView(array(b)));
   }
   assert(cache[file].header.models[key.replace('/halo-open/','/halo/')]);
 }else{
   const data=path.includes('/pendant-fancy-halo/')?await loadFancyHaloBuffer(path,signal):await expandCatalogueMesh(array(raw(out+path)),path,signal);
   const model=readMounting(data),source=readMounting(array(raw(src+path)));
   for(const k of ['metal','indices','diamond']){assert(model[k].length===source[k].length,path+' '+k+' length');let e=0;for(let i=0;i<model[k].length;i++)e=Math.max(e,Math.abs(model[k][i]-source[k][i]));assert(e<=.003,path+' '+k+' delta '+e)};
 }
 count++;
 for(const angle of p.setting==='chainprong'?['front','profile','threequarter']:['profile']){
   const image=galleryPhoto(p.id,'yellow',angle,ct,back);
   if(image.includes('#studio-profile/')){
    const file=image.split('?')[0];assert(raw(src+file).equals(raw(out+file)),file);photos++;
   }else assert(p.category==='bezelpendant'||(p.setting==='chainbezel'&&image.includes('#paired-gallery/')));
 }
}
console.log(count+' assembled model selections, '+photos+' identical studio images.');
