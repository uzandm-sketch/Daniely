// Fit revised studio photographs from their full-resolution masters. Always
// compare with the master to avoid accumulating loss on repeated builds.
import sharp from "sharp";
import {readFile,writeFile,readdir,stat} from "node:fs/promises";
import {join} from "node:path";
const [targetText,selection]=process.argv.slice(2);
const target=Number(targetText), root="dist/client/images";
if(!Number.isFinite(target)||target<0)throw Error("Invalid photo delivery budget");
const name=/^(round|oval|pear|marquise|emerald|princess|asscher|radiant|cushion|heart)-(pave|hiddenhalo|hiddenhalopave|halopave)$/;
const rows=[];
for(const model of await readdir(join(root,"ring-studio-v1"))){
  if(!name.test(model)||(selection&&model!==selection))continue;
  const folder=join(root,"ring-studio-v1",model);
  for(const f of await readdir(folder,{recursive:true,withFileTypes:true})){
    if(f.isFile()&&/-(front|profile|threequarter)\.webp$/.test(f.name))rows.push(join(f.parentPath,f.name));
  }
  rows.push(join(root,"catalogue-front-v1",model+".webp"));
}
const sizes=await Promise.all(rows.map(async file=>({file,size:(await stat(file)).size})));
sizes.sort((a,b)=>b.size-a.size);
function matches(master,decoded,w,h){
  let total=0,centre=0,all=0,focus=0,outliers=0;
  for(let y=1;y<h;y+=3)for(let x=1;x<w;x+=3){
    const i=3*(y*w+x);
    const e=((master[i]-decoded[i])**2+(master[i+1]-decoded[i+1])**2+(master[i+2]-decoded[i+2])**2)/3;
    total+=e;all++;
    if(x>=w*.24&&x<=w*.76&&y>=h*.20&&y<=h*.80){
      centre+=e;focus++;if(e>24**2)outliers++;
    }
  }
  return total/all<=13 && centre/focus<=28 && outliers/focus<=.004;
}
const allocated=n=>512*Math.ceil(n/512);
sharp.cache(false);sharp.concurrency(1);
let cursor=0,saved=0;
async function work(){
  while(saved<target&&cursor<sizes.length){
    const {file,size}=sizes[cursor++],original=await readFile(file.replace(/^dist\/client\//,"public/"));
    const {data,info}=await sharp(original).removeAlpha().toColourspace("srgb").raw().toBuffer({resolveWithObject:true});
    for(const quality of [60,71,80]){
      const image=await sharp(data,{raw:info}).webp({quality,effort:5,smartSubsample:true}).toBuffer();
      const gain=allocated(size)-allocated(image.length);
      if(gain<1024)break;
      const buffer=await sharp(image).removeAlpha().toColourspace("srgb").raw().toBuffer();
      if(!matches(data,buffer,info.width,info.height))continue;
      await writeFile(file,image);saved+=gain;break;
    }
  }
}
await Promise.all(Array.from({length:4},work));
console.log("Verified workshop photograph savings",saved);
