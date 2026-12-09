import measurements from "./solitaire-measurements.json";

export type CadRow = (typeof measurements)["round"]["1"];
const report: Record<string, Record<string, CadRow>> = measurements;

export function diamondMeasurement(cut: string, ct: number | null): CadRow | undefined {
  return ct === null ? undefined : report[cut]?.[String(ct)];
}

export function solitaireMeasurement(id: string, ct: number | null) {
  if (id.endsWith("-plain")) return diamondMeasurement(id.slice(0, -6), ct);
}

// EU ring sizes are inner circumferences in mm. Only the length of the 9434
// shank varies. The basket and stone retain their size at a given carat weight.
export const standardShank = {width:1.8, thickness:1.6};
const shankAreaMm2 = Math.PI * standardShank.width * standardShank.thickness / 4;
export const yellow14GramsPerMm3 = 0.01288;
export const finishedMetalRatio = 0.9;

// Existing workshop retail tariff per gram, in ILS incl. VAT.
export const metalRetailPerGram = {14: 606.70, 18: 750.09} as const;

export function mountingGrams(row: CadRow, size: string, gold: string, karat: 14 | 18) {
  // X1 is the workshop's 14K white alloy. Use yellow as a density estimate
  // for rose and for 18K white, which are absent from the CAD reports.
  const at54 = karat === 18 ? row.yellow18 : gold === "white" ? row.white14X1 : row.yellow14;
  const alloyDensity = yellow14GramsPerMm3 * at54 / row.yellow14;
  return at54 + (Number(size) - 54) * shankAreaMm2 * alloyDensity;
}

export function metalPriceAdjustment(row: CadRow, size: string, gold: string, karat: 14 | 18) {
  return mountingGrams(row, size, gold, karat) * metalRetailPerGram[karat]
    - row.yellow14 * metalRetailPerGram[14];
}
