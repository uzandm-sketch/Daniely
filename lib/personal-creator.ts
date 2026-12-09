import {atelierDesign, byId, cuts, golds, l, local, type Lang} from "./catalog";
import {diamondMeasurement, finishedMetalRatio, mountingGrams, standardShank, yellow14GramsPerMm3} from "./solitaire-cad";
import {referenceRingParts,splitRootAngle,splitShankAllowance} from "./ring-shanks";
import measurements from "./creator-mountings.json";

const mountings:Record<string,Record<string,{halfHead:number;volume:number}>>=measurements;
export const creatorName="personal creator";
export const creatorCuts=cuts.filter(([id])=>byId(id+"-plain") && mountings[id]);
export const creatorCarats=(cut:string)=>(byId(cut+"-plain")?.ct??[]).filter(ct=>mountings[cut]?.[String(ct)]);
export type Side="left"|"right";
export type CreatorPart=Side|"centre"|"band";
export const calibres=[1.2,1.3,1.4,1.5,1.6,1.7,1.8,1.9,2] as const;
export type Calibre=typeof calibres[number];
export const borderedCalibres=[1.2,1.5] as const;
export function supportsBorder(diameter:number) {return borderedCalibres.some(mm=>mm===diameter);}
export const headStyles=["plain","hiddenhalo","halo","doublehalo","bezelring"] as const;
export type HeadStyle=typeof headStyles[number];
export function headLabel(style:HeadStyle,lang:Lang) {
  const names:Record<HeadStyle,[string,string,string]>={
    plain:["Griffes","שיניים","Prongs"], hiddenhalo:["Halo caché","הילה נסתרת","Hidden halo"],
    halo:["Halo simple","הילה אחת","Single halo"], doublehalo:["Double halo","הילה כפולה","Double halo"],
    bezelring:["Serti clos","שיבוץ כוס","Full bezel"],
  };
  return l(lang,...names[style]);
}
export function sideSettingLabel(bordered:boolean,lang:Lang) {
  return bordered?l(lang,"Serti bordé","פאווה עם שוליים","Bordered pavé"):l(lang,"Pavé à grains","פאווה בשיבוץ גרגרים","Bead-set pavé");
}
export type Creation={
  cut:string; ct:number; gold:string; karat:14|18; size:number;
  calibre:Calibre; head?:HeadStyle; split?:boolean; bordered?:boolean; linked:boolean; left:number; right:number;
};
export const initialCreation:Creation={cut:"oval",ct:1,gold:"yellow",karat:14,size:54,calibre:1.2,linked:true,left:3,right:3};
type Geometry=Pick<Creation,"cut"|"ct"|"size"|"calibre"|"head"|"bordered"|"split">;
export function paveLayout(c:Geometry) {
  // Keep the existing edge and depth allowances as the melee diameter increases.
  const extra=c.calibre-1.2, width=standardShank.width+extra, thickness=standardShank.thickness+extra;
  const inner=c.size/(2*Math.PI), radius=inner+thickness+.035;
  // Reserve space beside the catalogue head, including both rows of a double halo.
  const haloReach=c.head==="doublehalo"?2.52:c.head==="halo"?1.44:c.head==="bezelring"?.36:0;
  const head=mountings[c.cut][String(c.ct)].halfHead+haloReach;
  const headAngle=Math.asin(Math.min(.98,(head+.08)/radius));
  // The adjustable single row begins where the fork merges into one shank.
  const start=c.split ? Math.max(splitRootAngle,headAngle) : headAngle;
  // Half a pitch at each end leaves one continuous pitch across the underside seam.
  const minimumPitch=2*Math.asin((c.calibre+.07)/(2*radius));
  const max=Math.floor((Math.PI-start)/minimumPitch);
  const step=(Math.PI-start)/max;
  return {width,thickness,inner,radius,start,step,max};
}
export function editCreation(old:Creation,patch:Partial<Geometry & Pick<Creation,"karat"|"gold">>):Creation {
  const next={...old,...patch};
  if(next.bordered && !supportsBorder(next.calibre)) delete next.bordered;
  const available=creatorCarats(next.cut);
  if(!available.includes(next.ct)) next.ct=available[0];
  const previous=paveLayout(old).max, max=paveLayout(next).max;
  for(const side of ["left","right"] as const) next[side]=old[side]===previous?max:Math.min(old[side],max);
  return next;
}
export function validStoredCreation(x:unknown):x is Creation {
  if(!x||typeof x!=="object") return false;
  const c=x as Creation;
  if(!creatorCuts.some(([id])=>id===c.cut) || !creatorCarats(c.cut).includes(c.ct) ||
     !golds.some(([id])=>id===c.gold) || ![14,18].includes(c.karat) ||
     !byId(c.cut+"-plain")?.size.includes(String(c.size)) || !Number.isInteger(c.size) ||
     (c.split!==undefined && typeof c.split!=="boolean") || !calibres.includes(c.calibre) || (c.head!==undefined && (!headStyles.includes(c.head) || !atelierDesign(c.cut+"-"+c.head))) ||
     (c.bordered!==undefined && (typeof c.bordered!=="boolean" || (c.bordered && !supportsBorder(c.calibre)))) || typeof c.linked!=="boolean" || (c.linked && c.left!==c.right)) return false;
  const {max}=paveLayout(c);
  return [c.left,c.right].every(n=>Number.isInteger(n) && n>=0 && n<=max);
}
export function validCreation(x:unknown):x is Creation {
  return validStoredCreation(x) && !x.split && !!byId(x.cut+"-"+(x.head??"plain"));
}
type LegacyCreation=Omit<Creation,"calibre"|"left"|"right"> & {
  band:"straight"|"crossed";left:{pave:number;accent:boolean};right:{pave:number;accent:boolean};
};
export function isLegacyCreation(x:unknown):x is LegacyCreation {
  if(!x||typeof x!=="object"||"calibre" in x) return false;
  const c=x as LegacyCreation;
  return ["straight","crossed"].includes(c.band) && [c.left,c.right].every(s=>s && typeof s.accent==="boolean" &&
    Number.isInteger(s.pave) && s.pave>=0 && s.pave<=8) &&
    validCreation({...c,calibre:1.2,left:c.left.pave,right:c.right.pave});
}
// Reopen old drafts and links using their compatible choices. Submitted legacy
// requests remain historical and are presented separately in the atelier.
export function restoreCreation(x:unknown):Creation|undefined {
  // Keep submitted quotes historical. Reopening a former split-shank draft
  // uses the single band, including full coverage when that was selected.
  if(validStoredCreation(x) && x.split !== undefined) {
    const {split, ...simple}=editCreation(x,{split:false});
    return validCreation(simple) ? simple : undefined;
  }
  if(validCreation(x)) return x;
  if(!isLegacyCreation(x)) return;
  return {cut:x.cut,ct:x.ct,gold:x.gold,karat:x.karat,size:x.size,calibre:1.2,linked:x.linked,left:x.left.pave,right:x.right.pave};
}
export function encodeCreation(c:Creation) {
  return new URLSearchParams({cut:c.cut,ct:String(c.ct),gold:c.gold,k:String(c.karat),size:String(c.size),
    mm:String(c.calibre),sym:c.linked?"1":"0",left:String(c.left),right:String(c.right),
    ...(c.head && c.head!=="plain"?{head:c.head}:{}),...(c.bordered?{border:"1"}:{})}).toString();
}
export function decodeCreation(query:string):Creation|undefined {
  const p=new URLSearchParams(query);
  if(!["0","1"].includes(p.get("sym")??"") || !["left","right"].every(k=>/^\d+$/.test(p.get(k)??""))) return;
  const core={cut:p.get("cut"),ct:Number(p.get("ct")),gold:p.get("gold"),karat:Number(p.get("k")),size:Number(p.get("size")),
    linked:p.get("sym")==="1",left:Number(p.get("left")),right:Number(p.get("right"))};
  if(p.has("border") && !["0","1"].includes(p.get("border")!)) return;
  if(p.has("split") && p.get("split")!=="1") return;
  const setting={...(p.has("split")?{split:true}:{}),...(p.has("head")?{head:p.get("head")}:{}),...(p.get("border")==="1"?{bordered:true}:{})};
  if(!p.has("split") && !p.has("mm") && !p.has("head") && !p.has("border") && p.has("band") && ["la","ra"].every(k=>["0","1"].includes(p.get(k)??"")))
    return restoreCreation({...core,band:p.get("band"),left:{pave:core.left,accent:p.get("la")==="1"},right:{pave:core.right,accent:p.get("ra")==="1"}});
  return restoreCreation({...core,...setting,calibre:Number(p.get("mm"))});
}
export function creationHref(c:Creation) {return "/#personal-creator?"+encodeCreation(c);}
export function creatorBand(c:Creation,lang:Lang) {
  if(c.split) return c.left||c.right ? l(lang,"Anneau dédoublé pavé","חישוק מפוצל עם פאווה","Pavé split shank") : l(lang,"Anneau dédoublé","חישוק מפוצל","Split shank");
  if(!c.left&&!c.right) return l(lang,"Anneau lisse","חישוק חלק","Plain band");
  if(c.left===paveLayout(c).max && c.right===c.left) return l(lang,"Pavage tour complet","פאווה היקפי מלא","Full-circle pavé");
  return l(lang,"Anneau pavé","חישוק פאווה","Pavé band");
}
export function creatorWeight(c:Creation) {
  const row=diamondMeasurement(c.cut,c.ct);
  const ref=row??diamondMeasurement("round",1)!;
  const alloy=c.karat===18?ref.yellow18:c.gold==="white"?ref.white14X1:ref.yellow14;
  const density=yellow14GramsPerMm3*alloy/ref.yellow14;
  const atSize=row?mountingGrams(row,String(c.size),c.gold,c.karat):
    density*(mountings[c.cut][String(c.ct)].volume+(c.size-54)*Math.PI*standardShank.width*standardShank.thickness/4);
  const {width,thickness,step,radius}=paveLayout(c);
  const shankVolume=(w:number,t:number)=>Math.PI*w*t/4*(c.size+Math.PI*t);
  const extraVolume=shankVolume(width,thickness)-shankVolume(standardShank.width,standardShank.thickness);
  const baseHead=referenceRingParts(byId(c.cut+"-plain")!)[1];
  const head=referenceRingParts(atelierDesign(c.cut+"-"+(c.head??"plain"))!)[1];
  const headGrams=(head-baseHead)*c.ct**(2/3)*alloy/ref.yellow14;
  // Two polished metal borders per paved length; only count the section above the original band.
  const borderVolume=c.bordered ? 2*.064*c.calibre**2*(c.left+c.right)*step*radius : 0;
  const splitGrams=c.split ? splitShankAllowance*(c.size/54)*alloy/ref.yellow14 : 0;
  return (atSize+(extraVolume+borderVolume)*density)*finishedMetalRatio+headGrams+splitGrams;
}
export function shankSummary(c:Creation,lang:Lang) {
  const {width,thickness}=paveLayout(c);
  const number=(n:number)=>n.toLocaleString(lang,{minimumFractionDigits:1,maximumFractionDigits:1});
  return [l(lang,"Largeur","רוחב","Width")+" "+number(width)+" mm",
    l(lang,"Épaisseur","עובי","Thickness")+" "+number(thickness)+" mm",
    l(lang,"Poids d’or estimé","משקל זהב משוער","Estimated gold weight")+" "+number(creatorWeight(c))+" g"];
}
export function creationDetails(c:Creation,lang:Lang) {
  const cut=local(cuts.find(([id])=>id===c.cut)!.slice(1),lang);
  const metal=local(golds.find(([id])=>id===c.gold)!.slice(1),lang);
  const side=(key:Side)=>(key==="left"?l(lang,"Gauche","שמאל","Left"):l(lang,"Droite","ימין","Right"))+" · "+c[key]+" × "+c.calibre.toLocaleString(lang)+" mm";
  return [cut+" · "+c.ct.toLocaleString(lang)+" ct",creatorBand(c,lang),metal+" "+c.karat+" K · "+l(lang,"Taille","מידה","Size")+" "+c.size,
    headLabel(c.head??"plain",lang),...(c.left+c.right?[sideSettingLabel(!!c.bordered,lang)]:[]),side("left"),side("right"),...shankSummary(c,lang)];
}
