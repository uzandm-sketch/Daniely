import { l, local, type Lang } from "../lib/catalog";
import { braceletSettings } from "../lib/settings";

export function BraceletSettingField({lang, value, onChange, allowAll=false}:{
  lang:Lang; value:string; onChange:(setting:string)=>void; allowAll?:boolean;
}) {
  return <label>{l(lang,"Sertissage","שיבוץ","Setting")}
    <select value={value} onChange={event=>onChange(event.target.value)}>
      {allowAll&&<option value="all">{l(lang,"Tous les sertissages","כל השיבוצים","All settings")}</option>}
      {Object.entries(braceletSettings).map(([id,names])=><option key={id} value={id}>{local(names,lang)}</option>)}
    </select>
  </label>;
}

export function BraceletPortrait({lang}:{lang:Lang}) {
  return <img className="station-portrait" src="/images/bracelets-forza-18/oval-chainbezel/worn-2225.webp?v=atelier-2225-or-jaune-face" alt={l(lang,
    "Bracelet ovale serti clos en or jaune au poignet, sur chaîne Forza de 1,8 mm",
    "צמיד אובלי בשיבוץ כוס מזהב צהוב על פרק היד, עם שרשרת פורצה ברוחב 1.8 מ״מ",
    "Oval yellow gold bezel bracelet on the wrist with a 1.8 mm Forza chain")}/>;
}
