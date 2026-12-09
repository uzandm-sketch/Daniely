import {inflateModelDelivery} from "./delivery-compression";
import {readMounting, type Mounting} from "./model";

const root = "/models/solitaire-ogive-v1";
const cuts = new Set(["round", "oval", "pear", "marquise", "emerald", "princess", "cushion", "asscher", "radiant", "heart",
  "collection-round", "collection-oval", "collection-heart"]);
const weights = new Set([100, 150, 200, 300, 400]);

type Head = {vertices: Float32Array; faces: Uint16Array};
let headRequest: Promise<Head> | undefined;

async function loadBytes(url: string, signal?: AbortSignal) {
  const response = await fetch(url, {signal});
  if (!response.ok) throw new Error(`Unable to load solitaire geometry (${response.status})`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  return bytes[0] === 0x1f && bytes[1] === 0x8b ? inflateModelDelivery(bytes) : bytes;
}

function header(bytes: Uint8Array) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function decodeHead(bytes: Uint8Array): Head {
  const view = header(bytes);
  if (view.getUint32(0) !== 0x4f474831) throw new Error("Invalid solitaire tip");
  const vertices = view.getUint32(4, true), faces = view.getUint32(8, true);
  const indexOffset = 12 + vertices * 24;
  if (!vertices || !faces || indexOffset + faces * 6 !== bytes.length) throw new Error("Incomplete solitaire tip");
  return {
    vertices: new Float32Array(bytes.buffer, bytes.byteOffset + 12, vertices * 6),
    faces: new Uint16Array(bytes.buffer, bytes.byteOffset + indexOffset, faces * 3),
  };
}

function loadHead() {
  // The tip is shared. Changing the currently selected carat cancels only its
  // individual mounting request, leaving the shared download available.
  headRequest ??= loadBytes(`${root}/head.ogv`).then(decodeHead).catch(error => {
    headRequest = undefined;
    throw error;
  });
  return headRequest;
}

function maskHas(mask: Uint8Array, index: number) {
  return (mask[index >>> 3] & (1 << (index & 7))) !== 0;
}

function graft(source: Mounting, bytes: Uint8Array, tip: Head): Mounting {
  const view = header(bytes);
  const oldVertices = view.getUint32(4, true), oldFaces = view.getUint32(8, true);
  const extras = view.getUint32(12, true), seams = view.getUint32(16, true), tips = view.getUint32(20, true);
  if (oldVertices !== source.metal.length / 6 || oldFaces !== source.indices.length / 3 || !tips || tips > 8)
    throw new Error("Solitaire tip patch does not match the mounting");
  const vertexMaskLength = Math.ceil(oldVertices / 8), faceMaskLength = Math.ceil(oldFaces / 8);
  const vertices = bytes.subarray(24, 24 + vertexMaskLength);
  const faces = bytes.subarray(24 + vertexMaskLength, 24 + vertexMaskLength + faceMaskLength);
  const extraOffset = Math.ceil((24 + vertexMaskLength + faceMaskLength) / 4) * 4;
  const seamOffset = extraOffset + extras * 24;
  const stationOffset = Math.ceil((seamOffset + seams * 6) / 8) * 8;
  if (stationOffset + tips * 48 !== bytes.length) throw new Error("Incomplete solitaire tip patch");
  const map = new Uint32Array(oldVertices);
  let retainedVertices = 0, retainedFaces = 0;
  for (let i = 0; i < oldVertices; i++) if (maskHas(vertices, i)) map[i] = retainedVertices++;
  for (let i = 0; i < oldFaces; i++) if (maskHas(faces, i)) retainedFaces++;
  const tipVertices = tip.vertices.length / 6;
  const total = retainedVertices + extras + tips * tipVertices;
  const metal = new Float32Array(total * 6);
  const indices = new (total > 65535 ? Uint32Array : Uint16Array)((retainedFaces + seams) * 3 + tips * tip.faces.length);
  for (let i = 0; i < oldVertices; i++) {
    if (!maskHas(vertices, i)) continue;
    const offset = map[i] * 6;
    for (let j = 0; j < 6; j++) metal[offset + j] = source.metal[i * 6 + j];
  }
  let index = 0;
  for (let i = 0; i < oldFaces; i++) {
    if (!maskHas(faces, i)) continue;
    for (let j = 0; j < 3; j++) indices[index++] = map[source.indices[i * 3 + j]];
  }
  metal.set(new Float32Array(bytes.buffer, bytes.byteOffset + extraOffset, extras * 6), retainedVertices * 6);
  indices.set(new Uint16Array(bytes.buffer, bytes.byteOffset + seamOffset, seams * 3), index);
  index += seams * 3;
  const stations = new Float64Array(bytes.buffer, bytes.byteOffset + stationOffset, tips * 6);
  for (let i = 0; i < tips; i++) {
    const start = retainedVertices + extras + i * tipVertices;
    const [c, s, x, y, z, scale] = stations.subarray(i * 6, (i + 1) * 6);
    for (let j = 0; j < tip.vertices.length; j += 6) {
      const k = start * 6 + j;
      const px = tip.vertices[j], py = tip.vertices[j + 1];
      const nx = tip.vertices[j + 3], ny = tip.vertices[j + 4];
      metal[k] = x + scale * (c * px - s * py);
      metal[k + 1] = y + scale * (s * px + c * py);
      metal[k + 2] = z + scale * tip.vertices[j + 2];
      metal[k + 3] = c * nx - s * ny;
      metal[k + 4] = s * nx + c * ny;
      metal[k + 5] = tip.vertices[j + 5];
    }
    for (let j = 0; j < tip.faces.length; j++) indices[index++] = start + tip.faces[j];
  }
  return {...source, metal, indices};
}

export async function applySolitaireOgive(source: Mounting, cut: string, weight: number, signal?: AbortSignal): Promise<Mounting> {
  if (!cuts.has(cut) || !weights.has(weight)) return source;
  const bytes = await loadBytes(`${root}/${cut}/${weight}.ogv`, signal);
  const tag = header(bytes).getUint32(0);
  if (tag === 0x444e3344 || tag === 0x444e3353) {
    // The two approved 4 ct mountings retain the exact CAD reviewed in studio.
    if (weight !== 400 || (cut !== "round" && cut !== "oval")) throw new Error("Unexpected complete solitaire mounting");
    const original = readMounting(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    if (source.diamond.length !== original.diamond.length) throw new Error("Solitaire stone does not match approved mounting");
    return {...source, metal: original.metal, indices: original.indices};
  }
  if (tag !== 0x4f475031) throw new Error("Invalid solitaire tip patch");
  const tip = await loadHead();
  signal?.throwIfAborted();
  return graft(source, bytes, tip);
}
