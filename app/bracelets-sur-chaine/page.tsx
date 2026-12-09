import {publishedCategories} from "../../lib/catalog";
import {redirect} from "next/navigation";

export default function ChainBraceletsCollection() {
  redirect(publishedCategories.includes("chainbracelet") ? "/#collection/chainbracelet" : "/#collection");
}
