import {finishedClawPhoto, finishedClawRevision, usesFinishedClaws} from "./finished-claw-series";

const directory = "/images/solitaire-hand-hd-v1";
const fragment = "#solitaire-worn-hd/";
const exposureRevision = "?v=peau-2";

export function solitaireHandSource(fallback: string, id: string, gold: string, ct: number | null) {
  const weight = (ct ?? 1) * 100;
  if (![100, 150, 200, 300, 400].includes(weight) || !["yellow", "white", "rose"].includes(gold)) return fallback;
  const cut = id.slice(0, -"-plain".length);
  return finishedClawPhoto(fallback, cut) + fragment + cut + "/" + weight + "/" + gold;
}

export function solitaireHandOverlay(src: string) {
  const start = src.indexOf(fragment);
  if (start < 0) return null;
  const plate = src.slice(start + fragment.length);
  if (usesFinishedClaws(plate.split("/")[0])) return directory + "/" + plate + ".webp?v=" + finishedClawRevision;
  const revision = plate.startsWith("oval/") ? "?v=futs-9434-1" : plate.startsWith("marquise/") ? "?v=chaton-marquise-2" : exposureRevision;
  return directory + "/" + plate + ".webp" + revision;
}

async function openPlate(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

let hand: Promise<HTMLImageElement> | undefined;
const photos = new Map<string, Promise<Blob>>();

async function compose(overlay: string) {
  hand ??= openPlate(directory + "/base.webp" + exposureRevision).catch(error => {
    hand = undefined;
    throw error;
  });
  const [base, ring] = await Promise.all([hand, openPlate(overlay)]);
  if (base.naturalWidth !== 1254 || base.naturalHeight !== 1254 ||
      ring.naturalWidth !== 512 || ring.naturalHeight !== 448) {
    throw Error("Unexpected solitaire hand photograph dimensions");
  }
  const canvas = document.createElement("canvas");
  canvas.width = base.naturalWidth;
  canvas.height = base.naturalHeight;
  const context = canvas.getContext("2d", {alpha: false});
  if (!context) throw Error("Hand photograph composition unavailable");
  context.drawImage(base, 0, 0);
  context.drawImage(ring, 256, 336);
  try {
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      blob => blob ? resolve(blob) : reject(Error("Hand photograph encoding failed")), "image/png"
    ));
  } finally {
    canvas.width = 0;
  }
}

// The thumbnail, product view and zoom share the same full-resolution photograph.
export function solitaireHandPhoto(overlay: string): Promise<Blob> {
  const cached = photos.get(overlay);
  if (cached) return cached;
  const photo: Promise<Blob> = compose(overlay).catch(error => {
    if (photos.get(overlay) === photo) photos.delete(overlay);
    throw error;
  });
  if (photos.size >= 5) photos.delete(photos.keys().next().value!);
  photos.set(overlay, photo);
  return photo;
}
