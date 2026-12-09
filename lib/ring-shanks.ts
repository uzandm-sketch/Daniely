import type {Product} from "./catalog";

// Design estimates at 14 K, before CAD or weighing, in grams of finished alloy.
// For rings, the first value estimates a size-54 shank and the second a 1 ct head.
// The atelier's fine round solitaire at this size is the 2 g design reference.
const ringParts: Record<string, readonly [number, number]> = {
  plain: [1.65, .35], pave: [1.85, .4], channel: [2.35, .45],
  hiddenhalo: [1.7, .60], hiddenhalopave: [1.9, .65],
  bezelring: [1.8, .65], halo: [1.8, .85], halopave: [2, .9],
  doublehalo: [1.95, 1.35], splithalo: [2.4, 1.05],
  "tulip-solitaire": [1.8, .55], "toi-moi": [2, .95], "trilogy-halfmoon": [2, 1.05],
};
export const splitRootAngle = 1.22;
export const splitShankAllowance = ringParts.splithalo[0] - ringParts.doublehalo[0];

export function referenceRingParts(p: Product) {
  return ringParts[p.id] ?? ringParts[p.setting ?? p.category];
}
