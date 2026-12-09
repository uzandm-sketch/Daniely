// Group corresponding bytes of successive vertices and triangles before gzip.
// The inverse restores the original IEEE floats, indices and alignment bytes.
export function transposeMounting(input, unpack) {
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  const vertices = view.getUint32(4, true);
  const indices = view.getUint32(8, true);
  const facets = view.getUint32(12, true);
  const indexOffset = 16 + vertices * 24;
  const endIndices = indexOffset + indices * 2;
  const gemOffset = Math.ceil(endIndices / 4) * 4;
  if (indices % 3 || gemOffset + facets * 24 !== input.length)
    throw new Error("Incomplete transposed mounting");
  const output = new Uint8Array(input.length);
  output.set(input.subarray(0, 16));
  output[3] = unpack ? 68 : 83; // DN3D in memory and DN3S in the deployment copy.
  function transpose(offset, count, width) {
    for (let byte = 0; byte < width; byte++) {
      let planar = offset + count * byte;
      for (let row = 0, packed = offset + byte; row < count; row++, packed += width, planar++) {
        if (unpack) output[packed] = input[planar];
        else output[planar] = input[packed];
      }
    }
  }
  transpose(16, vertices, 24);
  transpose(indexOffset, indices / 3, 6);
  output.set(input.subarray(endIndices, gemOffset), endIndices);
  transpose(gemOffset, facets, 24);
  return output;
}
