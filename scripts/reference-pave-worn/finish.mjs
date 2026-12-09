// Apply the same finish as pack-ring-photos to each triplet of newly rendered
// and historical camera negatives before extracting the shoulder exposures.
// node --import tsx scripts/reference-pave-worn/finish.mjs source output
import {readdir, mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';
import {applyMetalFinish} from '../../lib/material-finish.ts';

const [source, output] = process.argv.slice(2);
if (!source || !output) throw Error('Supply the source and output directories.');
const finishes = ['yellow','white','rose'];
const clamp = t => Math.max(0,Math.min(1,t));
sharp.cache(false);
sharp.concurrency(1);
for (const id of await readdir(source)) {
  for (const weight of await readdir(join(source,id))) {
    const rgb = await Promise.all(finishes.map(metal => sharp(join(source,id,weight,metal+'-worn.webp')).ensureAlpha().raw().toBuffer()));
    const [yellow,white] = rgb;
    const mask = new Uint8ClampedArray(yellow.length);
    for (let i=0; i<yellow.length; i+=4) {
      const warm = yellow[i]-yellow[i+2];
      mask[i] = 255*clamp((warm-(white[i]-white[i+2])-7)/17)*clamp((warm-7)/20);
    }
    const directory = join(output,id,weight);
    await mkdir(directory,{recursive:true});
    for (const [metal,bytes] of rgb.entries()) {
      const pixels = new Uint8ClampedArray(bytes.buffer,bytes.byteOffset,bytes.byteLength);
      applyMetalFinish(pixels,mask,metal);
      const frame = await sharp(bytes,{raw:{width:1000,height:1000,channels:4}})
        .extract({left:230,top:343,width:350,height:205}).removeAlpha().png().toBuffer();
      await writeFile(join(directory,finishes[metal]+'.png'),frame);
    }
  }
}
