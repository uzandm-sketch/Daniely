// Camera response shared by the round and oval solitaire studio photographs.
import sharp from "sharp";
import {studioPolish} from "../lib/orbit/studio-polish.ts";
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{const t=clamp(x);return t*t*(3-2*t);};

// Sample the live orbit room per surface normal, as in its GPU shader. A modest
// optical softness keeps the edges of the reflected panels continuous at photo scale.
const softRoom=await sharp("public/images/orbit-studio.webp").resize(256,128).blur(1.1)
  .greyscale().raw().toBuffer();

export function profilePolish(mesh,a,b,c,u,v,view){
  const t=1-u-v;
  const nx=t*mesh[a+3]+u*mesh[b+3]+v*mesh[c+3];
  const ny=t*mesh[a+4]+u*mesh[b+4]+v*mesh[c+4];
  const nz=t*mesh[a+5]+u*mesh[b+5]+v*mesh[c+5];
  const k=2*(nx*view[6]+ny*view[7]+nz*view[8])/Math.max(.00001,nx*nx+ny*ny+nz*nz);
  const x=(.5+Math.atan2(k*nx-view[6],k*ny-view[7])/(2*Math.PI))*256;
  const y=Math.acos(Math.min(1,Math.max(-1,k*nz-view[8])))*127/Math.PI;
  const x0=Math.floor(x)%256,x1=(x0+1)%256,y0=Math.floor(y),y1=Math.min(127,y0+1);
  const s=x-Math.floor(x),f=y-y0;
  const panel=(1-f)*(softRoom[256*y0+x0]*(1-s)+softRoom[256*y0+x1]*s)
    +f*(softRoom[256*y1+x0]*(1-s)+softRoom[256*y1+x1]*s);
  return Math.round(.79*panel+.21*studioPolish(mesh,a,b,c,u,v,view));
}

function reflectedRoom(x,y,z){
  const u=(.5+Math.atan2(x,y)/(2*Math.PI))*256;
  const v=Math.acos(Math.max(-1,Math.min(1,z)))*127/Math.PI;
  const x0=Math.floor(u)%256,x1=(x0+1)%256,y0=Math.floor(v),y1=Math.min(127,y0+1);
  const sx=u-Math.floor(u),sy=v-y0;
  return ((1-sy)*(softRoom[256*y0+x0]*(1-sx)+softRoom[256*y0+x1]*sx)
    +sy*(softRoom[256*y1+x0]*(1-sx)+softRoom[256*y1+x1]*sx))/255;
}

export function mirrorLight(u,v,nz){
  // Reflect the camera vector in the convex surface to sample the surroundings.
  const rx=2*nz*u,ry=2*nz*v,rz=2*nz*nz-1;
  const radial=Math.hypot(u,v),angle=Math.atan2(v,u);
  const room=reflectedRoom(rx,-ry,rz);
  // The main card is oblique and bows across the shoulder of the dome. Its
  // face is graded toward the edge, with a short soft penumbra.
  const dx=u+.23,dy=v+.28;
  const along=.884*dx-.468*dy;
  const across=.468*dx+.884*dy+.39*along*along;
  const edge=Math.hypot(along/.65,across/.33);
  const card=ease((1.20-edge)/.43);
  const core=.918+.082*Math.exp(-((edge/.70)**2));
  // A dark side of the room and a thin outer return wrap around the flank
  // opposite the diffuser; both follow curvature instead of dividing the cap.
  const flag=.30*Math.exp(-(((radial-.82)/.20)**2)-(((angle-.48)/.91)**2));
  const rim=.085*Math.exp(-(((radial-.98)/.06)**2));
  const body=clamp(.12+.50*nz+.15*room-.09*u-.13*v-flag+rim);
  return clamp(body+(core-body)*card);
}
