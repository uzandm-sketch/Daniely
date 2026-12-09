// The hosted build has a time limit. Reuse completed studio exposures when the
// source plates, camera, engraving, mounting and requested views still match.
import {createHash} from "node:crypto";
import {mkdir, readFile, readdir, writeFile} from "node:fs/promises";
import {join, relative} from "node:path";

const cacheRoot = "scripts/assets/ring-photo-cache";
const studio = "images/ring-studio-v1";
async function hashFiles(paths) {
  const hash=createHash("sha256");
  for(const path of paths.sort()) {
    hash.update(path).update("\0").update(await readFile(path)).update("\0");
  }
  return hash.digest("hex");
}
async function filesIn(dir) {
  const entries=await readdir(dir,{recursive:true,withFileTypes:true});
  return entries.filter(e=>e.isFile()).map(e=>join(e.parentPath,e.name));
}
export async function ringPhotoCache(groups, ringPlates, displayPhotos, capture=false) {
  let metadata;
  try {metadata=JSON.parse(await readFile(join(cacheRoot,"index.json"),"utf8"));}
  catch(error){if(error.code!=="ENOENT")throw error;if(!capture)return new Set();metadata={};}
  const dependencies=[
    "scripts/pack-ring-photos.mjs","scripts/engrave-ring-plates.mjs","scripts/ring-photo-camera.mjs","scripts/worn-reference.mjs",
    "lib/material-finish.ts","lib/studio-materials.json","lib/solitaire-crowns.ts","lib/hidden-halo.ts",
    ...(await filesIn("lib/orbit")).filter(file => !file.startsWith("lib/orbit/paired-")),...await filesIn("lib/ring-studio")
  ];
  const signature=await hashFiles(dependencies);
  const result=new Set(), byModel=new Map(), mountHashes=new Map();
  for(const group of groups) {
    if(!group.startsWith("/"+studio+"/"))continue;
    const model=group.slice(studio.length+2).split("/")[0];
    if(!byModel.has(model))byModel.set(model,[]);
    byModel.get(model).push(group);
  }
  if(capture){await mkdir(cacheRoot,{recursive:true});metadata={signature,models:{}};}
  else if(metadata.signature!==signature)return result;
  for(const [model, entries] of byModel) {
    const directory=join(studio,model), cut=ringPlates.get(entries.find(x=>ringPlates.has(x)))?.product.cut ?? model.split("-")[0];
    if(!mountHashes.has(cut)) {
      try {mountHashes.set(cut,await hashFiles(await filesIn(join("public/models/solitaires-v1",cut))));}
      catch(e){if(e.code!=="ENOENT")throw e;mountHashes.set(cut,"");}
    }
    const photos=[...displayPhotos].filter(p=>p.startsWith("/"+directory+"/")).sort();
    const geometry=entries.sort().map(path=>{const g=ringPlates.get(path);return g?[path,g.product.id,g.product.setting,g.angle,g.carat]:[path]});
    const fingerprint=createHash("sha256").update(await hashFiles(await filesIn(join("public",directory))))
      .update(mountHashes.get(cut)).update(JSON.stringify([geometry,photos])).digest("hex");
    const archive=join(cacheRoot,model+".pack");
    if(capture){
      let offset=0;const spans=[],parts=[];
      for(const photo of photos){const bytes=await readFile(join("dist/client",photo));parts.push(bytes);spans.push([relative("/"+directory,photo),offset,bytes.length]);offset+=bytes.length;}
      if(parts.length)await writeFile(archive,Buffer.concat(parts));
      metadata.models[model]={fingerprint,spans};
    }else{
      const saved=metadata.models[model];
      if(saved?.fingerprint!==fingerprint)continue;
      if(saved.spans.length){
        const data=await readFile(archive);
        for(const [name,offset,length] of saved.spans)await writeFile(join("dist/client",directory,name),data.subarray(offset,offset+length));
      }
    }
    for(const group of entries)result.add(group);
  }
  if(capture)await writeFile(join(cacheRoot,"index.json"),JSON.stringify(metadata));
  return result;
}
