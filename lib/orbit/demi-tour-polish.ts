import calibration from "./demi-tour-light.json";
export {trilogyGold as bandGold, trilogyGoldPalette as bandGoldPalette} from "./trilogy-gold";

const smooth=(a:number,b:number,value:number)=>{
 const t=Math.min(1,Math.max(0,(value-a)/(b-a)));
 return t*t*(3-2*t);
};
const clampByte=(x:number)=>Math.min(255,Math.max(0,Math.round(x)));
export const polishSize=calibration.size;
const photographed=atob(calibration.probe);
// Two channels of one light probe are shared by the software and GPU paths.
// Broad, slightly softer reflections follow the curved section of the shank.
// The prong dome retains the highlight shapes measured on No. 1.
export const polishProbe=new Uint8Array(polishSize*polishSize*2);
for(let i=0;i<photographed.length;i++){
 let x=(i%polishSize+.5)*2/polishSize-1,y=1-(Math.floor(i/polishSize)+.5)*2/polishSize;
 const edge=Math.max(1,Math.hypot(x,y));x/=edge;y/=edge;
 const z=Math.sqrt(Math.max(0,1-x*x-y*y));
 const rx=2*z*x,ry=2*z*y,rz=2*z*z-1;
 const flag=1-smooth(.040,.118,Math.abs(ry+.14-.13*rx));
 const fill=Math.exp(-(((ry-.19+.09*rx)/.38)**2));
 const diffuser=Math.exp(-(((rx+.57+.08*ry)/.30)**2));
 const sideFlag=Math.exp(-(((ry+.63+.21*rx)/.16)**2));
 const studio=205+40*fill+20*diffuser-36*sideFlag-161*flag*smooth(-.42,.22,rz)+11*ry-8*rx;
 const light=photographed.charCodeAt(i);
 polishProbe[2*i]=clampByte(studio+.90*(light-studio));
 polishProbe[2*i+1]=clampByte(studio+.44*(light-studio));
}

export type BandShank=readonly [bore:number,thickness:number,width:number];

export function bandPolish(mesh:Float32Array,a:number,b:number,c:number,u:number,v:number,view:Float32Array,stock:BandShank){
 const w=1-u-v;
 const x=mesh[a]*w+mesh[b]*u+mesh[c]*v;
 const y=mesh[a+1]*w+mesh[b+1]*u+mesh[c+1]*v;
 const z=mesh[a+2]*w+mesh[b+2]*u+mesh[c+2]*v-3.3;
 let nx=mesh[a+3]*w+mesh[b+3]*u+mesh[c+3]*v;
 let ny=mesh[a+4]*w+mesh[b+4]*u+mesh[c+4]*v;
 let nz=mesh[a+5]*w+mesh[b+5]*u+mesh[c+5]*v;
 const radius=Math.hypot(x,z),rx=x/radius,rz=z/radius;
 const height=(radius-stock[0])/stock[1],side=y*2/stock[2];
 const shank=1-smooth(1,1.55,height);
 // Model the buffed roll of the metal optically, inside the existing silhouette.
 const radial=nx*rx+nz*rz;
 const tilt=shank*.42*(2*height-1)*Math.abs(ny);
 ny+=shank*.38*side*Math.abs(radial);nx+=tilt*rx;nz+=tilt*rz;
 const length=Math.hypot(nx,ny,nz)||1;
 const right=(nx*view[0]+ny*view[1]+nz*view[2])/length+.006*(x*view[0]+y*view[1]+z*view[2]);
 const up=(nx*view[3]+ny*view[4]+nz*view[5])/length+.006*(x*view[3]+y*view[4]+z*view[5]);
 const px=Math.min(polishSize-1,Math.max(0,(.5+.5*right)*polishSize-.5));
 const py=Math.min(polishSize-1,Math.max(0,(.5-.5*up)*polishSize-.5));
 const ix=Math.floor(px),iy=Math.floor(py),dx=px-ix,dy=py-iy;
 const left=2*(iy*polishSize+ix),rightPixel=ix+1<polishSize?left+2:left;
 const below=iy+1<polishSize?2*polishSize:0;
 const p=polishProbe;
 const upper=(1-dx)*p[left]+dx*p[rightPixel];
 const lower=(1-dx)*p[left+below]+dx*p[rightPixel+below];
 const upperBody=(1-dx)*p[left+1]+dx*p[rightPixel+1];
 const lowerBody=(1-dx)*p[left+below+1]+dx*p[rightPixel+below+1];
 return Math.round((1-shank)*(upper+(lower-upper)*dy)+shank*(upperBody+(lowerBody-upperBody)*dy));
}
