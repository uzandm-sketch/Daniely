import {roundSolitaireGallery} from "./round-solitaire";

const cache = new Map<string, Promise<Blob>>();

async function compose(src: string) {
  const [base, selection] = src.split("#round-worn/");
  const match = /^(100|150|200|300|400)\/(yellow|white|rose)$/.exec(selection ?? "");
  if (!match) throw new Error("Unknown round solitaire photograph");
  const [, weight, metal] = match;
  const patch = new Image();
  patch.src = `${roundSolitaireGallery}${weight}/${metal}-worn-patch.webp?v=galbe-pont-1`;
  async function cameraPlate() {
    if (weight !== "100" || metal !== "yellow") {
      try {
        const {renderStudioPhoto} = await import("./studio-photo");
        return await renderStudioPhoto(base + "#finish/round-plain/" + metal + "/worn");
      } catch {
        // The camera exposure remains usable if a device cannot process its material masks.
      }
    }
    const response = await fetch(base);
    if (!response.ok) throw new Error("Round solitaire hand photograph unavailable");
    return response.blob();
  }
  const original = await cameraPlate();
  const photo = new Image();
  photo.src = URL.createObjectURL(original);
  try {
    await Promise.all([photo.decode(), patch.decode()]);
    const canvas = document.createElement("canvas");
    canvas.width = photo.naturalWidth;
    canvas.height = photo.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context || canvas.width !== 1254 || canvas.height !== 1254) return original;
    context.drawImage(photo, 0, 0);
    context.drawImage(patch, 370, 420);
    return await new Promise<Blob>(resolve => canvas.toBlob(blob => resolve(blob ?? original), "image/png"));
  } catch {
    return original;
  } finally {
    URL.revokeObjectURL(photo.src);
  }
}

// All fifteen original camera plates remain independent. Each patch is
// registered to its own diamond and leaves the finger and backdrop untouched.
export function roundWornPhoto(src: string): Promise<Blob> {
  let result = cache.get(src);
  if (!result) {
    result = compose(src).catch(error => { cache.delete(src); throw error; });
    if (cache.size >= 4) cache.delete(cache.keys().next().value!);
    cache.set(src, result);
  }
  return result;
}
