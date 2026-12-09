// Generate the face-up Emerald selections from the approved 1 ct studio photograph.
import {mkdir} from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {applyMetalFinish} from "../lib/material-finish";
import {overlayStone, type Contour} from "../lib/stone-overlay";
import {stoneScale} from "../lib/stone-proportions";

const directory = "public/images/gallery/emerald-plain/studio-hd-v1";
const {data: master, info: {width, height}} = await sharp(path.join(directory, "100/yellow-front.webp"))
  .ensureAlpha().raw().toBuffer({resolveWithObject: true});

// Coordinates are in pixels on the 1254 px master. The girdle meets the shoulders at x=432 and 824.
const claws = [
  "M431 418 C429 397 446 379 466 379 C487 378 501 395 507 419 Q513 441 506 450 Q498 458 482 455 Q450 456 440 446 Q431 435 431 418Z",
  "M824 418 C826 397 809 379 788 379 C768 378 754 395 748 419 Q742 442 749 450 Q757 458 772 455 Q805 456 814 446 Q824 435 824 418Z",
  "M432 873 Q427 845 450 834 Q469 826 490 826 Q502 822 505 834 Q505 856 495 883 Q487 904 466 905 Q440 904 432 873Z",
  "M824 873 Q829 845 805 834 Q786 826 765 826 Q753 822 750 834 Q750 856 760 883 Q768 904 789 905 Q815 904 824 873Z",
];
const shoulders = [
  "M432 594 C320 592 156 587 108 600 Q69 608 71 646 Q71 685 112 692 Q167 700 432 693Z",
  "M824 594 C933 592 1096 587 1146 600 Q1184 608 1183 646 Q1183 685 1141 692 Q1083 700 824 693Z",
];
async function alpha(markup: string, feather: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${markup}</svg>`;
  return sharp(Buffer.from(svg)).ensureAlpha().extractChannel("alpha").blur(feather).raw().toBuffer();
}
const metal = await alpha([...claws, ...shoulders].map(d => `<path d="${d}" fill="white"/>`).join(""), 1.2);
const finishMask = new Uint8ClampedArray(master.length);
for (let i = 0; i < metal.length; i++) {
  const p = 4*i;
  // Near a traced edge, the colourless facet needs no metal correction.
  const chroma = Math.max(0, Math.min(1, (master[p]-master[p+2]-2)/12));
  finishMask[p] = metal[i] * chroma;
}

// Carry the soft contact shadow with the enlarged stone. At band height clip exactly
// to the two vertical girdle edges so the shank never gets resampled or doubled.
const backdrop = await alpha('<rect x="394" y="347" width="468" height="604" rx="30" fill="white"/>', 14);
const head = new Uint8ClampedArray(backdrop);
for (let y = 486; y < 809; y++) {
  const t = Math.min(1, Math.max(0, 581-y, y-713) / 95);
  const background = t*t*(3-2*t);
  for (let x = 0; x < width; x++) {
    const girdle = Math.max(0, Math.min(1, x-432+.5, 824-x-.5));
    head[y*width+x] *= girdle + (1-girdle)*background;
  }
}
const pose: Contour = {
  polygon: [[330/width,280/height],[930/width,280/height],[930/width,1020/height],[330/width,1020/height]],
  anchor: [628/width, 639/height], rotation: 0,
};
for (const [index, gold] of ["yellow", "white", "rose"].entries()) {
  const data = new Uint8ClampedArray(master);
  if (gold !== "yellow") applyMetalFinish(data, finishMask, index);
  for (const ct of [1,1.5,2,3,4]) {
    if (ct === 1 && gold === "yellow") continue; // Preserve the original exposure.
    const {across, along} = stoneScale("emerald", ct, 1, false);
    const photo = overlayStone({width, height, data}, head, pose, across, along, false);
    const target = path.join(directory, String(ct*100));
    await mkdir(target, {recursive:true});
    await sharp(Buffer.from(photo.data), {raw:{width, height, channels:4}})
      .removeAlpha().webp({quality:96, smartSubsample:true, effort:5})
      .toFile(path.join(target,gold+"-front.webp"));
  }
}
