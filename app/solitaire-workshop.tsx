import { l, type Lang, type Line } from "../lib/catalog";
import {roundProngDiameter, roundSolitaireId, roundSolitaireImages} from "../lib/round-solitaire";
import {finishedMetalRatio, mountingGrams, solitaireMeasurement} from "../lib/solitaire-cad";
import {galleryPhoto} from "../lib/gallery";

export function SolitaireDrawing({selection, lang}: {selection: Line; lang: Lang}) {
  const {id, ct} = selection;
  const row = solitaireMeasurement(id, ct);
  if (!row || ct === null) return null;
  const t = (fr: string, he: string, en: string) => l(lang, fr, he, en);
  const base = id === roundSolitaireId ? roundSolitaireImages(ct) + "/cad-"
    : "/images/workshop-9434/" + id.slice(0, -6) + "/" + Math.round(100 * ct) + "/";
  return <details className="atelier-drawing">
    <summary>{t("Voir le dessin d’atelier", "לצפייה בשרטוט הסדנה", "View the workshop drawing")} · 9434</summary>
    <div className="cad-views">
      {([
        ["face", t("Vue de dessus", "מבט מלמעלה", "Top view")],
        ["profile", t("Vue de profil", "מבט מהצד", "Side view")],
      ] as const).map(([view, subtitle]) => <figure key={view}>
        <img loading="lazy" src={base + view + ".webp"} alt={subtitle}/>
      </figure>)}
    </div>
    <p>{t("CAO avant sertissage", "הדמיית תיב״ם לפני השיבוץ", "CAD before setting")} · {t("Taille 54", "מידה 54", "EU size 54")} · {t("Pierre modélisée", "משקל האבן במודל", "Modelled stone")} {row.actualCt.toLocaleString(lang)} ct</p>
    {id === roundSolitaireId && <p>{t("Après sertissage · Diamètre des griffes au feuilletis", "לאחר השיבוץ · קוטר השיניים בגובה חגורת היהלום", "After setting · Prong diameter at the girdle")} · Ø {roundProngDiameter(row.widthMm).toLocaleString(lang, {minimumFractionDigits: 2})} mm</p>}
    {id === "emerald-plain" && ct === 2 && <>
      <div className="cad-views cad-finished-views">
        {(["front", "threequarter"] as const).map(view => <figure key={view}>
          <img loading="lazy" src={galleryPhoto(id, selection.gold, view, ct)}
            alt={view === "front" ? t("Monture sertie vue de dessus", "מבט על דגם השיבוץ", "Top view of the set mounting") : t("Monture sertie de trois-quarts", "מבט אלכסוני על דגם השיבוץ", "Three-quarter view of the set mounting")}/>
        </figure>)}
      </div>
      <p>{t("Monture 2 ct d’après le STL · Simulation après sertissage", "הדמיה לאחר שיבוץ לפי קובץ ה־STL של דגם 2 קראט", "2 ct mounting from the STL · Simulated after setting")}</p>
    </>}
  </details>;
}

export function SolitaireWeight({selection, lang}: {selection: Line; lang: Lang}) {
  const row = solitaireMeasurement(selection.id, selection.ct);
  if (!row || (selection.karat !== 14 && selection.karat !== 18)) return null;
  const rawWeight = mountingGrams(row, selection.size, selection.gold, selection.karat);
  const weight = (rawWeight * finishedMetalRatio).toLocaleString(lang, {minimumFractionDigits: 1, maximumFractionDigits: 1});
  return <p aria-live="polite" aria-atomic="true">
    {l(lang, `Monture en or ${selection.karat} K`, `משקל הזהב (${selection.karat} קראט)`, `${selection.karat}K gold mounting`)}
    {" · "}{l(lang, `env. ${weight} g`, `כ־${weight} גרם`, `approx. ${weight} g`)}
  </p>;
}
