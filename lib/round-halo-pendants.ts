import {fancyHaloId, fancyHaloPageCut, fancyHaloPendant} from "./fancy-halo-pendants";

export type HaloStyle = "tight" | "open";

const sizes = [
  {ct: 1, diameter: 6.50, tight: 18, open: 20},
  {ct: 1.5, diameter: 7.40, tight: 20, open: 22},
  {ct: 2, diameter: 8.20, tight: 22, open: 24},
  {ct: 3, diameter: 9.35, tight: 26, open: 28},
  {ct: 4, diameter: 10.30, tight: 28, open: 30},
];
export const roundHaloWeights = sizes.map(row => row.ct);
export const roundHaloStyles = ["tight", "open"] as const;
export const roundHaloId = (style: HaloStyle, ct: number) =>
  `pendant-round-halo-${style}-${Math.round(ct * 100)}`;

const forzaHaloAsset = "tight/100-forza-v2";
export const roundHaloModels = roundHaloStyles.flatMap(style => sizes.map(row => ({
  id: roundHaloId(style, row.ct), style, ct: row.ct, diameter: row.diameter,
  stones: row[style], asset: style === "tight" && row.ct === 1 ? forzaHaloAsset : `${style}/${Math.round(row.ct * 100)}`,
})));
export const roundHaloMeshUrl = (asset: string) => `/models/pendant-round-halo/${asset}.bin?v=forza-serie-1`;
const byId = new Map(roundHaloModels.map(model => [model.id, model]));
export const roundHaloPendant = (id: string) => byId.get(id);

export const roundHaloPage = "pendant-round-halo";
export const defaultRoundHaloId = roundHaloId("tight", 1);
export function roundHaloFromQuery(params: URLSearchParams) {
  const weight = Number(params.get("ct"));
  return roundHaloId(params.get("halo") === "open" ? "open" : "tight", roundHaloWeights.includes(weight) ? weight : 1);
}
export const ovalHaloPage = "pendant-oval-halo";
export const ovalHaloId = (style: HaloStyle) => ovalHaloPage + "-" + style;
export const ovalHaloModels = roundHaloStyles.map(style => ({id: ovalHaloId(style), style}));
const ovalById = new Map(ovalHaloModels.map(model => [model.id, model]));
export const ovalHaloPendant = (id: string) => ovalById.get(id);

export function cataloguePieceId(id: string) {
  const fancy = fancyHaloPendant(id);
  if (fancy) return fancyHaloId(fancy.cut, "tight");
  if (roundHaloPendant(id)) return defaultRoundHaloId;
  return ovalHaloPendant(id) ? ovalHaloId("tight") : id;
}

export function resolvePieceId(id: string, params: URLSearchParams) {
  const cut = fancyHaloPageCut(id);
  if (cut) return fancyHaloId(cut, params.get("halo") === "open" ? "open" : "tight");
  if (id === ovalHaloPage) return ovalHaloId(params.get("halo") === "open" ? "open" : "tight");
  return id === roundHaloPage ? roundHaloFromQuery(params) : id;
}

export function productRoute(id: string, params = new URLSearchParams()) {
  const fancy = fancyHaloPendant(id);
  if (fancy) {
    if (!roundHaloWeights.includes(Number(params.get("ct")))) params.set("ct", "1");
    params.set("halo", fancy.style);
    return "piece/" + fancy.page + "?" + params.toString();
  }
  const oval = ovalHaloPendant(id);
  if (oval) {
    if (!roundHaloWeights.includes(Number(params.get("ct")))) params.set("ct", "1");
    params.set("halo", oval.style);
    return "piece/" + ovalHaloPage + "?" + params.toString();
  }
  const halo = roundHaloPendant(id);
  if (halo) {
    params.set("ct", String(halo.ct));
    params.set("halo", halo.style);
  }
  return "piece/" + (halo ? roundHaloPage : id) + (params.size ? "?" + params.toString() : "");
}
