// Coordinates and clockwise rotation are traced individually on each original plate.
export type Contour = {
  polygon: [number, number][];
  anchor: [number, number];
  rotation: number;
  prongs?: [number, number][]; // Centres of tips to translate at their original photographed size.
  tipBlend?: [number, number]; // Photographed tip radius and blend radius, as fractions of frame width.
  frame?: [number, number, number]; // extra square span, horizontal and vertical offset
};
type Raster = {width: number; height: number; data: Uint8ClampedArray};

export function overlayStone(base: Raster, opacity: Uint8ClampedArray, contour: Contour,
  across: number, along: number, profile: boolean): Raster {
  const {width, height, data} = base;
  const [extra, left, top] = contour.frame ?? [0, 0, 0];
  const offsetX = Math.round(left * width), offsetY = Math.round(top * height);
  const w = width + Math.round(extra * width), h = height + Math.round(extra * height);
  // Every selection starts with exactly the same photograph and camera framing.
  const result = new Uint8ClampedArray(w * h * 4);
  if (extra === 0) result.set(data);
  else {
    for (let y = 0; y < h; y++) {
      const sy = Math.min(height - 1, Math.max(0, y - offsetY));
      const row = sy * width * 4, dest = y * w * 4;
      result.set(data.subarray(row, row + width * 4), dest + offsetX * 4);
      for (let x = 0; x < offsetX; x++) result.set(data.subarray(row, row + 4), dest + x * 4);
      const end = row + (width - 1) * 4;
      for (let x = offsetX + width; x < w; x++) result.set(data.subarray(end, end + 4), dest + x * 4);
    }
  }
  const output = {width: w, height: h, data: result};
  if (across === 1 && along === 1) return output;

  const anchorX = contour.anchor[0] * width, anchorY = contour.anchor[1] * height;
  const c = Math.cos(contour.rotation), s = Math.sin(contour.rotation);
  const vertices = contour.polygon.map(([x,y]) => [x * width, y * height]);
  const headHeight = Math.max(1, anchorY - Math.min(...vertices.map(v => v[1])));
  const jointY = anchorY - headHeight * .13;
  function jointScale(sourceY: number) {
    const t = Math.min(1, Math.max(0, (jointY - sourceY) / (headHeight * .55)));
    return 1 + (across - 1) * t * t * (3 - 2 * t);
  }
  const perimeter = vertices.map(([x,y]) => {
    if (profile) return [anchorX + (x-anchorX) * jointScale(y), jointY + (y-jointY) * along];
    const u = (x-anchorX)*c + (y-anchorY)*s, v = -(x-anchorX)*s + (y-anchorY)*c;
    return [anchorX + u*across*c - v*along*s, anchorY + u*across*s + v*along*c];
  });
  const x0 = Math.max(-offsetX, Math.floor(Math.min(...perimeter.map(v=>v[0]))) - 2);
  const y0 = Math.max(-offsetY, Math.floor(Math.min(...perimeter.map(v=>v[1]))) - 2);
  const x1 = Math.min(w - offsetX, Math.ceil(Math.max(...perimeter.map(v=>v[0]))) + 2);
  const y1 = Math.min(h - offsetY, Math.ceil(Math.max(...perimeter.map(v=>v[1]))) + 2);
  const prongs = contour.prongs?.map(([x, y]) => {
    const dx = x * width - anchorX, dy = y * height - anchorY;
    const u = (dx*c + dy*s) * across, v = (-dx*s + dy*c) * along;
    return {x: anchorX + u*c - v*s, y: anchorY + u*s + v*c};
  });
  const [tipFraction, blendFraction] = contour.tipBlend ?? [.039, .095];
  const tipRadius = tipFraction * Math.min(width, height);
  const blendRadius = blendFraction * Math.min(width, height);
  for (let y = y0; y < y1; y++) {
    if (profile && y + .5 >= jointY) continue;
    const dy = y + .5 - anchorY;
    const sideY = jointY + (y + .5 - jointY) / along;
    const sideScale = profile ? jointScale(sideY) : 1;
    for (let x = x0; x < x1; x++) {
      const dx = x + .5 - anchorX;
      const u = (dx*c + dy*s) / across, v = (-dx*s + dy*c) / along;
      let sx = (profile ? anchorX + dx / sideScale : anchorX + u*c - v*s) - .5;
      let sy = (profile ? sideY : anchorY + u*s + v*c) - .5;
      if (prongs) {
        // Move each photographed tip with its corner, keeping the metal contact
        // at 1:1. Blend back to the scaled facets outside the tip.
        for (const tip of prongs) {
          const tx = x + .5 - tip.x, ty = y + .5 - tip.y;
          if (Math.abs(tx) >= blendRadius || Math.abs(ty) >= blendRadius) continue;
          const t = Math.max(0, Math.min(1, (blendRadius - Math.hypot(tx, ty)) / (blendRadius - tipRadius)));
          const weight = t * t * (3 - 2 * t);
          const du = (tx*c + ty*s) * (1 - 1/across);
          const dv = (-tx*s + ty*c) * (1 - 1/along);
          sx += (du*c - dv*s) * weight;
          sy += (du*s + dv*c) * weight;
        }
      }
      const ix = Math.floor(sx), iy = Math.floor(sy);
      if (ix < 0 || iy < 0 || ix >= width - 1 || iy >= height - 1) continue;
      const fx = sx - ix, fy = sy - iy, a = iy * width + ix, b = a + width;
      // Premultiply before interpolation so a transparent source pixel cannot
      // pull the shank, hand or backdrop into the enlarged head.
      const q0 = opacity[a] / 255 * (1-fx) * (1-fy), q1 = opacity[a+1] / 255 * fx * (1-fy);
      const q2 = opacity[b] / 255 * (1-fx) * fy, q3 = opacity[b+1] / 255 * fx * fy;
      const alpha = q0 + q1 + q2 + q3;
      if (!alpha) continue;
      const dst = ((y + offsetY) * w + x + offsetX) * 4;
      for (let ch = 0; ch < 3; ch++) {
        result[dst+ch] = result[dst+ch]*(1-alpha) + data[4*a+ch]*q0 + data[4*(a+1)+ch]*q1
          + data[4*b+ch]*q2 + data[4*(b+1)+ch]*q3;
      }
    }
  }
  return output;
}
