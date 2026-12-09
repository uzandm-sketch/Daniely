import type {Mounting} from "../orbit/model";
import {SettingBuilder} from "./builder";
import {addShoulders,addHiddenHalo} from "./accents";
import {channelRing} from "./channel";
import {usesWorkshopPave} from "../workshop-pave";
import {setWorkshopStones,workshopShoulder} from "./workshop-shoulder";
import {workshopCathedral,type WorkshopCathedral} from "./workshop-cathedral";
import {fitHiddenClaws} from "./hidden-claws";
import {buildHead,halos} from "./heads";

// Compose an independent mounting from a copy of the selected solitaire geometry.
export function composeRing(base:Mounting,id:string,carat:number,seatSource:Mounting=base,clawMaster?:Mounting):Mounting {
  const signature=id==="trilogy-halfmoon"||id==="tulip-solitaire";
  const [cut,style]=signature?[id==="trilogy-halfmoon"?"oval":"round",id]:id.split("-");
  if(style==="channel") return channelRing(base,cut);
  let builder=new SettingBuilder(base,cut);
  if(usesWorkshopPave(id)) {
    let cathedral:WorkshopCathedral|undefined, head=base;
    if(style==="halopave"){
      halos(builder,style,undefined,false,(offset,height)=>{cathedral=workshopCathedral(builder,offset,height);});
      head=builder.finish();
    }
    const shoulder=workshopShoulder(builder,head,cathedral);
    builder=new SettingBuilder(shoulder.base,cut);
    setWorkshopStones(builder,shoulder.first,cathedral);
  } else if(style==="pave"||style==="hiddenhalopave") addShoulders(builder);
  const haloStart=builder.diamondLength;
  if(style==="hiddenhalo"||style==="hiddenhalopave") addHiddenHalo(builder,carat,seatSource,Boolean(clawMaster));
  if(!["pave","hiddenhalo","hiddenhalopave","halopave"].includes(style)) buildHead(builder,style);
  const model=builder.finish();
  if(builder.base.studioPolishIndices) model.studioPolishIndices=builder.base.studioPolishIndices;
  if(builder.base.reflectedShankIndices) model.reflectedShankIndices=builder.base.reflectedShankIndices;
  if(builder.base.clawIndexStart !== undefined) model.clawIndexStart=builder.base.clawIndexStart;
  if(builder.base.haloFaces)model.haloFaces=builder.base.haloFaces;
  return clawMaster ? fitHiddenClaws(model,base,clawMaster,cut,haloStart) : model;
}
