import {DiamondChoices} from "./diamond-picker";
import {useState} from "react";
import {ChevronRight} from "lucide-react";
import {byId, catName, l, millimetres, tennisCalibreId, tennisDiameters, tennisMountLabel, tennisMounts, type Lang, type Product, type TennisCalibre} from "../lib/catalog";

export const calibreTitle=(lang:Lang)=>l(lang,"Rivières de 2 à 5 mm","צמידי טניס מ־2 עד 5 מ״מ","Tennis bracelets from 2 to 5 mm");
const diameterLabel=(lang:Lang)=>l(lang,"Diamètre de chaque diamant","קוטר כל יהלום","Diameter of each diamond");

type TennisSelection = {lang: Lang; calibre: TennisCalibre; change: (id: string) => void};

export function TennisStonePicker({lang, calibre, change}: TennisSelection) {
  return <DiamondChoices legend={diameterLabel(lang)} values={tennisDiameters} selected={calibre.diameterMm}
    label={mm => millimetres(mm, lang)} onChange={mm => change(tennisCalibreId(calibre.mount, mm))}/>;
}

export function TennisSettingField({lang, calibre, change}: TennisSelection) {
  return <label>{l(lang,"Sertissage","שיבוץ","Setting")}
    <select value={calibre.mount} onChange={e => change(tennisCalibreId(e.target.value as TennisCalibre["mount"], calibre.diameterMm))}>
      {tennisMounts.map(m => <option value={m} key={m}>{tennisMountLabel(m,lang)}</option>)}
    </select>
  </label>;
}

export default function TennisDiameters({lang,card,initialDiameter}:{lang:Lang;card:(product:Product)=>React.ReactNode;initialDiameter:number}){
  const [diameter,setDiameter]=useState(tennisDiameters.includes(initialDiameter)?initialDiameter:3);
  function selectDiameter(mm:number){
    setDiameter(mm);
    history.replaceState(history.state,"","#rivieres-calibrees/"+mm);
  }
  const t=(fr:string,he:string,en:string)=>l(lang,fr,he,en);
  return <main className="wrap listing calibrated-tennis">
    <div className="crumb"><a href="#accueil">{t("Accueil","דף הבית","Home")}</a><ChevronRight size={14}/>
      <a href="#collection/tennis">{catName("tennis",lang)}</a></div>
    <div className="calibre-intro">
      <div><h1>{calibreTitle(lang)}</h1>
        <p>{t("Du premier au dernier maillon, tous les diamants ronds ont le même diamètre. Choisissez un calibre pour comparer les quatre griffes et le serti clos.",
          "מהחוליה הראשונה ועד האחרונה, לכל היהלומים העגולים אותו קוטר. בחרו קוטר כדי להשוות בין ארבע שיניים לשיבוץ כוס.",
          "From the first link to the last, every round diamond has the same diameter. Choose a size to compare four prongs with a full bezel.")}</p>
      </div>
      <img src="/images/rivieres-calibres-poignet.webp?v=atelier9" alt={t("Trois bracelets rivière portés au même poignet, du plus fin au plus large",
        "שלושה צמידי טניס בעוביים שונים על אותו פרק יד","Three tennis bracelets of increasing width on the same wrist")}/>
    </div>
    <fieldset className="calibre-picker"><legend>{diameterLabel(lang)}</legend>
      <div>{tennisDiameters.map(mm=><button type="button" key={mm} aria-pressed={diameter===mm} onClick={()=>selectDiameter(mm)}>{millimetres(mm,lang)}</button>)}</div>
    </fieldset>
    <div className="cards calibre-pair">{tennisMounts.map(m=>card(byId(tennisCalibreId(m,diameter))!))}</div>
  </main>;
}
