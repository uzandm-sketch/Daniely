import {readPairedArchive,assemblePaired, type PairedArchive} from '../../lib/orbit/paired-mesh';
import {createWebGL} from '../../lib/orbit/webgl';
import {createSoftware} from '../../lib/orbit/software';
import {setCrownPhoto, type OrbitRenderer} from '../../lib/orbit/model';
import {studioPolish} from '../../lib/orbit/studio-polish';
import palettes from '../../lib/princess-gold.json';

type Kind='ear'|'bracelet';
type Photos={front:string;profile:string;complete?:string;worn?:string};
type Assets={names:Record<string,string>;photos:Record<string,Photos>;crowns:Record<string,string>;lighting:string};
const $=<T extends HTMLElement>(selector:string)=>document.querySelector<T>(selector)!;
const assets:Assets=JSON.parse($('#photos').textContent!);
const metalIds=['yellow','white','rose'] as const;
const palette=Uint8Array.from(metalIds.flatMap(id=>palettes[id].flat()));
const cache=new Map<string,Promise<HTMLImageElement>>();
function image(uri:string){
  if(!cache.has(uri)){const img=new Image();img.src=uri;cache.set(uri,img.decode().then(()=>img));}
  return cache.get(uri)!;
}
let archivePromise:Promise<PairedArchive>;
function loadArchive(){
  if(archivePromise)return archivePromise;
  archivePromise=(async()=>{
    const encoded=$('#geometry').textContent!.trim();
    const buffer=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
    const all=new DataView(await new Response(stream).arrayBuffer());
    return readPairedArchive(all);
  })();return archivePromise;
}
const ui={style:'halo',cut:'round',weight:'100',gold:'yellow',mode:'photo'};
const strips:Record<Kind,string>={ear:'front',bracelet:'front'};
const runners=new Map<Kind,{engine:OrbitRenderer;canvas:HTMLCanvasElement;key:string;yaw:number;pitch:number;whole:boolean;zoom:number;tick?:number;}>();
let epoch=0;
function basis(y:number,t:number){const c=Math.cos(y),s=Math.sin(y),h=Math.cos(t),v=Math.sin(t);return new Float32Array([c,0,-s,-s*v,h,-c*v,s*h,v,c*h]);}
function draw(k:Kind,fast=false){
 const r=runners.get(k);if(!r?.key)return;
 r.engine.draw(basis(r.yaw,r.pitch),metalIds.indexOf(ui.gold as typeof metalIds[number]),fast,{scale:r.zoom,x:0,y:0});
}
function panel(k:Kind){return $(`[data-kind="${k}"]`);}
async function viewer(k:Kind,pending:number){
 const host=panel(k), frame=host.querySelector<HTMLElement>('.canvas')!;
 const message=host.querySelector<HTMLElement>('.status')!;
 try{
  const [archive,room]=await Promise.all([loadArchive(),image(assets.lighting)]);
  if(pending!==epoch)return;
  let r=runners.get(k);
  if(!r){
   let canvas=document.createElement('canvas');canvas.width=canvas.height=540;let engine:OrbitRenderer|undefined;
   const gl=canvas.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true});
   if(gl)try{engine=createWebGL(gl,room,palette,true);}catch{gl.getExtension('WEBGL_lose_context')?.loseContext();}
   if(!engine){canvas=document.createElement('canvas');canvas.width=canvas.height=440;engine=createSoftware(canvas.getContext('2d')!,room,palette,undefined,studioPolish);}
   frame.replaceChildren(canvas);r={engine,canvas,key:'',yaw:.20,pitch:-.28,whole:false,zoom:1};runners.set(k,r);
   let drag:{x:number;y:number}|undefined;
   canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY};};
   canvas.onpointermove=e=>{if(!drag)return;const v=runners.get(k)!;v.yaw-=(e.clientX-drag.x)*.015;v.pitch+=(e.clientY-drag.y)*.015;drag={x:e.clientX,y:e.clientY};if(!v.tick)v.tick=requestAnimationFrame(()=>{v.tick=undefined;draw(k,true);});};
   canvas.onpointerup=canvas.onpointercancel=()=>{drag=undefined;draw(k);};
  }
  const modelKey=[k,ui.style,ui.cut,ui.weight].join('/'),key=modelKey+'/'+r.whole;
  const p=archive.header.models[modelKey];
  if(!p)throw new Error('Modèle indisponible');
  if(r.key!==key){
    const model=assemblePaired(archive,p,k,r.whole?'full':'macro'), crown=await image(assets.crowns[ui.cut]);
    if(pending!==epoch)return;
    const tex=document.createElement('canvas');tex.width=p.r%180?crown.height:crown.width;tex.height=p.r%180?crown.width:crown.height;
    const ctx=tex.getContext('2d')!;ctx.translate(tex.width/2,tex.height/2);ctx.rotate(p.r*Math.PI/180);ctx.drawImage(crown,-crown.width/2,-crown.height/2);
    setCrownPhoto(model,ctx.getImageData(0,0,tex.width,tex.height),archive.geom(p.g[0][0]).f.length,'xy',.72);
    r.engine.setModel(model);r.key=key;
  }
  draw(k);message.hidden=true;
 }catch(e){if(pending===epoch){message.textContent="La vue 3D n’a pas pu s’ouvrir. Les vues studio restent disponibles.";message.hidden=false;}}
}
function render(){
 const ticket=++epoch;
 for(const btn of document.querySelectorAll<HTMLButtonElement>('[data-field]'))btn.setAttribute('aria-pressed',String(ui[btn.dataset.field as keyof typeof ui]===btn.value));
 $('#model-title').textContent=assets.names[ui.cut];
 const is3d=ui.mode==='3d';
 $('#three-options').hidden=!is3d;
 $('#photo-note').hidden=is3d;
 for(const k of ['ear','bracelet'] as Kind[]){
   const host=panel(k),pic=host.querySelector<HTMLImageElement>('img')!,can=host.querySelector<HTMLElement>('.canvas')!,stat=host.querySelector<HTMLElement>('.status')!;
   const photo=assets.photos[k+'/'+ui.style+'/'+ui.cut],angle=strips[k] as keyof Photos;
   pic.hidden=is3d;can.hidden=!is3d;
   host.querySelector<HTMLElement>('.views')!.hidden=is3d;host.querySelector<HTMLElement>('.orientation')!.hidden=!is3d;
   for(const b of host.querySelectorAll<HTMLButtonElement>('[data-angle]'))b.setAttribute('aria-pressed',String(b.dataset.angle===angle));
   if(!is3d){pic.src=photo[angle]!;pic.alt=(k==='ear'?'Puce ':'Bracelet ')+assets.names[ui.cut]+' · '+(ui.style==='halo'?'halo':'serti clos');stat.hidden=true;}
   else{if(!runners.get(k)?.key){stat.textContent='Chargement du modèle 3D…';stat.hidden=false;}void viewer(k,ticket);}
 }
}
const cutField=document.querySelector('select')!;
for(const [key,name] of Object.entries(assets.names))cutField.add(new Option(name,key));
cutField.onchange=()=>{ui.cut=cutField.value;render();};
for(const btn of document.querySelectorAll<HTMLButtonElement>('[data-field]'))btn.onclick=()=>{const field=btn.dataset.field as keyof typeof ui;ui[field]=btn.value;render();};
for(const k of ['ear','bracelet'] as Kind[]){
 const host=panel(k);
 for(const b of host.querySelectorAll<HTMLButtonElement>('[data-angle]'))b.onclick=()=>{strips[k]=b.dataset.angle!;render();};
 for(const b of host.querySelectorAll<HTMLButtonElement>('[data-action]'))b.onclick=()=>{
  const r=runners.get(k);if(!r)return;
  switch(b.dataset.action){
   case 'front':r.yaw=0;r.pitch=0;break;
   case 'side':r.yaw=k==='ear'?1.22:.1;r.pitch=k==='ear'?-.08:-1.12;break;
   case 'whole':r.whole=!r.whole;r.yaw=0;r.pitch=0;r.zoom=1;b.textContent=r.whole?'Détail':'Bracelet entier';b.setAttribute('aria-pressed',String(r.whole));render();return;
   case 'in':r.zoom=Math.min(2.4,r.zoom*1.22);break;
   case 'out':r.zoom=Math.max(.55,r.zoom/1.22);break;
  }
  draw(k);
 };
}
render();
