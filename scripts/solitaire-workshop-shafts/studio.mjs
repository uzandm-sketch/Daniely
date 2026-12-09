// Run from the site root, after regenerating the finished mountings:
// node --import tsx scripts/solitaire-workshop-shafts/studio.mjs [round|oval|pear|marquise] [100|150|200|300|400]
import {spawnSync} from "node:child_process";

const cuts = process.argv[2] ? [process.argv[2]] : ["round", "oval", "pear", "marquise"];
const weights = process.argv[3] ? [Number(process.argv[3])] : [100, 150, 200, 300, 400];
const env = {
  ...process.env,
  OGIVE_MESH_ROOT: "public/models/solitaire-workshop-shafts-v1",
  OGIVE_PHOTO_ROOT: "public/images/solitaire-ogive-v1/workshop-shafts-v1",
  OGIVE_STUDIO_SIZE: "1600",
  OGIVE_HD_WIDTH: "1254",
  OGIVE_WORKSHOP_PEAR: "1",
  OGIVE_WORKSHOP_MARQUISE: "1",
};

for (const cut of cuts) for (const weight of weights) {
  if (!["round", "oval", "pear", "marquise"].includes(cut) || ![100, 150, 200, 300, 400].includes(weight))
    throw Error("Expected a workshop solitaire and its catalogue weight");
  for (const view of ["front", "profile", "threequarter"]) {
    const result = spawnSync(process.execPath,
      [...process.execArgv, "scripts/render-ogive-studio.mjs", cut, String(weight), view], {env, stdio: "inherit"});
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
}
