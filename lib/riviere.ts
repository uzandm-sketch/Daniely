import specs from "./riviere-link-specs.json";
import type {Product, Lang} from "./catalog";

export type RiviereLink = keyof typeof specs;
export type StoneLink = {key:RiviereLink; scale:number; pitch:number};
export function riviereKey(p:Product): RiviereLink {
  if (p.cut === "round") return p.calibre?.mount === "bezel" || p.id === "tennis-bezel" ? "round-bezel" : "round-prong";
  return p.cut as RiviereLink;
}

export const riviereModel = (key:RiviereLink) => "/models/rivieres/"+key+".bin";

export function riviereLayout(p:Product, lengthCm:number, totalCt:number|null) {
  const necklace = p.necklace;
  const base = riviereKey(p);
  const length = lengthCm*10;
  const claspTarget = necklace ? 6 : 4.8;
  const available = length-claspTarget;
  const mixed = Boolean(p.secondaryCut);
  const uniform = p.calibre?.diameterMm ?? (necklace?.style==="uniform" ? necklace.diameterMm : null);
  const centre = necklace?.style==="graduated" ? necklace.centreCt : null;
  const centreMm = centre ? 3*Math.cbrt(centre/specs["round-prong"].carats) : 0;
  function schedule(count:number) {
    const keys = Array.from({length:count},(_,i)=>mixed && i%2 ? "round-prong" as const : base);
    const weight = keys.reduce((sum,key)=>sum+specs[key].carats,0);
    const stoneScale = uniform ? uniform/specs[base].width : Math.cbrt((totalCt||3)/weight);
    return keys.map((key,i)=>{
      // A single centre stone, with a symmetrical fall to the 2 mm end links.
      const position = count===1 ? 0 : Math.abs((2*i)/(count-1)-1);
      const scale = centre ? (2+(centreMm-2)*(1-position)**3)/3 : stoneScale;
      return {key,scale,pitch:specs[key].pitch*scale};
    });
  }
  // Whole pairs for alternating stones, an odd count for graduated centres.
  const step = centre || mixed ? 2 : 1;
  let low = 0, high = Math.floor((Math.ceil(length/1.4)-3)/step);
  const candidate = (n:number) => (mixed ? 4 : 3) + n*step;
  const span = (links:StoneLink[])=>links.reduce((sum,link)=>sum+link.pitch,0);
  while (low<high) {
    const middle=Math.floor((low+high)/2);
    if (span(schedule(candidate(middle)))<available) low=middle+1;
    else high=middle;
  }
  const larger=schedule(candidate(low)), smaller=schedule(candidate(Math.max(0,low-1)));
  const links=Math.abs(span(smaller)-available)<Math.abs(span(larger)-available) ? smaller : larger;
  const occupied=span(links);
  const clasp=Math.min(claspTarget+2,Math.max(claspTarget-1.2,length-occupied));
  const spacing=(length-clasp)/occupied;
  const carats=links.reduce((sum,{key,scale})=>sum+specs[key].carats*scale**3,0);
  return {links,length,necklace:Boolean(necklace),clasp,spacing,carats};
}

export function riviereEstimate(p:Product,size:string,ct:number|null,lang:Lang) {
  const {links,carats}=riviereLayout(p,Number(size),ct);
  const value=carats.toLocaleString(lang,{maximumFractionDigits:2});
  if (lang==="fr") return links.length+" diamants · env. "+value+" ct au total";
  if (lang==="he") return links.length+" יהלומים · כ־"+value+" קראט בסך הכול";
  return links.length+" diamonds · approx. "+value+" ct total";
}
