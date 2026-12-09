import {modelNumbers} from "./model-numbers";

export function usesWorkshopPave(id: string) {
  const number = modelNumbers[id];
  return (number >= 11 && number <= 20) || (number >= 41 && number <= 50) || (number >= 61 && number <= 70);
}

export function usesHiddenClaws(id:string) {
  const n=modelNumbers[id];
  return n>=31 && n<=50;
}
