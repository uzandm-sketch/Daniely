// Measured on the inner face of /images/9434/100/studio/yellow-front.webp.
// Re-map only the stone. The weights keep whites brilliant and retain the dark arrows.
const reference = [
  [0, 59], [.02, 99], [.05, 105], [.10, 122], [.15, 138], [.25, 165],
  [.40, 192], [.50, 202], [.60, 210], [.75, 226], [.85, 239],
  [.90, 245], [.95, 251], [.99, 255], [1, 255],
];

export const roundReference = "/images/9434/100/studio/yellow-front.webp";

export function referencePhotoMask(source: string) {
  const file = source.split(/[?#]/, 1)[0];
  if (!/^\/images\/(?:9434\/\d+\/studio\/|gallery\/[^/]+-plain\/[^/]+\/).+\.webp$/.test(file)) return null;
  const revision = source.split("#", 1)[0].slice(file.length);
  return file.replace("/images/", "/images/diamond-studio/").replace(/\.webp$/, ".png") + revision;
}

export function facetReference(source: string) {
  const match = source.match(/\/gallery\/(princess|asscher|radiant|cushion|marquise|heart)-plain\/cad-studio-v\d+\/\d+\/\w+-front\.webp/);
  return match ? "/images/diamond-facets/" + match[1] + ".webp" : null;
}

function luminance(pixels: Uint8ClampedArray, i: number) {
  return .2126*pixels[i] + .7152*pixels[i+1] + .0722*pixels[i+2];
}

function neutralWeight(pixels: Uint8ClampedArray, i: number) {
  const r=pixels[i], g=pixels[i+1], b=pixels[i+2];
  const chroma=Math.max(r,g,b)-Math.min(r,g,b);
  return Math.min(1, Math.max(0, (55-chroma)/18));
}

export function gradeDiamondPhoto(
  photo: ImageData, mask: Uint8ClampedArray, channel: number,
) {
  const data = photo.data;
  const histogram = new Float64Array(256);
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (!mask[i+channel]) continue;
    const opacity = mask[i+channel] * neutralWeight(data,i);
    if (opacity < 96) continue;
    histogram[Math.round(luminance(data, i))] += opacity;
    total += opacity;
  }
  if (total < 255 * 6) return;
  const tone = new Float32Array(256);
  const cool = new Float32Array(256);
  let rank = 0, upper = 1;
  for (let value = 0; value < 256; value++) {
    const q = (rank + histogram[value] / 2) / total;
    while (upper < reference.length-1 && reference[upper][0] < q) upper++;
    const [q0, y0] = reference[upper-1], [q1, y1] = reference[upper];
    const target = y0 + (y1-y0)*(q-q0)/(q1-q0);
    tone[value] = .08*value + .92*target;
    // Slight steel-blue and champagne reflections occur on different midtone facets.
    // The clear highlight itself remains neutral.
    cool[value] = 15*Math.exp(-(((target-158)/14)**2))
      - 5*Math.exp(-(((target-184)/12)**2)) + 6*Math.exp(-(((target-219)/11)**2));
    rank += histogram[value];
  }
  for (let i = 0; i < data.length; i += 4) {
    if (!mask[i+channel]) continue;
    const weight = mask[i+channel] * neutralWeight(data,i) / 255;
    if (!weight) continue;
    const light = luminance(data, i), index = Math.round(light);
    const silver = tone[index], tint = cool[index];
    const red = silver + Math.max(-18,Math.min(12,(data[i]-light)*.65)) - tint*.43;
    const green = silver + Math.max(-6,Math.min(6,(data[i+1]-light)*.65));
    const blue = silver + Math.max(-13,Math.min(20,(data[i+2]-light)*.65)) + tint*.72;
    data[i] += weight*(red-data[i]);
    data[i+1] += weight*(green-data[i+1]);
    data[i+2] += weight*(blue-data[i+2]);
  }
}

// The face-up CAD photo uses its own cut's photographed crown inside the visible
// diamond silhouette. The basket, prongs, size and girdle still come from CAD.
export function applyFacetReference(photo: ImageData, matte: Uint8ClampedArray, facet: HTMLImageElement, channel = 0) {
  const {width, height, data} = photo;
  const columns = new Uint32Array(width), rows = new Uint32Array(height);
  let total = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (matte[4*(y*width+x)+channel] < 128) continue;
    columns[x]++; rows[y]++; total++;
  }
  if (total < 32) return;
  function bounds(counts: Uint32Array) {
    let begin = 0, end = counts.length-1, sum = 0;
    while (begin < end && (sum += counts[begin]) < total*.002) begin++;
    sum = 0;
    while (end > begin && (sum += counts[end]) < total*.002) end--;
    return [begin, end+1];
  }
  const [left,right] = bounds(columns), [top,bottom] = bounds(rows);
  const w = right-left, h = bottom-top;
  const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.drawImage(facet, 0, 0, w, h);
  const texture = ctx.getImageData(0, 0, w, h).data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((y+top)*width+left+x)*4, j = (y*w+x)*4;
    const opacity = .97 * matte[i+channel] * texture[j+3] / (255*255);
    for (let c = 0; c < 3; c++) data[i+c] += opacity*(texture[j+c]-data[i+c]);
  }
}
