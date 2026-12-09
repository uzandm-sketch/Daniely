import {publishedCategories} from "../../lib/catalog";
import {redirect} from "next/navigation";
export default function FullEternityCollection(){redirect(publishedCategories.includes("eternity") ? "/#collection/eternity" : "/#collection")}
