import StudioImage from "./studio-image";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { byId, products, hasCalibratedTennis, publishedCategories, catName, cuts, local, l, label, type Lang, type Product } from "../lib/catalog";
import { galleryPhoto } from "../lib/gallery";
import { calibreTitle } from "./tennis-diameters";
import { necklacePortraitAlt } from "./tennis-necklaces";
import { bandIntroduction } from "./ring-calibres";
import { BraceletPortrait } from "./chain-bracelets";

export const uHalfPhotoAlt = [
  "Demi-alliance en or jaune, diamants ronds et serti en U vus de profil",
  "טבעת חצי איטרניטי בזהב צהוב עם יהלומים עגולים ושיבוץ U, במבט מהצד",
  "Side view of a yellow gold half-eternity ring showing round diamonds in open U settings",
] as const;

const bezelFamilies = [
  {category:"bezelring", example:"marquise-bezelring", link:["Voir les 10 bagues", "לכל 10 הטבעות", "Explore all 10 rings"]},
  {category:"bezelpendant", example:"emerald-bezelpendant", link:["Voir les 10 pendentifs", "לכל 10 התליונים", "Explore all 10 pendants"]},
] as const;

const visibleBezelFamilies=bezelFamilies.filter(family=>publishedCategories.includes(family.category));
export const hasNewCreations=visibleBezelFamilies.length>0 || publishedCategories.some(category=>
  ["eternity","necklace","ear","u-half","chainbracelet","tennis","signature"].includes(category));

export default function NewCreations({lang, card}:{lang:Lang; card:(product:Product)=>React.ReactNode}) {
  const [shape,setShape] = useState("");
  const t = (fr:string, he:string, en:string) => l(lang,fr,he,en);
  return <main className="wrap listing new-creations">
    <div className="crumb"><a href="#accueil">{t("Accueil","דף הבית","Home")}</a><ChevronRight size={14}/>{t("Nouveautés","חדש באטלייה","New arrivals")}</div>
    <div className="sectionhead"><h1>{t("Les nouvelles créations","היצירות החדשות","New creations")}</h1></div>
    {publishedCategories.includes("eternity") && <section className="station-feature" aria-labelledby="new-full-eternity">
      <a href="#collection/eternity"><StudioImage className="station-portrait" src="/images/eternity-collection.webp" alt={t("Profil d’une alliance éternité en or à griffes partagées","פרופיל של טבעת איטרניטי מלאה עם שיניים משותפות","Profile of a full eternity band with shared prongs")}/></a>
      <div><h2 id="new-full-eternity">{catName("eternity",lang)}</h2><p>{bandIntroduction("eternity",lang)}</p>
        <a className="underline" href="#collection/eternity">{t("Voir les tours complets","לטבעות בשיבוץ מלא","Explore full eternity rings")}</a></div>
    </section>}
    {publishedCategories.includes("necklace") && <section className="station-feature" aria-labelledby="new-tennis-necklaces">
      <a href="#collection/necklace"><img className="station-portrait" src="/images/collection-colliers-riviere.webp" alt={necklacePortraitAlt(lang)}/></a>
      <div><h2 id="new-tennis-necklaces">{catName("necklace",lang)}</h2>
        <p>{t("Brillants ronds de 2 à 5 mm en ligne uniforme, ou dégradés symétriques avec un diamant central de 0,40 à 4 ct.","יהלומים עגולים בקוטר אחיד של 2 עד 5 מ״מ, או בדירוג סימטרי עם יהלום מרכזי של 0.40 עד 4 קראט.","Round brilliants in a uniform line from 2 to 5 mm, or a symmetric graduation to a 0.40–4 ct centre diamond.")}</p>
        <a className="underline" href="#collection/necklace">{t("Découvrir les colliers rivière","לשרשראות הטניס","Explore the tennis necklaces")}</a>
      </div>
    </section>}
    {publishedCategories.includes("ear") && <section className="station-feature" aria-labelledby="new-studs">
      <a href="#collection/ear"><StudioImage className="station-portrait" src={galleryPhoto("oval-stud-prong","yellow","profile",1)} alt={t("Puce ovale à griffes en or jaune","עגיל אובלי בזהב צהוב","Yellow gold oval prong stud")}/></a>
      <div><h2 id="new-studs">{t("Les puces en diamant","עגילי יהלום צמודים","Diamond stud earrings")}</h2>
        <p>{t("Du brillant rond en Martini au cœur à deux étages, dix formes de 1 à 3 ct par pierre.","עשר צורות יהלום, ממרטיני עגול ועד לב בבית אבן בשתי קומות. 1 עד 3 קראט לכל אבן.","Ten shapes from 1 to 3 ct per stone, from the round Martini to the two-tier heart.")}</p>
        <a className="underline" href="#collection/ear">{t("Découvrir les puces","לצפייה בעגילים","Explore the studs")}</a>
      </div>
    </section>}
    {publishedCategories.includes("u-half") && <section className="station-feature" aria-labelledby="new-u-half">
      <a href="#collection/u-half"><StudioImage className="u-band-portrait" src="/images/u-half-collection.webp" alt={l(lang,...uHalfPhotoAlt)}/></a>
      <div><h2 id="new-u-half">{catName("u-half",lang)}</h2>
        <p>{bandIntroduction("u-half",lang)}</p>
        <a className="underline" href="#collection/u-half">{t("Voir les rondes et les ovales","לדגמים העגולים והאובליים","Explore round and oval bands")}</a>
      </div>
    </section>}
    {publishedCategories.includes("chainbracelet") && <section className="station-feature" aria-labelledby="new-bracelets">
      <a href="#collection/chainbracelet"><BraceletPortrait lang={lang}/></a>
      <div>
        <h2 id="new-bracelets">{catName("chainbracelet",lang)}</h2>
        <p>{t("Un diamant au creux du poignet, sur une chaîne Forza de 1,8 mm en or jaune. Retrouvez les dix formes en serti clos, à griffes ou à halo simple.",
        "יהלום במרכז פרק היד על שרשרת פורצה מזהב צהוב ברוחב 1.8 מ״מ. גלו עשר צורות בשיבוץ כוס, בשיבוץ שיניים או בהילה אחת.",
        "A diamond at the wrist on a 1.8 mm yellow gold Forza chain. Explore ten cuts in a full bezel, a prong solitaire or a single halo.")}</p>
        <a className="underline" href="#collection/chainbracelet">{t("Voir les bracelets","לצמידים","Explore the bracelets")}</a>
      </div>
    </section>}
    {publishedCategories.includes("tennis") && <section aria-labelledby="tennis-bracelets">
      <h2 id="tennis-bracelets">{catName("tennis",lang)}</h2>
      <div className="cards">{products.filter(p=>p.category==="tennis"&&!p.calibre).map(card)}</div>
    </section>}
    {hasCalibratedTennis && <section className="station-feature" aria-labelledby="new-tennis-calibres">
      <a href="#rivieres-calibrees"><img className="station-portrait" loading="lazy" src="/images/rivieres-calibres-poignet.webp?v=atelier9" alt={calibreTitle(lang)}/></a>
      <div><h2 id="new-tennis-calibres">{calibreTitle(lang)}</h2>
        <a className="underline" href="#rivieres-calibrees">{t("Comparer les sept diamètres","להשוואת שבעת הקטרים","Compare the seven diameters")}</a>
      </div>
    </section>}
    {publishedCategories.includes("signature") && <section aria-labelledby="signature-rings">
      <h2 id="signature-rings">{catName("signature",lang)}</h2>
      <div className="cards signature-cards">{products.filter(p=>p.category==="signature").map(card)}</div>
    </section>}
    {visibleBezelFamilies.length>0 && <section aria-labelledby="bezels">
      <div className="bezel-heading">
        <h2 id="bezels">{t("Le serti clos","שיבוץ כוס","The full bezel")}</h2>
        <label>{t("Comparer une forme","השוואה לפי צורה","Compare by shape")}
          <select value={shape} onChange={event=>setShape(event.target.value)}>
            <option value="">{t("Sélection de l’atelier","בחירת האטלייה","Atelier selection")}</option>
            {cuts.map(([id,...names])=><option value={id} key={id}>{local(names,lang)}</option>)}
          </select>
        </label>
      </div>
      <div className="bezel-families">{visibleBezelFamilies.map(family=>{
        const p=byId(shape ? shape+"-"+family.category : family.example)!;
        return <article key={p.id}>
          <a className="bezel-example" href={"#piece/"+p.id}><StudioImage loading="lazy" src={galleryPhoto(p.id,"yellow","front")} alt={label(p,lang)}/></a>
          <h3><a href={"#piece/"+p.id}>{label(p,lang)}</a></h3>
          <a className="underline" href={"#collection/"+family.category}>{t(family.link[0],family.link[1],family.link[2])}</a>
        </article>;
      })}</div>
    </section>}
  </main>;
}
