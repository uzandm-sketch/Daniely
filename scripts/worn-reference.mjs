// The original round photograph defines the hand, scale, shoulders and studio light.
import sharp from "sharp";

export const registration={size:1254,x:510,y:558,roll:.346,pixelsPerMm:22};
const metals=["yellow","white","rose"];
const {size,x:cx,y:cy,roll}=registration;
const cs=Math.cos(roll),sn=Math.sin(roll);
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};

const index=(u,v)=>3*(size*Math.round(cy+sn*u+cs*v)+Math.round(cx+cs*u-sn*v));
export async function referencePlates(width) {
  return Promise.all(metals.map(async metal=>{
    const photograph=await sharp("public/images/9434/100/studio/"+metal+"-worn.webp").resize(size,size).removeAlpha().raw().toBuffer();
    const plain=Buffer.from(photograph), clear=Buffer.from(photograph);
    for(let y=423;y<701;y++)for(let x=294;x<725;x++){
      const dx=x-cx,dy=y-cy,u=cs*dx+sn*dy,v=cs*dy-sn*dx;
      const radius=Math.hypot(u,(v-4)*.96);
      const head=smooth((106-radius)/16);
      const end=u<0?191:177;
      const band=smooth((end-Math.abs(u))/22)*smooth((44-Math.abs(v-5))/14);
      if(!head&&!band)continue;
      const extent=42+68*smooth((119-Math.abs(u))/38);
      const fraction=smooth((v+extent)/(2*extent));
      const up=index(u+.04*(v+extent),-extent),down=index(u+.04*(v-extent),extent);
      const blend=smooth((u+88)/176);
      const left=index(-100-.06*u,v), right=index(100+.06*u,v);
      const shank=smooth((37-Math.abs(v-1))/13);
      const k=3*(y*size+x);
      for(let c=0;c<3;c++){
        const skin=photograph[up+c]*(1-fraction)+photograph[down+c]*fraction;
        const bridge=photograph[left+c]*(1-blend)+photograph[right+c]*blend;
        plain[k+c]+=head*((skin*(1-shank)+bridge*shank)-photograph[k+c]);
        clear[k+c]+=Math.max(head,band)*(skin-photograph[k+c]);
      }
    }
    const resize=b=>sharp(b,{raw:{width:size,height:size,channels:3}}).resize(width,width).raw().toBuffer();
    return {plain:await resize(plain),clear:await resize(clear)};
  }));
}

export function crownHeight(stone) {
  let left=Infinity,height=0;
  for(let i=0;i<stone.length;i+=6)if(stone[i]<left){left=stone[i];height=stone[i+2];}
  return height;
}
// Sample the photographed polish along the dome of a claw, letting the source
// surface normal and the actual curved silhouette describe each individual tip.
const polished=[
  [[55,31,16],[127,80,41],[198,155,96],[239,207,155],[255,248,221]],
  [[36,35,33],[98,89,80],[165,158,151],[215,214,209],[253,251,247]],
  [[65,31,24],[144,86,68],[208,153,133],[246,207,187],[255,244,226]],
];
export function tipReflectance(rx,ry,rz) {
  const t=.62*rx+.68*ry+.38*rz;
  const bright=Math.exp(-((t-.35)**2)/.115);
  const dark=Math.exp(-((t+.16)**2)/.020);
  return Math.max(0,Math.min(255,143+112*bright-116*dark+12*rz));
}
export function photographTip(value,metal,rgba,i) {
  const ramp=polished[metal],p=value/255*3.999,j=Math.floor(p),t=p-j;
  for(let c=0;c<3;c++)rgba[i+c]=ramp[j][c]*(1-t)+ramp[j+1][c]*t;
}

// Locate the individual tips on the setting supplied for this specific cut/weight.
export function clawSeats(base) {
  const height=crownHeight(base.diamond), groups=[], girdle=[];
  for(let i=0;i<base.metal.length;i+=6) {
    if(base.metal[i+2]<height+.12)continue;
    const x=base.metal[i],y=base.metal[i+1];
    const a=Math.atan2(y,x);
    let group=groups.find(g=>Math.cos(a-Math.atan2(g.y,g.x))>.984);
    if(!group){group={x:0,y:0,n:0};groups.push(group);}
    group.x+=x;group.y+=y;group.n++;
  }
  for(let i=0;i<base.diamond.length;i+=6) {
    if(Math.abs(base.diamond[i+2]-height)>.24)continue;
    const x=base.diamond[i],y=base.diamond[i+1];
    girdle.push({a:Math.atan2(y,x),x,y});
  }
  girdle.sort((a,b)=>a.a-b.a);
  // A broad corner seat may have two separately tessellated flanks. Combine
  // patches that finish on the same corner before placing the polished toe.
  const seats=[];
  for(const g of groups.filter(g=>g.n>=3)) {
    const previous=seats.find(s=>Math.cos(Math.atan2(s.y,s.x)-Math.atan2(g.y,g.x))>.963);
    if(previous){previous.x+=g.x;previous.y+=g.y;previous.n+=g.n;}
    else seats.push(g);
  }
  return seats.map(g=>{
    const x=g.x/g.n,y=g.y/g.n,a=Math.atan2(y,x),dx=Math.cos(a),dy=Math.sin(a);
    const j=girdle.findIndex(pt=>pt.a>=a), end=j<0?0:j;
    const b=girdle[end],p=girdle[(end+girdle.length-1)%girdle.length];
    const ex=b.x-p.x,ey=b.y-p.y,den=dx*ey-dy*ex;
    const rad=Math.abs(den)>1e-6?(p.x*ey-p.y*ex)/den:Math.hypot(p.x,p.y);
    return {x,y,tx:dx*(rad+.06),ty:dy*(rad+.06)};
  });
}

const capPath='<svg width="41" height="41" xmlns="http://www.w3.org/2000/svg"><path fill="white" d="M 35.2 30.5 Q 31.1 30 23.1 24.5 Q 13.2 17.5 15.4 10.9 Q 16.2 5.0 22.0 3.5 Q 27.8 1.7 32.8 8.1 Q 37.5 14.1 36.5 22.1 Q 36.3 27.8 35.2 30.5 Z"/></svg>';
export async function clawFinishes() {
  const alpha=await sharp(Buffer.from(capPath)).extractChannel("alpha").raw().toBuffer();
  return Promise.all(metals.map(async metal=>({
    rgb:await sharp("public/images/9434/100/studio/"+metal+"-worn.webp")
      .extract({left:448,top:475,width:41,height:41}).removeAlpha().raw().toBuffer(),
    alpha,
  })));
}
export function placeClaws(rgb,width,pose,cap) {
  const {b,k,x,y,seat,seats}=pose;
  for(const tip of seats){
    const px=width*(x+k*(tip.tx*b[0]+tip.ty*b[1]+seat*b[2]));
    const py=width*(y-k*(tip.tx*b[3]+tip.ty*b[4]+seat*b[5]));
    const vx=-(tip.tx*b[0]+tip.ty*b[1]),vy=tip.tx*b[3]+tip.ty*b[4];
    const len=Math.hypot(vx,vy),fx=vx/len,fy=vy/len;
    const scale=width/1254*.98;
    for(let row=Math.floor(py-24*scale);row<=py+24*scale;row++){
      for(let col=Math.floor(px-24*scale);col<=px+24*scale;col++){
        const dx=(col+.5-px)/scale,dy=(row+.5-py)/scale,along=dx*fx+dy*fy,cross=-dx*fy+dy*fx;
        const sx=26+.56*along-.8285*cross,sy=17+.8285*along+.56*cross;
        if(sx<0||sy<0||sx>=40||sy>=40)continue;
        const xx=Math.floor(sx),yy=Math.floor(sy),ax=sx-xx,ay=sy-yy;
        const id=yy*41+xx,src=[id,id+1,id+41,id+42],weights=[(1-ax)*(1-ay),ax*(1-ay),(1-ax)*ay,ax*ay];
        const out=3*(row*width+col);
        let opacity=0;const colour=[0,0,0];
        for(let i=0;i<4;i++){
          const a=weights[i]*cap.alpha[src[i]]/255;opacity+=a;
          for(let c=0;c<3;c++)colour[c]+=a*cap.rgb[3*src[i]+c];
        }
        for(let c=0;c<3;c++)rgb[out+c]=Math.round(rgb[out+c]*(1-opacity)+colour[c]);
      }
    }
  }
}
