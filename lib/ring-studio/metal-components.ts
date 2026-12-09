import type {Mounting} from "../orbit/model";
import type {Vec3} from "./builder";

export function metalComponents({metal,indices}: Mounting) {
  const count = metal.length / 6;
  const links = Int32Array.from({length: count}, (_, i) => i);
  function component(i: number): number {
    while (links[i] !== i) {
      links[i] = links[links[i]];
      i = links[i];
    }
    return i;
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = component(indices[i]);
    links[component(indices[i + 1])] = a;
    links[component(indices[i + 2])] = a;
  }
  const groups = new Map<number, {lo: Vec3; hi: Vec3}>();
  for (let i = 0; i < count; i++) {
    const id = component(i);
    links[i] = id;
    let box = groups.get(id);
    if (!box) {
      box = {lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity]};
      groups.set(id, box);
    }
    for (let k = 0; k < 3; k++) {
      box.lo[k] = Math.min(box.lo[k], metal[6 * i + k]);
      box.hi[k] = Math.max(box.hi[k], metal[6 * i + k]);
    }
  }
  return {links,groups};
}
