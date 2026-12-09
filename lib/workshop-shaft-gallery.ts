const workshopCarats = [1, 1.5, 2, 3, 4];

export function usesPolishedOval(id: string, ct: number | null): boolean {
  return id === "oval-plain" && workshopCarats.includes(ct ?? 1);
}

// Each studio view is photographed from the finished mounting for this stone weight.
export function workshopShaftStudioPhoto(id: string, gold: string, angle: string, ct: number | null): string | null {
  if (id !== "round-plain" && id !== "oval-plain" && id !== "pear-plain" && id !== "marquise-plain") return null;
  const wornPear = id === "pear-plain" && angle === "worn";
  if (angle !== "front" && angle !== "profile" && angle !== "threequarter" && !wornPear) return null;
  if (gold !== "yellow" && gold !== "white" && gold !== "rose") return null;
  const weight = (ct ?? 1) * 100;
  if (!workshopCarats.includes(ct ?? 1)) return null;
  const cut = id.slice(0, -6);
  const variant = usesPolishedOval(id, ct) ? "polished-v/" : "";
  return `/images/solitaire-ogive-v1/workshop-shafts-v1/${cut}/${weight}/${variant}${gold}-${angle}.avif` + (cut==="round"?"?v=galbe-pont-1":"");
}
