import StudioImage from "./studio-image";
import {useState} from "react";
import {halfBandId} from "../lib/half-band";
import {ChevronRight} from "lucide-react";
import {
  bandMeasure, bandMeasures, catName, formatMeasure, l, products, type BandMeasure,
  type Lang, type Product,
} from "../lib/catalog";

const measureTitle=(cut:string,lang:Lang)=>cut==="oval"
  ? l(lang,"Dimensions de chaque ovale (longueur × largeur)","מידות כל יהלום אובלי (אורך × רוחב)","Oval dimensions (length × width)")
  : l(lang,"Diamètre de chaque diamant rond","קוטר כל יהלום עגול","Diameter of each round diamond");

export default function RingCalibres({lang,cut,measure,onChange}:{
  lang:Lang;cut:string;measure:BandMeasure;onChange:(m:BandMeasure)=>void;
}){
  const oval=cut==="oval";
  return <fieldset className={"ring-calibres"+(oval?" oval-calibres":"")}>
    <legend>{measureTitle(cut,lang)} <span>({l(lang,"mm","מ״מ","mm")})</span></legend>
    <div className="ring-calibre-choices">{bandMeasures(cut).map(m=>{
      const value=formatMeasure(m.stoneWidthMm,m.stoneLengthMm,lang);
      return <button key={value} type="button" aria-label={value}
        aria-pressed={m.stoneWidthMm===measure.stoneWidthMm&&m.stoneLengthMm===measure.stoneLengthMm}
        onClick={()=>onChange(m)}><bdi dir="ltr">{m.stoneLengthMm!==undefined&&m.stoneLengthMm.toLocaleString(lang)+" × "}{m.stoneWidthMm.toLocaleString(lang)}</bdi></button>;
    })}</div>
    {!oval&&<div className="ring-calibre-gauge" dir="ltr" aria-hidden="true">
      <div className="ring-calibre-axis"><i style={{width:(measure.stoneWidthMm/5*100)+"%"}}/></div>
      <div className="ring-calibre-marks">{[0,1,2,3,4,5].map(n=><span key={n}>{n}</span>)}</div>
    </div>}
  </fieldset>;
}

type BandCategory="eternity"|"u-half";
type Card=(p:Product,worn:boolean,width?:number,length?:number)=>React.ReactNode;
export const bandIntroduction=(category:BandCategory,lang:Lang)=>category==="eternity"
  ? l(lang,"Une rangée de diamants fait tout le tour de l’anneau. Deux griffes à chaque jonction retiennent ensemble les pierres voisines, au-dessus d’une galerie ajourée à deux étages.",
    "שורה אחת של יהלומים מקיפה את הטבעת כולה. בכל מפגש שתי שיניים משותפות אוחזות באבנים הסמוכות, מעל גלריה פתוחה בשני מפלסים.",
    "Diamonds circle the entire band in one row. At each junction two shared prongs hold the neighbouring stones above an open, two-tier gallery.")
  : l(lang,"Les diamants ronds ou ovales couvrent la moitié supérieure de l’anneau. Le profil ajouré dessine des U sous les pierres et rejoint la partie lisse en or poli.",
    "יהלומים עגולים או אובליים משובצים בחצי העליון של הטבעת. בתי האבן פתוחים בצורת U ומתחברים לחלק התחתון העשוי זהב חלק.",
    "Round or oval diamonds cover the upper half of the band. Open U-shaped settings meet a smooth, polished gold shank.");
export function BandCollection({category,lang,worn,setWorn,card,query}:{
  category:BandCategory;lang:Lang;worn:boolean;setWorn:(value:boolean)=>void;card:Card;query:string;
}){
  const t=(fr:string,he:string,en:string)=>l(lang,fr,he,en);
  const params=new URLSearchParams(query);
  const [selected,setSelected]=useState<Record<string,BandMeasure>>(()=>({
    round:bandMeasure("round",Number(params.get("diameter")??params.get("mm"))),
    oval:bandMeasure("oval",Number(params.get("width")??params.get("mm")),Number(params.get("length"))),
  }));
  function choose(cut:string,m:BandMeasure){
    setSelected(old=>({...old,[cut]:m}));
    const [path,search=""]=location.hash.split("?");
    const p=new URLSearchParams(search);
    if(cut==="oval"){p.set("length",String(m.stoneLengthMm));p.set("width",String(m.stoneWidthMm))}
    else p.set("diameter",String(m.stoneWidthMm));
    history.replaceState(history.state,"",path+"?"+p);
  }
  if(category==="u-half"){
    return <main className="wrap listing band-collection">
      <div className="crumb"><a href="#collection">{t("Collection","קולקציה","Collection")}</a><ChevronRight size={14}/>{catName(category,lang)}</div>
      <div className="sectionhead"><div><h1>{catName(category,lang)}</h1><p>{t("Une rangée de diamants sur le haut de l’anneau, un corps en or poli côté paume.","שורת יהלומים בחצי העליון של הטבעת וחישוק זהב מלוטש בצד כף היד.","A row of diamonds across the upper band, with polished gold against the palm.")}</p></div></div>
      <div className="band-grid">{products.filter(p=>p.category===category).map(p=>card(p,false))}</div>
    </main>;
  }
  const full=category==="eternity";
  return <main className="wrap listing band-collection">
    <div className="crumb"><a href="#collection">{t("Collection","קולקציה","Collection")}</a><ChevronRight size={14}/>{catName(category,lang)}</div>
    <section className="calibre-intro">
      <div><h1>{catName(category,lang)}</h1><p>{bandIntroduction(category,lang)}</p></div>
      <StudioImage src={full?"/images/eternity-collection.webp":"/images/u-half-collection.webp"}
        alt={full?t("Alliance tour complet en or jaune, galerie à étages et griffes partagées","טבעת איטרניטי מלאה בזהב צהוב עם גלריה בשני מפלסים ושיניים משותפות","Yellow gold full eternity band with a tiered gallery and shared prongs"):
        t("Profil du serti en U et partie inférieure de l’anneau en or poli","שיבוץ U מהצד והחלק התחתון בזהב מלוטש","Side view of the U setting and polished lower shank")}/>
    </section>
    <div className="band-controls"><nav className="necklace-styles" aria-label={t("Tour de sertissage","היקף השיבוץ","Diamond coverage")}>
      <a href="#collection/eternity" aria-current={full?"page":undefined}>{t("Tour complet","שיבוץ מלא","Full eternity")}</a>
      <a href="#collection/u-half" aria-current={!full?"page":undefined}>{t("Demi-tour en U","חצי איטרניטי בשיבוץ U","U-prong half eternity")}</a>
    </nav><div className="necklace-views" role="group" aria-label={t("Présentation","תצוגה","Gallery view")}>
      <button type="button" aria-pressed={!worn} onClick={()=>setWorn(false)}>{t("Studio","סטודיו","Studio")}</button>
      <button type="button" aria-pressed={worn} onClick={()=>setWorn(true)}>{t("Au doigt","על האצבע","On the hand")}</button>
    </div></div>
    <div className="band-grid">{products.filter(p=>p.category===category).map(p=>{
      if(p.id===halfBandId)return <section key={p.id}>{card(p,false)}</section>;
      const m=selected[p.cut],options=bandMeasures(p.cut);
      return <section key={p.id}>{card(p,worn,m.stoneWidthMm,m.stoneLengthMm)}
        <label className="band-dimension-select">{measureTitle(p.cut,lang)}
          <select value={options.indexOf(m)} onChange={e=>choose(p.cut,options[Number(e.target.value)])}>
            {options.map((o,i)=><option key={i} value={i}>{formatMeasure(o.stoneWidthMm,o.stoneLengthMm,lang)}</option>)}
          </select>
        </label>
      </section>
    })}</div>
  </main>;
}
