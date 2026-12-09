import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {products} from '../../lib/catalog.ts';
import {gallerySpinDirectory} from '../../lib/gallery.ts';
import {readMounting,cameraBasis} from '../../lib/orbit/model.ts';
import {assemblePaired,readPairedArchive} from '../../lib/orbit/paired-mesh.ts';
import {pairedModelKey} from '../../lib/paired-settings.ts';
const dir=process.argv[2],filter=new RegExp(process.argv[3]||'.');
const framing=JSON.parse(fs.readFileSync('lib/paired-gallery-framing.json'));
const buf=f=>fs.readFileSync(f);
let packed=buf('public/models/paired-jewellery-v1.bin');if(packed[0]===31)packed=gunzipSync(packed);
let archive=readPairedArchive(new DataView(packed.buffer,packed.byteOffset,packed.length));
const bytes=v=>Buffer.from(v.buffer,v.byteOffset,v.byteLength);
fs.mkdirSync(dir,{recursive:true});
for (let p of products.filter(p=>['pendant','pendanthalo','chainbracelet','bezelpendant'].includes(p.category))) for(let ct of p.ct)for(let back of p.category==='bezelpendant'?['open','closed']:['open']){
 for(const view of p.setting==="chainprong"?["profile","front","complete"]:["profile"]){
 const name=p.id+'-'+ct*100+(back==='closed'?'-closed':'')+(view==='profile'?'':'-'+view);
 if(!filter.test(name))continue;
 const url=p.setting==='chainprong'?'/models/paired-settings/bracelet/prong/'+p.cut+'/100.bin':gallerySpinDirectory(p.id,ct,back).split('?')[0],key=pairedModelKey(url);
 let model,b,span,mid=[0,0,0],min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 if(key){
 let master=archive;
 const other=key.includes('/prong/')?'bracelet-prong-studio.bin':key.includes('/halo-open/')?'bracelet-open-halos.bin':null;
 if(other){let data=buf('public/models/'+other);if(data[0]===31)data=gunzipSync(data);master=readPairedArchive(new DataView(data.buffer,data.byteOffset,data.byteLength))}
 const piece=master.header.models[key.replace('/halo-open/','/halo/')];model=assemblePaired(master,piece,'bracelet',view==='complete'?'full':'macro');
 const [x,y,z,a,c,d]=framing.axes['bracelet/'+view];b=[x,y,z,a,c,d,y*d-z*c,z*a-x*d,x*c-y*a];
 const frame=framing.frames[key.split('/').slice(0,3).join('/').replace('/prong/','/bezel/').replace('/halo-open/','/halo/')][view];
 span=Math.max(frame[0],(piece.h[3]-piece.h[0])/.78)*model.mmScale;
 mid=piece.h.slice(0,3).map((v,j)=>((v+piece.h[j+3])/2)*model.mmScale+(j===2?3.3:0));
 if(view==="complete"){mid=[0,0,3.3];span=33;}
 if(p.setting==="chainprong" && view!=="complete")span=18*model.mmScale;
 }else{
 const data=buf('public'+url);model=readMounting(data.buffer.slice(data.byteOffset,data.byteOffset+data.length));
 b=Array.from(cameraBasis(0,-1.34));
 for(let i=0;i<model.diamond.length;i+=6)for(let k=0;k<3;k++){min[k]=Math.min(min[k],model.diamond[i+k]);max[k]=Math.max(max[k],model.diamond[i+k]);}
 mid=min.map((a,i)=>(a+max[i])*.5);
 // Include the bottom gallery below the culet; protect the horizontal head on larger sizes.
 mid[1]+=.55;
 span=Math.max(21,(max[0]-min[0])/.75,(max[1]-min[1])/.58);
 }
 const chunks=[];
 for(const [mesh,idx] of [[model.metal,new Uint32Array(model.indices)],[model.diamond,Uint32Array.from({length:model.diamond.length/6},(_,i)=>i)]]){
 let arr=new Float32Array(mesh.length);
 for(let i=0;i<mesh.length;i+=6)for(let j=0;j<3;j++)for(let k=0;k<3;k++){
 arr[i+j]+=(mesh[i+k]-mid[k])*b[j*3+k]/span;
 arr[i+j+3]+=mesh[i+k+3]*b[j*3+k];
 }
 chunks.push(bytes(Uint32Array.of(arr.length/6,idx.length/3)),bytes(arr),bytes(idx));
 }
 fs.writeFileSync(dir+'/'+name+'.mesh',Buffer.concat(chunks));
}

}
