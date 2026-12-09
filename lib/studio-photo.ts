import {newPhotoMatte} from "./new-photo-matte";
import {applyMetalFinish} from "./material-finish";
import {applyFacetReference, facetReference, gradeDiamondPhoto, referencePhotoMask, roundReference} from "./diamond-photo";
import {overlayStone, type Contour} from "./stone-overlay";
import {stoneScale} from "./stone-proportions";
import {stonePhoto} from "./stone-photos";
import polish from "./gallery-polish.json";
import {galleryAngles, galleryPhoto, handPhotoUrl, photoRevisions, type GalleryAngle} from "./gallery";

const lifts: Record<string, number[]> = polish.lift;
const finishes = ["yellow", "white", "rose"];
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

// Keep the base photograph in the browser cache across carat changes. The fragment
// carries the gallery selection and is never sent to the asset server.
function studioSelection(src: string) {
  const [file, mark] = src.split("#finish/");
  if (!mark) return null;
  const [id, metal, view, ct] = mark.split("/");
  const gold = finishes.indexOf(metal), angle = galleryAngles.findIndex(angle => angle === view);
  if (!id || gold < 0 || angle < 0) return null;
  return {file, id, gold, angle, metal, view, ct: ct ? Number(ct) : null};
}

function canvas(w: number, h: number) {
  const elem = document.createElement("canvas");
  elem.width = w; elem.height = h;
  const ctx = elem.getContext("2d", {willReadFrequently: true});
  if (!ctx) throw new Error("Photo rendering unavailable");
  return ctx;
}

function cached<K, V>(limit: number, make: (key: K) => Promise<V>) {
  const entries = new Map<K, Promise<V>>();
  return (key: K) => {
    const existing = entries.get(key);
    if (existing) {
      entries.delete(key); entries.set(key, existing);
      return existing;
    }
    const value = make(key);
    entries.set(key, value);
    value.catch(() => { if (entries.get(key) === value) entries.delete(key); });
    if (entries.size > limit) entries.delete(entries.keys().next().value as K);
    return value;
  };
}
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image(); image.decoding = "async";
    image.onload = () => resolve(image); image.onerror = () => reject(new Error("Photo unavailable"));
    image.src = src;
  });
}
export function applyStudioFinish(data: Uint8ClampedArray, matte: ArrayLike<number>, id: string, gold: number, angle: number) {
  const palette = polish.palette[gold], lift = lifts[id]?.[angle * 3 + gold] ?? 0;
  for (let i = 0; i < data.length; i += 4) {
    if (!matte[i + gold]) continue;
    const opacity = matte[i + gold] / 255;
    const light = .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2];
    const adjusted = light + lift * Math.sin(Math.PI * light / 255);
    const colour = palette[clamp(Math.round(adjusted), 0, 255)];
    for (let ch = 0; ch < 3; ch++) data[i + ch] += opacity * (adjusted + colour[ch] - data[i + ch]);
  }
}

async function estimateMask(photo: HTMLImageElement, selection: NonNullable<ReturnType<typeof studioSelection>>) {
  const {file, id, gold, angle, view} = selection;
  const w = 224, h = 224, ctx = canvas(w,h);
  ctx.drawImage(photo,0,0,w,h);
  const image = ctx.getImageData(0,0,w,h), metal = new Float32Array(w*h);
  const plain = file.split("?")[0];
  const independent = plain === "/images/"+id+".webp" || plain === "/images/gallery/"+id+"/"+finishes[gold]+"-"+view+".webp";
  let atlas: HTMLImageElement | undefined;
  if (independent) {
    try { atlas = await loadImage(handPhotoUrl("/images/finishes/"+id+".webp"+(photoRevisions[id] ?? ""),id,view)); } catch { /* New series. */ }
  }
  if (atlas) {
    ctx.drawImage(atlas,(angle%2)*224,Math.floor(angle/2)*224,224,224,0,0,w,h);
    const pixels = ctx.getImageData(0,0,w,h).data;
    for (let p=0;p<metal.length;p++) metal[p]=pixels[4*p+gold]/255;
  } else {
    const variant = (name: string) => independent
      ? galleryPhoto(id,name,view as GalleryAngle).split("#")[0]
      : file.replace(/(yellow|white|rose)(?=[.-])/g,name);
    const [yellow, white] = await Promise.all(["yellow","white"].map(name=>loadImage(variant(name))));
    const redBlue = (im: HTMLImageElement) => {
      ctx.clearRect(0,0,w,h);ctx.drawImage(im,0,0,w,h);
      const rgba=ctx.getImageData(0,0,w,h).data;
      return Float32Array.from(metal,(_,p)=>rgba[4*p]-rgba[4*p+2]);
    };
    const a=redBlue(yellow), b=redBlue(white);
    for (let p=0;p<metal.length;p++) metal[p]=Math.min(1,Math.max(0,(a[p]-b[p]-6)/18));
  }
  ctx.putImageData(newPhotoMatte(image,metal),0,0);
  return ctx.canvas;
}

const loadDiamondAsset = cached(32, loadImage);
const calibrated = cached(6, async (src: string) => {
  const selection = studioSelection(src);
  if (!selection) throw new Error("Unknown gallery photo");
  const {id, gold, file, angle} = selection;
  const reference = file.split("?")[0] === roundReference;
  const directMask = referencePhotoMask(file);
  const photographedCushion = id === "cushion-plain" && /cad-studio-v\d+/.test(file)
    && (selection.view === "front" || selection.view === "worn");
  const facetPath = photographedCushion ? null : facetReference(file);
  const maskPath = directMask ?? "/images/diamond-masks/" + id + ".png";
  const [photo, prepared, diamondMask, facet] = await Promise.all([
    loadImage(file), loadImage(file.replace("/images/","/material-masks/")).catch(()=>null),
    loadDiamondAsset(maskPath + (!directMask && file.includes("fit=hand-1") ? "?fit=hand-1" : "")).catch(()=>null),
    facetPath ? loadDiamondAsset(facetPath).catch(()=>null) : null,
  ]);
  const materialMask = prepared ?? await estimateMask(photo, selection);
  const w = photo.naturalWidth, h = photo.naturalHeight, ctx = canvas(w,h);
  ctx.drawImage(materialMask,0,0,w,h);
  const materials = ctx.getImageData(0,0,w,h).data;
  let stone = materials, channel = 1;
  if (diamondMask) {
    if (directMask) ctx.drawImage(diamondMask, 0, 0, w, h);
    else ctx.drawImage(diamondMask, (angle%2)*224, Math.floor(angle/2)*224, 224, 224, 0, 0, w, h);
    stone = ctx.getImageData(0,0,w,h).data;
    channel = directMask ? 0 : gold;
    for (let i=0; i<materials.length; i+=4) {
      materials[i] = Math.min(materials[i], 255-stone[i+channel]);
    }
  }
  ctx.clearRect(0,0,w,h);
  ctx.drawImage(photo,0,0);
  const plate = ctx.getImageData(0,0,w,h);
  applyMetalFinish(plate.data, materials, gold);
  if (!reference && !photographedCushion) {
    if (facet) applyFacetReference(plate, stone, facet, channel);
    gradeDiamondPhoto(plate, stone, channel);
  }
  return plate;
});

type ContourSet = Record<string, Record<string, Contour>>;
const loadContours = cached(10, async (url: string): Promise<ContourSet> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Photo contour unavailable");
  return response.json();
});

function matteFor(contour: Contour, w: number, h: number) {
  const ctx = canvas(w, h);
  ctx.beginPath();
  contour.polygon.forEach(([x,y], i) => {
    if (!i) ctx.moveTo(x*w, y*h);
    else ctx.lineTo(x*w, y*h);
  });
  ctx.closePath();
  ctx.fill();
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const alpha = new Uint8ClampedArray(w*h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[4*i+3];
  return alpha;
}

export const renderStudioPhoto = cached(32, async (src: string) => {
  const selection = studioSelection(src);
  if (!selection) throw new Error("Unknown gallery photo");
  const {file, id, metal, view, ct} = selection;
  const config = stonePhoto(id, metal, view, ct);
  const revision = id === "emerald-plain" ? "?v=2" : photoRevisions[id] ?? "";
  const contourFile = "/images/stone-contours/" + id + ".json" + revision;
  const [plate, contours] = await Promise.all([
    calibrated(file + "#finish/" + [id, metal, view].join("/")),
    config ? loadContours(handPhotoUrl(contourFile, id, view)) : undefined,
  ]);
  let raster: {width: number; height: number; data: Uint8ClampedArray} = plate;
  if (config && contours && ct !== null) {
    const pose = contours[view][metal];
    if (pose.frame || ct !== config.base) {
      const profile = id.endsWith("-plain") && view === "profile";
      const {across, along} = stoneScale(config.cut, ct, config.base, profile);
      const alpha = ct === config.base ? new Uint8ClampedArray(0) : matteFor(pose, plate.width, plate.height);
      raster = overlayStone(plate, alpha, pose, across, along, profile);
    }
  }
  const ctx = canvas(raster.width, raster.height);
  const image = ctx.createImageData(raster.width, raster.height);
  image.data.set(raster.data);
  ctx.putImageData(image, 0, 0);
  return new Promise<Blob>((resolve, reject) => ctx.canvas.toBlob(blob => {
    if (blob) resolve(blob);
    else reject(new Error("Photo encoding failed"));
  }, "image/png"));
});
