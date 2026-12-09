import {hasWorkshopOvalProfile} from "./oval-solitaire";

export const finishedWorkshopModels = "/models/solitaire-workshop-shafts-v1";

export const portraitCuts = new Set(["princess", "asscher", "radiant", "cushion", "heart"]);

export function solitaireCrownPath(cut: string) {
  if (cut === "heart") return "/images/solitaire-crowns-v2/heart-b.webp";
  return portraitCuts.has(cut) ? "/images/solitaire-crowns-v2/" + cut + ".webp" : null;
}

// The n° 10 has its own rounded girdle and fitted seat. Other heart settings
// continue to use the mounting on which their surrounds were composed.
export function mountingDirectory(cut: string, productId: string, ct: number | null) {
  if (hasWorkshopOvalProfile(productId, ct)) return "/models/solitaires-v1/oval/cao-9434";
  return "/models/solitaires-v1/" + cut + (productId === "heart-plain" ? "/balanced" : "");
}
