// A cut family shares topology and identical coordinate/normal streams across
// its five weights and two settings. The low and high byte planes are grouped
// by component type so DEFLATE can reuse patterns between neighbouring sizes.
const firstFormat = 0x46484331;  // FHC1
const junctionFormat = 0x46484332;  // FHC2

export function predictProng(pose, axis, x, y, z) {
  const [cosine,sine,tx,tz]=pose;
  if (axis % 3 === 1) return y;
  if (axis % 3 === 0) return Math.round((cosine*x-sine*z+(axis===0 ? tx : 0))/1048576);
  return Math.round((sine*x+cosine*z+(axis===2 ? tz : 0))/1048576);
}

export function readFancyHaloArchive(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jsonSize = view.getUint32(4, true);
  if (![firstFormat,junctionFormat].includes(view.getUint32(0)) || jsonSize > bytes.length - 8)
    throw new Error("Invalid halo family archive");
  const {blocks, models} = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8+jsonSize)));
  return {blocks, models, planes: bytes.subarray(8+jsonSize)};
}

export function unpackFancyHalo({blocks, models, planes}, key) {
  const model = models[key];
  if (!model) throw new Error("Missing halo configuration");
  const {nv, ni, ng, metal, indices, gems} = model;
  const indexOffset = 16 + nv*24;
  const diamondOffset = Math.ceil((indexOffset + ni*2)/4)*4;
  const buffer = new ArrayBuffer(diamondOffset + ng*24);
  const header = new DataView(buffer);
  header.setUint32(0, 0x444e3344); // Standard DN3D, consumed by both Orbit renderers.
  header.setUint32(4, nv, true);
  header.setUint32(8, ni, true);
  header.setUint32(12, ng, true);

  function fill(rows, target, stride, kind) {
    let base = 0;
    const starts = [];
    for (const entry of rows) {
      const hasReference = !Array.isArray(entry);
      if (hasReference && (kind !== "gold" || entry.base >= starts.length))
        throw new Error("Invalid halo claw reference");
      const row = hasReference ? entry.residuals : entry;
      const anchor = hasReference ? starts[entry.base] : 0;
      starts.push(base);
      const length = blocks[row[0]][2];
      for (let col = 0; col < stride; col++) {
        const [low, high, count] = blocks[row[col]];
        if (count !== length || low + count > planes.length || high + count > planes.length)
          throw new Error("Invalid halo component");
        const scale = kind === "index" ? 1 : col >= 3 ? 32767 : kind === "gold" ? 512 : 2048;
        let value = 0;
        for (let i = 0; i < count; i++) {
          value = (value + planes[low+i] + (planes[high+i]<<8)) & 65535;
          let signed = kind === "index" ? value : (value << 16) >> 16;
          if (hasReference) {
            const a=anchor+i*stride+(col>=3 ? 3 : 0);
            signed+=predictProng(entry.pose,col,Math.round(target[a]*scale),
              Math.round(target[a+1]*scale),Math.round(target[a+2]*scale));
          }
          target[base + i*stride + col] = (signed + (kind === "gem" && col === 2 ? 6758 : 0))/scale;
        }
      }
      base += stride*length;
    }
    if (base !== target.length) throw new Error("Incomplete halo component");
  }

  fill(metal, new Float32Array(buffer, 16, nv*6), 6, "gold");
  fill(indices, new Uint16Array(buffer, indexOffset, ni), 3, "index");
  fill(gems, new Float32Array(buffer, diamondOffset, ng*6), 6, "gem");
  return buffer;
}
