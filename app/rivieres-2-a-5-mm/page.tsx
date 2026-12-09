import {hasCalibratedTennis} from "../../lib/catalog";
import {redirect} from "next/navigation";

export default function CalibratedTennisCollection() {
  redirect(hasCalibratedTennis ? "/#rivieres-calibrees" : "/#collection");
}
