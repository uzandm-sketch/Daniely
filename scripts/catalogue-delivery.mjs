// Preserve the full production pipeline when source inputs change. Exact source
// matches can reuse the checked delivery encodings from the workshop build.
import {createHash} from "node:crypto";
import {mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, rmSync, writeFileSync, existsSync, statSync} from "node:fs";
import {join, dirname, relative} from "node:path";
import {gzipSync, gunzipSync} from "node:zlib";
import {spawn, spawnSync} from "node:child_process";

const roots = ["images", "material-masks", "models"];
const client = "dist/client";
function putDigest(hash, path, data) {
  hash.update(path).update("\0").update(digest(data)).update("\0");
}
const cache = "scripts/assets/catalogue-delivery";
const indexPath = join(cache, "index.json.gz");
const studio = "scripts/assets/ring-photo-cache";
const digest = data => createHash("sha256").update(data).digest("hex");

function filesIn(root) {
  const paths = [];
  for (const entry of readdirSync(root, {withFileTypes:true})) {
    const path = join(root, entry.name);
    if (path === cache || entry.name === "__pycache__") continue;
    if (entry.isFile()) paths.push(path);
    if (entry.isDirectory()) paths.push(...filesIn(path));
  }
  return paths;
}
function inputFingerprint() {
  const hash = createHash("sha256");
  const inputs = ["vite.config.ts", "package-lock.json", ...["public","lib","scripts"].flatMap(filesIn)];
  for (const path of inputs.sort()) {
    hash.update(path).update("\0").update(digest(readFileSync(path))).update("\0");
  }
  return hash.digest("hex");
}
function publishedFiles() {
  return roots.flatMap(root => filesIn(join(client,root))).map(path => relative(client,path)).sort();
}
function checkedPath(path) {
  if (typeof path !== "string" || !roots.includes(path.split("/")[0]) ||
      path.includes("\\") || path.split("/").some(part=>!part || part==="." || part==="..")) {
    throw Error("Invalid catalogue file path");
  }
  return path;
}
function packPath(name) {
  if (!/^[a-z0-9-]+\.pack$/.test(name)) throw Error("Invalid catalogue pack name");
  return join(name.startsWith("delivery-") ? cache : studio, name);
}
function restore(manifest) {
  const keep = new Set();
  for (const path of manifest.files) keep.add(checkedPath(path));
  const packs = new Map();
  for (const [name, hash, ranges] of manifest.packs) {
    const data = readFileSync(packPath(name));
    if (digest(data) !== hash) throw Error("Catalogue delivery checksum failed for " + name);
    for (const [path,offset,length] of ranges) {
      if (!keep.has(path) || !Number.isSafeInteger(offset) || !Number.isSafeInteger(length) ||
          offset<0 || length<=0 || offset+length>data.length || packs.has(path)) throw Error("Invalid catalogue span");
      packs.set(path, data.subarray(offset,offset+length));
    }
  }
  const checksum = createHash("sha256");
  for (const path of keep) {
    const destination = join(client,path);
    const data = packs.get(path);
    mkdirSync(dirname(destination),{recursive:true});
    const bytes = data ?? readFileSync(join("public",path));
    putDigest(checksum,path,bytes);
    writeFileSync(destination,bytes);
  }
  if (checksum.digest("hex")!==manifest.outputHash) throw Error("Restored catalogue checksum mismatch");
  for (const path of publishedFiles()) if (!keep.has(path)) rmSync(join(client,path));
  console.log("Restored",keep.size,"verified production catalogue assets.");
}
// Reuse verified spans across catalogue revisions. Updating one collection
// should only produce new pack data for its changed delivery encodings.
function reusableDeliverySlots(files, hashes) {
  const slots = new Map(), kept = new Set(), live = new Set(files);
  if (!existsSync(indexPath)) return {slots, kept};
  const previous = JSON.parse(gunzipSync(readFileSync(indexPath)));
  for (const [name, hash, ranges] of previous.packs) {
    if (!/^delivery-\d+\.pack$/.test(name)) continue;
    const pack = readFileSync(packPath(name));
    if (digest(pack) !== hash) throw Error("Catalogue delivery checksum failed for " + name);
    const matches = [];
    let bytes = 0;
    for (const [path, offset, length] of ranges) {
      if (!live.has(path)) continue;
      const destination = join(client, checkedPath(path));
      if (statSync(destination).size !== length) continue;
      const data = readFileSync(destination);
      if (!pack.subarray(offset, offset + length).equals(data)) continue;
      const master = join("public", path);
      if (existsSync(master) && readFileSync(master).equals(data)) continue;
      matches.push([path, {name, offset, length, hash:digest(data)}]);
      bytes += length;
    }
    // Compact mostly obsolete packs instead of retaining their dead ranges.
    if (bytes < pack.length * 0.75) continue;
    kept.add(name);
    hashes.set(name, hash);
    for (const [path, slot] of matches) slots.set(path, slot);
  }
  return {slots, kept};
}
function capture() {
  const fingerprint = inputFingerprint();
  const files = publishedFiles();
  const hashes = new Map();
  const {slots, kept} = reusableDeliverySlots(files, hashes);
  const {models} = JSON.parse(readFileSync(join(studio,"index.json")));
  for (const [model,{spans}] of Object.entries(models)) {
    if (!spans.length) continue;
    const name = model+".pack";
    const data = readFileSync(packPath(name));
    hashes.set(name,digest(data));
    for (const [path,offset,length] of spans) {
      const id = "images/ring-studio-v1/"+model+"/"+path;
      if (!slots.has(id)) slots.set(id,{name,offset,length,hash:digest(data.subarray(offset,offset+length))});
    }
  }
  mkdirSync(cache,{recursive:true});
  const spans = new Map();
  const previousNames = new Set(readdirSync(cache));
  let number=0, written=0, size=0, parts=[];
  const name = () => {
    while (previousNames.has("delivery-"+number+".pack")) number++;
    return "delivery-"+number+".pack";
  };
  function flush() {
    if (!parts.length) return;
    const pack = Buffer.concat(parts);
    writeFileSync(packPath(name()),pack);
    hashes.set(name(),digest(pack));
    number++; written++; size=0; parts=[];
  }
  function add(pack,path,offset,length) {
    if (!spans.has(pack)) spans.set(pack,[]);
    spans.get(pack).push([path,offset,length]);
  }
  const checksum = createHash("sha256");
  for (const path of files) {
    const output = readFileSync(join(client,path));
    putDigest(checksum,path,output);
    const master = join("public",path);
    if (existsSync(master) && output.equals(readFileSync(master))) continue;
    const slot = slots.get(path);
    if (slot && slot.hash===digest(output)) {
      add(slot.name,path,slot.offset,slot.length);
    } else {
      if (size+output.length>8*1024**2) flush();
      add(name(),path,size,output.length);
      parts.push(output); size+=output.length;
    }
  }
  flush();
  const packs = [...spans].map(([name,ranges])=>[name,hashes.get(name),ranges]);
  const manifest = {fingerprint,files,packs,outputHash:checksum.digest("hex")};
  const temporaryIndex = indexPath+"."+process.pid+".tmp";
  writeFileSync(temporaryIndex,gzipSync(JSON.stringify(manifest),{level:9}));
  renameSync(temporaryIndex,indexPath);
  for (const f of readdirSync(cache)) {
    if (/^delivery-\d+\.pack$/.test(f) && !spans.has(f)) rmSync(join(cache,f));
  }
  console.log("Saved",files.length,"verified catalogue files with",kept.size,"reused delivery packs and",written,"new packs");
}
function build() {
  if (existsSync(indexPath)) {
    const manifest = JSON.parse(gunzipSync(readFileSync(indexPath)));
    if (manifest.fingerprint===inputFingerprint()) {restore(manifest); return;}
  }
  for (const args of [
    ["--import","tsx","scripts/pack-ring-photos.mjs"],
    ["scripts/pack-oval-halo-photos.mjs"],["scripts/pack-ring-meshes.mjs"],
    ["scripts/pack-fancy-halo-models.mjs"],["scripts/apply-mesh-copy-plans.mjs","dist/client/models"],
    ["--import","tsx","scripts/profile-studio/prune.mjs"],["scripts/fit-delivery-photos.mjs"],
    ["scripts/reclaim-delivery-headroom.mjs"],["scripts/reclaim-delivery-headroom.mjs","--studio"],
    ["scripts/worn-studio.mjs"],["scripts/pack-registered-hands.mjs","dist/client/images/ring-studio-v1","24"],
    ["scripts/fit-ring-studio-delivery.mjs"],
  ]) {
    const run = spawnSync(process.execPath,args,{stdio:"inherit"});
    if (run.error) throw run.error;
    if (run.status!==0) process.exit(run.status??1);
  }
  const compact=spawnSync("python3",["scripts/compact-model-streams.py","dist/client/models","dist/client/images/ring-ogive-v1"],{stdio:"inherit"});
  if (compact.error?.code!=="ENOENT" && (compact.error || compact.status!==0)) {
    throw compact.error ?? Error("Studio mesh packing failed");
  }
}
// Measure the complete framework build, including its Worker and fonts. Allow
// 256 KiB for deployment metadata, tar end blocks and long directory names.
async function archiveUsage() {
  const sizes = {};
  for (const entry of readdirSync("dist", {recursive:true,withFileTypes:true})) {
    const file = join(entry.parentPath,entry.name);
    const dir = relative("dist",file).split("/").slice(0,2).join("/");
    const content = entry.isFile() ? 512*Math.ceil(statSync(file).size/512) : 0;
    sizes[dir]=(sizes[dir] ?? 0)+1536+content;
  }
  const allowance=256*1024;
  const estimate=allowance+Object.values(sizes).reduce((a,b)=>a+b,0);
  if (estimate<=256*1024**2) return {total:estimate,sizes};
  // The uploader packages with system tar. Count that expanded stream before
  // re-encoding any photographs: ordinary short paths need only one header.
  const measured=await new Promise(resolve=>{
    const archive=spawn("tar",["-cf","-","dist"],{stdio:["ignore","pipe","ignore"]});
    let bytes=0;
    archive.stdout.on("data",chunk=>{bytes+=chunk.length;});
    archive.once("error",()=>resolve(null));
    archive.once("close",code=>resolve(code===0 && bytes>0 ? bytes : null));
  });
  return {total:measured===null ? estimate : measured+allowance,sizes};
}
async function fitFullArchive() {
  // JavaScript source maps support local debugging. The production Worker
  // and all browser modules are self-contained after bundle-worker.
  for (const path of filesIn("dist")) if (path.endsWith(".js.map") || path.endsWith(".css.map")) rmSync(path);
  // A framework copy can leave empty authoring directories after restoration.
  // Visit children first so the archive reflects only the published media tree.
  for (const root of roots) {
    const directory = join(client, root);
    const paths = readdirSync(directory, {recursive:true, withFileTypes:true})
      .filter(entry => entry.isDirectory()).map(entry => join(entry.parentPath, entry.name));
    for (const path of paths.sort((a,b) => b.length - a.length)) {
      if (!readdirSync(path).length) rmdirSync(path);
    }
  }
  const before=await archiveUsage();
  const excess=before.total-256*1024**2;
  if (excess>0) {
    const workshop=spawnSync(process.execPath,["scripts/fit-workshop-photos.mjs",String(excess)],{stdio:"inherit"});
    if(workshop.error || workshop.status!==0)throw workshop.error ?? Error("Workshop photo fit failed");
  }
  const remaining=excess>0 ? (await archiveUsage()).total-256*1024**2 : 0;
  if (remaining>0) {
    const args=["scripts/reclaim-delivery-headroom.mjs","--studio","--extra",String(remaining)];
    const run=spawnSync(process.execPath,args,{stdio:"inherit"});
    if (run.error) throw run.error;
    if (run.status!==0) process.exit(run.status??1);
  }
  const after=excess>0 ? await archiveUsage() : before;
  console.log("Expanded release estimate in bytes, including PAX and runtime",after.total);
  if (after.total>256*1024**2) {
    const largest=Object.entries(after.sizes).sort((a,b)=>b[1]-a[1]).slice(0,12);
    throw Error("Expanded delivery still over budget: "+after.total+" bytes, "+JSON.stringify(largest));
  }
}
if (process.argv.includes("--fit-archive")) await fitFullArchive();
else if (process.argv.includes("--capture")) capture();
else build();
