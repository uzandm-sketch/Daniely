import {hasFittedBasket} from "./solitaire-basket";

const cuts = new Set(["round", "oval", "pear", "marquise", "emerald", "princess", "asscher", "radiant", "cushion", "heart"]);
const weights = new Set([100, 150, 200, 300, 400]);
const metals = new Set(["yellow", "white", "rose"]);
const studioAngles = new Set(["front", "profile", "threequarter"]);

export function ogiveStudioPhoto(id: string, gold: string, angle: string, ct: number | null = null): string | null {
  if (!id.endsWith("-plain") || !metals.has(gold) || !studioAngles.has(angle)) return null;
  const cut = id.slice(0, -6);
  const weight = (ct ?? 1) * 100;
  if (!cuts.has(cut) || !weights.has(weight)) return null;
  const approvedPlate = (cut === "round" || cut === "oval") && weight === 400 && gold === "yellow";
  const revision = hasFittedBasket(cut, weight) ? "?v=profil-chaton-1" : "";
  return "/images/solitaire-ogive-v1/" + cut + "/" + weight + "/" + gold + "-" + angle + (approvedPlate ? ".webp" : ".avif") + revision;
}
