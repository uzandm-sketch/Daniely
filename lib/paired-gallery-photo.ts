import {pairedStudioPhoto} from "./paired-photos";
import {pairedProduct} from "./paired-products";
import {pairedSpinDirectory} from "./paired-settings";

// Carat is the weight of one central stone, as it is in the matching 360° model.
export function pairedPhotoSource(id: string, gold: string, angle: string, ct: number | null) {
  const product = pairedProduct(id);
  if (!product) return null;
  const weight = ct ?? 1;
  const view = angle === "profile" ? "profile" :
    product.kind === "bracelet" && (angle === "worn" || angle === "threequarter" || angle === "complete") ? "complete" :
    product.kind === "ear" && angle === "worn" ? "worn" : "front";
  const photo = pairedStudioPhoto(id, gold, view, weight);
  if (photo) return photo;
  const model = pairedSpinDirectory(id, weight);
  return model && model + "#paired-gallery/" + gold + "/" + view;
}
