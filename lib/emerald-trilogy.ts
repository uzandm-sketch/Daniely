import type {Lang} from "./catalog";

export const emeraldTrilogyId = "emerald-trilogy";
export const trilogyDefault = 1.5;
const sides = new Map([[1,.20], [1.5,.30], [2,.50]]);
export const trilogyWeights = Array.from(sides.keys());
export {default as trilogyDesigns} from "./trilogy-designs.json";
import designs from "./trilogy-designs.json";
const byId = new Map(designs.map(design => [design.id, design]));
export const trilogyDesign = (id: string) => byId.get(id);
export const isTrilogy = (id: string) => id === emeraldTrilogyId || byId.has(id);

export function trilogyCode(ct: number | null) {
  return Math.round((ct !== null && sides.has(ct) ? ct : trilogyDefault)*100);
}

export function trilogyDetails(ct: number | null, lang: Lang, id: string) {
  const centre = trilogyCode(ct)/100;
  const side = sides.get(centre)!;
  const fmt = (n: number) => n.toLocaleString(lang, {minimumFractionDigits:2,maximumFractionDigits:2}) + " ct";
  const pair = "2 × " + fmt(side);
  const total = fmt(centre + 2*side);
  const labels = trilogyDesign(id)?.sides ?? ["Demi-lunes", "חצאי ירח", "Half-moons"];
  if(lang === "he") return "מרכז " + fmt(centre) +  " · " + labels[1] + " " + pair + " · סה״כ " + total;
  if(lang === "en") return "Centre " + fmt(centre) +  " · " + labels[2] + " " + pair + " · Total " + total;
  return "Centre " + fmt(centre) +  " · " + labels[0] + " " + pair + " · Total " + total;
}
