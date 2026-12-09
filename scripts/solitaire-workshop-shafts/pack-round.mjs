import {readFile, writeFile, mkdir} from 'node:fs/promises';
import path from 'node:path';
import {gzipSync, gunzipSync} from 'node:zlib';
import {transposeMounting} from '../../lib/orbit/mesh-byte-layout.mjs';

// Lossless catalogue transport. The same IEEE coordinates, index order and
// faceted central stone return to the renderer after transposition and gzip.
const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error('Provide the input mounting directory and destination');
await mkdir(output,{recursive:true});
for (const weight of [100,150,200,300,400]) {
  const name = weight + '.bin';
  const original = gunzipSync(await readFile(path.join(input,name)));
  const delivery = gzipSync(transposeMounting(original,false),{level:9});
  const decoded = Buffer.from(transposeMounting(gunzipSync(delivery),true));
  if (!original.equals(decoded)) throw new Error('Mounting round trip failed for '+weight);
  await writeFile(path.join(output,name),delivery);
}
