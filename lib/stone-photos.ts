import poses from "./stone-photo-index.json";

type PhotoIndex = {cut: string; base: number; views: Record<string, number[]>};
const entries: Record<string, PhotoIndex> = poses;
const metalIndex: Record<string, number> = {yellow: 0, white: 1, rose: 2};

export function stonePhoto(id: string, gold: string, view: string, ct: number | null) {
  const entry = entries[id];
  const maximum = entry?.views[view]?.[metalIndex[gold]];
  if (ct === null || !maximum || ct < entry.base || ct > maximum) return undefined;
  return entry;
}
