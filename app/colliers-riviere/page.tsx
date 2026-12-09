import {publishedCategories} from "../../lib/catalog";
import {redirect} from "next/navigation";

export default function TennisNecklaceCollection(){
  redirect(publishedCategories.includes("necklace") ? "/#collection/necklace" : "/#collection");
}
