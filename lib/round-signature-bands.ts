import gems from "./fancy-half-facets.json";
import type {Mounting} from "./orbit/model";
import {SettingBuilder, type Vec3} from "./ring-studio/builder";

type Signature = "ribbon" | "constellation";
type Seat = {angle:number; y:number; radius:number; diameter:number};
const tau=2*Math.PI, centreZ=3.3;
const paveEnd=1.45;
const at=(a:number,r:number,y:number):Vec3=>[r*Math.sin(a),y,centreZ+r*Math.cos(a)];
const norm=(v:Vec3):Vec3=>{const l=Math.hypot(...v)||1;return [v[0]/l,v[1]/l,v[2]/l];};
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];

function ribbonPath(a:number,finger:number) {
  const t=Math.max(-1,Math.min(1,a/paveEnd)),crossing=(t-.19)/.285;
  const envelope=Math.cos(t*Math.PI/2);
  return {y:1.66*Math.tanh((t-.19)*4.1)*envelope,
    radius:finger+1.48+.53*Math.exp(-crossing*crossing)};
}

function ribbonSeats(finger:number) {
  // Equal pitches follow the length of the rising and laterally curved pavé strip.
  const n=160, arc=[0], angles:number[]=[];
  let last:Vec3|undefined;
  for(let i=0;i<=n;i++) {
    const a=paveEnd*(2*i/n-1)*.91, shape=ribbonPath(a,finger);
    const p=at(a,shape.radius,shape.y);
    angles.push(a);
    if(last)arc.push(arc[i-1]+Math.hypot(...sub(p,last)));
    last=p;
  }
  const length=arc[n],count=1+Math.floor(length/1.64),pitch=1.64;
  let j=1;
  return Array.from({length:count},(_,i):Seat=>{
    const s=(length-(count-1)*pitch)/2+i*pitch;
    while(j<n && arc[j]<s)j++;
    const a=angles[j-1]+(angles[j]-angles[j-1])*(s-arc[j-1])/(arc[j]-arc[j-1]);
    return {angle:a,...ribbonPath(a,finger),diameter:1.5};
  });
}

const dome=(finger:number,y:number)=>finger+1.87-.10*y*y;
const starPitch=.405;
export function roundSignatureLayout(cut:Signature,size:number) {
  const finger=size/tau;
  const stones=cut==="ribbon"?ribbonSeats(finger):[1.4,1.7,2,1.7,1.4].map((diameter,i)=>({
    angle:(i-2)*starPitch,y:0,diameter,radius:dome(finger,0)-.15*diameter,
  }));
  const first=stones[0],last=stones[stones.length-1];
  const span=last.angle-first.angle+Math.atan(first.diameter/(2*first.radius))+Math.atan(last.diameter/(2*last.radius));
  const totalCt=stones.reduce((sum,s)=>sum+gems.round.carats*(s.diameter/gems.round.width)**3,0);
  return {stones,count:stones.length,totalCt,coverage:100*span/tau,counts:{round:stones.length,emerald:0}};
}

export const roundSignatureCameraMm=(cut:Signature)=>cut==="ribbon"?2.8:2.6;

function diamonds(seats:Seat[]) {
  const {points,faces,width}=gems.round;
  const result=new Float32Array(6*seats.length*faces.length);
  let out=0;
  for(const [i,s] of seats.entries()) {
    const radius=s.radius,spin=i*1.517,cs=Math.cos(spin),sn=Math.sin(spin);
    const a=s.angle,ca=Math.cos(a),sa=Math.sin(a),scale=s.diameter/width/1000;
    const placed:Vec3[]=[];
    for(let j=0;j<points.length;j+=3) {
      const x=(points[j]*cs-points[j+1]*sn)*scale;
      const y=(points[j]*sn+points[j+1]*cs)*scale;
      const z=radius+points[j+2]*scale;
      placed.push([z*sa+x*ca,y+s.y,centreZ+z*ca-x*sa]);
    }
    for(let k=0;k<faces.length;k+=3) {
      const [a,b,c]=[placed[faces[k]],placed[faces[k+1]],placed[faces[k+2]]];
      const n=norm(cross(sub(b,a),sub(c,a)));
      for(const v of [a,b,c]){result.set([...v,...n],out);out+=6;}
    }
  }
  return result;
}

// Sweep a continuous oval metal section with its true path tangent and surface normals.
function sweepRing(b:SettingBuilder,rows:number,points:number,path:(t:number,p:number)=>Vec3) {
  const verts:Vec3[]=[],normals:Vec3[]=[],faces:number[]=[];
  for(let i=0;i<rows;i++)for(let j=0;j<points;j++) {
    const t=tau*i/rows,p=tau*j/points,eps=.00003;
    const along=sub(path(t+eps,p),path(t-eps,p)), around=sub(path(t,p+eps),path(t,p-eps));
    verts.push(path(t,p));normals.push(norm(cross(along,around)));
    const v=i*points+j,w=i*points+(j+1)%points,k=((i+1)%rows)*points+j,l=((i+1)%rows)*points+(j+1)%points;
    faces.push(v,k,l,v,l,w);
  }
  b.metalMesh(verts,normals,faces);
}

function signed(a:number){return Math.atan2(Math.sin(a),Math.cos(a));}

function ribbonMetal(b:SettingBuilder,finger:number,stones:Seat[]) {
  sweepRing(b,192,24,(theta,p)=>{
    const a=signed(theta),t=Math.min(1,Math.abs(a/paveEnd)),upper=Math.cos(t*Math.PI/2);
    const center=-ribbonPath(a,finger).y*.98;
    // The underpassing polished arm gives the upper diamond pavilions clearance.
    const halfHeight=.65-.15*upper,halfWidth=1.07-.27*upper;
    return at(a,finger+halfHeight+.035+halfHeight*Math.cos(p),center+halfWidth*Math.sin(p));
  });
  function sidePoint(a:number,offset:number,drop:number):Vec3 {
    const y=ribbonPath(a,finger),e=.0002;
    const slope=(ribbonPath(a+e,finger).y-ribbonPath(a-e,finger).y)/(2*e*y.radius);
    const cos=1/Math.hypot(1,slope);
    const edge=Math.min(1,Math.max(0,(paveEnd-Math.abs(a))/.14));
    const radius=finger+.81+edge*(y.radius-finger-.81);
    return at(a-offset*slope*cos/y.radius,radius+drop,y.y+offset*cos);
  }
  for(const side of [-1,1]){
    const line=Array.from({length:135},(_,i)=>sidePoint(paveEnd*(2*i/134-1),side*.60,-.22));
    b.tube(line,.19,false,14);
  }
  // Each cut rests on its own pierced bearing, with shared grains between stones.
  for(const s of stones) {
    const ring:Vec3[]=[];
    for(let k=0;k<24;k++){
      const t=tau*k/24;
      ring.push(at(s.angle+.64*Math.cos(t)/s.radius,s.radius-.20,s.y+.64*Math.sin(t)));
    }
    b.tube(ring,.11,true,9);
  }
  for(let i=0;i<=stones.length;i++) {
    const first=stones[0],last=stones[stones.length-1];
    const a=i===0?first.angle-.65/first.radius:i===stones.length?last.angle+.65/last.radius:(stones[i].angle+stones[i-1].angle)/2;
    for(const side of [-1,1]){
      const base=sidePoint(a,side*.65,-.28),top=sidePoint(a,side*.50,.105);
      b.tube([base,sidePoint(a,side*.61,-.035),top],[.165,.158,.125],false,10);
      b.bead(top,.13);
    }
  }
}

const faceHalf=1.82;
const outsideNormal=(a:number,y:number):Vec3=>norm([Math.sin(a),.20*y,Math.cos(a)]);

function starSector(b:SettingBuilder,s:Seat,finger:number) {
  // Tile the outer dome around a real circular opening. The thin V-grooves are
  // recessed triangular surfaces whose two flanks catch opposite reflections.
  const pitchMm=starPitch*(finger+1.87)/2;
  const perimeter:number[]=[];
  for(let j=0;j<8;j++)for(const delta of [-.27,-.145,-.073,0,.073,.145,.27])
    perimeter.push((j*Math.PI/4+delta+tau)%tau);
  const corner=Math.atan2(faceHalf,pitchMm);
  perimeter.push(corner,Math.PI-corner,Math.PI+corner,tau-corner);
  perimeter.sort((a,b)=>a-b);
  type Node={point:Vec3; normal:Vec3; groove:boolean};
  const verts:Vec3[]=[],normals:Vec3[]=[],indices:number[]=[];
  function triangle(a:Node,b:Node,c:Node,sharp:boolean) {
    const flat=norm(cross(sub(b.point,a.point),sub(c.point,a.point))),idx=verts.length;
    for(const v of [a,b,c]){verts.push(v.point);normals.push(sharp?flat:v.normal);}
    indices.push(idx,idx+1,idx+2);
  }
  const phi=(k:number)=>perimeter[k%perimeter.length];
  const nodes=perimeter.map(th=>{
    const cs=Math.cos(th),sn=Math.sin(th);
    const u=s.diameter/2;
    const ray=Math.round(th/(Math.PI/4)),err=Math.atan2(Math.sin(th-ray*Math.PI/4),Math.cos(th-ray*Math.PI/4));
    const max=Math.min(pitchMm/Math.max(1e-8,Math.abs(cs)),faceHalf/Math.max(1e-8,Math.abs(sn)));
    const star=Math.min(max-.06, u+(ray%2===0?.76:.52));
    const depths=[0,0, .087, .165, .085,0,0];
    const dists=[u*.55,u*.75,u*.945,u*1.05,u+(star-u)*.54,star,max];
    const height=[-.88,-.43,-.113,-.01,0,0,0];
    return dists.map((d,k):Node=>{
      const a=s.angle+d*cs/(finger+1.87),y=d*sn;
      const groove= Math.max(0,1-Math.abs(err)/.145);
      const depth=depths[k]*groove;
      const h=dome(finger,y)+height[k]-depth;
      const n=k<2?norm([-cs*Math.cos(a)+.34*Math.sin(a),-sn,cs*Math.sin(a)+.34*Math.cos(a)]):outsideNormal(a,y);
      return {point:at(a,h,y),normal:n,groove:depth>0};
    });
  });
  for(let j=0;j<perimeter.length;j++) {
    const a=nodes[j],c=nodes[(j+1)%nodes.length];
    const axis=Math.round(phi(j)/(Math.PI/4))*Math.PI/4;
    const side=Math.abs(Math.atan2(Math.sin(phi(j)-axis),Math.cos(phi(j)-axis)));
    for(let k=0;k+1<a.length;k++) {
      const hard=k===1||k===2||((k===3||k===4)&&side<.15&&(a[k].groove||c[k].groove));
      triangle(a[k],a[k+1],c[k+1],hard);
      triangle(a[k],c[k+1],c[k],hard);
    }
  }
  b.metalMesh(verts,normals,indices);
}

function constellationMetal(b:SettingBuilder,finger:number,stones:Seat[]) {
  const end=2.5*starPitch;
  // Let the five front cells occupy their entire sectors. Only the uncovered
  // arc gets a continuous domed face; this leaves every stone socket open.
  const v:Vec3[]=[],n:Vec3[]=[],idx:number[]=[];
  const addStrip=(angles:number[],crossSec:(a:number)=>{p:Vec3;n:Vec3}[])=>{
    const start=v.length,count=crossSec(angles[0]).length;
    for(const [i,a] of angles.entries())for(const [j,k] of crossSec(a).entries()) {
      v.push(k.p);n.push(k.n);
      if(i+1<angles.length&&j+1<count){const q=start+i*count+j;idx.push(q,q+count,q+count+1,q,q+count+1,q+1);}
    }
  };
  const angles=Array.from({length:193},(_,i)=>tau*i/192);
  const sideRadius=dome(finger,faceHalf);
  addStrip(angles,a=>{
    const edge=[];
    for(let i=0;i<=8;i++){const t=Math.PI*i/16;edge.push({p:at(a,sideRadius-.19*(1-Math.cos(t)),faceHalf+.18*Math.sin(t)),n:norm([Math.cos(t)*Math.sin(a),Math.sin(t)+.36*Math.cos(t),Math.cos(t)*Math.cos(a)])});}
    for(let i=0;i<=8;i++){const t=Math.PI*i/16;edge.push({p:at(a,finger+.14-.14*Math.sin(t),2-.14*(1-Math.cos(t))),n:[-Math.sin(a)*Math.sin(t),Math.cos(t),-Math.cos(a)*Math.sin(t)] as Vec3});}
    const lower=edge.map(q=>({p:[q.p[0],-q.p[1],q.p[2]] as Vec3,n:[q.n[0],-q.n[1],q.n[2]] as Vec3})).reverse();
    return [...edge,...lower];
  });
  const backAngles=Array.from({length:113},(_,i)=>end+(tau-2*end)*i/112);
  addStrip(backAngles,a=>Array.from({length:17},(_,i)=>{const y=faceHalf*(2*i/16-1);return {p:at(a,dome(finger,y),y),n:outsideNormal(a,y)};}));
  b.metalMesh(v,n,idx);
  for(const seat of stones)starSector(b,seat,finger);
}

export function buildRoundSignatureBand(cut:Signature,size:number):Mounting {
  const finger=size/tau,{stones}=roundSignatureLayout(cut,size);
  const stoneMesh=diamonds(stones);
  const b=new SettingBuilder({metal:new Float32Array(0),indices:new Uint16Array(0),diamond:stoneMesh},cut);
  if(cut==="ribbon")ribbonMetal(b,finger,stones);else constellationMetal(b,finger,stones);
  const model=b.finish();
  model.bandShank=cut==="ribbon"?[finger,1.30,2.14]:[finger,1.87,4];
  model.ringEngraving=true;
  return model;
}
