export const roundSolitaireId = "round-plain";
export const roundSolitaireModelDirectory = "/models/round-solitaire-9434";
export const roundSolitaireGallery = "/images/gallery/round-plain/atelier-9434-v1/";
export const roundSettingRevision = "?v=9434-pointes-douces-1";
export const roundPhotoRevision = "?v=9434-pointes-douces-1";
export const roundProngDiameter = (stoneWidthMm: number) => Math.round(140 * stoneWidthMm / 10.2) / 100;
export const roundSolitaireImages = (ct: number) => "/images/9434/" + Math.round(ct * 100);

export function roundWornSource(weight: number, metal: string) {
  const base = weight === 100 && metal === "yellow"
    ? "/images/gallery/round-plain/porte-calibre-v1/100/yellow-worn.webp"
    : `/images/9434/${weight}/studio/${metal}-worn.webp`;
  return `${base}?v=galbe-pont-1#round-worn/${weight}/${metal}`;
}

// Size 54, yellow 14K, before the retail price-ending rule.
export const roundPricesAt54: Record<number, number> = {1: 2199, 1.5: 2699, 2: 3199, 3: 4249, 4: 5500};
