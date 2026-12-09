import {demiTourCrown,demiTourWornCrown} from "./demi-tour-studio";
import {parseMesh} from "./demi-tour-mesh";
let roomPromise:Promise<HTMLImageElement>|undefined, meshPromise:Promise<ReturnType<typeof parseMesh>>|undefined;
export function loadDemiTourRoom(){
 if(!roomPromise)roomPromise=new Promise<HTMLImageElement>((resolve,reject)=>{
  const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error("Studio"));image.src="/images/orbit-studio.webp";
 }).catch(e=>{roomPromise=undefined;throw e});
 return roomPromise;
}
async function loadCrown(path:string){
 const image=new Image();
 image.src=path;
 await image.decode();
 const canvas=document.createElement("canvas");
 canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
 const context=canvas.getContext("2d")!;
 context.drawImage(image,0,0);
 return context.getImageData(0,0,canvas.width,canvas.height);
}
const crowns=new Map<string,Promise<ImageData>>();
export async function loadDemiTourMesh(lighting:"studio"|"worn"="studio"){
 if(!meshPromise)meshPromise=fetch("/models/demi-tour/atelier.bin?v=ogive-1").then(r=>{
  if(!r.ok)throw Error("Maillage");
  return r.arrayBuffer();
 }).then(parseMesh).catch(e=>{meshPromise=undefined;throw e});
 const path=lighting==="worn"?demiTourWornCrown:demiTourCrown;
 let photo=crowns.get(path);
 if(!photo){
  photo=loadCrown(path).catch(e=>{crowns.delete(path);throw e});
  crowns.set(path,photo);
 }
 const [geometry,crown]=await Promise.all([meshPromise,photo]);
 return {...geometry,crown};
}
