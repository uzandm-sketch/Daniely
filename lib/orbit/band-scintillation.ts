// Studio cards for the crown and the eight main pavilion returns. Their
// directions are shared by the generated GLSL and the canvas renderer.
const cards = [
  {axis: [ .42, -.28, .86], outer: .924, inner: .995, gain:  .96},
  {axis: [-.66,  .52, .54], outer: .910, inner: .994, gain:  .89},
  {axis: [ .21,  .92, .33], outer: .919, inner: .991, gain:  .87},
  {axis: [-.37, -.58, .72], outer: .924, inner: .995, gain: -.86},
  {axis: [ .75,  .47, .47], outer: .908, inner: .989, gain: -.80},
].map(card => {
  const norm = Math.hypot(...card.axis);
  return {...card, axis: card.axis.map(x => x / norm)};
});

function bandReturn(x: number, y: number, z: number) {
  let result = 0;
  for (const {axis, outer, inner, gain} of cards) {
    const cosine = x * axis[0] + y * axis[1] + z * axis[2];
    const t = Math.min(1, Math.max(0, (cosine - outer) / (inner - outer)));
    result += gain * t * t * (3 - 2 * t);
  }
  return result;
}

// In each stone's local frame, choose the nearest of the eight pavilion
// directions. Blend its return with that of the physical crown facet.
// The angle of the camera drives both reflections.
function pavilionSector(u: number, v: number) {
  const absU = Math.abs(u), absV = Math.abs(v);
  if (absV < .41421356 * absU) return u < 0 ? 4 : 0;
  if (absU < .41421356 * absV) return v < 0 ? 6 : 2;
  if (v < 0) return u < 0 ? 5 : 7;
  return u < 0 ? 3 : 1;
}

const octants = Array.from({length: 8}, (_, j) => [Math.cos(Math.PI * j / 4), Math.sin(Math.PI * j / 4)]);

export function bandLight(
  u: number, v: number, ax: number, az: number,
  vx: number, vy: number, vz: number, rx: number, ry: number, rz: number,
) {
  const [sx, sy] = octants[pavilionSector(u, v)];
  const x = .91651514 * ax + .4 * sx * az;
  const y = .4 * sy;
  const z = .91651514 * az - .4 * sx * ax;
  const k = 2 * (x * vx + y * vy + z * vz);
  const inner = bandReturn(x * k - vx, y * k - vy, z * k - vz);
  const crown = bandReturn(rx, ry, rz);
  return .78 * inner + .31 * crown;
}

export const bandReturnShader = `float bandReturn(vec3 ray) {
  return ${cards.map(({axis, outer, inner, gain}) =>
    `(${gain})*smoothstep(${outer},${inner},dot(ray,vec3(${axis.map(a => a.toFixed(7)).join(",")})))`).join("+\n    ")};
}

float bandLight(vec2 uv, vec2 axis, vec3 viewDir, vec3 crownRay) {
  vec2 sector = vec2(uv.x<0.?-1.:1.,uv.y<0.?-1.:1.);
  if (abs(uv.y)<.41421356*abs(uv.x)) sector.y=0.;
  else if (abs(uv.x)<.41421356*abs(uv.y)) sector.x=0.;
  else sector*=.70710678;
  vec3 virtualNormal=.91651514*vec3(axis.x,0.,axis.y)+.4*vec3(sector.x*axis.y,sector.y,-sector.x*axis.x);
  return .78*bandReturn(reflect(-viewDir,virtualNormal))+.31*bandReturn(crownRay);
}`;
