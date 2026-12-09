import {pairedProduct} from "./paired-products";
import {pairedWeights} from "./paired-settings";

export function pairedStudioPhoto(id: string, gold: string, angle: string, ct: number | null): string | null {
  const setting = pairedProduct(id);
  if (!setting) return null;

  const base = `/images/paired-jewellery/${setting.kind}/${setting.style}/${setting.cut}`;
  if (angle === "profile" && setting.style === "halo" &&
      ct !== null && pairedWeights.includes(ct) && ["yellow", "white", "rose"].includes(gold)) {
    const plate = `${base}/${ct * 100}/yellow-profile-hd.avif`;
    return gold === "yellow" ? plate : `${plate}#paired-gallery/${gold}/profile`;
  }

  if (setting.style === "bezel") return gold === "yellow" && ct === 1 && angle === "front" ? base + "/100/front.webp?v=atelier-2225-galbe-10-formes" : null;
  if (gold !== "yellow" || ct !== 1) return null;
  const bracelet = setting.kind === "bracelet";
  const view = bracelet && angle === "threequarter" ? "complete" : angle;
  if (view !== "front" && view !== "profile" && view !== (bracelet ? "complete" : "worn")) return null;
  return `${base}/100/${view}.webp`;
}
