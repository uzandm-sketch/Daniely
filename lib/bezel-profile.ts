import {bezelDepthMm, bezelModelUrl} from "./bezel-settings";
import {loadCrownImage} from "./ring-studio/crown";
import {drawBezelStudio} from "./bezel-studio";
import {studioPolish} from "./orbit/studio-polish";
import {solitaireGoldPalette} from "./material-finish";
import {cameraBasis, setCrownPhoto, readMounting, type Mounting} from "./orbit/model";
import {expandCatalogueMesh} from "./orbit/catalogue-transfer";
import {createSoftware} from "./orbit/software";

type Metal = "yellow" | "white" | "rose";
type Back = "open" | "closed";
const colours: Metal[] = ["yellow", "white", "rose"];
// Orthographic side view: the culet points left and the table faces right.
const basis = cameraBasis(-Math.PI / 2, 0);
const models = new Map<string, Promise<Mounting>>();
let studio: Promise<HTMLImageElement> | undefined;

function studioLighting() {
  if (!studio) studio = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => { studio = undefined; reject(new Error("Studio lighting unavailable")); };
    image.src = "/images/orbit-studio.webp";
  });
  return studio;
}

function loadModel(url: string) {
  const existing = models.get(url);
  if (existing) return existing;
  const result = fetch(url).then(async response => {
    if (!response.ok) throw new Error("Bezel mounting unavailable");
    const model = readMounting(await expandCatalogueMesh(await response.arrayBuffer(), url));
    const photo = await loadCrownImage("/images/prong-studs/"+url.split("/")[3]+"/crown.webp?v=panier-4");
    if(photo)setCrownPhoto(model,photo,model.diamond.length/6,"xz");
    return model;
  });
  if (models.size >= 3) models.delete(models.keys().next().value!);
  models.set(url, result);
  result.catch(() => { if (models.get(url) === result) models.delete(url); });
  return result;
}

function profileLayout(model: Mounting, weight: number) {
  let table = -Infinity, low = Infinity, high = -Infinity;
  for (let i = 0; i < model.diamond.length; i += 6) {
    table = Math.max(table, -model.diamond[i + 1]);
    const z = model.diamond[i + 2] - 3.3;
    low = Math.min(low, z);
    high = Math.max(high, z);
  }
  let rear = Infinity, base = low;
  for (let i = 0; i < model.metal.length; i += 6) {
    rear = Math.min(rear, -model.metal[i + 1]);
    base = Math.min(base, model.metal[i + 2] - 3.3);
  }
  const scale = Math.min(2.45, 20 / ((high - low) * Math.cbrt(400 / weight)));
  const view = {scale, x: -scale * (table + rear) / 68, y: -.055 + scale * (high + base) / 68};
  return {view, rear, base};
}

export function drawBezelProfile(context: CanvasRenderingContext2D,
  room: HTMLImageElement | Pick<ImageData, "width" | "height" | "data">,
  model: Mounting, weight: number, metal: Metal, depthMm: number) {
  const {view, rear, base} = profileLayout(model, weight);
  const renderer = createSoftware(context, room, solitaireGoldPalette, undefined, studioPolish, undefined, "bezel");
  try {
    renderer.setModel(model);
    renderer.draw(basis, colours.indexOf(metal), false, view);
  } finally {
    renderer.dispose();
  }
  const size = context.canvas.width;
  const pixelsPerUnit = size * view.scale / 34;
  const left = size * (.5 + view.x) + rear * pixelsPerUnit;
  // The presentation mesh encodes each workshop millimetre in 1.42 view units.
  const right = left + depthMm * 1.42 * pixelsPerUnit;
  const y = size * (.5 + view.y + .035) - base * pixelsPerUnit;
  context.save();
  context.strokeStyle = context.fillStyle = "#352f2b";
  context.lineWidth = size * .002;
  context.beginPath();
  context.moveTo(left, y); context.lineTo(right, y);
  for (const x of [left, right]) {
    context.moveTo(x, y - size * .01); context.lineTo(x, y + size * .01);
  }
  context.stroke();
  context.font = `${size * .035}px sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "top";
  context.fillText(depthMm.toLocaleString("fr", {maximumFractionDigits: 2}) + " mm", (left + right) / 2, y + size * .012);
  context.restore();
}

export async function renderBezelProfile(cut: string, weight: number, back: Back, metal: Metal): Promise<Blob> {
  const path = bezelModelUrl(cut, weight, back);
  const depth = bezelDepthMm(cut, weight);
  if (depth === undefined) throw new Error("Missing bezel depth");
  const [model, room] = await Promise.all([loadModel(path), studioLighting()]);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1680;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Bezel profile canvas unavailable");
  drawBezelProfile(context, room, model, weight, metal, depth);
  context.globalCompositeOperation = "destination-over";
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    canvas.width = canvas.height = 0;
    if (blob) resolve(blob);
    else reject(new Error("Bezel profile encoding unavailable"));
  }, "image/webp", .94));
}

export async function bezelSurface(cut:string,weight:number,back:Back,metal:Metal,view:"motif"|"front"|"back"){
  const [model, room]=await Promise.all([loadModel(bezelModelUrl(cut,weight,back)),studioLighting()]);
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=view==="motif"?600:960;
  const ctx=canvas.getContext("2d")!;
  const layout=drawBezelStudio(ctx,room,model,cut,colours.indexOf(metal),view);
  return {canvas,ctx,...layout};
}
export async function renderBezelPlate(cut:string,weight:number,back:Back,metal:Metal,view:"front"|"back"):Promise<Blob>{
  const {canvas,ctx}=await bezelSurface(cut,weight,back,metal,view);
  ctx.globalCompositeOperation="destination-over";ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Studio unavailable")),"image/webp",.95));
}
