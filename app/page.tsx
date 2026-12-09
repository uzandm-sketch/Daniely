"use client";
import {usesWorkshopPave} from "../lib/workshop-pave";
import fanBandCard from "./assets/demi-tour-fan.jpg?inline";
import asscherBandCard from "./assets/demi-tour-asscher.jpg?inline";
import ribbonBandCard from "./assets/demi-tour-ribbon.jpg?inline";
import constellationBandCard from "./assets/demi-tour-constellation.jpg?inline";
import marquiseBandCard from "./assets/demi-tour-marquise.jpg?inline";
import princessBandCard from "./assets/demi-tour-princess.jpg?inline";
import DemiTourImage from "./demi-tour-image";
import {fancyHalfLayout} from "../lib/fancy-half-layout";
import {fancyHalfCut, fancyHalfMeasures, fancyHalfCalibre, fancyHalfMatchesStone} from "../lib/fancy-half";
import {riviereEstimate} from "../lib/riviere";
import {tennisEmeraldRoundId,tennisWeightLabel} from "../lib/tennis-emerald-round";
import {isTrilogy} from "../lib/emerald-trilogy";
import {fancyHaloId, fancyHaloMeasurement, fancyHaloPendant} from "../lib/fancy-halo-pendants";
import {cataloguePieceId, ovalHaloId, ovalHaloPendant, productRoute, resolvePieceId, roundHaloId, roundHaloPendant, roundHaloWeights, roundHaloStyles} from "../lib/round-halo-pendants";
import StudioImage from "./studio-image";
import {MaisonHome} from "./maison-home";
import {useFavorites} from "./use-favorites";
import FavoriteGrid from "./favorite-grid";
import {pieceRoute} from "../lib/favorites";
import {useEffect,useState,useRef} from "react";
import {ArrowUpRight,ShoppingBag,Search,Heart,Menu,X,ChevronRight,ChevronDown,SlidersHorizontal,Check,Minus,Plus,Trash2} from "lucide-react";
import {duoPendantId,type Lang,type Product,type Category,type Line,pendantBackLabel,hasCalibratedTennis,products,cuts,catalogueCuts,cats,publishedCategories,reservedIds,golds,byId,initial,currentBezelBack,validLine,price,quoteTotals,cutLabel,label,catalogueLabel,modelNumber,solitairePendantCut,numberedCatalogue,parseModelReference,originalCarat,withdrawnStudWeight,refLabel,local,catName,l,money,spec,isRing,isPendant,isBracelet,totalWeight,millimetres,bandMeasure,bandMeasures,formatMeasure,isDiamondBand,isRetiredUBand,unresolvedOval,tennisCalibreId,studWeight,isSolitaireStud,publishedStudStyles,studStyleLabel,studId,type StudStyle} from "../lib/catalog";
import RingCalibres, {BandCollection} from "./ring-calibres";
import DemiTourHand from "./demi-tour-hand";
import DemiTour from "./demi-tour";
import {halfBandId,halfBandDiameters,halfBandEstimate,halfBandCaratLabel,halfBandMetalAllowed} from "../lib/half-band";
import TennisNecklaces, {NecklaceStonePicker, NecklaceStyleField} from "./tennis-necklaces";
import CaratPicker from "./diamond-picker";
import {SolitaireDrawing, SolitaireWeight} from "./solitaire-workshop";
import {solitaireMeasurement} from "../lib/solitaire-cad";
import {ovalSolitaireId} from "../lib/oval-solitaire";
import {roundSolitaireId} from "../lib/round-solitaire";
import GoldWeight from "./gold-weight";
import ProductGallery from "./product-gallery";
import NewCreations,{hasNewCreations} from "./new-creations";
import PersonalCreator from "./personal-creator";
import {creatorName} from "../lib/personal-creator";
import TennisDiameters,{calibreTitle,TennisSettingField,TennisStonePicker} from "./tennis-diameters";
import {braceletSettings} from "../lib/settings";
import {BraceletPortrait,BraceletSettingField} from "./chain-bracelets";
import {catalogueAngle, productAngles, galleryPhoto, type GalleryAngle} from "../lib/gallery";
import {whatsappLink, pageMessage, bagMessage} from "./whatsapp";
import About, {TrustBand, INSTAGRAM} from "./about";
type T=(fr:string,he:string,en:string)=>string;
const halfBandCards = {marquise:marquiseBandCard, princess:princessBandCard, fan:fanBandCard, asscher:asscherBandCard, ribbon:ribbonBandCard, constellation:constellationBandCard};
function frontPhoto(id:string) {
 const cut=fancyHalfCut(id);
 if(cut==="oval"||cut==="emerald"||cut==="alternating"||cut==="pear")return galleryPhoto(id,"yellow","front");
 if(cut)return halfBandCards[cut];
 const p=byId(id);
 return galleryPhoto(id,p?.defaultGold??"yellow","front",p?originalCarat(p):null);
}
const keys = publishedCategories;
const nav=(hash:string)=>{if(location.hash==="#"+hash)window.scrollTo({top:0});else location.hash=hash};
const lower=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function read<T,>(key:string,def:T):T{try{return JSON.parse(localStorage.getItem(key)||"null")??def}catch{return def}}
function WhatsAppIcon(){return <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true" fill="currentColor"><path d="M16.04 3C8.86 3 3.04 8.82 3.04 16c0 2.3.6 4.54 1.74 6.52L3 29l6.65-1.74A12.94 12.94 0 0 0 16.04 29C23.22 29 29 23.18 29 16S23.22 3 16.04 3Zm0 23.62c-2.02 0-4-.54-5.72-1.57l-.41-.24-3.95 1.03 1.05-3.85-.27-.4A10.6 10.6 0 0 1 5.4 16c0-5.86 4.77-10.62 10.64-10.62 5.86 0 10.6 4.76 10.6 10.62 0 5.87-4.74 10.62-10.6 10.62Zm5.83-7.95c-.32-.16-1.89-.93-2.18-1.04-.3-.1-.51-.16-.72.16-.21.32-.83 1.04-1.01 1.25-.19.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.9-1.78-2.22-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.1-.21.05-.4-.03-.56-.08-.16-.72-1.73-.98-2.37-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.09-1.12 2.66 0 1.57 1.14 3.09 1.3 3.3.16.21 2.25 3.43 5.44 4.81.76.33 1.35.52 1.81.67.76.24 1.46.21 2.01.13.61-.09 1.89-.77 2.15-1.52.27-.74.27-1.38.19-1.52-.08-.13-.29-.21-.61-.37Z"/></svg>}
function Wordmark(){return <img className="daniely-wordmark" src="/brand/daniely-wordmark.webp" alt="DANIELY Fine Jewelry"/>}
export default function Shop(){
 const [worn,setWorn]=useState(false);
 const favorites = useFavorites();
 const favoriteKeys = new Set(favorites.lines.map(pieceRoute));
 const reservedBag = useRef<Line[]>([]);
 const [lang,setLang]=useState<Lang>("fr"),[route,setRoute]=useState(""),[ready,setReady]=useState(false),[drawer,setDrawer]=useState(false),[search,setSearch]=useState(false),[term,setTerm]=useState(""),[bag,setBag]=useState<Line[]>([]),[receipt,setReceipt]=useState("");
 useEffect(()=>{const init=read<Lang>("avel-lang","fr");if(["he","fr","en"].includes(init))setLang(init);const bs=read<any>("avel-bag",[]);
   reservedBag.current=Array.isArray(bs)?bs.filter((line:Line)=>line && (reservedIds.has(line.id) || withdrawnStudWeight(line))):[];
   setBag(Array.isArray(bs)?bs.map(currentBezelBack).filter((line:Line)=>validLine(line)||unresolvedOval(line)):[]);const change=()=>{let next=decodeRoute();
   const [section, id] = next.split("?")[0].split("/");
   if (section === "piece" && (roundHaloPendant(id) || ovalHaloPendant(id) || fancyHaloPendant(id))) {
     next = productRoute(id, new URLSearchParams(next.split("?")[1]));
     history.replaceState(history.state, "", "#" + next);
   }
   const retired = section==="piece" && (reservedIds.has(id) || isRetiredUBand(id));
   const hiddenCollection = section==="collection" && id in cats && !keys.includes(id as Category);
   if (retired || hiddenCollection || (section==="nouveautes" && !hasNewCreations) || (section==="rivieres-calibrees" && !hasCalibratedTennis)) {
     next="collection"; history.replaceState(history.state,"","#"+next);
   }
   setRoute(next);
   const [path,query=""]=next.split("?");
   const view=new URLSearchParams(query).get("view");
   if(path==="favoris")setWorn(view!=="studio");
   else if(path.startsWith("collection") && (view==="worn"||view==="studio"||path==="collection/plain"))setWorn(view==="worn");
   setDrawer(false);setSearch(false);window.scrollTo(0,0)};change();setReady(true);window.addEventListener("hashchange",change);return()=>window.removeEventListener("hashchange",change)},[]);
 useEffect(()=>{if(ready){localStorage.setItem("avel-lang",JSON.stringify(lang));document.documentElement.lang=lang;document.documentElement.dir=lang==="he"?"rtl":"ltr"}},[lang,ready]);
 useEffect(()=>{if(ready)localStorage.setItem("avel-bag",JSON.stringify([...reservedBag.current,...bag]))},[bag,ready]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){setSearch(false);setDrawer(false)}};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key)},[]);
 const t:T=(a,b,c)=>l(lang,a,b,c);
 function add(line:Line){setBag(old=>{const index=old.findIndex(v=>v.id===line.id&&(v.back??"open")===(line.back??"open")&&v.karat===line.karat&&v.ct===line.ct&&v.stoneWidthMm===line.stoneWidthMm&&v.stoneLengthMm===line.stoneLengthMm&&v.gold===line.gold&&v.size===line.size);return index===-1?[...old,{...line}]:old.map((v,i)=>i===index?{...v,qty:Math.min(10,v.qty+1)}:v)});setReceipt("");nav("panier")}
 const [path,query=""]=route.split("?");
 const [view,arg]=path.split("/"),p=byId(resolvePieceId(arg || "", new URLSearchParams(query))),cat=keys.includes(arg as Category)?arg as Category:undefined;
 const cardWeight=(p:Product)=>{
   if(p.id===tennisEmeraldRoundId)return "4 × 3 mm + Ø 3 mm";
   const cut=fancyHalfCut(p.id);
   if(cut)return fancyHalfMeasures(cut).length>1?t("2 calibres au choix","2 מידות אבן לבחירה","2 stone sizes"):fancyHalfCalibre(cut,lang);
   if(p.id===halfBandId)return t("10 diamètres au choix","10 קטרים לבחירה","10 diamond diameters");
   if(isDiamondBand(p)){const m=bandMeasure(p.cut);return formatMeasure(m.stoneWidthMm,m.stoneLengthMm,lang)}
   if(p.stud)return t("Vendues par paire","נמכר כזוג","Sold as a pair");
   if(p.necklace)return p.necklace.style==="uniform"?t("Brillants ronds","יהלומי בריליאנט עגולים","Round brilliants"):t("2 mm au fermoir","2 מ״מ ליד הסוגר","2 mm at the clasp");
   if(p.calibre)return t("Diamants ronds","יהלומים עגולים","Round diamonds");
   if (roundHaloPendant(p.id) || ovalHaloPendant(p.id) || fancyHaloPendant(p.id)) return "1–4 ct";
   const ct=(originalCarat(p) ?? p.ct[0]).toLocaleString(lang)+" ct";
   if(p.id==="toi-moi" || p.id===duoPendantId)return ct+" "+t("au total","בסך הכול","total");
   if(p.id==="trilogy-halfmoon"||isTrilogy(p.id))return ct+" "+t("au centre","במרכז","centre");
   return ct;
 };
 const renderCard=(p:Product,showWorn:boolean,width?:number,length?:number)=>{
   const angle = catalogueAngle(p.id, showWorn);
   const viewLabel = angle === "threequarter" ? t("Bracelet entier","הצמיד במלואו","Whole bracelet") : t("Vue portée","על הגוף","Worn view");
   const line = initial(p);
   if (width !== undefined && isDiamondBand(p)) Object.assign(line, bandMeasure(p.cut,width,length));
   const saved = favoriteKeys.has(pieceRoute(line));
   return <article key={p.id} className="card" data-studio-cut={angle==="front"&&p.category==="plain"?p.cut:undefined}><div className="cardpic"><a href={cardRoute(p.id,angle,width,length)}>{p.id===halfBandId&&showWorn&&halfBandMetalAllowed(line.gold)?<DemiTourHand size={line.size} mm={line.stoneWidthMm??3.6} gold={line.gold} alt={catalogueLabel(p,lang)+" · "+viewLabel}/>: <StudioImage studio={angle!=="worn"} loading="lazy" src={angle==="front"?frontPhoto(p.id):galleryPhoto(p.id,p.defaultGold??"yellow",angle)} alt={catalogueLabel(p,lang)+(angle!=="front"?" · "+viewLabel:"")}/>}</a><button aria-label={t("Favori","מועדף","Favourite")+" · "+catalogueLabel(p,lang)} aria-pressed={saved} className={"like "+(saved?"liked":"")} onClick={()=>favorites.toggle(line)}><Heart/></button></div><a href={cardRoute(p.id,angle,width,length)} className="cardname">{catalogueLabel(p,lang)}</a><div className="cardmeta"><span>{t("Or 14 K","זהב 14K","14K gold")} · {width ? formatMeasure(width,length,lang) : cardWeight(p)}</span><b>{money(p.price,lang)}</b></div></article>;
 };
 const card=(p:Product)=>renderCard(p,false);
 function changeCatalogueView(show:boolean){
   setWorn(show);
   const [path,query=""]=location.hash.split("?");
   const params=new URLSearchParams(query);
   params.set("view",show?"worn":"studio");
   history.replaceState(history.state,"",path+"?"+params.toString());
 }
 const searchTerm=lower(term.trim());
 const creatorMatch=searchTerm.length>1 && creatorName.includes(searchTerm);
 const requestedNumber=parseModelReference(term);
 const pairQuery=searchTerm.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)(?:\s*(?:mm|מ[״"]מ))?(?=\s|$)/);
 const diameterQuery=pairQuery??searchTerm.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*(?:mm|מ[״"]מ)(?=\s|$)/);
 const asNumber=(str?:string)=>str?Number(str.replace(",",".")):undefined;
 const searchedLength=asNumber(pairQuery?.[1]),searchedMm=asNumber(pairQuery?.[2]??diameterQuery?.[1]);
 const searchResults=search ? numberedCatalogue.filter(p=>{
   if(requestedNumber!==undefined)return modelNumber(p)===requestedNumber;
   const shapeNames=catalogueCuts.filter(([id])=>id===p.cut||id===p.secondaryCut).flat();
   const text=lower([p.name,p.en,p.he,catName(p.category,lang),...shapeNames].join(" "));
   if(!diameterQuery)return text.includes(searchTerm);
   const cut=fancyHalfCut(p.id);
   const matchesMm=cut?fancyHalfMatchesStone(cut,searchedMm,pairQuery?searchedLength:undefined):p.id===halfBandId?!pairQuery&&halfBandDiameters.includes(searchedMm??0):isDiamondBand(p)?bandMeasures(p.cut).some(m=>m.stoneWidthMm===searchedMm&&m.stoneLengthMm===searchedLength):
     !pairQuery&&(p.necklace?(p.necklace.style==="uniform"?p.necklace.diameterMm:p.necklace.endDiameterMm):p.calibre?.diameterMm)===searchedMm;
   return matchesMm&&searchTerm.replace(diameterQuery[0]," ").trim().split(/\s+/).every(word=>text.includes(word));
 }) : [];
 const sel=[byId("oval-hiddenhalo")!,byId("marquise-hiddenhalopave")!,byId("pear-halopave")!,byId("round-plain")!];
 const all=t("Tous les bijoux","כל התכשיטים","All jewellery");
 const newArrivals=t("Nouveautés","חדש באטלייה","New arrivals");
 const col=t("La collection","הקולקציה","The collection");
 const selected=p&&view==="piece";
 const isHome=!view||view==="accueil";
 function link(path:string,title:string){return <a href={"#"+path} onClick={()=>{setSearch(false);setDrawer(false)}}>{title}</a>}
 return <div className={isHome?"shop maison-home":"shop"} dir={lang==="he"?"rtl":"ltr"}>
 <div className="announcement"><span className="tinygem"/> {t("Joaillerie sur commande · Ramat Gan, Israël","תכשיטים בהזמנה אישית · רמת גן, ישראל","Made-to-order jewellery · Ramat Gan, Israel")}</div>
 <header><div className="headinner"><div className="headnav"><button className="navmenu ico" onClick={()=>{setDrawer(!drawer);setSearch(false)}} aria-expanded={drawer} aria-label={t("Menu","תפריט","Menu")}>{drawer?<X/>:<Menu/>}</button><a className="desklink" href="#collection">{col}</a><a className="desklink" href="#collection/plain">{catName("plain",lang)}</a></div><a className="brand" href="#accueil" aria-label="DANIELY Fine Jewelry"><Wordmark/></a><div className="headtools"><label className="langs"><select aria-label={t("Langue","שפה","Language")} value={lang} onChange={e=>setLang(e.target.value as Lang)}><option value="fr">FR</option><option value="he">עב</option><option value="en">EN</option></select><ChevronDown size={12}/></label><button className="ico" onClick={()=>{setSearch(!search);setDrawer(false);setTerm("")}} aria-label={t("Rechercher","חיפוש","Search")} aria-expanded={search}>{search?<X/>:<Search/>}</button><a className={"ico heartnav"+(favorites.lines.length?" has-favorites":"")} href="#favoris" aria-label={t("Favoris","מועדפים","Favourites")}><Heart/></a><a href="#panier" className="ico bagicon" aria-label={t("Panier","סל","Bag")}><ShoppingBag/>{bag.length>0&&<b>{bag.reduce((a,b)=>a+b.qty,0)}</b>}</a></div></div>
 {drawer&&<nav className="navpanel">{link("personal-creator",creatorName)}{hasNewCreations && link("nouveautes",newArrivals)}{link("collection",all)}{keys.map(k=><span key={k}>{link("collection/"+k,catName(k,lang))}</span>)}{link("favoris",t("Mes favoris","המועדפים שלי","My favourites"))}{link("a-propos",t("À propos","אודות","About"))}{link("guide",t("Guide de l’atelier","מדריך האטלייה","Atelier guide"))}</nav>}
 {search&&<div className="searchpanel"><label><Search/><input autoFocus value={term} onChange={e=>setTerm(e.target.value)} placeholder={t("Nom, forme ou numéro de modèle…","שם, צורה או מספר דגם…","Name, shape or model number…")}/></label><div>{creatorMatch&&link("personal-creator",creatorName)}{searchResults.slice(0,7).map(p=><a key={p.id} href={cardRoute(p.id,"front",isDiamondBand(p)?searchedMm:undefined,isDiamondBand(p)?searchedLength:undefined)} onClick={()=>setSearch(false)}><StudioImage src={frontPhoto(p.id)} alt=""/><span>{catalogueLabel(p,lang)}</span><b>{money(p.price,lang)}</b></a>)}{!searchResults.length&&!creatorMatch&&<p>{t("Aucun bijou trouvé.","לא נמצאו תכשיטים.","No matching pieces.")}</p>}</div></div>}</header>
 {view==="personal-creator"?<PersonalCreator key={route} lang={lang} query={query}/>:selected&&(p.id===halfBandId||fancyHalfCut(p.id))?<DemiTour key={route} {...{p,lang,query,add,favoriteKeys}} toggle={favorites.toggle}/>:selected?<ProductPage key={route} {...{p,lang,t,add,query}} favoriteKeys={favoriteKeys} toggle={favorites.toggle}/>:view==="collection"&&(cat==="eternity"||cat==="u-half")?<BandCollection key={route} category={cat} {...{lang,query,worn}} setWorn={changeCatalogueView} card={renderCard}/>:view==="collection"&&cat==="necklace"?<TennisNecklaces key={route} lang={lang} query={query} worn={worn} setWorn={changeCatalogueView} card={renderCard}/>:view==="rivieres-calibrees"&&hasCalibratedTennis?<TennisDiameters key={arg} lang={lang} card={card} initialDiameter={Number(arg)}/>:view==="nouveautes"?<NewCreations lang={lang} card={card}/>:view==="collection"||view==="favoris"?<Catalog key={route} {...{cat,lang,t,worn,renderCard,query}} setWorn={changeCatalogueView} list={numberedCatalogue} favorites={view==="favoris"?favorites:undefined}/>:view==="panier"?<Cart {...{lang,t,bag,setBag,receipt,setReceipt}}/>:view==="guide"?<Guide {...{t}}/>:view==="a-propos"?<About lang={lang}/>:<main>
 <MaisonHome lang={lang}/>
 <TrustBand lang={lang}/>
 <div className="categorybar"><a href="#personal-creator">{creatorName}</a>{hasNewCreations && <a href="#nouveautes">{newArrivals}</a>}{keys.map(k=><a key={k} href={"#collection/"+k}>{catName(k,lang)}</a>)}</div>
 <section className="homepieces wrap"><div className="sectionhead"><div><span className="eyebrow">{t("La sélection de l’atelier","בחירת האטלייה","The atelier edit")}</span><h2>{t("Les essentiels","פריטי המפתח","The essentials")}</h2></div><a className="underline" href="#collection">{t("Voir tout","לכל התכשיטים","View all")} <ArrowUpRight size={15}/></a></div><div className="cards">{sel.map(card)}</div></section>
 <section className="cutfeature wrap"><div className="cutimage"><StudioImage src={frontPhoto("emerald-pave")} loading="lazy" alt={t("Diamant taille émeraude sur anneau pavé","יהלום אמרלד על חישוק פאווה","Emerald-cut diamond with pavé shoulders")}/></div><div className="cutcopy"><span className="eyebrow">{t("L’art du solitaire","אמנות הסוליטר","The art of the solitaire")}</span><h2>{t("Une pierre,","אבן אחת,","One stone,")}<br/><em>{t("dix silhouettes.","עשר צורות.","ten silhouettes.")}</em></h2><p>{t("Du brillant rond aux lignes franches de l’Asscher, explorez dix formes sur des solitaires à anneau lisse, à épaules serties ou à halo.","מבריליאנט עגול ועד לקווים המדויקים של חיתוך אשר, גלו עשר צורות בטבעות סוליטר עם חישוק חלק, כתפיים משובצות או הילה.","From a round brilliant to the clean steps of an Asscher, discover ten cuts on solitaires with a polished band, pavé shoulders or a halo.")}</p><a className="underline" href="#collection/halo">{t("Explorer les halos","לטבעות ההילה","Explore halo rings")} <ArrowUpRight size={16}/></a></div></section>
 {hasCalibratedTennis&&<section className="bracelet-editorial wrap" aria-labelledby="riviere-title">
   <div className="bracelet-portrait"><img src="/images/riviere-au-poignet.webp?v=atelier9" loading="lazy" alt={t("Détail d’une rivière de diamants ovales en or jaune au poignet","תקריב של צמיד טניס מזהב צהוב עם יהלומים אובליים על פרק היד","Close-up of an oval diamond tennis bracelet in yellow gold on the wrist")}/></div>
   <div className="bracelet-copy">
     <h2 id="riviere-title">{t("Les bracelets rivière","צמידי טניס","Tennis bracelets")}</h2>
     <p>{t("Ovales, poires, marquises ou tailles émeraude. Choisissez votre ligne de diamants, votre couleur d’or et la longueur du bracelet, de 15 à 20 cm.","יהלומים בחיתוך אובל, טיפה, מרקיזה או אמרלד. בחרו את שורת היהלומים, גוון הזהב ואורך הצמיד, מ־15 עד 20 ס״מ.","Oval, pear, marquise or emerald cut. Choose your line of diamonds, your gold colour and a bracelet length from 15 to 20 cm.")}</p>
     <div className="tennis-links"><a className="underline" href="#rivieres-calibrees">{calibreTitle(lang)}</a><a className="underline" href="#collection/tennis">{t("Découvrir les rivières","לצמידי הטניס","Explore tennis bracelets")}</a></div>
   </div>
 </section>}</main>}
 {ready&&<a className="whatsapp-fab" href={whatsappLink(pageMessage(lang,location.href,Boolean(selected)))} target="_blank" rel="noopener noreferrer" aria-label={t("Écrire à l’atelier sur WhatsApp","כתבו לאטלייה בוואטסאפ","Message the atelier on WhatsApp")}><WhatsAppIcon/></a>}
 <footer><div><img className="daniely-signature" src="/brand/daniely-signature.webp" alt="DANIELY Fine Jewelry"/><span>RAMAT GAN · ISRAËL</span></div><nav>{link("personal-creator",creatorName)}{link("collection",col)}{link("a-propos",t("À propos","אודות","About"))}{link("guide",t("Guide & commande","מדריך והזמנה","Guide & ordering"))}<a href={"https://www.instagram.com/"+INSTAGRAM+"/"} target="_blank" rel="noopener noreferrer">Instagram</a>{link("favoris",t("Favoris","מועדפים","Favourites"))}</nav><small>© DANIELY Fine Jewelry</small></footer></div>
}
function cardRoute(id:string,angle:GalleryAngle,width?:number,length?:number){
 const params=new URLSearchParams();
 if(angle!=="front")params.set("view",angle);
 if(length!==undefined)params.set("length",String(length));
 if(width!==undefined)params.set("mm",String(width));
 return "#"+productRoute(id,params);
}
function decodeRoute(){try{return decodeURIComponent(location.hash.slice(1))}catch{return ""}}
function Catalog({cat,lang,t,worn,setWorn,renderCard,list,favorites,query}:{query:string;cat?:Category;lang:Lang;t:T;worn:boolean;setWorn:(show:boolean)=>void;renderCard:(p:Product,worn:boolean,width?:number)=>React.ReactNode;list:Product[];favorites?:ReturnType<typeof useFavorites>}){
 const [settingFilter,setSettingFilter]=useState(()=>{
   const style=new URLSearchParams(query).get("style") as StudStyle;
   if (cat==="ear" && publishedStudStyles.includes(style)) return style;
   if (cat==="chainbracelet" && Object.hasOwn(braceletSettings, style)) return style;
   return "all";
 });
 function pickSetting(style:string){
   setSettingFilter(style);
   const [path,search=""]=location.hash.split("?");
   const params=new URLSearchParams(search);
   if(style==="all")params.delete("style");else params.set("style",style);
   history.replaceState(history.state,"",path+(params.size?"?"+params.toString():""));
 }
 const [shape,setShape]=useState("all"),[sort,setSort]=useState("default"),[filter,setFilter]=useState(!!cat && cat!=="pendant" && cat!=="plain");
 const inCategory=(p:Product)=>!cat || p.category===cat || (cat==="pendant" && isPendant(p));
 let result=list.filter(p=>inCategory(p)&&(shape==="all"||p.cut===shape||p.secondaryCut===shape)&&(settingFilter==="all"||p.setting===settingFilter||p.stud===settingFilter));
 if((cat==="hiddenhalo"||cat==="chainbracelet")&&sort==="default") {
   const cutOrder=cuts.map(c=>c[0]);
   result.sort((a,b)=>cutOrder.indexOf(a.cut)-cutOrder.indexOf(b.cut));
 }
 if(!favorites && sort!=="default")result.sort((a,b)=>{
   if(a.price===null)return b.price===null?0:1;
   if(b.price===null)return -1;
   return sort==="low"?a.price-b.price:b.price-a.price;
 });
 const visibleIds = new Set(result.map(p=>p.id));
 const saved = favorites?.lines.filter(line=>visibleIds.has(cataloguePieceId(line.id)));
 if (saved && sort !== "default") saved.sort((a,b)=>{
   const left=price(byId(a.id)!,a), right=price(byId(b.id)!,b);
   if(left===null)return right===null?0:1;
   if(right===null)return -1;
   return sort==="low"?left-right:right-left;
 });
 const count = saved?.length ?? result.length;
 const availableCuts=cat?catalogueCuts.filter(([cut])=>list.some(p=>inCategory(p)&&(p.cut===cut||p.secondaryCut===cut))):catalogueCuts;
 return <main className={cat==="plain"?"wrap listing solitaire-listing":"wrap listing"}><div className="crumb"><a href="#accueil">{t("Accueil","דף הבית","Home")}</a><ChevronRight size={14}/>{t("Collection","קולקציה","Collection")}</div><div className={cat==="hiddenhalo"||cat==="chainbracelet"||cat==="ear"?"sectionhead hidden-head":"sectionhead"}><div>{cat!=="plain"&&<span className="eyebrow">DANIELY FINE JEWELRY</span>}<h1>{favorites?t("Mes favoris","המועדפים שלי","My favourites"):cat?catName(cat,lang):t("Tous les bijoux","כל התכשיטים","All jewellery")}</h1>{cat==="plain"&&!worn&&<p className="solitaire-scale">{t("1 ct · Taille 54","1 קראט · מידה 54","1 ct · Size 54")}</p>}{cat==="ear"&&<p className="hidden-intro">{t("Dix formes de diamants, proposées à griffes, en halo ou en serti clos. Les puces sont vendues par paire. Le caratage indiqué correspond à chaque pierre centrale.",
   "עשר צורות יהלום בשיבוץ שיניים, הילה או מסגרת זהב. העגילים נמכרים בזוגות. המשקל בקראט מתייחס לכל יהלום מרכזי.",
   "Ten diamond shapes in prong, halo and full bezel settings. Studs are sold in pairs. Carat weight is shown per centre stone.")}</p>}{cat==="tennis"&&hasCalibratedTennis&&<a className="underline" href="#rivieres-calibrees">{calibreTitle(lang)}</a>}{cat==="chainbracelet"&&<p className="hidden-intro">{t("Deux attaches latérales relient le motif à une chaîne Forza de 1,8 mm. Choisissez une forme pour comparer les trois sertissages sur le même diamant.",
    "שתי לולאות צד מחברות את המוטיב לשרשרת פורצה ברוחב 1.8 מ״מ. בחרו צורת יהלום כדי להשוות בין שלושת השיבוצים.",
    "Two side fittings connect the centrepiece to a 1.8 mm Forza chain. Select one diamond shape to compare all three settings.")}</p>}{cat==="hiddenhalo"&&<p className="hidden-intro">{t("Sous le diamant central, une fine ceinture de brillants se révèle de profil. Comparez les deux montures pour chaque forme.","מתחת ליהלום המרכזי מתגלה במבט מהצד חגורה עדינה של יהלומים. לכל צורה אפשר להשוות בין שני החישוקים.","A fine diamond rail appears in profile beneath the centre stone. Compare both band styles for each cut.")}</p>}</div>{cat==="ear"&&<img className="u-band-portrait" src={galleryPhoto("oval-stud-prong","yellow","profile",1)} alt={t("Puce ovale avec son fermoir papillon","עגיל אובלי עם סוגר פרפר","Oval stud with its butterfly back")}/>}
 {cat==="chainbracelet"&&<BraceletPortrait lang={lang}/>}{cat==="hiddenhalo"&&<StudioImage className="hidden-detail-macro" src={galleryPhoto("round-hiddenhalo", "yellow", "profile", 2)} alt={t("Halo caché rond de 2 ct en or jaune, vu de profil.","טבעת הילה נסתרת בזהב צהוב עם יהלום עגול במשקל 2 קראט, במבט מהצד.","Side view of the 2 ct round hidden halo ring in yellow gold.")}/>}</div>{!favorites&&<div className="pills"><a className={!cat?"active":""} href="#collection">{t("Tout","הכול","All")}</a>{keys.map(k=><a key={k} className={cat===k?"active":""} href={"#collection/"+k}>{catName(k,lang)}</a>)}</div>}<div className="filterbar"><span>{count} {count===1?t("pièce","פריט","piece"):t("pièces","פריטים","pieces")}</span><div className="catalog-views" role="group" aria-label={t("Présentation des bijoux","תצוגת התכשיטים","Gallery view")}>
 <button type="button" aria-pressed={!worn} onClick={()=>setWorn(false)}>{t("Studio","סטודיו","Studio")}</button>
 <button type="button" aria-pressed={worn} onClick={()=>setWorn(true)}>{cat==="chainbracelet"?t("Bracelets entiers ou portés","הצמיד במלואו או על היד","Whole or worn bracelets"):cat==="pendant"?t("Porté","בענידה","Worn"):t("Bijoux portés","על הגוף","Worn")}</button>
 </div><button onClick={()=>setFilter(!filter)} aria-expanded={filter}><SlidersHorizontal size={16}/>{t("Filtrer et trier","סינון ומיון","Filter and sort")}</button></div>{filter&&<div className="options filteropts">{cat==="ear"&&publishedStudStyles.length>1&&<label>{t("Monture","סגנון השיבוץ","Setting")}<select value={settingFilter} onChange={e=>pickSetting(e.target.value)}><option value="all">{t("Toutes les montures","כל השיבוצים","All settings")}</option>{publishedStudStyles.map(style=><option key={style} value={style}>{studStyleLabel(style,lang)}</option>)}</select></label>}{cat==="chainbracelet"&&<BraceletSettingField lang={lang} value={settingFilter} onChange={pickSetting} allowAll/>}{cat==="hiddenhalo"&&<label>{t("Anneau","חישוק","Band")}<select value={settingFilter} onChange={e=>setSettingFilter(e.target.value)}><option value="all">{t("Tous les anneaux","כל החישוקים","All bands")}</option><option value="hiddenhalo">{t("Or lisse","זהב חלק","Polished gold")}</option><option value="hiddenhalopave">{t("Demi-pavé","חצי משובץ","Half pavé")}</option></select></label>}<label>{t("Forme","צורה","Shape")}<select value={shape} onChange={e=>setShape(e.target.value)}><option value="all">{t("Toutes","הכול","All")}</option>{availableCuts.map(c=><option key={c[0]} value={c[0]}>{local(c.slice(1),lang)}</option>)}</select></label><label>{t("Trier par","מיון לפי","Sort by")}<select value={sort} onChange={e=>setSort(e.target.value)}><option value="default">{t("Sélection","מומלץ","Featured")}</option><option value="low">{t("Prix croissant","מחיר עולה","Price · low to high")}</option><option value="high">{t("Prix décroissant","מחיר יורד","Price · high to low")}</option></select></label></div>}{saved && favorites ? <FavoriteGrid lines={saved} lang={lang} worn={worn} toggle={favorites.toggle}/> : <div className="cards">{result.map(p=>renderCard(p,worn))}</div>}{count===0&&<div className="empty"><Heart/><p>{favorites && favorites.lines.length===0?t("Touchez le cœur d’un bijou pour le retrouver ici.","לחצו על הלב ליד תכשיט כדי לשמור אותו כאן.","Tap the heart on a piece to save it here."):t("Aucune pièce pour cette forme.","אין תכשיטים בצורה זו.","No jewellery matches this shape.")}</p><a href="#collection" className="darkbtn" onClick={()=>setShape("all")}>{t("Voir la collection","לצפייה בקולקציה","Explore the collection")}</a></div>}</main>
}
function ProductPage({p:entry,lang,t,add,favoriteKeys,toggle,query}:{p:Product;lang:Lang;t:T;query:string;add:(line:Line)=>void;favoriteKeys:Set<string>;toggle:(line:Line)=>void}){
 const galleryGrid = useRef<HTMLDivElement>(null);
 const requestedView = new URLSearchParams(query).get("view");
 const [angle, setAngle] = useState<GalleryAngle>(() => {
   if (requestedView === "neck" && fancyHaloPendant(entry.id)) return "worn";
   return productAngles(entry.id).find(view => view === requestedView) ?? "front";
 });
 const [x,setX]=useState(()=>{
   const p=entry, defaults=initial(p), params=new URLSearchParams(query);
   const mm=Number(params.get("mm"));
   const selection={...defaults,...(isDiamondBand(p)?bandMeasure(p.cut,mm,Number(params.get("length"))):{}),gold:params.get("gold")||defaults.gold,karat:Number(params.get("k")||defaults.karat),ct:defaults.ct===null?null:Number(params.get("ct")||defaults.ct),size:params.get("size")||defaults.size};
   if (p.stud && selection.ct !== null && !p.ct.includes(selection.ct)) selection.ct = defaults.ct;
   return validLine(selection)?selection:defaults;
 });
 const p = byId(x.id)!;
 const round = p.id === roundSolitaireId;
 const roundHalo = roundHaloPendant(p.id);
 const ovalHalo = ovalHaloPendant(p.id);
 const fancyHalo = fancyHaloPendant(p.id);
 const halo = roundHalo ?? ovalHalo ?? fancyHalo;
 const dimensions = fancyHalo && fancyHaloMeasurement(fancyHalo.cut, x.ct);
 const alternateShapes = solitairePendantCut(p.id)
   ? products.filter(other => solitairePendantCut(other.id))
   : round || p.id === ovalSolitaireId || p.calibre || p.necklace ? [] : products.filter(other=>isSolitaireStud(p.id)?isSolitaireStud(other.id):p.stud?other.stud===p.stud:p.category==="tennis" ? other.category==="tennis"&&!other.calibre : p.setting ? other.setting===p.setting : (p.category==="plain"||p.category==="pave")&&!other.setting&&other.category===p.category);

 const position=numberedCatalogue.findIndex(item=>item.id===cataloguePieceId(p.id));
 const previous=numberedCatalogue[position-1],next=numberedCatalogue[position+1];
 const ring=isRing(p),total=totalWeight(p);
 const patch=(v:Partial<Line>)=>{
   const next={...x,...v};
   const nextAngle=v.id && !productAngles(next.id).includes(angle) ? "front" : angle;
   if (nextAngle !== angle) setAngle(nextAngle);
   setX(next);
   history.replaceState(history.state,"","#"+pieceRoute(next)+"&view="+nextAngle);
 };
 function changeModel(id: string) {
   if (id === p.id) return;
   const model = byId(id);
   if (!model) return;
   const choice = initial(model);
   choice.gold = model.setting === "chainprong" ? "yellow" : x.gold;
   choice.karat = x.karat;
   if (x.ct !== null && model.ct.includes(x.ct)) choice.ct = x.ct;
   if (model.size.includes(x.size)) choice.size = x.size;
   if (isDiamondBand(model) && x.stoneWidthMm !== undefined) {
     Object.assign(choice, bandMeasure(model.cut, x.stoneWidthMm, x.stoneLengthMm));
   }
   nav(pieceRoute(choice)+"&view="+angle);
 }
 function chooseCarat(ct: number) {
   patch(roundHalo ? {id:roundHaloId(roundHalo.style,ct),ct} : {ct});
   const grid = galleryGrid.current;
   if (window.matchMedia("(max-width: 700px)").matches || grid?.querySelector(".product-recap")) return;
   const photo = grid?.querySelector(".detailpic")?.getBoundingClientRect();
   const picker = grid?.querySelector(".detailcopy .diamond-picker")?.getBoundingClientRect();
   if (!photo || !picker) return;

   // Keep the selected angle and its size buttons in the same viewport.
   const height = document.documentElement.clientHeight;
   const top = Math.min(photo.top, picker.top);
   const bottom = Math.max(photo.bottom, picker.bottom);
   if (top < 0 || bottom > height) {
     const offset = Math.max(top - 8, picker.bottom - height + 8);
     window.scrollBy({top: offset, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
   }
 }
 const sz=ring?t("Tour de doigt (EU)","מידת טבעת (EU)","Ring size (EU)"):p.necklace?t("Longueur du collier (cm)","אורך השרשרת (ס״מ)","Necklace length (cm)"):isBracelet(p)?t("Longueur du bracelet (cm)","אורך הצמיד (ס״מ)","Bracelet length (cm)"):t("Longueur de chaîne (cm)","אורך השרשרת (ס״מ)","Chain length (cm)");
 const selectedPrice=price(p,x);
 const hasWorkshopDrawing = Boolean(solitaireMeasurement(p.id, x.ct));
 const braceletSetting = p.setting==="bezelpendant"?"chainbezel":p.category==="pendanthalo"?"chainhalo":"chainprong";
 const matchingBracelet = p.id!==duoPendantId && isPendant(p)&&p.setting!=="doublependant" ? byId(p.cut+"-"+braceletSetting) : undefined;
 const matchingBezel = p.setting==="bezelring" ? byId(p.cut+"-bezelpendant") : p.setting==="bezelpendant" ? byId(p.cut+"-bezelring") : undefined;
 return <main className="wrap detail"><div className="crumb"><a href="#collection">{t("Collection","קולקציה","Collection")}</a><ChevronRight size={14}/><a href={"#collection/"+p.category+(p.necklace?"?style="+p.necklace.style:p.stud?"?style="+p.stud:"")}>{catName(p.category,lang)}</a></div>
 <h1 className="product-title">{catalogueLabel(p,lang)}</h1>
 <div className="detailgrid" ref={galleryGrid} data-halo-gallery={halo ? true : undefined} data-full-frame={fancyHalo || ovalHalo ? true : undefined}>
 <ProductGallery product={p} lang={lang} selection={x} selectedPrice={selectedPrice}
   onHaloChange={fancyHalo ? style=>patch({id:fancyHaloId(fancyHalo.cut,style)}) : ovalHalo ? style=>patch({id:ovalHaloId(style)}) : undefined}
   initialSpin={Boolean((p.id===duoPendantId || ovalHalo || fancyHalo || p.category==="chainbracelet" || p.category==="tennis" || p.category==="necklace" || p.stud) && new URLSearchParams(query).get("spin")==="1")}
   angle={angle} setAngle={setAngle} onCaratChange={ct=>patch(roundHalo ? {id:roundHaloId(roundHalo.style,ct),ct} : {ct})} changeGold={gold=>patch({gold})}
   favorite={favoriteKeys.has(pieceRoute(x))} toggleFavorite={()=>toggle(x)}/>
 <div className="detailcopy">
   <p className="price" aria-live="polite">{money(selectedPrice,lang)} {selectedPrice!==null&&<small>{t("TTC","כולל מע״מ","incl. VAT")}</small>}</p>
   <CaratPicker product={p} ct={x.ct} lang={lang} values={roundHalo ? roundHaloWeights : p.ct}
     onChange={chooseCarat}/>
   {dimensions && <p className="halo-dimensions">{t("Hauteur de la pierre","גובה האבן","Stone height")} <bdi>{dimensions.heightMm.toLocaleString(lang,{minimumFractionDigits:2,maximumFractionDigits:2})} {t("mm","מ״מ","mm")}</bdi>
     {" · "}{t("Sous le feuilletis","עומק מתחת לחגורת האבן","Pavilion depth")} <bdi>{dimensions.pavilionMm.toLocaleString(lang,{minimumFractionDigits:2,maximumFractionDigits:2})} {t("mm","מ״מ","mm")}</bdi></p>}
   {x.stoneWidthMm!==undefined && <RingCalibres lang={lang} cut={p.cut}
     measure={{stoneWidthMm:x.stoneWidthMm,stoneLengthMm:x.stoneLengthMm}} onChange={patch}/>}
   {p.necklace && <NecklaceStonePicker design={p.necklace} lang={lang} change={changeModel}/>}
   {p.calibre && <TennisStonePicker calibre={p.calibre} lang={lang} change={changeModel}/>}
   <div className="config options">
     <label>{t("Titre de l’or","טוהר הזהב","Gold fineness")}
       <select value={x.karat} onChange={e=>patch({karat:Number(e.target.value)})}>
         <option value="14">14 K</option><option value="18">18 K</option>
       </select>
     </label>
     {p.category!=="ear" && <label>{sz}
       <select value={x.size} onChange={e=>patch({size:e.target.value})}>{p.size.map(s=><option key={s}>{s}</option>)}</select>
     </label>}
     {p.stud && publishedStudStyles.filter(style=>byId(studId(p.cut,style))).length>1 && <label>{t("Monture","סגנון השיבוץ","Setting")}
       <select value={p.stud} onChange={e=>changeModel(studId(p.cut,e.target.value as StudStyle))}>{publishedStudStyles.filter(style=>byId(studId(p.cut,style))).map(style=><option key={style} value={style}>{studStyleLabel(style,lang)}</option>)}</select>
     </label>}
     {p.necklace && <NecklaceStyleField design={p.necklace} lang={lang} change={changeModel}/>}
     {p.calibre && <TennisSettingField calibre={p.calibre} lang={lang} change={changeModel}/>}
     {p.category==="chainbracelet" && p.setting && <BraceletSettingField lang={lang} value={p.setting} onChange={setting=>changeModel(p.cut+"-"+setting)}/>}
     {halo && <fieldset className="diamond-picker halo-choices">
       <legend>{t("Halo","הילה","Halo")}</legend>
       <div className="diamond-choices">
         {roundHaloStyles.map(style=><button key={style} type="button" aria-pressed={halo.style===style}
           onClick={()=>patch({id:roundHalo ? roundHaloId(style,roundHalo.ct) : fancyHalo ? fancyHaloId(fancyHalo.cut, style) : ovalHaloId(style)})}>
           {style==="tight" ? t("Halo serré","הילה צמודה","Close halo") : t(ovalHalo || fancyHalo ? "Halo avec jour" : "Halo espacé","הילה מרווחת","Spaced halo")}
           <small><bdi>{style==="tight" ? t("0,10 mm","0.10 מ״מ","0.10 mm") : t("0,50 mm","0.50 מ״מ","0.50 mm")}</bdi></small>
         </button>)}
       </div>
     </fieldset>}
     {p.category==="hiddenhalo" && <label>{t("Finition de l’anneau","גימור החישוק","Band finish")}
       <select value={p.setting} onChange={e=>changeModel(p.cut+"-"+e.target.value)}>
         <option value="hiddenhalo">{t("Or lisse","זהב חלק","Polished gold")}</option>
         <option value="hiddenhalopave">{t("Demi-pavé","חצי משובץ","Half pavé")}</option>
       </select>
     </label>}
     {alternateShapes.length>1 && <label>{p.category==="tennis"?t("Modèle de rivière","דגם הצמיד","Bracelet design"):t("Forme du diamant","צורת היהלום","Diamond shape")}
       <select value={p.id} onChange={e=>changeModel(e.target.value)}>{alternateShapes.map(other=><option key={other.id} value={other.id}>{p.category==="tennis"?label(other,lang):cutLabel(other,lang)}</option>)}</select>
     </label>}
   </div>
   {(p.category==="tennis" || p.necklace) && <p aria-live="polite">{p.id===tennisEmeraldRoundId ? tennisWeightLabel(x.size,lang) : riviereEstimate(p,x.size,x.ct,lang)}</p>}
   <button className="darkbtn addbtn" onClick={()=>add(x)}><ShoppingBag size={18}/>{t("Ajouter au panier","הוספה לסל","Add to bag")}</button>
   <div className="productnotes"><details open><summary>{t("Détails du bijou","פרטי התכשיט","Jewellery details")}</summary>
   {hasWorkshopDrawing ? <SolitaireWeight selection={x} lang={lang}/> : p.category!=="chainbracelet" && <GoldWeight product={p} selection={x} lang={lang}/>}
   <p>{spec(p,lang,x.ct)}</p>
 <p>{p.id===duoPendantId?t("Diamants","יהלומים","Diamonds"):total?t("Diamants de laboratoire","יהלומי מעבדה","Lab-grown diamonds"):t("Diamant de laboratoire","יהלום מעבדה","Lab-grown diamond")} · {cutLabel(p,lang)}{p.id===roundSolitaireId?". ":" · "}{p.stud&&x.ct!==null?<>{studWeight(x.ct,lang)}. {p.stud==="halo"&&t("Les diamants des deux halos s’ajoutent à ce poids.","יהלומי שתי ההילות מתווספים למשקל זה.","The diamonds in both halos add to these centre weights.")}</>:p.necklace?t("Le devis précise le nombre de diamants et leur poids total pour la longueur choisie.","בהצעה יפורטו מספר היהלומים ומשקלם הכולל לפי אורך השרשרת שנבחר.","Your quote specifies the diamond count and total carat weight for your chosen necklace length."):p.calibre?<>{millimetres(p.calibre.diameterMm,lang)}. {t("Le devis précise le nombre de pierres et le poids total pour la longueur choisie.","בהצעת המחיר יפורטו מספר היהלומים ומשקלם הכולל לפי אורך הצמיד שנבחר.","Your quote confirms the stone count and total weight for your chosen bracelet length.")}</>:p.id===tennisEmeraldRoundId?t("Le poids définitif des pierres est confirmé sur le devis.","המשקל הסופי של היהלומים יאושר בהצעת המחיר.","The final diamond weight is confirmed on your quote."):x.ct===null?t("Le devis précisera le nombre de diamants et leur poids total pour le calibre et le tour de doigt choisis.","בהצעת המחיר יפורטו מספר היהלומים ומשקלם הכולל לפי גודל האבנים ומידת הטבעת שנבחרו.","Your quote will confirm the diamond count and total carat weight for your chosen stone width and ring size."):p.id===roundSolitaireId?null:<>{x.ct} ct {total?t("au total","בסך הכול","total"):t("au centre","במרכז","centre")}.</>} {ring&&!total?t("Qualité centrale prévue : E / VS1, rapport IGI à confirmer sur le devis.","איכות מרכזית מוצעת: E / VS1. דוח IGI יאושר בהצעה.","Proposed centre grade: E / VS1. IGI report confirmed in the quotation."):""} {p.setting==="chainhalo"&&t("Les brillants de l’entourage s’ajoutent au poids central choisi.","משקל היהלומים בהילה מתווסף למשקל האבן המרכזית שנבחרה.","The halo diamonds add to the selected centre weight.")} {usesWorkshopPave(p.id)?t("En taille 54, neuf brillants de 1,50 mm par épaule.","במידה 54 משובצים תשעה יהלומים בקוטר 1.50 מ״מ בכל כתף.","In EU size 54, each shoulder is set with nine 1.50 mm brilliants."):""}</p>
 {hasWorkshopDrawing && <SolitaireDrawing selection={x} lang={lang}/>}
 </details>
 <details><summary>{t("Fabrication & remise","ייצור ומסירה","Production & delivery")}</summary><p>{t("L’atelier confirme la pierre, le délai et les modalités de remise dans le devis avant la mise en fabrication.","האטלייה יאשר את האבן, מועד הייצור ואופן המסירה בהצעת המחיר לפני תחילת העבודה.","The atelier confirms the diamond, lead time and delivery arrangements in your quotation before production.")}</p></details></div>
 {round && <a className="underline round-other-shapes" href="#collection/plain">{t("Voir les autres formes","לצפייה בצורות נוספות","View other diamond shapes")}</a>}
 </div></div>
 <nav className="model-pagination" aria-label={t("Parcourir les modèles par numéro","מעבר בין דגמים לפי מספר","Browse models by number")}>
   {previous&&<a rel="prev" href={"#"+productRoute(previous.id)}>{t("Précédent","הקודם","Previous")} · {refLabel(modelNumber(previous),lang)}</a>}
   {next&&<a rel="next" href={"#"+productRoute(next.id)}>{t("Suivant","הבא","Next")} · {refLabel(modelNumber(next),lang)}</a>}
 </nav>
 {p.category==="hiddenhalo"&&<div className="otherfinish"><a className="underline" href={"#"+pieceRoute({...x,id:p.cut+"-"+(p.setting==="hiddenhalo"?"hiddenhalopave":"hiddenhalo")})}>{p.setting==="hiddenhalo"?t("Voir la version demi-pavée","לגרסת חצי פאווה","See the half-pavé version"):t("Voir la version sur anneau lisse","לגרסה עם חישוק חלק","See the plain-band version")} <ArrowUpRight size={16}/></a></div>}
 {(p.category==="plain"||(p.category==="pave"&&!p.setting))&&<div className="otherfinish"><a className="underline" href={"#piece/"+p.cut+"-"+(p.category==="plain"?"pave":"plain")}>{p.category==="plain"?t("Voir ce modèle avec épaules pavées","לדגם עם יהלומי צד","See this cut with pavé shoulders"):t("Voir ce modèle sur anneau lisse","לדגם על חישוק חלק","See this cut on a plain band")} <ArrowUpRight size={16}/></a></div>}
 {(p.id==="tennis-prong"||p.id==="tennis-bezel")&&<div className="otherfinish"><a className="underline" href={"#"+pieceRoute({
    ...x,ct:null,id:tennisCalibreId(p.id==="tennis-prong"?"prong":"bezel",3),
 })}>{t("Choisir le diamètre des diamants, de 2 à 5 mm","לבחירת קוטר היהלומים, מ־2 עד 5 מ״מ","Choose diamond diameter, from 2 to 5 mm")}</a></div>}
 {p.calibre&&<div className="otherfinish"><a className="underline" href={"#rivieres-calibrees/"+p.calibre.diameterMm}>{t("Comparer les sept calibres","להשוואת שבעת הקטרים","Compare all seven diameters")}</a></div>}
 {matchingBracelet&&<div className="otherfinish"><a className="underline" href={"#"+pieceRoute({
   ...initial(matchingBracelet),karat:x.karat,gold:matchingBracelet.setting==="chainprong"?"yellow":x.gold,
   ct:x.ct!==null&&matchingBracelet.ct.includes(x.ct)?x.ct:originalCarat(matchingBracelet),
 })}>{t("Voir cette forme en bracelet sur chaîne","לצמיד שרשרת עם יהלום באותה צורה","See this cut on a chain bracelet")}</a></div>}
 {matchingBezel&&<div className="otherfinish"><a className="underline" href={"#"+pieceRoute({
   ...initial(matchingBezel), gold:x.gold, karat:x.karat, ct:x.ct!==null&&matchingBezel.ct.includes(x.ct)?x.ct:initial(matchingBezel).ct,
 })}>{ring?t("Voir le pendentif assorti","לתליון התואם","See the matching pendant"):t("Voir la bague assortie","לטבעת התואמת","See the matching ring")} <ArrowUpRight size={16}/></a></div>}
 </main>
}
function Cart({lang,t,bag,setBag,receipt,setReceipt}:{lang:Lang;t:T;bag:Line[];setBag:React.Dispatch<React.SetStateAction<Line[]>>;receipt:string;setReceipt:(s:string)=>void}){
 const [busy,setBusy]=useState(false),[err,setErr]=useState(""),[form,setForm]=useState(false);const attempt=useRef({signature:"",ref:""});
 const {total:sum}=quoteTotals(bag.map(x=>({unitPrice:price(byId(x.id)!,x),qty:x.qty})));
 const whatsappLine=(x:Line)=>{const p=byId(x.id)!;const unit=isPendant(p)||isBracelet(p)||p.necklace?" cm":" EU";
   const details=[local(golds.find(g=>g[0]===x.gold)!.slice(1),lang)+" "+x.karat+" K",p.stud&&x.ct!==null?studWeight(x.ct,lang):x.stoneWidthMm!==undefined?formatMeasure(x.stoneWidthMm,x.stoneLengthMm,lang):p.calibre?millimetres(p.calibre.diameterMm,lang):x.ct!==null?x.ct+" ct":"",x.size!=="—"?x.size+unit:""].filter(Boolean).join(" · ");
   return "• "+x.qty+" × "+label(p,lang)+(modelNumber(p)?" ("+t("modèle n°","דגם מס׳","model no.")+" "+modelNumber(p)+")":"")+"\n   "+details+"\n   "+money(price(p,x,x.qty),lang)+"\n   "+location.origin+"/#"+pieceRoute(x)};
 async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(busy||!bag.length||bag.some(unresolvedOval))return;setErr("");setBusy(true);const f=new FormData(e.currentTarget),info={customer:f.get("customer"),email:f.get("email"),phone:f.get("phone"),language:lang,items:bag};const sig=JSON.stringify(info);if(attempt.current.signature!==sig)attempt.current={signature:sig,ref:"DNY-"+crypto.randomUUID().replaceAll("-","").slice(0,24)};
 try{const r=await fetch("/api/demandes",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...info,reference:attempt.current.ref})});if(!r.ok)throw Error();const data=await r.json() as {reference:string};if(data.reference!==attempt.current.ref)throw Error();setReceipt(data.reference);setBag([]);setForm(false)}catch{setErr(t("La demande n’a pas été confirmée. Votre panier est conservé. Réessayez.","הבקשה טרם אושרה. הסל נשמר ואפשר לנסות שוב.","Your request was not confirmed. Your bag is saved. Please try again."))}finally{setBusy(false)}}
 return <main className="wrap listing cart"><div className="crumb"><a href="#collection">{t("Collection","קולקציה","Collection")}</a><ChevronRight size={14}/>{t("Panier","סל","Bag")}</div><span className="eyebrow">DANIELY FINE JEWELRY</span><h1>{t("Votre panier","סל התכשיטים שלך","Your bag")}</h1>{!bag.length?<div className="empty">{receipt?<><Check/><h2>{t("Demande reçue","הבקשה התקבלה","Request received")}</h2><p>{t("Référence à conserver","מספר הפנייה","Your reference")} <b dir="ltr">{receipt}</b></p><p>{t("L’atelier dispose de votre sélection et de vos coordonnées pour confirmer le devis.","הבחירה ופרטי הקשר נשלחו לאטלייה לאישור ההצעה.","The atelier has your selection and contact details to confirm a quotation.")}</p></>:<><ShoppingBag/><p>{t("Votre panier est vide.","הסל שלך ריק.","Your bag is empty.")}</p></>}<a className="darkbtn" href="#collection">{t("Explorer la collection","לצפייה בקולקציה","Explore the collection")}</a></div>:<div className="cartgrid"><div>{bag.map((x,i)=>{const p=byId(x.id)!;return <article className="cartline" key={x.id+i}><a href={"#"+pieceRoute(x)}>{fancyHalfCut(p.id)&&halfBandMetalAllowed(x.gold)?<DemiTourImage cut={fancyHalfCut(p.id)} mm={x.stoneWidthMm!} size={x.size} gold={x.gold} view="top" alt={label(p,lang)} thumbnail/>:p.id===halfBandId&&halfBandMetalAllowed(x.gold)?<DemiTourHand mm={x.stoneWidthMm??3.6} size={x.size} gold={x.gold} alt={label(p,lang)}/>:<StudioImage src={galleryPhoto(p.id,x.gold,undefined,x.ct)} alt={label(p,lang)+" · "+local(golds.find(g=>g[0]===x.gold)!.slice(1),lang)}/>}</a><div><a className="cardname" href={"#"+pieceRoute(x)}>{label(p,lang)}</a><p>{local(golds.find(g=>g[0]===x.gold)!.slice(1),lang)} · {x.karat} K{p.category==="bezelpendant" && " · "+pendantBackLabel(x.back,lang)}{p.stud&&x.ct!==null?" · "+studWeight(x.ct,lang):x.stoneWidthMm!==undefined?" · "+(fancyHalfCut(p.id)?fancyHalfCalibre(fancyHalfCut(p.id)!,lang,x.stoneWidthMm):unresolvedOval(x)?t("Longueur à préciser","יש לבחור אורך","Length required"):formatMeasure(x.stoneWidthMm,x.stoneLengthMm,lang)):p.calibre?" · "+millimetres(p.calibre.diameterMm,lang):x.ct!==null?" · "+x.ct+" ct":""} {x.size!=="—"?" · "+x.size+((isPendant(p)||isBracelet(p)||p.necklace)?" cm":" EU"):""}</p>{p.id===tennisEmeraldRoundId && <small>{tennisWeightLabel(x.size,lang)}</small>}{fancyHalfCut(p.id)&&<small className="half-band-quote">≈ {fancyHalfLayout(fancyHalfCut(p.id)!,Number(x.size),x.stoneWidthMm!).totalCt.toLocaleString(lang,{minimumFractionDigits:2,maximumFractionDigits:2})} ct · {t("au total","בסך הכול","total")}</small>}{p.id===halfBandId&&x.stoneWidthMm!==undefined&&<small className="half-band-quote">{halfBandEstimate(x.stoneWidthMm,x.size).count} {t("diamants","יהלומים","diamonds")} · {halfBandCaratLabel(x.stoneWidthMm,x.size,lang)} · {t("poids estimé par alliance","משקל משוער לטבעת","estimated per ring")}</small>}{unresolvedOval(x)&&<label className="legacy-dim">{t("Compléter les dimensions de l’ovale","השלמת מידות היהלום האובלי","Complete the oval dimensions")}<select value="" onChange={e=>{
   const dim=bandMeasures("oval")[Number(e.target.value)];
   setBag(lines=>lines.map((line,j)=>j===i?{...line,...dim}:line));
 }}><option value="" disabled>{t("Choisir longueur × largeur","בחרו אורך × רוחב","Choose length × width")}</option>{bandMeasures("oval").map((m,j)=><option key={j} value={j}>{formatMeasure(m.stoneWidthMm,m.stoneLengthMm,lang)}</option>)}</select></label>}<div className="qty"><button disabled={x.qty<=1||busy} aria-label={t("Diminuer","הפחתה","Decrease")} onClick={()=>setBag(a=>a.map((v,j)=>i===j?{...v,qty:v.qty-1}:v))}><Minus size={13}/></button>{x.qty}<button disabled={x.qty>=10||busy} aria-label={t("Augmenter","הוספה","Increase")} onClick={()=>setBag(a=>a.map((v,j)=>i===j?{...v,qty:v.qty+1}:v))}><Plus size={13}/></button></div></div><div className="lineprice"><b>{money(price(p,x,x.qty),lang)}</b><button disabled={busy} className="ico" aria-label={t("Retirer","הסרה","Remove")} onClick={()=>setBag(a=>a.filter((_,j)=>i!==j))}><Trash2 size={16}/></button></div></article>})}</div><div className="summarybox"><h2>{t("Votre sélection","הבחירה שלך","Your selection")}</h2><div className="total"><span>{sum===null?t("Total","סה״כ","Total"):t("Total TTC","סה״כ כולל מע״מ","Total incl. VAT")}</span><b>{money(sum,lang)}</b></div><p>{t("Envoyez votre sélection à l’atelier pour confirmer le prix, le délai et la livraison. Aucun paiement à cette étape.","שלחו את הבחירה לאטלייה לאישור המחיר, המועד והמשלוח. בשלב זה אין חיוב.","Send your selection to the atelier to confirm pricing, timing and delivery. No payment is taken at this step.")}</p>{!form?<button className="darkbtn" disabled={bag.some(unresolvedOval)} onClick={()=>setForm(true)}>{t("Demander mon devis","בקשה להצעת מחיר","Request my quotation")}</button>:<form onSubmit={submit}><label>{t("Nom complet","שם מלא","Full name")}<input autoComplete="name" name="customer" maxLength={90} required/></label><label>{t("E-mail","דוא״ל","Email")}<input type="email" autoComplete="email" name="email" maxLength={200} required/></label><label>{t("Téléphone (facultatif)","טלפון (רשות)","Phone (optional)")}<input type="tel" autoComplete="tel" name="phone" maxLength={30}/></label><small>{t("Vos coordonnées servent à traiter cette demande et à vous recontacter.","פרטי הקשר ישמשו לטיפול בבקשה וליצירת קשר חוזר.","Your details are used to process this request and contact you about it.")}</small><button disabled={busy} className="darkbtn">{busy?"…":t("Envoyer à l’atelier","שליחה לאטלייה","Send to the atelier")}</button>{err&&<p role="alert">{err}</p>}</form>}<a className="whatsapp-order" href={whatsappLink(bagMessage(lang,bag.map(whatsappLine),money(sum,lang)))} target="_blank" rel="noopener noreferrer" aria-disabled={bag.some(unresolvedOval)||undefined} onClick={e=>{if(bag.some(unresolvedOval))e.preventDefault()}}><WhatsAppIcon/>{t("Commander sur WhatsApp","הזמנה בוואטסאפ","Order on WhatsApp")}</a></div></div>}</main>
}
function Guide({t}:{t:T}){return <main className="wrap listing guide"><span className="eyebrow">DANIELY FINE JEWELRY</span><h1>{t("Le guide de l’atelier","מדריך האטלייה","The atelier guide")}</h1>{[
[t("Choisir sa taille de bague","בחירת מידת טבעת","Choosing a ring size"),t("Les tailles 45 à 65 correspondent à la circonférence intérieure en millimètres. Pour un tour 54, le diamètre intérieur est d’environ 17,2 mm. Mesurez une bague qui convient au même doigt ou faites confirmer la mesure à l’atelier.","המידות 45–65 מציינות את ההיקף הפנימי במילימטרים. במידה 54 הקוטר הפנימי כ־17.2 מ״מ. מדדו טבעת המתאימה לאותה אצבע או בקשו אימות מידה באטלייה.","Sizes 45 to 65 indicate the internal circumference in millimetres. Size 54 measures about 17.2 mm across the inside. Measure a ring worn on the same finger or confirm the size with the atelier.")],
[t("Carat de la pierre centrale","משקל היהלום המרכזי","Centre diamond weight"),t("Sur les solitaires, le carat choisi désigne la pierre centrale. Sur une bague à halo ou à épaules pavées, les diamants d’accompagnement s’ajoutent à ce poids.","בטבעות הסוליטר המשקל הנבחר מתייחס ליהלום המרכזי. בטבעות הילה או בטבעות עם כתפיים משובצות, משקל יהלומי הצד מתווסף אליו.","On a solitaire, the selected carat weight refers to the centre stone. On halo and pavé-shoulder rings, the accent diamonds add to that weight.")],
[t("De la sélection à la fabrication","מהבחירה לייצור","From selection to production"),t("Ajoutez les pièces configurées au panier et envoyez votre demande avec vos coordonnées. L’atelier confirme par devis le métal, les pierres, les dimensions, le prix final et le délai avant tout règlement.","הוסיפו את התכשיטים שבחרתם לסל ושלחו את הבקשה עם פרטי קשר. לפני התשלום האטלייה יאשר בהצעה את הזהב, האבנים, המידות, המחיר הסופי והמועד.","Add your configured pieces to the bag and send a request with your contact details. The atelier confirms the metal, stones, dimensions, final price and timing before payment.")],
[t("Lire les visuels de collection","הדמיות הקולקציה","Reading the collection images"),t("Les images sont des rendus du modèle dans les trois couleurs d’or. Les proportions peuvent évoluer avec le carat, la taille et les cotes de la pierre retenue pour votre commande.","התמונות הן הדמיות של הדגם בשלושת גוני הזהב. היחסים עשויים להשתנות בהתאם למשקל, למידה ולממדי האבן שתיבחר.","The collection uses design renderings in all three gold colours. Proportions can vary with the selected carat, size and actual dimensions of your stone.")]
 ].map(([title,body])=><section key={title}><h2>{title}</h2><p>{body}</p></section>)}<a className="darkbtn" href="#collection">{t("Retour aux bijoux","חזרה לתכשיטים","Back to jewellery")}</a></main>}
