import {notFound,redirect} from "next/navigation";
import {productRoute} from "../../../lib/round-halo-pendants";
import {byModelNumber} from "../../../lib/catalog";

export default async function ModelByNumber({params}:{params:Promise<{numero:string}>}){
  const {numero}=await params;
  if(!/^\d+$/.test(numero))notFound();
  const model=byModelNumber(Number(numero));
  if(!model)notFound();
  redirect("/#"+productRoute(model.id));
}
