import {DiamondChoices} from "./diamond-picker";
import {ChevronRight} from "lucide-react";
import {
  carats, catName, l, millimetres, necklaceCentres, necklaceDiameters,
  necklaceId, products, type Lang, type NecklaceDesign, type Product,
} from "../lib/catalog";

type Style = NecklaceDesign["style"];
const styles:Style[] = ["uniform","graduated"];
const styleName = (style:Style,lang:Lang) => style==="uniform"
  ? l(lang,"Calibre uniforme","קוטר אחיד","Uniform diameter")
  : l(lang,"Dégradé symétrique","דירוג סימטרי","Symmetric graduation");

export const necklacePortraitAlt = (lang:Lang) => l(lang,
  "Collier rivière porté au cou, avec une ligne de brillants ronds qui s’élargit vers le centre",
  "שרשרת טניס על הצוואר עם יהלומים עגולים הגדלים בהדרגה לכיוון המרכז",
  "A tennis necklace worn at the collarbone, with round brilliants graduating towards the centre");

function designFor(style:Style, size:number):NecklaceDesign{
  return style==="uniform" ? {style,diameterMm:size} : {style,endDiameterMm:2,centreCt:size};
}

type NecklaceSelection = {lang: Lang; design: NecklaceDesign; change: (id: string) => void};

export function NecklaceStonePicker({lang, design, change}: NecklaceSelection) {
  const uniform = design.style === "uniform";
  return <DiamondChoices legend={uniform ? l(lang, "Diamètre de chaque diamant", "קוטר כל יהלום", "Diameter of each diamond")
    : l(lang, "Poids du diamant central", "משקל היהלום המרכזי", "Centre diamond weight")}
    values={uniform ? necklaceDiameters : necklaceCentres} selected={uniform ? design.diameterMm : design.centreCt}
    label={value => uniform ? millimetres(value, lang) : carats(value, lang)}
    onChange={value => change(necklaceId(designFor(design.style, value)))}/>;
}

export function NecklaceStyleField({lang, design, change}: NecklaceSelection) {
  return <label>{l(lang,"Ligne du collier","סגנון השרשרת","Necklace style")}
    <select value={design.style} onChange={e => {
      const style=e.target.value as Style;
      change(necklaceId(designFor(style, style==="uniform" ? 2 : 0.40)));
    }}>{styles.map(style => <option key={style} value={style}>{styleName(style, lang)}</option>)}</select>
  </label>;
}

type Props = {
  lang:Lang; query:string; worn:boolean; setWorn:(worn:boolean)=>void;
  card:(product:Product,worn:boolean)=>React.ReactNode;
};

export default function TennisNecklaces({lang,query,worn,setWorn,card}:Props){
  const style:Style=new URLSearchParams(query).get("style")==="graduated"?"graduated":"uniform";
  const t=(fr:string,he:string,en:string)=>l(lang,fr,he,en);
  const collection=products.filter(p=>p.necklace?.style===style);
  const href=(style:Style)=>"#collection/necklace?style="+style+"&view="+(worn?"worn":"studio");
  return <main className="wrap listing necklace-listing">
    <div className="crumb"><a href="#collection">{t("Collection","קולקציה","Collection")}</a><ChevronRight size={14}/>{catName("necklace",lang)}</div>
    <div className="calibre-intro necklace-intro">
      <div><h1>{catName("necklace",lang)}</h1>
        <p>{t("Une ligne de brillants ronds suit la courbe du cou. Choisissez un diamètre uniforme ou un dégradé qui s’élargit jusqu’au diamant central.",
          "שורת יהלומים עגולים עוקבת אחר קו הצוואר. בחרו בין קוטר אחיד לאורך השרשרת לבין יהלומים הגדלים בהדרגה עד לאבן המרכזית.",
          "A line of round brilliants follows the curve of the collarbone. Choose one diameter throughout or a graduated line that widens towards the centre stone.")}</p>
      </div>
      <img src="/images/collection-colliers-riviere.webp" alt={necklacePortraitAlt(lang)} fetchPriority="high"/>
    </div>
    <nav className="necklace-styles" aria-label={t("Ligne du collier","סגנון השרשרת","Necklace style")}>
      {styles.map(value=><a key={value} aria-current={value===style?"page":undefined} href={href(value)}>{styleName(value,lang)}</a>)}
    </nav>
    <div className="necklace-collection-head"><div>
      <h2>{style==="uniform"?t("De 2 à 5 mm","מ־2 עד 5 מ״מ","From 2 to 5 mm"):t("De 0,40 à 4 ct au centre","מ־0.40 עד 4 קראט במרכז","From 0.40 to 4 ct at the centre")}</h2>
      <p>{style==="uniform"?t("Treize calibres, par pas de 0,25 mm. Chaque diamant du collier a le diamètre indiqué.",
        "שלושה עשר קטרים במרווחים של 0.25 מ״מ. כל יהלום בשרשרת הוא בקוטר המצוין.",
        "Thirteen diameters in 0.25 mm steps. Every diamond in the necklace is the stated size."):
        t("Neuf poids de centre. Les diamants partent de 2 mm au fermoir et grandissent de façon symétrique vers l’avant.",
        "תשעה משקלים לאבן המרכזית. היהלומים מתחילים בקוטר 2 מ״מ ליד הסוגר וגדלים באופן סימטרי משני הצדדים.",
        "Nine centre weights. Diamonds start at 2 mm beside the clasp and increase symmetrically towards the front.")}</p>
    </div><div className="necklace-views" role="group" aria-label={t("Vue des colliers","תצוגת השרשראות","Necklace view")}>
      <button type="button" aria-pressed={!worn} onClick={()=>setWorn(false)}>{t("Studio","סטודיו","Studio")}</button>
      <button type="button" aria-pressed={worn} onClick={()=>setWorn(true)}>{t("Au cou","על הצוואר","On the neck")}</button>
    </div></div>
    <div className="cards">{collection.map(p=>card(p,worn))}</div>
  </main>;
}
