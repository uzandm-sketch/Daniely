// Run with node --import tsx scripts/render-asscher-hand.ts
import {mkdir} from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {stoneScale} from "../lib/stone-proportions";

const directory = "public/images/gallery/asscher-plain/studio-hand-v1";
const carats = [1, 1.5, 2, 3];

// Pixel coordinates on the approved 1254 px photograph. The first square
// encloses all four claw tips. The outer limit fixes the band at both fingers.
const center = {x: 545, y: 624};
const headRadius = 95;
const outerRadius = 171;
const angle = -23 * Math.PI / 180;
const cos = Math.cos(angle), sin = Math.sin(angle);

function sourceRadius(radius: number, scale: number) {
  const inner = headRadius * scale;
  if (radius <= inner) return radius / scale;
  if (radius >= outerRadius) return radius;
  // Join the rescaled head to the photographed shoulders continuously in both
  // position and slope, keeping the specular highlights attached to the band.
  const span = outerRadius - inner;
  const t = (radius - inner) / span;
  const displacement = (1 - t) ** 2 *
    ((headRadius - inner) * (1 + 2*t) + span * (1/scale - 1) * t);
  return radius + displacement;
}

for (const metal of ["yellow", "white", "rose"]) {
  const source = path.join(directory, "400", metal + "-worn.webp");
  const {data, info: {width, height}} = await sharp(source).removeAlpha().raw().toBuffer({resolveWithObject:true});
  if (width !== 1254 || height !== 1254) throw new Error("The Asscher hand photograph needs a new registration.");
  for (const ct of carats) {
    const {across} = stoneScale("asscher", ct, 4, false);
    const photo = Buffer.from(data);
    const extent = Math.ceil(outerRadius * (cos - sin));
    for (let y = center.y - extent; y <= center.y + extent; y++) {
      for (let x = center.x - extent; x <= center.x + extent; x++) {
        const dx = x - center.x, dy = y - center.y;
        const u = dx*cos + dy*sin, v = -dx*sin + dy*cos;
        const r = Math.max(Math.abs(u), Math.abs(v));
        if (r === 0 || r >= outerRadius) continue;
        const k = sourceRadius(r, across) / r;
        const sx = center.x + dx*k, sy = center.y + dy*k;
        const ix = Math.floor(sx), iy = Math.floor(sy);
        const fx = sx - ix, fy = sy - iy;
        const a = (iy*width + ix)*3, b = a + width*3;
        for (let c = 0; c < 3; c++) {
          const top = data[a+c]*(1-fx) + data[a+3+c]*fx;
          const bottom = data[b+c]*(1-fx) + data[b+3+c]*fx;
          photo[(y*width+x)*3+c] = Math.round(top*(1-fy) + bottom*fy);
        }
      }
    }
    const dest = path.join(directory, String(Math.round(ct * 100)));
    await mkdir(dest, {recursive:true});
    await sharp(photo, {raw:{width, height, channels:3}})
      .webp({quality:94, smartSubsample:true, effort:5}).toFile(path.join(dest, metal + "-worn.webp"));
  }
}
