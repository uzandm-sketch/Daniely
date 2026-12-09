export const halfBandId="round-demi-tour";
export const halfBandDiameters: readonly number[]=[2,2.3,2.7,3,3.3,3.6,4,4.3,4.6,5];
export const halfBandSize="56";
export const halfBandSizes=Array.from({length:21},(_,i)=>String(45+i));
export const halfBandImage=(gold:HalfBandMetal="yellow")=>`/images/demi-tour/t56/top-36-${gold}.webp?v=ogive-1`;
export const halfBandTone={shadow:.19,fill:.50,blackPoint:.21,whitePoint:.89,midtone:.78};
export const halfBandMetals=["white","yellow","rose"] as const;
export type HalfBandMetal=typeof halfBandMetals[number];
export function halfBandMetalAllowed(gold:unknown):gold is HalfBandMetal {
 return gold==="white" || gold==="rose" || gold==="yellow";
}
export type HalfBandView="worn"|"threequarter"|"top"|"front"|"profile"|"detail"|"orbit";
export function halfBandStudio(mm:number,size:string,view:HalfBandView,gold:HalfBandMetal="white"){
 const code=Math.round(mm*10);
 if(view==="orbit"||view==="worn"||(view==="detail"&&code!==36))return undefined;
 if(size===halfBandSize){
  if(code===36||code===43) return `/images/demi-tour/t56/${view==="threequarter"?"studio":view}-${code}-${gold}.webp?v=ogive-1`;
 }

 if(gold==="white"&&view==="threequarter"&&code===43&&(size==="50"||size==="64"))return `/images/demi-tour/p-${size}-43-trois-quarts.webp?v=ogive-1`;

}
export const masterBandCalibre=3.6;
export const masterBandBore=56/(2*Math.PI);
export const masterBandWidth=2.10;
export const masterBandThickness=1.30;
// Finished shank section in mm. One stock section per stone diameter runs
// from one terminal setting around the underside to the opposite setting.
export function halfBandShank(mm:number){
 const roundStock=(value:number)=>Math.round(value*20)/20;
 const width=roundStock(masterBandWidth+.32*(mm-masterBandCalibre));
 const thickness=roundStock(masterBandThickness+.10*(mm-masterBandCalibre));
 return {width,thickness};
}
// Position of the approved 3.6 mm stone after its 0.28 mm radial adjustment.
export function halfBandStoneRadius(size:number,mm:number){
 const finger=size/(2*Math.PI);
 return finger+(11.54-.28-masterBandBore)*(mm/masterBandCalibre);
}

// Keep the catalogue stone counts and reproduce the master's relative spacing
// at the lower girdle, accounting for the angle between neighbouring tables.
export function halfBandEstimate(mm:number,size=halfBandSize){
 const finger=Number(size)/(2*Math.PI);
 const nominalRadius=finger+2.63;
 const width=2*Math.asin(mm/(2*nominalRadius));
 const nominalPitch=2*Math.asin((mm+.1)/(2*nominalRadius));
 const count=Math.round(1+(.45*2*Math.PI-width)/nominalPitch);
 const referencePitch=2*Math.asin(3.7/(2*(masterBandBore+2.63)));
 let pitch=nominalPitch,visibleWidth=width;
 if(mm!==masterBandCalibre){
  const girdle=halfBandStoneRadius(Number(size),mm)-.151*mm/6.5;
  const masterGirdle=halfBandStoneRadius(56,masterBandCalibre)-.151*masterBandCalibre/6.5;
  const masterGap=2*masterGirdle*Math.sin(referencePitch/2)-masterBandCalibre*Math.cos(referencePitch/2);
  visibleWidth=2*Math.atan(mm/(2*girdle));
  pitch=visibleWidth+2*Math.asin(masterGap*(mm/masterBandCalibre)/Math.hypot(2*girdle,mm));
 }
 const caratEach=.0061*.61*mm**3;
 return {count,pitch,referencePitch,coverage:100*(visibleWidth+(count-1)*pitch)/(2*Math.PI),caratEach,totalCt:count*caratEach};
}
export function halfBandCaratLabel(mm:number,size:string,lang:"fr"|"he"|"en"){
 const {totalCt}=halfBandEstimate(mm,size);
 const ct=totalCt.toLocaleString(lang,{minimumFractionDigits:2,maximumFractionDigits:2});
 return lang==="fr"?`≈ ${ct} ct au total`:lang==="he"?`כ־${ct} קראט בסך הכול`:`Approx. ${ct} ct total`;
}
