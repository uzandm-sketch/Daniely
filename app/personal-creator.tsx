"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {Check,Link as LinkIcon,Minus,Plus,Rotate3d} from "lucide-react";
import {byId,golds,l,local,type Lang} from "../lib/catalog";
import {creatorBand,creatorCarats,creatorCuts,creatorName,creationHref,decodeCreation,
  borderedCalibres,headStyles,headLabel,sideSettingLabel,supportsBorder,editCreation,initialCreation,paveLayout,restoreCreation,validStoredCreation,shankSummary,type Calibre,type Creation,type Side} from "../lib/personal-creator";
import {composeCreation} from "../lib/ring-studio/creator";
import type {Mounting} from "../lib/orbit/model";
import {DiamondChoices} from "./diamond-picker";
import GoldSwatches from "./gold-swatches";
import OrbitStage,{type OrbitControls} from "./orbit-stage";
import SpinViewport from "./spin-viewport";
import {SpinPlaybackButton, useSpinPlayback} from "./spin-playback";
import CreatorQuote from "./creator-quote";
import "./personal-creator.css";

const draftKey="daniely-personal-creator-v1";
type Panel="centre"|"shoulders"|"band";
function openCreation(query:string):Creation {
  const shared=decodeCreation(query);
  if(shared) return shared;
  try {
    const draft=JSON.parse(localStorage.getItem(draftKey)||"null");
    const restored=restoreCreation(draft);
    if(restored) return restored;
  } catch {}
  return initialCreation;
}
export default function PersonalCreator({lang,query}:{lang:Lang;query:string}) {
  const [c,setCreation]=useState(()=>openCreation(query));
  const [preview,setPreview]=useState(c);
  const preferBorder=useRef(!!c.bordered);
  const [panel,setPanel]=useState<Panel>("centre"), [side,setSide]=useState<Side>("left");
  const [loaded,setLoaded]=useState(""), [quote,setQuote]=useState(false), [copied,setCopied]=useState(false);
  const [shareFallback,setShareFallback]=useState(""), [saved,setSaved]=useState(false);
  const orbit=useRef<OrbitControls>(null);
  const t=(fr:string,he:string,en:string)=>l(lang,fr,he,en);
  const edit=(patch:Partial<Creation>)=>setCreation(old=>editCreation(old,patch));
  useEffect(()=>{
    try {
      const saved=c===initialCreation ? JSON.parse(localStorage.getItem(draftKey)||"null") : null;
      // Opening the creator while a setting is withdrawn preserves its draft.
      if(!validStoredCreation(saved) || byId(saved.cut+"-"+(saved.head??"plain"))) {
        localStorage.setItem(draftKey,JSON.stringify(c));setSaved(true);
      }
    } catch {setSaved(false);}
    if(query && location.hash.startsWith("#personal-creator?")) {
      history.replaceState(history.state,"",creationHref(c));
    }
    setCopied(false);setShareFallback("");
  },[c,query]);
  // Keep the native slider and measurements responsive while dragging. Rebuild
  // the full 3D head once the pointer settles at a diameter.
  useEffect(()=>{
    if(c.calibre===preview.calibre) {setPreview(c);return;}
    const timer=setTimeout(()=>setPreview(c),90);
    return ()=>clearTimeout(timer);
  },[c,preview.calibre]);
  function selectPave(bordered:boolean,calibre:Calibre=c.calibre) {
    preferBorder.current=bordered;
    setCreation(old=>{
      const next=editCreation(old,{calibre,bordered});
      if(!next.left&&!next.right) {
        if(next.linked) next.left=next.right=1;
        else next[side]=1;
      }
      return next;
    });
  }
  function editSide(count:number) {
    setCreation(old=>old.linked?{...old,left:count,right:count}:{...old,[side]:count});
  }
  function toggleLinked() {
    setCreation(old=>old.linked?{...old,linked:false}:{...old,linked:true,left:old[side],right:old[side]});
  }
  async function copyDesign() {
    const href=new URL(creationHref(c),location.origin).href;
    try {await navigator.clipboard.writeText(href);setCopied(true);}
    catch {setShareFallback(href);}
  }
  const {cut,ct,size,calibre:previewCalibre,left:previewLeft,right:previewRight,head,bordered}=preview;
  const mesh="/models/solitaires-v1/"+cut+"/"+Math.round(ct*100)+".bin";
  const {calibre,left,right}=c;
  const diameterLabel=(mm:number)=>mm.toLocaleString(lang,{minimumFractionDigits:1})+" mm";
  const {max}=paveLayout(c);
  const customize=useCallback((base:Mounting,source:Mounting)=>composeCreation(base,{cut,ct,size,calibre:previewCalibre,
    left:previewLeft,right:previewRight,head,bordered},source),[cut,ct,size,previewCalibre,previewLeft,previewRight,head,bordered]);
  const playback = useSpinPlayback(loaded===mesh, radians => orbit.current?.turn(radians,0), false);
  function turn(dx:number,dy:number) {
    playback.pause();
    orbit.current?.turn(dx*Math.PI*2,dy*Math.PI*2);
  }
  const shoulder=c[side], cutName=local(creatorCuts.find(([id])=>id===c.cut)!.slice(1),lang);
  const metal=local(golds.find(([id])=>id===c.gold)!.slice(1),lang);
  const panels:[Panel,string][]=[["centre",t("Pierre centrale","אבן מרכזית","Centre stone")],["shoulders",t("Pavage","פאווה","Pavé")],["band",t("Monture","טבעת","Mounting")]];
  return <main className="pc-main">
    <div className="pc-title"><h1 lang="en">{creatorName}</h1><p>{t("Composez votre bague en 3D.","עצבו את הטבעת שלכם בתלת־ממד.","Design your ring in 3D.")}</p></div>
    <div className="pc-layout">
      <section className="pc-view" aria-label={t("Aperçu de la bague","תצוגת הטבעת","Ring preview")}>
        <div className="pc-canvas">
          <SpinViewport ready={loaded===mesh} lang={lang} helpId="pc-orbit-help" rotate={turn}
            step={key=>turn(key==="ArrowLeft"?-.04:key==="ArrowRight"?.04:0,key==="ArrowUp"?-.04:key==="ArrowDown"?.04:0)}
            focusPoint={()=>orbit.current?.focusPoint()??{x:0,y:0}} onTap={point=>{
              playback.pause();
              const part=orbit.current?.pick(point); if(!part || quote) return;
              if(part==="left"||part==="right"){setSide(part);setPanel("shoulders");} else setPanel(part);
            }}>{framing=><OrbitStage ref={orbit} url={mesh} carat={ct} gold={c.gold} lang={lang} framing={framing} clawHead={head!=="bezelring"} customize={customize} onReady={setLoaded}/>}</SpinViewport>
        </div>
        <div className="pc-view-controls">
          <SpinPlaybackButton lang={lang} ready={loaded===mesh} {...playback}/>
          <GoldSwatches className="pc-metals" lang={lang} gold={c.gold} onChange={gold=>edit({gold})}/>
        </div>
        <DiamondChoices legend={t("Poids de la pierre centrale","משקל היהלום המרכזי","Centre stone weight")} values={creatorCarats(c.cut)} selected={c.ct}
          label={v=>v.toLocaleString(lang)+" ct"} onChange={ct=>edit({ct})}/>
        <p className="pc-hint" id="pc-orbit-help"><Rotate3d size={18}/>{t("Touchez la bague pour la modifier. Glissez pour la tourner.","געו בטבעת כדי לערוך. גררו כדי לסובב.","Tap the ring to edit. Drag to rotate.")}</p>
        <div className="pc-caption"><strong>{cutName} · {c.ct.toLocaleString(lang)} ct</strong><span>{headLabel(c.head??"plain",lang)} · {creatorBand(c,lang)} · {metal} {c.karat} K</span></div>
      </section>
      <div className="pc-editor">
        {quote?<CreatorQuote lang={lang} creation={c} close={()=>setQuote(false)}/>:<>
          <div className="pc-panels" role="group" aria-label={t("Partie à modifier","חלק לעריכה","Part to edit")}>
            {panels.map(([id,name])=><button key={id} aria-pressed={panel===id} onClick={()=>setPanel(id)}>{name}</button>)}
          </div>
          {panel==="centre" && <div className="pc-fields">
            <fieldset><legend>{t("Monture de la pierre centrale","בית האבן המרכזית","Centre stone setting")}</legend>
              <div className="pc-pills">{headStyles.filter(style=>byId(c.cut+"-"+style)).map(style=><button key={style} aria-pressed={(c.head??"plain")===style} onClick={()=>edit({head:style})}>{headLabel(style,lang)}</button>)}</div>
            </fieldset>
            <fieldset><legend>{t("Forme du diamant","צורת היהלום","Diamond shape")}</legend>
              <div className="pc-cuts">{creatorCuts.map(([id,...names])=><button key={id} aria-pressed={c.cut===id} onClick={()=>edit({cut:id})}>
                <img alt="" src={"/images/"+(["round","oval","pear","emerald"].includes(id)?"ring-crowns-v1":"diamond-facets")+"/"+id+".webp"}/><span>{local(names,lang)}</span>
              </button>)}</div></fieldset>
          </div>}
          {panel==="shoulders" && <div className="pc-fields">
            <fieldset><legend>{t("Épaules de la bague","כתפי הטבעת","Ring shoulders")}</legend>
              <label className="pc-check"><input type="checkbox" checked={c.linked} onChange={toggleLinked}/>{t("Appliquer aux deux côtés","להחיל על שני הצדדים","Apply to both sides")}</label>
              {!c.linked && <div className="pc-pills">{(["left","right"] as const).map(s=><button key={s} aria-pressed={s===side} onClick={()=>setSide(s)}>
                {s==="left"?t("Gauche","שמאל","Left"):t("Droite","ימין","Right")}</button>)}</div>}
            </fieldset>
            <div className="pc-diameter"><div><label htmlFor="pc-calibre">{t("Diamètre des brillants","קוטר היהלומים","Pavé diamond diameter")}</label>
              <output htmlFor="pc-calibre">{diameterLabel(calibre)}</output></div>
              <input id="pc-calibre" type="range" min={1.2} max={2} step={0.1} value={calibre} aria-valuetext={diameterLabel(calibre)}
                onChange={e=>{const mm=e.currentTarget.valueAsNumber as Calibre;edit({calibre:mm,bordered:preferBorder.current&&supportsBorder(mm)});}}/>
              <div className="pc-scale" aria-hidden="true">{[1.2,1.6,2].map(mm=><span key={mm}>{diameterLabel(mm)}</span>)}</div>
            </div>
            <fieldset><legend>{t("Sertissage des côtés","שיבוץ בצדי הטבעת","Shoulder setting")}</legend>
              <div className="pc-pills"><button aria-pressed={!c.bordered && left+right>0} onClick={()=>selectPave(false)}>{sideSettingLabel(false,lang)}</button>
              {borderedCalibres.map(mm=><button key={mm} aria-pressed={!!c.bordered&&calibre===mm&&left+right>0} onClick={()=>selectPave(true,mm)}>{sideSettingLabel(true,lang)} · {diameterLabel(mm)}</button>)}</div>
            </fieldset>
            <fieldset><legend>{t("Étendue du pavage","היקף השיבוץ","Pavé coverage")}</legend>
              <div className="pc-counter"><span>{c.linked?t("Pierres par côté","אבנים בכל צד","Stones per side"):t("Pierres de ce côté","אבנים בצד הזה","Stones on this side")}</span>
                <div dir="ltr"><button disabled={shoulder===0} aria-label={t("Retirer une pierre","הסרת אבן","Remove one stone")} onClick={()=>editSide(shoulder-1)}><Minus size={17}/></button>
                <output aria-live="polite">{shoulder}</output><button disabled={shoulder>=max} aria-label={t("Ajouter une pierre","הוספת אבן","Add one stone")} onClick={()=>editSide(shoulder+1)}><Plus size={17}/></button></div>
              </div>
              <div className="pc-pills pc-coverage">
                <button aria-pressed={left===0 && right===0} onClick={()=>setCreation(old=>({...old,left:0,right:0}))}>{t("Anneau lisse","חישוק חלק","Plain band")}</button>
                <button aria-pressed={left===max && right===max} onClick={()=>setCreation(old=>({...old,left:max,right:max}))}>{t("Tour complet","היקף מלא","Full circle")}</button>
              </div></fieldset>
          </div>}
          {panel==="band" && <div className="pc-fields">
            <div className="pc-pair"><fieldset><legend>{t("Titre de l’or","טוהר הזהב","Gold purity")}</legend><div className="pc-pills">{([14,18] as const).map(k=><button key={k} aria-pressed={c.karat===k} onClick={()=>edit({karat:k})}>{k} K</button>)}</div></fieldset>
            <label className="pc-size">{t("Taille de doigt (EU)","מידת טבעת (EU)","Ring size (EU)")}<select value={c.size} onChange={e=>edit({size:Number(e.target.value)})}>{byId(c.cut+"-plain")!.size.map(v=><option key={v}>{v}</option>)}</select></label></div>
          </div>}
          <div className="pc-specs" aria-live="polite"><strong>{left+right} {left+right===1?t("brillant de pavage","יהלום פאווה","pavé diamond"):t("brillants de pavage","יהלומי פאווה","pavé diamonds")} · {calibre.toLocaleString(lang)} mm</strong>
            <span>{shankSummary(c,lang).join(" · ")}</span></div>
          <div className="pc-actions"><button className="darkbtn" onClick={()=>setQuote(true)}>{t("Demander un devis","בקשת הצעת מחיר","Request a quote")}</button>
            <button className="pc-text" onClick={copyDesign}>{copied?<Check size={16}/>:<LinkIcon size={16}/>}
              {copied?t("Lien copié","הקישור הועתק","Link copied"):t("Copier le lien de ma bague","העתקת קישור לטבעת","Copy my ring link")}</button></div>
          {shareFallback&&<input className="pc-share" readOnly aria-label={t("Lien de la création","קישור לעיצוב","Design link")} value={shareFallback} onFocus={e=>e.target.select()}/>}
          {saved&&<p className="pc-saved">{t("Création enregistrée sur cet appareil.","העיצוב נשמר במכשיר הזה.","Design saved on this device.")}</p>}
        </>}
      </div>
    </div>
  </main>;
}
