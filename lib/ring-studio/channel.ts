import type { Mounting } from "../orbit/model";
import { SettingBuilder, type Vec3 } from "./builder";
import { shoulderStart } from "./accents";
import section from "./channel-section.json";

// A four-seat strip cut directly from one EU 51 workshop alliance. Its first
// section bisects a pair of shared beads. The last section is plain gold beyond
// the fourth seat. Two mirrored strips make one eight-stone shoulder.
function words(encoded: string) {
  const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
  return new Uint16Array(bytes.buffer);
}
const strip = new Int16Array(words(section.vertices).buffer);
const faces = words(section.triangles);
const referencePitch = 13.056 * Math.PI / 180;
const referenceBore = 8.117;
const innerRadius = (base: Mounting) => {
  let r = Infinity;
  for (let i = 0; i < base.metal.length; i += 6) {
    if (base.metal[i + 2] < 0) r = Math.min(r, Math.hypot(base.metal[i], base.metal[i + 2]));
  }
  return r;
};

// Each workshop base has a separate indexed shank. Follow connected triangles
// from below the finger to remove it without clipping a single basket triangle.
function existingHead(base: Mounting): Mounting {
  const {metal, indices} = base, n = metal.length / 6;
  const parent = Uint16Array.from({length: n}, (_, i) => i);
  function root(i: number) {
    while (i !== parent[i]) { parent[i] = parent[parent[i]]; i = parent[i]; }
    return i;
  }
  for (let i = 0; i < indices.length; i += 3) {
    const k = root(indices[i]);
    parent[root(indices[i+1])] = k;
    parent[root(indices[i+2])] = k;
  }
  const shank = new Set<number>();
  for (let i = 0; i < n; i++) if (metal[i*6+2] < 0) shank.add(root(i));
  const map = new Int32Array(n).fill(-1), vertices: number[] = [], retained: number[] = [];
  for (let i = 0; i < n; i++) {
    if (shank.has(root(i))) continue;
    map[i] = vertices.length/6;
    vertices.push(...metal.subarray(i*6,i*6+6));
  }
  for (const i of indices) if (map[i] >= 0) retained.push(map[i]);
  return { metal: Float32Array.from(vertices), indices: Uint16Array.from(retained), diamond: base.diamond };
}

export function channelRing(base: Mounting, cut: string): Mounting {
  const original = new SettingBuilder(base, cut);
  const diameter = Math.min(1.35, original.bandWidth * .84);
  const b = new SettingBuilder(existingHead(base), cut);
  const bore = innerRadius(base), scale = diameter / 2;
  // Keep the visible seat, bead and rim section proportional to the reference.
  // Leave extra depth below the pavilion for a 1.45 mm solid palm at 1.35 mm.
  const extra = Math.max(0, 1.45 - 1.80*scale);
  const radiusAt = (h: number) => bore + h*scale + extra*Math.min(1,h/1.14);
  const seatRadius = radiusAt(9.45-referenceBore);
  const pitch = (diameter+.07)/seatRadius;
  const first = shoulderStart(original, diameter);
  const middle = first + 3.5*pitch;
  const points: Vec3[] = [], normals: Vec3[] = [], indices: number[] = [];

  function vertex(i: number, angle: number, direction: number) {
    const h = strip[i+2]/10000, r = radiusAt(h);
    const s = Math.sin(angle), c = Math.cos(angle);
    const tangential = direction*strip[i+3]*(referenceBore+h)*referencePitch/(r*pitch);
    const axial = strip[i+4]/scale, radial = strip[i+5]/(scale+(h<1.14?extra/1.14:0));
    const length = Math.hypot(tangential, axial, radial) || 1;
    points.push([s*r,strip[i+1]/10000*scale,c*r]);
    normals.push([(c*tangential+s*radial)/length,axial/length,(c*radial-s*tangential)/length]);
  }
  function shoulder(side: number, half: number) {
    const offset = points.length, dir = side*half;
    for (let i=0; i<strip.length; i+=6) {
      vertex(i,side*middle + dir*pitch*strip[i]/1000,dir);
    }
    for (let i=0; i<faces.length; i+=3) {
      indices.push(offset+faces[i],offset+faces[i+(dir>0?1:2)],offset+faces[i+(dir>0?2:1)]);
    }
    return section.plainEdge.map(i => offset+i);
  }
  const topRight = shoulder(1,-1), lowerRight = shoulder(1,1);
  const topLeft = shoulder(-1,-1), lowerLeft = shoulder(-1,1);
  function plainArc(start: number[], finish: number[], from: number, to: number) {
    const steps = Math.ceil(Math.abs(to-from)/.065);
    let previous = start;
    for (let k=1; k<=steps; k++) {
      const angle = from + (to-from)*k/steps;
      const next = k===steps ? finish : section.plainEdge.map(i => {
        vertex(6*i,angle,1);
        return points.length-1;
      });
      for (let j=0; j<next.length; j++) {
        const after = (j+1)%next.length;
        const a = previous[j], b = next[j], c = next[after], d = previous[after];
        const u = points[b].map((x,i) => x-points[a][i]);
        const v = points[c].map((x,i) => x-points[a][i]);
        const n = normals[a];
        const forward = (u[1]*v[2]-u[2]*v[1])*n[0] + (u[2]*v[0]-u[0]*v[2])*n[1] + (u[0]*v[1]-u[1]*v[0])*n[2] > 0;
        if (forward) indices.push(a,b,c,a,c,d);
        else indices.push(a,c,b,a,d,c);
      }
      previous=next;
    }
  }
  const span = pitch*strip[6*section.plainEdge[0]]/1000;
  plainArc(topLeft,topRight,-middle+span,middle-span);
  plainArc(lowerRight,lowerLeft,middle+span,2*Math.PI-middle-span);
  b.metalMesh(points,normals,indices);
  for (const side of [-1,1]) for (let i=0; i<8; i++) {
    const angle=side*(first+i*pitch), s=Math.sin(angle), c=Math.cos(angle);
    b.gem([s*seatRadius,0,c*seatRadius],diameter,[s,0,c]);
  }
  // The workshop rail is drilled underneath its stones. Keep the whole
  // signature on the continuous inner lip at the same three-o'clock angle.
  return {...b.finish(), engravingPlacement:{scale:.5,centerY:-.495}};
}
