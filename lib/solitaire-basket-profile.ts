import type {Mounting} from "./orbit/model";
import {metalComponents} from "./ring-studio/metal-components";

type Cubic = [number, number, number, number, number];
type Upright = {
  seed: number;
  lower: number;
  upper: number;
  fade: number;
  reduction: number;
  x: Cubic[];
  y: Cubic[];
};
type Basket = {
  vertices: number;
  indices: number;
  prongs: Upright[];
  rail: {seed: number; top: number; scale: number};
};

function smooth(t: number): number {
  const x=Math.max(0,Math.min(1,t));
  return x*x*(3-2*x);
}

// Each interval describes the measured centreline in millimetres relative to its start.
function centreline(sections: Cubic[], z: number): [number,number] {
  let i=sections.length-1;
  while (i>0 && z<sections[i][0]) i--;
  const [start,a,b,c,d]=sections[i], t=z-start;
  return [((a*t+b)*t+c)*t+d,(3*a*t+2*b)*t+c];
}

function stock(part: Upright, z: number): number {
  return 1-part.reduction*smooth((z-part.lower)/part.fade)*smooth((part.upper-z)/part.fade);
}

function setNormal(metal: Float32Array, i: number, x: number, y: number, z: number) {
  const length=Math.hypot(x,y,z);
  metal[i+3]=x/length;
  metal[i+4]=y/length;
  metal[i+5]=z/length;
}

export async function applyBasketProfile(base: Mounting, cut: string, weight: number, signal?: AbortSignal): Promise<Mounting> {
  const response=await fetch(`/models/solitaire-basket-v1/${cut}/${weight}.json`,{signal});
  if (!response.ok) throw Error("Missing solitaire basket dimensions");
  const recipe: Basket=await response.json();
  if (recipe.vertices!==base.metal.length/6 || recipe.indices!==base.indices.length)
    throw Error("Basket dimensions do not match the solitaire");
  const {links}=metalComponents(base);
  const rail=links[recipe.rail.seed];
  const uprights=new Map(recipe.prongs.map(part=>[links[part.seed],part]));
  const metal=base.metal.slice();
  for (let index=0;index<links.length;index++) {
    const i=index*6, group=links[index], z=metal[i+2];
    if (group===rail) {
      const {top,scale}=recipe.rail;
      if (scale===1) continue;
      metal[i+2]=top+(z-top)*scale;
      setNormal(metal,i,metal[i+3],metal[i+4],metal[i+5]/scale);
      continue;
    }
    const part=uprights.get(group);
    if (!part || z<=part.lower || z>=part.upper) continue;
    const scale=stock(part,z);
    const ds=(stock(part,z+.0005)-stock(part,z-.0005))/.001;
    const [cx,dx]=centreline(part.x,z), [cy,dy]=centreline(part.y,z);
    const x=metal[i]-cx, y=metal[i+1]-cy;
    metal[i]=cx+x*scale;
    metal[i+1]=cy+y*scale;
    // Transform the photographed surface normal with the inverse transpose of the taper.
    const nx=metal[i+3]/scale, ny=metal[i+4]/scale;
    setNormal(metal,i,nx,ny,metal[i+5]-nx*(ds*x+(1-scale)*dx)-ny*(ds*y+(1-scale)*dy));
  }
  return {...base,metal};
}
