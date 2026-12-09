import {env} from "cloudflare:workers";
import {isDiamondBand,byId,validLine,price,quoteTotals,type Line} from "../../../lib/catalog";
import {validCreation, encodeCreation, decodeCreation, type Creation} from "../../../lib/personal-creator";
type CreatorItem = {id:"personal-creator"; creation:Creation};
function isCreatorItem(item: unknown): item is CreatorItem {
 return !!item && typeof item==="object" && "id" in item && item.id==="personal-creator" && "creation" in item && validCreation(item.creation);
}
export async function POST(req:Request){
 if(req.headers.get("origin")&&req.headers.get("origin")!==new URL(req.url).origin)return Response.json({error:"origin"},{status:403});
 const raw=await req.text(); if(raw.length>14000)return Response.json({error:"size"},{status:413});
 let data;try{data=JSON.parse(raw)}catch{return Response.json({error:"format"},{status:400})}
 if(!data||typeof data!=="object")return Response.json({error:"format"},{status:400});
 const {reference,customer,email,phone,language,items}=data;
 if(typeof reference!=="string"||!/^(?:AV|DNY)-[a-f0-9]{24}$/.test(reference)||typeof customer!=="string"||!customer.trim()||customer.length>90||typeof email!=="string"||email.length>200||!/^\S+@\S+\.\S+$/.test(email)||typeof phone!=="string"||phone.length>30||!["he","fr","en"].includes(language)||!Array.isArray(items)||items.length<1||items.length>30||!items.every(x=>x && (isCreatorItem(x) || validLine(x))))return Response.json({error:"invalid"},{status:400});
 const rows=items.map((x:Line | CreatorItem)=>{
   if(isCreatorItem(x)) {
     const creation=decodeCreation(encodeCreation(x.creation))!;
     return {id:x.id,qty:1,unitPrice:null,karat:creation.karat,gold:creation.gold,size:String(creation.size),ct:creation.ct,creation};
   }
   const p=byId(x.id)!;
   return {id:x.id,karat:x.karat,gold:x.gold,ct:x.ct,size:x.size,qty:x.qty,unitPrice:price(p,x),
     ...(p.category==="bezelpendant"?{back:"open"}:{}),
     ...(isDiamondBand(p)?{stoneWidthMm:x.stoneWidthMm,...(x.stoneLengthMm!==undefined?{stoneLengthMm:x.stoneLengthMm}:{})}:{}),
     ...(p.stud&&x.ct!==null?{studStyle:p.stud,centreCtEach:x.ct,centreCtPair:x.ct*2}:{}),
     ...(p.necklace?{necklace:p.necklace,lengthCm:Number(x.size)}:{}),
     ...(p.calibre?{diameterMm:p.calibre.diameterMm,mount:p.calibre.mount}:{})};
 });
 const {pricedSubtotal}=quoteTotals(rows);
 const hashRows=async (quoteRows: readonly object[])=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify([customer,email,phone,language,quoteRows])))),b=>b.toString(16).padStart(2,"0")).join("");
 const digest=await hashRows(rows);
 const db=env.DB;if(!db)return Response.json({error:"unavailable"},{status:503});
 // The existing integer column holds the priced subtotal. Each unpriced item retains its null unit price.
 await db.prepare("INSERT INTO jewelry_requests (reference,payload_hash,created_at,customer,email,phone,language,items,total) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(reference) DO NOTHING").bind(reference,digest,new Date().toISOString(),customer.trim(),email.trim(),phone.trim(),language,JSON.stringify(rows),pricedSubtotal).run();
 const row=await db.prepare("SELECT payload_hash, items FROM jewelry_requests WHERE reference = ?").bind(reference).first<{payload_hash:string; items:string}>();
 if(!row)return Response.json({error:"unavailable"},{status:503});
 const saved: typeof rows = JSON.parse(row.items);
 if(row.payload_hash!==digest) {
   // A retry of an already received quotation keeps its original prices, even
   // across a tariff update. Different contact details or selections still conflict.
   const retryRows = rows.map((item: typeof rows[number], i:number) => ({...item, unitPrice:saved[i]?.unitPrice}));
   if(saved.length!==rows.length || await hashRows(retryRows)!==row.payload_hash)
     return Response.json({error:"conflict"},{status:409});
 }
 const {total}=quoteTotals(saved);
 return Response.json({reference,total},{status:201,headers:{"Cache-Control":"no-store"}});
}
