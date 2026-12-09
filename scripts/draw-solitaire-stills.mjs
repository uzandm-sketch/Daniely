import fs from 'node:fs';
import sharp from 'sharp';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import {registerHooks} from 'node:module';
registerHooks({resolve(specifier, context, next) {
  if(context.parentURL?.includes('/lib/orbit/') && /^\.\//.test(specifier) && !specifier.endsWith('.ts'))
    return next(specifier+'.ts',context);
  return next(specifier,context);
}});
const {readMounting,cameraBasis}=await import('../lib/orbit/model.ts');
const {createSoftware}=await import('../lib/orbit/software.ts');
const [rasterDir,shape,weights='100,150,200,300,400']=process.argv.slice(2);
const pal=JSON.parse(fs.readFileSync(new URL('../lib/princess-gold.json',import.meta.url)));
const palette=Uint8Array.from(['yellow','white','rose'].flatMap(c=>pal[c].flat()));
const roomData=fs.readFileSync(path.join(rasterDir,'room.rgba'));
const [rw,rh]=JSON.parse(fs.readFileSync(path.join(rasterDir,'room.json')));
globalThis.document={createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:roomData})})})};
// Resolve the tapered metal edges and the exact gemstone coverage before downsampling.
const gallerySize=800;
const outSize=['asscher','radiant','cushion','heart'].includes(shape) ? gallerySize*2 : gallerySize;
let pixels;
const frame={canvas:{width:outSize,height:outSize},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:(img)=>{pixels=img.data;}};
const engine=createSoftware(frame,{naturalWidth:rw,naturalHeight:rh},palette);
function angle(yaw,pitch,roll=0){
  const b=cameraBasis(yaw,pitch), c=Math.cos(roll), s=Math.sin(roll);
  return new Float32Array([...b.slice(0,3).map((x,i)=>x*c+b[i+3]*s),...b.slice(3,6).map((x,i)=>x*c-b[i]*s),...b.slice(6)]);
}
const poses={
  front:angle(0,Math.PI/2),
  profile:angle(0,0),
  threequarter:shape === 'heart' ? angle(.29,2.29,-.58) : angle(.48,.96,.28),
  worn:angle(0,1.48)
};
// The worn Asscher photograph already supplies the band and its contact with the
// finger. Render only the head above the top of that circular shank.
function headAboveShank(model) {
  let lowerShank = Infinity;
  for (let k=2; k<model.metal.length; k+=6) lowerShank=Math.min(lowerShank,model.metal[k]);
  const topOfShank = -lowerShank + .02;
  const indices = [];
  for (let k=0; k<model.indices.length; k+=3) {
    const face = model.indices.subarray(k,k+3);
    if (face.every(vertex => model.metal[6*vertex+2] > topOfShank)) indices.push(...face);
  }
  return {...model, indices:Uint16Array.from(indices)};
}
for(const weight of weights.split(',')){
 const mesh=fs.readFileSync(`public/models/solitaires-v1/${shape}/${weight}.bin`);
 const model=readMounting(mesh.buffer.slice(mesh.byteOffset,mesh.byteOffset+mesh.length));
 engine.setModel(model);
 for(const [view,basis] of Object.entries(poses)){
   if (view==='worn') engine.setModel(headAboveShank(model));
   for (const [colour,metal] of ['yellow','white','rose'].entries()){
     engine.draw(basis,colour);
     const base = path.join(rasterDir, `${shape}-${weight}`);
     const photo = outSize === gallerySize ? pixels : await sharp(Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength), {
       raw:{width:outSize,height:outSize,channels:4}
     }).resize(gallerySize,gallerySize).raw().toBuffer();
     if (shape === 'asscher') {
       fs.writeFileSync(`${base}-${metal}-${view}.rgba`,photo);
     } else {
       fs.writeFileSync(`${base}-${metal}-${view}.rgba.gz`, gzipSync(photo, {level:1}));
       if (colour === 0) {
         const mask = engine.stoneMask();
         const coverage = outSize === gallerySize ? mask : await sharp(mask, {
           raw:{width:outSize,height:outSize,channels:1}
         }).resize(gallerySize,gallerySize,{kernel:'linear'}).greyscale().raw().toBuffer();
         fs.writeFileSync(`${base}-${view}.mask.gz`,gzipSync(coverage));
       }
     }
   }
 }
}
