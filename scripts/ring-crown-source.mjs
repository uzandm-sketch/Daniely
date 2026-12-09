import sharp from "sharp";

const directFacets=new Set(["asscher","cushion","heart","marquise","princess","radiant"]);
const studioCrops={
  round:["public/images/9434/100/studio/yellow-front.webp","public/images/diamond-studio/9434/100/studio/yellow-front.png"],
  oval:["public/images/gallery/oval-plain/studio-v4/100-yellow-front.webp","public/images/diamond-studio/gallery/oval-plain/studio-v4/100-yellow-front.png"],
  pear:["scripts/assets/pear-front-claws.webp",null],
  emerald:["public/images/gallery/emerald-plain/studio-matched-v1/100/yellow-front.webp","public/images/diamond-studio/gallery/emerald-plain/studio-matched-v1/100/yellow-front.png"],
};
export async function crownTexture(cut) {
  if(directFacets.has(cut))return sharp("public/images/diamond-facets/"+cut+".webp").ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const [photoFile,matteFile]=studioCrops[cut];
  const src=await sharp(photoFile).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const w=src.info.width,h=src.info.height;
  let mask;
  if(cut==="pear"){
    // Trace from the retouched master; remove the three little areas occupied by claws.
    const outline="M625 320 C601 344 570 373 542 415 C489 492 452 594 452 663 C445 749 460 797 499 831 C531 858 576 875 625 876 C674 875 719 858 751 831 C790 797 805 749 798 663 C798 594 761 492 708 415 C680 373 649 344 625 320Z";
    const maskSvg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 1250 1250"><rect width="1250" height="1250"/><path d="'+outline+'" fill="white"/><path d="M587 278L661 278 659 368 587 368ZM443 786L532 774 520 821 491 859 442 854ZM807 786L718 774 730 821 759 859 808 854Z" fill="black"/></svg>');
    mask=await sharp(maskSvg).removeAlpha().greyscale().raw().toBuffer();
  }else mask=await sharp(matteFile).resize(w,h).greyscale().raw().toBuffer();
  let x0=w,x1=0,y0=h,y1=0;
  for(let i=0;i<mask.length;i++)if(mask[i]>128) {const y=Math.floor(i/w),x=i-y*w;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
  if(x0>=x1||y0>=y1)throw Error("Invalid crown matte: "+cut);
  const width=x1-x0+1,height=y1-y0+1,data=Buffer.alloc(width*height*4);
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const k=(y0+j)*w+x0+i,q=(j*width+i)*4;
    data[q]=src.data[4*k];data[q+1]=src.data[4*k+1];data[q+2]=src.data[4*k+2];data[q+3]=mask[k];
  }
  return {data,info:{width,height}};
}

// Bounds on the 300 px contact proofs of the face-up studio photographs.
// Register just the photographed crown onto the CAD stone. The existing crown
// supplies the outline and the areas occupied by the photographed setting.
const catalogueCrops={
  oval:[104,81,196,210], pear:[115,76,202,212], marquise:[116,68,187,218],
  emerald:[113,89,196,199], radiant:[106,100,197,214], cushion:[107,99,200,199],
  asscher:[108,101,200,196], heart:[104,94,202,183], princess:[107,97,193,185],
};
export async function catalogueCrown(cut) {
  const base=await crownTexture(cut);
  if(!catalogueCrops[cut])return base;
  const src=sharp("public/images/"+cut+"-halopave.webp");
  const {width,height}=await src.metadata();
  const [x0,y0,x1,y1]=catalogueCrops[cut];
  const left=Math.round(x0*width/300),top=Math.round(y0*height/300);
  const size={width:base.info.width,height:base.info.height};
  const photo=await src.extract({left,top,width:Math.round(x1*width/300)-left,height:Math.round(y1*height/300)-top})
    .resize({...size,fit:"fill"}).removeAlpha().raw().toBuffer();
  const inside=await sharp(base.data,{raw:{...size,channels:4}}).extractChannel(3)
    .blur(Math.max(1,size.width*.018)).raw().toBuffer();
  for(let p=0;p<inside.length;p++){
    const r=photo[p*3],g=photo[p*3+1],b=photo[p*3+2];
    const a=Math.max(0,Math.min(1,(inside[p]-233)/22))*Math.max(0,Math.min(1,(50-(r-b))/24));
    const l=.213*r+.715*g+.072*b;
    for(let c=0;c<3;c++){
      const neutral=l+.45*(photo[3*p+c]-l);
      base.data[4*p+c]+=a*(neutral-base.data[4*p+c]);
    }
  }
  return base;
}
