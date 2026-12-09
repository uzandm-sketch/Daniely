// Use the registered round studio plate for the stone, shoulders and cast shadow.
// Apply the yellow gold curve only to the metal in this camera angle.
import {join} from "node:path";
import sharp from "sharp";
import {products} from "../lib/catalog.ts";
import {roundSolitaireId} from "../lib/round-solitaire.ts";
import {stoneScale} from "../lib/stone-proportions.ts";
import {applyMetalFinish} from "../lib/material-finish.ts";

const root = "public/images/gallery/round-plain/face-calibree-v1";
const round = products.find(product => product.id === roundSolitaireId);
const clamp = value => Math.max(0, Math.min(1, value));
const tips = [[-145, -142], [147, -142], [-145, 144], [147, 144]];
for (const ct of round.ct.filter(carat => carat > 1)) {
  const directory = join(root, String(Math.round(100 * ct)));
  const {data, info} = await sharp(join(directory, "rose-front.webp")).ensureAlpha().raw()
    .toBuffer({resolveWithObject: true});
  if (info.width !== 1254 || info.height !== 1254) throw new Error("Round plate registration changed");
  const {across, along} = stoneScale("round", ct, 1, false);
  const matte = new Uint8ClampedArray(data.length);
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const dx = (x - 630) / across, dy = (y - 607) / along;
      const radius = Math.hypot(dx / 188, dy / 191);
      const inShoulders = x >= 76 && x <= 1178 && y >= 548 && y <= 665 && radius > 1;
      const nearTip = tips.some(([px, py]) => Math.hypot(dx - px, dy - py) <= 43);
      const i = (y * info.width + x) * 4;
      if (radius <= 1 && !nearTip && data[i] > data[i + 2] + 3) {
        // Remove any copper carried across the girdle by resampling the neighbouring shoulder.
        const light = Math.round(.2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]);
        data[i] = data[i + 1] = data[i + 2] = light;
      }
      if (!inShoulders && !nearTip) continue;
      // Copper chroma marks metal even at feathered rims; neutral facets and warm paper fall below it.
      const copper = data[i] - data[i + 1] - .55 * (data[i + 1] - data[i + 2]);
      const coverage = clamp((copper - 12) / 10);
      matte[i] = Math.round(255 * coverage);
    }
  }
  const pixels = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength);
  applyMetalFinish(pixels, matte, 0);
  await sharp(data, {raw: info}).removeAlpha().webp({quality: 91, effort: 6, smartSubsample: true})
    .toFile(join(directory, "yellow-front.webp"));
}
