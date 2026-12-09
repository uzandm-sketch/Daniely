import {existsSync, readdirSync, rmSync} from "node:fs";
import {join} from "node:path";
import {stonePhoto} from "../lib/stone-photos";
import {halfBandDiameters} from "../lib/half-band";
import {pairedProduct} from "../lib/paired-products";
import {finishedWorkshopModels, portraitCuts, solitaireCrownPath} from "../lib/solitaire-crowns";
import {ovalSolitaireGallery, ovalSolitaireModelDirectory} from "../lib/oval-solitaire";
import {roundSolitaireModelDirectory} from "../lib/round-solitaire";
import {ogiveStudioPhoto} from "../lib/ogive-studio-photos";
import {galleryPhoto, gallerySpinDirectory, productAngles, matchedSolitairePhotos} from "../lib/gallery";
import {usesRingStudio, products, publishedCategories, reservedIds, solitairePendantCut, golds, type Category} from "../lib/catalog";

const portraits: Partial<Record<Category,string[]>> = {
  eternity: ["eternity-collection.webp"],
  "u-half": ["u-half-collection.webp"],
  tennis: ["riviere-au-poignet.webp", "rivieres-calibres-poignet.webp"],
  necklace: ["collection-colliers-riviere.webp"],


};

// The fitted profiles are delivered from solitaire-studio. The earlier gallery
// photographs remain in source for rendering and material calibration.
function pruneReplacedSolitairePhotos(root:string) {
  for (const product of products.filter(p=>p.category==="plain")) {
    for (const base of ["images", "material-masks"]) {
      const directory=join(root,base,"gallery",product.id);
      if (!existsSync(directory)) continue;
      for (const name of readdirSync(directory,{recursive:true,encoding:"utf8"})) {
        const photo = `/images/gallery/${product.id}/${name}`;
        if (!name.startsWith("atelier-9434-v1/") && !photo.startsWith(ovalSolitaireGallery) && /(?:yellow|white|rose)-profile(?:-v2)?\.webp$/.test(name))
          rmSync(join(directory,name),{force:true});
      }
      // All four views of these solitaires now use the finished studio series.
      // The earlier CAD photographs are still available as source masters.
      if (portraitCuts.has(product.cut)) {
        for (const name of readdirSync(directory)) {
          if (/^cad-studio-v[0-9]+$/.test(name)) rmSync(join(directory,name),{recursive:true,force:true});
        }
      }
      if (matchedSolitairePhotos.has(product.id))
        rmSync(join(directory,"pear-angle-v1"),{recursive:true,force:true});
    }
  }
}

// The studio finish renderer needs atlas and contour files only for its legacy photo URLs.
function pruneLegacyStudioFiles(root:string) {
  const needed=new Set<string>();
  for(const product of products) for(const ct of [null,...product.ct])
    for(const [gold] of golds) for(const view of productAngles(product.id))
      for(const back of ["open","closed"] as const){
        const [raw,finish]=galleryPhoto(product.id,gold,view,ct,back).split("#finish/");
        if(!finish)continue;
        const [id,metal,angle,weight]=finish.split("/");
        const file=raw.split("?")[0];
        if(file===`/images/${id}.webp`||file===`/images/gallery/${id}/${metal}-${angle}.webp`)
          needed.add("finishes/"+id+".webp");
        if(stonePhoto(id,metal,angle,weight?Number(weight):null))needed.add("stone-contours/"+id+".json");
        needed.add("diamond-masks/"+id+".png");
      }
  const retiredSolitaireStudios=["asscher","cushion","emerald","heart","marquise","pear","princess","radiant"];
  const ids=retiredSolitaireStudios.map(cut=>cut+"-plain");
  const layers=[
    ...[...ids,"bague-liane","pendant-duo"].map(id=>"finishes/"+id+".webp"),
    ...ids.map(id=>"stone-contours/"+id+".json"),
    "diamond-masks/pear-plain.png",
  ];
  for(const layer of layers)if(!needed.has(layer))rmSync(join(root,"images",layer),{force:true});
  // Half-band calibres are drawn at their selected size. Bezel hand backgrounds
  // now live under bezel-pendants/en-main and stud calibration is bundled in JS.
  for(const mm of halfBandDiameters)
    rmSync(join(root,"images/demi-tour",Math.round(mm*10)+".webp"),{force:true});
  const cuts=["asscher","cushion","emerald","heart","marquise","oval","pear","princess","radiant","round"];
  for(const cut of [...cuts,"studio"])rmSync(join(root,"images/bezel-hand",cut+".webp"),{force:true});
  for(const cut of cuts)rmSync(join(root,"images/prong-studs",cut,"calibration.json"),{force:true});
}

// Only prune the deployment copy. The source photographs, contours and
// material masks remain alongside their numbered designs for a later release.
export function excludeReservedMedia() {
  const root = "dist/client";
  if (!existsSync(join(root, "images"))) return;
  pruneReplacedSolitairePhotos(root);
  pruneLegacyStudioFiles(root);
  // The delivered face and colour layers are generated from the WebP studio masters.
  const studs = join(root, "images/prong-studs");
  for (const cut of readdirSync(studs, {withFileTypes: true}).filter(entry => entry.isDirectory())) {
    const directory = join(studs, cut.name);
    for (const name of readdirSync(directory, {recursive: true, encoding: "utf8"})) {
      if (/(?:^|\/)(?:yellow|rose|white)-(?:profile|cutout|front)\.webp$/.test(name))
        rmSync(join(directory, name));
    }
    for (const ct of ["100", "150", "200", "250", "300"]) {
      for (const plate of ["face", "yellow-metal", "rose-metal", "yellow-profile", "rose-profile", "white-profile"]) {
        if (!existsSync(join(directory, ct, plate + ".avif")))
          throw new Error("Missing stud photograph: " + [cut.name, ct, plate].join("/"));
      }
    }
  }
  // All but the lead plates now use the 2225 meshes at the selected weight.
  const bezelDirs=["bezel-pendants","paired-jewellery/ear/bezel","paired-jewellery/bracelet/bezel"];
  for (const group of bezelDirs) {
    const dir=join(root,"images",group);
    for(const path of readdirSync(dir,{recursive:true,encoding:"utf8"}))
      if(!path.startsWith("en-main/") && path.endsWith(".webp") && !path.endsWith("-face.webp") && !path.endsWith("/front.webp"))
        rmSync(join(dir,path),{force:true});
  }
  // Keep the older stills only when a published solitaire actually displays them.
  for (const product of products.filter(p => p.category === "plain")) {
    const used = new Set<string>();
    for (const ct of [null, ...product.ct]) for (const [gold] of golds) {
      for (const angle of productAngles(product.id))
        used.add(galleryPhoto(product.id, gold, angle, ct).split(/[?#]/, 1)[0]);
    }
    const prune = (url: string) => {
      if (!used.has(url)) rmSync(join(root, url), {force: true});
    };
    prune(`/images/${product.id}.webp`);
    if (product.id === "round-plain") {
      // The original 9434 proofs preceded the studio series. Keep the CAD drawings
      // and any exposure still selected by the catalogue in the deployed copy.
      for (const ct of product.ct) {
        const directory = `/images/9434/${Math.round(ct * 100)}`;
        for (const name of readdirSync(join(root, directory))) {
          if (/^cad-rond-v2-(face|profile)\.webp$/.test(name)) rmSync(join(root, directory, name));
          if (/^(yellow|white|rose)-(front|profile|threequarter|worn)(-v2|-serti)?\.(webp|jpg)$/.test(name))
            prune(directory + "/" + name);
        }
      }
    }
    if (product.id === "oval-plain") {
      for (const ct of product.ct) for (const [gold] of golds) {
        prune(`/images/solitaire-studio/oval-plain/${Math.round(ct * 100)}/${gold}-front.webp`);
      }
    }
    const gallery = `/images/gallery/${product.id}`;
    if (!existsSync(join(root, gallery))) continue;
    for (const name of readdirSync(join(root, gallery))) {
      if (name.endsWith(".webp")) prune(`${gallery}/${name}`);
    }
    if (product.id === "emerald-plain") {
      for (const version of ["studio-matched-v1", "studio-hd-v1"]) {
        const directory = `${gallery}/${version}`;
        if (!existsSync(join(root, directory))) continue;
        for (const name of readdirSync(join(root, directory), {recursive:true, encoding:"utf8"}))
          if (name.endsWith(".webp")) prune(`${directory}/${name}`);
      }
    }
  }
  // The heart now uses the second studio crown in the 360° viewer.
  if (solitaireCrownPath("heart") !== "/images/solitaire-crowns-v2/heart.webp")
    rmSync(join(root, "images/solitaire-crowns-v2/heart.webp"), {force:true});
  // Replaced by the calibrated five-weight series. Keep the original red velvet photographs.
  for (const style of ["tight", "open"]) for (const [metal] of golds) {
    for (const view of ["front", "threequarter", "profile"]) {
      rmSync(join(root, "images/pendant-oval-halo", style, metal + "-" + view + ".webp"), {force:true});
    }
  }
  // Studio masks for these prefinished photographs are only used during authoring.
  rmSync(join(root, "material-masks/pendant-round-halo"), {recursive: true, force: true});
  rmSync(join(root, "models/round-solitaire-rounded"), {recursive:true, force:true});
  // The oval uses the finished mounting at each weight. The original CAD stays in public for authoring.
  rmSync(join(root, "models/solitaires-v1/oval/cao-9434"), {recursive:true, force:true});
  // The numbered round uses the rounded-claw studio plates. Keep the 1 ct
  // yellow front as the shared material reference and the original worn bases.
  const round = products.find(product => product.id === "round-plain");
  for (const ct of round?.ct ?? []) for (const [metal] of golds) {
    if (metal !== "yellow" || ct !== 1) {
      const plate = join("9434", String(Math.round(ct * 100)), "studio", metal + "-front");
      rmSync(join(root, "images", plate + ".webp"), {force:true});
      rmSync(join(root, "material-masks", plate + ".webp"), {force:true});
      rmSync(join(root, "images/diamond-studio", plate + ".png"), {force:true});
    }
    for (const view of ["profile","threequarter"]) {
      rmSync(join(root,"images/9434",String(Math.round(ct*100)),"studio",metal+"-"+view+".webp"),{force:true});
    }
  }
  // The linen-bust photographs remain in source as studio references.
  for (const product of products) {
    const cut = solitairePendantCut(product.id);
    if (!cut) continue;
    for (const ct of product.ct) for (const [metal] of golds) {
      const gallery = join(root, "images", "pendant-" + cut, String(Math.round(ct * 100)));
      rmSync(join(gallery, metal + "-worn-close.webp"), {force:true});
      rmSync(join(gallery, metal + "-detail-burgundy.webp"), {force:true});
    }
  }
  // These sources have been superseded at all five weights and in all three metals.
  // The four live angles are served from solitaire-studio and ring-studio-v1.
  const retiredStudioSeries = [
    "oval-plain/cad-v2", "oval-plain/cad-v3", "oval-plain/studio-v4", "oval-plain/face-calibree-v1",
    "marquise-plain/cad-studio-v1", "pear-plain/studio-claws-v1",
    "round-plain/face-calibree-v1", "round-plain/pear-angle-v1", "round-plain/griffes-rondes-v1",
  ];
  for (const directory of retiredStudioSeries) {
    for (const base of ["images", "material-masks"]) {
      rmSync(join(root, base, "gallery", directory), {recursive:true, force:true});
    }
  }
  // The new ring studio supplies all gallery, card and worn views for these IDs.
  // Their former plates and correction masks are no longer requested by the storefront.
  const replaced = products.filter(usesRingStudio);
  // Bezel pendants now have their own front, reverse and profile photography.
  const replacedStudios = products.filter(p => p.category === "bezelpendant" || p.category === "chainbracelet" || Boolean(pairedProduct(p.id))).map(p => p.id);
  for (const id of replacedStudios) {
    const product = pairedProduct(id);
    if (product?.style === "halo") {
      rmSync(join(root, "images/paired-jewellery", product.kind, "halo", product.cut, "100/profile.webp"), {force:true});
    }
  }
  rmSync(join(root, "images/bracelets-sur-chaine-portes.webp"), {force:true});
  rmSync(join(root, "images/collection-puces-martini.webp"), {force:true});
  // The paired bracelet gallery replaces the previous turntable sheets.
  // The collection banner still uses its original on-wrist photograph.
  for (const product of products.filter(p => pairedProduct(p.id)?.kind === "bracelet")) {
    const directory = join(root, "images/bracelets-forza-18", product.id);
    if (!existsSync(directory)) continue;
    for (const name of readdirSync(directory)) {
      if (product.id === "oval-chainbezel" && name === "worn-2225.webp") continue;
      rmSync(join(directory, name), {force: true});
    }
  }
  // The solitaire studs now use the calibrated images in images/prong-studs.
  replacedStudios.push("round-stud-martini");
  // The rivière gallery now uses finished, calibrated exposures in images/rivieres.
  const strands=products.filter(p=>p.category==="tennis" || p.necklace).map(p=>p.id);
  for (const id of [...reservedIds, ...replacedStudios, ...strands, ...replaced.map(p=>p.id)]) {
    for (const base of ["images", "material-masks"]) {
      rmSync(join(root,base,id+".webp"), {force:true});
      rmSync(join(root,base,"gallery",id), {recursive:true,force:true});
    }
    for (const path of ["finishes/"+id+".webp", "stone-contours/"+id+".json", "diamond-masks/"+id+".png"]) {
      rmSync(join(root,"images",path), {force:true});
    }
  }
  for (const id of [...reservedIds, ...replacedStudios]) {
    rmSync(join(root,"images/catalogue-front-v1",id+".webp"), {force:true});
    rmSync(join(root,"images/ring-studio-v1",id), {recursive:true,force:true});
  }
  // These hand views are now served by ring-studio-v1. Other angles in the
  // same directories still supply the product gallery and zoom.
  const formerHands = [
    ["asscher-plain", "studio-hand-v1"], ["emerald-plain", "studio-hd-v1"],
    ["pear-plain", "studio-claws-v1"], ["princess-plain", "atelier-9434-v1"],
  ];
  for (const [product, studio] of formerHands) {
    for (const weight of ["100", "150", "200", "300", "400"]) {
      for (const gold of ["yellow", "white", "rose"]) {
        rmSync(join(root, "images/gallery", product, studio, weight, gold+"-worn.webp"), {force:true});
      }
    }
  }
  for (const [category,files] of Object.entries(portraits)) {
    if (publishedCategories.includes(category as Category)) continue;
    for (const file of files) rmSync(join(root,"images",file), {force:true});
  }
}

// Finishing a trio can recreate its unused yellow reference. Keep the plates
// actually displayed by this solitaire.
export function pruneEmeraldStudioReferences() {
  const root = "dist/client";
  const product = products.find(p => p.id === "emerald-plain");
  if (!product) return;
  const gallery = "/images/gallery/" + product.id;
  const photos = new Set<string>();
  let usesGalleryMasks = false;
  for (const [metal] of golds) {
    for (const ct of [null, ...product.ct]) for (const angle of productAngles(product.id)) {
      const url = galleryPhoto(product.id, metal, angle, ct);
      photos.add(url.split(/[?#]/, 1)[0]);
      if (url.startsWith(gallery + "/") && url.includes("#finish/")) usesGalleryMasks = true;
    }
  }
  for (const series of ["face-7x5", "studio-hd-v1", "9434-2ct-stl"]) {
    const directory = gallery + "/" + series;
    const path = join(root, directory);
    if (!existsSync(path)) continue;
    for (const name of readdirSync(path, {recursive:true, encoding:"utf8"})) {
      if (name.endsWith(".webp") && !photos.has(directory + "/" + name))
        rmSync(join(path, name));
    }
  }
  if (!usesGalleryMasks) {
    for (const base of ["material-masks", "images/diamond-studio"])
      rmSync(join(root, base, "gallery", product.id), {recursive:true, force:true});
  }
}

// Each finished 9434 replaces its own older mesh, tip overlay and studio plates.
// Collection settings and the personal creator use separate shared mountings.
export function pruneEarlierWorkshopAssets(root = "dist/client") {
  for (const [cut, formerModels] of [["round", roundSolitaireModelDirectory], ["oval", ovalSolitaireModelDirectory], ["pear", null], ["marquise", null]] as const) {
    const id = cut + "-plain";
    for (const ct of [1, 1.5, 2, 3, 4]) {
      const weight = Math.round(ct * 100);
      const model = gallerySpinDirectory(id, ct);
      const workshop = `${finishedWorkshopModels}/${cut}/`;
      if (formerModels && model?.startsWith(workshop) && existsSync(join(root, model))) {
        const earlier = workshop + weight + ".bin";
        if (earlier !== model) rmSync(join(root, earlier), {force:true});
        rmSync(join(root, formerModels, weight + ".bin"), {force:true});
        rmSync(join(root, "models/solitaire-ogive-v1", cut, weight + ".ogv"), {force:true});
      }
      if (cut === "pear") for (const [metal] of golds) {
        const worn = galleryPhoto(id, metal, "worn", ct).split(/[?#]/, 1)[0];
        if (worn.startsWith("/images/solitaire-ogive-v1/workshop-shafts-v1/pear/") && existsSync(join(root,worn))) {
          rmSync(join(root,"images/ring-studio-v1",id,String(weight),metal+"-worn.webp"), {force:true});
        }
      }
      for (const [metal] of golds) for (const angle of ["front", "profile", "threequarter"] as const) {
        const current = galleryPhoto(id, metal, angle, ct).split(/[?#]/, 1)[0];
        if (current.includes("/polished-v/") && existsSync(join(root, current))) {
          rmSync(join(root, current.replace("/polished-v/", "/")), {force:true});
        }
        const former = ogiveStudioPhoto(id, metal, angle, ct)?.split(/[?#]/, 1)[0];
        if (former && current !== former && existsSync(join(root, current))) rmSync(join(root, former), {force:true});
      }
    }
  }
}

// Authoring exposures still supply the studio renderers. Once a solitaire's
// gallery uses the ogive series, retire its superseded studio photographs.
export function pruneSupersededSolitaireStills(root = "dist/client") {
  pruneEarlierWorkshopAssets(root);
  for (const product of products.filter(product => product.category === "plain")) {
    const selected = new Set<string>();
    for (const ct of [null, ...product.ct]) for (const [metal] of golds)
      for (const view of productAngles(product.id))
        selected.add(galleryPhoto(product.id, metal, view, ct).split(/[?#]/, 1)[0]);
    if (![...selected].some(path => path.startsWith("/images/solitaire-ogive-v1/"))) continue;
    for (const series of ["gallery", "solitaire-studio", "ring-studio-v1"]) {
      const folder = "/images/" + series + "/" + product.id;
      const directory = join(root, folder);
      if (!existsSync(directory)) continue;
      for (const name of readdirSync(directory, {recursive:true, encoding:"utf8"})) {
        const studioView = /(?:^|\/)(yellow|white|rose)-(front|profile|threequarter)(?:-v2)?\.webp$/.test(name);
        const handReference = series === "ring-studio-v1" && /(?:^|\/)(yellow|white|rose)-worn\.webp$/.test(name);
        if (!studioView && !handReference) continue;
        if (!selected.has(folder + "/" + name)) rmSync(join(directory, name));
      }
    }
    for (const cover of [
      "/images/solitaire-yellow-emerald-v1/" + product.cut + ".webp",
      "/images/catalogue-front-v1/" + product.id + ".webp",
    ]) if (!selected.has(cover)) rmSync(join(root, cover), {force:true});
  }
}

// Both runtime masks are addressed through the source photograph's relative path.
// Keep authors' masks in public, and omit masks whose base plate is absent from delivery.
export function pruneOrphanPhotoMasks(root = "dist/client") {
  for (const [folder, suffix] of [["material-masks", ".webp"], ["images/diamond-studio", ".png"]]) {
    const dir = join(root, folder);
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir, {recursive: true, encoding: "utf8"})) {
      if (!file.endsWith(suffix)) continue;
      const plate = file.slice(0, -suffix.length) + ".webp";
      if (!existsSync(join(root, "images", plate))) rmSync(join(dir, file));
    }
  }
}
