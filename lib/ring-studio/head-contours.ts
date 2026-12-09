import type {Vec2, Vec3} from "./builder";

const tau = 2 * Math.PI;
export const length3 = (a:Vec3, b:Vec3) => Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);
export function normalized(x:number, y:number, z:number):Vec3 {
  const length = Math.hypot(x,y,z) || 1;
  return [x/length,y/length,z/length];
}

// Intersect each ray with the offset edges and corner arcs. Taking the outer
// envelope preserves the notch of a heart and rounds sharp corners uniformly.
export function parallelContour(outline:Vec2[], offset:number, angles?:number[]):Vec2[] {
  const rays = angles ?? contourAngles(outline);
  const edges = outline.flatMap(([x,y],i) => {
    const q = outline[(i+1)%outline.length];
    const dx = q[0]-x, dy = q[1]-y, len = Math.hypot(dx,dy);
    return len > 0.0001 ? [{x:x+offset*dy/len,y:y-offset*dx/len,dx,dy}] : [];
  });
  return rays.map(angle => {
    const rx = Math.cos(angle), ry = Math.sin(angle);
    let radius = 0;
    for (const {x,y,dx,dy} of edges) {
      const denominator = rx*dy-ry*dx;
      if (Math.abs(denominator)<1e-9) continue;
      const u = (x*ry-y*rx)/denominator;
      if (u>=-1e-7 && u<=1.0000001) radius = Math.max(radius,(x*dy-y*dx)/denominator);
    }
    if (offset > 0) for (const [x,y] of outline) {
      const along=rx*x+ry*y, perpendicular=rx*y-ry*x;
      const remaining = offset*offset-perpendicular*perpendicular;
      if (remaining>=0) radius=Math.max(radius,along+Math.sqrt(remaining));
    }
    return [radius*rx,radius*ry];
  });
}

export function contourAngles(outline:Vec2[]):number[] {
  const values = Array.from({length:96},(_,i)=>i*tau/96);
  // Retain the CAD corners of step cuts as well as the tips and cleft of fancy cuts.
  for (const [x,y] of outline) values.push((Math.atan2(y,x)+tau)%tau);
  values.sort((a,b)=>a-b);
  return values.filter((value,i)=>i===0 || value-values[i-1]>.001);
}

export function closedStations(points:Vec2[], spacing:number, minimumChord=0):Vec2[] {
  const lengths = points.map(([x,y],i)=>Math.hypot(x-points[(i+1)%points.length][0],y-points[(i+1)%points.length][1]));
  const total=lengths.reduce((s,n)=>s+n,0);
  const count=Math.max(3,Math.floor(total/spacing));
  const sample=(count:number,phase:number)=>{
    let edge=0,travelled=0;
    return Array.from({length:count},(_,i)=>{
      const distance=(i+phase)*total/count;
      while (edge<points.length-1 && travelled+lengths[edge]<distance) travelled+=lengths[edge++];
      const a=points[edge], b=points[(edge+1)%points.length], u=(distance-travelled)/(lengths[edge]||1);
      return [a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1])] as Vec2;
    });
  };
  const first=sample(count,0);
  if (!minimumChord) return first;
  const clearance=(seats:Vec2[])=>{
    let closest=Infinity;
    for (let i=0;i<seats.length;i++) for(let j=0;j<i;j++) {
      const dx=seats[i][0]-seats[j][0],dy=seats[i][1]-seats[j][1];
      closest=Math.min(closest,dx*dx+dy*dy);
    }
    return closest;
  };
  // At a sharp tip or the cleft of a heart, shift the row so neighbouring
  // girdles cannot intersect while wrapping around the corner.
  const threshold=minimumChord*minimumChord;
  if (clearance(first)>=threshold) return first;
  for (let amount=count;amount>=3;amount--) for (let k=1;k<=16;k++) {
    const seats=sample(amount,(k%16)/16);
    if (clearance(seats)>=threshold) return seats;
  }
  return first;
}

export const plane = (points:Vec2[], z:number):Vec3[] => points.map(([x,y])=>[x,y,z]);
