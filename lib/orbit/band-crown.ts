import type {CrownPixels, HaloSeat} from "./halo-finish";

// At melee sizes one screen pixel covers several photographic samples.
// Match the mipmapped WebGL image and reuse the pyramid between draws.
const pyramids = new WeakMap<CrownPixels, CrownPixels[]>();

function levelsFor(crown: CrownPixels) {
  const cached = pyramids.get(crown);
  if (cached) return cached;
  const levels = [crown];
  let prev = crown;
  while (prev.width > 1 && prev.height > 1) {
    const width = Math.floor(prev.width / 2), height = Math.floor(prev.height / 2);
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const dest = 4 * (y * width + x);
        const a = 4 * (2 * y * prev.width + 2 * x), b = a + 4 * prev.width;
        for (let c = 0; c < 4; c++) {
          data[dest + c] = (prev.data[a + c] + prev.data[a + 4 + c] + prev.data[b + c] + prev.data[b + 4 + c]) / 4;
        }
      }
    }
    prev = {width, height, data};
    levels.push(prev);
  }
  pyramids.set(crown, levels);
  return levels;
}

export type CrownFilter = {low: CrownPixels; high: CrownPixels; fraction: number};

export function bandCrownFilter(crown: CrownPixels, seat: HaloSeat, mmPerPixel: number): CrownFilter {
  const levels = levelsFor(crown);
  const footprint = crown.width * Math.hypot(seat.cosine, seat.sine) * mmPerPixel;
  const lod = Math.min(levels.length - 1, Math.log2(Math.max(1, footprint)));
  const index = Math.floor(lod);
  return {low: levels[index], high: levels[Math.min(index + 1, levels.length - 1)], fraction: lod - index};
}

function sample(image: CrownPixels, u: number, v: number, out: Float32Array) {
  const x = Math.max(0, Math.min(image.width - 1, u * image.width - .5));
  const y = Math.max(0, Math.min(image.height - 1, v * image.height - .5));
  const left = Math.floor(x), top = Math.floor(y), dx = x - left, dy = y - top;
  const a = 4 * (top * image.width + left), b = a + (left + 1 < image.width ? 4 : 0);
  const next = top + 1 < image.height ? 4 * image.width : 0;
  const pixels = image.data;
  for (let c = 0; c < 4; c++) {
    const upper = pixels[a + c] + dx * (pixels[b + c] - pixels[a + c]);
    const lower = pixels[a + next + c] + dx * (pixels[b + next + c] - pixels[a + next + c]);
    out[c] = upper + dy * (lower - upper);
  }
}

const coarse = new Float32Array(4);

export function sampleBandCrown(filter: CrownFilter, u: number, v: number, rgba: Float32Array) {
  sample(filter.low, u, v, rgba);
  if (filter.fraction > 0) {
    sample(filter.high, u, v, coarse);
    for (let c = 0; c < 4; c++) rgba[c] += filter.fraction * (coarse[c] - rgba[c]);
  }
}
