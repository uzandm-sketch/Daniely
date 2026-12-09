// These studio masks trace the photographed person and clothing at the original
// camera registration. White selects visible decor, including the spaces between
// fingers. The pendant-on-velvet sessions have no entries.
import {gunzipSync} from "node:zlib";
import {readFile,writeFile,stat} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import sharp from "sharp";

let library;
function exposures(){
  return library??=readFile(new URL("./assets/worn-studio-masks.json.gz",import.meta.url))
    .then(bytes=>JSON.parse(gunzipSync(bytes)));
}

async function render(file,mask){
  const original=await readFile(file);
  const {data,info}=await sharp(original).toColourspace("srgb").removeAlpha().raw().toBuffer({resolveWithObject:true});
  const {width,height}=info;
  const alpha=await sharp(Buffer.from(mask,"base64")).resize(width,height,{fit:"fill"}).greyscale().raw().toBuffer();
  for(let y=0;y<height;y++){
    const t=y/Math.max(1,height-1);
    const r=249-11*t,g=246-13*t,b=243-13*t;
    for(let x=0;x<width;x++){
      const p=y*width+x, w=alpha[p]/255;
      if(!w)continue;
      const i=p*3;
      data[i]=Math.round(data[i]*(1-w)+r*w);
      data[i+1]=Math.round(data[i+1]*(1-w)+g*w);
      data[i+2]=Math.round(data[i+2]*(1-w)+b*w);
    }
  }
  const encode=quality=>{
    const result=sharp(data,{raw:{width,height,channels:3}});
    return file.endsWith(".avif")?result.avif({quality,effort:4,chromaSubsampling:"4:4:4"}).toBuffer():
      result.webp({quality,alphaQuality:100,effort:4,smartSubsample:true}).toBuffer();
  };
  const target=original.length*1.025+256;
  let result=await encode(file.endsWith(".avif")?66:83);
  if(result.length>target && file.includes("/ring-studio-v1/")){
    const compact=await encode(72);
    if(compact.length<result.length)result=compact;
  }
  return result;
}

// In development serve the same composited photographs as the production build.
export function wornStudioPreview(){
  return {name:"daniely-worn-studio",apply:"serve",configureServer(server){
    const cache=new Map();
    server.middlewares.use(async(req,res,next)=>{
      const path=req.url?.split("?")[0];
      if(!path?.startsWith("/images/"))return next();
      try{
        const {paths,masks}=await exposures();
        if(!Object.hasOwn(paths,path))return next();
        const file=join(server.config.root,"public",path);
        const key=path+":"+(await stat(file)).mtimeMs;
        let image=cache.get(key);
        if(!image){
          image=render(file,masks[paths[path]]).catch(err=>{cache.delete(key);throw err;});
          if(cache.size>=18)cache.delete(cache.keys().next().value);
          cache.set(key,image);
        }
        res.setHeader("Content-Type",path.endsWith(".avif")?"image/avif":"image/webp");
        res.end(await image);
      }catch(err){next(err);}
    });
  }};
}

async function packagePhotos(){
  const root="dist/client", {paths,masks}=await exposures();
  const entries=Object.entries(paths);
  let cursor=0,changed=0,bytes=0;
  sharp.cache(false);sharp.concurrency(1);
  async function work(){
    while(cursor<entries.length){
      const [path,index]=entries[cursor++],file=join(root,path);
      let size;
      try{size=(await stat(file)).size;}catch(err){if(err.code==="ENOENT")continue;throw err;}
      const output=await render(file,masks[index]);
      await writeFile(file,output);
      bytes+=output.length-size;changed++;
    }
  }
  await Promise.all(Array.from({length:4},work));
  console.log("Martini backgrounds on "+changed+" worn photographs. Byte delta: "+bytes);
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url)await packagePhotos();
