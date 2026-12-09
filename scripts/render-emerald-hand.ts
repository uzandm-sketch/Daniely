// Render with node --import tsx scripts/render-emerald-hand.ts
import {mkdir} from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {applyMetalFinish} from "../lib/material-finish";
import materials from "../lib/studio-materials.json";
import {overlayStone, type Contour} from "../lib/stone-overlay";
import {stoneScale} from "../lib/stone-proportions";

const directory = "public/images/gallery/emerald-plain/studio-hd-v1";
const {data: pixels, info: {width, height}} = await sharp(path.join(directory, "100/yellow-worn.webp"))
  .ensureAlpha().raw().toBuffer({resolveWithObject: true});

// Trace the 1 ct head separately from the band, on a doubled detail crop of the master.
const outline = "M 349 79 Q 341 62 353 43 Q 367 24 384 38 Q 394 43 397 54 L 406 51 Q 410 50 417 53 L 516 89 Q 524 92 527 103 Q 545 91 557 103 Q 577 119 562 141 L 551 154 Q 555 159 548 176 L 476 359 Q 473 368 463 373 Q 476 399 458 409 Q 437 420 424 395 L 414 397 Q 407 399 401 396 L 289 355 Q 271 362 253 344 Q 232 316 254 302 L 268 297 Q 261 288 268 273 L 333 118 Q 337 98 349 79 Z";
const claws = [
  "M 350 74 Q 340 57 354 41 Q 365 26 380 36 Q 400 46 397 68 Q 396 83 386 85 Q 375 85 350 74 Z",
  "M 511 131 Q 507 123 519 110 Q 536 91 551 99 Q 574 105 567 131 Q 564 146 551 152 L 544 139 Q 529 142 511 135 Z",
  "M 248 319 Q 249 299 270 298 Q 291 295 300 304 Q 305 314 286 336 L 289 351 Q 264 359 253 341 Q 247 331 248 319 Z",
  "M 426 366 Q 424 351 438 351 Q 464 356 468 378 Q 476 399 458 408 Q 440 418 426 398 Q 422 390 426 366 Z",
];
const shoulders = [
  "M 44 222 Q 49 177 85 167 Q 156 145 305 191 L 284 245 Q 135 210 86 240 Q 52 258 34 295 Q 36 256 44 222 Z",
  "M 516 254 Q 657 315 755 401 Q 793 433 792 465 Q 790 490 772 512 Q 766 474 727 441 Q 642 356 496 308 Z",
];
function point(x: number, y: number): [number, number] {
  return [(590 + x / 2) / width, (506 + y / 2) / height];
}
const pose: Contour = {
  // Search bounds for the traced alpha. Keep this frame tight around the four claws.
  polygon: [point(232,24), point(578,24), point(578,420), point(232,420)],
  anchor: point(407,222), rotation: Math.atan2(63,173),
};
async function mask(paths: string[]) {
  const shapes = paths.map(d => `<path d="${d}" fill="white"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><g transform="translate(590 506) scale(.5)">${shapes}</g></svg>`;
  return sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
}
const silhouette = await mask([outline]);
const headAlpha = Uint8ClampedArray.from({length: width * height}, (_, i) => silhouette[4*i+3]);
const jewellery = await mask([...shoulders, ...claws]);
const metalMask = new Uint8ClampedArray(jewellery);
for (let i = 0; i < metalMask.length; i += 4) metalMask[i] = jewellery[i+3];

const finishes = ["yellow", "white", "rose"] as const;
for (const [index, metal] of finishes.entries()) {
  const data = new Uint8ClampedArray(pixels);
  if (metal !== "yellow") {
    applyMetalFinish(data, metalMask, index);
    // At the ends, preserve the photographed falloff as the band meets the next finger.
    const palette = materials.metal[metal].rgb;
    for (let i = 0; i < data.length; i += 4) {
      if (!metalMask[i]) continue;
      const x = i / 4 % width;
      const contact = Math.min(1, Math.max(0, (666 - x) / 55, (x - 941) / 51));
      if (!contact) continue;
      const light = Math.round(.2126*pixels[i] + .7152*pixels[i+1] + .0722*pixels[i+2]);
      for (let c = 0; c < 3; c++) {
        const shaded = pixels[i+c] + (palette[light][c] - pixels[i+c]) * metalMask[i]/255;
        data[i+c] += (shaded - data[i+c]) * contact;
      }
    }
  }
  for (const weight of [1, 1.5, 2, 3, 4]) {
    if (weight === 1 && metal === "yellow") continue; // Preserve the original exposure.
    const {across, along} = stoneScale("emerald", weight, 1, false);
    const photo = overlayStone({width, height, data}, headAlpha, pose, across, along, false);
    const destination = path.join(directory, String(weight * 100));
    await mkdir(destination, {recursive:true});
    await sharp(Buffer.from(photo.data), {raw:{width, height, channels:4}})
      .removeAlpha().webp({quality:96, smartSubsample:true, effort:5})
      .toFile(path.join(destination, metal+"-worn.webp"));
  }
}
