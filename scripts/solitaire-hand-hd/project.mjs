// Project the published mounting into both calibrated cameras. Only surface
// points visible in both exposures can borrow the front photograph's detail.
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {join} from "node:path";
import {gzipSync} from "node:zlib";
import {readMounting} from "../../lib/orbit/model.ts";
import {applySolitaireOgive} from "../../lib/orbit/solitaire-ogive.ts";
import {applyBasketProfile} from "../../lib/solitaire-basket-profile.ts";
import {hasFittedBasket} from "../../lib/solitaire-basket.ts";
import {metalComponents} from "../../lib/ring-studio/metal-components.ts";
import {rolledBasis} from "../ring-photo-camera.mjs";

const [output, ...keys]=process.argv.slice(2);
globalThis.fetch=async url=>new Response(readFileSync(join("public",url)));
const startX=306,startY=354,width=408,ss=2,N=width*ss;
const worldWidth=21,topK=N/worldWidth;
const indicesOfGem=g=>Uint32Array.from({length:g.length/6},(_,i)=>i);
function raster(vertices,indices,basis,k,cx,cy,z0,depth,labels,kind) {
  const projected=new Float64Array(vertices.length/2);
  for(let i=0,j=0;i<vertices.length;i+=6,j+=3){
    const x=vertices[i],y=vertices[i+1],z=vertices[i+2]-z0;
    projected[j]=cx+k*(x*basis[0]+y*basis[1]+z*basis[2]);
    projected[j+1]=cy-k*(x*basis[3]+y*basis[4]+z*basis[5]);
    projected[j+2]=x*basis[6]+y*basis[7]+z*basis[8];
  }
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
    const ax=projected[a],ay=projected[a+1],az=projected[a+2];
    const bx=projected[b]-ax,by=projected[b+1]-ay,bz=projected[b+2]-az;
    const cx1=projected[c]-ax,cy1=projected[c+1]-ay,cz=projected[c+2]-az;
    const area=bx*cy1-by*cx1;
    if(Math.abs(area)<.0001) continue;
    const l=Math.max(0,Math.ceil(ax+Math.min(0,bx,cx1)-.5)),r=Math.min(N-1,Math.floor(ax+Math.max(0,bx,cx1)-.5));
    const t=Math.max(0,Math.ceil(ay+Math.min(0,by,cy1)-.5)),bot=Math.min(N-1,Math.floor(ay+Math.max(0,by,cy1)-.5));
    for(let y=t;y<=bot;y++)for(let x=l;x<=r;x++){
      const dx=x+.5-ax,dy=y+.5-ay, u=(dx*cy1-dy*cx1)/area,v=(bx*dy-by*dx)/area;
      if(u<0||v<0||u+v>1)continue;
      const z=az+u*bz+v*cz,j=y*N+x;
      if(z>=depth[j]){depth[j]=z;labels[j]=kind;}
    }
  }
}

async function wornMounting(cut,weight) {
  const finished=process.env.SOLITAIRE_HAND_MESH_ROOT;
  if(finished) {
    const file=readFileSync(join(finished,cut,weight+".bin"));
    return readMounting(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
  }
  const dir=({oval:"oval-solitaire-9434-v1",heart:"solitaires-v1/heart/balanced"})[cut]??"solitaires-v1/"+cut;
  const b=readFileSync("public/models/"+dir+"/"+weight+".bin");
  const base=await applySolitaireOgive(readMounting(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)),cut,weight);
  return hasFittedBasket(cut,weight)?await applyBasketProfile(base,cut,weight):base;
}

for(const key of keys){
  const [cut,weightText]=key.split("/"),weight=Number(weightText);
  const model = await wornMounting(cut, weight);
  const {groups,links}=metalComponents(model);
  const [shank]=[...groups].find(([,bounds])=>bounds.lo[2]<0);
  const faces=model.indices.filter(i=>links[i]!==shank);
  const gem=indicesOfGem(model.diamond);
  let seat=0,minX=Infinity;
  for(let i=0;i<model.diamond.length;i+=6)if(model.diamond[i]<minX){minX=model.diamond[i];seat=model.diamond[i+2];}
  const princess=cut==="princess",oval=cut==="oval",turned=cut==="pear";
  const sx=princess?502:510,sy=princess?556:558,z0=princess?9:seat;
  const hand=rolledBasis(0,1.47,princess?.41:.346,turned),top=rolledBasis(0,Math.PI/2,0,turned);
  const hd=new Float32Array(N*N).fill(-Infinity),td=new Float32Array(N*N).fill(-Infinity);
  const hm=new Uint8Array(N*N),tm=new Uint8Array(N*N);
  for(const [v,f,k] of [[model.metal,faces,1],[model.diamond,gem,2]]){
    raster(v,f,hand,22*ss,(sx-startX)*ss,(sy-startY)*ss,z0,hd,hm,k);
    raster(v,f,top,topK,.5*N,.5*N,z0,td,tm,k);
  }
  const out=new Float32Array(N*N*4),frontK=oval?2*188/(6.5*1254):.0405;
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const j=y*N+x;if(!hm[j])continue;
    const u=((x+.5)/ss+startX-sx)/22,v=-( (y+.5)/ss+startY-sy)/22,d=hd[j];
    const X=u*hand[0]+v*hand[3]+d*hand[6],Y=u*hand[1]+v*hand[4]+d*hand[7],Z=u*hand[2]+v*hand[5]+d*hand[8];
    const right=X*top[0]+Y*top[1],up=X*top[3]+Y*top[4];
    const tx=Math.floor(.5*N+topK*right),ty=Math.floor(.5*N-topK*up),q=ty*N+tx;
    out[4*j]=(oval?630/1254:.5)+frontK*right;
    out[4*j+1]=(oval?607/1254:.5)-frontK*up;
    out[4*j+2]=hm[j];
    out[4*j+3]=tx>=0&&tx<N&&ty>=0&&ty<N&&tm[q]===hm[j]&&Math.abs(Z-td[q])<.45?1:0;
  }
  mkdirSync(join(output,cut),{recursive:true});
  writeFileSync(join(output,key+".gz"),gzipSync(Buffer.from(out.buffer),{level:3}));
}
