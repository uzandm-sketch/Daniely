import {SettingBuilder, type Vec3} from "./ring-studio/builder";
import shapes from "./fancy-half-facets.json";
import ogive from "./demi-tour-ogive-tip.json";
import type {straightHalfLayout, FancySeat} from "./fancy-half-layout";

const tau = 2 * Math.PI;
const ringCentreZ = 3.3;
type Layout = ReturnType<typeof straightHalfLayout>;
type Stock = {side: number; width: number; low: number; high: number; bevel: number};
const at = (angle: number, radius: number, y: number): Vec3 =>
  [Math.sin(angle) * radius, y, ringCentreZ + Math.cos(angle) * radius];

// Sweep a rounded rectangular section round the finger. The cross section may
// change through the shoulders; its longitudinal derivative corrects the normals.
function bandStock(b: SettingBuilder, from: number, to: number, section: (a: number) => Stock) {
  const points: Vec3[] = [], normals: Vec3[] = [], indices: number[] = [];
  const profile: [number,number,number,number][] = [];
  for (let q = 0; q < 4; q++) for (let k = 0; k <= 4; k++) {
    const a = (q + k/4) * Math.PI/2;
    profile.push([q === 0 || q === 3 ? 1 : -1, q < 2 ? 1 : -1, Math.cos(a), Math.sin(a)]);
  }
  const edge = (s: Stock, i: number) => {
    const [sy, sr, cy, cr] = profile[i];
    const bevel = Math.min(s.bevel, s.width * .495, (s.high - s.low) * .495);
    return [s.side + sy*(s.width/2-bevel) + cy*bevel,
      (s.high+s.low)/2 + sr*((s.high-s.low)/2-bevel) + cr*bevel];
  };
  const steps = Math.max(4,Math.ceil((to-from)*32)), n = profile.length;
  for (let j = 0; j <= steps; j++) {
    const a = from + (to-from)*j/steps, cs=Math.cos(a), sn=Math.sin(a);
    const eps = .00002, left = section(a-eps), right = section(a+eps), shape = section(a);
    for (let k = 0; k < n; k++) {
      const [y,r]=edge(shape,k), [ly,lr]=edge(left,k), [ry,rr]=edge(right,k);
      const ny=profile[k][2], nr=profile[k][3];
      const nt=-(ny*(ry-ly)+nr*(rr-lr))/(2*eps*r), length=Math.hypot(nt,ny,nr);
      points.push(at(a,r,y)); normals.push([(nr*sn+nt*cs)/length,ny/length,(nr*cs-nt*sn)/length]);
      if (j < steps) {
        const p=j*n+k, q=j*n+(k+1)%n;
        indices.push(p,q,q+n,p,q+n,p+n);
      }
    }
  }
  for (const [end, sign] of [[0,-1],[steps,1]]) {
    const a = end===0 ? from : to, offset = points.length;
    const normal: Vec3 = [sign*Math.cos(a),0,-sign*Math.sin(a)];
    for (let i=0;i<n;i++) { points.push(points[end*n+i]); normals.push(normal); }
    for (let i=1;i<n-1;i++)
      if (sign===1) indices.push(offset,offset+i,offset+i+1);
      else indices.push(offset,offset+i+1,offset+i);
  }
  b.metalMesh(points,normals,indices);
}

function shoulderStock(b:SettingBuilder,finger:number,end:number,width:number,high:number) {
  const start=end-.012, finish=tau-start;
  bandStock(b,start,finish,a=>{
    const t=Math.min(1,Math.max(0,Math.min(a-start,finish-a)/.43));
    const blend=t*t*(3-2*t);
    return {side:0,width:width+(2.05-width)*blend,low:finger,
      high:high+(finger+1.30-high)*blend,bevel:.22};
  });
}

function local(angle:number,radius:number,x:number,y:number,z:number):Vec3 {
  const sn=Math.sin(angle),cs=Math.cos(angle);
  return [x*cs+(radius+z)*sn,y,ringCentreZ+(radius+z)*cs-x*sn];
}

// The same polished tip as the reference solitaire, reduced to the actual wire
// size of each small independent claw. Lower stem and girdle support stay separate.
function foldedTip(b:SettingBuilder,pt:(x:number,y:number,z:number)=>Vec3,x:number,y:number,stock:number) {
  const radius=Math.hypot(x,y),outX=x/radius,outY=y/radius;
  const points:Vec3[]=[],normals:Vec3[]=[];
  const origin=pt(0,0,0);
  for(let i=0;i<ogive.points.length;i+=3){
    const radial=ogive.points[i]*stock/.668/1000;
    const cross=ogive.points[i+1]*stock/.538/1000;
    const z=(ogive.points[i+2]/1000+.55)*stock/.61-.10;
    points.push(pt(x+outX*radial-outY*cross,y+outY*radial+outX*cross,z));
    // Inverse-transpose of the fitted cross section, in the stone's own plane.
    const nr=ogive.normals[i]*.668,nt=ogive.normals[i+1]*.538,nz=ogive.normals[i+2]*.61;
    const length=Math.hypot(nr,nt,nz);
    const n=pt((outX*nr-outY*nt)/length,(outY*nr+outX*nt)/length,nz/length);
    normals.push([n[0]-origin[0],n[1]-origin[1],n[2]-origin[2]]);
  }
  b.metalMesh(points,normals,ogive.indices);
}

function pearClaws(b:SettingBuilder,stone:FancySeat,radius:number,lower:number,side:number) {
  // The tip of the studio pear is at -Y. Rotate the basket, the scoop-ended
  // V and the two ball claws with the stone to retain true opposite settings.
  const turn=stone.reversed?-1:1;
  const pt=(x:number,y:number,z:number)=>local(stone.angle,radius,turn*x,turn*y,z);
  const base=(x:number,y:number)=>at(stone.angle+turn*x/radius,lower,turn*y);
  const apex=pt(0,-2.06,.055);
  const wing=(sx:number)=>pt(sx*.255,-1.70,.105);
  b.tube([wing(-1),pt(-.13,-1.91,.085),apex,pt(.13,-1.91,.085),wing(1)],.126,false,14);
  for(const sx of [-1,1]){
    b.bead(wing(sx),.126);
    b.tube([base(sx*.33,-side),pt(sx*.27,-1.48,-.77),pt(sx*.15,-1.91,-.30),apex],
      [.19,.165,.15,.13],false,12);
    // The measured 4 × 3 mm outline crosses y=1.20 at x≈1.32.
    const headX=sx*1.38,headY=1.25;
    b.tube([base(sx*.72,side),pt(sx*1.09,1.04,-.68),pt(sx*1.38,1.25,-.17),pt(headX,headY,-.07)],
      [.19,.185,.18,.18],false,13);
    foldedTip(b,pt,headX,headY,.18);
  }
}

function openGallery(b:SettingBuilder,layout:Layout,finger:number,marquise:boolean) {
  const {stones,endAngle,radius}=layout;
  const lower=finger+.38, side=marquise?.68:.73;
  shoulderStock(b,finger,endAngle,marquise?1.78:2.30,radius+.02);
  for (const sy of [-1,1]) {
    const points=Array.from({length:65},(_,i)=>at(-endAngle+(2*endAngle*i/64),lower,sy*side));
    b.tube(points,.24,false,12);
  }
  for (const stone of stones) {
    const source=shapes[stone.shape], outline=source.outline;
    const turn=stone.reversed?-1:1;
    const pt=(x:number,y:number,z:number)=>local(stone.angle,radius,turn*x,turn*y,z);
    const rim:Vec3[]=[];
    for(let i=0;i<outline.length;i+=2) {
      const x=outline[i]*stone.width/source.width/1000, y=outline[i+1]*stone.length/source.length/1000;
      rim.push(stone.eastWest?pt(.92*y,-.92*x,-.26):pt(.93*x,.93*y,-.25));
    }
    b.tube(rim,marquise?.125:.135,true,11);
    if (stone.shape === "pear") {
      pearClaws(b,stone,radius,lower,side);
    } else if (marquise) {
      for (const sx of [-1,1]) {
        const tip=sx*stone.length/2;
        // A polished chevron folds over each pointed end. Two adjacent Vs meet
        // back-to-back, forming the little X between east-west navettes.
        const apex=pt(tip+sx*.055,0,.095);
        const wing=(sy:number)=>pt(tip-sx*.42,sy*.32,.115);
        b.tube([wing(-1),pt(tip-sx*.16,-.17,.11),apex,pt(tip-sx*.16,.17,.11),wing(1)],.16,false,13);
        for(const sy of [-1,1]) {
          b.bead(wing(sy),.15);
          const foot=at(stone.angle+sx*stone.halfAngle*.68,lower,sy*side);
          b.tube([foot,pt(tip*.92,sy*.29,-.48),apex],[.21,.18,.16],false,11);
        }
      }
    } else {
      for(const sx of [-1,1]) for(const sy of [-1,1]) {
        const isRound=stone.shape==="round";
        const x=stone.width/2*(isRound?.73:.87)*sx, y=stone.length/2*(isRound?.69:.92)*sy;
        const foot=at(stone.angle+sx*.50*stone.halfAngle,lower,sy*side);
        const headX=x*1.04,headY=y*1.03;
        b.tube([foot,pt(x*.79,y*.76,-.65),pt(x*1.04,y*1.03,-.15),pt(headX,headY,-.07)],
          [.21,.19,.19,.19],false,12);
        foldedTip(b,pt,headX,headY,.19);
      }
    }
  }
}

function princessChannel(b:SettingBuilder,layout:Layout,finger:number) {
  const {endAngle,radius,stones}=layout;
  const half=stones[0].width/2, inner=half-.105, outer=half+.41, high=radius+.155;
  for (const sign of [-1,1])
    bandStock(b,-endAngle-.012,endAngle+.012,()=>({
      side:sign*(inner+outer)/2,width:outer-inner,low:finger+.09,high,bevel:.13,
    }));
  shoulderStock(b,finger,endAngle,2*outer,high);
  for(let i=1;i<stones.length;i++) {
    const a=(stones[i].angle+stones[i-1].angle)/2;
    b.tube([at(a,finger+.36,-half-.12),at(a,finger+.36,half+.12)],.19,false,12);
  }
}

export function fancySetting(stones:Float32Array,studioGem:Float32Array,layout:Layout,size:number,cut:"marquise"|"princess"|"alternating"|"pear") {
  // The studio builder uses an individual stone as its dimensional reference.
  const b=new SettingBuilder({metal:new Float32Array(0),indices:new Uint16Array(0),diamond:studioGem},cut);
  const finger=size/tau;
  if(cut==="princess") princessChannel(b,layout,finger);
  else openGallery(b,layout,finger,cut==="marquise");
  const mounting=b.finish();
  mounting.diamond=stones;
  mounting.bandShank=[finger,1.30,2.05];
  mounting.ringEngraving=true;
  return mounting;
}

