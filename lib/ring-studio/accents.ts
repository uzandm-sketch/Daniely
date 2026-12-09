import fittedRows from "./hidden-row-fit.json";
import {hiddenHaloDiameter} from "../hidden-halo";
import {metalComponents} from "./metal-components";
import type {SettingBuilder, Vec2, Vec3} from "./builder";
import type {Mounting} from "../orbit/model";

// The original XZ shank has a rounded cross section. Embed the foot of each
// bead or rail into that curve, while leaving the crown of the brilliant clear.
function shoulderPoint(angle: number, radius: number, y: number): Vec3 {
  return [Math.sin(angle) * radius, y, Math.cos(angle) * radius];
}

// A halo stay can cross the shoulder between two distant mesh vertices.
// Clip its triangles at the edges of the seat to include the actual crossing.
function haloFoot(b: SettingBuilder, halo: Mounting, seatWidth: number) {
  let foot = 0;
  const metal = halo.metal;
  const maxZ = b.bandRadius + .37;
  for (let i = b.base.indices.length; i < halo.indices.length; i += 3) {
    let polygon: Vec3[] = [];
    for (let j = 0; j < 3; j++) {
      const k = 6 * halo.indices[i + j];
      polygon.push([metal[k], metal[k + 1], metal[k + 2]]);
    }
    if (polygon.every(p => p[2] > maxZ)) continue;
    for (const [axis, sign, limit] of [[2, 1, maxZ], [1, 1, seatWidth], [1, -1, seatWidth]]) {
      const clipped: Vec3[] = [];
      for (let j = 0; j < polygon.length; j++) {
        const p = polygon[j], q = polygon[(j + 1) % polygon.length];
        const a = p[axis] * sign - limit, c = q[axis] * sign - limit;
        if (a <= 0) clipped.push(p);
        if ((a <= 0) === (c <= 0)) continue;
        const t = a / (a - c);
        clipped.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), p[2] + t * (q[2] - p[2])]);
      }
      polygon = clipped;
    }
    for (const [x, , z] of polygon) foot = Math.max(foot, Math.atan2(Math.abs(x), z));
  }
  return foot;
}

// Find the basket at the height of the shoulder seats. A larger centre may
// overhang a narrow basket, while an added halo may have broader supports.
export function shoulderStart(b: SettingBuilder, diameter: number, halo?: Mounting) {
  const metal = b.base.metal;
  const radius = b.bandRadius;
  const halfWidth = Math.max(...b.outline.map(([x]) => Math.abs(x)));
  const seatWidth = diameter * .63;
  let foot = 0;
  for (let i = 0; i < metal.length; i += 6) {
    const x = Math.abs(metal[i]), y = Math.abs(metal[i + 1]), z = metal[i + 2];
    if (z <= 0 || y > seatWidth || x > halfWidth + 1) continue;
    const height = Math.hypot(x, z) - radius;
    if (height >= .035 && height <= .48) foot = Math.max(foot, Math.atan2(x, z));
  }
  if (halo) foot = Math.max(foot, haloFoot(b, halo, seatWidth));
  // On the round 1 ct reference the first stone's inside edge advances
  // roughly half a seat. Tuck the melee under the centre's projected edge,
  // keeping a short clean land beside the actual basket or halo stay.
  const underCentre = Math.asin(Math.min(.9, (halfWidth - diameter * .12) / radius));
  const nearFoot = Math.atan(diameter * .5 / radius) + foot;
  return Math.max(nearFoot + .16 / radius, Math.min(underCentre, nearFoot + 1.02 / radius));
}

export type ShoulderSurface=(angle:number,above:number,y:number)=>Vec3;
export type PaveStations = {diameter:number; first:number; pitch:number; left:number; right:number};
export function addShoulders(b: SettingBuilder, halo?: Mounting, stations?:PaveStations,surface?:ShoulderSurface) {
  const marquisePave = b.cut === "marquise";
  const diameter = stations?.diameter ?? Math.min(marquisePave ? 1.5 : 1.35, b.bandWidth * .84);
  const radius = b.bandRadius;
  const pitch = stations?.pitch ?? (diameter + .07) / radius;
  const point=surface ?? ((angle:number,above:number,y:number)=>shoulderPoint(angle,radius+above,y));
  const first = stations?.first ?? shoulderStart(b, diameter, halo);
  for (const side of [-1, 1]) {
    const count = stations ? (side<0 ? stations.left : stations.right) : 8;
    for (let i = 0; i < count; i++) {
      const angle = side * (first + pitch * i);
      const centre=point(angle,.035,0);
      const normal=surface?point(angle,1.035,0).map((v,k)=>v-centre[k]) as Vec3:shoulderPoint(angle,1,0);
      b.gem(centre,diameter,normal);
      // Four separate beads, two on each edge. The foot follows the dome of
      // the band and the rounded top turns slightly inward over the girdle.
      for (const edge of [-1, 1]) for (const end of [-1, 1]) {
        const beadAngle = angle + end * diameter * .36 / radius;
        const top = point(beadAngle, .095, edge * diameter * .345);
        const foot = point(beadAngle, -.28, edge * diameter * .419);
        const middle = point(beadAngle, -.035, edge * diameter * .39);
        b.tube([foot, middle, top], [diameter * .125, diameter * .119, diameter * .10], false, 7);
        b.bead(top, diameter * .122);
      }
    }
  }
}

type RailPoint = {point: Vec2; normal: Vec2; distance: number; blocked: boolean};
type Segment = [Vec2, Vec2];

// Slice the supplied mounting where the belt sits. On different cuts the
// original gallery rail has a different taper and the claws interrupt it.
function section(source: Mounting, height: number): Segment[] {
  const {metal, indices} = source;
  const segments: Segment[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const points: Vec2[] = [];
    for (let corner = 0; corner < 3; corner++) {
      const a = indices[i + corner] * 6, c = indices[i + (corner + 1) % 3] * 6;
      const za = metal[a + 2], zc = metal[c + 2];
      if ((za <= height) === (zc <= height)) continue;
      const t = (height - za) / (zc - za);
      points.push([metal[a] + (metal[c] - metal[a]) * t, metal[a + 1] + (metal[c + 1] - metal[a + 1]) * t]);
    }
    if (points.length === 2) segments.push([points[0], points[1]]);
  }
  return segments;
}

function insideGirdle(outline: Vec2[], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, ay] = outline[j], [bx, by] = outline[i];
    if ((ay > y) !== (by > y) && x < ax + (y - ay) * (bx - ax) / (by - ay)) inside = !inside;
  }
  return inside;
}

function railAt(outline: Vec2[], lengths: number[], distance: number, slices: Segment[], diameter: number): RailPoint {
  let edge = 0;
  while (edge < outline.length - 1 && distance > lengths[edge]) distance -= lengths[edge++];
  const a = outline[edge], c = outline[(edge + 1) % outline.length];
  const length = Math.max(lengths[edge], 1e-8);
  const dx = (c[0] - a[0]) / length, dy = (c[1] - a[1]) / length;
  const point: Vec2 = [a[0] + distance * dx, a[1] + distance * dy];
  const normal: Vec2 = [dy, -dx];
  let outer = -Infinity;
  for (const [p, q] of slices) {
    const xp = p[0] - point[0], yp = p[1] - point[1];
    const xq = q[0] - point[0], yq = q[1] - point[1];
    const t0 = xp * dx + yp * dy, t1 = xq * dx + yq * dy;
    if ((t0 <= 0) === (t1 <= 0)) continue;
    const t = t0 / (t0 - t1);
    const hit = (xp + (xq - xp) * t) * normal[0] + (yp + (yq - yp) * t) * normal[1];
    // Back faces from the far side of the stone cannot support this seat.
    if (hit >= -1.15 && hit < 1.75) outer = Math.max(outer, hit);
  }
  let seat = Number.isFinite(outer) ? Math.max(-.53, Math.min(-.23, outer + .018)) : -.34;
  // At a cut corner or a heart lobe, a tangent stone can project past the
  // neighbouring facet even when its centre is underneath the girdle.
  // Test the sideways crown, girdle and culet in plan, in millimetres.
  const clear = () => {
    for (const [halfWidth, depth] of [[.5, 0], [.39, .093], [.277, .155], [0, -.41]]) {
      for (const side of [-1, 0, 1]) {
        const along = side * halfWidth * diameter;
        const out = seat + .019 + diameter * depth + .025;
        if (!insideGirdle(outline, point[0] + normal[0]*out + dx*along,
          point[1] + normal[1]*out + dy*along)) return false;
      }
    }
    return true;
  };
  while (seat > -.78 && !clear()) seat -= .04;
  return {point, normal, distance: seat, blocked: outer > .115 || !clear()};
}

function railPosition(p: RailPoint, offset: number, z: number): Vec3 {
  return [p.point[0] + p.normal[0] * (p.distance + offset),
    p.point[1] + p.normal[1] * (p.distance + offset), z];
}

type HaloSeat = {point: Vec3; normal: Vec2};

// Refit the stock behind the hidden halo to the centre's pavilion. The
// full-height outside face of the solitaire gallery would mask the upper grains.
function fitHaloBearing(b: SettingBuilder, row: number, diameter: number) {
  const {links, groups} = metalComponents(b.base);
  const xs = b.outline.map(p => p[0]), ys = b.outline.map(p => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const rx = Math.max(...xs) - cx, ry = Math.max(...ys) - cy;
  const gallery = [...groups].find(([, g]) =>
    g.lo[2] > b.bandRadius && g.lo[0] < cx - .7*rx && g.hi[0] > cx + .7*rx &&
    g.lo[1] < cy - .7*ry && g.hi[1] > cy + .7*ry);
  if (!gallery) return;
  const [id, {lo, hi}] = gallery;
  const metal = b.editBaseMetal(), diamond = b.base.diamond;
  const sections = new Map<number, Segment[]>();

  function pavilionRadius(level: number, ux: number, uy: number) {
    let edges = sections.get(level);
    if (!edges) {
      edges = [];
      for (let k = 0; k < diamond.length; k += 18) {
        const points: Vec2[] = [];
        for (let j = 0; j < 3; j++) {
          const a = k + 6*j, c = k + 6*((j+1)%3);
          const za = diamond[a+2], zc = diamond[c+2];
          if ((za <= level) === (zc <= level)) continue;
          const t = (level-za)/(zc-za);
          points.push([diamond[a]+t*(diamond[c]-diamond[a])-cx,
            diamond[a+1]+t*(diamond[c+1]-diamond[a+1])-cy]);
        }
        if (points.length === 2) edges.push([points[0], points[1]]);
      }
      sections.set(level, edges);
    }
    let radius = 0;
    for (const [[ax, ay], [bx, by]] of edges) {
      const da = ux*ay - uy*ax, db = ux*by - uy*bx;
      if ((da > 0) === (db > 0)) continue;
      const t = da/(da-db);
      radius = Math.max(radius, (ax+t*(bx-ax))*ux + (ay+t*(by-ay))*uy);
    }
    return radius;
  }

  for (let i = 0; i < links.length; i++) {
    if (links[i] !== id) continue;
    const k = 6*i, x = metal[k]-cx, y = metal[k+1]-cy, r = Math.hypot(x,y);
    if (!r) continue;
    const ux = x/r, uy = y/r, oldZ = metal[k+2];
    const t = (oldZ-lo[2])/(hi[2]-lo[2]);
    const newZ = row + diameter*(-.34+.68*t);
    const oldR = pavilionRadius(oldZ,ux,uy), newR = pavilionRadius(newZ,ux,uy);
    if (!oldR || !newR) continue;
    const stock = Math.max(.012, Math.min(.21, r-oldR));
    metal[k] = cx + ux*(newR+stock);
    metal[k+1] = cy + uy*(newR+stock);
    metal[k+2] = newZ;
  }
}

// Seat all side-facing brilliants at one height. Intersect their tip and
// girdle with the actual centre facets, including the steps of an emerald.
function hiddenHaloHeight(gem: Float32Array, seats: HaloSeat[], diameter: number, target: number) {
  let height = target;
  const samples: Vec3[] = [];
  for(const {point:[x,y],normal:[nx,ny]} of seats) {
    for(const t of [0,.5,1]) {
      for(let j=0;j<(t===0 ? 1 : 16);j++) {
        const angle=2*Math.PI*j/16, across=diameter*.5*t*Math.cos(angle);
        const radius=-diameter*.41*(1-t);
        samples.push([x+nx*radius-ny*across,y+ny*radius+nx*across,diameter*.5*t*Math.sin(angle)]);
      }
    }
  }
  for(let i=0;i<gem.length;i+=18) {
    const x=gem[i],y=gem[i+1],z=gem[i+2];
    const dx=gem[i+6]-x,dy=gem[i+7]-y,ex=gem[i+12]-x,ey=gem[i+13]-y;
    const det=dx*ey-ex*dy;
    if(Math.abs(det)<1e-9)continue;
    for(const [px,py,h] of samples) {
      const u=((px-x)*ey-(py-y)*ex)/det, v=(dx*(py-y)-dy*(px-x))/det;
      if(u<0 || v<0 || u+v>1)continue;
      const facetZ=z+u*(gem[i+8]-z)+v*(gem[i+14]-z);
      height=Math.min(height,facetZ-h-.035);
    }
  }
  return height;
}

export function addHiddenHalo(b: SettingBuilder, carat: number, seatSource: Mounting = b.base, fittedClaws = false) {
  const outline = b.outline.filter((p, i, all) => {
    const q = all[(i + 1) % all.length];
    return Math.hypot(q[0] - p[0], q[1] - p[1]) > .0001;
  });
  if (outline.length < 3) return;
  const width = Math.max(...outline.map(p => p[0])) - Math.min(...outline.map(p => p[0]));
  // Set the row just underneath the fitted upper bearing at every carat.
  const diameter = hiddenHaloDiameter(carat);
  const targetHeight = b.lowerGirdle - diameter / 2 - .19;
  // The hidden-halo layout was fitted to the workshop basket before tipping.
  const slices = section(seatSource, targetHeight);
  const seats: HaloSeat[] = [];
  const lengths = outline.map((p,i) => {
    const q = outline[(i+1) % outline.length];
    return Math.hypot(q[0]-p[0], q[1]-p[1]);
  });
  const perimeter = lengths.reduce((sum, length) => sum + length, 0);
  // Find each free span between the mounting's actual claws. Distribute
  // complete stones within that span, keeping the first and last round clear
  // of the claw on either side, including at pointed ends and heart clefts.
  const samples = Math.ceil(perimeter / .13);
  const step = perimeter / samples;
  const rail = (distance: number) => railAt(outline, lengths, distance % perimeter, slices, diameter);
  const samplesOnRail = Array.from({length: samples}, (_, i) => rail(i * step));
  const blocked = samplesOnRail.findIndex(p => p.blocked);
  const runs: [number, number][] = [];
  if (blocked === -1) {
    runs.push([0, perimeter]);
  } else {
    let start = 0, open = false;
    for (let j = 1; j <= samples; j++) {
      const i = blocked + j;
      if (samplesOnRail[i % samples].blocked) {
        if (open) runs.push([start, (i - .5) * step - start]);
        open = false;
      } else if (!open) {
        start = (i - .5) * step;
        open = true;
      }
    }
  }
  const beads: RailPoint[] = [];
  const maxSpan = Math.max(0, ...runs.map(run => run[1]));
  // The atelier marquise at 10.33 × 5.49 mm uses sixteen 0.90 mm brilliants.
  // At this scale leave a larger shoulder-side margin in the two broad spans.
  const referenceMarquise = b.cut === "marquise" && Math.abs(width - 5.49) < .32 && runs.length === 6;
  const recipes=fittedRows as Record<string,Record<string,{z:number;shifts:number[];radial?:number[];rotation?:number[]}>>;
  const fit=fittedClaws ? recipes[b.cut]?.[Math.round(carat*100)] : undefined;
  const station=(distance:number,offset:number)=>{
    const p=rail((distance+perimeter)%perimeter);
    return {...p,distance:p.distance+offset};
  };
  for (const [start, extent] of runs) {
    let count = Math.floor((extent + .13) / (diameter + .04));
    if (referenceMarquise && extent > maxSpan - .13) count--;
    if (count < 1) continue;
    const spacing = Math.min(extent / count, diameter + .14);
    const firstEdge = start + (extent - count * spacing) / 2;
    const shift=seats.length;
    const centres=Array.from({length:count},(_,i)=>firstEdge+(i+.5)*spacing+(fit?.shifts[shift+i]??0));
    const radial=Array.from({length:count},(_,i)=>fit?.radial?.[shift+i]??0);
    for(let i=0;i<count;i++){
      const p=station(centres[i],radial[i]);
      const turn=(fit?.rotation?.[shift+i]??0)*Math.PI/180;
      const [nx,ny]=p.normal,cs=Math.cos(turn),sn=Math.sin(turn);
      seats.push({point:railPosition(p,.019,targetHeight),normal:[cs*nx-sn*ny,sn*nx+cs*ny]});
      // Shared grains follow both neighbouring stones on the same bearing.
      const between=i ? (centres[i-1]+centres[i])/2 : centres[i]-spacing/2;
      beads.push(station(between,i ? (radial[i-1]+radial[i])/2 : radial[i]));
    }
    if(blocked!==-1)beads.push(station(centres[count-1]+spacing/2,radial[count-1]));
  }
  // The calibrated row stays at its original elevation under the girdle.
  const z=fit?.z ?? hiddenHaloHeight(b.base.diamond,seats,diameter,targetHeight);
  for(const seat of seats) {
    seat.point[2]=z;
    b.gem(seat.point,diameter,[...seat.normal,0]);
  }
  fitHaloBearing(b, z, diameter);
  // Two shared grains at each gap. Root each one in the gallery before
  // turning the tip forward onto the adjacent sideways brilliants.
  for (const p of beads) for (const side of [-1, 1]) {
    const foot = railPosition(p, -.14*diameter, z+side*.375*diameter);
    const neck = railPosition(p, -.03*diameter, z+side*.33*diameter);
    const head = railPosition(p, .10*diameter, z+side*.28*diameter);
    b.tube([foot, neck, head], [.15*diameter, .125*diameter, .115*diameter], false, 12);
    b.bead(head, .14*diameter);
  }
  for (const side of [-1, 1]) {
    const path = samplesOnRail.filter((_,i) => i%2 === 0)
      .map(p => railPosition(p, -.14*diameter, z+side*.375*diameter));
    b.tube(path,.095*diameter,true,12);
  }
}
