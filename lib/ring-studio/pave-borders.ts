import type {SettingBuilder,Vec3} from "./builder";
import type {PaveStations,ShoulderSurface} from "./accents";
import {normalized} from "./head-contours";

// Half-width coordinates follow the two polished lands of the catalogue's
// 2 mm workshop channel section, scaled to the selected brilliant.
export function paveBorders(b:SettingBuilder,stations:PaveStations,max:number,surface:ShoulderSurface) {
  const {diameter,first,pitch,left,right}=stations;
  const start=first-pitch/2;
  const arcs:[number,number][]=[];
  if(left===max && right===max) arcs.push([start,2*Math.PI-start]);
  else {
    if(right) arcs.push([start,start+right*pitch]);
    if(left) arcs.push([-start-left*pitch,-start]);
  }
  const profile=[[.51,-.39],[.52,.10],[.536,.133],[.641,.133],[.682,.102],[.691,.053],[.685,-.53]];
  for(const [from,to] of arcs) for(const side of [-1,1]) {
    const steps=Math.max(5,Math.ceil((to-from)/.045));
    const rows:Vec3[][]=[];
    for(let i=0;i<=steps;i++) {
      const angle=from+(to-from)*i/steps;
      const a=angle>Math.PI?angle-2*Math.PI:angle;
      const endBlend=Math.min(1,Math.min(i,steps-i)*(to-from)/(steps*pitch*.22));
      rows.push(profile.map(([y,height])=>surface(a,diameter*(height-(1-endBlend)*.48),side*y*diameter)));
    }
    const points:Vec3[]=[], normals:Vec3[]=[], indices:number[]=[];
    // Separate each polished face from its bevel to keep the edges defined.
    for(let j=0;j<profile.length;j++) {
      const next=(j+1)%profile.length;
      const offset=points.length;
      for(let i=0;i<=steps;i++) {
        const a=rows[i][j],c=rows[i][next];
        const lo=rows[Math.max(0,i-1)][j],hi=rows[Math.min(i+1,steps)][j];
        const dx=hi[0]-lo[0],dy=hi[1]-lo[1],dz=hi[2]-lo[2];
        const ex=c[0]-a[0],ey=c[1]-a[1],ez=c[2]-a[2];
        const n=normalized(side*(dy*ez-dz*ey),side*(dz*ex-dx*ez),side*(dx*ey-dy*ex));
        points.push(a,c);normals.push(n,n);
        if(i===steps) continue;
        const k=offset+i*2;
        if(side>0) indices.push(k,k+2,k+3,k,k+3,k+1);
        else indices.push(k,k+3,k+2,k,k+1,k+3);
      }
    }
    b.metalMesh(points,normals,indices);
  }
}
