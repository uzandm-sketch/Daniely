import reference from './studio-materials.json';
const palettes=reference.metal;
export function finishProfile(pixels:Uint8ClampedArray,colour:string){
 const table=palettes[colour as keyof typeof palettes]?.rgb;
 if(!table)throw Error('Unknown metal');
 for(let i=0;i<pixels.length;i+=4){
   const v=(pixels[i]+pixels[i+1])*.5, band=v-pixels[i+2];
   const light=Math.min(255,Math.max(0,Math.round((v-52)/.78)));
   const metal=Math.min(1,Math.max(0,(band-28)/12));
   const stone=Math.min(1,Math.max(0,(18-band)/10));
   const rgb=table[light];
   pixels[i]=metal*rgb[0]+(1-metal)*(light-3*stone);
   pixels[i+1]=metal*rgb[1]+(1-metal)*(light-2+stone);
   pixels[i+2]=metal*rgb[2]+(1-metal)*(light-5+8*stone);
   pixels[i+3]=255;
 }
}
const cache=new Map<string,Promise<Blob>>();
async function compose(src:string) {
 const [url,colour]=src.split('#studio-profile/');
 const image=new Image(); image.src=url; await image.decode();
 const w=image.naturalWidth,h=image.naturalHeight;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=w;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 if(!ctx)throw Error('Cannot finish studio profile');
 try{
   ctx.drawImage(image,0,0);const plate=ctx.getImageData(0,0,w,h);
   finishProfile(plate.data,colour);
   const base=plate.data;
   // Use a constant backdrop outside the cropped strip. Its codec can
   // shift the light by one level, so read the quiet top border of the strip.
   ctx.fillStyle='rgb('+base[0]+','+base[1]+','+base[2]+')';
   ctx.fillRect(0,0,w,w);ctx.putImageData(plate,0,(w-h)/2);
   return await new Promise<Blob>((ok,err)=>canvas.toBlob(b=>b?ok(b):err(Error('Missing plate')),'image/png'));
 }finally{canvas.width=canvas.height=0;}
}
export function profilePhoto(src:string) {
 let job=cache.get(src);
 if(!job){
   job=compose(src).catch(e=>{cache.delete(src);throw e});
   if(cache.size>=12)cache.delete(cache.keys().next().value!);
   cache.set(src,job);
 }
 return job;
}
