// Render derived meshes using the existing trilogy studio cameras and registered hand plate.
// A separate output root permits comparing archived studio masters before promoting photographs.
import {mkdirSync, symlinkSync, existsSync, readFileSync} from "node:fs";
import {resolve, dirname, join} from "node:path";
import {fileURLToPath} from "node:url";
import {spawn} from "node:child_process";

const site=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const [models,output,...requested]=process.argv.slice(2);
if(!models || !output) throw new Error("Supply a model directory and a separate render directory");
const root=resolve(output);
function link(target,destination){
  const file=join(root,destination);
  mkdirSync(dirname(file),{recursive:true});
  if(!existsSync(file))symlinkSync(target,file);
}
link(resolve(models),"public/models");
for(const resource of ["images/orbit-studio.webp","images/collection-crowns","images/demi-tour"])
  link(join(site,"public",resource),"public/"+resource);
link(join(site,"scripts/assets"),"scripts/assets");

const catalog=JSON.parse(readFileSync(join(site,"lib/trilogy-designs.json"),"utf8"));
const ids=requested.length?requested:["emerald-trilogy",...catalog.map(item=>item.id)];
const jobs=ids.map(id=>new Promise((done,fail)=>{
  const extra=id==="emerald-trilogy"?[]:["",id];
  const child=spawn(process.execPath,[...process.execArgv,join(site,"scripts/render-emerald-trilogy.mjs"),...extra],{
    cwd:root,stdio:"inherit"
  });
  child.once("error",fail);
  child.once("close",code=>code===0?done():fail(Error(id+" exited "+code)));
}));
await Promise.all(jobs);
