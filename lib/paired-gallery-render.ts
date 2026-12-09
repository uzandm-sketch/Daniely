import {loadPairedMounting, type PairedMounting} from "./orbit/paired-archive";
import {pairedBasis, pairedModelKey, type PairedKind} from "./paired-settings";
import {createWebGL} from "./orbit/webgl";
import {createSoftware} from "./orbit/software";
import {studioPolish} from "./orbit/studio-polish";
import {type OrbitRenderer} from "./orbit/model";
import palettes from "./princess-gold.json";
import calibration from "./paired-gallery-framing.json";
import {applyMetalFinish,solitaireGoldPalette} from "./material-finish";

type View = "front" | "profile" | "complete" | "worn";
type Stage = {canvas: HTMLCanvasElement; engine: OrbitRenderer};
const colours = ["yellow","white","rose"] as const;
const palette = Uint8Array.from(colours.flatMap(colour => palettes[colour].flat()));
// Calibrations come from the approved 700 px studio cameras under scripts/assets/paired-review/studio.
const axes: Record<string, number[]> = calibration.axes;
const frames: Record<string, Partial<Record<View, number[]>>> = calibration.frames;
const width = 720;
const bezelResolution = 1400;
const images = new Map<string,Promise<HTMLImageElement>>();
const photos = new Map<string,Promise<Blob>>();
const stages = new Map<boolean, Stage>();

function loadImage(src: string) {
  const existing = images.get(src);
  if (existing) return existing;
  const image = new Image();
  image.src = src;
  const pending = image.decode().then(() => image).catch(error => {
    images.delete(src);
    throw error;
  });
  images.set(src, pending);
  return pending;
}

function canvas(size=width) {
  const surface = document.createElement("canvas");
  surface.width = surface.height = size;
  return surface;
}

function studio(room: HTMLImageElement, bezel: boolean) {
  const cached = stages.get(bezel);
  if (cached) return cached;
  const finish = bezel ? solitaireGoldPalette : palette;
  const surface = canvas(bezel ? bezelResolution : width);
  const gl = surface.getContext("webgl", {alpha:true, antialias:true, preserveDrawingBuffer:true});
  if (gl) {
    try {
      const engine = createWebGL(gl, room, finish, true, false, undefined, bezel && "bezel");
      const stage = {canvas:surface, engine};
      stages.set(bezel,stage);
      surface.addEventListener("webglcontextlost", () => {
        if (stages.get(bezel)?.canvas === surface) stages.delete(bezel);
      }, {once:true});
      return stage;
    } catch {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  }
  const fallback = canvas(bezel ? bezelResolution : width);
  const ctx = fallback.getContext("2d");
  if (!ctx) throw new Error("Studio canvas unavailable");
  const stage = {canvas:fallback, engine:createSoftware(ctx, room, finish, undefined, studioPolish, undefined, bezel && "bezel")};
  stages.set(bezel,stage);
  return stage;
}

export function studioCamera(model: PairedMounting, kind: PairedKind, key: string, view: Exclude<View,"worn">) {
  const [rx,ry,rz,ux,uy,uz] = axes[kind+"/"+view];
  const basis = new Float32Array([rx,ry,rz,ux,uy,uz, ry*uz-rz*uy, rz*ux-rx*uz, rx*uy-ry*ux]);
  const frame = frames[key][view]!;
  const center = frame.slice(1).map((v,i) => v-model.centreMm[i]);
  let span = frame[0];
  // Keep the validated camera scale until a larger setting needs a wider frame.
  // The motif views on bracelets intentionally crop the long chain at both sides.
  if (kind === "ear" || view === "complete") {
    let horizontal = 0, vertical = 0;
    for (const geometry of [model.metal, model.diamond]) {
      for (let i=0; i<geometry.length; i+=6) {
        const x=geometry[i]/model.mmScale-center[0];
        const y=geometry[i+1]/model.mmScale-center[1];
        const z=(geometry[i+2]-3.3)/model.mmScale-center[2];
        horizontal=Math.max(horizontal,Math.abs(x*rx+y*ry+z*rz));
        vertical=Math.max(vertical,Math.abs(x*ux+y*uy+z*uz));
      }
    }
    span=Math.max(span,2*Math.max(horizontal,vertical)/.90);
  }
  return {basis, framing:{
    scale:34/(span*model.mmScale),
    x:-(center[0]*rx+center[1]*ry+center[2]*rz)/span,
    y:(center[0]*ux+center[1]*uy+center[2]*uz)/span,
  }};
}

// Keep the photographic facets at full resolution and refinish only the metal.
async function finishHaloProfile(url: string, metal: number) {
  const [photo, matte] = await Promise.all([url, url.replace("yellow-profile-hd.avif","profile-metal.webp")].map(async path => {
    const image = new Image();
    image.src = path;
    await image.decode();
    return image;
  }));
  const surface = document.createElement("canvas");
  const w = surface.width = photo.naturalWidth;
  const h = surface.height = photo.naturalHeight;
  const ctx = surface.getContext("2d", {willReadFrequently:true});
  if (!ctx || matte.naturalWidth !== w || matte.naturalHeight !== h) throw new Error("Halo profile unavailable");
  ctx.drawImage(matte, 0, 0);
  const mask = ctx.getImageData(0, 0, w, h);
  ctx.drawImage(photo, 0, 0);
  const plate = ctx.getImageData(0, 0, w, h);
  applyMetalFinish(plate.data, mask.data, metal);
  ctx.putImageData(plate, 0, 0);
  return new Promise<Blob>((resolve, reject) => surface.toBlob(blob => {
    surface.width = surface.height = 0;
    if (blob) resolve(blob);
    else reject(new Error("Halo profile encoding failed"));
  }, "image/png"));
}

async function compose(src:string) {
  const [url,selection] = src.split("#paired-gallery/");
  const [colour,viewName] = selection.split("/");
  const metal = colours.findIndex(key => key===colour);
  if (metal > 0 && viewName === "profile" && url.endsWith("/yellow-profile-hd.avif")) {
    return finishHaloProfile(url, metal);
  }
  const configuration = pairedModelKey(url);
  const view = viewName as View;
  if (!configuration || metal<0 || !["front","profile","complete","worn"].includes(view)) {
    throw new Error("Unknown paired studio selection");
  }
  const key = configuration.split("/").slice(0,3).join("/");
  const kind:PairedKind = key.startsWith("ear/") ? "ear" : "bracelet";
  const worn = view==="worn";
  const [model,room,ear] = await Promise.all([
    loadPairedMounting(url, worn ? "wearable" : view==="complete" ? "full" : "macro"),
    loadImage("/images/orbit-studio.webp"),
    worn ? loadImage("/images/prong-studs/ear.webp") : Promise.resolve(null),
  ]);
  const shot = canvas(!worn && key.includes("/bezel/") ? bezelResolution : width);
  const edge=shot.width;
  const ctx = shot.getContext("2d");
  if (!ctx) throw new Error("Studio composition unavailable");
  const rig = studio(room,key.includes("/bezel/"));
  rig.engine.setModel(model);
  if (ear) {
    // Render only the head (no post or butterfly behind the lobe), then project
    // it in actual millimetres on the same 720 px ear as the approved photograph.
    const spanMm=22;
    rig.engine.draw(pairedBasis(0,0), metal, false, {scale:34/spanMm,x:0,y:0});
    ctx.drawImage(ear,0,0,width,width);
    const span=spanMm*10.9;
    ctx.imageSmoothingQuality="high";
    ctx.shadowColor="rgba(72,35,15,.32)";
    ctx.shadowBlur=2;
    ctx.shadowOffsetY=2;
    ctx.drawImage(rig.canvas,278-span/2,512-span/2,span,span);
  } else {
    const viewCamera = studioCamera(model,kind,key,view as Exclude<View,"worn">);
    rig.engine.draw(viewCamera.basis,metal,false,viewCamera.framing);
    const background=ctx.createLinearGradient(0,0,0,edge);
    background.addColorStop(0,"#f8f7f3"); background.addColorStop(1,"#f1f0ec");
    ctx.fillStyle=background;ctx.fillRect(0,0,edge,edge);
    ctx.drawImage(rig.canvas,0,0,edge,edge);
  }
  return new Promise<Blob>((resolve,reject) => shot.toBlob(blob =>
    blob ? resolve(blob) : reject(new Error("Studio image unavailable")), "image/webp", .94));
}

export function renderPairedGalleryPhoto(src: string) {
  const existing = photos.get(src);
  if (existing) return existing;
  const pending = compose(src).catch(error => {photos.delete(src); throw error;});
  photos.set(src,pending);
  if (photos.size>24) photos.delete(photos.keys().next().value!);
  return pending;
}
