// Rasterize just the upper central claws against the true ring and stones. The
// resulting coverage, substrate and polished exposure also serve the worn plates.
import {clawSeats, placeClaws, registration, crownHeight} from "./worn-reference.mjs";
import {rolledBasis, shankPose} from "./ring-photo-camera.mjs";
import {profilePolish} from "./solitaire-studio-light.mjs";
import {metalComponents} from "../lib/ring-studio/metal-components.ts";

function shadeReferenceOgive(mesh,a,b,c,u,v,view){
  const t=1-u-v;
  const nx=t*mesh[a+3]+u*mesh[b+3]+v*mesh[c+3];
  const ny=t*mesh[a+4]+u*mesh[b+4]+v*mesh[c+4];
  const nz=t*mesh[a+5]+u*mesh[b+5]+v*mesh[c+5];
  const n=Math.hypot(nx,ny,nz)||1;
  const right=(nx*view[0]+ny*view[1]+nz*view[2])/n;
  const down=-(nx*view[3]+ny*view[4]+nz*view[5])/n;
  const towards=(nx*view[6]+ny*view[7]+nz*view[8])/n;
  // Reflected long flags and the facing stripbox show the polished convex
  // flank continuously from the rolled shoulder to the tip.
  const ndot=Math.max(.0001,towards);
  const rx=2*right*ndot,ry=2*down*ndot,rz=2*ndot*ndot-1;
  const angle=.46;
  const across=rx*Math.cos(angle)+ry*Math.sin(angle);
  const along=-rx*Math.sin(angle)+ry*Math.cos(angle);
  const span=.66+.34*Math.max(0,1-along*along);
  const flag=span*Math.exp(-((across+.30+.12*rz)**2)/.047);
  const returnFlag=.56*Math.exp(-((across-.84+.13*rz)**2)/.021);
  const room=profilePolish(mesh,a,b,c,u,v,view)/255;
  const lit=.54+.22*room+.22*ndot+.07*Math.exp(-((across-.16)**2)/.042);
  return Math.round(255*Math.max(.01,Math.min(1,lit*(1-.985*flag)*(1-returnFlag))));
}

export function camera(cut, id, view, old, before, catalogue=false) {
  if(view==="threequarter") return shankPose(cut,view,id);
  if(view==="profile"){
    const pose=shankPose(cut,view,id);
    if(id.includes("-hiddenhalo")){pose.k=.073;pose.y=.39+pose.k*crownHeight(old.diamond);}
    return pose;
  }
  if(view==="front"){
    if(catalogue||id.endsWith("-pave")){
      const b=rolledBasis(0,Math.PI/2+.042,0,cut==="pear");
      return {b,x:.5,y:.5+.042*b[5]*12,k:.042};
    }
    return {b:rolledBasis(0,Math.PI/2,0,cut==="pear"),x:.5,y:.5,k:.0405};
  }
  const b=rolledBasis(0,1.47,registration.roll,cut==="pear"),k=registration.pixelsPerMm/registration.size;
  const seat=crownHeight(before.diamond.subarray(0,old.diamond.length));
  return {b,k,x:registration.x/1254-k*b[2]*seat,y:registration.y/1254+k*b[5]*seat,seats:clawSeats(old),seat};
}

function project(mesh,p,width){
  const out=new Float32Array(mesh.length/2),b=p.b;
  for(let i=0,j=0;i<mesh.length;i+=6,j+=3){
    const x=mesh[i],y=mesh[i+1],z=mesh[i+2];
    out[j]=width*(p.x+p.k*(x*b[0]+y*b[1]+z*b[2]));
    out[j+1]=width*(p.y-p.k*(x*b[3]+y*b[4]+z*b[5]));
    out[j+2]=x*b[6]+y*b[7]+z*b[8];
  }
  return out;
}

function raster(model,base,p,width,joint,positions,oldClaws,old){
  const labels=new Uint8Array(width*width),light=new Uint8Array(width*width);
  const fade=new Uint8Array(width*width),active=new Uint8Array(width*width);
  const depth=new Float32Array(width*width).fill(-Infinity);
  const mesh=model.metal, {links,groups}=metalComponents(base);
  const claws=new Set([...groups].filter(([,box])=>box.lo[2]>0 && box.hi[2]-box.lo[2]>2).map(([id])=>id));
  const marked=Array.from(links,id=>claws.has(id));
  const key=(x,y,z)=>[Math.round(x*1e4),Math.round(y*1e4),Math.round(z*1e4)].join(",");
  let headMask=marked;
  if(positions.channel){
    const source=new Set();
    for(let i=0;i<marked.length;i++)if(marked[i])source.add(key(...base.metal.subarray(6*i,6*i+3)));
    headMask=Array.from({length:mesh.length/6},(_,i)=>source.has(key(...mesh.subarray(6*i,6*i+3))));
  }
  const drop=model.diamond[2]-base.diamond[2];
  for(const metal of [false,true]){
    const vertices=metal?mesh:model.diamond,pts=project(vertices,p,width),idx=metal?model.indices:null;
    const count=idx?idx.length:vertices.length/6;
    for(let f=0;f<count;f+=3){
      const ia=idx?idx[f]:f,ib=idx?idx[f+1]:f+1,ic=idx?idx[f+2]:f+2;
      const a=ia*3,b=ib*3,c=ic*3,ax=pts[a],ay=pts[a+1];
      const bx=pts[b],by=pts[b+1],cx=pts[c],cy=pts[c+1];
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),x1=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)-.5));
      const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),y1=Math.min(width-1,Math.floor(Math.max(ay,by,cy)-.5));
      if(x1<x0||y1<y0)continue;
      const x21=bx-ax,y21=by-ay,x31=cx-ax,y31=cy-ay,det=x21*y31-y21*x31;
      if(Math.abs(det)<.0001)continue;
      const z0=pts[a+2],z21=pts[b+2]-z0,z31=pts[c+2]-z0;
      const A=ia*6,B=ib*6,C=ic*6;
      const z=(vertices[A+2]+vertices[B+2]+vertices[C+2])/3-drop;
      const isHead=metal && headMask[ia] && z>joint;
      // Added halo stones, the girdle rail and other facets may hide a far claw.
      for(let row=y0;row<=y1;row++){
        let u=((x0+.5-ax)*y31-(row+.5-ay)*x31)/det,v=(x21*(row+.5-ay)-y21*(x0+.5-ax))/det;
        for(let col=x0;col<=x1;col++,u+=y31/det,v-=y21/det){
          if(u<0||v<0||u+v>1)continue;
          const at=row*width+col,d=z0+u*z21+v*z31;
          if(d<=depth[at])continue;
          depth[at]=d;labels[at]=isHead?255:0;
          const altitude=vertices[A+2]*(1-u-v)+vertices[B+2]*u+vertices[C+2]*v-drop;
          const margin=Math.min(1,Math.max(0,(altitude-joint)/(.40*positions.scale)));
          active[at]=isHead?Math.round(255*margin*margin*(3-2*margin)):0;
          if(isHead&&!old){
            light[at]=shadeReferenceOgive(vertices,A,B,C,u,v,p.b);
            const h=vertices[A+2]*(1-u-v)+vertices[B+2]*u+vertices[C+2]*v-drop;
            const t=Math.min(1,Math.max(0,(h-positions.girdle+.66*positions.scale)/(.9*positions.scale)));
            fade[at]=Math.round(255*t*t*(3-2*t));
          }
        }
      }
    }
  }
  if(old&&p.seats){
    const rgb=new Uint8Array(width*width*3);
    placeClaws(rgb,width,p,oldClaws);
    for(let i=0;i<labels.length;i++)labels[i]=active[i]=rgb[3*i];
  }
  return {labels,light,fade,active};
}

export function capture(before,after,old,finished,p,size,info,cap,id) {
  // Supersample the cap contours. All coordinates in the delivery are fractions
  // of the original square so its thumbnail and full-resolution plate agree.
  const width=size*2;
  const modelInfo={...info,channel:id.endsWith("-channel")};
  const joint=Math.min(...info.tips.map(t=>t.seam));
  const a=raster(before,old,p,width,joint,modelInfo,cap,true);
  const b=raster(after,finished,p,width,p.seats ? info.girdle-.01*info.scale : joint,modelInfo,null,false);
  const mask=new Uint8Array(size*size), packed=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const at=y*size+x,src=(y*2)*width+x*2;
    const pixels=[src,src+1,src+width,src+width+1];
    let prior=0,target=0,reflect=0,finish=0;
    for(const q of pixels){prior+=a.active[q];target+=b.active[q];reflect+=b.active[q]*b.light[q];finish+=b.active[q]*b.fade[q];}
    // Include the codec fringe of the original silhouette in the clean exposure.
    const fringe=src>width*2&&src+2*width+2<a.labels.length?Math.max(a.active[src-2],a.active[src+2],a.active[src-2*width],a.active[src+2*width]):0;
    prior=Math.max(prior,fringe*3);
    mask[at]=Math.max(prior,target)>0?1:0;
    packed[4*at]=Math.round(prior/4);
    packed[4*at+1]=Math.round(target/4);
    packed[4*at+2]=target?Math.round(reflect/target):0;
    packed[4*at+3]=target&&!p.seats?Math.round(finish/target):255;
  }
  // Exact boxes for disconnected claws. Keep eight source pixels on all sides
  // to reconstruct the tiny strips of diamond or skin revealed by the new toe.
  const boxes=[];
  for(let i=0;i<mask.length;i++)if(mask[i]){
    let l=size,r=0,t=size,d=0;
    const stack=[i];mask[i]=0;
    while(stack.length){
      const q=stack.pop(),x=q%size,y=Math.floor(q/size);
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);d=Math.max(d,y);
      for(const n of [q-1,q+1,q-size,q+size])if(n>=0&&n<mask.length&&mask[n]){mask[n]=0;stack.push(n);}
    }
    if((r-l+1)*(d-t+1)<2)continue;
    l=Math.max(0,l-8);r=Math.min(size,r+9);t=Math.max(0,t-8);d=Math.min(size,d+9);
    let merged=true;
    while(merged){merged=false;for(let j=0;j<boxes.length;j++){
      const k=boxes[j];
      if(l>=k[2]||r<=k[0]||t>=k[3]||d<=k[1])continue;
      l=Math.min(l,k[0]);t=Math.min(t,k[1]);r=Math.max(r,k[2]);d=Math.max(d,k[3]);
      boxes.splice(j,1);merged=true;break;
    }}
    boxes.push([l,t,r,d]);
  }
  return boxes.map(([x,y,r,d])=>{
    const data=Buffer.alloc((r-x)*(d-y)*4);
    for(let j=y;j<d;j++)data.set(packed.subarray(4*(j*size+x),4*(j*size+r)),4*(j-y)*(r-x));
    return {x,y,w:r-x,h:d-y,data};
  });
}
