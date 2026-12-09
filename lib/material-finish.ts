import reference from "./studio-materials.json";

const metals = ["yellow", "white", "rose"] as const;
export const solitaireGoldPalette = Uint8Array.from(metals.flatMap(metal => reference.metal[metal].rgb.flat()));

function light(pixels: Uint8ClampedArray, offset: number) {
  return Math.round(.2126*pixels[offset] + .7152*pixels[offset+1] + .0722*pixels[offset+2]);
}

// Keep local contrast inside each facet or specular reflection. Match anchors
// independently so a dark background or a bright hand never sets the exposure.
function exposure(histogram: Uint32Array, targets: number[], maximumShift: number) {
  const total = histogram.reduce((sum, count) => sum + count, 0);
  const source = [0], output = [0];
  if (total > 15) {
    let sample = 0, sum = histogram[0];
    for (const [i, fraction] of reference.quantiles.entries()) {
      while (sample < 255 && sum < total*fraction) sum += histogram[++sample];
      if (sample <= source[source.length-1] || sample >= 255) continue;
      source.push(sample);
      output.push(sample + Math.min(maximumShift, Math.max(-maximumShift, targets[i]-sample)));
    }
  }
  source.push(255); output.push(255);
  let index = 0;
  return Uint8Array.from({length: 256}, (_, x) => {
    while (x > source[index+1]) index++;
    const t = (x-source[index])/(source[index+1]-source[index]);
    return Math.round(output[index]*(1-t) + output[index+1]*t);
  });
}

export function applyMetalFinish(pixels: Uint8ClampedArray, matte: Uint8ClampedArray, gold: number) {
  const metal = reference.metal[metals[gold]];
  const histogram = new Uint32Array(256);
  for (let i=0; i<pixels.length; i+=16) {
    if (matte[i] >= 170) histogram[light(pixels,i)]++;
  }
  const values = exposure(histogram, metal.levels, 62);
  for (let i=0; i<pixels.length; i+=4) {
    const opacity = matte[i]/255;
    if (!opacity) continue;
    const rgb = metal.rgb[values[light(pixels,i)]];
    for (let c=0; c<3; c++) pixels[i+c] += opacity*(rgb[c]-pixels[i+c]);
  }
}
