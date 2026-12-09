// Reflections across the section of the No. 1 shank and the lightness of its centre.
import sharp from "sharp";

const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
function smooth(value) {
  const t=clamp(value,0,1);
  return t*t*(3-2*t);
}
const luma=(r,g,b)=>.2126*r+.7152*g+.0722*b;
export async function loadWornFinish() {
  const reference=await Promise.all(["yellow","white","rose"].map(metal=>
    sharp("public/images/9434/100/studio/"+metal+"-worn.webp").removeAlpha().raw().toBuffer()));
  const tone=[];
  for(let y=505;y<612;y++)for(let x=449;x<564;x++) {
    if(Math.hypot(x-509,y-558)>53)continue;
    const i=3*(y*1254+x),rgb=reference[0];tone.push(luma(rgb[i],rgb[i+1],rgb[i+2]));
  }
  tone.sort((a,b)=>a-b);
  const rotation=.356,c=Math.cos(rotation),s=Math.sin(rotation);
  const strips=reference.map(()=>new Uint8Array(2*104*48*3));
  function pixel(across,along) {
    const x=Math.round(505+c*across-s*along), y=Math.round(558+s*across+c*along);
    return 3*(1254*y+x);
  }
  // The difference between the yellow and white versions isolates the metal from skin.
  for(let side=0;side<2;side++)for(let u=0;u<104;u++){
    const across=(side?1:-1)*(76+u);
    let top=40,bottom=-40;
    for(let v=-28;v<=33;v++){
      const i=pixel(across,v),yellow=reference[0],white=reference[1];
      if((yellow[i]-yellow[i+2])-(white[i]-white[i+2])<14)continue;
      top=Math.min(top,v);bottom=Math.max(bottom,v);
    }
    if(bottom<=top){top=-10;bottom=14;}
    for(let v=0;v<48;v++){
      const i=pixel(across,top+(bottom-top)*(.07+.86*v/47));
      const j=((side*104+u)*48+v)*3;
      reference.forEach((rgb,m)=>strips[m].set(rgb.subarray(i,i+3),j));
    }
  }
  return {tone,strips};
}

export function matchWornDiamond(rgba,material,alpha,centreFaces,tone) {
  const hist=new Uint32Array(256);
  let count=0;
  for(let i=0;i<material.length;i++)if(alpha[i] && material[i]>=0 && material[i]<centreFaces) {
    const k=i*4;hist[Math.round(luma(rgba[k],rgba[k+1],rgba[k+2]))]++;count++;
  }
  if(!count)return;
  const map=new Float32Array(256);
  let seen=0;
  for(let v=0;v<256;v++){
    const rank=(seen+hist[v]/2)/count;
    map[v]=tone[clamp(Math.round(rank*(tone.length-1)),0,tone.length-1)]-v;
    seen+=hist[v];
  }
  for(let i=0;i<material.length;i++)if(alpha[i] && material[i]>=0) {
    const k=i*4, level=Math.round(luma(rgba[k],rgba[k+1],rgba[k+2]));
    const change=.79*map[level];
    for(let c=0;c<3;c++)rgba[k+c]+=change;
  }
}

export function matchWornBand(img,material,alpha,bbox,width,position,strips,setBand,shank) {
  const low=new Float32Array(448).fill(Infinity),high=new Float32Array(448).fill(-Infinity);
  const [left,top,right,bottom]=bbox;
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++) {
    const index=y*width+x;
    if(shank ? !shank.outline[index] : alpha[index]<64)continue;
    const f=position(x,y),bin=Math.round(f.across)+224;
    if(bin<0||bin>=448)continue;
    low[bin]=Math.min(low[bin],f.along);high[bin]=Math.max(high[bin],f.along);
  }
  // Average neighbouring cross-sections to avoid stepping along a curved, polished edge.
  const spans=low.map((_,i)=>{
    let sum=0,n=0;
    for(let j=Math.max(0,i-3);j<=Math.min(low.length-1,i+3);j++)if(high[j]>low[j]){sum+=high[j]-low[j];n++;}
    return n?sum/n:0;
  });
  const starts=low.map((_,i)=>{
    let sum=0,n=0;
    for(let j=Math.max(0,i-3);j<=Math.min(low.length-1,i+3);j++)if(high[j]>low[j]){sum+=low[j];n++;}
    return n?sum/n:0;
  });
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++) {
    const i=y*width+x;if(!alpha[i]||material[i]!==-1|| (shank && !shank.visible[i]))continue;
    const f=position(x,y),bin=Math.round(f.across)+224;
    if(bin<0||bin>=448)continue;
    const span=spans[bin];
    if(span<1)continue;
    const side=f.across>0?1:0,across=Math.abs(f.across);
    const u=clamp(Math.round(across*179/171)-76,0,103);
    const v=clamp((f.along-starts[bin])*47/span,0,46.999);
    const weight=shank ? .93 : smooth((across-48)/33)*smooth((71-span)/27)*(setBand ? .57 : .93);
    const j=((side*104+u)*48+Math.floor(v))*3,fraction=v-Math.floor(v);
    for(let c=0;c<3;c++){
      const reflection=strips[j+c]+fraction*(strips[j+3+c]-strips[j+c]);
      img[4*i+c]+=(reflection-img[4*i+c])*weight;
    }
  }
}
