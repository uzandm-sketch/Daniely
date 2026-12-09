// Produce every colour and face-up carat from the same retouched photograph.
// Trace in the master's 1250 px reference grid; use the CAD width and length
// for the pear only. The shank and each photographed claw retain their gauges.
import {mkdir} from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import contours from "../public/images/stone-contours/pear-plain.json";
import {gradeDiamondPhoto} from "../lib/diamond-photo";
import {applyMetalFinish} from "../lib/material-finish";
import {overlayStone, type Contour} from "../lib/stone-overlay";
import {stoneScale} from "../lib/stone-proportions";
import measurements from "../lib/solitaire-measurements.json";
import {fitOneCaratPear} from "./pear-faceup-scale.mjs";

import {finishFaceupCrown} from "./faceup-studio-crown.mjs";
import {loadWornFinish} from "./worn-finish.mjs";

const matchedFront = process.argv.includes("--matched-front");
const source = "scripts/assets/pear-front-claws.webp";
const directory = matchedFront ? "public/images/solitaire-studio/pear-plain" : "public/images/gallery/pear-plain/studio-claws-v1";
const size = 1250;
const master = await sharp(source).resize(size,size).ensureAlpha().raw().toBuffer();
const leftClaw = "M469 795 Q473 802 479 799 C499 793 519 784 531 780 C528 789 508 813 499 830 L504 835 Q499 846 490 850 Q485 853 477 851 C464 850 454 841 454 827 Q453 810 469 795Z";
const rightClaw = "M781 795 Q777 802 771 799 C751 793 731 784 719 780 C722 789 742 813 751 830 L746 835 Q751 846 760 850 Q765 853 773 851 C786 850 796 841 796 827 Q797 810 781 795Z";
const tipGuard = "M592 353 L592 315 Q591 282 621 280 Q651 280 653 312 L656 355 L643 341 Q636 338 628 348 Q618 356 611 340 Q605 354 601 345Z";
const pear = "M625 320 C601 344 570 373 542 415 C489 492 452 594 452 663 C445 749 460 797 499 831 C531 858 576 875 625 876 C674 875 719 858 751 831 C790 797 805 749 798 663 C798 594 761 492 708 415 C680 373 649 344 625 320Z";
const band = "M626 543 C451 550 205 550 124 560 Q76 563 75 608 Q71 654 112 663 C190 678 441 685 625 689 C809 685 1060 678 1138 663 Q1179 654 1175 608 Q1174 563 1126 560 C1045 550 799 550 626 543Z";
const asPath = (d: string, fill = "white") => `<path d="${d}" fill="${fill}"/>`;
const claws = [leftClaw,rightClaw,tipGuard].map(d=>asPath(d)).join("");
async function mask(markup: string, blur: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%" fill="black"/>${markup}</svg>`;
  return sharp(Buffer.from(svg)).removeAlpha().greyscale().blur(blur).raw().toBuffer();
}
const [metal, crown, head, shadow] = await Promise.all([
  mask(asPath(band)+asPath(pear,"black")+claws, .85),
  mask(asPath(pear)+[leftClaw,rightClaw,tipGuard].map(d=>asPath(d,"black")).join(""), .8),
  mask(asPath(pear)+claws, .65),
  mask('<ellipse cx="627" cy="860" rx="205" ry="33" fill="white"/>', 15),
]);
const silhouette = new Uint8ClampedArray(head);
const maskImage = new Uint8ClampedArray(master.length);
for (let i=0;i<head.length;i++) {
  maskImage.fill(head[i],4*i,4*i+3);
  maskImage[4*i+3]=255;
}
const metalRGBA = new Uint8ClampedArray(master.length);
const crownRGBA = new Uint8ClampedArray(master.length);
for (let i=0; i<metal.length; i++) {
  metalRGBA[4*i] = metal[i];
  crownRGBA[4*i] = crown[i];
  // Include the contact shadow when moving the stone. Outside the lower head,
  // only the diamond, its rim and the original claws travel with it.
  head[i] = Math.max(head[i],shadow[i]);
}
const pose: Contour = {
  polygon: [[.31,.18],[.69,.18],[.69,.76],[.31,.76]], anchor:[.5,611/size], rotation:0,
  prongs:[[484/size,817/size],[766/size,817/size],[624/size,318/size]], tipBlend:[.027,.055],
};
const handSize = 800;
const nativeHand = 356;
const anchor = [179,169.8];
const handAngle = .3098;
const cos = Math.cos(handAngle), sin = Math.sin(handAngle);
function sampleRGB(rgba: Uint8ClampedArray | Buffer, w:number, h:number, x:number, y:number, c:number) {
  const sx = Math.max(0,Math.min(w-1.001,x)), sy = Math.max(0,Math.min(h-1.001,y));
  const ix=Math.floor(sx), iy=Math.floor(sy), dx=sx-ix, dy=sy-iy;
  const i=4*(iy*w+ix);
  return (rgba[i+c]*(1-dx)+rgba[i+4+c]*dx)*(1-dy)
    + (rgba[i+4*w+c]*(1-dx)+rgba[i+4*w+4+c]*dx)*dy;
}

const handBase = (gold:string) => sharp(path.join("public/images/gallery/pear-plain",gold+"-worn.webp"))
  .resize(handSize,handSize).ensureAlpha().raw().toBuffer();
const [handYellow, handWhite] = await Promise.all([handBase("yellow"),handBase("white")]);
// The band disappears behind the two adjacent fingers. Bound chromatic
// differences by the photographed silhouette so reflected warmth in the
// neighbouring skin stays intact, even when the selected metal is white.
const handBandPaths = [
  "M122 165.8 Q122.4 160 125 157.3 Q128 155.6 136 156.9 Q148 158.5 163.5 163.9 L162.3 171.5 Q144 166.5 131 165.8 Q126 165.4 122 165.8Z",
  "M193.6 175.2 Q211.5 180.9 227.6 190.8 Q230.4 192.7 229.8 195.6 L227.7 201 Q212 190.7 191.5 183.3Z",
];
const handBandSVG = `<svg xmlns="http://www.w3.org/2000/svg" width="${handSize}" height="${handSize}" viewBox="0 0 356 356">${handBandPaths.map(d=>asPath(d)).join("")}</svg>`;
const handBandMask = await sharp(Buffer.from(handBandSVG)).ensureAlpha().extractChannel("alpha").blur(1.15).raw().toBuffer();
async function handPlate(gold: string, goldIndex: number) {
  const file = path.join("gallery","pear-plain",gold+"-worn.webp");
  const hand = new Uint8ClampedArray(await sharp(path.join("public/images",file))
    .resize(handSize,handSize).ensureAlpha().raw().toBuffer());
  // The three original photos share their shoulder positions. Reuse their
  // prepared metal masks and keep the photographed skin at both ring contacts.
  const materials = new Uint8ClampedArray(await sharp(path.join("public/material-masks",file))
    .resize(handSize,handSize).ensureAlpha().raw().toBuffer());
  // Where the photographed metal switches hue at a fixed pixel it is part of
  // the mounted ring. Restrict the differential to the measured shoulder area.
  for (let i=0;i<handSize*handSize;i++) {
    const k=4*i, x=(i%handSize+.5)*nativeHand/handSize, y=(Math.floor(i/handSize)+.5)*nativeHand/handSize;
    const dx=x-anchor[0],dy=y-anchor[1],u=dx*cos+dy*sin,v=-dx*sin+dy*cos;
    if (Math.abs(u)>65 || v < -11 || v > 20) {
      materials[k]=0;
      continue;
    }
    const delta=(handYellow[k]-handYellow[k+2])-(handWhite[k]-handWhite[k+2]);
    materials[k]=handBandMask[i] * Math.max(materials[k]/255,Math.max(0,Math.min(1,(delta-7)/17)));
  }
  applyMetalFinish(hand,materials,goldIndex);
  const points = contours.worn[gold as keyof typeof contours.worn].polygon.map(([x,y])=>[x*nativeHand,y*nativeHand].join(",")).join(" ");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${handSize}" height="${handSize}" viewBox="0 0 356 356"><polygon points="${points}" fill="white" stroke="white" stroke-width="5"/></svg>`;
  const old = await sharp(Buffer.from(svg)).ensureAlpha().extractChannel("alpha").blur(1.5).raw().toBuffer();
  const clean = new Uint8ClampedArray(hand);
  const synthesis = new Uint8ClampedArray(hand);
  const rim: number[]=[];
  for (let i=0;i<old.length;i++) {
    if (!old[i]) continue;
    const dx=(i%handSize+.5)*nativeHand/handSize-anchor[0];
    const dy=(Math.floor(i/handSize)+.5)*nativeHand/handSize-anchor[1];
    const along=dx*cos+dy*sin, across=-dx*sin+dy*cos;
    const t=Math.max(0,Math.min(1,(along+23)/46));
    for(let ch=0;ch<3;ch++) {
      const at=(u:number)=>sampleRGB(hand,handSize,handSize,
        (anchor[0]+u*cos-across*sin)*handSize/nativeHand-.5,
        (anchor[1]+u*sin+across*cos)*handSize/nativeHand-.5,ch);
      const substitute=at(-23)*(1-t)+at(23)*t;
      synthesis[4*i+ch]=substitute;
    }
    if (old[i]>=12 && old[i]<=36) rim.push(i);
  }
  // Match local skin exposure and shoulder shadows at the erasure perimeter.
  // These corrections are most important on the few original pixels that the
  // newly filed tips uncover in the 1 ct hand photograph.
  for(let i=0;i<old.length;i++) {
    if(!old[i]) continue;
    const delta=[0,0,0];
    let total=0;
    for(const p of rim) {
      const d2=(i%handSize-p%handSize)**2+(Math.floor(i/handSize)-Math.floor(p/handSize))**2;
      const w=1/(1+d2)**2;
      for(let c=0;c<3;c++) delta[c]+=w*(hand[4*p+c]-synthesis[4*p+c]);
      total+=w;
    }
    for(let c=0;c<3;c++) {
      const source=synthesis[4*i+c]+delta[c]/total;
      clean[4*i+c]+=(source-hand[4*i+c])*old[i]/255;
    }
  }
  return clean;
}

async function wornPhoto(clean: Uint8ClampedArray, stone: Uint8ClampedArray, matte: Uint8ClampedArray, file: string) {
  const out = new Uint8ClampedArray(clean);
  for (let y=Math.floor(handSize*.30); y<handSize*.66; y++) {
    for (let x=Math.floor(handSize*.35); x<handSize*.66; x++) {
      const dx=(x+.5)*nativeHand/handSize-anchor[0], dy=(y+.5)*nativeHand/handSize-anchor[1];
      // Project the studio head onto the photographed finger. The two measured
      // scales account for the small difference in foreshortening.
      const sx=625+(dx*cos+dy*sin)/.100;
      const sy=611+(-dx*sin+dy*cos)/.104;
      if (sx<0 || sx>=size-1 || sy<0 || sy>=size-1) continue;
      const coverage=sampleRGB(matte,size,size,sx,sy,0)/255;
      const shadow=sampleRGB(matte,size,size,sx-4,sy-14,0)/255;
      for(let c=0;c<3;c++) {
        const i=4*(y*handSize+x)+c;
        const under=out[i]*(1-.15*shadow);
        out[i]=under+(sampleRGB(stone,size,size,sx,sy,c)-under)*coverage;
      }
    }
  }
  await sharp(Buffer.from(out),{raw:{width:handSize,height:handSize,channels:4}}).removeAlpha()
    .webp({quality:94,smartSubsample:true,effort:5}).toFile(file);
}

const finish = matchedFront ? await loadWornFinish() : null;
for (const [goldIndex, gold] of ["yellow","white","rose"].entries()) {
  const clean = matchedFront ? null : await handPlate(gold,goldIndex);
  const data = new Uint8ClampedArray(master);
  applyMetalFinish(data, metalRGBA, goldIndex);
  if (finish) await finishFaceupCrown(data,crown,size,size,"pear",finish.tone);
  else gradeDiamondPhoto({data, width:size, height:size} as ImageData, crownRGBA,0);
  for (const ct of [1,1.5,2,3,4]) {
    const scale = stoneScale("pear",ct,1,false);
    const photo = overlayStone({width:size,height:size,data},new Uint8ClampedArray(head),pose,scale.across,scale.along,false);

    const output = path.join(directory,String(100*ct));
    await mkdir(output,{recursive:true});
    if (clean) {
      const matte = overlayStone({width:size,height:size,data:maskImage},silhouette,pose,scale.across,scale.along,false);
      await wornPhoto(clean,photo.data,matte.data,path.join(output,gold+"-worn.webp"));
    }
    const face = matchedFront && ct === 1
      ? fitOneCaratPear(photo, measurements.pear["1"], measurements.round["1"].widthMm)
      : photo;
    await sharp(Buffer.from(face.data),{raw:{width:size,height:size,channels:4}})
      .removeAlpha().webp({quality:91,smartSubsample:true,effort:5}).toFile(path.join(output,gold+"-front.webp"));
  }
}
