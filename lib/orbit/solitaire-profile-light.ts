import bezelYellow from "./bezel-yellow-front.json";
import atlas from "./solitaire-profile-light.json";

// Each finish has 65 radial profiles from the round solitaire shank (including
// the wraparound row) and two softer cross-sections for the polished claws.
export const profileWidth=atlas.width, profileRows=atlas.rows;
export const profileColours=Uint8Array.from(atob(atlas.rgb),c=>c.charCodeAt(0));
// The yellow bezel uses the two shoulders of the round solitaire in its face-up view.
export const bezelProfileColours = profileColours.slice();
bezelProfileColours.set(Uint8Array.from(atob(bezelYellow.rgb), c => c.charCodeAt(0)));

function sample(offset:number, row:number, position:number, channel:number, colours=profileColours) {
  const x=Math.max(0,Math.min(1,.5+.5*position))*(profileWidth-1);
  const ix=Math.floor(x), iy=Math.floor(row), fx=x-ix, fy=row-iy;
  const p=offset+3*(iy*profileWidth+ix)+channel;
  const dx=ix+1<profileWidth?3:0, dy=fy?3*profileWidth:0;
  const upper=colours[p]+fx*(colours[p+dx]-colours[p]);
  const lower=colours[p+dy]+fx*(colours[p+dy+dx]-colours[p+dy]);
  return upper+fy*(lower-upper);
}
export function shadeSolitaireGold(out:Float32Array, gold:number, mesh:Float32Array,
  a:number,b:number,c:number,u:number,v:number,view:Float32Array,bezel=false) {
  const t=1-u-v;
  const x=mesh[a]*t+mesh[b]*u+mesh[c]*v;
  const y=mesh[a+1]*t+mesh[b+1]*u+mesh[c+1]*v;
  const z=mesh[a+2]*t+mesh[b+2]*u+mesh[c+2]*v-2.1;
  const nx=mesh[a+3]*t+mesh[b+3]*u+mesh[c+3]*v;
  const ny=mesh[a+4]*t+mesh[b+4]*u+mesh[c+4]*v;
  const nz=mesh[a+5]*t+mesh[b+5]*u+mesh[c+5]*v;
  const sign=nx*view[6]+ny*view[7]+nz*view[8]<0?-1:1;
  const scale=sign/(Math.hypot(nx,ny,nz)||1);
  const right=scale*(nx*view[0]+ny*view[1]+nz*view[2]);
  const down=-scale*(nx*view[3]+ny*view[4]+nz*view[5]);
  const offset=3*profileWidth*profileRows*gold;
  if(bezel){
    // The circular solitaire shank gives the azimuth of each studio reflection.
    // A bezel follows the local surface normal, including on the bail and chain.
    const row=((Math.atan2(down,right)/(2*Math.PI)+1)%1)*64;
    const position=Math.min(1,Math.max(-1,(Math.hypot(right,down)-.53)/.37));
    for(let ch=0;ch<3;ch++)out[ch]=sample(offset,row,position,ch,bezelProfileColours);
    return;
  }
  const px=x*view[0]+y*view[1]+z*view[2];
  const py=-(x*view[3]+y*view[4]+z*view[5]);
  const radius=Math.hypot(px,py)||1;
  const radial=(right*px+down*py)/radius;
  const row=(Math.atan2(py,px)/(2*Math.PI)+1)%1*64;
  const tHead=Math.max(0,Math.min(1,(-py-7.4)/2.5));
  const head=Math.max(view[8]**2,tHead*tHead*(3-2*tHead));
  const horizontal=(right*right+.015)/(right*right+down*down+.03);
  for(let ch=0;ch<3;ch++) {
    const shank=sample(offset,row,radial,ch);
    const vertical=sample(offset,66,-down,ch);
    const claw=vertical+horizontal*(sample(offset,65,right,ch)-vertical);
    out[ch]=shank+head*(claw-shank);
  }
}
