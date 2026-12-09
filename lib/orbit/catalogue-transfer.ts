import {inflateModelDelivery} from "./delivery-compression";

// Keep one recently used independent model per gallery turn, bounded across the
// whole catalogue. Pending fetches retain the caller's cancellation semantics.
const bases = new Map<string, Uint8Array>();

function uncompressed(input: Uint8Array) {
  return input[0] === 0x1f && input[1] === 0x8b ? inflateModelDelivery(input) : input;
}

export async function expandCatalogueMesh(buffer: ArrayBuffer, url: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  const header = new DataView(buffer);
  if (buffer.byteLength < 16 || header.getUint32(0) !== 0x444e3352) return buffer;
  const version = header.getUint8(4), mode = header.getUint8(5);
  const weight = header.getUint16(6, true), length = header.getUint32(8, true), count = header.getUint32(12, true);
  const file = new URL(url, window.location.origin);
  const closed = version === 2 && /^\/models\/pendant-bezel\/[a-z]+\/\d+-closed\.bin$/.test(file.pathname);
  const family = version === 1 && /\/\d+(?:-open)?\.bin$/.test(file.pathname);
  const supportedWeight = [100, 150, 200, 300, 400].includes(weight) || (weight === 250 && file.pathname.startsWith("/models/prong-studs/"));
  if ((!closed && !family) || mode > 1 || !supportedWeight ||
      length > 32 * 1024 * 1024 || count > length) {
    throw new Error("Unsupported catalogue mesh");
  }
  file.pathname = closed
    ? file.pathname.replace(/\d+-closed\.bin$/, weight + "-open.bin")
    : file.pathname.replace(/\d+(-open)?\.bin$/, weight + "$1.bin");
  const key = file.href;
  let base = bases.get(key);
  if (!base) {
    const response = await fetch(key, {signal});
    if (!response.ok) throw new Error("Reference mesh unavailable");
    const bytes = await response.arrayBuffer();
    // A closed pendant may refer to an open mounting encoded against another carat.
    // Open and legacy references always point directly to an independent mesh.
    base = uncompressed(new Uint8Array(closed ? await expandCatalogueMesh(bytes, key, signal) : bytes));
    if (base[0] !== 68 || base[1] !== 78 || base[2] !== 51 || ![68, 77, 78, 81, 83].includes(base[3])) {
      throw new Error("Unexpected reference mesh");
    }
    if (bases.size >= 3) bases.delete(bases.keys().next().value!);
    bases.set(key, base);
  }
  const data = inflateModelDelivery(new Uint8Array(buffer, 16));
  const result = new Uint8Array(length);
  if (mode === 1) {
    if (base.length !== length || data.length !== length) throw new Error("Incomplete mesh delta");
    for (let i = 0; i < length; i++) result[i] = base[i] ^ data[i];
    return result.buffer;
  }
  let literals = 12 * count, out = 0, distance = 0;
  if (literals > data.length) throw new Error("Incomplete mesh commands");
  function word(field: number, row: number) {
    const p = 4 * field * count + row;
    return (data[p] + (data[p + count] << 8) + (data[p + 2 * count] << 16) + (data[p + 3 * count] << 24)) >>> 0;
  }
  for (let row = 0; row < count; row++) {
    const bytes = word(0, row), copied = word(1, row);
    if (literals + bytes > data.length || out + bytes + copied > length) throw new Error("Invalid mesh length");
    result.set(data.subarray(literals, literals + bytes), out);
    out += bytes;
    literals += bytes;
    distance = (distance + word(2, row)) >>> 0;
    const offset = out - distance;
    if (offset < 0) {
      const i = base.length + offset;
      if (i < 0 || i + copied > base.length) throw new Error("Invalid mesh reference");
      result.set(base.subarray(i, i + copied), out);
    } else {
      if (!distance) throw new Error("Invalid mesh repeat");
      for (let j = 0; j < copied; j++) result[out + j] = result[offset + j];
    }
    out += copied;
  }
  if (out + data.length - literals !== length) throw new Error("Incomplete catalogue mesh");
  result.set(data.subarray(literals), out);
  return result.buffer;
}
