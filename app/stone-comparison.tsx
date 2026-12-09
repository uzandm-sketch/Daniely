import StudioImage from "./studio-image";
import {l, totalWeight, type Lang, type Product} from "../lib/catalog";
import {diamondMeasurement} from "../lib/solitaire-cad";
import {stoneScale} from "../lib/stone-proportions";

export default function StoneComparison({product, gold, ct, lang}: {product: Product; gold: string; ct: number | null; lang: Lang}) {
  const weight = product.necklace?.style === "graduated" ? product.necklace.centreCt
    : product.stud || !totalWeight(product) ? ct : null;
  if (!weight || weight === 1) return null;
  const cut = product.cut;
  const base = diamondMeasurement(cut, 1);
  const width = (base?.widthMm ?? 6) * 5.5;
  const height = (base?.lengthMm ?? 6) * 5.5;
  const photo = "/images/calibres/" + cut + "-" + gold + ".webp#finish/" + cut + "-calibre/" + gold + "/front";
  const selected = stoneScale(cut, weight, 1, false);
  const title = l(lang, "Comparaison sur griffes", "השוואת גודל בשיבוץ שיניים", "Stone size on prongs");
  return <figure className="stone-comparison" aria-label={title}>
    <figcaption>{title}<small>{l(lang, "Proportions indicatives", "להמחשת הפרופורציות", "Illustrative proportions")}</small></figcaption>
    <span className="comparison-stone"><span><StudioImage src={photo} alt="" style={{width, height}}/></span><bdi>1 ct</bdi></span>
    <span className="comparison-stone"><span><StudioImage src={photo} alt="" style={{width: width * selected.across, height: height * selected.along}}/></span><bdi>{weight.toLocaleString(lang)} ct</bdi></span>
  </figure>;
}
