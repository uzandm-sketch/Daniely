// After generating the studio meshes with build-solitaire-ogives.py --export
// and build-ring-ogive-collection.py --native, compare them to the decoded
// delivery assets. Arguments: compiled client, plain studio root, collection root.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {expandCatalogueMesh} from "../lib/orbit/catalogue-transfer.ts";
import {readMounting} from "../lib/orbit/model.ts";
import {applySolitaireOgive} from "../lib/orbit/solitaire-ogive.ts";

const [delivery, plainStudio, collectionStudio] = process.argv.slice(2);
if (!delivery || !plainStudio || !collectionStudio) {
  throw new Error("Expected the delivery directory and the two native mesh directories");
}
globalThis.window = {location: {origin: "http://studio.invalid"}};
globalThis.fetch = async url => {
  const pathname = new URL(url, window.location.origin).pathname;
  return new Response(readFileSync(path.join(delivery, pathname)));
};

let count = 0;
for (const collection of [false, true]) {
  const cuts = collection ? ["round", "oval", "heart"]
    : ["round", "oval", "pear", "marquise", "emerald", "princess", "cushion", "asscher", "radiant", "heart"];
  for (const cut of cuts) {
    const source = (!collection && {
      round: "round-solitaire-9434", oval: "oval-solitaire-9434-v1", heart: "solitaires-v1/heart/balanced",
    }[cut]) || `solitaires-v1/${cut}`;
    for (const weight of [100, 150, 200, 300, 400]) {
      const url = `/models/${source}/${weight}.bin`;
      const delivered = await (await fetch(url)).arrayBuffer();
      const base = readMounting(await expandCatalogueMesh(delivered, url));
      const mounted = await applySolitaireOgive(base, collection ? "collection-" + cut : cut, weight);
      const native = readFileSync(path.join(collection ? collectionStudio : plainStudio, cut, weight + ".bin"));
      const expected = readMounting(native.buffer.slice(native.byteOffset, native.byteOffset + native.byteLength));
      assert.deepEqual(mounted.metal, expected.metal, url + " metal");
      assert.deepEqual(mounted.indices, expected.indices, url + " topology");
      assert.deepEqual(mounted.diamond, expected.diamond, url + " stone");
      count++;
    }
  }
}
assert.equal(count, 65);
console.log(`Verified ${count} ogive models against their native studio meshes.`);
