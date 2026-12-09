import type { Mounting } from './model';
import type { PairedKind, PairedScope } from '../paired-settings';
type Instance = number[];
type Piece = {
  m: Instance[];
  g: Instance[];
  b: number[];
  h: number[];
  r: number;
};
type Packed = {
  q: number;
  top: number[][];
  geo: number[][];
  models: Record<string, Piece>;
};
type Component = {
  v: Float32Array;
  n: Float32Array;
  f: Uint32Array;
};
export type PairedMounting = Mounting & {
  mmScale: number;
  centreMm: readonly number[];
};
export type PairedArchive = {
  header: Packed;
  geom: (id: number) => Component;
};
// The binary consists of a JSON index, shared face lists, then quantized geometry columns.
export function readPairedArchive(all: DataView): PairedArchive {
  const h = all.getUint32(0, true), header: Packed = JSON.parse(new TextDecoder().decode(new Uint8Array(all.buffer, all.byteOffset + 4, h)));
  const data = new DataView(all.buffer, all.byteOffset + 4 + h, all.byteLength - 4 - h), topCache = new Map<number, Uint32Array>(), meshCache = new Map<number, Component>();
  function geom(id: number) {
    if (meshCache.has(id))
      return meshCache.get(id)!;
    const [tid, offset, count, normalOffset] = header.geo[id], [tOff, nf, bytes] = header.top[tid];
    if (!topCache.has(tid)) {
      const output = new Uint32Array(nf * 3);
      for (let d = 0; d < 3; d++) {
        let cursor = 0;
        for (let i = 0; i < nf; i++) {
          const at = tOff + (d * nf + i) * bytes;
          cursor = bytes === 2 ? (cursor + data.getUint16(at, true)) & 65535 : (cursor + data.getUint32(at, true)) >>> 0;
          output[i * 3 + d] = cursor;
        }
      }
      topCache.set(tid, output);
    }
    const f = topCache.get(tid)!, v = new Float32Array(count * 3), n = new Float32Array(count * 3);
    for (let d = 0; d < 3; d++) {
      let cursor = 0;
      for (let i = 0; i < count; i++) {
        cursor += data.getInt16(offset + (d * count + i) * 2, true);
        cursor = (cursor << 16) >> 16;
        v[i * 3 + d] = cursor / header.q;
        if (normalOffset >= 0)
          n[i * 3 + d] = data.getInt8(normalOffset + d * count + i) / 127;
      }
    }
    if (normalOffset < 0) {
      for (let i = 0; i < f.length; i += 3) {
        const a = f[i] * 3, b = f[i + 1] * 3, c = f[i + 2] * 3;
        const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], vx = v[c] - v[a], vy = v[c + 1] - v[a + 1], vz = v[c + 2] - v[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        for (const j of [a, b, c]) {
          n[j] += nx;
          n[j + 1] += ny;
          n[j + 2] += nz;
        }
      }
      for (let i = 0; i < n.length; i += 3) {
        const length = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
        n[i] /= length;
        n[i + 1] /= length;
        n[i + 2] /= length;
      }
    }
    const part = { f, v, n };
    meshCache.set(id, part);
    return part;
  }
  return { header, geom };
}
export function assemblePaired(archive: PairedArchive, piece: Piece, kind: PairedKind, scope: PairedScope) {
  const whole = kind === 'bracelet' && scope === 'full';
  const wearable = kind === 'ear' && scope === 'wearable';
  const centered = whole || kind === 'ear' && !wearable;
  const center = centered ? piece.b.slice(0, 3).map((min, i) => (min + piece.b[i + 3]) / 2) : [0, 0, 0];
  let factor = kind === 'ear' ? 1.45 : 1.04;
  let parts = piece.m;
  if (whole) {
    const extent = piece.b.slice(0, 3).map((min, i) => piece.b[i + 3] - min);
    factor = Math.min(.85, 27 / Math.max(...extent));
  }
  else if (wearable) {
    // Only the setting lies in front of the lobe. Retain physical millimetres.
    factor = 1;
    parts = piece.m.slice(0, 1);
  }
  else if (kind === 'bracelet') {
    // Keep the opposite attachments and neighbouring links in the review macro.
    parts = piece.m.filter((instance, i) => i === 0 || Math.abs(instance[10]) < 19 && Math.abs(instance[11]) < 8);
  }
  const vertexCount = parts.reduce((s, instance) => s + archive.geom(instance[0]).v.length / 3, 0), indexCount = parts.reduce((s, instance) => s + archive.geom(instance[0]).f.length, 0);
  const metal = new Float32Array(vertexCount * 6), indices = vertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);
  function transform(dst: Float32Array, off: number, src: Float32Array, at: number, t: Instance, point: boolean) {
    const x = src[at], y = src[at + 1], z = src[at + 2];
    for (let d = 0; d < 3; d++) {
      let k = t[1 + d] * x + t[4 + d] * y + t[7 + d] * z;
      if (point)
        k = (k + t[10 + d] - center[d]) * factor + (d === 2 ? 3.3 : 0);
      dst[off + d] = k;
    }
  }
  let vertexOffset = 0, indexOffset = 0;
  for (const instance of parts) {
    const part = archive.geom(instance[0]);
    for (let j = 0; j < part.v.length / 3; j++) {
      const off = (vertexOffset + j) * 6;
      transform(metal, off, part.v, j * 3, instance, true);
      transform(metal, off + 3, part.n, j * 3, instance, false);
    }
    for (const j of part.f)
      indices[indexOffset++] = vertexOffset + j;
    vertexOffset += part.v.length / 3;
  }
  const diamond = new Float32Array(piece.g.reduce((s, i) => s + archive.geom(i[0]).f.length * 6, 0));
  let gemOffset = 0;
  for (const instance of piece.g) {
    const part = archive.geom(instance[0]);
    for (let i = 0; i < part.f.length; i += 3) {
      const o = gemOffset;
      for (let j = 0; j < 3; j++) {
        transform(diamond, gemOffset, part.v, part.f[i + j] * 3, instance, true);
        gemOffset += 6;
      }
      const ax = diamond[o + 6] - diamond[o], ay = diamond[o + 7] - diamond[o + 1], az = diamond[o + 8] - diamond[o + 2];
      const bx = diamond[o + 12] - diamond[o], by = diamond[o + 13] - diamond[o + 1], bz = diamond[o + 14] - diamond[o + 2];
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1;
      for (let j = o + 3; j < gemOffset; j += 6) {
        diamond[j] = x / l;
        diamond[j + 1] = y / l;
        diamond[j + 2] = z / l;
      }
    }
  }
  return { metal, indices, diamond, mmScale: factor, centreMm: center } satisfies PairedMounting;
}
