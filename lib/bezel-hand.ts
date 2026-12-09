import scenePhoto from "./bezel-pendant-scene.json";
import {bezelSurface} from "./bezel-profile";

type Metal = "yellow" | "white" | "rose";


const weights = [100, 150, 200, 300, 400];
const sceneSize = scenePhoto.size;
const pixelsPerMM = scenePhoto.pixelsPerMm;
const imageRoot = "/images/bezel-pendants/en-main";
const loaded = new Map<string, Promise<HTMLImageElement>>();

function loadImage(url: string) {
  const existing = loaded.get(url);
  if (existing) return existing;
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      loaded.delete(url);
      reject(new Error(`Photographie indisponible : ${url}`));
    };
    img.src = url;
  });
  loaded.set(url, promise);
  return promise;
}

function context(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible");
  ctx.imageSmoothingQuality = "high";
  return ctx;
}

function placeArm(ctx: CanvasRenderingContext2D, photo: HTMLImageElement, side: number, end: number[]) {
  const {origin, start, join} = scenePhoto.arms[side];
  const dx = join[0] - start[0], dy = join[1] - start[1];
  const ex = end[0] - start[0], ey = end[1] - start[1];
  ctx.save();
  ctx.translate(start[0], start[1]);
  ctx.rotate(Math.atan2(ey, ex));
  // Register the moving terminal to its eyelet while preserving the wire gauge.
  ctx.scale(Math.hypot(ex, ey) / Math.hypot(dx, dy), 1);
  ctx.rotate(-Math.atan2(dy, dx));
  ctx.drawImage(photo, origin[0] - start[0], origin[1] - start[1]);
  ctx.restore();
}

export async function renderBezelHand(cut: string, weight: number, metal: Metal): Promise<Blob> {
  if (!weights.includes(weight)) throw new Error("Configuration de pendentif indisponible");
  const wireVersion = metal === "yellow" ? "?v=or-jaune-face" : "";
  const [background, left, right, head] = await Promise.all([
    loadImage(`${imageRoot}/bordeaux.webp`),
    loadImage(`${imageRoot}/0-${metal}.webp${wireVersion}`),
    loadImage(`${imageRoot}/1-${metal}.webp${wireVersion}`),
    bezelSurface(cut,weight,"open",metal,"motif"),
  ]);
  const scale = head.span*pixelsPerMM/head.canvas.width;
  const ox=scenePhoto.center[0]-head.span*pixelsPerMM/2;
  const oy=scenePhoto.center[1]-head.span*pixelsPerMM/2;
  const scene = context(background.naturalWidth);
  scene.scale(scene.canvas.width / sceneSize, scene.canvas.height / sceneSize);
  scene.drawImage(background, 0, 0, sceneSize, sceneSize);
  [left, right].forEach((photo, side) => {
    const [x, y] = head.contacts[side];
    placeArm(scene, photo, side, [scenePhoto.center[0]+pixelsPerMM*x,scenePhoto.center[1]-pixelsPerMM*y]);
  });
  scene.shadowBlur = 4;
  scene.shadowOffsetY = 6;
  scene.shadowColor = "rgba(20,4,8,.38)";
  scene.drawImage(head.canvas, ox, oy, head.canvas.width * scale, head.canvas.height * scale);
  return new Promise((resolve, reject) => scene.canvas.toBlob(
    blob => blob ? resolve(blob) : reject(new Error("Encodage de la vue en main impossible")),
    "image/webp", .93,
  ));
}
