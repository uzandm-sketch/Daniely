// node --import tsx scripts/solitaire-workshop-shafts/export-finished-claws.mjs public <output> [cut ...]
// Output is uncompressed, native millimetre DN3D with a matching face-range file for the studio renderer.
import {mkdir, readFile, writeFile} from "node:fs/promises";
import path from "node:path";
import {expandCatalogueMesh} from "../../lib/orbit/catalogue-transfer.ts";
import {applyFinishedClaws} from "../../lib/orbit/finished-claws.ts";
import {readMounting} from "../../lib/orbit/model.ts";
import {applySolitaireOgive} from "../../lib/orbit/solitaire-ogive.ts";
import {applyBasketProfile} from "../../lib/solitaire-basket-profile.ts";
import {hasFittedBasket} from "../../lib/solitaire-basket.ts";
import recipes from "../../lib/orbit/finished-claw-recipes.json" with {type:"json"};

const [publicDirectory, destination, ...selected] = process.argv.slice(2);
if (!publicDirectory || !destination) throw Error("Expected the public directory and an output directory");
globalThis.window = {location: {origin: "http://studio.invalid"}};
globalThis.fetch = async url => new Response(await readFile(path.join(publicDirectory, new URL(url, window.location.origin).pathname)));

function encode(mesh) {
  const header = Buffer.alloc(16);
  if (!(mesh.indices instanceof Uint16Array)) throw Error("DN3D needs 16-bit indices");
  header.write("DN3D");
  header.writeUInt32LE(mesh.metal.length / 6, 4);
  header.writeUInt32LE(mesh.indices.length, 8);
  header.writeUInt32LE(mesh.diamond.length / 6, 12);
  const bytes = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
  const pad = Buffer.alloc((4 - mesh.indices.byteLength % 4) % 4);
  return Buffer.concat([header, bytes(mesh.metal), bytes(mesh.indices), pad, bytes(mesh.diamond)]);
}

for (const cut of selected.length ? selected : Object.keys(recipes)) {
  if (!recipes[cut]) throw Error("Unknown finished solitaire " + cut);
  const folder = {pear: "solitaire-workshop-shafts-v1/pear", heart: "solitaires-v1/heart/balanced"}[cut] ?? "solitaires-v1/" + cut;
  const out = path.join(destination, cut);
  await mkdir(out, {recursive: true});
  for (const [key, recipe] of Object.entries(recipes[cut])) {
    const weight = Number(key), url = '/models/' + folder + '/' + weight + '.bin';
    const response = await fetch(url);
    let mesh = readMounting(await expandCatalogueMesh(await response.arrayBuffer(), url));
    if (cut !== 'pear') {
      mesh = await applySolitaireOgive(mesh, cut, weight);
      if (hasFittedBasket(cut, weight)) mesh = await applyBasketProfile(mesh, cut, weight);
    }
    mesh = applyFinishedClaws(mesh, cut, weight);
    const {clawIndexStart, clawVertexStart} = mesh;
    if (clawIndexStart === undefined) throw Error("Mounting topology differs from the fitted recipe: " + url);
    const stride = (mesh.indices.length - clawIndexStart) / recipe.prongs.length;
    const claws = recipe.prongs.map((_, i) => [clawIndexStart + i * stride, clawIndexStart + (i + 1) * stride]);
    await writeFile(path.join(out, weight + '.bin'), encode(mesh));
    await writeFile(path.join(out, weight + '.json'), JSON.stringify({clawIndexStart, clawVertexStart, claws}));
  }
}
