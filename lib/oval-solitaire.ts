export const ovalSolitaireId = "oval-plain";
export const ovalSolitaireModelDirectory = "/models/oval-solitaire-9434-v1";
export const ovalSolitaireGallery = "/images/gallery/oval-plain/pointes-9434-v1/";

export function hasWorkshopOvalProfile(id: string, ct: number | null): ct is number {
  return id === ovalSolitaireId && ct !== null && [1.5, 2, 3, 4].includes(ct);
}
