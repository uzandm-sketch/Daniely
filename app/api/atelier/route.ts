import {env} from "cloudflare:workers";
export const dynamic="force-dynamic";
export async function GET(req:Request){
 const owner=req.headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
 if(!owner)return Response.json({error:"Accès réservé"},{status:403});
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(owner))),b=>b.toString(16).padStart(2,"0")).join("");
 if(digest!=="f3eb136300083c445f7ddd2da959c290709851cbe486da75bf8d9d86aef322ec")return Response.json({error:"Accès réservé"},{status:403});
 const db=env.DB;if(!db)return Response.json({error:"Indisponible"},{status:503});
 const cursor=new URL(req.url).searchParams.get("before")||"9999";
 const {results}=await db.prepare("SELECT reference,created_at,customer,email,phone,language,items,total FROM jewelry_requests WHERE created_at < ? ORDER BY created_at DESC LIMIT 100").bind(cursor).all();
 const requests=results.map(row=>{
   const items=JSON.parse(String(row.items)) as {unitPrice:number|null}[];
   const pendingQuote=items.some(item=>item.unitPrice===null);
   return {...row,total:pendingQuote?null:row.total};
 });
 return Response.json(requests,{headers:{"Cache-Control":"private, no-store"}});
}
