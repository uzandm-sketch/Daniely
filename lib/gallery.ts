import {usesWorkshopPave,usesHiddenClaws} from "./workshop-pave";
import {finishedClawPhoto} from "./finished-claw-series";
import {ringOgivePhotoSource} from "./ring-ogive-photo";
import {hasFittedBasket} from "./solitaire-basket";
import {solitaireHandSource} from "./solitaire-hand";
import {ogiveStudioPhoto} from "./ogive-studio-photos";
import {usesPolishedOval, workshopShaftStudioPhoto} from "./workshop-shaft-gallery";
import {fancyHalfCut, fancyHalfPhoto} from "./fancy-half";
import {floralRing} from "./floral-ring";
import {riviereKey,riviereModel} from "./riviere";
import {tennisEmeraldRoundId,tennisLinksUrl} from "./tennis-emerald-round";
import {emeraldTrilogyId, trilogyCode, trilogyDesign} from "./emerald-trilogy";
import {halfBandId,halfBandImage,halfBandMetalAllowed} from "./half-band";
import {pairedSpinDirectory} from "./paired-settings";
import profilePlates from "./profile-plates.json";
import {pairedProduct} from "./paired-products";
import {pairedPhotoSource} from "./paired-gallery-photo";
import {bezelModelUrl} from "./bezel-settings";
import {fancyHaloAsset, fancyHaloPendant, fancyHaloPhotoRevision} from "./fancy-halo-pendants";
import {ovalHaloPendant, roundHaloWeights, roundHaloMeshUrl, roundHaloPendant} from "./round-halo-pendants";
import {duoPendantId, isSolitaireStud, bezelPendantCut, type PendantBack, solitairePendantCut, cuts, isRing, l, usesRingStudio, originalCarat, products, type Lang} from "./catalog";
import {solitaireMeasurement} from "./solitaire-cad";
import {stonePhoto} from "./stone-photos";
import {roundSolitaireId, roundSolitaireGallery, roundPhotoRevision, roundWornSource} from "./round-solitaire";

import {finishedWorkshopModels, mountingDirectory, portraitCuts} from "./solitaire-crowns";
import {ovalSolitaireGallery, ovalSolitaireId} from "./oval-solitaire";
import engravingDetails from "./engraving-details.json";

export const galleryAngles = ["front", "profile", "threequarter", "worn"] as const;
const pendantAngles = ["front", "threequarter", "profile", "worn"] as const;
const ringAngles = [...galleryAngles, "engraving"] as const;
const ringDetails: Readonly<Record<string, Readonly<Record<number, string>>>> = engravingDetails;
export type GalleryAngle = (typeof ringAngles)[number] | (typeof pendantAngles)[number] | "back";
export function productAngles(id:string): readonly GalleryAngle[] {
  if (id === tennisEmeraldRoundId || fancyHalfCut(id)) return ["front","profile","worn"];
  const matched = pairedProduct(id);
  if (matched?.kind === "bracelet") return ["front", "profile", "threequarter"];
  if (matched || isSolitaireStud(id)) return ["front", "profile", "worn"];
  const bezel = bezelPendantCut(id);
  if (bezel) return ["front", "back", "profile", "worn"];
  const oval = ovalHaloPendant(id);
  if (oval || fancyHaloPendant(id) || roundHaloPendant(id)) return ["front", "threequarter", "profile", "worn"];
  if (ringDetails[id]) return ringAngles;
  return solitairePendantCut(id) ? pendantAngles : galleryAngles;
}
export function catalogueAngle(id: string, worn: boolean): GalleryAngle {
  if (!worn) return "front";
  if (pairedProduct(id)?.kind === "bracelet") return "threequarter";
  return productAngles(id).includes("worn") ? "worn" : "front";
}
export const photoRevisions: Readonly<Record<string, string>> = {"pear-plain": "?v=9434-tip-1"};
const photographedRings = new Set(products.filter(isRing).map(product => product.id));

export function handPhotoUrl(src: string, id: string, angle: string) {
  if (angle !== "worn" || !photographedRings.has(id)) return src;
  const [file, selection] = src.split("#");
  return file + (file.includes("?") ? "&" : "?") + "fit=hand-1" + (selection ? "#" + selection : "");
}

declare const __DANIELY_SPIN_INDEX__: Record<string, Record<string, string>>;

declare const __DANIELY_CATALOGUE_FRONTS__: string[];
const catalogueFronts = new Set(typeof __DANIELY_CATALOGUE_FRONTS__ === "undefined" ? [] : __DANIELY_CATALOGUE_FRONTS__);

const collectionRings = new Map(products.filter(usesRingStudio).map(p=>[p.id,p]));
export const isCollectionRing = (id:string) => collectionRings.has(id);

const chainBraceletIds = new Set(products.filter(p => p.category === "chainbracelet").map(p => p.id));
const braceletStudio = (id: string) => "/images/bracelets-forza-18/" + (id === "round-chainprong" ? "round-chainprong-pendentif" : id);

const pendantFinishRevision = "?v=panier-rentre-1";

const rivieres = new Map(products.filter(p=>p.category==="tennis" || p.category==="necklace").map(p=>[p.id,p]));

export function solitaireSpinSource(cut: string, ct: number, index?: typeof __DANIELY_SPIN_INDEX__) {
  const code = String(Math.round(ct * 100));
  if (usesPolishedOval(cut + "-plain", ct)) return `${finishedWorkshopModels}/oval/polished-v/${code}.bin`;
  if (cut === "round" || cut === "oval" || cut === "pear" || cut === "marquise") return `${finishedWorkshopModels}/${cut}/${code}.bin`;
  if (cut === "heart") return mountingDirectory("heart", "heart-plain", ct) + "/" + code + ".bin";
  return (index ?? __DANIELY_SPIN_INDEX__)[cut + "-plain"]?.[code] ?? null;
}

export function gallerySpinDirectory(id: string, ct: number | null, back: PendantBack = "open", size = "17") {
  if (id.endsWith("-pave") && usesWorkshopPave(id)) {
    const source = solitaireSpinSource(id.split("-")[0], ct ?? 1);
    return source ? source + "#setting=" + id : null;
  }
  if (solitaireIds.has(id)) return solitaireSpinSource(id.slice(0, -6), ct ?? 1);
  if (id === floralRing.id) return floralRing.model+"?v=ogive-1";
  if (id === duoPendantId) return "/models/pendant-duo/375.bin";
  if (id === tennisEmeraldRoundId) return tennisLinksUrl + "#size=" + size;
  const strand=rivieres.get(id);
  if (strand) {
    const length = strand.size.includes(size) ? size : strand.necklace ? "42" : "17";
    return riviereModel(riviereKey(strand))+"#id="+id+"&length="+length+"&ct="+(ct??originalCarat(strand)??0);
  }
  if (trilogyDesign(id)) return `/models/trilogies/${id}/${trilogyCode(ct)}.bin?v=ogive-1`;
  if (id === emeraldTrilogyId) return `/models/emerald-trilogy/${trilogyCode(ct)}.bin?v=ogive-1`;
  if (pairedProduct(id)) return pairedSpinDirectory(id,ct);
  if (isSolitaireStud(id)) {
    const cut = id.split("-")[0];
    const revision = "?v=panier-4";
    return `/models/prong-studs/${cut}/${Math.round((ct ?? 1)*100)}.bin${revision}`;
  }
  if(id.endsWith("-chainprong"))return "/models/paired-settings/bracelet/prong/"+id.split("-")[0]+"/100.bin";
  if (chainBraceletIds.has(id)) return braceletStudio(id);
  const bezel = bezelPendantCut(id);
  if (bezel) return bezelModelUrl(bezel, Math.round((ct ?? 1) * 100), back);
  const fancy = fancyHaloPendant(id);
  if (fancy) return "/models/" + fancyHaloAsset(fancy, ct) + ".bin";
  const oval = ovalHaloPendant(id);
  if (oval) return roundHaloWeights.includes(ct ?? 1)
    ? `/models/pendant-oval-halo/${oval.style}/${Math.round((ct ?? 1) * 100)}.bin?v=ovale-grains-rond-249-2` : null;
  const halo = roundHaloPendant(id);
  if (halo) return roundHaloMeshUrl(halo.asset);
  const pendant = solitairePendantCut(id);
  if (pendant) return "/models/pendant-" + pendant + "/" + Math.round((ct ?? 1) * 100) + ".bin" + (pendant === "marquise" ? "" : pendantFinishRevision);
  const ring = collectionRings.get(id);
  const carat = ct ?? (ring ? originalCarat(ring) : null);
  const weight = carat === null ? "model" : String(Math.round(carat * 100));
  if(ring) {
    const mesh = __DANIELY_SPIN_INDEX__[ring.cut+"-plain"]?.[weight];
    if(mesh) return mesh+"#setting="+id;
  }
  return __DANIELY_SPIN_INDEX__[id]?.[weight] ?? null;
}

const workshopProfileWeights = [1, 1.5, 2, 3, 4];
const solitaireIds = new Set(cuts.map(([cut]) => cut + "-plain"));

export function workshopProfileWeight(id: string, angle: GalleryAngle, ct: number | null) {
  if (angle !== "profile" || id !== "emerald-plain") return null;
  return ct !== null && workshopProfileWeights.includes(ct) ? ct : 1;
}

export function estimatedGalleryLabel(id: string, ct: number | null, lang: Lang) {
  if (id === "cushion-plain") {
    return l(lang, "Chaton adapté du modèle Princesse · dimensions indicatives", "בית אבן לפי דגם הפרינסס · מידות משוערות", "Setting adapted from the Princess model · approximate dimensions");
  }
  if (id === "radiant-plain" && ct === 1.5) {
    return l(lang, "Monture estimée d’après le CAD 2 ct", "בית האבן משוער לפי מודל 2 קראט", "Mounting estimated from the 2 ct CAD");
  }
  if (!["emerald-plain", "princess-plain", ...newStudioSolitaireIds].includes(id) || ct !== 4) return null;
  return l(lang, "Proportions estimées d’après le 3 ct", "פרופורציות משוערות לפי דגם 3 קראט", "Proportions estimated from the 3 ct model");
}

const newStudioSolitaireIds = ["asscher-plain", "radiant-plain", "heart-plain", "cushion-plain"];

export function solitaireStudioWeight(id: string, ct: number | null) {
  if (id === "marquise-plain" || newStudioSolitaireIds.includes(id)) {
    const weight = ct ?? 1;
    return workshopProfileWeights.includes(weight) ? weight : null;
  }
  return princessRenderWeight(id, ct);
}

function princessRenderWeight(id: string, ct: number | null) {
  if (id !== "princess-plain") return null;
  const weight = ct ?? 1;
  if (solitaireMeasurement(id, weight)) return weight;
  return weight === 4 ? 4 : null;
}

const polishRevision = "?v=assise-poli-2";
export const matchedSolitairePhotos = new Set(["oval-plain", "pear-plain", "marquise-plain", ...Array.from(portraitCuts, cut => cut + "-plain")]);
export const studioHandSolitaires = new Set([...matchedSolitairePhotos, "emerald-plain"]);

export function galleryPhoto(id: string, gold: string, angle: GalleryAngle = leadAngle(id), ct: number | null = null, back: PendantBack = "open"): string {
  if ((usesWorkshopPave(id) || usesHiddenClaws(id)) && galleryAngles.some(view => view === angle)) {
    const source = galleryPlate(id, gold, angle, ct) + "&atelier=griffes-pavage-150"
      + (usesHiddenClaws(id) ? "&galbe=pont-1" : "");
    return angle === "profile" || angle === "threequarter" ? source + "&gravure=2" : source;
  }
  const workshop = workshopShaftStudioPhoto(id, gold, angle, ct);
  if (workshop) return angle === "worn" ? solitaireHandSource(workshop, id, gold, ct) : finishedClawPhoto(workshop, id.slice(0, -6));
  const ogive = ogiveStudioPhoto(id, gold, angle, ct);
  if (ogive) return finishedClawPhoto(ogive, id.slice(0, -6));
  if (id === ovalSolitaireId && angle === "worn") {
    const weight = Math.round((ct ?? 1) * 100);
    const revision = hasFittedBasket("oval", weight) ? "profil-chaton-1" : "ogive-5804";
    return solitaireHandSource(`${ovalSolitaireGallery}${weight}/${gold}-worn.webp?v=${revision}`, id, gold, ct);
  }
  if (id === ovalSolitaireId && angle !== "engraving" && angle !== "back") {
    return `${ovalSolitaireGallery}${Math.round((ct ?? 1) * 100)}/${gold}-${angle}.webp`;
  }
  if (id === roundSolitaireId && angle !== "engraving" && angle !== "back") {
    const weight = Math.round((ct ?? 1) * 100);
    if (angle === "worn") return roundWornSource(weight, gold);
    return `${roundSolitaireGallery}${weight}/${gold}-${angle}.webp${roundPhotoRevision}`;
  }
  if (id === floralRing.id) return `/images/${id}/${gold}-${angle}.webp?v=ogive-1`;
  if (id === duoPendantId || id === tennisEmeraldRoundId) return `/images/${id}/${gold}-${angle}.webp`;
  const strand=rivieres.get(id);
  if (strand) {
    const largeCentre = strand.necklace?.style==="graduated" && strand.necklace.centreCt>2;
    return `/images/rivieres/${id}/${gold}-${angle}.${largeCentre?"webp":"avif"}`;
  }
  if (trilogyDesign(id)) return `/images/trilogies/${id}/${trilogyCode(ct)}/${gold}-${angle}.webp?v=ogive-1`;
  if (id === emeraldTrilogyId) return `/images/emerald-trilogy/${trilogyCode(ct)}/${gold}-${angle}.webp?v=ogive-1`;
  const bandCut = fancyHalfCut(id);
  if(bandCut)return fancyHalfPhoto(bandCut,halfBandMetalAllowed(gold)?gold:"yellow",angle==="worn"||angle==="profile"?angle:"front");
  if(id===halfBandId)return halfBandImage(halfBandMetalAllowed(gold)?gold:"yellow");
  const dedicated = angle==="profile" && pairedPhotoSource(id,gold,angle,ct);
  if(dedicated && dedicated.includes("/yellow-profile-hd.avif")) return dedicated;
  if((angle==="profile" && !id.endsWith("-chainbezel")) || (id.endsWith("-chainprong") && (angle==="front" || angle==="threequarter"))){
    const suffix=angle==="profile"?"":angle==="front"?"-front":"-complete";
    const key=id+"-"+Math.round((roundHaloPendant(id)?.ct ?? ct ?? 1)*100)+suffix;
    const version=(profilePlates as Record<string,string>)[key];
    if(version)return "/images/profiles-studio/"+key+".avif?v="+version+"#studio-profile/"+gold;
  }
  const paired = pairedPhotoSource(id, gold, angle, ct);
  if (paired) return paired;
  if (isSolitaireStud(id)) {
    const cut = id.split("-")[0];
    const weight = Math.round((ct ?? 1) * 100);
    const folder = `/images/prong-studs/${cut}/${weight}`;
    if (angle === "profile") return `${folder}/${gold}-profile.avif?v=puces-5`;
    return `${folder}/face.avif?v=puces-5#prong-stud/${angle === "worn" ? "worn" : "front"}/${weight}/${gold}`;
  }
  if (chainBraceletIds.has(id)) return braceletStudio(id) + "/" + angle + ".webp";
  const bezel = bezelPendantCut(id);
  if (bezel) {
    const prefix = `/images/bezel-pendants/${bezel}/${gold}-`;
    const weight = Math.round((ct ?? 1)*100);
    const view = ["back","profile","worn"].includes(angle) ? angle : "front";
    if (view === "front" && weight === 100) return prefix+"face.webp?v=atelier-2225-galbe-10-formes";
    return prefix+`face.webp#bezel/${view}/${weight}/open`;
  }
  const fancy = fancyHaloPendant(id);
  const litFront=gold==="yellow" && angle==="front";
  const studioRevision="?v=halo-lumiere-249-1";
  if (fancy) return `/images/${fancyHaloAsset(fancy, ct)}/${gold}-${angle}.webp${litFront ? studioRevision : fancyHaloPhotoRevision}`;
  const oval = ovalHaloPendant(id);
  if (oval) {
    const weight = roundHaloWeights.includes(ct ?? 1) ? (ct ?? 1) : 1;
    return `/images/pendant-oval-halo/${oval.style}/${Math.round(weight * 100)}/${gold}-${angle}.avif${litFront ? studioRevision : "?v=ovale-grains-rond-249-2"}`;
  }
  const halo = roundHaloPendant(id);
  if (halo) {
    const revision = halo.style === "tight" ? "halo-studio-252" : "halo-espace-studio-1";
    return `/images/pendant-round-halo/${halo.asset}/${gold}-${angle}.avif?v=${revision}`;
  }
  if (angle === "engraving") {
    const detail = ringDetails[id]?.[Math.round((ct ?? 1) * 100)];
    if (detail) return "/images/engraving-detail/" + detail + "-" + gold + ".webp";
  }
  const url = galleryPlate(id, gold, angle, ct);
  // Dynamic plates use the palette in their versioned application bundle.
  if (url.includes("#finish/")) return url;
  const finishRevision = id === "pear-plain" && (angle === "front" || angle === "profile" || angle === "threequarter")
    ? "poire-poli-rond-2" : "maison-2";
  const signed = photographedRings.has(id) && (angle==="profile" || angle==="threequarter");
  const source = url + (url.includes("?") ? "&" : "?") + "finish=" + finishRevision + (signed ? "-gravure3h" : "");
  if (angle === "worn" && studioHandSolitaires.has(id)) return solitaireHandSource(source, id, gold, ct);
  return collectionRings.has(id) ? ringOgivePhotoSource(source, id, gold, angle, ct) : source;
}

const emeraldGoldFronts = new Set(["marquise-plain", "princess-plain", "asscher-plain", "radiant-plain", "cushion-plain", "heart-plain"]);

function galleryPlate(id: string, gold: string, angle: GalleryAngle, ct: number | null): string {
  if (gold === "yellow" && angle === "front" && (ct ?? 1) === 1 && emeraldGoldFronts.has(id)) {
    return "/images/solitaire-yellow-emerald-v1/" + id.slice(0, -6) + ".webp";
  }
  const ring = collectionRings.get(id);
  if (ring) {
    const weight = Math.round((ct ?? originalCarat(ring) ?? 1) * 100);
    const revision = ring.category === "hiddenhalo" ? "?v=halo-cache-grains-2" : "?v=diamants-poire-13";
    if (angle === "front" && gold === "yellow" && weight === 100 && catalogueFronts.has(id)) {
      return "/images/catalogue-front-v1/" + id + ".webp" + revision;
    }
    if (angle === "front" && id.endsWith("-pave"))
      return `/images/ring-studio-v1/${id}/${weight}/${gold}-front.webp?v=pave-angle-1ct`;
    const photoRevision = id === "pear-hiddenhalo" && angle === "worn" ? "?v=porte-studio-33" : revision;
    return `/images/ring-studio-v1/${id}/${weight}/${gold}-${angle}.webp` + photoRevision;
  }
  const portrait = id.endsWith("-plain") && portraitCuts.has(id.slice(0, -6));
  const portraitRevision = id === "heart-plain" ? "coeur-b-1" : "facettes-2";
  if (angle === "worn" && studioHandSolitaires.has(id)) {
    const weight = Math.round((ct ?? 1)*100);
    const revision = hasFittedBasket(id.slice(0, -6), weight) ? "profil-chaton-1" : "ogive-5804";
    return `/images/ring-studio-v1/${id}/${weight}/${gold}-worn.webp?v=${revision}`;
  }
  if ((angle === "profile" && solitaireIds.has(id)) ||
      (matchedSolitairePhotos.has(id) && (angle === "front" || angle === "threequarter"))) {
    const weight = Math.round((ct ?? 1) * 100);
    const plate = `/images/solitaire-studio/${id}/${weight}/${gold}-${angle}.webp`;
    if (id === "pear-plain" && gold === "rose" && angle === "front") return plate + "?v=poire-rose-rond-1";
    if (id === "pear-plain" && angle === "front" && [200, 300, 400].includes(weight)) return plate + "?v=poire-trois-griffes-1";
    return plate + (portrait ? "?v=" + portraitRevision : angle === "threequarter" ? polishRevision : angle === "front" ? "" : "?v=assise-1");
  }
  const pendant = solitairePendantCut(id);
  if (pendant) {
    const path = "/images/pendant-" + pendant + "/" + Math.round((ct ?? 1) * 100) + "/";
    if (angle === "worn") return path + gold + "-worn-burgundy.webp?v=griffes-assorties-1";
    if (pendant === "princess" && ct === 4 && gold === "rose" && angle === "profile") {
      return path + "rose-profile.webp?v=double-traverse-1";
    }
    return path + gold + "-" + angle + ".webp" + (pendant === "marquise" ? "?v=pointes-e" : pendantFinishRevision);
  }
  if(angle === "front" && gold === "yellow" && (ct ?? 1) === 1 && catalogueFronts.has(id)) {
    return "/images/catalogue-front-v1/"+id+".webp?v=assise-1";
  }
  // These finished photographs already have the approved gold and diamond tones.
  const weight = ct ?? 1;
  if (solitaireIds.has(id) && workshopProfileWeights.includes(weight)) {
    if (angle === "threequarter") {
      return `/images/gallery/${id}/pear-angle-v1/${Math.round(weight * 100)}/${gold}-threequarter.webp` + polishRevision;
    }
    if (id === "pear-plain" && (angle === "front" || angle === "worn")) {
      return `/images/gallery/pear-plain/studio-claws-v1/${Math.round(weight * 100)}/${gold}-${angle}.webp`;
    }
  }
  if (id === "asscher-plain" && angle === "worn" && workshopProfileWeights.includes(ct ?? 1)) {
    return `/images/gallery/asscher-plain/studio-hand-v1/${Math.round((ct ?? 1) * 100)}/${gold}-worn.webp`;
  }
  if (id === "emerald-plain" && (angle === "front" || angle === "worn") && workshopProfileWeights.includes(weight)) {
    if (angle === "front") {
      const revision = gold === "rose" ? "?v=rose-du-rond-1" : weight === 1 ? "?v=ivoire-1" : "";
      return `/images/gallery/emerald-plain/face-calibree-v1/${Math.round(weight * 100)}/${gold}-front.webp` + revision;
    }
    return `/images/gallery/emerald-plain/studio-hd-v1/${Math.round(weight * 100)}/${gold}-${angle}.webp`;
  }
  const url = handPhotoUrl(gallerySource(id, gold, angle, ct), id, angle);
  return url.includes("#finish/") ? url : url + "#finish/" + [id, gold, angle].join("/");
}

function gallerySource(id: string, gold: string, angle: GalleryAngle, ct: number | null): string {
  const cadWeight = solitaireStudioWeight(id, ct);
  if (cadWeight !== null) {
    if (id === "princess-plain" && angle === "worn") {
      return `/images/gallery/${id}/atelier-9434-v1/${Math.round(cadWeight * 100)}/${gold}-${angle}.webp`;
    }
    const studioVersions: Record<string, string> = {
      "princess-plain": "cad-studio-v3",
      "asscher-plain": "cad-studio-v2",
      "radiant-plain": "cad-studio-v2",
      "cushion-plain": "cad-studio-v2",
    };
    const version = studioVersions[id] ?? "cad-studio-v1";
    const settings: Record<string,string> = {
      "radiant-plain":"griffes-9434-v4", "cushion-plain":"griffes-9434-v4",
      "heart-plain":"griffes-rabattues-4", "asscher-plain":"asscher-finition-3",
    };
    const tag = id === "cushion-plain" && angle === "worn"
      ? "coussin-porte-2"
      : settings[id] ?? (version === "cad-studio-v2" ? "studio-silver" : "");
    const revision = tag ? "?v="+tag : "";
    return `/images/gallery/${id}/${version}/${Math.round(cadWeight * 100)}/${gold}-${angle}.webp${revision}`;
  }
  if (id === "emerald-plain") {
    const carat = ct !== null && workshopProfileWeights.includes(ct) ? ct : 1;
    if (angle !== "profile" || carat === 2) {
      return `/images/gallery/emerald-plain/studio-matched-v1/${carat * 100}/${gold}-${angle}.webp`;
    }
  }
  const weight = workshopProfileWeight(id, angle, ct);
  if (weight !== null) {
    return `/images/gallery/${id}/9434-${weight}ct/${gold}-profile.webp`;
  }
  if (id === "pear-plain" && angle === "profile") {
    const carat = ct !== null && solitaireMeasurement(id, ct) ? ct : 1;
    return `/images/gallery/pear-plain/9434-${carat}ct/${gold}-profile.webp?v=studio-gold-3`;
  }
  if (id === ovalSolitaireId) {
    const carat = ct !== null && solitaireMeasurement(id, ct) ? ct : 1;
    const directory = angle === "threequarter" ? "cad-v3" : "studio-v4";
    const revised = (carat === 3 && angle === "front") || (gold === "yellow" && angle === "threequarter");
    const revision = revised ? "-v2" : "";
    const handRevision = angle === "worn" ? "?v=ovale-porte-2" : "";
    return `/images/gallery/oval-plain/${directory}/${carat * 100}-${gold}-${angle}${revision}.webp${handRevision}`;
  }
  const file = gold === "yellow" && angle === leadAngle(id)
    ? "/images/" + id + ".webp"
    : "/images/gallery/" + id + "/" + gold + "-" + angle + ".webp";
  const selection = [id, gold, angle];
  if (ct !== null && stonePhoto(id, gold, angle, ct)) selection.push(String(ct));
  return file + (photoRevisions[id] ?? "") + "#finish/" + selection.join("/");
}

export const leadAngle = (id: string): GalleryAngle =>
  /-hiddenhalo(?:pave)?$/.test(id) ? "profile" : "front";
