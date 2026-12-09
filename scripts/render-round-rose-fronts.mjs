// Project the approved 1 ct photograph at the catalogue's measured diameters.
// The matte carries the crown, prongs and contact shadow, keeping the shank at its photographed scale.
import {mkdir} from "node:fs/promises";
import {join} from "node:path";
import sharp from "sharp";
import {overlayStone} from "../lib/stone-overlay.ts";
import {stoneScale} from "../lib/stone-proportions.ts";
import {products} from "../lib/catalog.ts";
import {roundSolitaireId} from "../lib/round-solitaire.ts";

const directory = "public/images/gallery/round-plain/face-calibree-v1";
const {data, info} = await sharp(join(directory, "100/rose-front.webp")).ensureAlpha().raw().toBuffer({resolveWithObject: true});
const {width, height} = info;
if (width !== 1254 || height !== 1254) throw new Error("Update the traced contour for this photographic plate.");
const anchor = [630 / width, 607 / height];
const contour = {anchor, rotation: 0, polygon: [[.22,.23],[.78,.23],[.78,.75],[.22,.75]]};
const base = {width, height, data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength)};
const opacity = new Uint8ClampedArray(width * height);
const clamp = value => Math.min(1, Math.max(0, value));
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const dx = x + .5 - 630, dy = y + .5 - 607;
    const rim = clamp((1 - Math.hypot(dx / 188, dy / 191)) * 188 + .5);
    const paper = clamp((290 - Math.abs(dx)) / 45) * clamp((292 - Math.abs(dy)) / 48);
    const awayFromShank = clamp((Math.abs(dy) - 65) / 32);
    opacity[y * width + x] = 255 * Math.max(rim, paper * awayFromShank);
  }
}
const round = products.find(product => product.id === roundSolitaireId);
for (const carat of round.ct.filter(value => value !== 1)) {
  const {across, along} = stoneScale("round", carat, 1, false);
  const raster = overlayStone(base, opacity, contour, across, along, false);
  const folder = join(directory, String(Math.round(carat * 100)));
  await mkdir(folder, {recursive: true});
  await sharp(raster.data, {raw: {width, height, channels: 4}}).removeAlpha()
    .webp({quality: 92, effort: 6, smartSubsample: true}).toFile(join(folder, "rose-front.webp"));
}
