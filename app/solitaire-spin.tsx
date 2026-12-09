"use client";
import {floralRing} from "../lib/floral-ring";
import {isTrilogy} from "../lib/emerald-trilogy";
import {demiTourAngles} from "../lib/demi-tour-studio";
import type {FancyHalfCut} from "../lib/fancy-half";
import FancyBandCalibres from "./fancy-band-calibres";
import type {HalfBandView} from "../lib/half-band";
import {pairedSetting, pairedPose} from "../lib/paired-settings";
import {haloStudioViews} from "../lib/halo-studio-framing";
import {fancyHaloPendant} from "../lib/fancy-halo-pendants";
import {type HaloStyle, ovalHaloPendant, roundHaloWeights, roundHaloPendant} from "../lib/round-halo-pendants";

import {useEffect, useId, useRef, useState} from "react";
import {Box, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, PanelRight, Rotate3d, Square, SquareDashed, X} from "lucide-react";
import {duoPendantId, l, label, isSolitaireStud, type Lang, type Product} from "../lib/catalog";
import SpinViewport from "./spin-viewport";
import {SpinPlaybackButton, useSpinPlayback} from "./spin-playback";
import OrbitStage, {type OrbitControls, type OrbitPose} from "./orbit-stage";
import CaratPicker from "./diamond-picker";
import GoldSwatches from "./gold-swatches";
import {type GalleryAngle, estimatedGalleryLabel, gallerySpinDirectory} from "../lib/gallery";

const framesPerSheet = 8;
const columns = 4;

type Props = {
  band?: {size:string;mm:number;cut?:FancyHalfCut;view:HalfBandView;total:string};
  onBandMmChange?: (mm:number)=>void;
  onOpenChange?: (open:boolean)=>void;
  onHaloChange?: (style: HaloStyle) => void;
  initialOpen?: boolean;
  initialView?: GalleryAngle;
  lang: Lang;
  directory: string;
  gold: string;
  metalName: string;
  product: Product;
  carat: number | null;
  onCaratChange?: (ct: number) => void;
  onGoldChange: (gold: string) => void;
};

function SpinDialog({band, onBandMmChange, lang, directory, gold, metalName, product, carat, onCaratChange, onGoldChange, onHaloChange, initialView, onClose}: Props & {onClose: () => void}) {
  const orbitModel = directory.split(/[?#]/, 1)[0].endsWith(".bin");
  const orbit = useRef<OrbitControls>(null);
  const [orbitLoaded, setOrbitLoaded] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sheets = useRef(new Map<number, HTMLImageElement>());
  const position = useRef(product.category === "chainbracelet" && initialView === "profile" ? 12 : 0);
  const requestSheet = useRef<(index: number) => void>(() => {});
  const paired = pairedSetting(product.id);
  const bracelet = product.category === "chainbracelet";
  const [scope, setScope] = useState<"macro" | "full">(initialView === "threequarter" ? "full" : "macro");
  const frameSize = bracelet ? (scope === "full" ? 320 : 384) : 560;
  const sheetCount = bracelet ? 6 : 9;
  const frameCount = sheetCount * framesPerSheet;
  const variant = directory + "/" + (bracelet ? scope : gold);
  const [loadedVariant, setLoadedVariant] = useState("");
  const [phase, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const status = loadedVariant === variant ? phase : "loading";
  const [attempt, setAttempt] = useState(0);
  const oval = ovalHaloPendant(product.id);
  const fancy = fancyHaloPendant(product.id);
  const selectableHalo = oval ?? fancy;
  const poses = paired ? {
    front: pairedPose(paired.kind,"front"), profile: pairedPose(paired.kind,"profile"),
    threequarter: pairedPose(paired.kind,"threequarter"), back: pairedPose(paired.kind,"back"),
  } : haloStudioViews;
  const initialPose = initialView === "front" || initialView === "profile" ? initialView : "threequarter";
  const studPose = initialView === "profile" ? {yaw:1.304, pitch:.131} : {yaw:0, pitch:0};
  let openingPose: OrbitPose | undefined;
  if (band) {
    const [yaw,pitch]=demiTourAngles[band.view==="worn" ? "threequarter" : band.view];
    openingPose={yaw,pitch};
  } else if (product.id === "pear-plain") {
    if (initialView === "profile") openingPose={yaw:0,pitch:0};
    else if (initialView === "threequarter") openingPose={yaw:3.680198,pitch:2.109628,roll:-.714823};
    else openingPose={yaw:Math.PI,pitch:Math.PI/2};
  } else if (product.id === duoPendantId) {
    openingPose = initialView === "profile" ? {yaw:.10,pitch:-1.17} : initialView === "threequarter" ? {yaw:.35,pitch:-.38} : {yaw:0,pitch:0};
  } else if (product.necklace) {
    openingPose = initialView === "profile" ? {yaw:1.05,pitch:.14} : {yaw:0,pitch:.09};
  } else if (product.category==="tennis") {
    openingPose = {yaw:.12,pitch:initialView==="profile" ? .12 : .62};
  } else if (product.id === floralRing.id || isTrilogy(product.id)) {
    openingPose = initialView === "profile" ? {yaw:0,pitch:.025} : {yaw:.20,pitch:1.10};
  } else if(product.id.endsWith("-chainprong")) openingPose=pairedPose("bracelet",scope==="full"?"full":initialView);
  else if (paired) openingPose = pairedPose(paired.kind, bracelet && scope === "full" ? "full" : initialView);
  else if (isSolitaireStud(product.id)) openingPose = studPose;
  else if (product.category === "bezelpendant" && initialView === "back") openingPose = {yaw: Math.PI, pitch: 0};
  else if (selectableHalo) openingPose = poses[initialPose];
  const ready = orbitModel ? orbitLoaded === directory : status === "ready";
  const playback = useSpinPlayback(ready, radians => {
    if (orbitModel) orbit.current?.turn(radians, 0);
    else turn(position.current + radians * frameCount / (2 * Math.PI));
  }, true);
  const titleId = useId();
  const helpId = useId();
  const t = (fr: string, he: string, en: string) => l(lang, fr, he, en);

  function draw() {
    const frame = (Math.round(position.current) % frameCount + frameCount) % frameCount;
    const index = Math.floor(frame / framesPerSheet);
    const sheet = sheets.current.get(index);
    if (!sheet) {
      requestSheet.current(index);
      return;
    }
    const tile = frame % framesPerSheet;
    canvas.current?.getContext("2d")?.drawImage(sheet,
      (tile % columns) * frameSize, Math.floor(tile / columns) * frameSize,
      frameSize, frameSize, 0, 0, frameSize, frameSize);
  }

  function turn(next: number) {
    position.current = next;
    draw();
  }

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    if (orbitModel) return;
    let active = true;

    const requested = new Set<number>();
    const loaded = sheets.current;
    loaded.clear();
    setLoadedVariant(variant);
    setStatus("loading");
    // Start with the current angle, then warm both directions around the turntable.
    const firstFrame = (Math.round(position.current) % frameCount + frameCount) % frameCount;
    const first = Math.floor(firstFrame / framesPerSheet);
    const queue = [0, 1, -1, 2, -2, 3, -3, 4, -4].slice(0, sheetCount).map(offset => (first + offset + sheetCount) % sheetCount);
    function next() {
      while (queue.length) {
        const index = queue.shift()!;
        if (active && !requested.has(index)) {
          load(index);
          return;
        }
      }
    }
    function load(index: number) {
      if (requested.has(index)) return;
      requested.add(index);
      const img = new Image();
      img.onload = () => {
        if (!active) return;
        loaded.set(index, img);
        const current = (Math.round(position.current) % frameCount + frameCount) % frameCount;
        if (Math.floor(current / framesPerSheet) === index) {
          draw();
          setStatus("ready");
        }
        next();
        if (index === first) next();
      };
      img.onerror = () => {
        if (!active) return;
        requested.delete(index);
        const current = (Math.round(position.current) % frameCount + frameCount) % frameCount;
        if (Math.floor(current / framesPerSheet) === index) setStatus("error");
        else next();
      };
      img.src = variant + "-" + index + ".webp?v=studio-gold-1";
    }
    queue.shift();
    requestSheet.current = load;
    load(first);
    return () => {
      active = false;
      loaded.clear();
      requestSheet.current = () => {};
    };
  }, [variant, attempt, orbitModel, sheetCount, frameCount]);

  const estimate = estimatedGalleryLabel(product.id, carat, lang);
  return <dialog ref={dialog} className={"spin-dialog spin-with-variants"+(selectableHalo ? " oval-halo-spin" : "")} aria-labelledby={titleId}
    onClose={onClose} onClick={event => { if (event.target === dialog.current) dialog.current.close(); }}>
    <section className="spin-panel">
      <header className="spin-header">
        <div>
          <h2 id={titleId}>{band?l(lang,product.name,product.he,product.en):label(product, lang)}{band && <> · <bdi>{band.total}</bdi></>}{carat !== null && <> · <bdi>{carat.toLocaleString(lang)} ct</bdi></>}</h2>
          <p>{metalName} · <bdi>360°</bdi>{estimate && <> · {estimate}</>}</p>
        </div>
        <button className="spin-icon" type="button" autoFocus onClick={() => dialog.current?.close()}
          aria-label={t("Fermer", "סגירה", "Close")}><X size={20}/></button>
      </header>
      <SpinViewport key={bracelet ? scope : undefined} ready={ready} lang={lang} helpId={helpId}
        focusPoint={() => orbitModel && orbit.current ? orbit.current.focusPoint() : {x:0,y:0}}
        rotate={(dx,dy) => {
          playback.pause();
          if (orbitModel) orbit.current?.turn(-dx*2*Math.PI,dy*Math.PI);
          else turn(position.current+dx*frameCount);
        }}
        step={key => {
          playback.pause();
          const x = key==="ArrowRight" ? 1 : key==="ArrowLeft" ? -1 : 0;
          const y = key==="ArrowUp" ? 1 : key==="ArrowDown" ? -1 : 0;
          if (orbitModel) orbit.current?.turn(x*Math.PI/12,y*Math.PI/12);
          else if (x) turn(position.current+x*3);
        }}>
        {framing => orbitModel
          ? <OrbitStage ref={orbit} productId={product.id} band={band} scope={scope} initialView={openingPose} url={directory} carat={carat} gold={gold} lang={lang} framing={framing} onReady={setOrbitLoaded}/>
          : <div className="spin-stage">
        <canvas ref={canvas} width={frameSize} height={frameSize}
          aria-label={t("Rotation du bijou", "סיבוב התכשיט", "Rotate the piece")}
          style={{transform:`translate(${framing.x*100}%, ${framing.y*100}%) scale(${framing.scale})`}}/>
        {status !== "ready" && <div className="spin-status" role="status">
          {status === "loading" ? t("Chargement de la vue 360°…", "טוען תצוגת 360°…", "Loading the 360° view…") :
            <button type="button" onClick={() => setAttempt(value => value + 1)}>{t("Recharger la vue 360°", "טעינה מחדש של התצוגה", "Reload the 360° view")}</button>}
        </div>}
      </div>}
      </SpinViewport>
      {bracelet && <div className="oval-spin-choices">
        <div role="group" aria-label={t("Cadrage du bracelet","תצוגת הצמיד","Bracelet framing")}>
          <button type="button" aria-pressed={scope==="macro"} onClick={()=>setScope("macro")}>{t("Chaton et attaches","בית האבן והחיבורים","Setting and attachments")}</button>
          <button type="button" aria-pressed={scope==="full"} onClick={()=>setScope("full")}>{t("Bracelet entier","הצמיד במלואו","Whole bracelet")}</button>
        </div>
      </div>}
      {(selectableHalo || paired) && <div className="oval-spin-choices">
        <div role="group" aria-label={t("Angles de vue","זוויות צפייה","Viewing angles")}>
          {([["front",Square,t("Face","חזית","Front")],["threequarter",Box,t("Trois-quarts","שלושת רבעי","Three-quarter")],
            ["profile",PanelRight,t("Profil","פרופיל","Profile")],["back",SquareDashed,t("Dos","גב","Back")]] as const).map(([key,Icon,name])=>
            <button key={key} type="button" className="spin-angle" aria-label={name} disabled={orbitLoaded!==directory} onClick={()=>{
              playback.pause();
              orbit.current?.setView(poses[key].yaw,poses[key].pitch);
            }}><Icon size={18} aria-hidden="true"/></button>)}
        </div>
        {selectableHalo && onHaloChange && <div role="group" aria-label={t("Halo","הילה","Halo")}>
          {(["tight","open"] as const).map(style=><button type="button" key={style}
            aria-pressed={selectableHalo.style===style} onClick={()=>onHaloChange(style)}>
            {style==="tight"?t("Halo serré","הילה צמודה","Close halo"):t("Halo avec jour","הילה מרווחת","Spaced halo")}</button>)}
        </div>}
      </div>}
      {(!bracelet || paired) && <div className="spin-metal-picker">
        <span>{t("Couleur d’or", "גוון הזהב", "Gold colour")}</span>
        <GoldSwatches className="spin-metals" gold={gold} lang={lang} onChange={onGoldChange}/>
      </div>}
      {band?.cut&&onBandMmChange&&<FancyBandCalibres cut={band.cut} mm={band.mm} lang={lang} onChange={onBandMmChange}/>}
      {onCaratChange && <CaratPicker product={product} ct={carat} lang={lang} onChange={onCaratChange}
        values={roundHaloPendant(product.id) ? roundHaloWeights : product.ct.filter(weight => gallerySpinDirectory(product.id, weight))}/>}
      <footer className="spin-controls orbit-controls">
        <p id={helpId}>{t("Glissez pour tourner. Pincez pour zoomer.", "גררו לסיבוב. הגדילו בשתי אצבעות.", "Drag to rotate. Pinch to zoom.")}</p>
        <div dir="ltr">
          <SpinPlaybackButton lang={lang} ready={ready} {...playback}/>
          {([
            [ChevronLeft,t("Tourner à gauche","סיבוב שמאלה","Rotate left"),-1,0],
            [ChevronRight,t("Tourner à droite","סיבוב ימינה","Rotate right"),1,0],
            [ChevronUp,t("Tourner vers le haut","סיבוב כלפי מעלה","Rotate up"),0,1],
            [ChevronDown,t("Tourner vers le bas","סיבוב כלפי מטה","Rotate down"),0,-1],
          ] as const).filter(([, , , y]) => orbitModel || y===0).map(([Icon,name,x,y]) =>
            <button key={name} type="button" className="spin-icon" aria-label={name}
              disabled={!ready} onClick={() => {
                playback.pause();
                if (orbitModel) orbit.current?.turn(x*Math.PI/12,y*Math.PI/12);
                else turn(position.current+x*3);
              }}><Icon size={21}/></button>)}
        </div>
      </footer>
    </section>
  </dialog>;
}

export default function SolitaireSpin(props: Props) {
  const [open, setOpen] = useState(Boolean(props.initialOpen));
  function changeOpen(next:boolean){setOpen(next);props.onOpenChange?.(next);}
  return <>
    <button type="button" className="spin-launch" aria-haspopup="dialog" onClick={() => changeOpen(true)}>
      <Rotate3d size={18} aria-hidden="true"/>
      <b className="spin-compact" aria-hidden="true">360°</b>
      <bdi className="spin-full">{l(props.lang, "Vue 360°", "תצוגת 360°", "360° view")}{props.band && <> · {props.band.total}</>}{props.carat !== null && <> · {props.carat.toLocaleString(props.lang)} ct</>}</bdi>
    </button>
    {open && <SpinDialog {...props} onClose={() => changeOpen(false)}/>}
  </>;
}
