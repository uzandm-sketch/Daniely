import type {Mounting} from "./model";
import {metalComponents} from "../ring-studio/metal-components";

// The gallery rail alone reflects a continuous stripbox. Keep the surrounding
// claws and the shank in the same studio lighting as the other solitaires.
export function polishMarquiseRail(model: Mounting): Mounting {
  const {groups, links} = metalComponents(model);
  const rails = [...groups].filter(([, {lo, hi}]) => lo[2] > 0 && hi[2] - lo[2] < 2);
  if (rails.length !== 1) throw Error("Expected one marquise gallery rail");
  const [rail] = rails[0];
  const {indices} = model;
  const arranged = indices.slice();
  let plain = 0, polished = indices.length;
  for (let i = 0; i < indices.length; i += 3) {
    const isRail = links[indices[i]] === rail;
    if (isRail) polished -= 3;
    const offset = isRail ? polished : plain;
    arranged[offset] = indices[i];
    arranged[offset + 1] = indices[i + 1];
    arranged[offset + 2] = indices[i + 2];
    if (!isRail) plain += 3;
  }
  return {...model, indices: arranged, studioPolishIndices: [plain, indices.length]};
}
