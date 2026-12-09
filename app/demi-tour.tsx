"use client";
import {fancyHalfCut, fancyHalfMeasure, fancyHalfCalibre, fancyHalfSetting, fancyHalfStoneLabel} from "../lib/fancy-half";
import {fancyHalfLayout} from "../lib/fancy-half-layout";
import FancyBandCalibres from "./fancy-band-calibres";
import {local} from "../lib/catalog";
import {useRef,useState} from "react";
import {ChevronRight,Heart,Plus,ShoppingBag,X} from "lucide-react";
import {pieceRoute} from "../lib/favorites";
import {initial,l,money,type Lang,type Line,type Product} from "../lib/catalog";
import {halfBandSizes,halfBandSize,halfBandDiameters,halfBandEstimate,halfBandCaratLabel,halfBandMetalAllowed,type HalfBandView,type HalfBandMetal} from "../lib/half-band";
import {DiamondChoices} from "./diamond-picker";
import GoldSwatches from "./gold-swatches";
import SolitaireSpin from "./solitaire-spin";
import DemiTourImage from "./demi-tour-image";

const views=["top","profile","threequarter","worn","detail"] as const;
type View=typeof views[number];
const titles:Record<View,[string,string,string]>={
 top:["Vue de dessus","מבט מלמעלה","Top view"],profile:["Profil","צד","Profile"],
 threequarter:["Trois-quarts","שלושה רבעים","Three-quarter"],worn:["Au doigt","על האצבע","On the hand"],
 detail:["Détail du serti","תקריב השיבוץ","Setting detail"],
};

export default function DemiTour({p,lang,query,add,favoriteKeys,toggle}:{p:Product;lang:Lang;query:string;add:(line:Line)=>void;favoriteKeys:Set<string>;toggle:(line:Line)=>void}){
 const t=(fr:string,he:string,en:string)=>l(lang,fr,he,en);
 const params=new URLSearchParams(query);
 const cut=fancyHalfCut(p.id);
 const requestedMm=Number(params.get("mm")),requestedSize=params.get("size")??"",requestedGold=params.get("gold");
 const requestedView=params.get("view") as View;
 const [diameter,setDiameter]=useState(cut?fancyHalfMeasure(cut,requestedMm).stoneWidthMm:halfBandDiameters.includes(requestedMm)?requestedMm:3.6);
 const [size,setSize]=useState(halfBandSizes.includes(requestedSize)?requestedSize:halfBandSize);
 const [gold,setGold]=useState<HalfBandMetal>(halfBandMetalAllowed(requestedGold)?requestedGold:halfBandMetalAllowed(p.defaultGold)?p.defaultGold:"yellow");
 const [view,setView]=useState<View>(views.includes(requestedView)?requestedView:"top");
 const [zoom,setZoom]=useState(false);
 const orbitOpen=useRef(params.get("view")==="orbit");
 const dialog=useRef<HTMLDialogElement>(null);
 const swipe=useRef<{x:number;y:number}|null>(null), swiped=useRef(false);
 const thumbStrip=useRef<HTMLDivElement>(null);
 const measure=cut?fancyHalfMeasure(cut,diameter):{stoneWidthMm:diameter};
 const line={...initial(p),gold,size,...measure};
 const favorite=favoriteKeys.has(pieceRoute(line));
 const {count,coverage,totalCt}=cut?fancyHalfLayout(cut,Number(size),diameter):halfBandEstimate(diameter,size);
 const title=t(p.name,p.he,p.en);
 const metals={white:t("Or blanc rhodié","זהב לבן בציפוי רודיום","Rhodium-plated white gold"),yellow:t("Or jaune","זהב צהוב","Yellow gold"),rose:t("Or rose","זהב ורוד","Rose gold")};
 const formatMm=(value:number)=>value.toLocaleString(lang)+" "+t("mm","מ״מ","mm");
 const total="≈ "+totalCt.toLocaleString(lang,{minimumFractionDigits:2,maximumFractionDigits:2})+" ct";
 const stones=cut?fancyHalfStoneLabel(cut,size,diameter,lang)+" · "+fancyHalfCalibre(cut,lang,diameter):t(count+" diamants ronds de "+formatMm(diameter),count+" יהלומים עגולים בקוטר "+formatMm(diameter),count+" round diamonds, "+formatMm(diameter)+" each");
 const alt=[title,t(...titles[view]),metals[gold],size+" EU",stones].join(" · ");
 function updateUrl(d:number,s:string,g:HalfBandMetal,v:HalfBandView){
  const next=new URLSearchParams(location.hash.split("?")[1]??"");
  if(cut)next.set("length",String(fancyHalfMeasure(cut,d).stoneLengthMm));
  next.set("mm",String(d));next.set("size",s);next.set("gold",g);next.set("view",v);
  history.replaceState(history.state,"","#piece/"+p.id+"?"+next.toString());
 }
 function choose(d:number,s:string,g:HalfBandMetal,v:View){
  setDiameter(d);setSize(s);setGold(g);setView(v);updateUrl(d,s,g,orbitOpen.current?"orbit":v);
 }
 function chooseGold(value:string){if(halfBandMetalAllowed(value))choose(diameter,size,value,view);}
 function chooseView(v:View){
  choose(diameter,size,gold,v);
  const strip=thumbStrip.current;
  const button=strip?.querySelector<HTMLElement>('[data-angle="'+v+'"]');
  if(strip&&button&&strip.scrollWidth>strip.clientWidth){
   const diff=button.getBoundingClientRect().left-strip.getBoundingClientRect().left;
   if(diff<0||diff+button.offsetWidth>strip.clientWidth)strip.scrollBy({left:diff-(strip.clientWidth-button.offsetWidth)/2});
  }
 }
 function openZoom(){if(!swiped.current){setZoom(true);dialog.current?.showModal();}swiped.current=false;}
 function startSwipe(e:React.TouchEvent){swiped.current=false;swipe.current=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null;}
 function endSwipe(e:React.TouchEvent){
  const previous=swipe.current;swipe.current=null;if(!previous||!e.changedTouches.length)return;
  const dx=e.changedTouches[0].clientX-previous.x,dy=e.changedTouches[0].clientY-previous.y;
  if(Math.abs(dx)<45||Math.abs(dx)<Math.abs(dy)*1.5)return;
  swiped.current=true;
  const step=(dx<0?1:-1)*(lang==="he"?-1:1);
  chooseView(views[(views.indexOf(view)+step+views.length)%views.length]);
 }
 function thumbnails(expanded=false){
  return <div ref={expanded?undefined:thumbStrip} className={"gallery-thumbs band-thumbs"+(expanded?" expanded":"")} role="group" aria-label={t("Angles de vue","זוויות צילום","Viewing angles")}>
   {views.map(v=><button type="button" key={v} data-angle={v} aria-label={t(...titles[v])} aria-pressed={view===v} onClick={()=>chooseView(v)}>
    <span className="band-thumb-photo" aria-hidden="true"><DemiTourImage cut={cut} mm={diameter} size={size} gold={gold} view={v} alt="" thumbnail/></span>
   </button>)}
  </div>;
 }
 return <main className="wrap detail band-detail">
  <div className="crumb"><a href="#collection">{t("Collection","קולקציה","Collection")}</a><ChevronRight size={14}/><a href="#collection/u-half">{t("Demi-alliances","טבעות חצי איטרניטי","Half-eternity rings")}</a></div>
  <h1 className="product-title">{title}</h1>
  <div className="detailgrid">
   <div className="jewel-gallery">
    <div className="detailpic" data-view={view}>
     <button type="button" onClick={openZoom} onTouchStart={startSwipe} onTouchEnd={endSwipe} onTouchCancel={()=>{swipe.current=null;}} aria-label={t("Agrandir le visuel","הגדלת תמונה","Enlarge image")}>
      <DemiTourImage cut={cut} mm={diameter} size={size} gold={gold} view={view} alt={alt}/><span><Plus size={19}/></span>
     </button>
     <SolitaireSpin product={p} lang={lang} directory={"/models/demi-tour/atelier.bin?v=ogive-1#"+size+"/"+diameter+(cut?"/"+cut:"")} gold={gold} metalName={metals[gold]} carat={null}
      band={{size,mm:diameter,view,total,cut}} onBandMmChange={mm=>choose(mm,size,gold,view)} initialOpen={params.get("view")==="orbit"} onOpenChange={open=>{orbitOpen.current=open;updateUrl(diameter,size,gold,open?"orbit":view);}} onGoldChange={chooseGold}/>
     <GoldSwatches className="gallery-metals" gold={gold} lang={lang} onChange={chooseGold}/>
     <button className={"like "+(favorite?"liked":"")} type="button" aria-label={t("Favori","מועדף","Favourite")} aria-pressed={favorite} onClick={()=>toggle(line)}><Heart/></button>
    </div>
    {thumbnails()}
    <small className="caption" aria-live="polite">{t("Visuel de création","הדמיית עיצוב","Design rendering")} · {metals[gold]}</small>
   </div>
   <section className="detailcopy">
    <p className="price" aria-live="polite"><bdi>{total}</bdi> <small>{t("au total","בסך הכול","total")}</small></p>
    <p className="band-count" aria-live="polite">{stones}</p>
    {cut&&<FancyBandCalibres cut={cut} mm={diameter} lang={lang} onChange={mm=>choose(mm,size,gold,view)}/>}
    {!cut&&<DiamondChoices legend={t("Diamètre de chaque brillant","קוטר כל יהלום","Diameter of each brilliant")} values={Array.from(halfBandDiameters)} selected={diameter}
     label={formatMm} onChange={d=>choose(d,size,gold,view)}/>}
    <div className="config options"><label>{t("Tour de doigt (EU)","מידת טבעת (EU)","Ring size (EU)")}
     <select value={size} id="demi-tour-size" onChange={e=>choose(diameter,e.target.value,gold,view)}>{halfBandSizes.map(s=><option key={s} value={s}>{s} EU</option>)}</select>
    </label></div>
    <button type="button" className="darkbtn addbtn" onClick={()=>add(line)}><ShoppingBag size={18}/>{t("Ajouter pour un devis","להוסיף לבקשת הצעת מחיר","Add to quotation")}</button>
    <div className="productnotes"><details open><summary>{t("Détails du bijou","פרטי התכשיט","Jewellery details")}</summary>
     <p>{cut?local([...fancyHalfSetting[cut]],lang):t("Brillants ronds à griffes partagées","יהלומים עגולים בשיניים משותפות","Round brilliants in shared prongs")} · {metals[gold]} 14 K</p>
     <p>{cut==="constellation"?t("Jonc bombé de 4 mm de large","טבעת קמורה ברוחב 4 מ״מ","4 mm domed band"):t("Environ "+Math.round(coverage)+" % du tour serti","כ־"+Math.round(coverage)+"% מההיקף משובץ","About "+Math.round(coverage)+"% of the band is set")} · {cut?total:halfBandCaratLabel(diameter,size,lang)}</p>
     <p>{money(null,lang)}. {t("L’atelier confirme le poids exact des diamants retenus pour le devis.","האטלייה יאשר את משקל היהלומים המדויק להצעת המחיר.","The atelier confirms the exact weight of the selected diamonds in the quotation.")}</p>
    </details></div>
   </section>
  </div>
  <dialog ref={dialog} className="gallery-dialog" aria-label={alt} onClose={()=>setZoom(false)} onClick={e=>{if(e.target===dialog.current)dialog.current.close();}}>
   {zoom&&<div className="expanded-gallery"><button className="close-gallery" type="button" autoFocus onClick={()=>dialog.current?.close()} aria-label={t("Fermer","סגירה","Close")}><X/></button>
    <div className="band-enlarged" onTouchStart={startSwipe} onTouchEnd={endSwipe}><DemiTourImage cut={cut} mm={diameter} size={size} gold={gold} view={view} alt={alt} enlarged/></div>{thumbnails(true)}
   </div>}
  </dialog>
 </main>;
}
