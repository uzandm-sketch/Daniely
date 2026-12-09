import {tennisEmeraldRoundId} from "./tennis-emerald-round";
import {fancyHaloPendant} from "./fancy-halo-pendants";
import {referenceRingParts} from "./ring-shanks";
import {ovalHaloPendant, roundHaloPendant} from "./round-halo-pendants";
import { isDiamondBand, solitairePendantCut, isPendant, isRing, type Product, type Line } from "./catalog";

type Band = readonly [number, number];

const pendantHeads: Record<string, number> = {
  pendant: .35, bezelpendant: .50, pendanthalo: .68, pavebail: .76, doublependant: 1.05,
};
const stationHeads: Record<string, number> = { chainprong: .34, chainbezel: .50, chainhalo: .72 };

// 14 K design bands for a 7-inch articulated strand, per stone diameter, not overall width.
// Comparable 2 mm / 2.5 mm bracelets: David's House of Diamonds (5.5 g) and The Real
// Jewelry Company (6.14 g). Sweet Pea's 3.2 mm open link design lists 13.49 g.
// Larger links and bezel variants are extrapolated, pending DANIELY's own castings.
const tennisBands: Record<number, Band> = {
  2: [5, 8], 2.5: [6, 10], 3: [8, 13], 3.5: [10, 16],
  4: [12, 19], 4.5: [14, 23], 5: [16, 27],
};
function designBand(grams: number): Band {
  return [grams * .78, grams * 1.25];
}

function ranges14(p: Product, line: Pick<Line, "ct" | "size">): Band | null {
  const size = Number(line.size);
  const ct = line.ct ?? 1;
  const setting = p.setting ?? p.category;
  // Head mass varies approximately with face area; the mounting wire need not
  // scale like the entire volume of the diamond. Keep the allowance broad.
  const faceArea = Math.pow(ct, 2 / 3);
  if (isRing(p)) {
    const parts = referenceRingParts(p);
    if (!parts) return null;
    const [shank, head] = parts;
    return designBand(shank * size / 54 + head * faceArea);
  }
  if (isPendant(p)) {
    // About 1.3 g for a fine 42 cm chain and its fittings. A comparable 16-inch
    // 14 K semi-bezel pendant with chain (My Jewelry Source DP-1095) lists 1.6 g.
    return designBand(1.3 * size / 42 + pendantHeads[setting] * faceArea);
  }
  if (p.category === "chainbracelet") {
    return designBand(.30 + .85 * size / 17 + stationHeads[setting] * faceArea);
  }
  if (p.category === "ear") {
    // Pair, including backs or hinged closures. The chosen ct is the pair total.
    return p.id === "studs" ? designBand(.7 + .48 * faceArea) : [1.7, 3.1];
  }
  const classicBand: Band = ct === 3 ? [6, 11] : [8, 14];
  const band = p.calibre ? tennisBands[p.calibre.diameterMm] : classicBand;
  const bezel = p.calibre?.mount === "bezel" || p.id === "tennis-bezel";
  const factor = (size / 17.78) * (bezel ? 1.14 : 1);
  return [band[0] * factor, band[1] * factor];
}

export function estimatedGoldWeights(p: Product, selection: Pick<Line, "ct" | "size">) {
  if (p.id===tennisEmeraldRoundId || p.category==="bezelpendant" || isDiamondBand(p) || p.necklace || p.stud || solitairePendantCut(p.id) || fancyHaloPendant(p.id) || ovalHaloPendant(p.id) || roundHaloPendant(p.id)) return null;
  const base = ranges14(p, selection);
  if (!base) return null;
  // Same-volume 18 K approximation used by the atelier. Round outwards.
  const rounded = (ratio: number): Band => [
    Math.floor(base[0] * ratio * 10 + 1e-7) / 10,
    Math.ceil(base[1] * ratio * 10 - 1e-7) / 10,
  ];
  return {14: rounded(1), 18: rounded(1.20)};
}
