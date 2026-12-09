"use client";
import {floralRing} from "../lib/floral-ring";
import {pairedProduct} from "../lib/paired-products";
import {bezelDepthMm} from "../lib/bezel-settings";
import {fancyHaloPendant} from "../lib/fancy-halo-pendants";
import {type HaloStyle, ovalHaloPendant, roundHaloPendant} from "../lib/round-halo-pendants";
import StoneComparison from "./stone-comparison";
import StudioImage from "./studio-image";
import CaratPicker from "./diamond-picker";
import GoldSwatches from "./gold-swatches";
import SolitaireSpin from "./solitaire-spin";
import ProductRecap from "./product-recap";
import {stonePhoto} from "../lib/stone-photos";
import {hiddenHaloDiameter} from "../lib/hidden-halo";
import {ovalSolitaireId} from "../lib/oval-solitaire";
import {roundSolitaireId} from "../lib/round-solitaire";
import {solitaireHandOverlay} from "../lib/solitaire-hand";
import { useEffect, useRef } from "react";
import { Heart, Plus, X } from "lucide-react";
import {isTrilogy} from "../lib/emerald-trilogy";
import { duoPendantId, type Lang, type Line, type Product, isSolitaireStud, pendantBackLabel, isDiamondBand, isRing, solitairePendantCut, golds, label, local, l, millimetres } from "../lib/catalog";
import { matchedSolitairePhotos, isCollectionRing, estimatedGalleryLabel, productAngles, galleryPhoto, gallerySpinDirectory, solitaireStudioWeight, workshopProfileWeight, type GalleryAngle } from "../lib/gallery";

const angleNames = {
  worn: ["Vue portée", "על הגוף", "Worn view"],
  front: ["Vue principale", "מבט ראשי", "Main view"],
  threequarter: ["Trois-quarts", "מבט אלכסוני", "Three-quarter view"],
  profile: ["Profil", "מבט מהצד", "Side view"],
  detail: ["Détail", "תקריב", "Detail"],
  back: ["Vue de dos","מבט מאחור","Back view"],
  engraving: ["Gravure", "חריטה", "Engraving"],
};

type Props = {
  product: Product;
  lang: Lang;
  selection: Line;
  selectedPrice: number | null;
  changeGold: (gold: string) => void;
  angle: GalleryAngle;
  setAngle: (angle: GalleryAngle) => void;
  onCaratChange: (ct: number) => void;
  onHaloChange?: (style: HaloStyle) => void;
  initialSpin?: boolean;
  favorite: boolean;
  toggleFavorite: () => void;
};

export default function ProductGallery({product, lang, selection, selectedPrice, changeGold, angle, setAngle, onCaratChange, onHaloChange, initialSpin, favorite, toggleFavorite}: Props) {
  const {gold, ct} = selection;
  const mainPhoto = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const swipe = useRef<{x:number; y:number} | null>(null);
  const ignoreTap = useRef(false);
  const t = (fr:string, he:string, en:string) => l(lang, fr, he, en);
  const metalName = local(golds.find(g => g[0] === gold)!.slice(1), lang);
  const title = label(product, lang);
  const paired = pairedProduct(product.id);
  const ovalHalo = ovalHaloPendant(product.id);
  const bezel = product.category === "bezelpendant";
  const pendant = Boolean(product.id === duoPendantId || bezel || solitairePendantCut(product.id) || fancyHaloPendant(product.id) || ovalHalo || roundHaloPendant(product.id));
  const galleryAngles = productAngles(product.id);
  useEffect(() => {
    if (angle !== "worn" || ct === null || !isRing(product)) return;
    const {connection} = navigator as Navigator & {connection?: {saveData?: boolean; effectiveType?: string}};
    if (connection?.saveData || connection?.effectiveType?.includes("2g")) return;
    const timer = window.setTimeout(() => {
      const index = product.ct.indexOf(ct);
      const adjacent = [product.ct[index-1], product.ct[index+1]].filter(weight => weight !== undefined);
      const urls = [
        ...golds.filter(([key]) => key !== gold).map(([key]) => galleryPhoto(product.id,key,"worn",ct)),
        ...adjacent.map(weight => galleryPhoto(product.id,gold,"worn",weight)),
      ];
      for (const url of urls) {
        const photo = new Image();
        photo.fetchPriority = "low";
        photo.src = solitaireHandOverlay(url) ?? url.split("#")[0];
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [product, angle, gold, ct]);
  const hiddenHalo = product.category === "hiddenhalo";
  const profileWeight = workshopProfileWeight(product.id, angle, ct);
  const cadProfile = profileWeight !== null;
  const matchedPhoto = matchedSolitairePhotos.has(product.id) && angle !== "profile";
  const chainBracelet = product.category === "chainbracelet";
  const sizedStud = isSolitaireStud(product.id);
  const cadStudio = product.id === floralRing.id || isTrilogy(product.id) || Boolean(paired) || sizedStud || chainBracelet || matchedPhoto || pendant || isCollectionRing(product.id) || solitaireStudioWeight(product.id, ct) !== null ||
    (product.category === "plain" && (angle === "threequarter" || angle === "profile")) ||
    (product.id === "pear-plain" && (angle === "front" || angle === "worn"));
  const originalStudio = cadStudio || product.id === roundSolitaireId || product.id === ovalSolitaireId || cadProfile;
  const simulated = !cadStudio && !cadProfile && stonePhoto(product.id, gold, angle, ct);
  const usesReferencePhoto = !originalStudio && !simulated && product.ct.length > 1;
  const referenceLabel = product.category==="tennis" ? t("Photo du modèle à 3 ct. Le 360° suit le poids et la longueur choisis.","צילום הדגם ב־3 קראט. תצוגת 360° מותאמת למשקל ולאורך שנבחרו.","Model photographed at 3 ct. The 360° view follows the selected weight and length.") : sizedStud ? t("Vue de référence · 1 ct par pierre","תמונת דגם · 1 קראט לאבן","Reference view · 1 ct per stone") : t("Photo de référence du modèle", "תמונת הדגם להמחשה", "Model reference photo");
  const spinDirectory = gallerySpinDirectory(product.id, ct, selection.back, selection.size);
  const angleLabel = (view:GalleryAngle) => {
    if(paired?.kind==="bracelet"){
      if(view==="profile") return t("Profil du motif","המוטיב מהצד","Setting profile");
      if(view==="threequarter" || view==="worn") return t("Bracelet entier","הצמיד במלואו","Whole bracelet");
    }
    if(bezel && view==="back") return pendantBackLabel("open",lang);
    if(pendant && view==="front") return t("Vue de face","מבט מלפנים","Front view");
    if(bezel && view==="worn") return t("En main","ביד","Held in hand");
    if((product.id === duoPendantId || solitairePendantCut(product.id)) && view==="worn") return t("En main","ביד","Held in hand");
    if((ovalHalo || fancyHaloPendant(product.id)) && view==="worn") return t("Porté en main","מוצג ביד","Held in hand");
    if(pendant && view==="worn") return t("Porté","בענידה","Worn");
    if(view==="worn"){
      if(product.category==="tennis"||product.category==="chainbracelet") return t("Au poignet","על פרק היד","On the wrist");
      if(product.category==="ear") return t("À l’oreille","על האוזן","On the ear");
      if(["necklace","pendant","pendanthalo","bezelpendant"].includes(product.category)) return t("Au cou","על הצוואר","On the neck");
      return t("Au doigt","על האצבע","On the hand");
    }
    if(product.category==="eternity"&&view==="profile")return t("Galerie à étages","הגלריה המדורגת","Tiered gallery");
    if(product.category==="u-half"&&view==="profile") return t("Profil en U","שיבוץ U מהצד","U-prong profile");
    if(sizedStud || paired?.kind==="ear"){
      if(view==="front")return t("Vue de face","מבט מלפנים","Front view");
      if(view==="profile")return t("Profil et fermoir","פרופיל וסוגר","Profile and back");
    }
    if(product.stud){
      if(view==="front")return t("La paire de face","הזוג מלפנים","Pair, front view");
      if(view==="profile")return t("Monture et tige","בית האבן והמוט","Setting and post");
    }
    if(product.necklace){
      if(view==="front")return t("Collier entier","השרשרת במלואה","Whole necklace");
      if(view==="profile")return t("Détail des maillons","תקריב החוליות","Link detail");
    }
    if(product.calibre){
      if(view==="front")return t("Bracelet entier","הצמיד במלואו","Whole bracelet");
      if(view==="threequarter")return t("Détail du serti","תקריב השיבוץ","Setting detail");
    }
    if(product.category==="chainbracelet"){
      if(view==="front") return t("Motif de face","המוטיב מלפנים","Face of the setting");
      if(view==="threequarter") return t("Bracelet entier","הצמיד במלואו","Whole bracelet");
    }
    if(hiddenHalo && view==="profile") return t("Profil du halo","ההילה מהצד","Halo profile");
    if(isRing(product) && view==="front") return t("Vue de dessus","מבט מלמעלה","Top view");
    return local(angleNames[view],lang);
  };
  const estimate = estimatedGalleryLabel(product.id, ct, lang);
  const description = [title, metalName, angleLabel(angle)];
  if ((!bezel || angle==="profile" || angle==="worn") && (originalStudio || simulated) && ct !== null) description.push(ct.toLocaleString(lang) + " ct");
  if (estimate) description.push(estimate);
  if (usesReferencePhoto) description.push(referenceLabel);
  const photoLabel = description.join(" · ");
  const alternative = usesReferencePhoto ? galleryAngles.find(view => stonePhoto(product.id, gold, view, ct)) : undefined;
  const bezelDepth = bezel && angle === "profile" ? bezelDepthMm(product.cut, Math.round((ct ?? 1) * 100)) : undefined;
  const depthLabel = bezelDepth === undefined ? "" : millimetres(bezelDepth, lang);
  const currentPhoto = galleryPhoto(product.id,gold,angle,ct,selection.back);
  const pairedCaption = currentPhoto.startsWith("/models/")
    ? t("Rendu 3D","הדמיית תלת־ממד","3D rendering") : t("Vue studio","תמונת סטודיו","Studio view");
  const caption = paired
    ? pairedCaption + " · " + (ct ?? 1).toLocaleString(lang) + (paired.kind==="ear"
      ? t(" ct par pierre"," קראט לאבן"," ct per stone") : t(" ct au centre"," קראט באבן המרכזית"," ct centre stone"))
    : bezel
    ? bezelDepth !== undefined
      ? t("Profondeur du chaton", "עומק בית האבן", "Setting depth") + " " + depthLabel + " · " + (ct ?? 1).toLocaleString(lang) + " ct"
      : (angle === "profile" || angle === "worn") && ct !== null ? ct.toLocaleString(lang) + " ct" : referenceLabel
    : angle === "engraving"
    ? t("Signature DANIELY à 3 h, à l’intérieur de l’anneau", "חתימת DANIELY בתוך הטבעת, במיקום השעה 3", "DANIELY signature at 3 o’clock inside the band")
    : estimate && ct !== null ? estimate + " · " + ct.toLocaleString(lang) + " ct"
    : cadStudio && ct !== null
    ? t("Rendu après sertissage", "הדמיה לאחר שיבוץ", "Simulated finished setting") + " · " + ct.toLocaleString(lang) + " ct"
    : profileWeight !== null
    ? t("Dessin d’atelier", "שרטוט הסדנה", "Workshop drawing") + " · " + profileWeight.toLocaleString(lang) + " ct"
    : simulated && ct !== null
    ? t("Simulation de proportions", "הדמיית פרופורציות", "Simulated proportions") + " · " + ct.toLocaleString(lang) + " ct"
    : usesReferencePhoto ? referenceLabel : t("Visuel de création","הדמיית עיצוב","Design rendering");
  const approvedHand = angle === "worn" && matchedPhoto;
  const compareStones = product.category!=="tennis" && product.stud!=="prong" && usesReferencePhoto && !alternative && !(angle === "worn" && isRing(product));
  const thumbnails = (large:boolean) => <div data-views={galleryAngles.length} className={"gallery-thumbs" + (large ? " expanded" : "") + (galleryAngles.length === 5 ? " five-angle-thumbs" : "")} role="group" aria-label={t("Angles de vue","זוויות צילום","Viewing angles")}>
    {galleryAngles.map(view => <button key={view} type="button" onClick={() => setAngle(view)} aria-label={angleLabel(view)} aria-pressed={angle === view}>
      <StudioImage studio={view!=="worn"} src={galleryPhoto(product.id,gold,view,ct,selection.back)} alt="" loading={paired ? "lazy" : undefined}/>
    </button>)}
  </div>;

  function startSwipe(e: React.TouchEvent) {
    ignoreTap.current = false;
    swipe.current = e.touches.length === 1 ? {x:e.touches[0].clientX,y:e.touches[0].clientY} : null;
  }
  function endSwipe(e: React.TouchEvent) {
    if (!swipe.current || !e.changedTouches.length) return;
    const dx = e.changedTouches[0].clientX - swipe.current.x;
    const dy = e.changedTouches[0].clientY - swipe.current.y;
    swipe.current = null;
    if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    ignoreTap.current = true;
    const step = (dx < 0 ? 1 : -1) * (lang === "he" ? -1 : 1);
    setAngle(galleryAngles[(galleryAngles.indexOf(angle) + step + galleryAngles.length) % galleryAngles.length]);
  }
  function openZoom() {
    if (!ignoreTap.current) dialog.current?.showModal();
    ignoreTap.current = false;
  }
  return <div className={"jewel-gallery" + (simulated ? " sized-photos" : "")}>
    <div className={approvedHand ? "detailpic approved-hand-view" : "detailpic"} data-view={angle} ref={mainPhoto}>
      <button type="button" onClick={openZoom} onTouchStart={startSwipe} onTouchEnd={endSwipe} onTouchCancel={()=>{swipe.current=null}} aria-label={t("Agrandir le visuel","הגדלת תמונה","Enlarge image")}>
        <StudioImage studio={angle!=="worn"} src={currentPhoto} alt={photoLabel}/><span><Plus size={19}/></span>
      </button>
      {spinDirectory && <SolitaireSpin lang={lang} directory={spinDirectory} gold={gold} metalName={metalName}
        product={product} carat={ct} onCaratChange={onCaratChange} onGoldChange={changeGold}
        onHaloChange={onHaloChange} initialOpen={initialSpin} initialView={angle}/>}
      {(!chainBracelet || paired) && <GoldSwatches className="gallery-metals" gold={gold} lang={lang} onChange={changeGold}/>}
      <button type="button" className={"like "+(favorite?"liked":"")} onClick={toggleFavorite} aria-label={t("Favori","מועדף","Favourite")} aria-pressed={favorite}><Heart/></button>
    </div>
    <ProductRecap mainPhoto={mainPhoto} product={product} selection={selection} selectedPrice={selectedPrice}
      lang={lang} metalName={metalName} photo={currentPhoto} description={photoLabel} onZoom={()=>dialog.current?.showModal()}/>
    {thumbnails(false)}
    <small className="caption" aria-live="polite">{caption}{chainBracelet && <> · Forza <bdi>{(1.8).toLocaleString(lang)} mm</bdi></>} · {metalName}{hiddenHalo && angle==="profile" && ct!==null && " · Ø "+hiddenHaloDiameter(ct).toLocaleString(lang)+" mm"}{isDiamondBand(product)?" · "+t("Proportions indicatives selon le calibre","הפרופורציות להמחשה ומשתנות לפי גודל האבנים","Illustrative proportions vary by stone size"):(angle==="worn" && !usesReferencePhoto && !simulated)&&" · "+t("Proportions indicatives","המחשה של הפרופורציות","Illustrative scale")}</small>
    {alternative && <button type="button" className="underline" onClick={()=>setAngle(alternative)}>
      {t("Voir la pierre sélectionnée", "לצפייה באבן שנבחרה", "View the selected stone")}
    </button>}
    {compareStones && <StoneComparison product={product} gold={gold} ct={ct} lang={lang}/>}
    <dialog ref={dialog} className="gallery-dialog" aria-label={photoLabel} onClick={e => {if(e.target===dialog.current)dialog.current.close()}}>
      <div className={"expanded-gallery" + (product.ct.length ? " with-carat-picker" : "")}>
        <button className="close-gallery" type="button" autoFocus onClick={()=>dialog.current?.close()} aria-label={t("Fermer","סגירה","Close")}><X/></button>
        <StudioImage className="expanded-photo" studio={angle!=="worn"} src={currentPhoto} alt={photoLabel} onTouchStart={startSwipe} onTouchEnd={endSwipe}/>
        {(estimate || usesReferencePhoto) && <small className="caption">{estimate ?? referenceLabel}</small>}
        {compareStones && <StoneComparison product={product} gold={gold} ct={ct} lang={lang}/>}
        <CaratPicker product={product} ct={ct} lang={lang} onChange={onCaratChange}/>
        {thumbnails(true)}
      </div>
    </dialog>
  </div>;
}
