// Render the workshop 9434 round solitaire from its orbit mesh. Each view uses the
// metal response measured from the corresponding finished oval photographs.
import {readFile, mkdir} from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {profilePolish, mirrorLight} from "./solitaire-studio-light.mjs";
import {roundProngDiameter} from "../lib/round-solitaire.ts";
import {readMounting} from "../lib/orbit/model.ts";
import {createSoftware} from "../lib/orbit/software.ts";
import {studioPolish} from "../lib/orbit/studio-polish.ts";
import {gradeDiamondPhoto} from "../lib/diamond-photo.ts";
import {applyMartiniBackdrop,martiniTop,martiniBottom} from "../lib/martini-backdrop.ts";
import {rolledBasis, shankPose} from "./ring-photo-camera.mjs";

const metals=["yellow","white","rose"];
const grey=Uint8Array.from({length:256*3},(_,i)=>Math.floor(i/3));
const stoneDimensions=JSON.parse(await readFile("lib/solitaire-measurements.json")).round;
const room=await sharp("public/images/orbit-studio.webp").ensureAlpha().raw().toBuffer({resolveWithObject:true});
const illumination={data:room.data,width:room.info.width,height:room.info.height};
// Supersample across the polished metal/diamond contact, including the small 1 ct toes.
const size=2048;
const outputRoot="public/images/gallery/round-plain/atelier-9434-v1";
const sourceRoot="public/models";
const clamp=x=>Math.max(0,Math.min(1,x));
const imageRaw={width:size,height:size,channels:4};
const rawInput=buf=>sharp(buf,{raw:imageRaw});

async function mounting(directory,weight) {
  const data=await readFile(path.join(sourceRoot,directory,weight+".bin"));
  return readMounting(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
}

function layout(view) {
  if(view==="front")return {x:630/1254,y:607/1254,k:2*188/(6.5*1254),b:rolledBasis(0,Math.PI/2,0,false)};
  const pose=shankPose("round",view,"round-plain");
  // Use an actual side view on the round solitaire's orbit. The near and far
  // supports then register with the visible ends of the circular gallery.
  if(view==="profile")pose.b=rolledBasis(.36,.10,0,false);
  return pose;
}

function roundedTerminalPolish(model,weight){
  let apex=-Infinity;
  for(let i=2;i<model.metal.length;i+=6)apex=Math.max(apex,model.metal[i]);
  const diameter=roundProngDiameter(stoneDimensions[String(weight/100)].widthMm);
  return (mesh,a,b,c,u,v,view)=>{
    const source=studioPolish(mesh,a,b,c,u,v,view),t=1-u-v;
    const height=mesh[a+2]*t+mesh[b+2]*u+mesh[c+2]*v;
    const fade=clamp((height-apex+.77*diameter)/(.34*diameter));
    if(!fade)return source;
    const nx=mesh[a+3]*t+mesh[b+3]*u+mesh[c+3]*v;
    const ny=mesh[a+4]*t+mesh[b+4]*u+mesh[c+4]*v;
    const nz=mesh[a+5]*t+mesh[b+5]*u+mesh[c+5]*v;
    const n=Math.hypot(nx,ny,nz)||1;
    const right=(nx*view[0]+ny*view[1]+nz*view[2])/n;
    const down=-(nx*view[3]+ny*view[4]+nz*view[5])/n;
    const finish=buttonLight(right,down);
    return Math.round(source+.91*fade*fade*(3-2*fade)*(finish-source));
  };
}

function capture(model,pose,view,clawWeight,metalLight) {
  let rgba;
  const frame={
    canvas:{width:size,height:size},
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:image=>{rgba=image.data;},
  };
  // The side camera uses the panoramic room of the live orbit, including the
  // reflections on the broad gallery wall. The oblique still uses the same
  // long softboxes as the approved oval three-quarter photograph.
  const lighting=metalLight??(view==="profile"?profilePolish:clawWeight?roundedTerminalPolish(model,clawWeight):studioPolish);
  const engine=createSoftware(frame,illumination,grey,undefined,lighting);
  engine.setModel(model);
  engine.draw(pose.b,0,false,{
    scale:pose.k*34,
    x:pose.x-.5+3.3*pose.k*pose.b[2],
    y:pose.y-.5-3.3*pose.k*pose.b[5]
  });
  const stone=engine.stoneMask(),depth=engine.surfaceDepth();
  const tags=new Uint8ClampedArray(rgba.length);
  for(let p=0,i=0;p<stone.length;p++,i+=4){
    tags[i]=rgba[i+3]-stone[p];
    tags[i+1]=stone[p];
  }
  if(view==="threequarter")gradeDiamondPhoto({width:size,height:size,data:rgba},tags,1);
  return {rgba,stone,depth,tags};
}

function platePath(view,metal,weight) {
  if(view==="profile")return `public/images/solitaire-studio/round-plain/${weight}/${metal}-profile.webp`;
  if(view==="threequarter")return `public/images/gallery/round-plain/pear-angle-v1/${weight}/${metal}-threequarter.webp`;
  if(metal==="rose" || (metal==="yellow"&&weight!==100))
    return `public/images/gallery/round-plain/face-calibree-v1/${weight}/${metal}-front.webp`;
  return `public/images/9434/${weight}/studio/${metal}-front.webp`;
}

function ovalReference(view,metal,weight) {
  if(view==="front"){
    if(weight===100 && metal==="yellow")return "public/images/catalogue-front-v1/oval-plain.webp";
    return `public/images/gallery/oval-plain/face-calibree-v1/${weight}/${metal}-front.webp`;
  }
  // pack-ring-photos grades these two oval views for the catalogue during the
  // site build. Their final white-gold highlights differ from the raw masters.
  return path.join(process.env.OVAL_STUDIO_BUILD??"dist/client",
    "images/solitaire-studio/oval-plain",String(weight),metal+"-"+view+".webp");
}

const brightness=(image,i)=>Math.round(.2126*image[i]+.7152*image[i+1]+.0722*image[i+2]);
const percentiles=[0,.004,.015,.04,.10,.18,.30,.42,.55,.68,.78,.87,.94,.98,.995,1];

// Camera readings from the approved round setting, at the percentiles above.
// Lock the studio exposure while dressing the tips so a change of silhouette
// cannot recolour the shank or gallery through their shared material curve.
const exposures={
  front:{
    100:[0,1,2,33,159,179,195,205,210,214,230,246,251,253,253,254],
    150:[0,1,2,80,160,178,194,205,209,214,229,246,251,253,253,254],
    200:[0,1,3,104,161,177,193,204,209,214,227,246,251,253,253,254],
    300:[0,2,9,133,161,175,189,203,208,214,223,244,251,253,253,254],
    400:[0,4,54,139,160,173,186,200,207,213,218,242,250,252,253,254],
  },
  profile:{
    100:[69,88,90,97,110,128,147,155,169,183,195,204,223,243,248,250],
    150:[70,88,90,97,109,126,146,155,169,183,195,204,225,243,248,250],
    200:[70,88,90,97,109,126,146,155,169,183,194,204,224,243,248,250],
    300:[70,88,90,97,109,126,145,155,169,183,194,204,224,243,248,250],
    400:[69,88,90,97,108,125,145,155,169,182,194,204,225,243,248,250],
  },
  threequarter:{
    100:[75,77,81,95,128,165,183,193,200,205,211,218,222,226,230,250],
    150:[75,77,81,93,126,162,182,192,199,205,211,217,222,226,231,250],
    200:[75,77,81,93,126,163,182,192,199,205,210,217,222,226,235,250],
    300:[75,77,81,93,126,162,181,192,198,204,210,217,222,226,241,250],
    400:[75,77,81,93,126,161,180,191,198,204,209,216,222,227,244,250],
  },
};

// Read the registered alloy variants together. Differences between yellow,
// white and rose isolate the oval's finished metal from its diamond and paper.
async function ovalFinishes(view,weight) {
  const n=640;
  const photos=await Promise.all(metals.map(async metal=>{
    const {data,info}=await sharp(ovalReference(view,metal,weight)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    // Match the finished image as displayed: the Martini conversion can alter
    // highlights in polished white gold that are as neutral as the paper.
    applyMartiniBackdrop(new Uint8ClampedArray(data.buffer,data.byteOffset,data.byteLength),info.width,info.height);
    return sharp(data,{raw:info}).resize(n,n).removeAlpha().raw().toBuffer();
  }));
  const material=new Uint8Array(n*n);
  for(let p=0,i=0;p<material.length;p++,i+=3){
    let difference=0;
    for(let c=0;c<3;c++)difference=Math.max(difference,Math.abs(photos[0][i+c]-photos[1][i+c]),
      Math.abs(photos[0][i+c]-photos[2][i+c]),Math.abs(photos[1][i+c]-photos[2][i+c]));
    material[p]=difference>15?255:0;
  }
  const mask=await sharp(material,{raw:{width:n,height:n,channels:1}}).blur(1.5).greyscale().raw().toBuffer();
  return photos.map(photo=>{
    const counts=new Uint32Array(256), channels=new Float64Array(256*3);
    for(let p=0,i=0;p<mask.length;p++,i+=3)if(mask[p]>207){
      const l=brightness(photo,i);counts[l]++;
      for(let c=0;c<3;c++)channels[3*l+c]+=photo[i+c];
    }
    return {counts,channels};
  });
}

function metalTransfer(from,reference) {
  function quantiles(counts) {
    const sum=counts.reduce((a,b)=>a+b),out=[];
    let n=0,i=0;
    for(const fraction of percentiles){
      while(i<255 && n+counts[i]<=fraction*(sum-1)){n+=counts[i];i++;}
      out.push(i);
    }
    return out;
  }
  const to=quantiles(reference.counts);
  let index=0;
  return Uint8Array.from({length:256*3},(_,i)=>{
    const v=Math.floor(i/3),c=i%3;
    while(index<from.length-2 && v>from[index+1])index++;
    const amount=clamp((v-from[index])/Math.max(1,from[index+1]-from[index]));
    const target=to[index]+(to[index+1]-to[index])*amount;
    // Average adjacent measured colours to smooth WebP rounding only.
    let sum=0,count=0;
    for(let j=Math.max(0,Math.floor(target)-3);j<=Math.min(255,Math.ceil(target)+3);j++){
      const w=Math.exp(-.5*((j-target)/1.35)**2);
      sum+=reference.channels[3*j+c]*w;
      count+=reference.counts[j]*w;
    }
    if(count)return Math.round(sum/count);
    // A very narrow band may contain no sampled pixel (usually a highlight).
    for(let d=4;d<256;d++){
      for(const j of [Math.floor(target)-d,Math.ceil(target)+d])
        if(reference.counts[j])return Math.round(reference.channels[3*j+c]/reference.counts[j]);
    }
    throw Error("Oval photograph contains no metal");
  });
}

function colourMetal(source,mask,lut) {
  const image=new Uint8ClampedArray(source);
  for(let p=0,i=0;p<mask.length;p++,i+=4){
    if(!mask[p])continue;
    const value=brightness(source,i),opacity=mask[p]/255;
    for(let c=0;c<3;c++)image[i+c]+=opacity*(lut[3*value+c]-image[i+c]);
  }
  return image;
}

async function registeredPhoto(view,metal,weight){
  const photo=await sharp(platePath(view,metal,weight)).resize(size,size).ensureAlpha().raw().toBuffer();
  return new Uint8ClampedArray(photo);
}

function sample(image,x,y,c){
  const u=Math.min(size-1,Math.max(0,x)),v=Math.min(size-1,Math.max(0,y));
  const x0=Math.floor(u),y0=Math.floor(v),x1=Math.min(size-1,x0+1),y1=Math.min(size-1,y0+1);
  const s=u-x0,t=v-y0;
  return (1-t)*((1-s)*image[4*(y0*size+x0)+c]+s*image[4*(y0*size+x1)+c])+
          t*((1-s)*image[4*(y1*size+x0)+c]+s*image[4*(y1*size+x1)+c]);
}

function paperAt(y) {
  const t=y/(size-1);
  return martiniTop.map((s,c)=>s+(martiniBottom[c]-s)*t);
}

// Both shoulders come from the same signed 1 ct photograph at its original
// camera scale. Their closed outline was traced on that photograph, so a
// reflected fleck on the paper can never enter the gold pass at any caratage.
const shoulderPath="M77 605.5 C77 576 95 557 126 554 C177 548.5 244 550.2 323 550.2 "+
  "C418 550.2 494 549 630 549 C764 549 850 550.2 931 550.2 "+
  "C1010 550.2 1086 548.5 1128 554 C1159 557 1177 576 1177 605.5 "+
  "C1177 636 1158 653.5 1129 656.8 C1075 661.7 1014 660.8 931 660.8 "+
  "C843 660.8 738 660 630 660 C502 660 404 660.8 323 660.8 "+
  "C237 660.8 178 661.7 126 656.8 C95 653.5 77 636 77 605.5 Z";
const shoulderMatte=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1254 1254" width="${size}" height="${size}"><path fill="white" d="${shoulderPath}"/></svg>`))
  .ensureAlpha().extractChannel(3).raw().toBuffer();
const shoulderPhoto=await registeredPhoto("front","yellow",100);

// The base exposure includes the original broad diffuser. Keeping it for
// calibration preserves the oval-matched tone curve of the whole mounting.
function buttonLight(u,v){
  const r2=Math.min(1,u*u+v*v);
  const dome=Math.sqrt(1-.80*r2);
  // Base exposure of a single panel on the convex surface.
  const du=u+.20,dv=v+.34+.20*du-.30*du*du;
  const edge=Math.hypot(du/.74,dv/.32);
  const t=clamp((1.25-edge)/.68);
  const window=t*t*(3-2*t);
  const rim=9*r2*r2*r2*r2;
  return 128+64*dome+59*window-9*u-12*v-rim;
}

// A mirror finish is evaluated after calibrating the original exposure. The
// shank and its histogram therefore retain the registered studio photograph.
const ease=x=>{const t=clamp(x);return t*t*(3-2*t);};
function mirrorPalette(reference,metal){
  const points=[.008,.06,.27,.52,.78,.95],values=[];
  const total=reference.counts.reduce((a,b)=>a+b);
  for(const q of points){
    let level=0,sum=0;
    while(level<255 && (sum+reference.counts[level])<q*total)sum+=reference.counts[level++];
    const colour=[0,0,0];
    let mass=0;
    for(let j=Math.max(0,level-2);j<=Math.min(255,level+2);j++){
      const w=reference.counts[j];mass+=w;
      for(let c=0;c<3;c++)colour[c]+=reference.channels[3*j+c];
    }
    values.push(colour.map(v=>v/Math.max(mass,1)));
  }
  // The photographed studio card is almost white in each alloy at full
  // reflection, with the residual warmth of the selected metal.
  values.push(metal==="yellow"?[255,254,248]:metal==="rose"?[255,252,250]:[254,254,253]);
  const stops=[0,.16,.35,.53,.71,.84,1];
  return Uint8ClampedArray.from({length:256*3},(_,i)=>{
    const t=Math.floor(i/3)/255,c=i%3;
    let j=0;
    while(j<stops.length-2 && t>stops[j+1])j++;
    const f=(t-stops[j])/(stops[j+1]-stops[j]);
    return values[j][c]+f*(values[j+1][c]-values[j][c]);
  });
}

// Photograph the actual visible surface of the turned wire in the same camera
// and depth buffer as the diamond. Its interpolated CAD normals drive the card
// reflection on the broad heel as well as on the two shoulders of the point.
function terminalReflection(model,render,pose,weight,view){
  const b=pose.b,k=pose.k*size,diameter=roundProngDiameter(stoneDimensions[String(weight/100)].widthMm);
  let apex=-Infinity;
  for(let i=2;i<model.metal.length;i+=6)apex=Math.max(apex,model.metal[i]);
  const equator=apex-.43*diameter;
  const cutoff=equator-(view==="front"?.48:.14)*diameter;
  const indices=[];
  const z=i=>model.metal[6*i+2];
  for(let i=0;i<model.indices.length;i+=3){
    const [a,c,d]=model.indices.subarray(i,i+3);
    if(Math.max(z(a),z(c),z(d))>=cutoff)indices.push(a,c,d);
  }
  const light=(mesh,a,c,d,u,v)=>{
    const t=1-u-v,nx=t*mesh[a+3]+u*mesh[c+3]+v*mesh[d+3];
    const ny=t*mesh[a+4]+u*mesh[c+4]+v*mesh[d+4];
    const nz=t*mesh[a+5]+u*mesh[c+5]+v*mesh[d+5];
    const n=Math.hypot(nx,ny,nz)||1;
    const right=(nx*b[0]+ny*b[1]+nz*b[2])/n;
    const down=-(nx*b[3]+ny*b[4]+nz*b[5])/n;
    const towards=(nx*b[6]+ny*b[7]+nz*b[8])/n;
    return Math.round(255*mirrorLight(right,down,Math.max(0,towards)));
  };
  const tips=capture({...model,indices:Uint16Array.from(indices),diamond:new Float32Array()},pose,"metal",undefined,light);
  const field=new Uint8Array(size*size),coverage=new Uint8Array(field.length);
  for(let p=0,i=0;p<field.length;p++,i+=4){
    if(!tips.rgba[i+3]||!render.tags[i]||Math.abs(render.depth[p]-tips.depth[p])>.0001)continue;
    const sx=(p%size+.5-pose.x*size)/k,sy=(pose.y*size-(Math.floor(p/size)+.5))/k;
    const depth=render.depth[p]+3.3*b[8];
    const height=sx*b[2]+sy*b[5]+depth*b[8];
    if(height<cutoff)continue;
    field[p]=tips.rgba[i];
    coverage[p]=view==="front"?255:Math.round(255*ease((height-cutoff)/(.18*diameter)));
  }
  return {field,coverage};
}

function polishTerminals(photo,field,coverage,palette,front){
  for(let p=0,i=0;p<field.length;p++,i+=4){
    if(!coverage[p])continue;
    const fade=front?1:coverage[p]/255,k=3*field[p];
    for(let c=0;c<3;c++)photo[i+c]+=fade*(palette[k+c]-photo[i+c]);
  }
}

async function front(photo,weight,pose,goldMask,capMask){
  const out=new Uint8ClampedArray(photo.length);
  const d=roundProngDiameter(stoneDimensions[String(weight/100)].widthMm)*pose.k*size;
  const shadow=await sharp(capMask,{raw:{width:size,height:size,channels:1}})
    .blur(.042*d).greyscale().raw().toBuffer();
  const width=stoneDimensions[String(weight/100)].widthMm,r=pose.k*size*width/2;
  const cx=pose.x*size,cy=pose.y*size;
  for(let y=0;y<size;y++){
    const paper=paperAt(y);
    for(let x=0;x<size;x++){
      const px=x+.5,py=y+.5,dx=(px-cx)/r,dy=(py-cy)/r;
      const p=y*size+x,i=4*p;
      out[i+3]=255;
      const gemY=dy/1.013,shape=Math.hypot(dx,gemY);
      const disk=clamp((1-shape)*r+.5);
      const shoulder=shoulderMatte[p]/255;
      // The calibrated source contains its old tips. Only the original
      // photographed contact patches on the girdle need a clear neighbouring
      // brilliant facet from the same exposure and its eightfold cut.
      const distance=Math.hypot(Math.abs(dx)-.775,Math.abs(dy)-.752);
      const oldToe=disk?clamp((.317-distance)/.058):0;
      const turn=Math.sign(dx*dy)*Math.PI/4;
      const u=cx+r*(Math.cos(turn)*dx-Math.sin(turn)*gemY)-.5;
      const v=cy+r*1.013*(Math.sin(turn)*dx+Math.cos(turn)*gemY)-.5;
      // Reconstruct the tabletop from clean paper and the real scale of the
      // mounted stone; no photographed metal or dirt is sampled for its shadow.
      const xx=(px-cx)/size,yy=(py-cy)/size;
      const bodyShadow=10*Math.exp(-((xx/.34)**4)-(((yy-.067)/.029)**2));
      const headShadow=26*Math.exp(-((dx/1.05)**4)-(((dy-1.025)/.115)**2))
        +9*Math.exp(-((dx/1.16)**4)-(((dy-1.045)/.29)**2));
      for(let c=0;c<3;c++){
        const floor=paper[c]-bodyShadow-headShadow;
        const band=floor+(shoulderPhoto[i+c]-floor)*shoulder;
        const facet=oldToe?photo[i+c]+(sample(photo,u,v,c)-photo[i+c])*oldToe:photo[i+c];
        out[i+c]=band+(facet-band)*disk;
      }
      goldMask[p]=255*shoulder*(1-disk);
      // Contact shade follows the actual CAD silhouette where the turned tip
      // touches the crown. Keep the outer photography and the band intact.
      if(disk && shadow[p] && !capMask[p]){
        const occlusion=.25*disk*shadow[p]/255;
        for(let c=0;c<3;c++)out[i+c]*=1-occlusion;
      }
    }
  }
  return out;
}

async function exportWornTips(mask,metalImage,weight,metal) {
  if(!process.env.ROUND_WORN_PLATES)return;
  const out=Buffer.alloc(metalImage.length);
  for(let p=0,i=0;p<mask.length;p++,i+=4){
    if(!mask[p])continue;
    out[i]=metalImage[i];out[i+1]=metalImage[i+1];out[i+2]=metalImage[i+2];out[i+3]=mask[p];
  }
  const folder=path.join(process.env.ROUND_WORN_PLATES,String(weight));
  await mkdir(folder,{recursive:true});
  await rawInput(out).resize(1408,1408).png().toFile(path.join(folder,metal+".png"));
}

// The workshop seat can place the same diamond at a different height. Move its
// photographed facets with it. The old depth buffer prevents the donor's rail
// or claw edges from being sampled into a part of the pavilion now visible.
function diamondRegistration(source,workshop,pose) {
  const from=source.diamond,to=workshop.diamond;
  if(from.length!==to.length)throw Error("Incompatible diamond facet layout on 9434");
  const dz=from[2]-to[2];
  for(let i=0;i<from.length;i+=6){
    if(Math.abs(from[i]-to[i])>.004||Math.abs(from[i+1]-to[i+1])>.004||Math.abs(from[i+2]-to[i+2]-dz)>.004)
      throw Error("9434 diamond shape differs from its photographic plate");
  }
  return {x:dz*pose.b[2]*pose.k*size,y:-dz*pose.b[5]*pose.k*size,depth:dz*pose.b[8]};
}

function renderStudio(photo,old,revised,metalImage,view,weight,donor){
  const out=new Uint8ClampedArray(photo.length);
  const donorMargins=[2,5,9];
  for(let y=0,p=0;y<size;y++){
    const paper=paperAt(y),dy=y/size;
    for(let x=0;x<size;x++,p++){
      const i=4*p;out[i+3]=255;
      if(!revised.rgba[i+3]){
        const dx=x/size;
        let shadow;
        if(view==="profile"){
          const near=Math.exp(-(((dx-.51)/.12)**2)-(((dy-.946)/.0045)**2));
          const far=Math.exp(-(((dx-.54)/.17)**2)-(((dy-.949)/.009)**2));
          shadow=near*21+far*10;
        }else{
          // The band and the lowest prong touch the tabletop at two locations.
          const factor=stoneDimensions[String(weight/100)].widthMm/10.2;
          const ring=Math.exp(-(((dx-.28)/.23)**2)-(((dy-.475)/.024)**2));
          const head=Math.exp(-(((dx-.73)/(.15*factor))**2)-(((dy-(.635+.19*factor))/.022)**2));
          shadow=ring*9+head*16;
        }
        for(let c=0;c<3;c++)out[i+c]=paper[c]-shadow;
        continue;
      }
      let carry=0,sourceX=x,sourceY=y;
      if(revised.stone[p] && donor){
        sourceX=x+donor.x;sourceY=y+donor.y;
        const sx=Math.round(sourceX),sy=Math.round(sourceY),source=sy*size+sx;
        if(sx>1 && sx<size-2 && sy>1 && sy<size-2 &&
            old.stone[source] && Math.abs(old.depth[source]-revised.depth[p]-donor.depth)<.15){
          // The previous gallery and claws can cover the edge of a source
          // facet. Fade the photographic transfer inside that boundary so its
          // anti-aliased old gold rim never gets printed on the new diamond.
          for(const offset of donorMargins){
            if(!old.stone[source-offset] || !old.stone[source+offset] ||
              !old.stone[source-offset*size] || !old.stone[source+offset*size])break;
            carry+=.97/donorMargins.length;
          }
        }
      }
      for(let c=0;c<3;c++){
        const donorColour=carry?sample(photo,sourceX,sourceY,c):metalImage[i+c];
        out[i+c]=metalImage[i+c]+carry*(donorColour-metalImage[i+c]);
      }
    }
  }
  return out;
}

for(const weight of process.argv[2]?[Number(process.argv[2])]:[400,100,150,200,300]){
  const original=await mounting("solitaires-v1/round",weight);
  const revised=await mounting("round-solitaire-9434",weight);
  const folder=path.join(outputRoot,String(weight));
  await mkdir(folder,{recursive:true});
  for(const view of process.argv[3]?[process.argv[3]]:["front","profile","threequarter"]){
    const pose=layout(view);
    const newView=capture(revised,pose,view,weight);
    const oldView=view==="threequarter"?capture(original,pose,view):undefined;
    const donor=oldView?diamondRegistration(original,revised,pose):undefined;
    const oval=await ovalFinishes(view,weight);
    const base=await registeredPhoto(view,"yellow",weight);
    const mask=new Uint8Array(size*size);
    let source;
    const reflected=terminalReflection(revised,newView,pose,weight,view);
    if(view==="front"){
      source=await front(base,weight,pose,mask,reflected.coverage);
    }else{
      for(let p=0,i=0;p<mask.length;p++,i+=4)mask[p]=newView.tags[i];
      source=renderStudio(base,oldView,newView,newView.rgba,view,weight,donor);
    }
    for(const [index,metal] of metals.entries()){
      const lut=metalTransfer(exposures[view][weight],oval[index]);
      const result=colourMetal(source,mask,lut);
      polishTerminals(result,reflected.field,reflected.coverage,mirrorPalette(oval[index],metal),view==="front");
      if(view==="front")await exportWornTips(reflected.coverage,result,weight,metal);
      const delivered=view==="front"?1254:view==="profile"?960:1000;
      await rawInput(result).resize(delivered,delivered).removeAlpha()
        .webp({quality:87,effort:5,smartSubsample:true}).toFile(path.join(folder,metal+"-"+view+".webp"));
    }
  }
  console.log("Round solitaire",weight,"studio plates complete");
}
