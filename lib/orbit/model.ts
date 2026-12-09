import {applyNormalPrediction} from "./mesh-normal-prediction";
import {inflateModelDelivery} from "./delivery-compression";
import {transposeMounting} from "./mesh-byte-layout.mjs";
import type {HaloSeat} from "./halo-finish";
import type {Framing} from "./framing";
export type Mounting = {
  bandShank?: import("./demi-tour-polish").BandShank;
  ringEngraving?: boolean;
  // Half-open index interval for metal surfaces lit by the continuous studio strips.
  studioPolishIndices?: [number, number];
  // Pavé shoulders and their matching lower shank sample the room per pixel.
  reflectedShankIndices?: [number, number];
  // Finished prongs are appended as one contiguous group after the shank and rail.
  clawIndexStart?: number;
  clawVertexStart?: number;
  clawPolishZ?: [number, number];
  engravingPlacement?: {scale: number; centerY: number};
  metal: Float32Array;
  indices: Uint16Array | Uint32Array;
  diamond: Float32Array;
  headDiamondLength?: number;
  haloFaces?: HaloSeat[];
  haloCrown?: ImageData;
  crown?: {minViewZ: number; plane: "xy" | "xz"; image: ImageData; vertexCount: number; bounds: [number, number, number, number]};
};

// The compact format stores each 16-bit component as a delta stream split into
// low and high bytes. This keeps the shape of indexed meshes intact and makes
// repeated jewellery geometry inexpensive to transmit with HTTP compression.
function readCompact(data: ArrayBuffer, vertices: number, elements: number, facets: number): Mounting {
  if (16 + (vertices + facets) * 12 + elements * 2 !== data.byteLength)
    throw new Error("Incomplete compact mounting");
  const bytes = new Uint8Array(data);
  let offset = 16;
  function columns(out: Float32Array | Uint16Array, count: number, stride: number, start: number, scale: number) {
    for (let component = 0; component < 3; component++) {
      const low = offset, high = low + count;
      let previous = 0;
      for (let i = 0; i < count; i++) {
        previous = (previous + bytes[low+i] + (bytes[high+i] << 8)) & 0xffff;
        // The index destination retains the unsigned bit pattern on assignment.
        out[i*stride + start + component] = ((previous << 16) >> 16) / scale;
      }
      offset += count * 2;
    }
  }
  const metal = new Float32Array(vertices * 6), diamond = new Float32Array(facets * 6);
  const indices = new Uint16Array(elements);
  columns(metal, vertices, 6, 0, 512);
  columns(metal, vertices, 6, 3, 32767);
  columns(indices, elements / 3, 3, 0, 1);
  columns(diamond, facets, 6, 0, 2048);
  columns(diamond, facets, 6, 3, 32767);
  return {metal, indices, diamond};
}

export function readMounting(data: ArrayBuffer): Mounting {
  const input = new Uint8Array(data);
  if (input[0] === 0x1f && input[1] === 0x8b) {
    const expanded = inflateModelDelivery(input);
    data = expanded.buffer.slice(expanded.byteOffset, expanded.byteOffset + expanded.byteLength) as ArrayBuffer;
  }
  if (data.byteLength < 16) throw new Error("Invalid mounting");
  const format = new DataView(data).getUint32(0);
  const predicted = format === 0x444e334e || format === 0x444e334d; // DN3N, DN3M
  if (predicted || format === 0x444e3353)
    data = transposeMounting(new Uint8Array(data), true).buffer;
  const header = new DataView(data);
  const version = header.getUint32(0);
  if (version !== 0x444e3344 && version !== 0x444e3351) throw new Error("Invalid mounting");
  const vertices = header.getUint32(4, true);
  const elements = header.getUint32(8, true);
  const facets = header.getUint32(12, true);
  if (!vertices || !facets || facets % 3 || elements % 3) throw new Error("Incomplete mounting");
  if (version === 0x444e3351) return readCompact(data, vertices, elements, facets);
  const indexOffset = 16 + vertices * 24;
  const gemOffset = Math.ceil((indexOffset + elements * 2) / 4) * 4;
  if (gemOffset + facets * 24 !== data.byteLength) throw new Error("Incomplete mounting");
  const metal = new Float32Array(data, 16, vertices * 6);
  const indices = new Uint16Array(data, indexOffset, elements);
  if (predicted) applyNormalPrediction(metal, indices, format === 0x444e334d, "decode");
  return {
    metal,
    indices,
    diamond: new Float32Array(data, gemOffset),
  };
}

// Map the original face-up photograph in stone coordinates so it follows rotation.
export function setCrownPhoto(model: Mounting, image: ImageData, vertexCount = model.diamond.length / 6, plane: "xy" | "xz" = "xy", minViewZ = .86) {
  let left=Infinity, right=-Infinity, top=-Infinity, bottom=Infinity;
  for (let i=0;i<vertexCount*6;i+=6) {
    const x=model.diamond[i], y=plane==="xz" ? model.diamond[i+2] : model.diamond[i+1];
    left=Math.min(left,x); right=Math.max(right,x);
    top=Math.max(top,y); bottom=Math.min(bottom,y);
  }
  model.crown={plane,image,vertexCount,minViewZ,bounds:[left,top,1/(right-left),1/(bottom-top)]};
}

// Stackless bounding-volume hierarchy for tracing the light path through the cut stone.
// Each node stores its bounds and the next node to visit when its box is missed.
export function facetTree(diamond: Float32Array) {
  const nodes: number[] = [], triangles: number[] = [];
  const ids = Array.from({length: diamond.length / 18}, (_, i) => i);
  function build(faces: number[]) {
    const node = nodes.length;
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const face of faces) for (let j = 0; j < 3; j++) for (let axis = 0; axis < 3; axis++) {
      const v = diamond[face * 18 + j * 6 + axis];
      min[axis] = Math.min(v, min[axis]); max[axis] = Math.max(v, max[axis]);
    }
    nodes.push(...min, 0, ...max, -1);
    if (faces.length <= 4) {
      nodes[node + 7] = triangles.length / 12;
      for (const face of faces) {
        const k = face * 18;
        triangles.push(diamond[k], diamond[k+1], diamond[k+2], 0);
        for (const offset of [6, 12]) triangles.push(
          diamond[k+offset]-diamond[k], diamond[k+offset+1]-diamond[k+1], diamond[k+offset+2]-diamond[k+2], 0);
      }
      // Pad leaves to four slots so the fragment shader needs no second index buffer.
      for (let j = faces.length; j < 4; j++) triangles.push(...Array(12).fill(0));
    } else {
      const span = max.map((v, i) => v - min[i]);
      const axis = span.indexOf(Math.max(...span));
      const centroid = (f: number) => diamond[f*18+axis] + diamond[f*18+6+axis] + diamond[f*18+12+axis];
      faces.sort((a, b) => centroid(a) - centroid(b));
      const mid = faces.length >> 1;
      build(faces.slice(0, mid)); build(faces.slice(mid));
    }
    nodes[node+3] = nodes.length / 8;
  }
  build(ids);
  const count = nodes.length / 8;
  const height = Math.ceil((nodes.length + triangles.length) / (256 * 4));
  const pixels = new Float32Array(256 * height * 4);
  pixels.set(nodes); pixels.set(triangles, nodes.length);
  return {count, height, pixels};
}

export function cameraBasis(yaw: number, pitch: number, roll = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw), h = Math.cos(pitch), v = Math.sin(pitch);
  // Columns are screen right, up and towards the camera. Both angles wrap at 360°.
  const basis = new Float32Array([c, s, 0, -s*v, c*v, h, s*h, -c*h, v]);
  if (roll) {
    const cr = Math.cos(roll), sr = Math.sin(roll);
    for (let i=0;i<3;i++) {
      const right=basis[i], up=basis[i+3];
      basis[i]=cr*right+sr*up;
      basis[i+3]=cr*up-sr*right;
    }
  }
  return basis;
}

export type TurnPhoto = {sheet: HTMLImageElement; tile: number; basis: Float32Array};

export type OrbitRenderer = {
  setTurnPhoto?(photo: TurnPhoto | null): void;
  setModel(model: Mounting): void;
  draw(basis: Float32Array, colour: number, interactive?: boolean, framing?: Framing): void;
  dispose(): void;
};
