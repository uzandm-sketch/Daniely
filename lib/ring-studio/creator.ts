import type {Mounting} from "../orbit/model";
import {paveLayout,type Creation} from "../personal-creator";
import {SettingBuilder} from "./builder";
import {addShoulders,addHiddenHalo,type ShoulderSurface} from "./accents";
import {halos,bezel} from "./heads";
import {paveBorders} from "./pave-borders";
import {metalComponents} from "./metal-components";

export type CreatorGeometry=Pick<Creation,"cut"|"ct"|"size"|"calibre"|"left"|"right"|"head"|"bordered">;
function resizeCatalogueMount(base:Mounting,c:CreatorGeometry):Mounting {
  if(c.size===54 && c.calibre===1.2) return base;
  const {links,groups}=metalComponents(base);
  const {inner,width,thickness}=paveLayout(c);
  let sourceInner=Infinity,sourceOuter=0,sourceWidth=0;
  const metal=base.metal.slice();
  for(let i=0;i<metal.length;i+=6) {
    if(metal[i+2]>0) continue;
    const r=Math.hypot(metal[i],metal[i+2]);
    sourceInner=Math.min(sourceInner,r);sourceOuter=Math.max(sourceOuter,r);sourceWidth=Math.max(sourceWidth,2*Math.abs(metal[i+1]));
  }
  const radialScale=thickness/(sourceOuter-sourceInner), widthScale=width/sourceWidth;
  const rise=inner+thickness-sourceOuter;
  // The shank is a separate CAD component. Resize its cross-section from the
  // finger bore outward. Move the basket and centre together without scaling either.
  for(let i=0;i<metal.length;i+=6) {
    if(groups.get(links[i/6])!.lo[2]>0) {metal[i+2]+=rise;continue;}
    const r=Math.hypot(metal[i],metal[i+2]), ux=metal[i]/r, uz=metal[i+2]/r;
    const target=inner+(r-sourceInner)*radialScale;
    const radial=(ux*metal[i+3]+uz*metal[i+5])/radialScale;
    const tangent=(-uz*metal[i+3]+ux*metal[i+5])*r/target;
    const nx=ux*radial-uz*tangent, ny=metal[i+4]/widthScale, nz=uz*radial+ux*tangent;
    const length=Math.hypot(nx,ny,nz);
    metal[i]=ux*target; metal[i+1]*=widthScale; metal[i+2]=uz*target;
    metal[i+3]=nx/length;metal[i+4]=ny/length;metal[i+5]=nz/length;
  }
  const diamond=base.diamond.slice();
  for(let i=2;i<diamond.length;i+=6) diamond[i]+=rise;
  return {...base,metal,diamond};
}
export function composeCreation(base:Mounting,c:CreatorGeometry,seatSource:Mounting=base):Mounting {
  const resized=resizeCatalogueMount(base,c);
  if(!c.left&&!c.right && (!c.head||c.head==="plain")) return resized;
  const layout=paveLayout(c), b=new SettingBuilder(resized,c.cut);
  const cathedral:ShoulderSurface[]=[];
  if(c.head==="hiddenhalo") addHiddenHalo(b,c.ct,seatSource===base ? resized : resizeCatalogueMount(seatSource,c));
  if(c.head==="halo"||c.head==="doublehalo") halos(b,c.head,cathedral);
  else if(c.head==="bezelring") bezel(b,false,cathedral);
  const headDiamondLength=b.diamondLength;
  if(c.left||c.right) {
    const stations={diameter:c.calibre,first:layout.start+layout.step/2,pitch:layout.step,left:c.left,right:c.right};
    const surface:ShoulderSurface=(angle,above,y)=>{
      const raised=cathedral[angle<0?1:0];
      if(raised) return raised(angle,above,y);
      return [Math.sin(angle)*(b.bandRadius+above),y,Math.cos(angle)*(b.bandRadius+above)];
    };
    addShoulders(b,undefined,stations,surface);
    if(c.bordered) paveBorders(b,stations,layout.max,surface);
  }
  return {...b.finish(),headDiamondLength};
}
