import {martiniGradient} from "./martini-backdrop";
import {halfBandStoneRadius,masterBandCalibre,type HalfBandView} from "./half-band";
import type {Framing} from "./orbit/framing";

export const demiTourAngles:Record<HalfBandView,[number,number]>={
 top:[0,1.43],profile:[.08,.10],threequarter:[.27,.862],
 front:[.64,.30],detail:[0,1.18],orbit:[.27,.72],worn:[0,1.47],
};
export const demiTourPaper="/images/demi-tour/papier-studio.webp";
export const demiTourCrown="/images/demi-tour/crowns/studio.webp";
export const demiTourWornCrown="/images/demi-tour/crowns/porte.webp";

// Preserve the original 3.6 mm camera registration relative to the diamonds.
export function demiTourCameraRadius(size:string,mm:number){
 return halfBandStoneRadius(Number(size),mm)+.28*mm/masterBandCalibre;
}

// All angles share the field width of the face photograph. Preserve the
// physical setting's scale during rotation, including at the shoulders.
export function demiTourFrame(view:HalfBandView,size:string,mm:number,pitch=demiTourAngles[view][1]):Framing{
 const radius=demiTourCameraRadius(size,mm);
 const outerRadius=radius+.48*mm/masterBandCalibre;
 const scale=view==="detail"?3.1: .87*34/(2*outerRadius);
 const y=view==="detail"?scale*radius*Math.cos(pitch)/34 : scale*(.5+.5*Math.cos(pitch))/34;
 return {scale,x:0,y};
}

// Contact and penumbra on the photographed studio paper. Dimensions are
// fractions of the square frame and refer to the projected angle.
export function demiTourShadow(view:HalfBandView,size="56",mm=3.6){
 const radius=demiTourCameraRadius(size,mm);
 const pitch=demiTourAngles[view][1],frame=demiTourFrame(view,size,mm);
 const y=Math.min(.94,.51+frame.y+frame.scale*((radius-1.35*mm/masterBandCalibre)*Math.cos(pitch)+1.25*mm/masterBandCalibre*Math.sin(pitch))/34);
 const end=view==="profile"?.24:view==="detail"?.45:.405;
 return {x:.489,y,rx:end,ry:view==="profile"?.026:.045,opacity:view==="detail"?.13:.21};
}
export function demiTourBackdrop(view:HalfBandView,size:string,mm:number){
 const {x,y,rx,ry,opacity}=demiTourShadow(view,size,mm);
 const paper=view==="orbit" ? `url("${demiTourPaper}") center/cover` : martiniGradient;
 return `radial-gradient(ellipse ${rx*100}% ${ry*100}% at ${x*100}% ${y*100}%,rgb(92 69 51 / ${opacity}),rgb(92 69 51 / ${opacity*.48}) 46%,transparent 100%),${paper}`;
}
