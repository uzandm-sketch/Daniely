import type {SettingBuilder, Vec2, Vec3} from "./builder";
import {normalized} from "./head-contours";

// Both rails carry the shared beads and keep the underside of each pavilion open.
export function haloRow(b: SettingBuilder, centres: Vec2[], diameter: number, z: number,
  profile: "flat" | "scalloped") {
  const sides = centres.length, steps = profile === "scalloped" ? 6 : 10, count = sides * steps;
  const perimeterPoint = (i: number) => centres[(i + sides) % sides];
  const wall = diameter * .32;
  const halfThickness = diameter * .105;
  const section = [
    [-1, .09], [-.75, 0], [.75, 0], [1, .09],
    [1, .88], [.68, 1], [-.68, 1], [-1, .88],
  ];
  for (const side of [-1, 1]) {
    const rows: Vec3[][] = [];
    for (let i = 0; i < sides; i++) {
      const p0 = perimeterPoint(i - 1), p1 = centres[i];
      const p2 = perimeterPoint(i + 1), p3 = perimeterPoint(i + 2);
      for (let j = 0; j < steps; j++) {
        const t = j / steps;
        const crest = profile === "scalloped" ? Math.sin(Math.PI * t) ** 4 : 0;
        const point: number[] = [], tangent: number[] = [];
        for (let axis = 0; axis < 2; axis++) {
          const x = p1[axis], y = p2[axis];
          const m = (y - p0[axis]) / 2, n = (p3[axis] - x) / 2;
          const a = 2*(x-y) + m+n, c = 3*(y-x) - 2*m-n;
          point.push(((a*t + c)*t + m)*t + x);
          tangent.push((3*a*t + 2*c)*t + m);
        }
        const length = Math.hypot(...tangent);
        const nx = tangent[1]/length, ny = -tangent[0]/length;
        const top = z - diameter * (profile === "flat" ? .11 : .48 - .47*crest);
        const bottom = z - diameter * (1.09 - .08*crest);
        rows.push(section.map(([horizontal, vertical]): Vec3 => {
          const r = side*wall + horizontal*halfThickness - side*.028*vertical;
          return [point[0]+r*nx, point[1]+r*ny, top + (bottom-top)*vertical];
        }));
      }
    }
    const columns = section.length, normals: Vec3[] = [], indices: number[] = [];
    for (let i = 0; i < count; i++) for (let j = 0; j < columns; j++) {
      const next = (i+1)%count, across = (j+1)%columns;
      const before = rows[(i+count-1)%count][j], after = rows[next][j];
      const left = rows[i][(j+columns-1)%columns], right = rows[i][across];
      const dx = after[0]-before[0], dy = after[1]-before[1], dz = after[2]-before[2];
      const ex = right[0]-left[0], ey = right[1]-left[1], ez = right[2]-left[2];
      normals.push(normalized(ey*dz-ez*dy, ez*dx-ex*dz, ex*dy-ey*dx));
      const a = i*columns+j, c = next*columns+j, d = next*columns+across, e = i*columns+across;
      indices.push(a,e,d, a,d,c);
    }
    b.metalMesh(rows.flat(),normals,indices);
  }
  for (let i = 0; i < sides; i++) {
    const a = centres[i], c = perimeterPoint(i+1);
    const nx = c[1]-a[1], ny = a[0]-c[0], length = Math.hypot(nx,ny);
    const x = (a[0]+c[0])/2, y = (a[1]+c[1])/2;
    const reach = wall/length;
    b.tube([[x-nx*reach,y-ny*reach,z-diameter*.78],[x+nx*reach,y+ny*reach,z-diameter*.78]],
      diameter*.13,false,8);
  }
}
