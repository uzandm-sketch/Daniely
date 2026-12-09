// Run from the repository with node --import tsx scripts/render-ring-collection.mjs
// Optional positional arguments: cut (or "all"), product id, weight in hundredths.
// Use --hidden-halo-profile for the enlarged hidden-gallery profiles.
// --ring-ogive-final uses the exported ogive geometry and supplies unobstructed hand plates.
// Per-cut batches can run in parallel. --output=/absolute/path is useful for proofs.
import {mkdirSync, readFileSync, writeFileSync, existsSync} from "node:fs";
import {gzipSync} from "node:zlib";
import path from "node:path";
import {spawnSync} from "node:child_process";
import sharp from "sharp";
import {readFile} from "node:fs/promises";
import {spinIndex} from "./spin-index.ts";
import {applySolitaireOgive} from "../lib/orbit/solitaire-ogive.ts";
import {loadRoundClawFinish} from "../lib/orbit/round-claw-finish.ts";
import {loadFinishedSolitaire} from "../lib/orbit/finished-solitaire.ts";
import {expandCatalogueMesh} from "../lib/orbit/catalogue-transfer.ts";
import {photoEngraving,applyPhotoEngraving} from "./engrave-ring-plates.mjs";
import {rolledBasis,shankPose} from "./ring-photo-camera.mjs";
import {readMounting} from "../lib/orbit/model.ts";
import {roomReflection} from "../lib/orbit/room-reflection.ts";
import {studioPolish} from "../lib/orbit/studio-polish.ts";
import {shadeHalo} from "../lib/orbit/halo-finish.ts";
import {diamondOptics} from "../lib/orbit/gem-optics.ts";
import {gradeDiamondPhoto} from "../lib/diamond-photo.ts";
import {applyMetalFinish} from "../lib/material-finish.ts";
import {matchCentre, applyPearProof} from "./collection-diamonds.mjs";
import {matchMeleeColour} from "./melee-colour.mjs";
import {products, usesRingStudio, hasRoundMelee} from "../lib/catalog.ts";
import {loadWornFinish, matchWornBand, matchWornDiamond} from "./worn-finish.mjs";
import {registration,referencePlates,clawSeats,clawFinishes,placeClaws,crownHeight,tipReflectance,photographTip} from "./worn-reference.mjs";
import {mountingDirectory, solitaireCrownPath} from "../lib/solitaire-crowns.ts";
import {solitaireSpinSource,studioHandSolitaires} from "../lib/gallery.ts";
import {catalogueCrown,crownTexture} from "./ring-crown-source.mjs";
import {metalComponents} from "../lib/ring-studio/metal-components.ts";
import {composeRing} from "../lib/ring-studio/compose.ts";
import {usesWorkshopPave,usesHiddenClaws} from "../lib/workshop-pave.ts";

sharp.concurrency(1);
sharp.cache(false);
const args=process.argv.slice(2);
const options=args.filter(s=>s.startsWith("--"));
const [selectedCut="all",selectedId,selectedWeight]=args.filter(s=>!s.startsWith("--"));
const catalogue=options.includes("--catalogue");
const studioFront=options.includes("--solitaire-front");
const studioProfile=options.includes("--solitaire-profile");
const catalogueLighting=catalogue || studioFront;
const output=options.find(s=>s.startsWith("--output="))?.slice(9)??(studioFront||studioProfile?"public/images/solitaire-studio":catalogue?"public/images/catalogue-front-v1":"public/images/ring-studio-v1");
const redo=options.includes("--force");
const paveHeads=options.includes("--workshop-pave");
if (paveHeads) {
  globalThis.window={location:{origin:"http://studio.invalid"}};
  globalThis.fetch=async url=>new Response(await readFile(path.join("public",new URL(url,window.location.origin).pathname)));
}
const rotations=paveHeads?spinIndex("public"):null;
async function galleryMounts(cut,weight) {
  const url=rotations[cut+"-plain"][weight];
  const original=readMounting(await expandCatalogueMesh(await (await fetch(url)).arrayBuffer(),url));
  const old=await applySolitaireOgive(original,["round","oval","heart"].includes(cut)?"collection-"+cut:cut,weight);
  const master=await loadFinishedSolitaire(solitaireSpinSource(cut,weight/100,rotations),cut,weight);
  return {original,old,master,hiddenMaster:cut==="round"?await loadRoundClawFinish(master,weight):master};
}
const ogiveFinish=options.includes("--ring-ogive-final");
const surfaceDepth=options.includes("--surface-depth");
const collectionBatch=options.includes("--collection");
const metals=["yellow","white","rose"];
const palettes=JSON.parse(readFileSync("lib/princess-gold.json"));
const handBatch=options.includes("--studio-hand");
// Clean contact plates expose the original facet and finger underneath each claw for retouching.
const uncoveredHand=handBatch && options.includes("--uncovered-hand");
// The enlarged profile on a hidden-halo sheet resolves each shared gold grain.
const haloProfile=options.includes("--hidden-halo-profile");
const W=haloProfile?1440:studioFront?1280:(handBatch||paveHeads)?1160:880;
const D=haloProfile?1280:studioFront?1000:704;
const raw={width:W,height:W,channels:3};
const N=W*W;
const faceCount=mesh=>mesh.length/18;

const haloPhoto=await sharp("public/images/ring-crowns-v1/round.webp").ensureAlpha().raw().toBuffer({resolveWithObject:true});
const haloCrown={data:haloPhoto.data,width:haloPhoto.info.width,height:haloPhoto.info.height};
const studio=await sharp("public/images/orbit-studio.webp").ensureAlpha().raw().toBuffer({resolveWithObject:true});
const reflectedStudio=roomReflection(studio.data,studio.info.width,studio.info.height);
function light(x,y,z) {
  const w=studio.info.width,h=studio.info.height;
  const u=Math.max(0,Math.min(w-1,Math.floor((.5+Math.atan2(x,y)/(2*Math.PI))*w)));
  const v=Math.min(h-1,Math.floor(Math.acos(Math.max(-1,Math.min(1,z)))*h/Math.PI));
  return studio.data[4*(v*w+u)];
}
const paper=Buffer.alloc(N*3);
for(let y=0;y<W;y++)for(let x=0;x<W;x++) {
  const d=Math.min(.9,Math.hypot(x/W-.41,y/W-.36)),i=(y*W+x)*3;
  paper[i]=247-11*d;paper[i+1]=241-13*d;paper[i+2]=232-15*d;
}
// The face-up catalogue uses the unobstructed paper below the reference solitaire.
const cataloguePaper=Buffer.alloc(N*3);
{
  const paperSample=await sharp("public/images/9434/100/studio/yellow-front.webp")
    .extract({left:0,top:928,width:1254,height:326}).resize(W,240).removeAlpha().raw().toBuffer();
  for(let y=0;y<W;y++)for(let x=0;x<W;x++) {
    const row=y%480, sy=row<240?row:479-row;
    const from=(sy*W+x)*3, to=(y*W+x)*3;
    for(let c=0;c<3;c++) cataloguePaper[to+c]=paperSample[from+c]+2*(1-y/W);
  }
}

const plates=await referencePlates(W),claws=await clawFinishes();
// Coordinates in the full-resolution plate. The finger is about 340 pixels across at the mounting.
// The reference round subtends 143 px for its CAD diameter of 6.5 mm.
const wornFinish=await loadWornFinish();
// The approved Princess photograph uses its original hand, camera and four CAD claws.
const princessHand={...registration,x:502,y:556,roll:.41};
let princessPlate;
function fingerPosition(x,y,{roll:studioRoll,x:studioCX,y:studioCY}=registration) {
  const dx=(x+.5)*1254/W-studioCX,dy=(y+.5)*1254/W-studioCY;
  return {across:dx*Math.cos(studioRoll)+dy*Math.sin(studioRoll),along:dy*Math.cos(studioRoll)-dx*Math.sin(studioRoll)};
}
function pose(cut,angle,id) {
  if(angle==="threequarter" || angle==="profile")return shankPose(cut,angle,id);
  if(catalogueLighting || (angle==="front" && id.endsWith("-pave"))) {
    const b=rolledBasis(0,Math.PI/2+.042,0,cut==="pear");
    return {b,x:.5,y:.50+.042*b[5]*12,k:.042,catalogueFront:true};
  }
  if(angle==="front")return {b:rolledBasis(0,Math.PI/2,0,cut==="pear"),x:.5,y:.50,k:.0405};
  const integralClaws=id==="princess-plain";
  const hand=integralClaws?princessHand:registration;
  const b=rolledBasis(0,1.47,hand.roll,cut==="pear"),k=hand.pixelsPerMm/hand.size;
  return {b,x:hand.x/1254-k*b[2]*9,y:hand.y/1254+k*b[5]*9,k,studioHand:true,integralClaws,
    position:(x,y)=>fingerPosition(x,y,hand)};
}
function unpack(file) {
  const buf=readFileSync(file);
  return readMounting(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength));
}

// Large softboxes and a narrow dark flag describe the curvature of a polished shank.
function catalogueReflection(x,y,z) {
  const strip=.74*y+.16*x+.14*z;
  const flag=Math.exp(-(((strip+.16)/.14)**2));
  const edge=Math.exp(-(((strip-.63)/.26)**2));
  return 231-174*flag-57*edge+17*Math.max(0,z);
}
function project(mesh,p,lit) {
  const {x:cx,y:cy,k,b}=p,out=new Float32Array(mesh.length/6*4);
  for(let i=0,j=0;i<mesh.length;i+=6,j+=4){
    const x=mesh[i],y=mesh[i+1],z=mesh[i+2];
    out[j]=W*(cx+k*(x*b[0]+y*b[1]+z*b[2]));
    out[j+1]=W*(cy-k*(x*b[3]+y*b[4]+z*b[5]));
    out[j+2]=x*b[6]+y*b[7]+z*b[8];
    if(lit && !p.polished){const nx=mesh[i+3],ny=mesh[i+4],nz=mesh[i+5],s=2*(nx*b[6]+ny*b[7]+nz*b[8]);const rx=nx*s-b[6],ry=ny*s-b[7],rz=nz*s-b[8];
      out[j+3]=p.studioHand ? (z>p.seat-.6?tipReflectance(rx,ry,rz):.67*catalogueReflection(rx,ry,rz)+.33*light(rx,ry,rz)) : (p.catalogueFront?catalogueReflection:light)(rx,ry,rz);}
  }
  return out;
}
// Photographic claw ends replace individual central claw castings in a worn view.
// Remove the connected casting as one piece. A circular punch through its mesh
// leaves bright crescents outside the finished toe, especially on larger centres.
function replacedClaws(model,p) {
  const {links,groups}=metalComponents(model);
  const ids=new Set();
  for(let i=0;i<links.length;i++) {
    const j=6*i,group=groups.get(links[i]);
    if(group.lo[2]<0 || group.hi[2]-group.lo[2]<2 || model.metal[j+2]<p.seat+.1)continue;
    if(p.seats.some(t=>(model.metal[j]-t.x)**2+(model.metal[j+1]-t.y)**2<1.2**2))ids.add(links[i]);
  }
  return Uint8Array.from(links,id=>ids.has(id)?1:0);
}
function coverage(model,p) {
  const photographicSeats=p.seats ?? p.uncoveredSeats;
  const photographed=photographicSeats?replacedClaws(model,{...p,seats:photographicSeats}):null;
  const depth=new Float32Array(N).fill(-Infinity);
  const material=new Int32Array(N).fill(-2),exposure=new Uint8Array(N);
  for(const metal of [true,false]) {
    const points=project(metal?model.metal:model.diamond,p,metal),idx=metal?model.indices:undefined;
    const length=idx?idx.length:points.length/4;
    for(let f=0;f<length;f+=3) {
      if(metal && photographed?.[idx[f]])continue;
      const shank=model.reflectedShankIndices;
      const metalLight=shank && f>=shank[0] && f<shank[1] ? reflectedStudio : studioPolish;
      const a=4*(idx?idx[f]:f),b=4*(idx?idx[f+1]:f+1),c=4*(idx?idx[f+2]:f+2);
      const ax=points[a],ay=points[a+1],bx=points[b],by=points[b+1],cx=points[c],cy=points[c+1];
      const dx1=bx-ax,dy1=by-ay,dx2=cx-ax,dy2=cy-ay,det=dx1*dy2-dx2*dy1;
      if(Math.abs(det)<.004)continue;
      const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),right=Math.min(W-1,Math.floor(Math.max(ax,bx,cx)-.5));
      const top=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),bottom=Math.min(W-1,Math.floor(Math.max(ay,by,cy)-.5));
      const db=dy2/det,dc=-dy1/det,az=points[a+2],bz=points[b+2]-az,cz=points[c+2]-az;
      const al=points[a+3],bl=points[b+3]-al,cl=points[c+3]-al;
      for(let y=top;y<=bottom;y++) {
        let u=((left+.5-ax)*dy2-(y+.5-ay)*dx2)/det,v=(dx1*(y+.5-ay)-dy1*(left+.5-ax))/det;
        for(let x=left,i=y*W+left;x<=right;x++,i++,u+=db,v+=dc) {
          if(u<0||v<0||u+v>1)continue;
          const d=az+bz*u+cz*v;
          if(d<=depth[i])continue;
          // Keep the established clearance between a centre claw and adjacent halo beads.
          if(metal && p.haloSeats && d>p.seat-3.3) {
            const sx=((x+.5)/W-p.x)/p.k,sy=(p.y-(y+.5)/W)/p.k,view=p.b;
            const z=sx*view[2]+sy*view[5]+d*view[8];
            if(z>p.seat-1.65){
              const wx=sx*view[0]+sy*view[3]+d*view[6],wy=sx*view[1]+sy*view[4]+d*view[7];
              if(p.seats.some(t=>(wx-t.x)**2+(wy-t.y)**2<1.16**2))continue;
            }
          }
          depth[i]=d;material[i]=metal?-1:f/3;
          if(metal)exposure[i]=Math.max(0,Math.min(255,p.polished ? metalLight(model.metal,idx[f]*6,idx[f+1]*6,idx[f+2]*6,u,v,p.b) : Math.round(al+bl*u+cl*v)));
        }
      }
    }
  }
  return {material,depth,exposure};
}

// Trace the complete gold band behind the Princess so the diamond cannot alter the shoulder reflection.
function wornShank(model,p,depth) {
  const {links,groups}=metalComponents(model);
  const indices=model.indices.filter(v=>groups.get(links[v]).lo[2]<0);
  const band=coverage({...model,indices,diamond:new Float32Array()},p).depth;
  return {outline:band.map(z=>z>0?1:0),visible:band.map((z,i)=>z>0 && z===depth[i]?1:0)};
}
// Central facets are shared across settings of a given weight and camera.
function centralCache() {return {colour:new Uint32Array(N),depth:new Float32Array(N).fill(-Infinity)};}
function smoothEdge(x) {
  const t=Math.max(0,Math.min(1,x));
  return t*t*(3-2*t);
}
const setShoulders=new Set(["pave","channel","halopave","hiddenhalopave"]);
function fingerContact(x,y,worldX,worldZ,{radius,setBand,inset},pose) {
  if(worldZ<=0) return 0;
  const f=pose.position(x,y);
  const near=f.across-(-191-.07*f.along),far=177+.04*f.along-f.across;
  const visible=pose.integralClaws
    ? smoothEdge((Math.min(f.across+168+.11*f.along,171+.02*f.along-f.across)+2)/9)
    : smoothEdge(Math.min(near,far)/22);
  if(!visible) return 0;

  // The lower wall sinks into the skin on each side of the finger. On pavé and
  // channel shoulders the crowns, beads and rails remain proud of that contact.
  // Plain and split shanks retain their full section until they enter the creases.
  const edge=smoothEdge((Math.abs(worldX)/radius-.66)/.22);
  const recess=setBand ? inset : 1.78-1.43*edge;
  const pressure=smoothEdge((Math.hypot(worldX,worldZ)-(radius-recess)+.035)/.07);
  return Math.round(255*visible*pressure);
}
function shade(model,base,central,extra,cache,texture,bounds,cut,angle,p,contact,matchMelee,portrait,collection) {
  const {material,exposure,depth}=coverage(model,p);
  const rgba=new Uint8ClampedArray(N*4),labels=new Uint8ClampedArray(N*4);
  const alpha=new Uint8Array(N),tips=new Uint8Array(N),rgb=new Float32Array(3);
  const b=p.b,weight=collection ? (angle==="profile" ? .24 : .97) : portrait ? (angle==="profile" ? .45 : .97) : angle==="front" ? .97 : p.seats ? .985 : angle==="worn" ? .88 : 0;
  const centreFaces=faceCount(base.diamond);
  const centreBox=[W,W,-1,-1];
  const strideScale=1/(p.k*W);
  let minX=W,minY=W,maxX=0,maxY=0;
  for(let y=0;y<W;y++)for(let x=0,i=y*W;x<W;x++,i++) {
    const face=material[i];if(face===-2)continue;
    const u=(x+.5-W*p.x)*strideScale,v=(W*p.y-y-.5)*strideScale,d=depth[i];
    const xx=u*b[0]+v*b[3]+d*b[6],yy=u*b[1]+v*b[4]+d*b[7],zz=u*b[2]+v*b[5]+d*b[8];
    let opacity=255;
    if(angle==="worn"){
      opacity=fingerContact(x,y,xx,zz,contact,p);
      if(p.referenceBand && face===-1 && zz<p.seat-.95)continue;
      if(!opacity)continue;
    }
    const k=i*4;
    alpha[i]=opacity;rgba[k+3]=255;
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
    if(face===-1){labels[k]=255;if(p.studioHand && zz>p.seat-.60)tips[i]=1;continue;}
    labels[k+1]=255;
    if(collection && face<centreFaces){
      centreBox[0]=Math.min(centreBox[0],x); centreBox[2]=Math.max(centreBox[2],x);
      centreBox[1]=Math.min(centreBox[1],y); centreBox[3]=Math.max(centreBox[3],y);
    }
    let col;
    if(face<centreFaces && Math.abs(d-cache.depth[i])<.00001){col=cache.colour[i];}
    else{
      if(face<centreFaces)central(xx,yy,zz,face,b,rgb);
      else if(collection && matchMelee)rgb.fill(185);
      else extra(xx,yy,zz,face-centreFaces,b,rgb);
      if(face<centreFaces && weight>0 && (!(portrait || collection) || base.diamond[18*face+5]>.04)){
        const sign=cut==="pear"?-1:1;
        const tx=Math.max(0,Math.min(.999999,(sign*xx-bounds[0])/(bounds[1]-bounds[0])));
        const ty=Math.max(0,Math.min(.999999,(bounds[3]-sign*yy)/(bounds[3]-bounds[2])));
        // Collection textures use the same CAD coordinate system as the 360° viewer.
        const cu=collection && cut==="pear" ? 1-tx : tx;
        const cv=collection && cut!=="pear" ? 1-ty : ty;
        const j=4*(Math.min(texture.info.height-1,Math.floor(cv*texture.info.height))*texture.info.width+Math.min(texture.info.width-1,Math.floor(cu*texture.info.width))),a=weight*texture.data[j+3]/255;
        for(let c=0;c<3;c++)rgb[c]+=a*(texture.data[j+c]-rgb[c]);
      }
      col=(Math.round(rgb[0])<<16)|(Math.round(rgb[1])<<8)|Math.round(rgb[2]);
      if(face<centreFaces){cache.depth[i]=d;cache.colour[i]=col;}
    }
    rgba[k]=col>>16;rgba[k+1]=(col>>8)&255;rgba[k+2]=col&255;
  }
  const margin=p.galleryDetail ? Math.min(centreBox[0],minY,W-1-centreBox[2],W-1-centreBox[3]) : Math.min(minX,minY,W-1-maxX,W-1-maxY);
  if(margin<W*.018)throw Error("Studio crop: "+[cut,angle,minX,minY,maxX,maxY]);
  if(collection) {
    matchCentre(rgba,material,centreFaces,centreBox,W);
    if(cut==="pear" && angle==="threequarter")applyPearProof(rgba,material,centreFaces,centreBox,W);
  } else if (!portrait) gradeDiamondPhoto({width:W,height:W,data:rgba},labels,1);
  if(model.haloFaces) {
    for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
      const i=y*W+x, face=material[i], seat=model.haloFaces[face];
      if(!seat || !alpha[i])continue;
      const u=(x+.5-W*p.x)*strideScale, v=(W*p.y-y-.5)*strideScale, d=depth[i];
      shadeHalo(rgba,i*4,seat,u*b[0]+v*b[3]+d*b[6],u*b[1]+v*b[4]+d*b[7],model.diamond,face,b,haloCrown);
    }
  }
  if(matchMelee && (collection || angle==="front" || p.studioHand)) {
    matchMeleeColour({rgba, material, depth, model, centreFaces, camera:p, width:W, crown:haloCrown, catalogue, calibrated:collection});
  } else if(catalogue && !portrait) {
    // Melee is viewed at only a few pixels on a phone. Give the broad centre facets
    // stronger separation and let the surround catch the white studio panel.
    for(let i=0;i<N;i++) {
      if(material[i]<0)continue;
      const k=i*4, centre=material[i]<centreFaces;
      const l=.213*rgba[k]+.715*rgba[k+1]+.072*rgba[k+2];
      const delta=centre?(l-177)*.31+3:(l-160)*.11+10;
      rgba[k]+=delta;rgba[k+1]+=delta;rgba[k+2]+=delta;
    }
  }
  if(!collection && !portrait && (p.studioHand || studioFront))matchWornDiamond(rgba,material,alpha,centreFaces,wornFinish.tone);
  return {pose:p,rgba,alpha,labels,tips,shank:p.integralClaws?wornShank(model,p,depth):undefined,referenceBand:p.referenceBand,material,exposure,depth,studioHand:p.studioHand,bbox:[minX,minY,maxX,maxY]};
}

function supportPlane(model,side) {
  // The outer edge of the band and the forward edge of its head both touch the studio.
  const back=[],front=[];
  for(const mesh of [model.metal,model.diamond])for(let i=0;i<mesh.length;i+=6){
    const z=mesh[i+2];
    if(z<0)back.push(side*mesh[i+1],z);
    else if(z>8)front.push(side*mesh[i+1],z);
  }
  function low(points,slope){
    let least=Infinity;
    for(let i=0;i<points.length;i+=2)least=Math.min(least,points[i]+points[i+1]*slope);
    return least;
  }
  let l=-.2,h=.6;
  for(let i=0;i<17;i++) {
    const t=(l+h)*.5;
    if(low(back,t)<low(front,t))h=t;else l=t;
  }
  const slope=(l+h)*.5;
  return {slope,height:Math.min(low(front,slope),low(back,slope))};
}
const H=220;
async function shadowFor(r,p,angle,model) {
  if(p.studioHand) {
    const mask=Buffer.from(r.alpha);
    const close=await sharp(mask,{raw:{width:W,height:W,channels:1}}).blur(W*.0035).greyscale().raw().toBuffer();
    const soft=await sharp(mask,{raw:{width:W,height:W,channels:1}}).blur(W*.010).greyscale().raw().toBuffer();
    const shade=Buffer.alloc(N);
    for(let y=r.bbox[1]-20;y<=r.bbox[3]+35;y++)for(let x=r.bbox[0]-20;x<=r.bbox[2]+25;x++) {
      const i=y*W+x;
      shade[i]=.27*close[i-3*W-1]+.38*soft[i-7*W-3];
    }
    return shade;
  }
  const source=new Uint8Array(H*H),b=p.b,step=3,s=1/(W*p.k);
  const three=angle==="threequarter",profile=angle==="profile",worn=angle==="worn";
  const low=r.bbox[3]/W;
  if(p.catalogueFront) {
    // The lower half of the shank casts an oval on the paper. The basket
    // sits closest to the surface directly under the central stone.
    const span=(r.bbox[2]-r.bbox[0])/(2*W), lift=low-.50;
    const shade=Buffer.alloc(N);
    for(let y=0;y<W;y++)for(let x=0;x<W;x++) {
      const xx=(x/W-.5)/span, yy=y/W;
      const arc=Math.sqrt(Math.max(0,1-xx*xx)), ends=Math.max(0,Math.abs(xx)-1);
      const near=Math.exp(-(((yy-(.514+lift*.82*arc))/.027)**2)-(ends/.07)**2);
      const far=Math.exp(-(((yy-(.514-lift*.16*arc))/.018)**2)-(ends/.055)**2);
      const foot=Math.exp(-((xx/.29)**2)-(((yy-low+.002)/.017)**2));
      shade[y*W+x]=Math.round(255*(.14*near+.045*far+.19*foot));
    }
    return shade;
  }
  const support=three?supportPlane(model,Math.sign(b[7])):null;
  for(let y=r.bbox[1];y<=r.bbox[3];y+=step)for(let x=r.bbox[0];x<=r.bbox[2];x+=step){
    const i=y*W+x;if(!r.alpha[i])continue;
    let xx=(x+.5)/W,yy=(y+.5)/W,dim=.25;
    if(three){
      const u=(x+.5-W*p.x)*s,v=(W*p.y-y-.5)*s,d=r.depth[i];
      const sy=u*b[1]+v*b[4]+d*b[7],z=u*b[2]+v*b[5]+d*b[8];
      const h=Math.max(0,(sy*Math.sign(b[7])+support.slope*z-support.height)/(1+.16*support.slope));
      const dy=-Math.sign(b[7])*h,dx=.2*h,dz=-.14*h;
      xx+=p.k*(dx*b[0]+dy*b[1]+dz*b[2]);yy-=p.k*(dx*b[3]+dy*b[4]+dz*b[5]);
      dim=.024+.23*Math.exp(-h/1.3);
    }else if(profile){
      const dz=low-yy;xx+=.086*dz;yy=low+.014*dz;dim=.36*Math.exp(-dz*8)+.015;
    }else if(worn){xx+=.001;yy+=.004;dim=.36*(r.alpha[i]/255);}
    else {xx+=.006;yy+=.020;dim=.19;}
    const j=Math.floor(yy*H)*H+Math.floor(xx*H);
    if(j>=0&&j<source.length)source[j]=Math.max(source[j],Math.round(dim*255));
  }
  return sharp(source,{raw:{width:H,height:H,channels:1}}).resize(W,W).blur(worn?2.8:three?4.4:profile?5.5:8).greyscale().raw().toBuffer();
}
async function save(r,shadow,angle,dir,id) {
  if(surfaceDepth) {
    // Preserve photographed crowns, claws and gallery details when replacing
    // a shoulder: the two registered depth plates identify changed surfaces.
    const depth=Uint16Array.from(r.depth,value=>Number.isFinite(value)?Math.round((value+28)*1000):0);
    writeFileSync(path.join(dir,(catalogue?id:angle)+".depth.gz"),gzipSync(Buffer.from(depth.buffer),{level:1}));
    if(angle==="worn") writeFileSync(path.join(dir,"worn.contact.gz"),gzipSync(Buffer.from(r.alpha),{level:1}));
  }
  for(const [mi,metal] of metals.entries()) {
    if(catalogue && metal!=="yellow")continue;
    const img=new Uint8ClampedArray(r.rgba),palette=palettes[metal];
    if(r.pose.integralClaws && !princessPlate)princessPlate=await sharp("scripts/assets/round-studio-hand.webp").resize(W,W).removeAlpha().raw().toBuffer();
    const plate=r.pose.integralClaws?princessPlate:r.studioHand?plates[mi][r.referenceBand?"plain":"clear"]:r.pose.catalogueFront?cataloguePaper:paper;
    for(let i=0,k=0;i<N;i++,k+=4)if(r.labels[k]) {
      const col=palette[r.exposure[i]];
      img[k]=col[0];img[k+1]=col[1];img[k+2]=col[2];
    }
    applyMetalFinish(img,r.labels,mi);
    if (r.engraving) applyPhotoEngraving(img,r.labels,r.engraving);
    if(r.studioHand) {
      for(let y=r.bbox[1];y<=r.bbox[3];y++)for(let x=r.bbox[0];x<=r.bbox[2];x++) {
        const k=4*(y*W+x);
        if(!r.labels[k])continue;
        if(r.tips[y*W+x]){photographTip(r.exposure[y*W+x],mi,img,k);continue;}
        const f=r.pose.position(x,y),edge=smoothEdge((Math.abs(f.across)/182-.52)/.48);
        const shade=.08+.35*edge;
        // A warm skin reflection darkens the polished shoulders as they roll into the creases.
        for(let c=0;c<3;c++)img[k+c]+=( [116,75,48][c]-img[k+c])*shade;
      }
    }
    if(r.studioHand && !r.referenceBand && !usesWorkshopPave(id))matchWornBand(img,r.material,r.alpha,r.bbox,W,r.pose.position,wornFinish.strips[mi],setShoulders.has(id.split("-")[1]),r.shank);
    if(r.pose.catalogueFront && metal==="yellow") {
      for(let i=0;i<img.length;i+=4)if(r.labels[i]) {
        // Retain the polished yellow body colour between the white reflections.
        const warmth=Math.sin(Math.PI*img[i+1]/255);
        img[i]+=7*warmth;img[i+2]-=16*warmth;
      }
    }
    const rgb=Buffer.allocUnsafe(N*3);
    for(let i=0,j=0,k=0;i<N;i++,j+=3,k+=4){
      const a=r.alpha[i]/255,b=1-a,d=shadow[i]/255;
      for(let c=0;c<3;c++){
        const base=plate[j+c];
        rgb[j+c]=Math.round(img[k+c]*a+(base+([63,45,34][c]-base)*d)*b);
      }
    }
    if(r.pose.seats && !uncoveredHand && !ogiveFinish)placeClaws(rgb,W,r.pose,claws[mi]);
    const size=r.pose.integralClaws?864:r.studioHand?1000:D;
    await sharp(rgb,{raw}).resize(size,size).webp({quality:r.pose.integralClaws?89:r.studioHand?83:86,effort:3,smartSubsample:true})
      .toFile(path.join(dir,catalogue?id+".webp":metal+"-"+angle+".webp"));
  }
}
const photographicFronts=new Set(["round-plain","oval-plain","pear-plain","emerald-plain"]);
const eligible=haloProfile ? products.filter(p=>p.category==="hiddenhalo") : studioProfile ? products.filter(p=>p.category==="plain") : studioFront ? products.filter(p=>p.category==="plain" && (p.cut==="marquise" || solitaireCrownPath(p.cut))) : products.filter(p=>studioHandSolitaires.has(p.id)||usesRingStudio(p)||(catalogue&&p.category==="plain"&&!photographicFronts.has(p.id)));
const cuts=[...new Set(eligible.map(p=>p.cut))];
const requestedView=(haloProfile || studioProfile)?"profile":handBatch?"worn":options.find(s=>s.startsWith("--view="))?.slice(7);
const views=(catalogueLighting?["front"]:["front","profile","threequarter","worn"]).filter(v=>!requestedView||requestedView.split(",").includes(v));
if(!views.length)throw Error("Unknown studio view");
let needsMacroPass=false;
for(const cut of cuts.filter(c=>selectedCut==="all"||c===selectedCut)){
  const pieces=eligible.filter(p=>(!paveHeads||usesWorkshopPave(p.id)||usesHiddenClaws(p.id))&&p.cut===cut&&(!collectionBatch||usesRingStudio(p))&&(!selectedId||p.id===selectedId));
  if(!pieces.length)continue;
  const collectionTexture=pieces.some(usesRingStudio) ? await sharp("public/images/collection-crowns/"+cut+".webp").ensureAlpha().raw().toBuffer({resolveWithObject:true}):null;
  const portraitPath=solitaireCrownPath(cut);
  const portrait=portraitPath && pieces.some(p=>p.category==="plain")
    ? await sharp("public"+portraitPath).ensureAlpha().raw().toBuffer({resolveWithObject:true}) : null;
  const texture=studioFront
    ? await sharp("scripts/assets/worn-crowns/"+cut+".webp").ensureAlpha().raw().toBuffer({resolveWithObject:true})
    : await (catalogue?catalogueCrown:crownTexture)(cut);
  const wornTexture=views.includes("worn") && cut!=="round"
    ? await sharp("scripts/assets/worn-crowns/"+cut+".webp").ensureAlpha().raw().toBuffer({resolveWithObject:true})
    : texture;
  for(const weight of [100,150,200,300,400].filter(w=>(!catalogue||w===100)&&(!selectedWeight||Number(selectedWeight)===w))){
    const mounts=paveHeads?await galleryMounts(cut,weight):null;
    for (const [directory, batch] of Map.groupBy(pieces, piece => paveHeads?piece.id:mountingDirectory(cut, piece.id, weight/100))) {
      const base=mounts ? (batch[0].id.endsWith("-pave")?mounts.master:mounts.old) : unpack("public"+directory+"/"+weight+".bin");
      const seats=clawSeats(base);
      const sourceFolder=["round","oval","heart"].includes(cut)
        ? process.env.COLLECTION_MESH_ROOT??"work/ogive-collection" : process.env.OGIVE_MESH_ROOT??"work/ogive-models";
      const finishedBase=ogiveFinish?unpack(path.join(sourceFolder,cut,weight+".bin")):null;
      let xm=Infinity,xM=-Infinity,ym=Infinity,yM=-Infinity;
      const sign=cut==="pear"?-1:1;
      for(let i=0;i<base.diamond.length;i+=6){
        const x=base.diamond[i]*sign,y=base.diamond[i+1]*sign;
        xm=Math.min(xm,x);xM=Math.max(xM,x);ym=Math.min(ym,y);yM=Math.max(yM,y);
      }
      const bounds=[xm,xM,ym,yM],caches=new Map();
      let radius=0;
      for(let i=0;i<base.metal.length;i+=6){
        if(base.metal[i+2]<=0) radius=Math.max(radius,Math.hypot(base.metal[i],base.metal[i+2]));
      }
      for(const product of batch.filter(p=>p.ct.includes(weight/100))) {
        const dir=catalogue?output:path.join(output,product.id,String(weight));
        const handOnly=!studioFront && !studioProfile && studioHandSolitaires.has(product.id) && !usesRingStudio(product);
        if(handOnly && !catalogue && !views.includes("worn"))continue;
        if(handOnly && catalogue && photographicFronts.has(product.id))continue;
        if(catalogue&&!redo&&existsSync(path.join(dir,product.id+".webp")))continue;
        if(!redo&&views.every(v=>metals.every(m=>existsSync(path.join(dir,m+"-"+v+".webp")))))continue;
        mkdirSync(dir,{recursive:true});
        const model=product.category==="plain"?base:composeRing(base,product.id,weight/100,mounts?.original,usesHiddenClaws(product.id)?mounts?.hiddenMaster:undefined);
        const studioModel=finishedBase?composeRing(finishedBase,product.id,weight/100,base):model;
        const style=product.id.split("-")[1];
        // A cut stone bed sits below the old outer envelope. The finger contacts
        // the inner bore, so the gold between two seated stones remains visible.
        const workshop=usesWorkshopPave(product.id);
        const contact={radius,setBand:workshop || setShoulders.has(style),inset:workshop ? 1.53 : .28};
        if(style==="channel"){
          // The workshop rail is cut into the band. Locate the skin from the
          // finished palm and leave the complete rim and its grains above it.
          contact.radius=0;
          for(let i=0;i<model.metal.length;i+=6){
            const x=model.metal[i],z=model.metal[i+2];
            if(z<0 && Math.abs(x)<1) contact.radius=Math.max(contact.radius,Math.hypot(x,z));
          }
          contact.inset=.52;
        }
        const central=diamondOptics(model.diamond.subarray(0,base.diamond.length),light);
        const additional=model.diamond.subarray(base.diamond.length);
        const extra=additional.length && !(usesRingStudio(product) && hasRoundMelee(product.id))?diamondOptics(additional,light):null;
        for(const angle of views){
          if(handOnly && !catalogue && angle!=="worn")continue;
          if(product.category==="hiddenhalo" && angle==="profile" && !haloProfile) {
            needsMacroPass=true;
            continue;
          }
          const p=pose(cut,angle,product.id);
          // Resolve the polished profile per pixel, including its softened edges.
          if(workshop && angle==="profile")p.polished=true;
          if(uncoveredHand && p.integralClaws){p.uncoveredSeats=seats;p.seat=crownHeight(base.diamond);}
          if(product.category==="hiddenhalo" && angle==="profile") {
            // Frame the gallery at a constant photographic scale across centre weights.
            p.galleryDetail=true;
            p.k=.073;
            p.y=.39+p.k*crownHeight(base.diamond);
          }
          if(p.studioHand && !p.integralClaws) {
            if (!paveHeads || style==="halopave") p.seats=seats;
            p.haloSeats=["halo","doublehalo","halopave"].includes(style);
            p.seat=crownHeight(model.diamond.subarray(0,base.diamond.length));
            p.referenceBand=!workshop && (product.category==="plain"||style==="hiddenhalo");
            p.x=registration.x/1254-p.k*p.b[2]*p.seat;
            p.y=registration.y/1254+p.k*p.b[5]*p.seat;
          }
          // Allow the long 4 ct marquise and both surrounding rows the same margin at every carat.
          const portraitTexture=product.category==="plain" ? portrait : null;
          const collection=usesRingStudio(product);
          const uniquePose=portraitTexture || p.catalogueFront || p.integralClaws || (product.id==="marquise-doublehalo"&&angle==="threequarter");
          const cacheKey=uniquePose ? product.id+"/"+angle : p.galleryDetail ? "hidden-halo/profile" : (collection ? "collection/" : "solitaire/")+angle;
          if(!caches.has(cacheKey))caches.set(cacheKey,centralCache());
          const cache=caches.get(cacheKey);
          const r=shade(ogiveFinish && angle!=="worn"?studioModel:model,base,central,extra,cache,(collection ? collectionTexture : null) ?? portraitTexture ?? (p.seats?wornTexture:texture),bounds,cut,angle,p,contact,hasRoundMelee(product.id),!!portraitTexture,collection);
          if (paveHeads) r.engraving=photoEngraving(product,angle,weight/100,W,model);
          await save(r,p.galleryDetail ? new Uint8Array(N) : await shadowFor(r,p,angle,model),angle,dir,product.id);
        }
        console.log(product.id,weight);
      }
    }
  }
}
// A full collection render also delivers the macro originals at their native resolution.
if(needsMacroPass){
  const macro=spawnSync(process.execPath,[...process.execArgv,process.argv[1],...args,"--hidden-halo-profile"],{stdio:"inherit"});
  if(macro.error)throw macro.error;
  if(macro.status!==0)process.exitCode=macro.status??1;
}
