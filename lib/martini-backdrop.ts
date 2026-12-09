// sRGB stops of the studio photograph of the round Martini stud, no. 205.
export const martiniTop = [249, 246, 243] as const;
export const martiniBottom = [238, 233, 230] as const;
export const martiniGradient = "linear-gradient(180deg, #f9f6f3, #eee9e6)";

export function fillMartiniStudio(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const paint = ctx.createLinearGradient(0, 0, 0, height);
  paint.addColorStop(0, "#f9f6f3");
  paint.addColorStop(1, "#eee9e6");
  ctx.fillStyle = paint;
  ctx.fillRect(0, 0, width, height);
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const median = (values: number[]) => values.sort((a,b) => a-b)[values.length >> 1];

// Sample both outer margins at several heights. A median across a wide patch
// ignores chain links or shoulders entering the frame from the sides.
function paperSamples(data: Uint8ClampedArray, width: number, height: number) {
  const rows = 13;
  const samples = new Float32Array(rows * 6);
  for (let row = 0; row < rows; row++) {
    for (let side = 0; side < 2; side++) {
      const values: number[][] = [[], [], []];
      for (let j = -5; j <= 5; j++) for (let k = 0; k < 10; k++) {
        const y = Math.round(clamp(row/(rows-1) + j*.009) * (height-1));
        const x = Math.round((side ? 1-(k+.3)*.009 : (k+.3)*.009) * (width-1));
        const i = 4*(y*width+x);
        for (let c = 0; c < 3; c++) values[c].push(data[i+c]);
      }
      for (let c = 0; c < 3; c++) samples[row*6+side*3+c] = median(values[c]);
    }
  }
  // Interpolate across a narrow band occupied by an edge-to-edge shank.
  const stable = samples.slice();
  for (let i=6; i<samples.length-6; i++) stable[i] = median([samples[i-6],samples[i],samples[i+6]]);
  return stable;
}

function rowPaper(samples: Float32Array, y: number, out: Float32Array) {
  const pos = y * (samples.length/6-1), start = Math.floor(pos)*6;
  const next = Math.min(start+6, samples.length-6), t=pos%1;
  for (let c=0; c<6; c++) out[c] = samples[start+c]*(1-t)+samples[next+c]*t;
}

function difference(r:number, g:number, b:number) {
  return Math.max(Math.abs((r+2*g+b)*.25),1.8*Math.abs(r-g),1.8*Math.abs(g-b),1.25*Math.abs(r-b));
}

// Connected quiet areas can be paper inside a ring, between prongs, or inside
// a necklace. Isolated specular highlights remain part of the jewel.
export function applyMartiniBackdrop(data: Uint8ClampedArray, width: number, height: number) {
  const samples = paperSamples(data,width,height), row = new Float32Array(6);
  const scale = Math.min(1,320/Math.max(width,height));
  const w=Math.max(1,Math.round(width*scale)), h=Math.max(1,Math.round(height*scale));
  const cells = new Uint8Array(w*h), queue = new Int32Array(w*h);
  const noise: number[]=[];
  for(let y=0;y<h;y++){
    const fy=y/Math.max(1,h-1);
    rowPaper(samples,fy,row);
    for(let x=0;x<w;x++){
      const fx=x/Math.max(1,w-1), i=4*(Math.round(fy*(height-1))*width+Math.round(fx*(width-1)));
      const d=difference(data[i]-row[0]-(row[3]-row[0])*fx,data[i+1]-row[1]-(row[4]-row[1])*fx,data[i+2]-row[2]-(row[5]-row[2])*fx);
      cells[y*w+x]=Math.min(250,Math.round(d));
      if(x<.04*w || x>.96*w) noise.push(d);
    }
  }
  noise.sort((a,b)=>a-b);
  const texture=Math.min(26,noise[Math.floor(noise.length*.85)]??0);
  const quiet=5+texture, limit=quiet+12;
  for(let p=0;p<cells.length;p++)cells[p]=cells[p]<=limit?1:0;
  const minArea=Math.max(5,Math.round(w*h*.00018));
  for(let seed=0;seed<cells.length;seed++){
    if(cells[seed]!==1)continue;
    let count=1;queue[0]=seed;cells[seed]=2;
    for(let head=0;head<count;head++){
      const p=queue[head], x=p%w;
      if(x>0 && cells[p-1]===1){cells[p-1]=2;queue[count++]=p-1;}
      if(x+1<w && cells[p+1]===1){cells[p+1]=2;queue[count++]=p+1;}
      if(p>=w && cells[p-w]===1){cells[p-w]=2;queue[count++]=p-w;}
      if(p+w<cells.length && cells[p+w]===1){cells[p+w]=2;queue[count++]=p+w;}
    }
    if(count<minArea)for(let j=0;j<count;j++)cells[queue[j]]=0;
  }
  // Feather the coarse connectivity mask. The native-resolution colour test
  // below preserves the thin chain wires, facet edges and polished prongs.
  const cover=new Float32Array(cells.length);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const p=y*w+x;let sum=0,n=0;
    for(let v=Math.max(0,y-1);v<=Math.min(h-1,y+1);v++)
      for(let u=Math.max(0,x-1);u<=Math.min(w-1,x+1);u++){sum+=cells[v*w+u];n++;}
    cover[p]=Math.min(1,sum/n*.85);
  }
  for(let y=0;y<height;y++){
    const fy=y/Math.max(1,height-1), gy=fy*(h-1), iy=Math.floor(gy), ny=Math.min(iy+1,h-1);
    rowPaper(samples,fy,row);
    const tr=martiniTop[0]+fy*(martiniBottom[0]-martiniTop[0]);
    const tg=martiniTop[1]+fy*(martiniBottom[1]-martiniTop[1]);
    const tb=martiniTop[2]+fy*(martiniBottom[2]-martiniTop[2]);
    for(let x=0;x<width;x++){
      const fx=x/Math.max(1,width-1), gx=fx*(w-1), ix=Math.floor(gx), nx=Math.min(ix+1,w-1);
      const a=gx-ix,b=gy-iy;
      const region=(1-b)*((1-a)*cover[iy*w+ix]+a*cover[iy*w+nx])+b*((1-a)*cover[ny*w+ix]+a*cover[ny*w+nx]);
      const i=4*(y*width+x), alpha=data[i+3]/255;
      const dr=data[i]-row[0]-(row[3]-row[0])*fx, dg=data[i+1]-row[1]-(row[4]-row[1])*fx, db=data[i+2]-row[2]-(row[5]-row[2])*fx;
      const d=difference(dr,dg,db);
      const mix=alpha*region*clamp((limit+12-d)/17);
      // The penumbra is neutral and locally darker than the surrounding paper.
      const shade=Math.min(0,(dr+2*dg+db)*.25+quiet);
      const keep=alpha-mix;
      data[i]=data[i]*keep+tr*(1-keep)+mix*shade;
      data[i+1]=data[i+1]*keep+tg*(1-keep)+mix*shade;
      data[i+2]=data[i+2]*keep+tb*(1-keep)+mix*shade;
      data[i+3]=255;
    }
  }
}
