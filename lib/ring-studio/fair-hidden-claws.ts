import type {Mounting} from "../orbit/model";

const blend=(t:number)=>{t=Math.max(0,Math.min(1,t));return t*t*t*(10+t*(-15+6*t));};

// Each claw has its own vertical meridian. Register it to the halo rail, girdle
// and tip so pointed ends, corner claws and the heart cleft keep their own seats.
export function fairHiddenClaws(model:Mounting,groups:Map<number,number[]>,row:number,girdle:number,centre:Float32Array) {
  const metal=model.metal,indices=model.indices,from=model.clawIndexStart!;
  const triangles=new Map<number,number[]>(),owner=new Int32Array(metal.length/6);
  for(const [id,vertices] of groups){
    triangles.set(id,[]);
    for(const i of vertices)owner[i]=id;
  }
  for(let k=from;k<indices.length;k+=3)triangles.get(owner[indices[k]])!.push(k);
  const moved=new Uint8Array(metal.length/6),normals=new Float32Array(metal.length);
  for(const [id,vertices] of groups){
    const faces=triangles.get(id)!;
    let top=-Infinity,x=0,y=0;
    for(const i of vertices){
      const k=6*i,z=metal[k+2];top=Math.max(top,z);
      if(z>=girdle){x+=metal[k];y+=metal[k+1];}
    }
    const len=Math.hypot(x,y);if(!len||top<=girdle)continue;
    x/=len;y/=len;
    const bottom=row-.25,steps=80,dz=(top-bottom)/steps;
    const outer=new Float64Array(steps+1).fill(-Infinity),inner=new Float64Array(steps+1).fill(Infinity);
    for(const f of faces)for(let side=0;side<3;side++){
      const a=6*indices[f+side],b=6*indices[f+(side+1)%3],za=metal[a+2],zb=metal[b+2];
      if(za===zb)continue;
      const lo=Math.max(0,Math.ceil((Math.min(za,zb)-bottom)/dz));
      const hi=Math.min(steps,Math.floor((Math.max(za,zb)-bottom)/dz));
      const ra=x*metal[a]+y*metal[a+1],rb=x*metal[b]+y*metal[b+1];
      for(let j=lo;j<=hi;j++){
        const r=ra+(rb-ra)*(bottom+j*dz-za)/(zb-za);
        outer[j]=Math.max(outer[j],r);inner[j]=Math.min(inner[j],r);
      }
    }
    for(let j=0;j<=steps;j++)if(!Number.isFinite(outer[j])){
      outer[j]=j?outer[j-1]:outer[1];inner[j]=j?inner[j-1]:inner[1];
    }
    const gauge=outer[16]-inner[16];if(!(gauge>.1))continue;
    const relief=outer.map((r,j)=>{
      let sum=0,mass=0;
      const sigma=Math.max(2,Math.min(12,.25*gauge/dz));
      for(let k=Math.max(0,Math.floor(j-3*sigma));k<=Math.min(steps,Math.ceil(j+3*sigma));k++){
        const w=Math.exp(-.5*((j-k)/sigma)**2);mass+=w;sum+=w*outer[k];
      }
      const u=j/steps;
      return Math.max(-.13*gauge,Math.min(.07*gauge,sum/mass-r))-.047*gauge*Math.sin(Math.PI*u)**2;
    });
    // Keep complete bearing triangles stationary. These support planes enclose
    // the actual central stone, also at the pointed ends of asymmetric cuts.
    const slopes=[-3,-2,-1.4,-1,-.7,-.4,0,.4,.7,1,1.4,2,3];
    const supports=slopes.map(s=>{
      let h=-Infinity;
      for(let k=0;k<centre.length;k+=6)h=Math.max(h,x*centre[k]+y*centre[k+1]+s*(centre[k+2]-girdle));
      return h;
    });
    const clearance=new Float32Array(metal.length/6).fill(Infinity);
    for(const f of faces){
      const a=indices[f],b=indices[f+1],c=indices[f+2];
      if(Math.max(metal[a*6+2],metal[b*6+2],metal[c*6+2])<bottom)continue;
      const rad=[a,b,c].map(i=>x*metal[6*i]+y*metal[6*i+1]);
      const heights=[a,b,c].map(i=>metal[6*i+2]-girdle);
      let gap=-Infinity;
      for(let j=0;j<slopes.length;j++){
        const s=slopes[j];
        gap=Math.max(gap,(Math.min(rad[0]+s*heights[0],rad[1]+s*heights[1],rad[2]+s*heights[2])-supports[j])/Math.hypot(1,s));
      }
      for(const i of [a,b,c])clearance[i]=Math.min(clearance[i],gap);
    }
    for(const i of vertices){
      const k=i*6,t=(metal[k+2]-bottom)/dz;
      if(t<=0||t>=steps||clearance[i]<=.025)continue;
      const j=Math.floor(t),f=t-j;
      const out=outer[j]+f*(outer[j+1]-outer[j]),inn=inner[j]+f*(inner[j+1]-inner[j]);
      const r=x*metal[k]+y*metal[k+1],exterior=blend(((r-inn)/Math.max(.001,out-inn)-.24)/.64);
      const mask=exterior*blend(t/20)*blend((steps-t)/9)*blend((clearance[i]-.025)/(.18*gauge));
      const delta=mask*(relief[j]+f*(relief[j+1]-relief[j]));
      if(Math.abs(delta)<.000001)continue;
      metal[k]+=x*delta;metal[k+1]+=y*delta;moved[i]=1;
    }
  }
  for(let f=from;f<indices.length;f+=3){
    const a=indices[f]*6,b=indices[f+1]*6,c=indices[f+2]*6;
    const ax=metal[b]-metal[a],ay=metal[b+1]-metal[a+1],az=metal[b+2]-metal[a+2];
    const bx=metal[c]-metal[a],by=metal[c+1]-metal[a+1],bz=metal[c+2]-metal[a+2];
    const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
    for(const k of [a,b,c])if(moved[k/6]){
      const sign=nx*metal[k+3]+ny*metal[k+4]+nz*metal[k+5]<0?-1:1;
      normals[k]+=sign*nx;normals[k+1]+=sign*ny;normals[k+2]+=sign*nz;
    }
  }
  for(let i=model.clawVertexStart!;i<moved.length;i++)if(moved[i]){
    const k=6*i,n=Math.hypot(normals[k],normals[k+1],normals[k+2]);if(!n)continue;
    const x=.25*metal[k+3]+.75*normals[k]/n,y=.25*metal[k+4]+.75*normals[k+1]/n,z=.25*metal[k+5]+.75*normals[k+2]/n;
    const d=Math.hypot(x,y,z);metal[k+3]=x/d;metal[k+4]=y/d;metal[k+5]=z/d;
  }
}
