import measurements from "./fancy-halo-geometry.json";
import type {HaloStyle} from "./round-halo-pendants";

export const fancyHaloPhotoRevision = "?v=halo-panier-249-2";

const styles = ["tight", "open"] as const;
export const fancyHaloCuts = ["pear", "marquise", "emerald", "princess", "asscher", "radiant", "cushion", "heart"] as const;
export type FancyHaloCut = typeof fancyHaloCuts[number];
export const fancyHaloId = (cut: FancyHaloCut, style: HaloStyle) => `pendant-${cut}-halo-${style}`;
export const fancyHaloModels = fancyHaloCuts.flatMap(cut => styles.map(style => ({
  cut, style, id: fancyHaloId(cut, style), page: `pendant-${cut}-halo`,
})));

const variants = new Map(fancyHaloModels.map(model => [model.id, model]));
const pages = new Map(fancyHaloModels.map(model => [model.page, model.cut]));
export const fancyHaloPendant = (id: string) => variants.get(id);
export const fancyHaloPageCut = (id: string) => pages.get(id);
export const fancyHaloAsset = (model: typeof fancyHaloModels[number], ct: number | null) =>
  `pendant-fancy-halo/${model.cut}/${model.style}/${Math.round((ct ?? 1) * 100)}`;

export function fancyHaloMeshCut(url: string): FancyHaloCut | undefined {
  const [, directory, collection, cut] = url.split("/");
  return directory === "models" && collection === "pendant-fancy-halo"
    ? fancyHaloCuts.find(shape => shape === cut)
    : undefined;
}

export function fancyHaloMeasurement(cut: FancyHaloCut, ct: number | null) {
  const rows: Record<string, {heightMm: number; pavilionMm: number; centralVertices: number; styles:Record<HaloStyle,{chainStartVertex:number}>}> = measurements[cut];
  return rows[String(Math.round((ct ?? 1) * 100))];
}
