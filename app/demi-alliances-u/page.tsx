import {publishedCategories} from "../../lib/catalog";
import {redirect} from "next/navigation";
export default function HalfEternityCollection(){redirect(publishedCategories.includes("u-half") ? "/#collection/u-half" : "/#collection")}
