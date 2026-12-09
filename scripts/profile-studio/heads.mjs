import fs from 'node:fs';
import {readMounting} from '../../lib/orbit/model.ts';
for(const cut of ['round','oval','pear','marquise','emerald','radiant','asscher','cushion','princess','heart']){
 const f=fs.readFileSync('public/models/pendant-'+cut+'/100.bin');
 const model=readMounting(f.buffer.slice(f.byteOffset,f.byteOffset+f.byteLength));
 const parts=[model.metal,new Uint32Array(model.indices),model.diamond];
 fs.writeFileSync(process.argv[2]+'/'+cut+'.head',Buffer.concat([Uint32Array.from(parts.map(x=>x.length)),...parts].map(x=>Buffer.from(x.buffer,x.byteOffset,x.byteLength))));
}
