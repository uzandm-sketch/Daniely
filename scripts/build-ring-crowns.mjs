// Generate the four missing crown textures from the same masked studio
// photographs used for the catalogue stills. The other six are kept as-is.
import {mkdirSync} from "node:fs";
import sharp from "sharp";
import {cuts} from "../lib/catalog.ts";
import {buildCollectionCrown} from "./collection-diamonds.mjs";
import {crownTexture} from "./ring-crown-source.mjs";

const directory = "public/images/ring-crowns-v1";
mkdirSync(directory, {recursive: true});
for (const cut of ["round", "oval", "pear", "emerald"]) {
  const {data, info: {width, height}} = await crownTexture(cut);
  const texture = sharp(data, {raw: {width, height, channels: 4}});
  // The pear master is upright; turn it into the local axes of the CAD.
  if (cut === "pear") texture.rotate(180);
  await texture.webp({lossless: true}).toFile(directory + "/" + cut + ".webp");
}

const collection = "public/images/collection-crowns";
mkdirSync(collection,{recursive:true});
for(const [cut] of cuts)await buildCollectionCrown(cut,collection+"/"+cut+".webp");
