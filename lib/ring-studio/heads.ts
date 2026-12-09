import type {SettingBuilder, Vec2, Vec3} from "./builder";
import {closedStations, contourAngles, length3, normalized, parallelContour, plane} from "./head-contours";
import {splitRootAngle} from "../ring-shanks";
import {haloGallery, cathedralShoulders} from "./halo-mount";

import type {ShoulderSurface} from "./accents";
import {haloRow} from "./halo-row";

const tau = Math.PI*2;
type HaloSetting = {stones:Vec3[]; beads:Vec3[]; diameter:number};
const splitPaveDiameter = 1.2;

export function halos(b:SettingBuilder, style:string, surfaces?:ShoulderSurface[], creatorSplit=false, workshopShoulders?:(offset:number,height:number)=>void) {
  const split = style === "splithalo";
  const double = style === "doublehalo" || split;
  // A round centre sits inside the soft square outline of the workshop sample.
  let haloOutline = b.outline;
  if (split && b.cut === "round") {
    const radius = Math.max(...b.outline.map(([x,y]) => Math.hypot(x,y)));
    haloOutline = Array.from({length:96},(_,i):Vec2 => {
      const angle = tau*i/96, x = Math.cos(angle), y = Math.sin(angle);
      const scale = radius / (x**4+y**4)**.25;
      return [x*scale,y*scale];
    });
  }
  const diameter = double ? 1.04 : 1.19;
  const spacing = diameter+.065;
  const layers = double ? 2 : 1;
  const setting:HaloSetting={stones:[],beads:[],diameter};
  // Lower the head only as far as the particular pavilion allows.
  let culet = Infinity;
  for (let i=2; i<b.base.diamond.length; i+=6) culet = Math.min(culet,b.base.diamond[i]);
  const drop = Math.min(.94,culet-b.bandRadius-.25);
  const girdle = b.girdle-drop;
  const metal = b.editBaseMetal();
  for (let i=2; i<metal.length; i+=6) if (metal[i]>b.girdle-2) metal[i]-=drop;
  b.shiftCenterZ(-drop);
  const stepHeight = double ? .29 : 0;
  for (let ring=0;ring<layers;ring++) {
    const offset = .25+diameter/2+ring*spacing;
    const z = girdle-.42-ring*stepHeight;
    const centres = closedStations(parallelContour(haloOutline,offset),spacing,diameter+.005);
    haloRow(b,centres,diameter,z,style === "splithalo" ? "scalloped" : "flat");
    for (let i=0;i<centres.length;i++) {
      const [x,y]=centres[i], q=centres[(i+1)%centres.length];
      const dx=q[0]-x, dy=q[1]-y, length=Math.hypot(dx,dy);
      const centre:Vec3=[x,y,z];
      setting.stones.push(centre);
      if (style === "splithalo") b.gem(centre,diameter);
      else b.haloGem(centre,diameter);
      for (const side of [-1,1]) {
        const grain:Vec3=[(x+q[0])/2+side*.30*diameter*dy/length,(y+q[1])/2-side*.30*diameter*dx/length,z-.035];
        setting.beads.push(grain);
        b.bead(grain,.156);
      }
    }
  }
  const outer = .25 + diameter*.79 + (layers-1)*spacing;
  const height = haloGallery(b,outer,girdle,stepHeight,double,split,haloOutline);
  if (split) splitShoulders(b,haloOutline,outer,height,setting);
  else if(creatorSplit) splitShoulders(b,haloOutline,outer,height);
  else if(workshopShoulders) workshopShoulders(outer,height);
  else cathedralShoulders(b,outer,height,style === "halopave",surfaces);
}

function perimeter(outline:Vec2[]) {
  return outline.reduce((sum,p,i)=>{
    const next=outline[(i+1)%outline.length];
    return sum+Math.hypot(p[0]-next[0],p[1]-next[1]);
  },0);
}

// Extent of a brilliant along the line between two seats. All crown tiers and
// the culet are included so inclined branch stones stay clear of the halo.
function brilliantExtent(diameter:number, axial:number) {
  const radial=Math.sqrt(Math.max(0,1-axial*axial));
  return diameter*Math.max(.5*radial,.39*radial+.093*axial,
    .277*radial+.155*axial,-.41*axial);
}

// For a prong mounting, find the actual basket metal in this quadrant. Each
// connector then lands on the selected cut's CAD, including asymmetric cuts.
function basketContact(b:SettingBuilder, target:Vec3):Vec3 {
  const metal=b.editBaseMetal();
  let best=Infinity, contact=target;
  for(let i=0;i<metal.length;i+=6) {
    const x=metal[i],y=metal[i+1],z=metal[i+2];
    if(x*target[0]<=0 || y*target[1]<=0 || z<=b.bandRadius+.1 || z>b.girdle-.18) continue;
    const d=(x-target[0])**2+(y-target[1])**2+(z-target[2])**2;
    if(d<best) {best=d;contact=[x,y,z];}
  }
  return contact;
}

export function splitShoulders(b:SettingBuilder, haloOutline:Vec2[], outer:number, joinHeight:number, halo?:HaloSetting, landOnBasket=false) {
  const diameter=halo ? splitPaveDiameter : b.bandWidth*.60, pitch=diameter+.055;
  const halfWidth=Math.max(...b.outline.map(p=>Math.abs(p[0])));
  const halfLength=Math.max(...b.outline.map(p=>Math.abs(p[1])));
  let innerRadius=Infinity;
  for(let i=0;i<b.base.metal.length;i+=6) if(b.base.metal[i+2]<0) {
    innerRadius=Math.min(innerRadius,Math.hypot(b.base.metal[i],b.base.metal[i+2]));
  }
  const radius=(b.bandRadius+innerRadius)/2;
  const thickness=(b.bandRadius-innerRadius)/2;
  const direction=Math.atan2((halfLength+outer)*.48,halfWidth+outer);
  const [[endX,endY]]=parallelContour(haloOutline,outer-.18,[direction]);
  const startAngle=splitRootAngle, endAngle=Math.asin(Math.min(.85,endX/radius));
  const lift=joinHeight-.18-radius*Math.cos(endAngle);
  const smooth=(u:number)=>u*u*(3-2*u);
  function section(angle:number) {
    const d=angle>Math.PI ? tau-angle : angle;
    const u=Math.max(0,Math.min(1,(startAngle-d)/(startAngle-endAngle)));
    const blend=smooth(Math.min(1,u/.63));
    const y=diameter*.54+(endY-diameter*.54)*smooth(u);
    const branchRadius=diameter*.52+.035*u*u;
    const rise=lift*u*u;
    const dz= -radius*Math.sin(angle) + (u>0 ? 2*lift*u*(angle>Math.PI?1:-1)/(startAngle-endAngle) : 0);
    const nxz=normalized(-dz,0,radius*Math.cos(angle));
    return {x:radius*Math.sin(angle),z:radius*Math.cos(angle)+rise,y,u,blend,branchRadius,nxz};
  }
  const signedPower=(v:number,p:number)=>Math.sign(v)*Math.pow(Math.abs(v),p);
  function point(angle:number,bank:number,phi:number):Vec3 {
    const sec=section(angle),co=Math.cos(phi),sn=Math.sin(phi);
    // Each bank occupies half of the original comfort-fit section below the
    // fork. The inward face opens gradually as the half-section becomes round.
    const yBand=Math.max(0,signedPower(co,.76))*b.bandWidth/2;
    const rBand=signedPower(sn,.79)*thickness;
    const y=yBand*(1-sec.blend)+sec.blend*(sec.y+sec.branchRadius*co);
    const r=rBand*(1-sec.blend)+sec.blend*sec.branchRadius*sn;
    return [sec.x+sec.nxz[0]*r,bank*y,sec.z+sec.nxz[2]*r];
  }
  // Use a continuous lower shank and four branches. The two half-sections
  // share their centre plane below the fork; no cut face remains at its root.
  b.keepMetal((x,y,z)=>z>b.bandRadius+.04 && Math.abs(x)<=halfWidth+.65);
  const rows=144,columns=24;
  for (const bank of [-1,1]) {
    // Keep the bridge under the two arms in plan while the gallery stays open in profile.
    const bridge:Vec3[]=Array.from({length:55},(_,i)=>{
      const angle=startAngle*(i-27)/27, distance=Math.abs(angle);
      const sec=section(Math.max(distance,endAngle));
      const armY=(1-sec.blend)*b.bandWidth*.20+sec.blend*sec.y;
      const y=distance>=endAngle ? armY : b.bandWidth*.28+(armY-b.bandWidth*.28)*smooth(distance/endAngle);
      return [(b.bandRadius-.26)*Math.sin(angle),bank*y,(b.bandRadius-.26)*Math.cos(angle)];
    });
    b.tube(bridge,.30,false,12);
    const vertices:Vec3[]=[],normals:Vec3[]=[],indices:number[]=[];
    for(let i=0;i<=rows;i++) {
      const angle=endAngle+(tau-2*endAngle)*i/rows;
      for(let j=0;j<columns;j++) {
        const phi=tau*j/columns, p=point(angle,bank,phi);
        const a=point(Math.min(tau-endAngle,angle+.001),bank,phi),c=point(Math.max(endAngle,angle-.001),bank,phi);
        const h=point(angle,bank,phi+.001),k=point(angle,bank,phi-.001);
        const dx=a[0]-c[0],dy=a[1]-c[1],dz=a[2]-c[2];
        const fx=h[0]-k[0],fy=h[1]-k[1],fz=h[2]-k[2];
        vertices.push(p);
        normals.push(normalized(bank*(fy*dz-fz*dy),bank*(fz*dx-fx*dz),bank*(fx*dy-fy*dx)));
        if(i===rows) continue;
        const bottomLeft=i*columns+j,bottomRight=i*columns+(j+1)%columns;
        const topLeft=bottomLeft+columns,topRight=bottomRight+columns;
        if(bank>0)indices.push(bottomLeft,bottomRight,topRight,bottomLeft,topRight,topLeft);
        else indices.push(bottomLeft,topRight,bottomRight,bottomLeft,topLeft,topRight);
      }
    }
    b.metalMesh(vertices,normals,indices);
  }
  for(const side of [-1,1]) for(const bank of [-1,1]) {
    const points:Vec3[]=[];
    for(let i=0;i<=28;i++) {
      const angle=startAngle+(endAngle-startAngle)*i/28;
      const sec=section(side>0?angle:tau-angle);
      const y=(1-sec.blend)*b.bandWidth*.20+sec.blend*sec.y;
      points.push([sec.x,bank*y,sec.z]);
    }
    // Embed the end of each branch in its bearing.
    const tip=points[points.length-1];
    const [rim]=parallelContour(haloOutline,outer-.12,[Math.atan2(tip[1],tip[0])]);
    const endPoint:Vec3=[...rim,joinHeight+.15];
    b.tube([tip,landOnBasket?basketContact(b,endPoint):endPoint], [diameter*.42,diameter*.33],false,12);
    if(!halo) continue;
    const catalogueHalo=halo;
    const stations=[0];
    for(let i=1;i<points.length;i++)stations.push(stations[i-1]+length3(points[i-1],points[i]));
    const end=stations[stations.length-1];
    function seatAt(chainage:number) {
      let i=1;
      while(i<points.length-1 && stations[i]<chainage)i++;
      const a=points[i-1],q=points[i],span=stations[i]-stations[i-1];
      const t=(chainage-stations[i-1])/span;
      const tangent=normalized(q[0]-a[0],q[1]-a[1],q[2]-a[2]);
      const n=normalized(side*Math.abs(tangent[2]),0,Math.abs(tangent[0]));
      const u=(i-1+t)/(points.length-1);
      const blend=smooth(Math.min(1,u/.63));
      const seatHeight=thickness*(1-blend)+(diameter*.52+.035*u*u)*blend;
      const centre:Vec3=[a[0]+t*(q[0]-a[0])+seatHeight*n[0],a[1]+t*(q[1]-a[1]),
        a[2]+t*(q[2]-a[2])+seatHeight*n[2]];
      return {centre,n,tangent};
    }
    function clearance(chainage:number) {
      const {centre,n}=seatAt(chainage);
      let closest=Infinity;
      function check(points:Vec3[],grain:boolean) {
        for(const h of points) {
          const dx=centre[0]-h[0],dy=centre[1]-h[1],dz=centre[2]-h[2];
          const length=Math.hypot(dx,dy,dz);
          const facing=(n[0]*dx+n[1]*dy+n[2]*dz)/length;
          const obstacle=grain ? .156 : brilliantExtent(catalogueHalo.diameter,dz/length);
          const margin=grain ? .025 : .070;
          closest=Math.min(closest,length-obstacle-brilliantExtent(diameter,-facing)-margin);
        }
      }
      check(catalogueHalo.stones,false);check(catalogueHalo.beads,true);
      return closest;
    }
    // Start the paired rows where the two girdles clear each other.
    let first=0;
    while(first<end && Math.abs(seatAt(first).centre[1])<pitch/2)first+=.04;
    if(first>=end || clearance(first)<0)continue;
    let clear=first,blocked=end;
    for(let station=first+.12;station<end;station+=.12) {
      if(clearance(station)<0) {blocked=station;break;}
      clear=station;
    }
    for(let pass=0;pass<12;pass++) {
      const mid=(clear+blocked)/2;
      if(clearance(mid)>=0)clear=mid;else blocked=mid;
    }
    // Follow the bearing surface. Its radius differs from the rail centreline,
    // so measure the chord between successive girdles directly.
    const seats=[seatAt(clear)];
    for(let station=clear-.02;station>=first;station-=.02) {
      const candidate=seatAt(station);
      if(length3(candidate.centre,seats[seats.length-1].centre)>=pitch)seats.push(candidate);
    }
    for(const [i,seat] of seats.entries()) {
      b.gem(seat.centre,diameter,seat.n);
      const next=seats[i+1];
      const bead=next ? seat.centre.map((v,k)=>(v+next.centre[k])/2) : seat.centre;
      for(const edge of [-1,1])b.bead([bead[0],bead[1]+edge*diameter*(next ? .31 : .44),bead[2]],diameter*.122);
    }
    if(bank===1) {
      // One centred row continues down the undivided shoulder.
      const paired=seats[seats.length-1].centre;
      let previous:Vec3|undefined;
      for(let angle=endAngle;angle<=1.52;angle+=.006) {
        const sec=section(side>0?angle:tau-angle);
        if(sec.blend>.68)continue;
        const centre:Vec3=[sec.x+sec.nxz[0]*thickness,0,sec.z+sec.nxz[2]*thickness];
        const separation=length3(centre,previous??paired);
        if(separation<pitch || Math.abs(centre[0])<Math.abs(paired[0]))continue;
        b.gem(centre,diameter,sec.nxz);
        for(const edge of [-1,1]) b.bead([centre[0],edge*diameter*.43,centre[2]],diameter*.125);
        previous=centre;
      }
    }
  }
}

// Keep the original comfort-fit shank, cutting away the original solitaire claws.
function retainPlainBand(b:SettingBuilder) {
  b.keepMetal((x,y,z)=>z<=0 || (Math.hypot(x,z)<=b.bandRadius+.035 && Math.abs(y)<=b.bandWidth*.55));
}

// Intersect the actual crown or pavilion with each radial plane at the bearing.
function stoneSection(gem:Float32Array, height:number, angles:number[], relief:number):Vec2[] {
  const segments:Vec2[][]=[];
  for(let i=0;i<gem.length;i+=18) {
    const points:Vec2[]=[];
    for(let j=0;j<3;j++) {
      const a=i+6*j, b=i+6*((j+1)%3), za=gem[a+2], zb=gem[b+2];
      if((za>height)===(zb>height))continue;
      const t=(height-za)/(zb-za);
      points.push([gem[a]+t*(gem[b]-gem[a]), gem[a+1]+t*(gem[b+1]-gem[a+1])]);
    }
    if(points.length===2)segments.push(points);
  }
  return angles.map(angle=>{
    const x=Math.cos(angle), y=Math.sin(angle);
    let radius=0;
    for(const [a,b] of segments) {
      const dx=b[0]-a[0], dy=b[1]-a[1], det=x*dy-y*dx;
      if(Math.abs(det)<1e-9)continue;
      const u=(a[0]*y-a[1]*x)/det;
      if(u>=-1e-7 && u<=1+1e-7)radius=Math.max(radius,(a[0]*dy-a[1]*dx)/det);
    }
    return [x*(radius+relief),y*(radius+relief)];
  });
}

export function bezel(b:SettingBuilder,split=false,surfaces?:ShoulderSurface[]) {
  retainPlainBand(b);
  let culet=Infinity;
  for (let i=2;i<b.base.diamond.length;i+=6) culet=Math.min(culet,b.base.diamond[i]);
  const drop=Math.min(1.12,Math.max(0,culet-b.bandRadius-.20));
  const girdle=b.girdle-drop, bottom=girdle-.95;
  b.shiftCenterZ(-drop);
  const angles=contourAngles(b.outline);
  const outline=parallelContour(b.outline,0,angles);
  const outer=parallelContour(b.outline,.36,angles);
  const lip=parallelContour(b.outline,.31,angles);
  const innerAt=(sourceZ:number,relief:number)=>
    plane(stoneSection(b.base.diamond,sourceZ,angles,relief),sourceZ-drop);
  const lower=b.lowerGirdle;
  const scaled=(shape:Vec2[],factor:number):Vec2[]=>shape.map(([x,y])=>[x*factor,y*factor]);
  // Cross-section travels up the outside, over the burnished lip, and back down
  // the inside to the open base. The central diamond sits inside that bearing.
  const rings=[
    plane(outer,bottom),plane(scaled(outer,1.02),bottom+.18),
    plane(outer,girdle-.23),plane(outer,girdle+.025),plane(lip,girdle+.135),
    plane(outline,girdle+.17),innerAt(b.girdle+.10,-.012),
    innerAt(lower+.001,.004),innerAt(lower-.11,.004),innerAt(lower-.32,.018),
    innerAt(bottom+drop+.16,.04),innerAt(bottom+drop,.065),
  ];
  const vertices=rings.flat(), normals:Vec3[]=[], indices:number[]=[], n=angles.length;
  for (let j=0;j<rings.length;j++) for (let i=0;i<n;i++) {
    const prev=rings[j][(i+n-1)%n], next=rings[j][(i+1)%n];
    const below=rings[(j+rings.length-1)%rings.length][i], above=rings[(j+1)%rings.length][i];
    const dx=next[0]-prev[0],dy=next[1]-prev[1];
    const sx=above[0]-below[0],sy=above[1]-below[1],sz=above[2]-below[2];
    normals.push(normalized(dy*sz,-dx*sz,dx*sy-dy*sx));
    const a=j*n+i, c=j*n+(i+1)%n, up=((j+1)%rings.length)*n;
    indices.push(a,c,up+(i+1)%n, a,up+(i+1)%n,up+i);
  }
  b.metalMesh(vertices,normals,indices);
  const joinHeight=bottom+.18;
  if(split) splitShoulders(b,b.outline,.36,joinHeight);
  else cathedralShoulders(b,.72,joinHeight,false,surfaces);
}

function halfMoons(b:SettingBuilder) {
  const radiusX=Math.max(...b.outline.map(p=>Math.abs(p[0])));
  // A matched pair at the catalogue's 0.20 ct side-stone calibre.
  const width=2.27, halfLength=2.11;
  for (const side of [-1,1]) {
    const angle=.25, ca=Math.cos(angle),sa=Math.sin(angle);
    const centreX=radiusX+.15, z=b.girdle-.44;
    const world=(u:number,v:number,h:number):Vec3=>[side*(centreX+u*ca+h*sa),v,z-u*sa+h*ca];
    const outline:Vec2[]=Array.from({length:13},(_,i)=>{
      const a=-Math.PI*.5+Math.PI*i/12;
      return [width*Math.cos(a),halfLength*Math.sin(a)];
    });
    outline.push([0,halfLength*.46],[0,0],[0,-halfLength*.46]);
    const midX=width*.40;
    const tier=(scale:number,h:number)=>outline.map(([x,y])=>world(midX+(x-midX)*scale,y*scale,h));
    const rows=[tier(.47,-.82),tier(1,-.035),tier(1,.035),tier(.82,.27),tier(.57,.46)];
    const tip=world(midX,0,-1.29),table=world(midX,0,.46);
    const facet=(a:Vec3,c:Vec3,d:Vec3)=>side>0?b.facet(a,c,d):b.facet(a,d,c);
    for (let i=0;i<outline.length;i++) {
      const k=(i+1)%outline.length;
      facet(tip,rows[0][k],rows[0][i]);
      for (let j=0;j<rows.length-1;j++) {
        const lower=rows[j],upper=rows[j+1];
        // Alternate the crown facets to catch different studio reflections.
        const left=lower[i],right=lower[k],topLeft=upper[i],topRight=upper[k];
        if (i%2) {facet(left,right,topLeft);facet(right,topRight,topLeft);}
        else {facet(left,right,topRight);facet(left,topRight,topLeft);}
      }
      facet(rows[4][i],rows[4][k],table);
    }
    const rail=outline.map(([x,y])=>world(midX+(x-midX)*.90,y*.90,-.28));
    b.tube(rail,.17,true,9);
    const foot:Vec3=[side*(centreX+.3),0,Math.sqrt(Math.max(1,b.bandRadius*b.bandRadius-(centreX+.3)**2))-.18];
    for(const [x,y] of [[.08,halfLength*.93],[.08,-halfLength*.93],[width,0]]) {
      const outer=x>midX?1:-1;
      b.tube([foot,world(midX+(x-midX)*.68,y*.68,-.96),world(x+outer*.13,y,-.10),
        world(x+outer*.07,y,.14),world(x-outer*.085,y*.95,.22)], [.24,.21,.17,.14,.05],false,9);
    }
  }
}

function tulip(b:SettingBuilder) {
  retainPlainBand(b);
  const r=perimeter(b.outline)/tau, baseZ=b.bandRadius-.55;
  const ring=(radius:number,angle:number,height:number):Vec3=>[radius*Math.cos(angle),radius*Math.sin(angle),height];
  const base=Array.from({length:30},(_,i)=>ring(r*.26,tau*i/30,baseZ));
  b.tube(base,.26,true,10);
  for (let petal=0;petal<6;petal++) {
    const tipAngle=tau*petal/6+Math.PI/6;
    for(const side of [-1,1]) {
      const path:Vec3[]=[], widths:number[]=[];
      for(let i=0;i<=15;i++) {
        const u=i/15;
        const theta=tipAngle+side*(1-u)*(.99+.30*Math.sin(u*Math.PI));
        const radius=r*(.26+.77*Math.sin(u*Math.PI/2)**1.12);
        path.push(ring(radius,theta,baseZ+(b.girdle-.31-baseZ)*u));
        widths.push(.235-.035*u);
      }
      b.tube(path,widths,false,10);
    }
    b.tube([ring(r*1.03,tipAngle,b.girdle-.40),ring(r*1.035,tipAngle,b.girdle-.06),
      ring(r*1.012,tipAngle,b.girdle+.20),ring(r*.965,tipAngle,b.girdle+.34),
      ring(r*.914,tipAngle,b.girdle+.38)], [.205,.22,.19,.12,.035],false,12);
  }
}

export function buildHead(b:SettingBuilder,design:string) {
  switch(design) {
    case "halo":
    case "halopave":
    case "doublehalo":
    case "splithalo": halos(b,design);break;
    case "bezelring": bezel(b);break;
    case "trilogy-halfmoon": halfMoons(b);break;
    case "tulip-solitaire": tulip(b);break;
  }
}
