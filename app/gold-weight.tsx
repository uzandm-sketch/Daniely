import {floralRing} from "../lib/floral-ring";
import {duoPendantId, isPendant, isBracelet, l, type Lang, type Line, type Product} from "../lib/catalog";
import {estimatedGoldWeights} from "../lib/gold-weight";

export default function GoldWeight({product, selection, lang}: {product: Product; selection: Line; lang: Lang}) {
  const t = (fr: string, he: string, en: string) => l(lang, fr, he, en);
  if (product.id === floralRing.id && selection.gold === "yellow" && selection.size === floralRing.size) {
    const mass = floralRing.yellowGoldGrams[selection.karat === 18 ? 18 : 14];
    return <p aria-live="polite">{t("Poids estimé en or jaune", "משקל משוער בזהב צהוב", "Estimated yellow gold weight")} {selection.karat} K · <bdi>{mass.toLocaleString(lang)} {t("g","גרם","g")}</bdi></p>;
  }
  if (product.id === duoPendantId) {
    if (selection.gold !== "yellow") return null;
    const grams = (selection.karat === 14 ? 1.89 : 2.26).toLocaleString(lang, {minimumFractionDigits:2});
    return <p aria-live="polite">{t("Monture seule en or jaune","משקל בית האבן בלבד בזהב צהוב","Yellow gold setting only")} {selection.karat} K · {t("env.","כ־","approx.")} {grams} {t("g hors chaîne (estimation CAO).","גרם ללא השרשרת (לפי מודל התלת־ממד).","g excluding chain (CAD estimate).")}</p>;
  }
  const weights = estimatedGoldWeights(product, selection);
  const range = weights?.[selection.karat === 18 ? 18 : 14];
  const fmt = new Intl.NumberFormat(lang, {minimumFractionDigits: 1, maximumFractionDigits: 1});
  const scope = isPendant(product) ? t("Chaîne et fermoir compris.", "כולל שרשרת וסוגר.", "Includes chain and clasp.")
    : isBracelet(product) || product.necklace ? t("Fermoir compris.", "כולל סוגר.", "Includes the clasp.")
    : product.category === "ear" ? t("Poids de la paire, fermoirs compris.", "משקל הזוג כולל סוגרים.", "For the pair, including closures.") : "";
  return <p aria-live="polite" aria-atomic="true">
    {t(`Poids d’or ${selection.karat} K`, `משקל הזהב (${selection.karat} קראט)`, `${selection.karat}K gold weight`)} · {range
      ? <>{t("env.", "כ־", "approx.")} <bdi>{fmt.format(range[0])}–{fmt.format(range[1])}</bdi> {t("g","גרם","g")}</>
      : t("sur devis","בהצעת המחיר","on request")}. {scope}
  </p>;
}
