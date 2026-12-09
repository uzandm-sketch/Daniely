import {fancyHalfCuts, fancyHalfCut, fancyHalfId, fancyHalfNames, fancyHalfMeasure, fancyHalfMeasures} from "./fancy-half";
import {floralRing} from "./floral-ring";
import {tennisEmeraldRoundId} from "./tennis-emerald-round";
import {emeraldTrilogyId, isTrilogy, trilogyDesigns, trilogyDefault, trilogyWeights} from "./emerald-trilogy";
import {halfBandId,halfBandDiameters,halfBandSize,halfBandSizes,halfBandMetalAllowed} from "./half-band";
import {fancyHaloModels, fancyHaloPendant} from "./fancy-halo-pendants";
import {cataloguePieceId, ovalHaloModels, ovalHaloPendant, roundHaloWeights, roundHaloId, roundHaloModels, roundHaloPendant} from "./round-halo-pendants";
import pendantDimensions from "./pendant-dimensions.json";
import heartDimensions from "./heart-b-dimensions.json";
import cushionSides from "./cushion-sides.json";
import {referenceRingParts} from "./ring-shanks";
import {solitaireMeasurement, metalRetailPerGram, metalPriceAdjustment} from "./solitaire-cad";
import {roundSolitaireId, roundPricesAt54} from "./round-solitaire";
import {ovalSolitaireId} from "./oval-solitaire";
import {modelNumbers} from "./model-numbers";
import {settings,type Setting} from "./settings";
export type Lang = "fr"|"he"|"en";
export type Category = "eternity"|"necklace"|"u-half"|"plain"|"pave"|"halo"|"halopave"|"hiddenhalo"|"pendanthalo"|"pendant"|"tennis"|"ear"|"signature"|"bezelring"|"bezelpendant"|"chainbracelet";
export type TennisMount = "prong"|"bezel";
export type TennisCalibre = {diameterMm:number; mount:TennisMount};
export type NecklaceDesign = {style:"uniform"; diameterMm:number} | {style:"graduated"; endDiameterMm:2; centreCt:number};
export type StudStyle = "prong"|"martini"|"bezel"|"halo";
export type Product = {id:string; category:Category; setting?:Setting; name:string; he:string; en:string; cut:string; secondaryCut?:string; defaultGold?:string; totalWeight?:boolean; calibre?:TennisCalibre; necklace?:NecklaceDesign; stud?:StudStyle; description?:string[]; price:number|null; ct:number[]; size:string[]};
export const l=(lang:Lang,fr:string,he:string,en:string)=>lang==="fr"?fr:lang==="he"?he:en;
export const cuts=[
 ["round","Rond","עגול","Round"],["oval","Ovale","אובל","Oval"],["pear","Poire","טיפה","Pear"],["marquise","Marquise","מרקיזה","Marquise"],["emerald","Émeraude","אמרלד","Emerald"],["princess","Princesse","פרינסס","Princess"],["asscher","Asscher","אשר","Asscher"],["radiant","Radiant","רדיאנט","Radiant"],["cushion","Coussin","קושן","Cushion"],["heart","Cœur","לב","Heart"]
];
export const catalogueCuts=[...cuts,["baguette","Baguette","בגט","Baguette"]];
export const cats:Record<Category,string[]>={
 eternity:["Alliances éternité tour complet","טבעות איטרניטי מלאות","Full eternity rings"],
 necklace:["Colliers rivière","שרשראות טניס","Tennis necklaces"],
 "u-half":["Demi-alliances","טבעות חצי איטרניטי","Half-eternity rings"],
 chainbracelet:["Bracelets sur chaîne","צמידי שרשרת","Chain bracelets"],
 signature:["Bagues signature","טבעות הדגל","Signature rings"],
 bezelring:["Bagues serti clos","טבעות בשיבוץ כוס","Bezel rings"],
 bezelpendant:["Pendentifs serti clos","תליונים בשיבוץ כוס","Bezel pendants"],
 pave:["Anneaux sertis","טבעות עם יהלומי צד","Diamond-set bands"],
 halo:["Solitaires halo","טבעות הילה","Halo rings"],
 halopave:["Halo & anneau serti","הילה ויהלומי צד","Halo & diamond-set band"],
 hiddenhalo:["Halo caché","הילה נסתרת","Hidden halo"],
 pendanthalo:["Pendentifs halo","תליוני הילה","Halo pendants"],
 plain:["Solitaires","סוליטרים","Solitaires"],pendant:["Pendentifs","תליונים","Pendants"],tennis:["Bracelets rivière","צמידי טניס","Tennis bracelets"],ear:["Boucles d’oreilles","עגילים","Earrings"]};
export const golds=[["yellow","Or jaune","זהב צהוב","Yellow gold"],["white","Or blanc","זהב לבן","White gold"],["rose","Or rose","זהב ורוד","Rose gold"]];
export const local=(values:readonly string[],lang:Lang)=>values[lang==="fr"?0:lang==="he"?1:2];
export const catName=(c:Category,lang:Lang)=>local(cats[c],lang);
export function money(amount:number|null, lang:Lang) {
  if (amount===null) return l(lang,"Sur devis","בהצעת מחיר","On request");
  const locale={fr:"fr-FR",he:"he-IL",en:"en-IL"}[lang];
  return new Intl.NumberFormat(locale,{style:"currency",currency:"ILS",maximumFractionDigits:0}).format(amount);
}
export type PendantBack = "open" | "closed";
export function pendantBackLabel(back: PendantBack = "open", lang: Lang) {
  return back === "closed"
    ? l(lang,"Dos fermé · DANIELY gravé en arc","גב סגור · חריטת DANIELY בקשת","Closed back · arched DANIELY engraving")
    : l(lang,"Dos ouvert","גב פתוח","Open back");
}
export function bezelPendantCut(id: string) {
  return id.endsWith("-bezelpendant") ? id.slice(0, -"-bezelpendant".length) : undefined;
}
export const marquisePendantId = "pendant-marquise";
export const duoPendantId = "pendant-duo";
const solitairePendantId = (cut: string) => cut === "marquise" ? marquisePendantId : "pendant-solitaire-" + cut;
const pendantCuts = new Map(cuts.map(([cut]) => [solitairePendantId(cut), cut]));
export const solitairePendantCut = (id: string) => pendantCuts.get(id);
const sizes=Array.from({length:21},(_,i)=>String(45+i));
const prem=[0,100,150,200,150,100,250,200,100,250];
const designs:Product[]=(["plain","pave"] as const).flatMap(category=>cuts.map(([id,fr,he,en],i)=>({id:id+"-"+category,category,name:category==="plain"?"Solitaire "+(id==="round"?"rond":fr):"Pavé "+fr,he:(category==="plain"?"סוליטר ":"טבעת פאווה ")+he,en:en+(category==="plain"?" solitaire":" pavé"),cut:id,price:category==="plain"&&id==="round"?roundPricesAt54[1]:(category==="plain"?2199:2799)+prem[i],ct:category==="plain" && (id==="round" || id==="oval") ? [1,1.5,2,3,4] : [1,1.5,2,3],size:sizes})));
function add(id:string,category:Category,name:string,he:string,en:string,cut:string,price:number,ct:number[],size:string[]){designs.push({id,category,name,he,en,cut,price,ct,size})}
designs.push({
  id:duoPendantId, category:"pendant", cut:"emerald", secondaryCut:"pear", totalWeight:true,
  name:"Collier Toi & Moi · Émeraude et Poire", he:"שרשרת את ואני · אמרלד וטיפה", en:"Toi & Moi necklace · Emerald and Pear",
  defaultGold:"yellow", price:null, ct:[3.75], size:["40","42","45"],
  description:[
    "À gauche, quatre griffes encadrent un diamant taille émeraude de 2,40 ct (9,57 × 6,51 mm). À droite, un diamant poire de 1,35 ct (9,72 × 6,15 mm) s’incline vers lui, maintenu par trois griffes. La chaîne rejoint les deux anneaux latéraux de la monture ajourée.",
    "משמאל, ארבע שיניים אוחזות ביהלום בחיתוך אמרלד במשקל 2.40 קראט (9.57 × 6.51 מ״מ). מימין, יהלום טיפה במשקל 1.35 קראט (9.72 × 6.15 מ״מ) נוטה לעברו ומוחזק בשלוש שיניים. השרשרת מתחברת לשתי הטבעות שבצידי בית האבן הפתוח.",
    "On the left, four prongs hold a 2.40 ct emerald-cut diamond (9.57 × 6.51 mm). A 1.35 ct pear (9.72 × 6.15 mm) tilts towards it on the right, secured by three prongs. The chain connects to the two side loops of the open setting."
  ]
});
designs.push({
  id:marquisePendantId, category:"pendant", name:"Pendentif marquise", he:"תליון מרקיזה", en:"Marquise pendant",
  cut:"marquise", defaultGold:"white", price:null, ct:[1,1.5,2,3,4], size:["40","42","45"],
  description:[
    "Six griffes rabattues sur la couronne maintiennent le diamant marquise. De chaque côté, le dernier maillon de la chaîne forçat de 1,10 mm est soudé au flanc du chaton, sous le feuilletis. Le maillon suivant reste articulé.",
    "שש שיניים חובקות את כתר יהלום המרקיזה. החוליה האחרונה בכל צד של שרשרת החוליות האובליות, ברוחב 1.10 מ״מ, מולחמת לדופן בית האבן מתחת לחגורת היהלום. החוליה הבאה נשארת חופשית לנוע.",
    "Six prongs fold onto the crown of the marquise diamond. On each side, the last link of the 1.10 mm cable chain is soldered to the side of the setting, just below the girdle. The next link moves freely."
  ]
});
for (const [cut, fr, he, en] of cuts) {
  if (cut === "marquise") continue;
  designs.push({
    id: solitairePendantId(cut), category: "pendant", cut,
    name: "Pendentif " + (cut === "asscher" ? fr : fr.toLocaleLowerCase("fr")),
    he: "תליון " + he, en: en + " pendant",
    defaultGold: "white", price: null, ct: [1, 1.5, 2, 3, 4], size: ["40", "42", "45"],
    description: cut === "oval" ? [
      "Quatre griffes maintiennent le diamant ovale. De profil, deux fines ceintures dessinent un chaton ajouré. Le dernier maillon de chaque brin de chaîne forçat est soudé à une griffe supérieure.",
      "ארבע שיניים אוחזות ביהלום האובלי. במבט מהצד נראות שתי מסגרות דקות בבית האבן הפתוח. החוליה האחרונה בכל צד של השרשרת מולחמת לאחת משתי השיניים העליונות.",
      "Four prongs hold the oval diamond. Two slim rails frame the open gallery. The last link on each side of the cable chain is soldered to an upper prong."
    ] : [
      "Le dernier maillon de chaque brin de chaîne forçat est soudé à une griffe supérieure. Les griffes pointues se rabattent sur la couronne et laissent sa culasse visible de profil.",
      "החוליה האחרונה בכל צד של השרשרת מולחמת לשן עליונה. קצות השיניים המחודדים חובקים את כתר היהלום, וחלקו התחתון נראה מהצד.",
      "The last link on each side of the gold cable chain is soldered to an upper prong. The tapered claws fold over the crown and the open gallery reveals its pavilion in profile."
    ]
  });
}
for (const model of fancyHaloModels) {
  const [, fr, he, en] = cuts.find(([cut]) => cut === model.cut)!;
  const tight = model.style === "tight";
  designs.push({
    id: model.id, category: "pendanthalo", cut: model.cut, price: null,
    name: `Pendentif halo ${fr} · ${tight ? "serré" : "avec jour"}`,
    he: `תליון הילה ${he} · ${tight ? "צמודה" : "מרווחת"}`,
    en: `${en} halo pendant · ${tight ? "close" : "spaced"}`,
    ct: roundHaloWeights, size: ["40", "42", "45"],
    description: [
      "Un rang de brillants suit le contour du diamant central. La hauteur du panier ajouré suit la profondeur de la culasse. La chaîne Forza rejoint les deux côtés du chaton.",
      "שורת יהלומים עגולים עוקבת אחר צורת היהלום המרכזי. גובה בית האבן הפתוח מותאם לעומק היהלום. שרשרת פורצה מתחברת לשני צדדיו.",
      "A single row of round brilliants follows the centre diamond. The open basket follows the depth of its pavilion. A Forza chain joins each side.",
    ],
  });
}
for (const model of ovalHaloModels) {
  const tight = model.style === "tight";
  designs.push({
    id: model.id, category: "pendanthalo", cut: "oval", price: null,
    name: tight ? "Pendentif ovale · halo serré" : "Pendentif ovale · halo avec jour",
    he: tight ? "תליון אובלי · הילה צמודה" : "תליון אובלי · הילה מרווחת",
    en: tight ? "Oval pendant · close halo" : "Oval pendant · spaced halo",
    ct: roundHaloWeights, size: ["40", "42", "45"],
    description: [
      "Quatre griffes maintiennent le diamant ovale. Un rang de brillants ronds de 1,25 mm suit son contour. La chaîne Forza de 1,3 mm rejoint le chaton de chaque côté.",
      "ארבע שיניים אוחזות ביהלום האובלי. שורת יהלומים עגולים בקוטר 1.25 מ״מ מקיפה אותו. שרשרת פורצה ברוחב 1.3 מ״מ מתחברת לשני צדי בית האבן.",
      "Four prongs hold the oval diamond. A row of 1.25 mm round brilliants follows its outline. A 1.3 mm Forza chain joins each side of the setting.",
    ],
  });
}
for (const model of roundHaloModels) {
  const tight = model.style === "tight";
  const fr = model.ct.toLocaleString("fr");
  const frStyle = tight ? "halo serré" : "halo espacé";
  const heStyle = tight ? "הילה צמודה" : "הילה מרווחת";
  const enStyle = tight ? "Close halo" : "Spaced halo";
  const chain = [
    "La chaîne Forza de 1,3 mm se fixe au dos du chaton, à 10 h et à 2 h.",
    "שרשרת פורצה ברוחב 1.3 מ״מ מתחברת לגב בית האבן בשעות 10 ו־2.",
    "The 1.3 mm Forza chain attaches behind the setting at ten and two o’clock.",
  ];
  designs.push({
    id: model.id, category: "pendanthalo", cut: "round", price: null,
    name: `Pendentif rond · ${frStyle} · ${fr} ct`,
    he: `תליון עגול · ${heStyle} · ${model.ct} קראט`,
    en: `Round pendant · ${enStyle} · ${model.ct} ct`,
    ct: [model.ct], size: ["40", "42", "45"],
    description: [
      `Quatre griffes maintiennent le brillant central. Un halo de ${model.stones} diamants ronds de 1,25 mm l’entoure, avec ${tight ? "0,10" : "0,50"} mm entre les rondistes. ${chain[0]}`,
      `ארבע שיניים אוחזות ביהלום המרכזי. סביבו ${model.stones} יהלומים עגולים בקוטר 1.25 מ״מ, במרווח של ${tight ? "0.10" : "0.50"} מ״מ בין חגורות האבנים. ${chain[1]}`,
      `Four prongs hold the centre brilliant. A halo of ${model.stones} round 1.25 mm diamonds surrounds it, with ${tight ? "0.10" : "0.50"} mm between the girdles. ${chain[2]}`,
    ],
  });
}
add("pendant-round","pendant","Pendentif Lumière","תליון לומייר","Lumière pendant","round",1549,[0.5,1,1.5],["40","42","45"]);
add("pendant-pear","pendant","Pendentif Goutte","תליון טיפה","Goutte pendant","pear",1699,[0.5,1,1.5],["40","42","45"]);
add("pendant-emerald","pendant","Pendentif Degré","תליון מדרגות","Degré pendant","emerald",1749,[0.5,1,1.5],["40","42","45"]);
add("tennis-prong","tennis","Rivière Épure","צמיד טניס אפור","Épure tennis bracelet","round",5499,[3,5],["15","16","17","18","19","20"]);
add("tennis-bezel","tennis","Rivière Serti Clos","צמיד טניס בשיבוץ כוס","Bezel tennis bracelet","round",5999,[3,5],["15","16","17","18","19","20"]);
export const isDiamondBand=(p:Pick<Product,"category">)=>p.category==="eternity"||p.category==="u-half";
export const isRetiredUBand=(id:string)=>cuts.some(([cut])=>cut!=="round"&&cut!=="oval"&&id===cut+"-u-half");
export const ringStoneWidths = [2, 2.3, 2.5, 2.7, 3, 3.2, 3.5, 3.75, 4, 4.25, 4.5, 5];
export type BandMeasure = {stoneWidthMm:number;stoneLengthMm?:number};
const ovalPairs=[
  [3,2],[3.5,2.3],[3.5,2.5],[4,2.7],[4,3],[4.5,3.2],[5,3],[5,3.5],
  [5.5,3.75],[5.5,4],[6,4],[6,4.25],[6.5,4.5],[7,5],
];
const ovalMeasures:BandMeasure[]=ovalPairs.map(([stoneLengthMm,stoneWidthMm])=>({stoneLengthMm,stoneWidthMm}));
const roundMeasures:BandMeasure[]=ringStoneWidths.map(stoneWidthMm=>({stoneWidthMm}));
export const bandMeasures=(cut:string)=>cut==="oval"?ovalMeasures:roundMeasures;
export function bandMeasure(cut:string,width?:number,length?:number):BandMeasure {
  const options=bandMeasures(cut);
  return options.find(m=>m.stoneWidthMm===width&&m.stoneLengthMm===length)
    ?? options.find(m=>m.stoneWidthMm===width) ?? options[0];
}
export function formatMeasure(width:number,length:number|undefined,lang:Lang){
  return (length!==undefined?length.toLocaleString(lang)+" × ":"")+millimetres(width,lang);
}
export function solitaireDimensions(id: string, ct: number | null, lang: Lang) {
  const halo = roundHaloPendant(id);
  if (halo && ct !== null) {
    const size = roundHaloPendant(roundHaloId(halo.style,ct));
    if (size) return "Ø " + millimetres(size.diameter, lang);
  }
  const fancy = fancyHaloPendant(id);
  if (fancy) return solitaireDimensions(solitairePendantId(fancy.cut), ct, lang);
  if (id === marquisePendantId && ct !== null) {
    const scale = Math.cbrt(ct / 2.05);
    const mm = (value:number) => (value * scale).toLocaleString(lang,{minimumFractionDigits:2,maximumFractionDigits:2});
    return "≈ " + mm(14.78) + " × " + mm(6.32) + " mm";
  }
  const pendantCut = ovalHaloPendant(id) ? "oval" : solitairePendantCut(id);
  if (pendantCut && ct !== null) {
    const dimensions: Record<string, Record<string, number[]>> = pendantDimensions;
    const size = dimensions[pendantCut]?.[String(ct)];
    if (size) {
      const [length, width] = size.map(mm => Number(mm.toFixed(2)));
      return "≈ " + (pendantCut === "round" ? millimetres(width, lang) : formatMeasure(width, length, lang));
    }
  }
  if (id === "heart-plain" && ct !== null) {
    const sizes: Record<string,{widthMm:number;lengthMm:number}> = heartDimensions;
    const stone = sizes[String(ct)];
    if (stone) return "≈ " + formatMeasure(stone.widthMm, stone.lengthMm, lang);
  }
  if (id === "cushion-plain" && ct !== null) {
    const sides: Record<string, number> = cushionSides;
    const side = sides[String(ct)];
    if (side) return "≈ " + formatMeasure(side, side, lang);
  }
  const row = solitaireMeasurement(id, ct);
  if (!row) return undefined;
  return id === roundSolitaireId ? millimetres(row.widthMm, lang) : formatMeasure(row.widthMm, row.lengthMm, lang);
}
export const atelierDesign=(id:string)=>designs.find(p=>p.id===id);
export function archivedProductName(id:string) {
  if(isRetiredUBand(id))return "Demi-alliance en U · "+cuts.find(([cut])=>id===cut+"-u-half")![1];
  const product=atelierDesign(id);
  if(product)return modelNumbers[id] ? label(product,"fr") : product.name;
  return modelNumbers[id] ? "N° "+modelNumbers[id]+" · "+id : id;
}
export const tennisDiameters = [2,2.5,3,3.5,4,4.5,5];
export const tennisMounts: TennisMount[] = ["prong","bezel"];
export const tennisMountLabel = (mount:TennisMount,lang:Lang) => mount==="prong"
  ? l(lang,"Quatre griffes","ארבע שיניים","Four prongs")
  : l(lang,"Serti clos","שיבוץ כוס","Full bezel");
export const tennisCalibreId = (mount:TennisMount,mm:number) => "tennis-"+mount+"-"+Math.round(mm*10);
export const millimetres = (mm:number,lang:Lang) => mm.toLocaleString(lang)+l(lang," mm"," מ״מ"," mm");
export const necklaceDiameters = Array.from({length:13}, (_,i) => (8+i)/4);
export const necklaceCentres = [0.40, 0.50, 0.70, 0.90, 1, 1.50, 2, 3, 4];
export const necklaceId = (design:NecklaceDesign) => {
  const value=design.style==="uniform"?design.diameterMm:design.centreCt;
  return "necklace-"+design.style+"-"+String(Math.round(value*100)).padStart(3,"0");
};
export const carats = (ct:number,lang:Lang) => ct.toLocaleString(lang,{minimumFractionDigits:2,maximumFractionDigits:2})+" ct";
export function necklaceLabel(design:NecklaceDesign,lang:Lang) {
  if(design.style==="uniform")return l(lang,"Collier rivière uniforme","שרשרת טניס אחידה","Uniform tennis necklace")+" · "+millimetres(design.diameterMm,lang);
  const centre=carats(design.centreCt,lang);
  return l(lang,"Collier rivière dégradé · centre "+centre,"שרשרת טניס מדורגת · "+centre+" במרכז","Graduated tennis necklace · "+centre+" centre");
}
const necklaces:NecklaceDesign[]=[
  ...necklaceDiameters.map(diameterMm=>({style:"uniform" as const,diameterMm})),
  ...necklaceCentres.map(centreCt=>({style:"graduated" as const,endDiameterMm:2 as const,centreCt})),
];
for(const necklace of necklaces){
  designs.push({id:necklaceId(necklace),category:"necklace",cut:"round",necklace,price:null,ct:[],size:["40","42","45"],
    name:necklaceLabel(necklace,"fr"),he:necklaceLabel(necklace,"he"),en:necklaceLabel(necklace,"en")});
}
for (const diameterMm of tennisDiameters) {
  for (const mount of tennisMounts) {
    const prong=mount==="prong";
    designs.push({
      id:tennisCalibreId(mount,diameterMm),category:"tennis",cut:"round",calibre:{diameterMm,mount},
      name:"Rivière "+(prong?"quatre griffes":"serti clos")+" · "+millimetres(diameterMm,"fr"),
      he:"צמיד טניס "+(prong?"ארבע שיניים":"בשיבוץ כוס")+" · "+millimetres(diameterMm,"he"),
      en:(prong?"Four-prong":"Full-bezel")+" tennis bracelet · "+millimetres(diameterMm,"en"),
      price:null,ct:[],size:["15","16","17","18","19","20"],
    });
  }
}
designs.push({
  id:tennisEmeraldRoundId, category:"tennis", cut:"emerald", secondaryCut:"round",
  name:"Bracelet Tennis Émeraude & Brillant", he:"צמיד טניס אמרלד ובריליאנט", en:"Emerald & Brilliant Tennis Bracelet",
  description:["Un diamant taille émeraude de 4 × 3 mm alterne avec un brillant rond de 3 mm. Quatre griffes arrondies maintiennent chaque pierre dans un chaton bas et ajouré. Les maillons sont articulés.",
    "יהלום בחיתוך אמרלד בגודל 4 × 3 מ״מ ויהלום בריליאנט עגול בקוטר 3 מ״מ משובצים לסירוגין. ארבע שיניים מעוגלות אוחזות בכל אבן בבית אבן נמוך ופתוח, על חוליות מפרקיות.",
    "A 4 × 3 mm emerald-cut diamond alternates with a 3 mm round brilliant. Four rounded prongs secure each stone in a low, open basket on articulated links."],
  defaultGold:"yellow", price:null, ct:[], size:["15","16","17","18","19","20"],
});
const fancyBracelets = [
  {
    id: "tennis-oval", cut: "oval",
    names: ["Rivière Ovale", "צמיד טניס אובל", "Oval tennis bracelet"],
    description: ["Une succession de diamants ovales dessine une ligne souple autour du poignet. Les griffes courtes dégagent le contour de chaque pierre.",
      "יהלומים אובליים יוצרים קו גמיש סביב פרק היד. שיניים קצרות משאירות את קווי המתאר של כל אבן גלויים.",
      "A continuous line of oval diamonds wraps around the wrist. Short prongs leave each stone’s outline visible."],
  },
  {
    id: "tennis-marquise", cut: "marquise",
    names: ["Rivière Marquise", "צמיד טניס מרקיזה", "Marquise tennis bracelet"],
    description: ["Les diamants marquise se suivent pointe à pointe. Chaque chaton s’articule avec le suivant pour accompagner le mouvement du poignet.",
      "יהלומי מרקיזה ערוכים חוד אל חוד. החיבור הגמיש בין בתי האבן מאפשר לצמיד לעקוב אחר תנועת פרק היד.",
      "Marquise-cut diamonds meet tip to tip. Each setting articulates with the next so the bracelet moves with the wrist."],
  },
  {
    id: "tennis-pear", cut: "pear",
    names: ["Rivière Poire", "צמיד טניס טיפה", "Pear-cut tennis bracelet"],
    description: ["Une ligne de diamants poire alterne courbes et pointes. Les chatons articulés laissent chaque goutte suivre le poignet.",
      "קו רציף של יהלומים בחיתוך טיפה משלב קימורים וחודים. בתי האבן המחוברים נעים עם פרק היד.",
      "Pear-shaped diamonds form a line of curves and points. The articulated settings let each drop follow the wrist."],
  },
  {
    id: "tennis-emerald", cut: "emerald",
    names: ["Rivière Taille Émeraude", "צמיד טניס בחיתוך אמרלד", "Emerald-cut tennis bracelet"],
    description: ["Les larges facettes en gradins des diamants taille émeraude renvoient la lumière par plans successifs. Leurs angles coupés rythment la ligne du bracelet.",
      "פאות המדרגה הרחבות של יהלומים בחיתוך אמרלד מחזירות אור במישורים מדורגים. הפינות הקטומות חוזרות לאורך הצמיד.",
      "The broad step facets of emerald-cut diamonds reflect light in planes. Their clipped corners repeat along the bracelet."],
  },
  {
    id: "tennis-marquise-round", cut: "marquise", secondaryCut: "round",
    names: ["Rivière Marquise & Brillant", "צמיד טניס מרקיזה ועגול", "Marquise and round tennis bracelet"],
    description: ["Un brillant rond ponctue chaque intervalle entre deux marquises. L’alternance des formes dessine une rivière fine et articulée.",
      "בין כל שני יהלומי מרקיזה משובץ יהלום עגול. החיתוכים המתחלפים יוצרים צמיד עדין וגמיש.",
      "A round brilliant sits between each pair of marquise diamonds, creating a slender, articulated line of alternating cuts."],
  },
];
for (const {names, ...design} of fancyBracelets) {
  designs.push({...design, category:"tennis", name:names[0], he:names[1], en:names[2],
    price:null, ct:[3,5], size:["15","16","17","18","19","20"]});
}
add("studs","ear","Puces Éclat","עגילי אקלה","Éclat studs","round",1849,[1,1.5,2],["—"]);
add("hoops","ear","Créoles Ligne","חישוקי לין","Ligne hoops","round",1999,[0.5],["—"]);
const studStyles:StudStyle[]=["prong","bezel","halo"];
export const isSolitaireStud = (id:string) => id === "round-stud-martini" || id.endsWith("-stud-prong");
export const studStyleLabel=(style:StudStyle,lang:Lang)=>({
  prong:l(lang,"À griffes","שיבוץ שיניים","Prong setting"),
  martini:l(lang,"Martini","מרטיני","Martini"),
  bezel:l(lang,"Serti clos","שיבוץ כוס","Full bezel"),
  halo:l(lang,"Halo simple","הילה אחת","Single halo"),
})[style];
export const studId=(cut:string,style:StudStyle)=>cut+"-stud-"+style;
export function studWeight(ct:number,lang:Lang){
  const each=carats(ct,lang),both=carats(ct*2,lang);
  return l(lang,each+" par pierre · "+both+" les deux centrales",each+" לכל אבן · "+both+" לשתי המרכזיות",each+" per stone · "+both+" for both centres");
}
const studCentreWeights = [1, 1.5, 2, 2.5, 3];
for(const family of studStyles){
  for(const [cut,fr,he,en] of cuts){
    const stud = family === "prong" && cut === "round" ? "martini" : family;
    designs.push({id:studId(cut,stud),category:"ear",cut,stud,
      name:(stud==="prong" ? "Puces à griffes" : "Puces "+studStyleLabel(stud,"fr"))+" · "+fr,he:"עגילים צמודים "+studStyleLabel(stud,"he")+" · "+he,
      en:en+" "+studStyleLabel(stud,"en")+" studs",price:null,ct:studCentreWeights,size:["—"]});
  }
}
export const isRing=(p:Product)=>["plain","pave","halo","halopave","hiddenhalo","bezelring","signature","u-half","eternity"].includes(p.category);
export const isPendant=(p:Pick<Product,"category">)=>["pendant","pendanthalo","bezelpendant"].includes(p.category);
export const isBracelet=(p:Pick<Product,"category">)=>p.category==="tennis"||p.category==="chainbracelet";
export const totalWeight=(p:Product)=>p.totalWeight||p.category==="necklace"||isDiamondBand(p)||p.category==="ear"||p.category==="tennis";
const signature = {category:"signature",price:null,size:sizes} as const;
designs.push(
  {...signature, id:floralRing.id, name:"Bague Liane", he:"טבעת גפן", en:"Vine ring", cut:"round",
    size:[floralRing.size], ct:[floralRing.totalCt], totalWeight:true, defaultGold:"yellow",
    description:[
      "Deux lianes d’or s’entrecroisent sur les épaules de l’anneau. Entre leurs feuilles sculptées, quatre brillants de 1,50 mm accompagnent le diamant central de 5 mm, serti à six griffes. Le centre pèse environ 0,47 ct et les quatre diamants d’accompagnement environ 0,05 ct ensemble. En taille 53, le motif mesure 6,90 mm de large et la tête culmine à 7,45 mm au-dessus du doigt. À la base, l’anneau mesure 2,20 mm de large sur 1,50 mm d’épaisseur.",
      "שני שריגי זהב משתלבים בכתפי הטבעת. בין העלים המגולפים משובצים ארבעה יהלומים עגולים בקוטר 1.50 מ״מ. במרכז יהלום בקוטר 5 מ״מ, האחוז בשש שיניים. משקל היהלום המרכזי כ־0.47 קראט ומשקל ארבעת יהלומי הצד יחד כ־0.05 קראט. במידה 53 רוחב העיטור 6.90 מ״מ וגובה השיבוץ מעל האצבע 7.45 מ״מ. רוחב תחתית החישוק 2.20 מ״מ ועוביה 1.50 מ״מ.",
      "Two gold vines intertwine along the shoulders. Four 1.50 mm round brilliants sit between carved leaves, while six prongs hold the 5 mm centre diamond. The centre weighs about 0.47 ct and the four accents together weigh about 0.05 ct. In EU size 53, the motif measures 6.90 mm across and the setting rises 7.45 mm above the finger. The band is 2.20 mm wide and 1.50 mm thick at the base."
    ]},
  {...signature, id:emeraldTrilogyId, cut:"emerald", defaultGold:"white", ct:trilogyWeights,
    name:"Trilogie taille émeraude et demi-lunes", he:"טרילוגיה בחיתוך אמרלד וחצאי ירח", en:"Emerald-cut and half-moon trilogy",
    description:["Quatre griffes d’angle retiennent le diamant taille émeraude. Chaque épaule remonte jusqu’à une griffe courte en croissant, centrée sur le bord bombé de la demi-lune.",
      "ארבע שיניים פינתיות אוחזות ביהלום בחיתוך אמרלד. כל כתף עולה עד לשן סהר קצרה במרכז הקצה המעוגל של יהלום חצי הירח.",
      "Four corner claws secure the emerald-cut diamond. Each shoulder rises into a short crescent claw centred on the curved edge of the half-moon diamond."]},
  ...trilogyDesigns.map(({id,cut,names,description}) => ({...signature, id, cut, defaultGold:"yellow",
    name:names[0], he:names[1], en:names[2], description, ct:trilogyWeights})),
  {...signature, id:"trilogy-halfmoon", name:"Trilogie Demi-lunes", he:"טרילוגיית חצאי ירח", en:"Half-moon trilogy", cut:"oval", ct:[1.5],
    description:["Un ovale de 1,50 ct est serti dans l’axe du doigt. Deux diamants demi-lunes de 0,20 ct chacun épousent ses flancs, soit 1,90 ct au total sur un anneau d’or poli.",
      "יהלום אובלי של 1.50 קראט משובץ לאורך האצבע. לצידיו שני יהלומי חצי ירח של 0.20 קראט כל אחד, וביחד 1.90 קראט על חישוק זהב מלוטש.",
      "A 1.50 ct oval sits along the finger. A 0.20 ct half-moon diamond nestles against each side, bringing the total to 1.90 ct on a polished gold band."]},
  {...signature, id:"tulip-solitaire", name:"Solitaire Tulipe", he:"סוליטר טוליפ", en:"Tulip solitaire", cut:"round", ct:[1,1.5,2,3],
    description:["Six griffes en forme de pétales se croisent sous le brillant rond. La vue de profil révèle les ouvertures entre les pétales, au-dessus de l’anneau lisse.",
      "שש שיניים בצורת עלי כותרת מצטלבות מתחת ליהלום העגול. במבט מהצד נראים המרווחים בין עלי הכותרת מעל החישוק החלק.",
      "Six petal-shaped prongs cross beneath the round brilliant. The side view reveals the open spaces between the petals above the smooth band."]},
  {...signature, id:"toi-moi", name:"Toi & Moi", he:"את ואני", en:"Toi & Moi", cut:"pear", secondaryCut:"emerald", defaultGold:"rose", totalWeight:true, ct:[1.5],
    description:["Une poire de 0,75 ct s’incline vers un diamant taille émeraude de 0,75 ct. Les deux extrémités de l’anneau ouvert portent chacune une pierre, pour un total de 1,50 ct.",
      "יהלום טיפה של 0.75 קראט נוטה לעבר יהלום בחיתוך אמרלד של 0.75 קראט. כל קצה של החישוק הפתוח נושא אבן אחת, במשקל כולל של 1.50 קראט.",
      "A 0.75 ct pear leans toward a 0.75 ct emerald-cut diamond. Each end of the open bypass band carries one stone, for a total of 1.50 ct."]},
);
for (const key of Object.keys(settings) as Setting[]) {
 const design=settings[key];
 for (const [i,[cut,fr,he,en]] of cuts.entries()){
   if(isDiamondBand(design)&&cut!=="round"&&cut!=="oval")continue;
   if(key==="doublependant"&&!["round","oval","pear"].includes(cut))continue;
   const pendant=isPendant(design);
   const bracelet=design.category==="chainbracelet";
   const [name, hebrewName, englishName] = key === "channel"
     ? [`Solitaire ${cut === "asscher" ? fr : fr.toLowerCase()} · ${design.names[0]}`,
        `סוליטר ${he} · ${design.names[1]}`,
        `${en} solitaire · ${design.names[2]}`]
     : [design.names[0]+" · "+fr, design.names[1]+" · "+he, en+" "+design.names[2]];
   designs.push({
     id:cut+"-"+key,category:design.category,setting:key,cut,
     name,he:hebrewName,en:englishName,
     price:design.base===null?null:design.base+prem[i],ct:key==="bezelpendant"?[1,1.5,2,3,4]:isDiamondBand(design)?[]:bracelet?(key==="chainprong"?[1]:studCentreWeights):pendant?[0.5,1,1.5]:[1,1.5,2,3],
     size:bracelet?["15","16","17","18","19","20"]:pendant?["40","42","45"]:sizes
   });
 }
}
// Publication is independent of the atelier inventory and permanent model numbers.
const shopCategories = new Set<Category>(["plain","pave","halo","halopave","hiddenhalo","signature","pendant","pendanthalo","bezelpendant","chainbracelet","ear","tennis","necklace"]);
const reservedDesigns = new Set(["pendant-round", "pendant-pear", "pendant-emerald", "trilogy-halfmoon", "tulip-solitaire", "toi-moi", ...cuts.map(([cut]) => cut+"-splithalo")]);
designs.push({id:halfBandId,category:"u-half",cut:"round",name:"Alliance demi-tour",he:"טבעת חצי איטרניטי",en:"Half-eternity ring",defaultGold:"yellow",price:null,ct:[],size:halfBandSizes});
for (const cut of fancyHalfCuts) {
  const [name, he, en] = fancyHalfNames[cut];
  const stoneCut=({alternating:"emerald",fan:"baguette",ribbon:"round",constellation:"round"} as Partial<Record<typeof cut,string>>)[cut]??cut;
  designs.push({id:fancyHalfId(cut), cut:stoneCut, ...(cut==="alternating"?{secondaryCut:"round"}:{}), category:"u-half", name, he, en, defaultGold:cut==="asscher"?"white":"yellow", price:null, ct:[], size:halfBandSizes});
}
export const products = designs.filter(p => (p.id === halfBandId || fancyHalfCut(p.id) || shopCategories.has(p.category)) && !reservedDesigns.has(p.id)
  && (p.category !== "ear" || Boolean(p.stud))
  && (p.category !== "pendanthalo" || Boolean(roundHaloPendant(p.id) || ovalHaloPendant(p.id) || fancyHaloPendant(p.id))));
export const publishedStudStyles = [...new Set(products.flatMap(p => p.stud ? [p.stud] : []))];
export const publishedCategories = [...shopCategories, "u-half" as const].filter(category => products.some(p => p.category === category));
export const hasCalibratedTennis = tennisDiameters.every(mm => tennisMounts.every(mount => products.some(p => p.id === tennisCalibreId(mount,mm))));
const activeIds = new Set(products.map(p => p.id));
export const reservedIds = new Set(designs.filter(p => !activeIds.has(p.id)).map(p => p.id));
// Formerly reserved Martini references for these shapes may still occur in saved lists.
for (const [cut] of cuts) if (cut !== "round") reservedIds.add(studId(cut,"martini"));

// Retain the original price schedule and initial photograph for each design.
const pricedWeights = new Map(designs.map(p => [p.id, p.ct]));
for (const p of designs) {
  if (p.id === duoPendantId || p.id === floralRing.id || isTrilogy(p.id) || p.ct.length === 0 || p.stud || p.category === "chainbracelet" || roundHaloPendant(p.id) || ovalHaloPendant(p.id) || fancyHaloPendant(p.id) || p.id === roundSolitaireId || p.id === ovalSolitaireId) continue;
  const weights = p.id === "hoops" ? [1, 1.5, 2, 3, 4] : [2, 3, 4];
  p.ct = [...new Set([...p.ct, ...weights])].sort((a, b) => a - b);
}
export const originalCarat = (p: Product) => isTrilogy(p.id) ? trilogyDefault : p.stud ? 1 : pricedWeights.get(p.id)?.[0] ?? null;

// Product IDs and numbers are independent of language, configuration and catalogue order.
const usedNumbers=new Set<number>();
for(const [id,number] of Object.entries(modelNumbers)){
  if(!Number.isSafeInteger(number)||number<1||usedNumbers.has(number))throw new Error("Invalid catalogue number for "+id);
  usedNumbers.add(number);
}
const productsByNumber=new Map<number,Product>();
for(const p of products){
  if ((ovalHaloPendant(p.id) || fancyHaloPendant(p.id)) && p.id !== cataloguePieceId(p.id)) continue;
  const number=modelNumbers[p.id];
  if(!number||productsByNumber.has(number))throw new Error("Missing or duplicate catalogue reference for "+p.id);
  productsByNumber.set(number,p);
}
export const modelNumber=(p:Product)=>modelNumbers[cataloguePieceId(p.id)];
const roundMeleeStyles = new Set(["pave", "channel", "hiddenhalo", "hiddenhalopave", "halo", "halopave", "doublehalo"]);
export function hasRoundMelee(id:string) { return roundMeleeStyles.has(id.split("-")[1]); }
export const usesRingStudio = (p:Product) => modelNumber(p) >= modelNumbers["round-pave"] && modelNumber(p) <= modelNumbers["tulip-solitaire"];
export const byModelNumber=(number:number)=>productsByNumber.get(number);
export const numberedCatalogue=products.filter(p => p.id === cataloguePieceId(p.id)).sort((a,b)=>modelNumber(a)-modelNumber(b));
export const refLabel=(number:number,lang:Lang)=>l(lang,"N° "+number,"מס׳ "+number,"No. "+number);
export const label=(p:Product,lang:Lang)=>refLabel(modelNumber(p),lang)+" · "+l(lang,p.name,p.he,p.en);
export const catalogueLabel=(p:Product,lang:Lang)=>fancyHalfCut(p.id) || p.id===floralRing.id || p.category==="tennis" || p.category==="necklace" ? l(lang,p.name,p.he,p.en) : fancyHaloPendant(p.id)
  ? refLabel(modelNumber(p),lang) + " · " + l(lang,p.name,p.he,p.en).split(" · ")[0]
  : ovalHaloPendant(p.id)
  ? refLabel(modelNumber(p),lang) + " · " + l(lang,"Pendentif ovale à halo","תליון הילה אובלי","Oval halo pendant")
  : roundHaloPendant(p.id)
  ? refLabel(modelNumber(p),lang) + " · " + l(lang,"Pendentif rond à halo","תליון הילה עגול","Round halo pendant")
  : label(p,lang);
export function parseModelReference(query:string):number|undefined{
  const match=query.trim().match(/^(?:(?:mod[èe]le|model|réf(?:érence)?\.?|ref(?:erence)?\.?|דגם)\s*)?(?:(?:n[°º]|no\.?|num[ée]ro|number|#|מס[׳']?)\s*)?(\d+)$/iu);
  return match?Number(match[1]):undefined;
}
export interface Line {id:string;back?:PendantBack;karat:number;gold:string;ct:number|null;stoneWidthMm?:number;stoneLengthMm?:number;size:string;qty:number;}
export function currentBezelBack(line:Line):Line {
  return line?.back==="closed" && typeof line.id==="string" && bezelPendantCut(line.id) ? {...line,back:"open"} : line;
}
export function initial(p:Product):Line{
  const cut=fancyHalfCut(p.id);
  if(cut)return {id:p.id,karat:14,gold:p.defaultGold??"yellow",ct:null,...fancyHalfMeasure(cut),size:halfBandSize,qty:1};
  if(p.id===halfBandId)return {id:p.id,karat:14,gold:p.defaultGold??"yellow",ct:null,stoneWidthMm:3.6,size:halfBandSize,qty:1};return {id:p.id,...(p.category==="bezelpendant"?{back:"open" as const}:{}),karat:14,gold:p.defaultGold??"yellow",ct:originalCarat(p),...(isDiamondBand(p)?bandMeasure(p.cut):{}),size:isRing(p)?(p.size.includes("54")?"54":p.size[0]):isBracelet(p)?"17":(isPendant(p)||p.category==="necklace")?"42":"—",qty:1}}
export function validLine(x:Line){
  if(!x||typeof x!=="object")return false;
  const p=products.find(p=>p.id===x.id);
  if(!p)return false;
  if(x.back!==undefined && (p.category!=="bezelpendant" || x.back!=="open"))return false;
  if(p.setting==="chainprong" && x.gold!=="yellow")return false;
  const validWeight=p.ct.length===0 ? x.ct===null : x.ct!==null&&p.ct.includes(x.ct);
  const cut=fancyHalfCut(p.id);
  if(cut){
    const calibrated=fancyHalfMeasures(cut).some(m=>m.stoneWidthMm===x.stoneWidthMm&&m.stoneLengthMm===x.stoneLengthMm);
    return calibrated&&halfBandSizes.includes(x.size)&&halfBandMetalAllowed(x.gold)&&x.karat===14&&x.ct===null&&Number.isInteger(x.qty)&&x.qty>0&&x.qty<=10;
  }
  if(p.id===halfBandId)return halfBandSizes.includes(x.size)&&halfBandMetalAllowed(x.gold)&&x.karat===14&&x.ct===null&&x.stoneLengthMm===undefined&&halfBandDiameters.includes(x.stoneWidthMm??0)&&Number.isInteger(x.qty)&&x.qty>0&&x.qty<=10;
  const validWidth = isDiamondBand(p)
    ? bandMeasures(p.cut).some(m=>m.stoneWidthMm===x.stoneWidthMm&&m.stoneLengthMm===x.stoneLengthMm)
    : x.stoneWidthMm===undefined&&x.stoneLengthMm===undefined;
  return validWidth&&validWeight&&[14,18].includes(x.karat)&&golds.some(g=>g[0]===x.gold)&&p.size.includes(x.size)&&Number.isInteger(x.qty)&&x.qty>0&&x.qty<=10;
}
// Retain withdrawn selections in browser storage without changing the stone a customer chose.
export function withdrawnStudWeight(line: Line) {
  const product = line && byId(line.id);
  return !!product && isSolitaireStud(product.id) && line.ct !== null && !product.ct.includes(line.ct)
    && [0.5, 0.75, 1.25, 1.75, 3.5, 4].includes(line.ct) && validLine({...line, ct:1});
}
// An older oval bag only records a width. Keep it editable until its owner chooses a length.
export function unresolvedOval(x:Line){
  return x?.id==="oval-u-half"&&x.stoneLengthMm===undefined&&ringStoneWidths.includes(x.stoneWidthMm as number)
    &&validLine({...x,...bandMeasure("oval",x.stoneWidthMm)});
}
// Retail endings are spaced 50 shekels apart. Exact ties go to the higher ending.
export const nearestRetailPrice = (amount: number) => Math.max(49, 49 + 50 * Math.round((amount - 49) / 50));
export function price(p:Product, x:Line, quantity=1) {
  if (p.price===null||x.ct===null) return null;
  const increments=p.category==="tennis"?[0,3400]:isPendant(p)?[0,500,1050]:p.category==="ear"?[0,450,850]:[0,500,1000,2050];
  const caratSurcharge=increments[pricedWeights.get(p.id)?.indexOf(x.ct) ?? -1];
  const base = p.id === roundSolitaireId ? roundPricesAt54[x.ct] :
    caratSurcharge === undefined ? undefined : p.price + caratSurcharge;
  if (base === undefined) return null;
  const report = solitaireMeasurement(p.id, x.ct);
  if (report && (x.karat === 14 || x.karat === 18)) {
    // Each existing retail quote includes its size-54 yellow 14K mounting.
    // Replace that metal component, leaving the diamond and atelier tariff intact.
    return quantity * nearestRetailPrice(base + metalPriceAdjustment(report, x.size, x.gold, x.karat));
  }
  const goldSurcharge={plain:400,pave:500,halo:550,halopave:650,hiddenhalo:p.setting==="hiddenhalopave"?600:500,pendanthalo:350,pendant:300,tennis:1800,ear:250,necklace:0,eternity:0,"u-half":0,signature:0,bezelring:0,bezelpendant:0,chainbracelet:0}[p.category];
  const lengthSurcharge=p.category==="tennis"?Math.max(0,Number(x.size)-18)*250:isPendant(p)&&x.size==="45"?50:0;
  // Other ring designs use their existing shank-weight estimates. Their
  // catalogue price and head are anchored at EU 54.
  let sizeAdjustment = 0;
  if (isRing(p) && x.size !== "54" && (x.karat === 14 || x.karat === 18)) {
    const parts = referenceRingParts(p);
    if (parts) {
      const shankAt54 = parts[0] * (x.karat === 18 ? 1.20 : 1);
      sizeAdjustment = (Number(x.size) - 54) / 54 * shankAt54 * metalRetailPerGram[x.karat];
    }
  }
  return quantity*nearestRetailPrice(base+(x.karat===18?goldSurcharge:0)+lengthSurcharge+sizeAdjustment);
}
export function quoteTotals(rows: {unitPrice:number|null; qty:number}[]) {
  const pricedSubtotal=rows.reduce((sum,row)=>sum+(row.unitPrice??0)*row.qty,0);
  return {pricedSubtotal, total:rows.some(row=>row.unitPrice===null)?null:pricedSubtotal};
}
export function cutLabel(p:Product,lang:Lang) {
  return [p.cut,p.secondaryCut].filter(Boolean)
    .map(id=>local(catalogueCuts.find(c=>c[0]===id)!.slice(1),lang)).join(" + ");
}
export const byId=(id:string)=>products.find(p=>p.id===id);
export function spec(p:Product,lang:Lang,ct:number|null=originalCarat(p)){
 if(ct!==null && ct!==originalCarat(p) && p.id==="toi-moi"){
   const each=carats(ct/2,lang);
   return l(lang,"Une poire et un diamant taille émeraude de "+each+" chacun habillent les deux extrémités de l’anneau ouvert.",
    "יהלום טיפה ויהלום בחיתוך אמרלד, "+each+" לכל אבן, משובצים בשני הקצוות של הטבעת הפתוחה.",
    "A pear and an emerald-cut diamond, "+each+" each, sit at the two ends of the open band.");
 }
 if(ct!==null && ct!==originalCarat(p) && p.id==="trilogy-halfmoon"){
   const centre=carats(ct,lang);
   return l(lang,"Deux demi-lunes encadrent l’ovale central de "+centre+" sur un anneau en or poli.",
    "שני יהלומי חצי ירח מקיפים את היהלום האובלי המרכזי במשקל "+centre+" על חישוק זהב מלוטש.",
    "Two half-moon diamonds flank the "+centre+" oval centre on a polished gold band.");
 }
 if(p.id===roundSolitaireId)return l(lang,
   "Quatre griffes disposées en diagonale tiennent le brillant rond. Une fine ceinture d’or poli relie les quatre griffes juste sous le feuilletis. De profil, le chaton dessine un V ouvert au centre de l’anneau lisse. En taille 54, le corps mesure 1,80 mm de large et 1,60 mm d’épaisseur à la base.",
   "ארבע שיניים מסודרות באלכסון אוחזות ביהלום העגול. חגורת זהב דקה ומלוטשת מחברת בין ארבע השיניים ממש מתחת לחגורת היהלום. במבט מהצד בית האבן יוצר V פתוח במרכז החישוק החלק. במידה 54 רוחב החישוק 1.80 מ״מ ועוביו בתחתית 1.60 מ״מ.",
   "Four diagonal prongs hold the round brilliant. A fine polished gold gallery rail connects the four prongs just below the girdle. In profile the open V meets the centre of the plain band. In EU size 54, the band is 1.80 mm wide and 1.60 mm thick at the base.");
 if(p.stud){
   if(p.stud==="prong"){
     const settings: Record<string,string[]> = {
       princess:["Quatre griffes en V protègent les pointes de la taille princesse.","ארבע שיניים בצורת V מגינות על פינות יהלום הפרינסס.","Four V-prongs protect the pointed corners of the princess cut."],
       emerald:["Quatre griffes encadrent les pans coupés de la taille émeraude.","ארבע שיניים מקיפות את הפינות הקטומות של חיתוך האמרלד.","Four prongs hold the clipped corners of the emerald cut."],
       radiant:["Les griffes prennent appui aux quatre coins coupés du radiant.","ארבע שיניים אוחזות בפינות הקטומות של הרדיאנט.","The four prongs sit at the radiant’s clipped corners."],
       cushion:["Quatre griffes suivent les angles arrondis du coussin.","ארבע שיניים עוקבות אחר הפינות המעוגלות של הקושן.","Four prongs follow the rounded corners of the cushion cut."],
       asscher:["Quatre griffes s’alignent sur les pans coupés de l’Asscher.","ארבע שיניים ניצבות על הפינות הקטומות של יהלום האשר.","Four prongs align with the bevelled corners of the Asscher cut."],
       heart:["Deux griffes retiennent les lobes du cœur et une griffe en V protège sa pointe.","שתי שיניים אוחזות באונות הלב ושן בצורת V מגנה על הקצה.","Two prongs hold the lobes and a V-prong protects the tip of the heart."],
       oval:["Quatre griffes arrondies suivent le contour de l’ovale.","ארבע שיניים מעוגלות עוקבות אחר קו המתאר האובלי.","Four rounded prongs follow the oval outline."],
       pear:["Deux griffes retiennent les épaules de la poire et une griffe en V protège sa pointe.","שתי שיניים אוחזות בכתפי הטיפה ושן בצורת V מגנה על הקצה.","Two prongs hold the pear’s shoulders and a V-prong protects its tip."],
       marquise:["Quatre griffes latérales maintiennent la marquise et deux griffes en V protègent ses pointes.","ארבע שיניים צדדיות אוחזות במרקיזה ושתי שיני V מגנות על הקצוות.","Four side prongs hold the marquise and two V-prongs protect its tips."],
     };
     return local(settings[p.cut],lang)+" "+l(lang,"Chaque chaton ajouré comporte deux étages et une base plate côté lobe. La paire se ferme par deux poussettes papillon.","לכל עגיל בית אבן פתוח בשתי קומות עם בסיס שטוח הצמוד לתנוך וסוגר פרפר.","Each open two-tier basket rests on a flat base against the earlobe. The pair fastens with butterfly backs.");
   }
   if(p.stud==="bezel")return l(lang,"Deux diamants appairés. Un biseau poli suit le contour de chaque pierre, avec 0,70 mm d’or de chaque côté. Chaque puce se fixe par une tige et une poussette.",
     "שני יהלומים תואמים. מסגרת זהב משופעת ומלוטשת מקיפה את היהלום ברוחב 0.70 מ״מ מכל צד. לכל עגיל מוט וסוגר פרפר.",
     "Two matched diamonds. A polished bevel follows the diamond’s outline with 0.70 mm of gold on each side. Straight posts and butterfly backs secure the pair.");
   if(p.stud==="halo")return l(lang,"Une seule rangée de petits brillants ronds dessine le contour de chaque pierre centrale. Monture sur tige avec poussette.",
     "שורה אחת של יהלומים עגולים קטנים עוקבת אחר צורתה של כל אבן מרכזית. לכל עגיל מוט וסוגר פרפר.",
     "One row of small round brilliants traces the outline of each centre diamond. The studs fasten with posts and butterfly backs.");
   return l(lang,"De face, deux griffes en haut et deux en bas tiennent le brillant rond. Les quatre griffes du Martini se rejoignent à la naissance de la tige de 0,95 mm. Fermoir poussette.",
     "במבט מלפנים שתי שיניים למעלה ושתיים למטה אוחזות ביהלום העגול. ארבע שיני המרטיני נפגשות בבסיס המוט שקוטרו 0.95 מ״מ. סוגר לחיצה.",
     "Two upper and two lower prongs hold the round brilliant. The four Martini prongs meet at the base of the 0.95 mm post. Push-back fastening.");
 }
 if(p.necklace){
   if(p.necklace.style==="uniform"){
     const mm=millimetres(p.necklace.diameterMm,lang);
     return l(lang,"Une ligne souple de brillants ronds de "+mm+" fait le tour du cou. Chaque diamant est serti sur quatre griffes et conserve le même diamètre jusqu’au fermoir.",
       "שורה גמישה של יהלומים עגולים בקוטר "+mm+" מקיפה את הצוואר. כל יהלום משובץ בארבע שיניים, באותו קוטר לאורך כל השרשרת ועד הסוגר.",
       "A flexible line of "+mm+" round brilliants follows the neckline. Each diamond sits in four prongs and maintains the same diameter all the way to the clasp.");
   }
   const ct=carats(p.necklace.centreCt,lang);
   return l(lang,"Les brillants ronds mesurent 2 mm près du fermoir. Leur diamètre augmente symétriquement de chaque côté jusqu’au diamant central de "+ct+", serti dans la continuité du collier.",
     "ליד הסוגר משובצים יהלומים עגולים בקוטר 2 מ״מ. משם הם גדלים בהדרגה ובאופן סימטרי משני הצדדים עד ליהלום המרכזי במשקל "+ct+", המשובץ באותו קו.",
     "Round brilliants start at 2 mm beside the clasp and grow symmetrically on both sides to a single "+ct+" centre diamond, set in line with the necklace.");
 }
 if(p.calibre){
   const mm=millimetres(p.calibre.diameterMm,lang);
   return p.calibre.mount==="prong" ? l(lang,
     "Chaque brillant rond de "+mm+" est tenu par quatre griffes. Les chatons articulés forment une ligne continue jusqu’au fermoir à cliquet avec sécurité.",
     "כל יהלום עגול בקוטר "+mm+" מוחזק בארבע שיניים. בתי האבן המחוברים יוצרים שורה גמישה עד לסוגר הקופסה עם האבטחה.",
     "Four prongs hold each "+mm+" round brilliant. Articulated baskets form a continuous line to a box clasp with a safety catch.") : l(lang,
     "Un fin rebord d’or poli entoure chaque brillant rond de "+mm+". Les maillons sertis clos s’articulent jusqu’au fermoir à cliquet avec sécurité.",
     "מסגרת זהב דקה מקיפה כל יהלום עגול בקוטר "+mm+". החוליות בשיבוץ כוס מחוברות עד לסוגר הקופסה עם האבטחה.",
     "A fine polished gold rim surrounds each "+mm+" round brilliant. The bezel-set links articulate all the way to a box clasp with a safety catch.");
 }
 if(p.category==="bezelpendant"){
   if(p.cut==="emerald")return l(lang,"Un biseau poli suit les pans coupés du diamant, avec 0,70 mm d’or de chaque côté. Une bélière centrale reçoit la chaîne en or assorti.","מסגרת זהב משופעת ומלוטשת מקיפה את היהלום ברוחב 0.70 מ״מ מכל צד. שרשרת הזהב עוברת דרך לולאה מרכזית.","A polished bevel follows the diamond’s outline with 0.70 mm of gold on each side. The matching gold chain passes through a central bail.");
   const construction=local(settings.bezelpendant.description,lang);
   if(p.cut==="princess")return construction+" "+l(lang,"Le carré est monté sur pointe.","הריבוע משובץ כשהפינה פונה מעלה.","The square is set on point.");
   if(p.cut==="marquise")return construction+" "+l(lang,"La marquise est montée à la verticale.","המרקיזה משובצת לאורך.","The marquise is set vertically.");
   return construction;
 }
 if(p.description)return local(p.description,lang);
 if(p.setting){
   const d=settings[p.setting].description;
   const text=l(lang,d[0],d[1],d[2]);
   if((p.setting==="bezelring"||p.category==="chainbracelet")&&["oval","pear","marquise","emerald","radiant"].includes(p.cut))
     return text+" "+l(lang,"Le diamant est monté à l’horizontale, en Est-Ouest.","היהלום משובץ לרוחב, בכיוון מזרח־מערב.","The diamond sits horizontally in an east–west setting.");
   return text;
 }
 const d:Partial<Record<Category,string[]>>={
 plain:["Un diamant solitaire sur un anneau d’or poli. La ligne fine de l’anneau laisse se dessiner la silhouette de la pierre.","יהלום יחיד על חישוק זהב מלוטש ודק המדגיש את צורת האבן.","A single diamond on a slender polished gold band that follows the silhouette of the stone."],
 pave:["Une rangée de brillants ronds de 1,50 mm suit chaque épaule. Les grains sont taillés dans le corps de bague et les découpes en U apparaissent de profil. Le bas de l’anneau est en or poli.","בכל כתף משובצת שורה של יהלומים עגולים בקוטר 1.50 מ״מ. גרגרי השיבוץ מגולפים מתוך החישוק, ובמבט מהצד נראים חיתוכים בצורת U. תחתית החישוק עשויה זהב מלוטש.","A single row of 1.50 mm round brilliants follows each shoulder. The beads are cut from the band, with U-shaped scallops visible in profile. The lower band is polished gold."],
 pendant:["Un diamant suspendu à une chaîne fine en or assorti. La chaîne est incluse, dans la longueur choisie.","יהלום תלוי על שרשרת זהב עדינה בגוון תואם. השרשרת כלולה באורך הנבחר.","A diamond suspended from a fine matching gold chain. The chain is included in your chosen length."],
 tennis:p.id==="tennis-bezel"?["Chaque diamant est entouré d’un fin serti clos en or. Les maillons articulés suivent le poignet.","כל יהלום מוקף במסגרת זהב עדינה. החוליות הגמישות עוקבות אחר קו פרק היד.","A fine gold bezel frames each diamond. Articulated links follow the wrist."]:["Une ligne continue de diamants ronds sertis à griffes, sur des maillons articulés. Fermoir à cliquet avec sécurité.","שורה רציפה של יהלומים עגולים בשיבוץ שיניים על חוליות גמישות, עם סוגר קופסה ואבטחה.","A continuous line of round prong-set diamonds on articulated links, finished with a safety box clasp."],
 ear:p.id==="studs"?["Deux brillants ronds appairés, un pour chaque oreille. Le poids indiqué est celui de la paire.","זוג יהלומים עגולים תואמים, אחד לכל אוזן. המשקל המצוין מתייחס לזוג.","A matched pair of round brilliants, one for each ear. The listed weight is for the pair."]:["De petites créoles articulées, ponctuées de brillants sur leur face avant. Vendues par paire.","זוג חישוקים קטנים עם ציר ויהלומים עגולים המשובצים בחזית.","Small hinged hoops set with round diamonds along the front. Sold as a pair."]};return local(d[p.category]!,lang)}
