export const tennisEmeraldRoundId = "tennis-emerald-round";
export const tennisLinksUrl = "/models/tennis-emerald-round/links.bin";
export const tennisPairPitch = 7.9; // millimetres along the articulated line

export function tennisEstimate(lengthCm: number) {
  const pairs = Math.floor((lengthCm * 10 - 2) / tennisPairPitch);
  // Weights from the volumes of the calibrated 4 × 3 mm and Ø 3 mm stones.
  return {pairs, stones: pairs * 2, carats: pairs * (.2284 + .0955)};
}

export function tennisWeightLabel(size: string, lang: "fr" | "he" | "en") {
  const {stones, carats} = tennisEstimate(Number(size));
  const weight = carats.toLocaleString(lang,{maximumFractionDigits:1,minimumFractionDigits:1});
  if (lang === "fr") return stones + " diamants · env. " + weight + " ct au total";
  if (lang === "he") return stones + " יהלומים · כ־" + weight + " קראט בסך הכול";
  return stones + " diamonds · approx. " + weight + " ct total";
}
