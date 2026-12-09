import type {Mounting} from "./model";
import {usesFinishedClaws} from "../finished-claw-series";
import {hasFittedBasket} from "../solitaire-basket";
import {finishedWorkshopModels} from "../solitaire-crowns";

// The plain solitaire and its pavé counterpart share every operation on the head.
export async function finishSolitaireHead(source: Mounting, path: string, cut: string, weight: number, signal?: AbortSignal) {
  let model = source;
  if (!path.startsWith(finishedWorkshopModels + "/")) {
    const {applySolitaireOgive} = await import("./solitaire-ogive");
    model = await applySolitaireOgive(model, cut, weight, signal);
    if (hasFittedBasket(cut, weight)) {
      const {applyBasketProfile} = await import("../solitaire-basket-profile");
      model = await applyBasketProfile(model, cut, weight, signal);
    }
  }
  signal?.throwIfAborted();
  if (usesFinishedClaws(cut)) {
    const {applyFinishedClaws} = await import("./finished-claws");
    model = applyFinishedClaws(model, cut, weight);
  }
  if (cut === "marquise") {
    const {polishMarquiseRail} = await import("./marquise-rail");
    model = polishMarquiseRail(model);
  }
  return model;
}

// Load the same finished reference for the hidden-halo photographs and viewer.
export async function loadFinishedSolitaire(url:string,cut:string,weight:number,signal?:AbortSignal) {
  const {readMounting}=await import("./model");
  const {expandCatalogueMesh}=await import("./catalogue-transfer");
  const response=await fetch(url,{signal});
  if(!response.ok)throw Error("Missing solitaire reference: "+cut);
  const mesh=await expandCatalogueMesh(await response.arrayBuffer(),url,signal);
  return finishSolitaireHead(readMounting(mesh),url,cut,weight,signal);
}
