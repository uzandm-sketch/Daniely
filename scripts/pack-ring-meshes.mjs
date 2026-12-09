import {readdir, readFile, writeFile} from "node:fs/promises";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import {gzipSync} from "node:zlib";
import {transposeMounting} from "../lib/orbit/mesh-byte-layout.mjs";
import {applyNormalPrediction} from "../lib/orbit/mesh-normal-prediction.ts";

// The 360° viewer accepts both raw and gzip-wrapped mounting files. Keep
// the studio masters as authored and compress only the copies served online.
const models = "models";
for (const name of await readdir(join("dist/client", models), {recursive: true})) {
  if (!name.endsWith(".bin")) continue;
  const master = await readFile(join("public", models, name));
  if (master[0] === 0x1f && master[1] === 0x8b) continue;
  const raw = master.toString("ascii", 0, 4) === "DN3D";
  const family = /^solitaires-v1\/(asscher|cushion|pear|radiant|heart(?:\/balanced)?)\/\d+\.bin$/.exec(name);
  const predict = raw && family;
  const decimals = family?.[1] === "asscher" || family?.[1] === "cushion";
  if (predict) {
    const vertices = master.readUInt32LE(4);
    const metal = new Float32Array(master.buffer, master.byteOffset + 16, 6 * vertices);
    const indices = new Uint16Array(master.buffer, master.byteOffset + 16 + metal.byteLength, master.readUInt32LE(8));
    applyNormalPrediction(metal, indices, decimals, "encode");
  }
  const bytes = raw ? transposeMounting(master, false) : master;
  if (predict) bytes[3] = decimals ? 77 : 78;
  await writeFile(join("dist/client", models, name), gzipSync(bytes, {level: 9}));
}

const optimized = spawnSync("python3", ["scripts/optimize-model-gzip.py", join("dist/client", models)], {stdio:"inherit"});
if (optimized.error && optimized.error.code !== "ENOENT") throw optimized.error;
if (optimized.status !== null && optimized.status !== 0) process.exit(optimized.status);
