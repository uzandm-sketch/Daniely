import {pairedProduct} from './paired-products';

export {pairedProduct as pairedSetting} from './paired-products';
export type PairedKind = 'ear' | 'bracelet';
export type PairedScope = 'macro' | 'full' | 'wearable';
const prefix = '/models/paired-settings/';
export const pairedWeights = [1, 1.5, 2, 2.5, 3];

export function pairedSpinDirectory(id: string, ct: number | null) {
  const setting = pairedProduct(id);
  const carat = ct ?? 1;
  if (!setting || !pairedWeights.includes(carat)) return null;
  return `${prefix}${setting.kind}/${setting.style}/${setting.cut}/${carat * 100}.bin`;
}

export function pairedModelKey(url: string) {
  if (!url.startsWith(prefix) || !url.endsWith('.bin')) return null;
  return url.slice(prefix.length, -4);
}

export function pairedPose(kind: PairedKind, view?: string) {
  if (view === 'profile') return kind === 'ear' ? {yaw: 1.22, pitch: -.08} : {yaw: .1, pitch: -1.12};
  if (view === 'back') return {yaw: Math.PI, pitch: 0};
  if (view === 'threequarter') return {yaw: .20, pitch: -.28};
  return {yaw: 0, pitch: 0};
}

// The paired master uses Z perpendicular to the table and Y along the upright stone.
export function pairedBasis(yaw: number, pitch: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw), h = Math.cos(pitch), v = Math.sin(pitch);
  return new Float32Array([c, 0, -s, -s*v, h, -c*v, s*h, v, c*h]);
}
