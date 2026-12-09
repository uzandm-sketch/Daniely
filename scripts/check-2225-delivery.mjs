// Verify that every compressed 2225 asset shipped to the viewer resolves
// to the exact approved source bytes.
import assert from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {expandCatalogueMesh} from '../lib/orbit/catalogue-transfer.ts';
const root=process.argv[2]??'dist/client';
globalThis.window={location:{origin:'https://example.invalid'}};
const ab=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
globalThis.fetch=async path=>({ok:true,arrayBuffer:async()=>ab(readFileSync(root+new URL(path).pathname))});
const decode=b=>b[0]===31&&b[1]===139?gunzipSync(b):b;
let models=0,images=0;
for(const path of readdirSync('public/models/pendant-bezel',{recursive:true}).filter(s=>s.endsWith('-open.bin')).map(s=>'/models/pendant-bezel/'+s).concat('/models/paired-jewellery-v1.bin')){
 const packed=readFileSync(root+path);
 const decoded=decode(Buffer.from(await expandCatalogueMesh(ab(packed),path+'?v=atelier-2225')));
 assert(decoded.equals(decode(readFileSync('public'+path))),path);models++;
}
const basics=['bezel-pendants/en-main/bordeaux.webp','orbit-studio.webp','prong-studs/ear.webp','bracelets-forza-18/oval-chainbezel/worn-2225.webp'];
const metals=['yellow','white','rose'];
for(const metal of metals)for(const side of [0,1])basics.push('bezel-pendants/en-main/'+side+'-'+metal+'.webp');
for(const cut of readdirSync('public/models/pendant-bezel')){
 basics.push('prong-studs/'+cut+'/crown.webp');
 for(const metal of metals)basics.push('bezel-pendants/'+cut+'/'+metal+'-face.webp');
 for(const family of ['ear','bracelet'])basics.push('paired-jewellery/'+family+'/bezel/'+cut+'/100/front.webp');
}
for(const path of basics){
 const file='/images/'+path;assert(existsSync(root+file),path);images++;
 if(file.includes('/bezel-pendants/')||file.includes('/paired-jewellery/')||file.endsWith('-2225.webp')){
  assert(readFileSync(root+file).equals(readFileSync('public'+file)),path);
 }
}
assert.equal(models,51);console.log({models,images});
