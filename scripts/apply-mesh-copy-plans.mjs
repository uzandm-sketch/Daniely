// Recreate the studio's lossless reference meshes on Node-only build hosts.
// Plans contain copy instructions. Geometry and literal bytes come from the
// current build, guarded by the decoded hashes of both the base and the target.
import {createHash} from "node:crypto";
import {readFile, writeFile} from "node:fs/promises";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import {gzipSync, gunzipSync} from "node:zlib";

const root = process.argv[2];
if (!root) throw new Error("Expected a delivery models directory");
const studio = spawnSync("python3", ["scripts/compact-catalogue-delivery.py", root], {stdio: "inherit"});
if (!studio.error) process.exit(studio.status ?? 1);
if (studio.error.code !== "ENOENT") throw studio.error;

const plans = JSON.parse(gunzipSync(await readFile(new URL("./assets/mesh-copy-plans.json.gz", import.meta.url))).toString());
const inputs = new Map();
for (const path of new Set(plans.flatMap(plan => [plan.base, plan.path]))) {
  try {
    const data = await readFile(join(root, path));
    const raw = data[0] === 0x1f && data[1] === 0x8b ? gunzipSync(data) : data;
    inputs.set(path, {raw, hash: createHash("sha256").update(raw).digest("hex"), size: data.length});
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

let count = 0;
for (const plan of plans) {
  const target = inputs.get(plan.path), base = inputs.get(plan.base);
  if (target?.hash !== plan.targetHash || base?.hash !== plan.baseHash) continue;
  const header = Buffer.from(plan.header, "base64"), commands = Buffer.from(plan.commands, "base64");
  let payload;
  if (header[5] === 1) {
    payload = Buffer.allocUnsafe(target.raw.length);
    for (let i = 0; i < payload.length; i++) payload[i] = target.raw[i] ^ base.raw[i];
  } else {
    const runs = header.readUInt32LE(12), literals = [commands];
    let at = 0;
    for (let i = 0; i < runs; i++) {
      const word = offset => (commands[offset*runs+i] + commands[(offset+1)*runs+i]*256 +
        commands[(offset+2)*runs+i]*65536 + commands[(offset+3)*runs+i]*16777216);
      const end = at + word(0);
      literals.push(target.raw.subarray(at, end));
      at = end + word(4);
    }
    literals.push(target.raw.subarray(at));
    payload = Buffer.concat(literals);
  }
  const packed = Buffer.concat([header, gzipSync(payload, {level: 9})]);
  if (packed.length >= target.size) continue;
  await writeFile(join(root, plan.path), packed);
  count++;
}
console.log("Applied verified reference geometry to", count, "delivery meshes.");
