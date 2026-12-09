// Check the physical envelopes and all customer-facing selections.
// node --import tsx scripts/check-2225.mjs [prior-paired-archive.bin]
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {readMounting} from '../lib/orbit/model.ts';
import {readPairedArchive,assemblePaired} from '../lib/orbit/paired-mesh.ts';
import {products,spec} from '../lib/catalog.ts';
import {gallerySpinDirectory,galleryPhoto,productAngles} from '../lib/gallery.ts';
import {bezelDepthMm} from '../lib/bezel-settings.ts';
function ab(b){return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}
function read(path){return readPairedArchive(new DataView(ab(gunzipSync(fs.readFileSync(path)))))}
const archive=read('public/models/paired-jewellery-v1.bin'),old=process.argv[2]?read(process.argv[2]):null;
const ids=products.filter(p=>/-(bezelpendant|chainbezel|stud-bezel)$/.test(p.id));
assert.equal(ids.length,30);
let n=0,photos=0,halo=0,max=0;
function dims(arr,lim=arr.length/6){
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<lim;i++)for(let j=0;j<3;j++){const d=arr[6*i+j];assert(Number.isFinite(d));lo[j]=Math.min(d,lo[j]);hi[j]=Math.max(d,hi[j])}
 return lo.map((x,i)=>hi[i]-x);
}
// The approved oval has a convex polished lip: at 40% of its width it has
// already risen by 0.236 mm, and the full shoulder-to-lip rise is 0.40 mm.
function checkRolledLip(mesh, pendant, scale, label) {
 const axis=pendant?1:2, sign=pendant?-1:1;
 for(let ray=0;ray<192;ray+=4){
  const z=row=>mesh[(row*192+ray)*6+axis]*sign/scale;
  assert(Math.abs((z(8)-z(3))-.2484)<.012,label+" · mid-lip");
  assert(Math.abs((z(14)-z(3))-.412)<.012,label+" · lip height");
 }
}
for(const p of ids){
 const pendant=p.id.includes("bezelpendant");
 assert.equal(p.ct.length,5);
 assert(spec(p,'fr').includes("0,70"),p.id);
 for(const ct of p.ct){
  const back='open';
  if(pendant)assert.equal(gallerySpinDirectory(p.id,ct,'closed'),gallerySpinDirectory(p.id,ct,'open'));
  const u=gallerySpinDirectory(p.id,ct,back).split('?')[0];
  let m,k,axes;
  if(pendant){
   m=readMounting(ab(fs.readFileSync('public'+u)));
   k=1.42;axes=[0,2];
   assert(Math.abs(dims(m.metal,5952)[1]/k-bezelDepthMm(p.cut,100*ct))<.008);
  }else{
   const key=u.slice('/models/paired-settings/'.length,-4);
   const piece=archive.header.models[key],kind=key.split('/')[0];
   assert(piece);
   m=assemblePaired(archive,{...piece,m:piece.m.slice(0,1)},kind,'macro');
   assert.equal(m.metal.length,5952*6);
   k=m.mmScale;axes=[0,1];
   if(old){
    const prior=old.header.models[key];
    assert.equal(piece.m.length,prior.m.length);
    const a=dims(assemblePaired(old,{...prior,m:prior.m.slice(0,1)},kind,'macro').diamond);
    dims(m.diamond).forEach((v,i)=>assert(Math.abs(v-a[i])<.015));
   }
  }
  checkRolledLip(m.metal,pendant,k,p.id+" "+ct);
  const shell=dims(m.metal,5952),gem=dims(m.diamond);
  for(const axis of axes) {
   const margin=(shell[axis]-gem[axis])/(2*k);
   max=Math.max(max,Math.abs(margin-.70));
   assert(Math.abs(margin-.70)<.02,p.id+' '+ct+' '+margin);
  }
  for(const gold of ['yellow','white','rose'])for(const angle of productAngles(p.id)){
   const f=galleryPhoto(p.id,gold,angle,ct,back);
   assert(f.includes('atelier-2225')||f.includes('#bezel/')||f.includes('#paired-gallery/')||f.includes('#studio-profile/'),f);
   if(!f.startsWith('/models/paired-settings/')) assert(fs.existsSync('public'+f.split(/[?#]/)[0]),f);
   photos++;
  }
  n++;
 }
}
if(old)for(const [key,p] of Object.entries(old.header.models)){
 if(!key.includes('/halo/'))continue;
 const current=archive.header.models[key];
 for(const field of ['m','g']){
  assert.equal(p[field].length,current[field].length);
  for(let i=0;i<p[field].length;i++){
   const a=p[field][i],b=current[field][i];assert.deepEqual(a.slice(1),b.slice(1));assert.deepEqual(old.geom(a[0]),archive.geom(b[0]));
  }
 }
 halo++;
}
assert.equal(n,150);console.log({n,photos,max,halo});
