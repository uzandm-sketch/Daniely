import sharp from "sharp";
import {solitaireCrownPath} from "../lib/solitaire-crowns.ts";

// Use the signed-off No. 13 photograph as the white/graphite standard.
// Each cut keeps its own crown. On a profile the pavilion retains its optical reflections.
export const approvedPear = await sharp("scripts/assets/approved-pear-threequarter.webp")
  .ensureAlpha().raw().toBuffer({resolveWithObject:true});
const lightness = (pixels, i) => .2126*pixels[i] + .7152*pixels[i+1] + .0722*pixels[i+2];
const tones = [];
for (let i=0; i<approvedPear.data.length; i+=4) {
  if (approvedPear.data[i+3]>220) tones.push(lightness(approvedPear.data,i));
}
tones.sort((a,b)=>a-b);

function matchWhite(pixels, eachStonePixel) {
  const histogram=new Uint32Array(256);
  let count=0;
  eachStonePixel(i=>{ histogram[Math.round(lightness(pixels,i))]++; count++; });
  if(!count)return;
  const lookup=new Float32Array(256);
  let seen=0;
  for(let level=0;level<256;level++) {
    const rank=(seen+histogram[level]/2)/count;
    lookup[level]=tones[Math.round(rank*(tones.length-1))];
    seen+=histogram[level];
  }
  eachStonePixel(i=>{
    const l=lightness(pixels,i),target=lookup[Math.round(l)];
    for(let c=0;c<3;c++)pixels[i+c]=Math.max(0,Math.min(255,target+.25*(pixels[i+c]-l)));
  });
}

export function matchCentre(rgba, material, centreFaces, bounds, width) {
  matchWhite(rgba, visit=>{
    for(let y=bounds[1];y<=bounds[3];y++)for(let x=bounds[0];x<=bounds[2];x++){
      const i=y*width+x;
      if(material[i]>=0 && material[i]<centreFaces)visit(4*i);
    }
  });
}

export async function buildCollectionCrown(cut,file) {
  const portrait=solitaireCrownPath(cut);
  const input=cut==="round" ? "public/images/ring-crowns-v1/round.webp"
    : cut==="heart" ? "scripts/assets/collection-heart.webp"
    : portrait ? "public"+portrait : "scripts/assets/worn-crowns/"+cut+".webp";
  const {data,info}=await sharp(input).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  matchWhite(data, visit=>{
    for(let i=0;i<data.length;i+=4)if(data[i+3]>127)visit(i);
  });
  let out=sharp(data,{raw:{width:info.width,height:info.height,channels:4}});
  // Convert the upright photographic raster into the mesh XY axes.
  out=cut==="pear" ? out.flop() : out.flip();
  await out.webp({lossless:true}).toFile(file);
}

// Register the signed-off three-quarter pear to its projected CAD girdle at each weight.
// New claws and halos occlude it through the real depth buffer.
export function applyPearProof(rgba, material, centreFaces, coverage, width) {
  const [left,top,right,bottom]=coverage;
  const {data,info}=approvedPear;
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
    const i=y*width+x;
    if(material[i]<0 || material[i]>=centreFaces)continue;
    const px=Math.min(info.width-1,Math.floor((x-left+.5)*info.width/(right-left+1)));
    const py=Math.min(info.height-1,Math.floor((y-top+.5)*info.height/(bottom-top+1)));
    const j=4*(py*info.width+px),a=data[j+3]/255;
    for(let c=0;c<3;c++)rgba[4*i+c]+=a*(data[j+c]-rgba[4*i+c]);
  }
}
