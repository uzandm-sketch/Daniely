"use client";
import {useState} from "react";
import {Heart} from "lucide-react";
import {pendantBackLabel, byId, golds, isRing, l, label, local, money, price, type Lang, type Line} from "../lib/catalog";
import {galleryPhoto, catalogueAngle} from "../lib/gallery";
import {pieceRoute} from "../lib/favorites";
import {stoneDetails} from "./product-recap";
import {halfBandId,halfBandMetalAllowed} from "../lib/half-band";
import {fancyHalfCut} from "../lib/fancy-half";
import DemiTourImage from "./demi-tour-image";
import DemiTourHand from "./demi-tour-hand";
import StudioImage from "./studio-image";

export default function FavoriteGrid({lines, lang, worn, toggle}: {
  lines: Line[]; lang: Lang; worn: boolean; toggle: (line: Line) => void;
}) {
  const [pair, setPair] = useState<[string, string] | null>(null);
  const t = (fr: string, he: string, en: string) => l(lang, fr, he, en);
  const options = lines.map(line => {
    const product = byId(line.id)!;
    const key = pieceRoute(line);
    const gold = local(golds.find(([id]) => id === line.gold)!.slice(1), lang);
    const metal = gold + " " + line.karat + " K";
    const size = isRing(product) ? t("Taille", "מידה", "Size") + " " + line.size
      : line.size === "—" ? "" : line.size + t(" cm", " ס״מ", " cm");
    const stone = stoneDetails(product, line, lang);
    const name = label(product, lang);
    const back = product.category==="bezelpendant" ? pendantBackLabel(line.back,lang) : "";
    const description = [name, stone, metal, size, back].filter(Boolean).join(" · ");
    return {line, key, name, description, metal, size, stone, back, amount: price(product, line)};
  });
  const comparing = pair !== null && options.length > 2;
  const first = options.find(option => option.key === pair?.[0]) ?? options[0];
  const second = options.find(option => option.key === pair?.[1] && option !== first)
    ?? options.find(option => option !== first);
  const shown = comparing && second ? [first, second] : options;
  return <>
    {options.length > 2 && <button type="button" className="favorite-compare-toggle" aria-pressed={comparing}
      onClick={() => setPair(comparing ? null : [options[0].key, options[1].key])}>
      {comparing ? t("Voir tous mes favoris", "לכל המועדפים שלי", "View all my favourites")
        : t("Comparer deux favoris", "השוואת שני מועדפים", "Compare two favourites")}
    </button>}
    <div className="favorite-grid">
      {shown.map((item, index) => {
        const {line, key, name, description, metal, size, stone, back, amount} = item;
        const angle = catalogueAngle(line.id, worn);
        const cut=fancyHalfCut(line.id);
        const halfBand=line.id===halfBandId && halfBandMetalAllowed(line.gold);
        const href = "#" + key + "&view=" + (halfBand?"worn":angle);
        const other = index === 0 ? second : first;
        return <article className="card favorite-card" key={comparing ? index : key}>
          {comparing && other && <select className="favorite-picker" value={key}
            aria-label={index === 0 ? t("Premier favori", "מועדף ראשון", "First favourite") : t("Second favori", "מועדף שני", "Second favourite")}
            onChange={e => setPair(index === 0 ? [e.target.value, other.key] : [other.key, e.target.value])}>
            {options.map(option => <option key={option.key} value={option.key} disabled={option.key === other.key}>
              {option.description}
            </option>)}
          </select>}
          <div className="cardpic">
            <a href={href}>{cut&&halfBandMetalAllowed(line.gold)?<DemiTourImage cut={cut} mm={line.stoneWidthMm!} size={line.size} gold={line.gold} view={worn?"worn":"top"} alt={description} thumbnail/>:halfBand&&halfBandMetalAllowed(line.gold)?<DemiTourHand size={line.size} gold={line.gold} mm={line.stoneWidthMm??3.6} alt={description}/>:<StudioImage src={galleryPhoto(line.id, line.gold, angle, line.ct)} alt={description} loading="lazy"/>}</a>
            <button type="button" className="like liked" aria-pressed="true" onClick={() => toggle(line)}
              aria-label={t("Retirer des favoris", "הסרה מהמועדפים", "Remove from favourites") + " · " + description}><Heart/></button>
          </div>
          <a className="cardname" href={href}>{name}</a>
          {stone && <div className="favorite-stone"><bdi>{stone}</bdi></div>}
          <div className="favorite-spec">{metal}{size && <> · <bdi>{size}</bdi></>}</div>
          {back && <div className="favorite-spec">{back}</div>}
          <strong className="favorite-price">{money(amount,lang)} {amount !== null && <small>{t("TTC","כולל מע״מ","incl. VAT")}</small>}</strong>
        </article>;
      })}
    </div>
  </>;
}
