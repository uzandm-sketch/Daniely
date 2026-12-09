// Interpolate the surface normal before bilinearly sampling the same studio
// map as WebGL. Used for polished CAD flanks in the viewer and studio views.
export function roomReflection(light:Uint8Array | Uint8ClampedArray,w:number,h:number) {
  return function reflectedRoom(mesh: Float32Array, a: number, b: number, c: number, u: number, v: number, view: Float32Array) {
    const t = 1 - u - v;
    const nx = t*mesh[a+3] + u*mesh[b+3] + v*mesh[c+3];
    const ny = t*mesh[a+4] + u*mesh[b+4] + v*mesh[c+4];
    const nz = t*mesh[a+5] + u*mesh[b+5] + v*mesh[c+5];
    const factor = 2 * (nx*view[6] + ny*view[7] + nz*view[8]) / Math.max(1e-8, nx*nx + ny*ny + nz*nz);
    const rx = nx*factor - view[6], ry = ny*factor - view[7], rz = nz*factor - view[8];
    const x = Math.max(0, Math.min(w-1, (.5 + Math.atan2(rx,ry)/(2*Math.PI))*w - .5));
    const y = Math.max(0, Math.min(h-1, Math.acos(Math.max(-1,Math.min(1,rz)))*h/Math.PI - .5));
    const left = Math.floor(x), top = Math.floor(y);
    const right = Math.min(left+1,w-1), bottom = Math.min(top+1,h-1);
    const mixX = x-left, mixY = y-top;
    const upper = (1-mixX)*light[(top*w+left)*4] + mixX*light[(top*w+right)*4];
    const lower = (1-mixX)*light[(bottom*w+left)*4] + mixX*light[(bottom*w+right)*4];
    return Math.round(upper + mixY*(lower-upper));
  }
}
