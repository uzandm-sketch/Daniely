import {fancyHalfCut, fancyHalfSummary} from "../lib/fancy-half";
import {riviereEstimate} from "../lib/riviere";
import {tennisEmeraldRoundId,tennisWeightLabel} from "../lib/tennis-emerald-round";
import {isTrilogy, trilogyDetails} from "../lib/emerald-trilogy";
import {halfBandId, halfBandEstimate, halfBandCaratLabel} from "../lib/half-band";
import StudioImage from "./studio-image";
import { useEffect, useState, type RefObject } from "react";
import {
  pendantBackLabel, formatMeasure, isRing, l, modelNumber, money, refLabel, solitaireDimensions, totalWeight,
  type Lang, type Line, type Product,
} from "../lib/catalog";

export function stoneDetails(product: Product, selection: Line, lang: Lang) {
  if (product.id === tennisEmeraldRoundId) return tennisWeightLabel(selection.size,lang);
  if (product.necklace || product.category==="tennis") return riviereEstimate(product,selection.size,selection.ct,lang);
  if (isTrilogy(product.id)) return trilogyDetails(selection.ct,lang,product.id);
  if (selection.stoneWidthMm !== undefined) {
    const measure=formatMeasure(selection.stoneWidthMm, selection.stoneLengthMm, lang);
    const cut=fancyHalfCut(product.id);
    if(cut)return fancyHalfSummary(cut,selection.size,selection.stoneWidthMm,lang);
    if(product.id===halfBandId){
      const {count}=halfBandEstimate(selection.stoneWidthMm,selection.size);
      return count+" × "+measure+" · "+halfBandCaratLabel(selection.stoneWidthMm,selection.size,lang);
    }
    return measure;
  }
  if (selection.ct === null) return "";
  const ct = selection.ct.toLocaleString(lang) + " ct";
  const dimensions = solitaireDimensions(product.id, selection.ct, lang);
  if (dimensions) return ct + " (" + dimensions + ")";
  if (product.stud) return ct + " " + l(lang, "par pierre", "לכל אבן", "per stone");
  if (totalWeight(product)) return ct + " " + l(lang, "au total", "בסך הכול", "total");
  return ct;
}

type Props = {
  mainPhoto: RefObject<HTMLDivElement | null>;
  product: Product;
  selection: Line;
  lang: Lang;
  selectedPrice: number | null;
  metalName: string;
  photo: string;
  description: string;
  onZoom: () => void;
};

export default function ProductRecap({mainPhoto, product, selection, lang, selectedPrice, metalName, photo, description, onZoom}: Props) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const target = mainPhoto.current;
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => {
      // Hand off slightly before the final sliver of the large photo disappears.
      setVisible(entry.boundingClientRect.top < 0 && entry.intersectionRatio <= 0.15);
    }, {threshold: [0, 0.15]});
    observer.observe(target);
    return () => observer.disconnect();
  }, [mainPhoto]);

  if (!visible) return null;
  const t = (fr: string, he: string, en: string) => l(lang, fr, he, en);
  const stone = stoneDetails(product, selection, lang);
  const size = isRing(product) ? t("Taille", "מידה", "Size") + " " + selection.size
    : selection.size !== "—" ? selection.size + t(" cm", " ס״מ", " cm") : "";
  return <aside className="product-recap" aria-label={t("Votre sélection", "הבחירה שלך", "Your selection")}>
    <button className="recap-photo" type="button" onClick={onZoom} aria-label={t("Agrandir le visuel", "הגדלת תמונה", "Enlarge image") + " · " + description}>
      <StudioImage src={photo} alt={description}/>
    </button>
    <div className="recap-info" dir={lang === "he" ? "rtl" : "ltr"}>
      <div className="recap-price"><span>{refLabel(modelNumber(product), lang)}</span>
        <strong>{money(selectedPrice, lang)}</strong>{selectedPrice !== null && <small>{t("TTC", "כולל מע״מ", "incl. VAT")}</small>}
      </div>
      <div className="recap-details">
        <span><i className={selection.gold} aria-hidden="true"/>{metalName} <bdi>{selection.karat} K</bdi></span>
        {stone && <span><bdi>{stone}</bdi></span>}
        {product.category==="bezelpendant" && <span>{pendantBackLabel(selection.back,lang)}</span>}
        {size && <span><bdi>{size}</bdi></span>}
      </div>
    </div>
  </aside>;
}
