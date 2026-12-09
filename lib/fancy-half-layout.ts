import type {FancyHalfCut} from "./fancy-half";
import {stepBandLayout,stepBandCameraMm} from "./step-half-bands";
import {roundSignatureLayout,roundSignatureCameraMm} from "./round-signature-bands";
import shapes from "./fancy-half-facets.json";
import {halfBandEstimate, halfBandStoneRadius} from "./half-band";

export type FancyStone = keyof typeof shapes;
type BandCut = Exclude<FancyStone, "round"> | "alternating";
export type FancySeat = {
  shape: FancyStone;
  width: number;
  length: number;
  eastWest: boolean;
  reversed: boolean;
  angle: number;
  halfAngle: number;
};
const tau = 2 * Math.PI;
const standard = (cut: BandCut) => cut === "oval" || cut === "emerald";

function dimensions(shape: FancyStone, selectedWidth: number) {
  const master = shapes[shape];
  if (shape === "oval" || shape === "emerald")
    return selectedWidth === 3 ? {width: 3, length: 4} : {width: 3.5, length: 5};
  return {width: master.width, length: master.length};
}

const pavilion = Object.fromEntries(Object.entries(shapes).map(([shape, gem]) => [
  shape, -Math.min(...gem.points.filter((_, i) => i % 3 === 2)) / 1000,
])) as Record<FancyStone, number>;

function spec(cut: BandCut, i: number, half: number, mm: number) {
  const shape: FancyStone = cut === "alternating" ? (Math.abs(i-half) % 2 === 0 ? "emerald" : "round") : cut;
  const {width, length} = dimensions(shape, cut === "alternating" ? 3 : mm);
  return {shape, width, length, eastWest: cut === "marquise", reversed: cut === "pear" && i % 2 === 1};
}

export function fancyHalfCameraMm(cut: FancyHalfCut, mm: number) {
  if (cut === "fan" || cut === "asscher") return stepBandCameraMm(cut);
  if (cut === "ribbon" || cut === "constellation") return roundSignatureCameraMm(cut);
  if (standard(cut)) return mm;
  const depth = cut === "alternating" ? pavilion.emerald * 3 / shapes.emerald.width : pavilion[cut as FancyStone];
  // The shared camera estimates setting height from the diameter of a brilliant.
  return (depth + .55) * 3.6 / (11.26 - 56 / tau);
}

export function fancyHalfLayout(cut: FancyHalfCut, size: number, mm = 3.5) {
  if (cut === "fan" || cut === "asscher") return stepBandLayout(cut,size);
  if (cut === "ribbon" || cut === "constellation") return roundSignatureLayout(cut,size);
  return straightHalfLayout(cut,size,mm);
}

export function straightHalfLayout(cut: BandCut, size: number, mm = 3.5) {
  const finger = size / tau, classic = standard(cut);
  const primary = spec(cut, 0, 0, mm);
  const radius = classic
    ? halfBandStoneRadius(size, primary.width) - .151 * primary.width / 6.5
    : finger + .55 + pavilion[primary.shape] * primary.width / shapes[primary.shape].width;
  const gap = cut === "princess" ? .055 : cut === "marquise" ? .24 : cut === "pear" ? .018 : .14;
  const angleGap = gap / radius;
  const seats = (n: number) => {
    const result: FancySeat[] = [];
    const half = (n - 1) / 2;
    let edge = 0;
    for (let i = 0; i < n; i++) {
      const gem = spec(cut, i, half, mm);
      const halfAngle = Math.atan((gem.eastWest ? gem.length : gem.width) / (2 * radius));
      result.push({...gem, angle: edge + halfAngle, halfAngle});
      edge += 2 * halfAngle + angleGap;
    }
    const span = edge - angleGap;
    result.forEach(gem => { gem.angle -= span/2; });
    return {stones: result, span};
  };

  let stones: FancySeat[], span: number;
  if (classic) {
    const {count, pitch} = halfBandEstimate(primary.width, String(size));
    stones = seats(count).stones;
    stones.forEach((s, i) => { s.angle = (i - (count - 1)/2) * pitch; });
    span = (count - 1) * pitch + 2 * stones[0].halfAngle;
  } else {
    // Centre the mixed sequence on an emerald cut so its two shoulders mirror each other.
    const step = cut === "alternating" ? 2 : 1;
    const target = tau * (cut === "marquise" ? .48 : .45);
    let best = seats(1);
    for (let n = 1 + step; n <= 23; n += step) {
      const candidate = seats(n);
      if (Math.abs(candidate.span - target) >= Math.abs(best.span - target)) break;
      best = candidate;
    }
    ({stones, span} = best);
  }

  const counts: Record<FancyStone, number> = {oval: 0, emerald: 0, marquise: 0, princess: 0, pear: 0, round: 0};
  let totalCt = 0;
  for (const stone of stones) {
    counts[stone.shape]++;
    const master = shapes[stone.shape];
    const widthRatio = stone.width / master.width;
    // Width controls depth; weight scales with the same XYZ transform as the mesh.
    totalCt += master.carats * widthRatio * widthRatio * stone.length / master.length;
  }
  return {count: stones.length, totalCt, coverage: span * 100 / tau, counts, stones, radius, endAngle: span/2};
}

