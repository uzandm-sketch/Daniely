import type {Mounting} from "./model";
import {tennisEstimate, tennisPairPitch} from "../tennis-emerald-round";

// Local X follows each link and local +Z points out of its table.
// The two link masters are centred at −6 and +6 mm, and the clasp at +12 mm.
export function tennisBracelet(master: Mounting, lengthCm: number): Mounting {
  const {pairs} = tennisEstimate(lengthCm);
  const length = lengthCm * 10;
  const radius = length / (2 * Math.PI);
  const scale = 14.4 / (radius + 1);
  const claspLength = length - pairs * tennisPairPitch;
  const claspFirst = master.metal.findIndex((x, i) => i % 6 === 0 && x > 9) / 6;
  const linkIndices = master.indices.findIndex(index => index >= claspFirst);
  const vertexCount = pairs * claspFirst + master.metal.length / 6 - claspFirst;
  const indexCount = (pairs-1)*linkIndices + master.indices.length;
  const metal = new Float32Array(vertexCount * 6);
  const indices = vertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);
  const diamond = new Float32Array(pairs * master.diamond.length);
  let metalOffset = 0, indexOffset = 0;

  function place(input: Float32Array, output: Float32Array, offset: number, count: number, pair: number) {
    const positions = [2.22, 6.17, -claspLength / 2].map(distance => {
      const angle = (distance + pair * tennisPairPitch) / radius + Math.PI / 2;
      return [Math.cos(angle), Math.sin(angle)];
    });
    for (let i = 0; i < count; i += 6) {
      const x = input[i], clasp = x > 9, emerald = x < 0;
      const [c,s] = positions[clasp ? 2 : emerald ? 0 : 1];
      const longitudinal = clasp ? (x - 12) * claspLength : x - (emerald ? -6 : 6);
      const radial = radius + input[i+2];
      const j = offset+i;
      output[j] = scale * (c*radial - s*longitudinal);
      output[j+1] = scale * (s*radial + c*longitudinal);
      output[j+2] = 3.3 + scale * input[i+1];
      const nx = input[i+3] / (clasp ? claspLength : 1), ny = input[i+4], nz = input[i+5];
      const norm = Math.hypot(nx,ny,nz);
      output[j+3] = (-s*nx + c*nz) / norm;
      output[j+4] = (c*nx + s*nz) / norm;
      output[j+5] = ny / norm;
    }
  }
  for (let pair = 0; pair < pairs; pair++) {
    const includeClasp = pair === 0;
    const n = includeClasp ? master.metal.length : claspFirst*6;
    const m = includeClasp ? master.indices.length : linkIndices;
    place(master.metal, metal, metalOffset, n, pair);
    place(master.diamond, diamond, pair*master.diamond.length, master.diamond.length, pair);
    for(let i=0;i<m;i++) indices[indexOffset+i] = metalOffset/6 + master.indices[i];
    metalOffset += n;
    indexOffset += m;
  }
  return {metal,indices,diamond};
}
