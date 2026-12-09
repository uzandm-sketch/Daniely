import type {HalfBandMetal} from "./half-band";
import type {Lang} from "./catalog";
import {fancyHalfLayout} from "./fancy-half-layout";

export const fancyHalfCuts = ["oval","emerald","marquise","princess","alternating","pear","fan","asscher","ribbon","constellation"] as const;
export type FancyHalfCut = typeof fancyHalfCuts[number];
type Dimensions = {stoneWidthMm:number;stoneLengthMm:number};
const large = {stoneLengthMm:5,stoneWidthMm:3.5};
const small = {stoneLengthMm:4,stoneWidthMm:3};
const sizes:Record<FancyHalfCut,readonly Dimensions[]> = {
  oval:[large,small], emerald:[large,small],
  marquise:[{stoneLengthMm:5,stoneWidthMm:2.5}],
  princess:[{stoneLengthMm:3,stoneWidthMm:3}],
  alternating:[small],
  pear:[small],
  fan:[{stoneWidthMm:2,stoneLengthMm:4}],
  asscher:[{stoneWidthMm:3.5,stoneLengthMm:3.5}],
  ribbon:[{stoneWidthMm:1.5,stoneLengthMm:1.5}],
  constellation:[{stoneWidthMm:2,stoneLengthMm:2}],
};
export const fancyHalfNames = {
  fan:["Demi-alliance baguettes en éventail","טבעת חצי איטרניטי עם יהלומי בגט במניפה","Baguette fan half-eternity ring"],
  asscher:["Demi-alliance Asscher en serti clos","טבעת חצי איטרניטי עם יהלומי אשר בשיבוץ כוס","Octagonal bezel-set Asscher half-eternity ring"],
  ribbon:["Demi-alliance Ruban croisé","טבעת חצי איטרניטי בדוגמת סרטים מצטלבים","Crossed ribbon half-eternity ring"],
  constellation:["Jonc Constellation","טבעת קונסטלציה בשיבוץ כוכבים","Constellation star-set band"],
  pear:["Demi-alliance poires tête-bêche","טבעת חצי איטרניטי עם יהלומי טיפה בכיוונים מתחלפים","Alternating pear-cut half-eternity ring"],
  oval:["Demi-alliance ovale","טבעת חצי איטרניטי בחיתוך אובלי","Oval half-eternity ring"],
  emerald:["Demi-alliance taille émeraude","טבעת חצי איטרניטי בחיתוך אמרלד","Emerald-cut half-eternity ring"],
  marquise:["Demi-alliance navettes est-ouest","טבעת חצי איטרניטי מרקיז לרוחב","East–west marquise half-eternity ring"],
  princess:["Demi-alliance princesses sur rail","טבעת חצי איטרניטי פרינסס בשיבוץ מסילה","Channel-set princess half-eternity ring"],
  alternating:["Demi-alliance émeraudes et brillants","טבעת חצי איטרניטי בחיתוכי אמרלד ובריליאנט","Emerald and round-cut half-eternity ring"],
} as const;
export const fancyHalfSetting = {
  fan:["Les baguettes s’ouvrent en éventail sur une monture basse et galbée. De fines barrettes d’or les séparent. La pierre centrale mesure 4 × 2 mm, celles des épaules 2,5 × 2 mm.","יהלומי הבגט נפרשים כמניפה על טבעת נמוכה ומעוקלת. פסי זהב דקים מפרידים ביניהם. מידות האבן המרכזית 4 × 2 מ״מ ומידות אבני הקצה 2.5 × 2 מ״מ.","Slim gold bars separate the baguettes on a low, curved setting. The stones fan out from a 4 × 2 mm centre to 2.5 × 2 mm at the shoulders."],
  asscher:["Chaque diamant Asscher repose dans un serti clos octogonal. Un petit jour entre les chatons dessine les huit pans de chaque pierre.","כל יהלום אשר מוקף במסגרת זהב מתומנת. מרווח קטן בין המסגרות מדגיש את שמונה הצלעות של כל אבן.","Each Asscher-cut diamond sits in its own octagonal bezel. A narrow space between settings outlines the clipped corners."],
  ribbon:["Un brin d’or poli croise une ligne de brillants de 1,5 mm. Le croisement est légèrement décalé et les deux brins se rejoignent en un seul corps lisse côté paume.","סרט זהב מלוטש מצטלב מעט הצידה עם שורת יהלומים עגולים בקוטר 1.5 מ״מ. שני הסרטים מתאחדים לחישוק חלק בצד כף היד.","A polished gold ribbon crosses a row of 1.5 mm round diamonds slightly off-centre. The two strands join in a single smooth band against the palm."],
  constellation:["Cinq brillants affleurent sur un jonc bombé de 4 mm de large. Des rayons gravés dans l’or dessinent une étoile autour de chacun. Du centre vers chaque épaule, les diamants mesurent 2, 1,7 puis 1,4 mm.","חמישה יהלומים עגולים משובצים בגובה פני הזהב בטבעת קמורה ברוחב 4 מ״מ. חריטות בצורת קרני כוכב מקיפות כל אבן. קוטרי היהלומים מהמרכז לכל צד הם 2, 1.7 ו־1.4 מ״מ.","Five round diamonds sit flush with a gently domed 4 mm band. Rays engraved in the gold form a star around each stone. From the centre out, the diameters are 2, 1.7 and 1.4 mm."],
  pear:["Les pointes des diamants alternent vers l’ongle et vers la paume. Chaque poire repose dans un panier bas et ajouré, avec une griffe en V sur la pointe et deux griffes arrondies sur le galbe.","חודי יהלומי הטיפה פונים לסירוגין לכיוון הציפורן ולכיוון כף היד. כל יהלום משובץ בסלסילה נמוכה ופתוחה, עם שן בצורת V על החוד ושתי שיניים מעוגלות בצד הרחב.","The tips alternate toward the fingertip and the palm. Each pear sits in a low, open basket with a V-prong over the tip and two rounded prongs on the curved end."],
  oval:["Griffes partagées, galerie ajourée et corps en or poli","שיניים משותפות, גלריה פתוחה וחישוק זהב מלוטש","Shared prongs, open gallery and polished gold band"],
  emerald:["Griffes partagées, galerie ajourée et corps en or poli","שיניים משותפות, גלריה פתוחה וחישוק זהב מלוטש","Shared prongs, open gallery and polished gold band"],
  marquise:["Les navettes se suivent dans le sens de l’anneau. Des griffes en V protègent leurs pointes.","יהלומי המרקיז משובצים לרוחב החישוק ושיני V מגינות על הקצוות.","Marquise diamonds follow the curve of the band. V-prongs protect their tips."],
  princess:["Deux rails continus en or poli maintiennent les diamants taille princesse bord à bord.","שתי מסילות זהב מלוטש אוחזות ביהלומי הפרינסס זה לצד זה.","Two polished gold rails hold the princess-cut diamonds edge to edge."],
  alternating:["Les diamants taille émeraude sont orientés dans l’axe du doigt. Un brillant rond sépare chaque paire.","יהלומי האמרלד משובצים לאורך האצבע, וביניהם יהלומים עגולים.","Emerald-cut diamonds sit lengthwise on the finger, with a round brilliant between each pair."],
} as const;

export const fancyHalfId = (cut:FancyHalfCut) => cut+"-demi-tour";
export const fancyHalfCut = (id:string) => fancyHalfCuts.find(cut=>id===fancyHalfId(cut));
export const fancyHalfMeasures = (cut:FancyHalfCut) => sizes[cut];
export const fancyHalfMeasure = (cut:FancyHalfCut,mm?:number) => sizes[cut].find(m=>m.stoneWidthMm===mm)??sizes[cut][0];
export function fancyHalfMatchesStone(cut:FancyHalfCut,width:number|undefined,length?:number){
  if(width===undefined)return false;
  if(cut==="fan")return width===2 && (length===undefined || (length>=2.5 && length<=4));
  if(cut==="constellation")return [1.4,1.7,2].includes(width) && (length===undefined || length===width);
  if(cut==="alternating" && width===2.5)return length===undefined || length===width;
  return sizes[cut].some(m=>m.stoneWidthMm===width && (length===undefined || m.stoneLengthMm===length));
}
export function fancyHalfCalibre(cut:FancyHalfCut,lang:Lang,mm?:number){
  const {stoneLengthMm,stoneWidthMm}=fancyHalfMeasure(cut,mm);
  const unit=lang==="he"?" מ״מ":" mm";
  const fmt=(n:number)=>n.toLocaleString(lang);
  if(cut==="fan")return fmt(4)+" × 2 – "+fmt(2.5)+" × 2"+unit;
  if(cut==="ribbon")return "Ø "+fmt(1.5)+unit;
  if(cut==="constellation")return "Ø "+[2,1.7,1.4].map(fmt).join(" / ")+unit;
  const dimension=stoneLengthMm.toLocaleString(lang)+" × "+stoneWidthMm.toLocaleString(lang)+unit;
  return cut==="alternating"?dimension+" + Ø "+(2.5).toLocaleString(lang)+unit:dimension;
}
export function fancyHalfPhoto(cut:FancyHalfCut,gold:HalfBandMetal,view:"front"|"profile"|"worn",mm?:number){
  const smallCut=(cut==="oval"||cut==="emerald")&&mm===small.stoneWidthMm;
  const revision=cut==="oval"||cut==="emerald"||cut==="pear"||cut==="alternating"?"?v=ogive-1":"";
  return `/images/demi-tour/fancy/${cut}${smallCut?"-4x3":""}/${gold}-${view}.webp`+revision;
}
export function fancyHalfStoneLabel(cut:FancyHalfCut,size:string,mm:number,lang:Lang){
  const {count,counts}=fancyHalfLayout(cut,Number(size),mm);
  const ix=lang==="fr"?0:lang==="he"?1:2;
  if(cut==="alternating"){
    return [
      counts.emerald+" diamants taille émeraude + "+counts.round+" brillants ronds",
      counts.emerald+" יהלומים בחיתוך אמרלד + "+counts.round+" יהלומים עגולים",
      counts.emerald+" emerald-cut diamonds + "+counts.round+" round brilliants",
    ][ix];
  }
  const round=["brillants ronds","יהלומים עגולים","round brilliants"];
  const labels={fan:["diamants baguettes","יהלומי בגט","baguette diamonds"],asscher:["diamants taille Asscher","יהלומים בחיתוך אשר","Asscher-cut diamonds"],ribbon:round,constellation:round,pear:["diamants taille poire","יהלומים בחיתוך טיפה","pear-cut diamonds"],oval:["diamants ovales","יהלומים אובליים","oval diamonds"],emerald:["diamants taille émeraude","יהלומים בחיתוך אמרלד","emerald-cut diamonds"],marquise:["diamants navettes","יהלומי מרקיז","marquise diamonds"],princess:["diamants taille princesse","יהלומי פרינסס","princess-cut diamonds"]};
  return count+" "+labels[cut][ix];
}

export function fancyHalfSummary(cut:FancyHalfCut,size:string,mm:number,lang:Lang){
  const {totalCt}=fancyHalfLayout(cut,Number(size),mm);
  const total="≈ "+totalCt.toLocaleString(lang,{minimumFractionDigits:2,maximumFractionDigits:2})+" ct";
  return [fancyHalfStoneLabel(cut,size,mm,lang),fancyHalfCalibre(cut,lang,mm),total].join(" · ");
}
