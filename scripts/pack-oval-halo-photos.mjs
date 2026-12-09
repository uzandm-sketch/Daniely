import {readFile, readdir, writeFile} from "node:fs/promises";
import {join} from "node:path";
import sharp from "sharp";

// Keep the full-resolution studio masters as the input on every build.
// The four approved 1 ct yellow-gold images are also the delivered masters.
const gallery = "images/pendant-oval-halo";
const jobs = [];
for (const halo of ["tight", "open"]) {
  const variants = await readdir(join("public", gallery, halo), {withFileTypes:true});
  for (const variant of variants.filter(item => item.isDirectory())) {
    const folder = join(gallery, halo, variant.name);
    for (const file of await readdir(join("public", folder))) {
      if (!file.endsWith(".avif")) continue;
      const original = halo === "tight" && variant.name === "100" && file.startsWith("yellow-");
      jobs.push({path:join(folder, file), original, worn:file.endsWith("-worn.avif")});
    }
  }
}

sharp.concurrency(1);
async function pack() {
  for (let job; (job = jobs.pop());) {
    const master = await readFile(join("public", job.path));
    const image = job.original ? master : await sharp(master).avif({
      quality:job.worn ? 47 : 55, effort:5, chromaSubsampling:"4:2:0",
    }).toBuffer();
    await writeFile(join("dist/client", job.path), image);
  }
}
await Promise.all(Array.from({length:3}, pack));
