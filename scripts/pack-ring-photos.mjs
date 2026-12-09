// Finish the delivery copies from the studio masters so cards, galleries and the
// download opened by the zoom viewer all show the same gold on first paint.
import {readdir, rm, writeFile} from "node:fs/promises";
import {basename, dirname, join} from "node:path";
import {availableParallelism} from "node:os";
import sharp from "sharp";
import {roundSolitaireGallery} from "../lib/round-solitaire.ts";
import {ovalSolitaireGallery} from "../lib/oval-solitaire.ts";
import {ringPhotoCache} from "./ring-photo-cache.mjs";
import {applyMetalFinish} from "../lib/material-finish.ts";
import {photoEngraving,applyPhotoEngraving} from "./engrave-ring-plates.mjs";
import {products,isRing,originalCarat} from "../lib/catalog.ts";
import {usesWorkshopPave,usesHiddenClaws} from "../lib/workshop-pave.ts";

const destination = "dist/client";
const metals = ["yellow", "white", "rose"];
const master = "/images/gallery/emerald-plain/face-7x5/yellow-front.webp";
const catalogue = "/images/catalogue-front-v1";
const cards = (await readdir(join(destination, catalogue))).filter(name => name.endsWith(".webp"));
globalThis.__DANIELY_CATALOGUE_FRONTS__ = cards.map(name => basename(name, ".webp"));
const {galleryPhoto, productAngles} = await import("../lib/gallery.ts");
const groups = new Set();
const ringPlates = new Map();
const singles = new Set(cards.map(name => catalogue + "/" + name));
const displayPhotos = new Set();

function register(url, ring) {
  if (url.startsWith("/images/profiles-studio/") || url.startsWith("/images/bague-liane/")) return;
  // The trilogy renderer applies the selected gold before compositing the studio and hand photographs.
  if (url.startsWith("/images/trilogies/") || url.startsWith("/images/rivieres/") || url.startsWith("/images/tennis-emerald-round/")) return;
  if (url.startsWith("/models/paired-settings/") || url.startsWith("/images/paired-jewellery/")) return;
  // The demi-tour comparison uses SVG diagrams, not metal-graded photographs.
  if (url.startsWith("/images/demi-tour/")) return;
  if (url.startsWith("/images/bracelets-forza-18/") || url.startsWith("/images/prong-studs/")) return;
  // Lossless 1 ct covers graded on the metal alone are delivered verbatim.
  if (url.startsWith("/images/solitaire-yellow-emerald-v1/") || url.startsWith("/images/solitaire-ogive-v1/")) return;
  if (url.includes("#round-worn/") || url.startsWith(roundSolitaireGallery) || url.startsWith(ovalSolitaireGallery)) return;
  if (url.startsWith("/images/gallery/round-plain/porte-calibre-v1/")) return;
  // Each bezel pendant photograph already has its approved metal finish.
  if (url.startsWith("/images/bezel-pendants/")) return;
  // The approved halo pendant photographs already include the selected metal finish.
  if (url.startsWith("/images/pendant-fancy-halo/") || url.startsWith("/images/pendant-round-halo/") || url.startsWith("/images/pendant-oval-halo/")) return;
  if (/^\/images\/gallery\/(emerald|oval|round)-plain\/face-calibree-v1\//.test(url)) return; // These calibrated photographs are ready for display.
  if (url.includes("#finish/")) return; // Graded from its prepared mask in StudioImage.
  const file = url.split(/[?#]/)[0];
  // The pear covers already carry the finish of the round studio reference.
  if (file.startsWith("/images/solitaire-studio/pear-plain/") && file.endsWith("-front.webp")) return;
  if (file.startsWith(catalogue + "/") || file.startsWith("/images/engraving-detail/")) return;
  // The simple pendants are graded directly from their matching presentation mesh.
  if (/^\/images\/pendant-[^/]+\/\d+\/(yellow|white|rose)-(front|threequarter|profile|worn-burgundy)\.webp$/.test(file)) return;
  const name = basename(file);
  if (!/^(?:yellow|white|rose)-/.test(name)) throw new Error("No registered studio exposure for " + file);
  const group=join(dirname(file),name.replace(/^(?:yellow|white|rose)-/,"yellow-"));
  groups.add(group);
  if(ring) ringPlates.set(group,ring);
}
for (const p of products) {
  for (const ct of [null, ...p.ct]) for (const angle of productAngles(p.id)) {
    const ring=isRing(p) && (angle==="profile" || angle==="threequarter") ? {product:p,angle,carat:ct??originalCarat(p)??1} : null;
    for (const metal of metals) {
      const url = galleryPhoto(p.id, metal, angle, ct);
      displayPhotos.add(url.split(/[?#]/, 1)[0]);
      register(url, ring);
    }
  }
}
const ringDirectory = "/images/ring-studio-v1";
for (const file of displayPhotos) {
  if (file.startsWith(ringDirectory + "/")) register(file);
}

function opacity(value, low, span) {
  return Math.min(1, Math.max(0, (value - low) / span));
}
async function read(file) {
  return sharp(join("public", file)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
}
async function deliver(file, pixels, info, metalMask, metal,engraving=[]) {
  if (file === master) return;
  const data = new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, pixels.byteLength);
  applyMetalFinish(data, metalMask, metal);
  applyPhotoEngraving(data,metalMask,engraving);
  const ring = file.startsWith(ringDirectory + "/");
  const profile = /-hiddenhalo(?:pave)?\/\d+\/\w+-profile\.webp$/.test(file);
  const worn = file.endsWith("-worn.webp") && info.width === 1000;
  // Preserve full-resolution bead edges and chain links within the catalogue media budget.
  const quality = profile ? 80 : ring ? (worn ? 77 : 73) : 81;
  // Compress the textured paper on the pavé face-up series at full resolution.
  const paveFront = ring && /-pave\/\d+\/\w+-front\.webp$/.test(file);
  const encoded = await sharp(data, {raw:info}).removeAlpha()
    .webp({quality:paveFront ? 63 : quality, effort:paveFront ? 6 : 4, smartSubsample:true}).toBuffer();
  await writeFile(join(destination,file), encoded);
}
async function finishTrio(yellowFile) {
  // The workshop shoulder photographs already include the final polish and engraving.
  const workshop=/^\/images\/ring-studio-v1\/([^/]+)\/\d+\/yellow-(front|profile|threequarter|worn)\.webp$/.exec(yellowFile);
  if(workshop && (usesWorkshopPave(workshop[1]) || usesHiddenClaws(workshop[1]))) return;
  const files = metals.map(metal => join(dirname(yellowFile),basename(yellowFile).replace(/^yellow-/,metal + "-")));
  const plates = await Promise.all(files.map(read));
  const {info, data:yellow} = plates[0], white = plates[1].data;
  if (plates.some(p => p.info.width !== info.width || p.info.height !== info.height))
    throw new Error("Unregistered studio variants: " + yellowFile);
  const mask = new Uint8ClampedArray(yellow.length);
  for (let i=0; i<yellow.length; i+=4) {
    const warm = yellow[i] - yellow[i+2];
    const difference = warm - (white[i] - white[i+2]);
    mask[i] = 255 * opacity(difference,7,17) * opacity(warm,7,20);
  }
  const ring=ringPlates.get(yellowFile);
  const engraving=ring ? photoEngraving(ring.product,ring.angle,ring.carat,info.width) : [];
  for (const [index, plate] of plates.entries()) await deliver(files[index],plate.data,info,mask,index,engraving);
}
async function finishCard(file) {
  if(usesWorkshopPave(basename(file,".webp")) || usesHiddenClaws(basename(file,".webp"))) return;
  // Both 1 ct covers carry their approved studio finish.
  if (file === catalogue + "/round-plain.webp" || file === catalogue + "/oval-plain.webp") return;
  // The standalone yellow cover has a different light rig and stone framing.
  // Isolate the warm metal on its ivory paper, using its own exposure.
  const {data,info}=await read(file), mask=new Uint8ClampedArray(data.length);
  for (let i=0; i<data.length; i+=4) {
    const r=data[i],g=data[i+1],b=data[i+2];
    mask[i]=255 * opacity(g-b,14,15) * opacity(r-b,22,22);
  }
  await deliver(file,data,info,mask,0);
}
sharp.cache(false);
sharp.concurrency(1);
const capture = process.argv.includes("--capture-cache");
const cached = await ringPhotoCache(groups, ringPlates, displayPhotos, capture);
if (capture) {
  console.log("Saved finished studio exposures from the last full build.");
  process.exit(0);
}
console.log("Restored " + cached.size + " finished studio sets.");
const jobs = [...groups].filter(file => !cached.has(file)).map(file=>()=>finishTrio(file))
  .concat([...singles].map(file=>()=>finishCard(file)));
let next=0;
async function work() {
  while(next<jobs.length) await jobs[next++]();
}
await Promise.all(Array.from({length:Math.min(5,availableParallelism())},work));
console.log("Applied the approved gold finishes to " + groups.size + " studio sets and " + singles.size + " catalogue covers.");
const {pruneEmeraldStudioReferences, pruneSupersededSolitaireStills, pruneOrphanPhotoMasks} = await import("./published-media.ts");
// Gallery URLs own these three sets of stills. Drop covers superseded by a
// catalogue plate or by a calibrated 1 ct photograph after finishing the trios.
for (const folder of [catalogue, ringDirectory, "/images/solitaire-studio"]) {
  for (const name of await readdir(join(destination,folder), {recursive:true})) {
    const file = join(folder,name);
    if (name.endsWith(".webp") && !displayPhotos.has(file)) await rm(join(destination,file));
  }
}
await rm(join(destination, "images/hidden-halo-detail.webp"), {force:true});
// The finished pavé photographs already contain the workshop shoulders.
await rm(join(destination, "images/reference-pave-worn-v1"), {recursive:true, force:true});
// The calibrated hand photograph replaces this studio master in the round gallery.
const oldWorn = "/images/9434/100/studio/yellow-worn.webp";
if (!displayPhotos.has(oldWorn)) await rm(join(destination, oldWorn), {force:true});
pruneEmeraldStudioReferences();
pruneSupersededSolitaireStills();
pruneOrphanPhotoMasks();
