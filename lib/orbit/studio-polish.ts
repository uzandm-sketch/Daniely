// Interpolate the surface normal before reflecting the studio strips. Interpolating
// already sampled luminance makes sparse CAD triangles print through on polished gold.
export function studioPolish(mesh: Float32Array, a: number, b: number, c: number, u: number, v: number, view: Float32Array) {
  const t = 1-u-v;
  const nx = mesh[a+3]*t + mesh[b+3]*u + mesh[c+3]*v;
  const ny = mesh[a+4]*t + mesh[b+4]*u + mesh[c+4]*v;
  const nz = mesh[a+5]*t + mesh[b+5]*u + mesh[c+5]*v;
  const scale = 2*(nx*view[6]+ny*view[7]+nz*view[8])/Math.max(.0001,nx*nx+ny*ny+nz*nz);
  const rx=nx*scale-view[6], ry=ny*scale-view[7], rz=nz*scale-view[8];
  // A long diffuser and two graduated flags give continuous, curved reflections.
  const across=.30*rx+.91*ry+.20*rz;
  const strip=Math.exp(-(((across+.18)/.29)**2));
  const fill=Math.exp(-(((across-.65)/.24)**2));
  return Math.round(227-137*strip-47*fill+15*rz);
}
