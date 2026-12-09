"use client";
import {useState,useEffect} from "react";
import {fancyHalfCut,fancyHalfSummary} from "../../lib/fancy-half";
import Market from "./market";
import {halfBandId,halfBandEstimate,halfBandCaratLabel,halfBandSizes,halfBandDiameters} from "../../lib/half-band";
import {pendantBackLabel,bezelPendantCut,archivedProductName,formatMeasure,money,golds,millimetres,studWeight,type Line} from "../../lib/catalog";
import {creatorName, creationDetails, creationHref, validStoredCreation, validCreation, isLegacyCreation} from "../../lib/personal-creator";
type RequestRow={reference:string;created_at:string;customer:string;email:string;phone:string;language:string;items:string;total:number|null};
export default function Atelier(){
 const [rows,setRows]=useState<RequestRow[]>([]),[state,setState]=useState("Chargement…"),[more,setMore]=useState(false),[allowed,setAllowed]=useState(false);
 async function read(before=""){
   try{
    const r=await fetch("/api/atelier"+(before?"?before="+encodeURIComponent(before):""),{cache:"no-store"});
    if(r.status===403){setState("Connectez-vous avec le compte propriétaire de la boutique.");setAllowed(false);return}
    if(!r.ok)throw Error();
    const a=await r.json();if(!Array.isArray(a))throw Error();
    setAllowed(true);setRows(prev=>before?[...prev,...a]:a);setMore(a.length===100);
    setState(a.length||before?"":"Aucune demande reçue pour le moment.");
   }catch{setState("Les demandes sont momentanément indisponibles.")}
 }
 useEffect(()=>{read()},[]);
 return <main className="inbox"><a href="/">DANIELY Fine Jewelry</a><h1>Demandes de l’atelier</h1><p role="status">{state}</p>{allowed?<><button className="darkbtn" onClick={()=>read()}>Actualiser</button>{rows.map(row=><article key={row.reference}><small>{row.reference} · {new Date(row.created_at).toLocaleString("fr-FR",{timeZone:"Asia/Jerusalem"})}</small><h2>{row.customer}</h2><p><a href={"mailto:"+row.email}>{row.email}</a> · {row.phone} · {row.language.toUpperCase()}</p><ul>{(JSON.parse(row.items) as (Line&{creation?:unknown;unitPrice:number|null;diameterMm?:number;lengthCm?:number;centreCtEach?:number})[]).map((it,i)=>it.id==="personal-creator" && validStoredCreation(it.creation)
 ? <li key={i}>{validCreation(it.creation) ? <a className="underline" href={creationHref(it.creation)}>{creatorName} · Ouvrir la création 3D</a> : creatorName}<p>{creationDetails(it.creation,"fr").join(" · ")}</p></li>
 : it.id==="personal-creator" && isLegacyCreation(it.creation)
 ? <li key={i}>{creatorName} · Demande d’origine · {it.ct} ct · {it.creation.cut} · {it.creation.band==="crossed"?"Anneau croisé":"Anneau droit"} · {it.karat} K · {golds.find(x=>x[0]===it.gold)?.[1]} · Taille {it.size}
    · Gauche {it.creation.left.pave} × 1,2 mm{it.creation.left.accent?" + 1 × 2,4 mm":""} · Droite {it.creation.right.pave} × 1,2 mm{it.creation.right.accent?" + 1 × 2,4 mm":""}</li>
 : <li key={i}>{archivedProductName(it.id)}{bezelPendantCut(it.id) && " · "+pendantBackLabel(it.back,"fr")} · {it.qty} × {money(it.unitPrice,"fr")}{it.centreCtEach?" · "+studWeight(it.centreCtEach,"fr"):it.stoneWidthMm&&fancyHalfCut(it.id)?" · "+fancyHalfSummary(fancyHalfCut(it.id)!,it.size,it.stoneWidthMm,"fr"):it.stoneWidthMm?" · "+(it.id.endsWith("-u-half")&&!it.id.startsWith("round-")&&!it.stoneLengthMm?"largeur historique ":"")+formatMeasure(it.stoneWidthMm,it.stoneLengthMm,"fr"):it.diameterMm?" · "+millimetres(it.diameterMm,"fr"):it.ct!=null?" · "+it.ct+" ct":""} · {it.karat} K · {golds.find(x=>x[0]===it.gold)?.[1]} {it.size!=="—"&&" · "+it.size}{it.stoneWidthMm?" EU":it.lengthCm||it.diameterMm?" cm":""}{it.id===halfBandId&&halfBandSizes.includes(it.size)&&halfBandDiameters.includes(it.stoneWidthMm??0)?" · "+halfBandEstimate(it.stoneWidthMm!,it.size).count+" diamants · "+halfBandCaratLabel(it.stoneWidthMm!,it.size,"fr")+" par alliance (estimé)":""}</li>)}</ul><strong>{money(row.total,"fr")}</strong></article>)}{more&&<button onClick={()=>read(rows[rows.length-1].created_at)}>Voir les demandes précédentes</button>}<Market/></>:state!=="Chargement…"&&<a href="/signin-with-chatgpt?return_to=%2Fatelier" target="_top">Se connecter</a>}</main>
}
