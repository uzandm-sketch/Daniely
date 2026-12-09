// Measure the catalogue meshes used by both the configurator and its quotation validator.
import {readFileSync,writeFileSync,readdirSync} from "node:fs";
import {readMounting} from "../lib/orbit/model";
import {metalComponents} from "../lib/ring-studio/metal-components";
const root="public/models/solitaires-v1", table:Record<string,Record<string,{halfHead:number;volume:number}>>={};
for (const cut of readdirSync(root).sort()) {
  const weights=table[cut]={} as typeof table[string];
  for (const file of readdirSync(root+"/"+cut).filter(name=>name.endsWith(".bin"))) {
    const bytes=readFileSync(root+"/"+cut+"/"+file);
    const m=readMounting(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer);
    const {groups,links}=metalComponents(m);
    let halfHead=0;
    for(const {lo,hi} of groups.values()) if(lo[2]>0) halfHead=Math.max(halfHead,-lo[0],hi[0]);
    for(let i=0;i<m.diamond.length;i+=6) halfHead=Math.max(halfHead,Math.abs(m.diamond[i]));
    const volumes=new Map<number,number>();
    const v=m.metal;
    for(let i=0;i<m.indices.length;i+=3){
      const a=m.indices[i]*6,b=m.indices[i+1]*6,c=m.indices[i+2]*6,id=links[m.indices[i]];
      const det=v[a]*(v[b+1]*v[c+2]-v[b+2]*v[c+1])+v[a+1]*(v[b+2]*v[c]-v[b]*v[c+2])+v[a+2]*(v[b]*v[c+1]-v[b+1]*v[c]);
      volumes.set(id,(volumes.get(id)??0)+det/6);
    }
    const volume=[...volumes.values()].reduce((sum,value)=>sum+Math.abs(value),0);
    weights[String(parseInt(file)/100)]={halfHead:Math.ceil(halfHead*100)/100,volume:Math.round(volume*100)/100};
  }
}
writeFileSync("lib/creator-mountings.json",JSON.stringify(table,null,2)+"\n");
