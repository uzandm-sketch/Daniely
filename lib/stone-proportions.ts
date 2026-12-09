import profiles from "./solitaire-profile.json";
import {diamondMeasurement} from "./solitaire-cad";

type Dimensions = {widthMm: number; lengthMm: number};
const sideViews: Record<string, Record<string, {widthMm: number; heightMm: number}>> = profiles;
const nominalWeights = [1, 1.5, 2, 3, 4];

// Use measured dimensions wherever present. Beyond a reported range the
// illustration assumes similar proportions; these estimates are never sold as millimetres.
function dimensions(cut: string, ct: number, profile: boolean): Dimensions {
  function at(weight: number) {
    if (!profile) return diamondMeasurement(cut, weight);
    const side = sideViews[cut]?.[String(weight)];
    return side && {widthMm: side.widthMm, lengthMm: side.heightMm};
  }
  const exact = at(ct);
  if (exact) return exact;
  const nearest = nominalWeights.filter(weight => at(weight))
    .sort((a, b) => Math.abs(a - ct) - Math.abs(b - ct))[0] ?? 1;
  const origin = at(nearest) ?? {lengthMm: 1, widthMm: 1};
  const factor = Math.cbrt(ct / nearest);
  return {lengthMm: origin.lengthMm * factor, widthMm: origin.widthMm * factor};
}

export function stoneScale(cut: string, ct: number, baseCt: number, profile: boolean) {
  const source = dimensions(cut, baseCt, profile);
  const target = dimensions(cut, ct, profile);
  return {across: target.widthMm / source.widthMm, along: target.lengthMm / source.lengthMm};
}
