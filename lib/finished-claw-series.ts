const cuts = new Set(["pear", "emerald", "princess", "asscher", "radiant", "cushion", "heart"]);

export const finishedClawRevision = "griffes-poli-miroir-3";

export function usesFinishedClaws(cut: string) {
  return cuts.has(cut);
}

export function finishedClawPhoto(src: string, cut: string) {
  if (!usesFinishedClaws(cut)) return src;
  return src + (src.includes("?") ? "&" : "?") + "vclaw=" + finishedClawRevision;
}
