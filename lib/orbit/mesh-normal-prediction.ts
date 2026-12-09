// Restore the studio's original IEEE 754 normals from their lossless residuals.
// Coordinate rounding is used for the predictor only. It matches the source CAD
// on the two cuts whose workshop positions were recorded to five decimal places.
export function applyNormalPrediction(metal: Float32Array, indices: Uint16Array, decimalCoordinates: boolean, mode: "encode" | "decode") {
  const n = metal.length / 6;
  const coordinates = new Float64Array(n * 3);
  const normals = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    for (let axis = 0; axis < 3; axis++) {
      const value = metal[6 * i + axis];
      coordinates[3 * i + axis] = decimalCoordinates ? Math.round(value * 100000) / 100000 : value;
    }
  }

  for (let face = 0; face < indices.length; face += 3) {
    const a = indices[face] * 3, b = indices[face + 1] * 3, c = indices[face + 2] * 3;
    if (a >= coordinates.length || b >= coordinates.length || c >= coordinates.length)
      throw new Error("Invalid triangle in workshop mesh");
    const ux = coordinates[b] - coordinates[a], uy = coordinates[b + 1] - coordinates[a + 1], uz = coordinates[b + 2] - coordinates[a + 2];
    const vx = coordinates[c] - coordinates[a], vy = coordinates[c + 1] - coordinates[a + 1], vz = coordinates[c + 2] - coordinates[a + 2];
    const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
    for (let corner = 0; corner < 3; corner++) {
      const vertex = indices[face + corner] * 3;
      normals[vertex] += nx;
      normals[vertex + 1] += ny;
      normals[vertex + 2] += nz;
    }
  }

  const words = new Uint32Array(metal.buffer, metal.byteOffset, metal.length);
  const prediction = new Float32Array(1);
  const bits = new Uint32Array(prediction.buffer);
  for (let i = 0; i < n; i++) {
    const p = i * 3, x = normals[p], y = normals[p + 1], z = normals[p + 2];
    const length = Math.max(1e-12, Math.sqrt(x*x + y*y + z*z));
    for (let axis = 0; axis < 3; axis++) {
      prediction[0] = normals[p + axis] / length;
      const word = 6 * i + 3 + axis;
      words[word] = mode === "decode" ? words[word] + bits[0] : words[word] - bits[0];
    }
  }
}
