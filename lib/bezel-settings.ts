import depths from "./bezel-depths.json";
import type {PendantBack} from "./catalog";

const shellDepths: Readonly<Record<string, Readonly<Record<number, number>>>> = depths;

export function bezelDepthMm(cut: string, hundredths: number) {
  return shellDepths[cut]?.[hundredths];
}

export function bezelModelUrl(cut: string, hundredths: number, _back: PendantBack) {
  return `/models/pendant-bezel/${encodeURIComponent(cut)}/${hundredths}-open.bin?v=atelier-2225-galbe-10-formes`;
}
