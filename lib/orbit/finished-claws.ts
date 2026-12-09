import type {Mounting} from "./model";
import measurements from "./finished-claw-recipes.json";

type Interval = [number, number];
// Outward unit XY, radius of the straight bearing, radius of its nose, crown Z at the nose.
type Prong = [number, number, number, number, number];
type Recipe = {
  vertexCount: number; indexCount: number; diameter: number; anchor: number; shift: number;
  band: Interval[]; rail: Interval[]; prongs: Prong[];
};
const recipes = measurements as unknown as Record<string, Record<string, Recipe>>;
// The neighbouring rows share vertices around and along the complete polished wire.
const lowerRows = 42, bendRows = 29, sides = 48;
const bendAngle = 1.68;

function position(prong: Prong, recipe: Recipe, t: number, theta: number) {
  const [x, y, shoulder, tip, tipHeight] = prong;
  const diameter = recipe.diameter;
  const radius = diameter * .5;
  const foot = recipe.anchor - .52 * diameter;
  const arc = (shoulder - tip) / (1 - Math.cos(bendAngle));
  const bearing = tipHeight + recipe.shift + .025 * diameter - arc * Math.sin(bendAngle);
  let r: number, z: number, nr: number, nz: number, gauge: number;
  if (t <= 1) {
    const u = t - .76;
    const s = Math.max(0, Math.min(1, (u + .20) / .40));
    // Integral of a smoothstep slows the radial travel to a true vertical bearing.
    const stop = Math.max(u - .20, 0) + .40 * (s ** 3 - .5 * s ** 4);
    r = shoulder * (t - stop) / .76;
    z = foot + (bearing - foot) * t;
    const dr = shoulder * (1 - s * s * (3 - 2 * s)) / .76;
    const len = Math.hypot(dr, bearing - foot);
    nr = (bearing - foot) / len;
    nz = -dr / len;
    gauge = radius;
  } else {
    const u = t - 1, angle = bendAngle * u;
    nr = Math.cos(angle);
    nz = Math.sin(angle);
    r = shoulder - arc * (1 - nr);
    z = bearing + arc * nz;
    // Start the taper with zero slope where the roll meets the parallel shank.
    gauge = radius * (1 - u * u);
  }
  const c = gauge * Math.cos(theta), s = gauge * Math.sin(theta);
  return [(r + c * nr) * x - s * y, (r + c * nr) * y + s * x, z + c * nz];
}

function appendWire(prong: Prong, recipe: Recipe, metal: number[], indices: number[]) {
  const first = metal.length / 6;
  const d = .00002;
  const rows = lowerRows + bendRows;
  for (let row = 0; row < rows; row++) {
    const t = row <= lowerRows ? row / lowerRows : 1 + (row - lowerRows) / bendRows;
    for (let side = 0; side < sides; side++) {
      const theta = side * Math.PI * 2 / sides;
      const p = position(prong, recipe, t, theta);
      const a = position(prong, recipe, t, theta + d), b = position(prong, recipe, t, theta - d);
      const c = position(prong, recipe, t + d, theta), e = position(prong, recipe, t - d, theta);
      const ax = a[0] - b[0], ay = a[1] - b[1], az = a[2] - b[2];
      const bx = c[0] - e[0], by = c[1] - e[1], bz = c[2] - e[2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const len = Math.hypot(nx, ny, nz);
      metal.push(...p, nx / len, ny / len, nz / len);
      if (row + 1 < rows) {
        const i = first + row * sides + side, j = first + row * sides + (side + 1) % sides;
        indices.push(i, j, i + sides, j, j + sides, i + sides);
      }
    }
  }
  const last = metal.length / 6;
  metal.push(...position(prong, recipe, 2, 0), -prong[0]*Math.sin(bendAngle), -prong[1]*Math.sin(bendAngle), Math.cos(bendAngle));
  const base = metal.length / 6;
  metal.push(0, 0, recipe.anchor - .52 * recipe.diameter, 0, 0, -1);
  for (let side = 0; side < sides; side++) {
    const i = first + (rows - 1) * sides + side, j = first + (rows - 1) * sides + (side + 1) % sides;
    indices.push(i, j, last, first + (side + 1) % sides, first + side, base);
  }
}

/** Replace the whole set of claws on the fitted native solitaire. Coordinates are workshop millimetres. */
export function applyFinishedClaws(source: Mounting, cut: string, weight: number): Mounting {
  const recipe = recipes[cut]?.[weight];
  if (!recipe || source.metal.length !== recipe.vertexCount * 6 || source.indices.length !== recipe.indexCount) return source;
  const metal: number[] = [], indices: number[] = [];
  function part(ranges: Interval[], translate: number) {
    const vertices = new Map<number, number>();
    for (const [start, stop] of ranges) {
      for (let i = start; i < stop; i++) {
        const vertex = source.indices[i];
        let newVertex = vertices.get(vertex);
        if (newVertex === undefined) {
          newVertex = metal.length / 6;
          vertices.set(vertex, newVertex);
          const p = vertex * 6, v = source.metal;
          metal.push(v[p], v[p+1], v[p+2] + translate, v[p+3], v[p+4], v[p+5]);
        }
        indices.push(newVertex);
      }
    }
  }
  // The calibrated shift moves the diamond and its native gallery rail together.
  // The heel of the swept claw always lands at the measured original shank height.
  part(recipe.band, 0);
  part(recipe.rail, recipe.shift);
  const clawIndexStart = indices.length, clawVertexStart = metal.length / 6;
  for (const prong of recipe.prongs) appendWire(prong, recipe, metal, indices);
  const diamond = source.diamond.slice();
  for (let i = 2; i < diamond.length; i += 6) diamond[i] += recipe.shift;
  return {...source, metal: Float32Array.from(metal), diamond,
    indices: metal.length / 6 < 65536 ? Uint16Array.from(indices) : Uint32Array.from(indices),
    clawIndexStart, clawVertexStart};
}
