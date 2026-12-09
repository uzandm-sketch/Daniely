"use client";
import type {FancyHalfCut} from "../lib/fancy-half";
import {fancyHalfCameraMm} from "../lib/fancy-half-layout";
import {buildFancyHalfRing} from "../lib/fancy-half-mesh";
import {solitaireSpinSource} from "../lib/gallery";
import {usesHiddenClaws} from "../lib/workshop-pave";
import {roundSolitaireModelDirectory} from "../lib/round-solitaire";
import {ovalSolitaireGallery, ovalSolitaireModelDirectory} from "../lib/oval-solitaire";
import {floralRing} from "../lib/floral-ring";
import {byId} from "../lib/catalog";
import {riviereKey,riviereLayout,riviereModel} from "../lib/riviere";
import {tennisLinksUrl} from "../lib/tennis-emerald-round";
import {solitaireGoldPalette} from "../lib/material-finish";
import {trilogyGoldPalette} from "../lib/orbit/trilogy-gold";
import {forwardRef, useEffect, useImperativeHandle, useRef, useState} from "react";
import {demiTourBackdrop,demiTourFrame} from "../lib/demi-tour-studio";
import {halfBandTone} from "../lib/half-band";
import {buildRing} from "../lib/demi-tour-mesh";
import {loadDemiTourMesh} from "../lib/demi-tour-assets";
import {pairedBasis, pairedModelKey, type PairedScope} from "../lib/paired-settings";
import {createPhotographedTurn, photographedCamera} from "../lib/orbit/photographed-turn";
import {fit, type Framing, type Point} from "../lib/orbit/framing";
import {trilogyDesign} from "../lib/emerald-trilogy";
import palettes from "../lib/princess-gold.json";
import {cameraBasis, readMounting, setCrownPhoto, type Mounting, type OrbitRenderer} from "../lib/orbit/model";
import {finishedWorkshopModels, solitaireCrownPath} from "../lib/solitaire-crowns";
import {createWebGL} from "../lib/orbit/webgl";
import {haloStudioFrame, measureHaloHead, type HaloHead} from "../lib/halo-studio-framing";
import {createSoftware} from "../lib/orbit/software";
import {studioPolish} from "../lib/orbit/studio-polish";
import {l, type Lang} from "../lib/catalog";
import {fancyHaloMeasurement, fancyHaloMeshCut} from "../lib/fancy-halo-pendants";
import {roundHaloMeshUrl, roundHaloModels} from "../lib/round-halo-pendants";
import ovalMeasurements from "../lib/oval-halo-geometry.json";

const colours = ["yellow", "white", "rose"] as const;
const ovalHeads: Record<"tight" | "open", Record<number, {chainStartVertex: number}>> = ovalMeasurements;
const palette = Uint8Array.from(colours.flatMap(metal => palettes[metal].flat()));
import type {CreatorPart} from "../lib/personal-creator";
export type OrbitControls = {setView(yaw: number, pitch: number): void; turn(horizontal: number, vertical: number): void; focusPoint(): Point; pick(point: Point): CreatorPart | undefined};
export type OrbitPose = {yaw:number; pitch:number; roll?:number};
type Props = {productId?: string; band?: {size:string;mm:number;cut?:FancyHalfCut}; scope?: PairedScope; initialView?: OrbitPose; url: string; carat: number | null; gold: string; lang: Lang; framing: Framing; onReady: (url: string) => void; clawHead?: boolean; customize?: (base: Mounting, source: Mounting)=>Mounting};
let lighting: Promise<HTMLImageElement> | undefined;
function loadStudio() {
  if (!lighting) lighting = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {lighting = undefined; reject(new Error("Studio lighting unavailable"));};
    img.src = "/images/orbit-studio.webp";
  });
  return lighting;
}

export default forwardRef<OrbitControls,Props>(function OrbitStage({productId,band,scope="macro",initialView,url,carat,gold,lang,framing,onReady,clawHead=true,customize}, ref) {
  const host = useRef<HTMLDivElement>(null);
  const [engine,setEngine] = useState<OrbitRenderer|null>(null);
  const [retry,setRetry] = useState(0), [software,setSoftware] = useState(false);
  const [failed,setFailed] = useState(false), [loaded,setLoaded] = useState("");
  const modelReady = useRef(false);
  const refine = useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  // The pear CAD's tip lies on the opposite axis to the upright gallery pose.
  const startingYaw = url.includes("/solitaires-v1/pear/") ? Math.PI + .32 : .32;
  const fancyCut = fancyHaloMeshCut(url);
  const studCut = url.match(/^\/models\/prong-studs\/([a-z]+)\//)?.[1];
  const pendant = fancyCut ? "pendant-" + fancyCut : url.match(/^\/models\/(pendant-(?:round-halo|oval-halo|[a-z]+))\//)?.[1];
  const paired = pairedModelKey(url) !== null;
  const bandSize=band?.size, bandMm=band?.mm, bandCut=band?.cut;
  const bandCameraMm=bandCut&&bandMm!==undefined?fancyHalfCameraMm(bandCut,bandMm):bandMm;
  const isBand=bandSize!==undefined && bandMm!==undefined;
  const design = url.startsWith("/models/trilogies/") ? trilogyDesign(url.split("/")[3]) : undefined;
  const trilogy = Boolean(design) || url.startsWith("/models/emerald-trilogy/");
  const tennis = url.split("#")[0] === tennisLinksUrl;
  const riviere = url.startsWith("/models/rivieres/");
  const floral = url.split("?")[0] === floralRing.model;
  const calibratedGold = pendant === "pendant-duo" || floral || trilogy || isBand || tennis || riviere;
  const bezel = pendant==="pendant-bezel" || Boolean(pairedModelKey(url)?.includes("/bezel/"));
  const metalPalette = bezel ? solitaireGoldPalette : calibratedGold ? trilogyGoldPalette : palette;
  const polishedPendant = Boolean(floral || trilogy || isBand || tennis || riviere || paired || fancyCut || (pendant && pendant !== "pendant-marquise"));
  const hiddenGallery = /#setting=[a-z]+-hiddenhalo(?:pave)?$/.test(url);
  const camera = useRef<OrbitPose>(initialView ?? {yaw:paired || pendant || hiddenGallery ? 0 : startingYaw,
    pitch:paired || pendant ? 0 : hiddenGallery ? .05 : customize ? 1.03 : .48}), colour = useRef(0), frame = useRef(0);
  const matchesStudioTurn = !customize && url === roundHaloMeshUrl("open/100");
  const photographed = matchesStudioTurn && gold === "rose";
  const photograph = useRef<HTMLCanvasElement>(null);
  const turntable = useRef<ReturnType<typeof createPhotographedTurn> | null>(null);
  const currentFraming = useRef(fit);
  const diamondZ = useRef(3.3);
  const haloHead = useRef<HaloHead|null>(null);

  const cachedMesh = useRef<{path:string; data:ArrayBuffer} | undefined>(undefined);
  const pickModel = useRef<{model:Mounting; centralLength:number} | undefined>(undefined);

  function drawView(renderer: OrbitRenderer | null, interactive: boolean) {
    const pose=camera.current, framing=currentFraming.current;
    if (turntable.current) {
      if (turntable.current.draw(pose,framing,renderer)) return;
      const view=photographedCamera(pose,framing);
      renderer?.draw(view.basis,colour.current,interactive,view.framing);
    } else {
      const basis=paired ? pairedBasis(pose.yaw,pose.pitch) : cameraBasis(pose.yaw,pose.pitch,pose.roll);
      const studio=isBand ? demiTourFrame("orbit",bandSize,bandCameraMm!,pose.pitch) : haloHead.current && haloStudioFrame(haloHead.current,basis);
      renderer?.draw(basis,colour.current,interactive,studio ? {
        scale:studio.scale*framing.scale,
        x:studio.x*framing.scale+framing.x, y:studio.y*framing.scale+framing.y,
      } : framing);
    }
  }
  useEffect(()=>{
    if (!photographed || !photograph.current) return;
    const studio=createPhotographedTurn(photograph.current,
      "/images/pendant-round-halo/open/100/orbit-rose-v1",()=>{
        drawView(modelReady.current ? engine : null,false);
      });
    turntable.current=studio;
    drawView(modelReady.current ? engine : null,false);
    return ()=>{
      studio.dispose();turntable.current=null;
      engine?.setTurnPhoto?.(null);
    };
  },[photographed,engine]);

  function scheduleDraw() {
    if (!engine || !modelReady.current || frame.current) return;
    frame.current=requestAnimationFrame(()=>{
      frame.current=0;
      if (!modelReady.current) return;
      drawView(engine,true);
      clearTimeout(refine.current);
      refine.current=setTimeout(()=>{
        if(modelReady.current)drawView(engine,false);
      },150);
    });
  }
  function turn(horizontal:number, vertical:number) {
    camera.current.yaw=(camera.current.yaw+horizontal)%(2*Math.PI);
    camera.current.pitch=(camera.current.pitch+vertical)%(2*Math.PI);
    scheduleDraw();
  }
  useImperativeHandle(ref,()=>({turn, setView(yaw,pitch) {
    camera.current={yaw,pitch};
    scheduleDraw();
  }, pick(point) {
    const selected=pickModel.current;
    if(!selected || !modelReady.current) return;
    const basis=cameraBasis(camera.current.yaw,camera.current.pitch,camera.current.roll), f=currentFraming.current;
    let best=Infinity, region:CreatorPart | undefined;
    function sample(vertices:Float32Array, stones:boolean) {
      for(let i=0;i<vertices.length;i+=6) {
        const x=vertices[i], y=vertices[i+1], z=vertices[i+2]-3.3;
        const dx=f.x+f.scale*(x*basis[0]+y*basis[1]+z*basis[2])/34-point.x;
        const dy=f.y-f.scale*(x*basis[3]+y*basis[4]+z*basis[5])/34-point.y;
        const distance=dx*dx+dy*dy;
        if(distance>.004) continue;
        const depth=x*basis[6]+y*basis[7]+z*basis[8];
        const score=distance-depth*.000014;
        if(score>=best) continue;
        best=score;
        region=stones && i<selected!.centralLength ? "centre" :
          !stones && z < -4 ? "band" : x<0 ? "left" : "right";
      }
    }
    sample(selected.model.metal,false); sample(selected.model.diamond,true);
    return region;
  }, focusPoint() {
    if(isBand || paired || haloHead.current) return {x:0,y:0};
    const basis = cameraBasis(camera.current.yaw,camera.current.pitch,camera.current.roll);
    const z = (diamondZ.current-3.3)/34;
    return {x: z*basis[2], y: -z*basis[5]};
  }}));
  useEffect(()=>{
    currentFraming.current=framing;
    scheduleDraw();
  },[framing,engine]);

  useEffect(()=>{
    const container=host.current!;
    let active=true, renderer:OrbitRenderer|undefined, canvas=document.createElement("canvas");
    let gl:WebGLRenderingContext|null=null;
    const lose=(event:Event)=>{event.preventDefault();if(active)setSoftware(true);};
    setFailed(false);
    loadStudio().then(room=>{
      if (!active) return;
      const n=Math.max(400,Math.min(800,Math.round(container.clientWidth*(window.devicePixelRatio||1))));
      canvas.width=canvas.height=n;
      if (!software) {
        gl=canvas.getContext("webgl",{alpha:true,antialias:true,powerPreference:"low-power"});
        if(gl) {
          try {renderer=createWebGL(gl,room,metalPalette,polishedPendant,matchesStudioTurn,isBand?halfBandTone:undefined,bezel?"bezel":trilogy);}
          catch {gl.getExtension("WEBGL_lose_context")?.loseContext();gl=null;}
        }
      }
      if (!renderer) {
        canvas=document.createElement("canvas");canvas.width=canvas.height=Math.min(n,720);
        const context=canvas.getContext("2d");
        if(!context)throw new Error("Canvas unavailable");
        renderer=createSoftware(context,room,metalPalette,undefined,polishedPendant ? studioPolish : undefined,isBand?halfBandTone:undefined,bezel?"bezel":trilogy);
      }
      canvas.addEventListener("webglcontextlost",lose);
      container.replaceChildren(canvas);
      setEngine(renderer);
    }).catch(()=>{if(active)setFailed(true);});
    return ()=>{
      active=false;clearTimeout(refine.current);cancelAnimationFrame(frame.current);frame.current=0;
      canvas.removeEventListener("webglcontextlost",lose);
      renderer?.dispose();gl?.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();setEngine(null);
    };
  },[retry,software,polishedPendant,matchesStudioTurn,isBand,metalPalette,trilogy,bezel]);

  useEffect(()=>{
    modelReady.current=false;onReady("");setLoaded("");
    if (!engine) return;
    const controller=new AbortController();
    setFailed(false);
    const cleanup = () => {
      controller.abort(); clearTimeout(refine.current); modelReady.current=false;
      cancelAnimationFrame(frame.current); frame.current=0;
    };
    function show(model: Mounting) {
      if (controller.signal.aborted || !engine) return;
      engine.setModel(model); modelReady.current=true;
      drawView(engine,false); setLoaded(url); onReady(url);
    }
    if(isBand){
      haloHead.current=null;pickModel.current=undefined;
      loadDemiTourMesh().then(source=>{
        if(!controller.signal.aborted)show(bandCut?buildFancyHalfRing(source,Number(bandSize),bandCut,bandMm):buildRing(source,Number(bandSize),bandMm));
      }).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
      return cleanup;
    }
    if (paired) {
      haloHead.current=null; pickModel.current=undefined;
      import("../lib/orbit/paired-archive").then(module => module.loadPairedMounting(url,scope))
        .then(show).catch(error => {
          if (controller.signal.aborted) return;
          console.error("Unable to display paired jewellery model", url, scope, error);
          setFailed(true);
        });
      return cleanup;
    }
    const setting = url.split("#setting=")[1];
    const finishedWorkshop = url.startsWith(finishedWorkshopModels + "/");
    const workshopOval = url.startsWith(ovalSolitaireModelDirectory + "/") || url.startsWith(finishedWorkshopModels + "/oval/");
    const workshopRound = url.startsWith(roundSolitaireModelDirectory + "/") || url.startsWith(finishedWorkshopModels + "/round/");
    const cut = floral || workshopRound ? "round" : workshopOval ? "oval" : finishedWorkshop ? url.slice(finishedWorkshopModels.length + 1).split("/")[0]
      : trilogy ? design?.cut ?? "emerald" : url.split("/solitaires-v1/")[1]?.split("/")[0] ?? "";
    const portrait = !setting && !customize && (workshopOval ? ovalSolitaireGallery+"crown.webp" : solitaireCrownPath(cut));
    const collection = floral || trilogy || Boolean(setting);
    const forzaHalo = pendant === "pendant-round-halo"
      ? roundHaloModels.find(halo => roundHaloMeshUrl(halo.asset) === url) : undefined;
    const ovalHalo = pendant === "pendant-oval-halo";
    const crown = studCut
      ? import("../lib/ring-studio/crown").then(module => module.loadCrownImage(`/images/prong-studs/${studCut}/crown.webp?v=panier-4`))
      : pendant === "pendant-bezel" ? import("../lib/ring-studio/crown").then(m=>m.loadCrownImage("/images/prong-studs/"+url.split("/")[3]+"/crown.webp?v=panier-4")).catch(()=>null)
      : forzaHalo ? import("../lib/ring-studio/crown").then(module=>module.loadRingCrown("round")) : pendant && pendant !== "pendant-round-halo" && pendant !== "pendant-bezel"
      ? import("../lib/ring-studio/crown").then(module=>module.loadCrownImage("/images/" + (ovalHalo ? "pendant-oval" : pendant) + "/couronne-e.webp")).catch(()=>null)
      : collection
      ? import("../lib/ring-studio/crown").then(module=>module.loadCrownImage("/images/collection-crowns/"+cut+".webp")).catch(()=>null)
      : customize
      ? import("../lib/ring-studio/crown").then(module=>module.loadRingCrown(cut)).catch(()=>null)
      : portrait ? import("../lib/ring-studio/crown").then(module=>module.loadCrownImage(portrait)).catch(()=>null) : null;
    const path=url.split("#")[0];
    const mesh = cachedMesh.current?.path===path ? Promise.resolve(cachedMesh.current.data) :
      fancyCut ? import("../lib/orbit/fancy-halo-pack").then(module => module.loadFancyHaloBuffer(path, controller.signal)) :
      fetch(path,{signal:controller.signal}).then(async response=>{
        if(!response.ok)throw new Error("Mounting unavailable");
        const data = await response.arrayBuffer();
        if (data.byteLength < 16 || new DataView(data).getUint32(0) !== 0x444e3352) return data;
        const {expandCatalogueMesh} = await import("../lib/orbit/catalogue-transfer");
        return expandCatalogueMesh(data, path, controller.signal);
      });
    const compose = setting ? import("../lib/ring-studio/compose").then(module=>module.composeRing) : null;
    Promise.all([mesh,crown,compose]).then(async ([buffer,photo,composeRing])=>{
      if(controller.signal.aborted)return;
      cachedMesh.current={path,data:buffer};
      const original=readMounting(buffer);
      if (riviere) {
        const params=new URLSearchParams(url.split("#")[1]);
        const product=byId(params.get("id")??"");
        if(!product)throw new Error("Unknown rivière");
        const {buildRiviere}=await import("../lib/riviere-mounting");
        const masters={ [riviereKey(product)]:original };
        if(product.secondaryCut){
          const response=await fetch(riviereModel("round-prong"),{signal:controller.signal});
          if(!response.ok)throw new Error("Missing round link");
          masters["round-prong"]=readMounting(await response.arrayBuffer());
        }
        if(controller.signal.aborted)return;
        const layout=riviereLayout(product,Number(params.get("length")),Number(params.get("ct"))||null);
        show(buildRiviere(layout,masters));
        return;
      }
      if (tennis) {
        const {tennisBracelet} = await import("../lib/orbit/tennis-bracelet");
        const size = Number(new URLSearchParams(url.split("#")[1]).get("size")) || 17;
        show(tennisBracelet(original, size));
        return;
      }
      const solitaireSource = finishedWorkshop || workshopOval || workshopRound || path.startsWith("/models/solitaires-v1/");
      const weight = Number(path.match(/\/(\d+)\.bin(?:\?|$)/)?.[1]);
      let base = original;
      const sharedHead = !customize && (setting ? setting.endsWith("-pave") : productId === cut+"-plain");
      if (solitaireSource && clawHead && sharedHead) {
        const {finishSolitaireHead} = await import("../lib/orbit/finished-solitaire");
        base = await finishSolitaireHead(original, path, cut, weight, controller.signal);
        if (!setting && productId === "round-plain") {
          const {loadRoundClawFinish}=await import("../lib/orbit/round-claw-finish");
          base=await loadRoundClawFinish(base,weight,controller.signal);
        }
      } else if (solitaireSource && clawHead && !finishedWorkshop) {
        const {applySolitaireOgive} = await import("../lib/orbit/solitaire-ogive");
        const collectionMaster = /^\/models\/solitaires-v1\/(round|oval|heart)\/\d+\.bin/.test(path);
        base = await applySolitaireOgive(original, collectionMaster ? "collection-"+cut : cut, weight, controller.signal);
      }
      if (controller.signal.aborted) return;
      let clawMaster:Mounting|undefined;
      if(!customize && setting && usesHiddenClaws(setting)){
        const ref=solitaireSpinSource(cut,carat ?? 1);
        if(!ref)throw Error("Missing hidden halo claw reference");
        const {loadFinishedSolitaire}=await import("../lib/orbit/finished-solitaire");
        clawMaster=await loadFinishedSolitaire(ref,cut,weight,controller.signal);
        if(cut==="round"){
          const {loadRoundClawFinish}=await import("../lib/orbit/round-claw-finish");
          clawMaster=await loadRoundClawFinish(clawMaster,weight,controller.signal);
        }
      }
      if(controller.signal.aborted)return;
      const model=customize ? customize(base,original) : composeRing ? composeRing(base,setting,carat ?? 1,original,clawMaster) : base;
      if (solitaireSource && clawHead && model.clawIndexStart === undefined) {
        // Halo and made-to-measure compositions can translate the entire centre.
        // Register the studio reflection to the finished tips after that translation.
        let apex = -Infinity;
        for (let i=2;i<base.metal.length;i+=6) apex=Math.max(apex,base.metal[i]);
        const shift = model.diamond[2]-base.diamond[2];
        const diameter = 1.4*Math.cbrt((carat ?? 1)/4);
        model.clawPolishZ = [apex+shift-.79*diameter, apex+shift-.40*diameter];
      }
      model.ringEngraving=Boolean(cut);
      if(customize) pickModel.current={model,centralLength:model.headDiamondLength??original.diamond.length};
      if (model.haloFaces) {
        const {loadRingCrown,loadCrownImage}=await import("../lib/ring-studio/crown");
        model.haloCrown=await (collection ? loadCrownImage("/images/collection-crowns/round.webp") : loadRingCrown("round")) ?? undefined;
        if(controller.signal.aborted)return;
      }
      if (photo) {
        // Only the centre receives the cut-specific crown photograph.
        const vertices = floral ? original.diamond.length / (6 * 5) : trilogy ? design?.centreVertices ?? 834 : fancyCut ? fancyHaloMeasurement(fancyCut,carat).centralVertices
          : ovalHalo ? 510 : original.diamond.length / 6 / (forzaHalo ? 1 + forzaHalo.stones : 1);
        setCrownPhoto(model,photo,vertices,pendant || studCut ? "xz" : "xy", trilogy ? .33 : portrait || collection ? -.12 : (fancyCut || ovalHalo) ? .76 : .86);
      }
      let top=-Infinity, bottom=Infinity;
      for(let k=2;k<original.diamond.length;k+=6) {
        top=Math.max(top,model.diamond[k]); bottom=Math.min(bottom,model.diamond[k]);
      }
      diamondZ.current=(top+bottom)/2;
      const haloStyle=url.includes("/open/") ? "open" : "tight";
      const head = fancyCut ? fancyHaloMeasurement(fancyCut,carat).styles[haloStyle]
        : ovalHalo ? ovalHeads[haloStyle][Math.round((carat ?? 1)*100)] : undefined;
      haloHead.current = head ? measureHaloHead(model, head.chainStartVertex) : null;
      show(model);
    }).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
    return cleanup;
  },[engine,url,productId,carat,onReady,clawHead,customize,pendant,fancyCut,studCut,paired,scope,isBand,bandSize,bandMm,bandCut,floral,trilogy,design,tennis,riviere]);

  useEffect(()=>{
    colour.current=Math.max(0,colours.indexOf(gold as typeof colours[number]));
    if(engine && modelReady.current)drawView(engine,false);
  },[gold,engine]);
  const ready=loaded===url&&!failed;
  return <div className="spin-stage orbit-stage" style={isBand?{background:demiTourBackdrop("orbit",bandSize,bandCameraMm!)}:undefined}>
    <div ref={host} className="orbit-viewport" role="img"
      aria-label={l(lang,"Vue 3D du bijou","תצוגה תלת־ממדית של התכשיט","3D view of the piece")}/>
    {photographed && <canvas ref={photograph} className="orbit-photograph"
      width={720} height={720} aria-hidden="true"/>}
    {!ready && <div className="spin-status" role="status">{failed
      ? <button type="button" onClick={()=>setRetry(v=>v+1)}>{l(lang,"Recharger la vue 3D","טעינה מחדש של התצוגה","Reload the 3D view")}</button>
      : l(lang,"Chargement de la vue 3D…","טוען תצוגה תלת־ממדית…","Loading the 3D view…")}</div>}
  </div>;
});
