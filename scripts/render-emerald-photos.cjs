// Regenerate the five photographic selections with node --import tsx scripts/render-emerald-photos.cjs.
const path = require("node:path");
const {mkdir} = require("node:fs/promises");
const sharp = require("sharp");
const {applyStudioFinish} = require("../lib/studio-photo.ts");
const {overlayStone} = require("../lib/stone-overlay.ts");
const {stoneScale} = require("../lib/stone-proportions.ts");
const contours = require("../public/images/stone-contours/emerald-plain.json");

const product = "emerald-plain";
const images = path.resolve(__dirname, "../public/images");
const gallery = path.join(images, "gallery", product);
const weights = [1, 1.5, 2, 3, 4];
const metals = ["yellow", "white", "rose"];

async function renderSelection(view, angle, metalIndex) {
  const metal = metals[metalIndex];
  const source = view === "front" && metal === "yellow"
    ? path.join(images, product + ".webp")
    : path.join(gallery, metal + "-" + view + ".webp");
  const {data, info: {width, height}} = await sharp(source).ensureAlpha().raw().toBuffer({resolveWithObject: true});
  const matte = await sharp(path.join(images, "finishes", product + ".webp"))
    .extract({left: angle % 2 * 224, top: Math.floor(angle / 2) * 224, width: 224, height: 224})
    .resize(width, height).ensureAlpha().raw().toBuffer();
  const pixels = new Uint8ClampedArray(data);
  applyStudioFinish(pixels, matte, product, metalIndex, angle);

  const pose = contours[view][metal];
  const points = pose.polygon.map(([x, y]) => [x * width, y * height].join(",")).join(" ");
  const polygon = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><polygon points="${points}" fill="white"/></svg>`);
  const alpha = await sharp(polygon).ensureAlpha().extractChannel(3).raw().toBuffer();
  for (const ct of weights) {
    const {across, along} = stoneScale("emerald", ct, 1, false);
    const scaled = overlayStone({width, height, data: pixels}, alpha, pose, across, along, false);
    const directory = path.join(gallery, "studio-matched-v1", String(ct * 100));
    await mkdir(directory, {recursive: true});
    await sharp(Buffer.from(scaled.data), {raw: {width: scaled.width, height: scaled.height, channels: 4}})
      .removeAlpha().webp({quality: 96, effort: 5}).toFile(path.join(directory, metal + "-" + view + ".webp"));
  }
}

async function main() {
  for (const [view, angle] of [["front", 0], ["threequarter", 2], ["worn", 3]]) {
    for (const index of metals.keys()) await renderSelection(view, angle, index);
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
