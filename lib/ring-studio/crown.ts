const photographed = new Set(["round", "oval", "pear", "emerald"]);
const cutouts = new Set(["asscher", "cushion", "heart", "marquise", "princess", "radiant"]);
const textures = new Map<string, Promise<ImageData | null>>();

// The same masked, face-up photographs are used for the stills of this cut.
export function loadRingCrown(cut: string): Promise<ImageData | null> {
  if (!photographed.has(cut) && !cutouts.has(cut)) return Promise.resolve(null);
  const directory = photographed.has(cut) ? "ring-crowns-v1" : "diamond-facets";
  return loadCrownImage("/images/" + directory + "/" + cut + ".webp");
}

export function loadCrownImage(url: string): Promise<ImageData | null> {
  const cached = textures.get(url);
  if (cached) return cached;
  const decoded = (async () => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  })().catch(() => { textures.delete(url); return null; });
  textures.set(url, decoded);
  return decoded;
}
