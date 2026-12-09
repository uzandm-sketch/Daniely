import {fancyHalfCalibre,fancyHalfMeasures,type FancyHalfCut} from "../lib/fancy-half";
import {l,type Lang} from "../lib/catalog";
import {DiamondChoices} from "./diamond-picker";

export default function FancyBandCalibres({cut,mm,lang,onChange}:{
  cut:FancyHalfCut; mm:number; lang:Lang; onChange:(mm:number)=>void;
}){
  const measures=fancyHalfMeasures(cut);
  if(measures.length<2)return null;
  return <DiamondChoices legend={l(lang,"Dimensions de chaque diamant","מידות כל יהלום","Dimensions of each diamond")}
    selected={mm} values={measures.map(m=>m.stoneWidthMm).sort((a,b)=>a-b)}
    label={width=>fancyHalfCalibre(cut,lang,width)} onChange={onChange}/>;
}
