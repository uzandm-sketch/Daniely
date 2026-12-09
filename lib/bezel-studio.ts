// The same display mesh drives the front, reverse, in-hand view and orbit.
// Head and attachment ranges follow build-bezel-pendants.py.
import {cameraBasis, type Mounting} from "./orbit/model";
import {createSoftware} from "./orbit/software";
import {studioPolish} from "./orbit/studio-polish";
import {solitaireGoldPalette} from "./material-finish";

const display = 1.42;
const origin = 1.028;
const bodyCount = 31*192;
type Room = Parameters<typeof createSoftware>[1];

export function bezelLayout(model:Mounting,cut:string) {
  const v=model.metal;
  const central=cut==="emerald";
  const ranges=central?[[bodyCount,bodyCount+960]]:[[bodyCount,bodyCount+480],[bodyCount+480+11*288,bodyCount+960+11*288]];
  let radius=0;
  for(let i=0;i<bodyCount;i++)radius=Math.max(radius,Math.abs(v[6*i])/display,Math.abs(v[6*i+2]-origin)/display);
  const contacts=[-1,1].map((side,k)=>{
    const [start,end]=ranges[central?0:k];
    let x=0,y=0;
    for(let i=start;i<end;i++){x+=v[6*i];y+=v[6*i+2]-origin;}
    return [x/((end-start)*display)+side*(central?.68:.23),y/((end-start)*display)+(central?0:.28)];
  });
  return {ranges,contacts,span:Math.max(13,2*radius/.73)};
}

export function drawBezelStudio(ctx:CanvasRenderingContext2D,room:Room,full:Mounting,cut:string,metal:number,view:"front"|"back"|"motif"){
  const layout=bezelLayout(full,cut);
  const model=view==="motif"?{...full,indices:full.indices.filter(n=>n<bodyCount||layout.ranges.some(([a,b])=>n>=a&&n<b))}:full;
  const span=layout.span;
  const rig=createSoftware(ctx,room,solitaireGoldPalette,undefined,studioPolish,undefined,"bezel");
  rig.setModel(model);
  rig.draw(cameraBasis(view==="back"?Math.PI:0,0),metal,false,{scale:34/(span*display),x:0,y:(origin-3.3)/(span*display)+(view==="motif"?0:.055)});
  rig.dispose();
  return layout;
}
