import {publishedCategories} from "../../lib/catalog";
import {redirect} from "next/navigation";

export default function DiamondStudCollection(){
  redirect(publishedCategories.includes("ear") ? "/#collection/ear" : "/#collection");
}
