"use client";
import {useRef, useState, type FormEvent} from "react";
import {l, type Lang} from "../lib/catalog";
import {creationDetails, type Creation} from "../lib/personal-creator";

export default function CreatorQuote({creation,lang,close}:{creation:Creation;lang:Lang;close:()=>void}) {
  const t=(a:string,b:string,c:string)=>l(lang,a,b,c);
  const [busy,setBusy]=useState(false), [error,setError]=useState(false), [receipt,setReceipt]=useState("");
  const attempt=useRef({key:"",reference:""});
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(busy) return;
    setError(false);setBusy(true);
    const f=new FormData(event.currentTarget);
    const payload={customer:f.get("customer"),email:f.get("email"),phone:f.get("phone")||"",language:lang,items:[{id:"personal-creator",creation}]};
    const key=JSON.stringify(payload);
    if(attempt.current.key!==key) attempt.current={key,reference:"DNY-"+crypto.randomUUID().replaceAll("-","").slice(0,24)};
    const {reference}=attempt.current;
    try {
      const r=await fetch("/api/demandes",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...payload,reference})});
      if(!r.ok) throw Error();
      const result=await r.json() as {reference?:string};
      if(result.reference!==reference) throw Error();
      setReceipt(reference);
    } catch {setError(true);} finally {setBusy(false);}
  }
  return <section className="pc-quote" aria-labelledby="pc-request-title">
    <h2 id="pc-request-title">{receipt?t("Demande reçue","הבקשה התקבלה","Request received"):t("Votre demande de devis","בקשה להצעת מחיר","Your quotation request")}</h2>
    {receipt?<p role="status">{t("L’atelier a reçu votre création.","העיצוב שלך התקבל באטלייה.","The atelier has received your design.")} <bdi>{receipt}</bdi></p>:<>
      <ul>{creationDetails(creation,lang).map(line=><li key={line}>{line}</li>)}</ul>
      <form onSubmit={submit}>
        <label>{t("Nom","שם","Name")}<input autoFocus required maxLength={90} name="customer" autoComplete="name"/></label>
        <label>{t("E-mail","דוא״ל","Email")}<input required type="email" maxLength={200} name="email" autoComplete="email"/></label>
        <label>{t("Téléphone (facultatif)","טלפון (לא חובה)","Phone (optional)")}<input type="tel" maxLength={30} name="phone" autoComplete="tel"/></label>
        {error&&<p role="alert">{t("L’envoi n’a pas été confirmé. Vous pouvez réessayer.","השליחה טרם אושרה. אפשר לנסות שוב.","Delivery was not confirmed. You can try again.")}</p>}
        <button className="darkbtn" disabled={busy}>{busy?t("Envoi…","שולח…","Sending…"):t("Envoyer à l’atelier","שליחה לאטלייה","Send to the atelier")}</button>
      </form></>}
    <button className="pc-text" disabled={busy} onClick={close}>{t("Revenir à ma bague","חזרה לטבעת שלי","Back to my ring")}</button>
  </section>;
}
