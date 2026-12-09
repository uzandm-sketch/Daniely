// Create lossless, per-cut delivery archives. Every output is round-tripped against
// its source arrays before any .bin is removed from the deployment copy.
import {mkdir, readFile, rm, writeFile} from "node:fs/promises";
import {resolve, join} from "node:path";
import {gzipSync, gunzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import {readFancyHaloArchive, unpackFancyHalo, predictProng} from "../lib/orbit/fancy-halo-decode.mjs";

const source = resolve("public/models/pendant-fancy-halo");
const destination = resolve(process.argv[2] ?? "dist/client/models/pendant-fancy-halo");
if (destination === source) throw new Error("The production pack must not replace authored meshes");
const details = JSON.parse(await readFile("lib/fancy-halo-geometry.json","utf8"));
await mkdir(destination, {recursive:true});

function nativeColumns(raw) {
  const data = raw[0] === 31 && raw[1] === 139 ? gunzipSync(raw) : raw;
  const format = data.toString("ascii",0,4);
  const nv=data.readUInt32LE(4), ni=data.readUInt32LE(8), ng=data.readUInt32LE(12);
  let off=16;
  function columns(rows, stride, kind) {
    const cols=[];
    for (let col=0; col<stride; col++) {
      const values=new Int32Array(rows);
      let acc=0;
      for (let i=0;i<rows;i++) {
        let value;
        if (format==="DN3Q") {
          acc=(acc + data[off+col*rows*2+i] + (data[off+(2*col+1)*rows+i] << 8)) & 65535;
          value=kind==="index" ? acc : (acc << 16) >> 16;
        } else if (format==="DN3D") {
          if (kind==="index") value=data.readUInt16LE(off+2*(stride*i+col));
          else {
            const scale=col>=3 ? 32767 : kind==="gold" ? 512 : 2048;
            const authored=data.readFloatLE(off+4*(stride*i+col));
            value=Math.round(authored*scale);
            if (Math.fround(value/scale)!==authored)
              throw new Error("Mesh outside the authored precision grid");
          }
        } else throw new Error("Unknown authored mesh format");
        if (kind==="gem" && col===2) value-=6758;
        if (kind !== "index" && (value < -32768 || value > 32767)) throw new Error("Coordinate overflow");
        values[i]=value;
      }
      cols.push(values);
    }
    off += rows*stride*(format==="DN3Q" || kind==="index" ? 2:4);
    if (format==="DN3D" && kind==="index") off=Math.ceil(off/4)*4;
    return cols;
  }
  const gold=columns(nv,6,"gold"), faces=columns(ni/3,3,"index"), stones=columns(ng,6,"gem");
  if (off!==data.length) throw new Error("Unexpected source byte count");
  return {nv,ni,ng,gold,faces,stones};
}

function deltaPlanes(values) {
  const out=Buffer.allocUnsafe(values.length*2);
  let previous=0;
  for (let i=0;i<values.length;i++) {
    const value=values[i], dx=value-previous;
    out[i]=dx & 255;
    out[i+values.length]=(dx >> 8) & 255;
    previous=value;
  }
  return out;
}

// Recover the local planar rotation from its horizontal shading normals. The
// predictor only reduces entropy; each component's exact integer error is stored.
function prongPose(base, copy) {
  let dot=0, cross=0;
  for (let i=0;i<base[0].length;i++) {
    dot+=base[3][i]*copy[3][i]+base[5][i]*copy[5][i];
    cross+=base[3][i]*copy[5][i]-base[5][i]*copy[3][i];
  }
  const norm=Math.hypot(dot,cross), unit=1048576;
  if (!norm) throw new Error("Cannot orient shared halo claw");
  const cosine=Math.round(unit*dot/norm), sine=Math.round(unit*cross/norm);
  let x=0, z=0;
  for (let i=0;i<base[0].length;i++) {
    x+=unit*copy[0][i] - (cosine*base[0][i]-sine*base[2][i]);
    z+=unit*copy[2][i] - (sine*base[0][i]+cosine*base[2][i]);
  }
  return [cosine,sine,Math.round(x/base[0].length),Math.round(z/base[0].length)];
}

async function buildCut(cut) {
  const groups=new Map(), dedup=new Map(), blocks=[], models={}, originals={};
  function intern(group, values) {
    const data=deltaPlanes(values);
    const digest=createHash("sha256").update(data).digest("hex");
    if (dedup.has(digest)) return dedup.get(digest);
    const id=blocks.length;
    dedup.set(digest,id);
    blocks.push([0,0,values.length]);
    if (!groups.has(group)) groups.set(group,[]);
    groups.get(group).push({id,data});
    return id;
  }
  for (const [weight, meta] of Object.entries(details[cut])) {
    for (const style of ["tight","open"]) {
      const name=style+"/"+weight;
      const bytes=await readFile(join(source,cut,name+".bin"));
      const raw=nativeColumns(bytes);
      const {nv,ni,ng}=raw;
      const rows={nv,ni,ng,metal:[],indices:[],gems:[]};
      const nt=meta.styles[style].stones;
      const nClaws=["pear","heart"].includes(cut)?3:4;
      let start=0;
      function add(target,key,columns,count) {
        target.push(columns.map((col,axis)=>intern(key+axis,col.subarray(start,start+count))));
        start+=count;
      }
      const part=(key,length)=>add(rows.metal,key,raw.gold,length);
      part("upper-rail",nt*256);part("rear-rail",3200);part("bearing",3840);
      for (let i=0;i<nClaws;i++) {part("bridge",216);part("prong",1698);}
      part("posts",8*216);
      const junctionBases=[];
      for (let bead=0;bead<nt*2;bead++) {
        const length=216;
        const coords=raw.gold.map(col=>col.subarray(start,start+length));
        if (bead<2) {
          junctionBases.push({index:rows.metal.length,coords});
          part("junction-prong",length);
          continue;
        }
        const base=junctionBases[bead%2];
        const pose=prongPose(base.coords,coords);
        const residuals=coords.map((col,axis)=>{
          const values=new Int32Array(length);
          for (let i=0;i<length;i++) {
            const offset=axis>=3 ? 3 : 0;
            const prediction=predictProng(pose,axis,base.coords[offset][i],base.coords[offset+1][i],base.coords[offset+2][i]);
            values[i]=col[i]-prediction;
          }
          return intern("junction-correction"+axis,values);
        });
        rows.metal.push({base:base.index,pose,residuals});
        start+=length;
      }
      if (start!==meta.styles[style].chainStartVertex) throw new Error("Metal layout mismatch "+cut+" "+name);
      part("chain",nv-start);
      start=0;add(rows.indices,"triangles",raw.faces,ni/3);
      start=0;add(rows.gems,"centre",raw.stones,meta.centralVertices);
      add(rows.gems,"melee",raw.stones,ng-meta.centralVertices);
      models[name]=rows;
      originals[name]=raw;
    }
  }
  const chunks=[];
  let offset=0;
  for (const entries of groups.values()) for (const plane of [0,1]) {
    for (const {id,data} of entries) {
      const length=data.length/2;
      blocks[id][plane]=offset;
      chunks.push(data.subarray(plane*length,(plane+1)*length));
      offset+=length;
    }
  }
  const json=Buffer.from(JSON.stringify({models,blocks}));
  const head=Buffer.alloc(8);
  head.write("FHC2",0);head.writeUInt32LE(json.length,4);
  const packed=gzipSync(Buffer.concat([head,json,...chunks]),{level:9});
  const archive=readFancyHaloArchive(gunzipSync(packed));
  for (const [key,original] of Object.entries(originals)) {
    const rebuilt=nativeColumns(Buffer.from(unpackFancyHalo(archive,key)));
    for (const part of ["gold","faces","stones"]) {
      for (const [j,col] of original[part].entries()) {
        if (!Buffer.from(col.buffer).equals(Buffer.from(rebuilt[part][j].buffer)))
          throw new Error("Delivery reconstruction mismatch "+cut+" "+key);
      }
    }
  }
  await writeFile(join(destination,cut+".pack"),packed);
  await rm(join(destination,cut),{recursive:true,force:true});
  return packed.length;
}
let total=0;
for (const cut of Object.keys(details)) total+=await buildCut(cut);
console.log("Verified all fancy halo mesh archives:",total,"bytes.");
