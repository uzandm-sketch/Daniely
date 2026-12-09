// Compare the models decoded by the 360° viewer with the camera's native DN3D geometry.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {expandCatalogueMesh} from "../lib/orbit/catalogue-transfer.ts";
import {readMounting} from "../lib/orbit/model.ts";
import {applySolitaireOgive} from "../lib/orbit/solitaire-ogive.ts";
import {applyBasketProfile} from "../lib/solitaire-basket-profile.ts";
import {hasFittedBasket} from "../lib/solitaire-basket.ts";

const [delivery, studio] = process.argv.slice(2);
if (!delivery || !studio) throw Error("Expected the delivered client and the native basket mesh directory");
globalThis.window = {location:{origin:"http://studio.invalid"}};
globalThis.fetch = async url => new Response(readFileSync(path.join(delivery,new URL(url,window.location.origin).pathname)));
let count=0, maximumPositionError=0, maximumNormalError=0;
for (const cut of ["round","oval","pear","marquise","emerald","princess","asscher","radiant","cushion","heart"]) {
  for (const weight of [100,150,200,300,400]) {
    const applies = hasFittedBasket(cut,weight);
    assert.equal(applies,cut!=="round" && weight!==100);
    if (!applies) continue;
    const folder = ({
      oval:"oval-solitaire-9434-v1",heart:"solitaires-v1/heart/balanced",
    })[cut] ?? "solitaires-v1/"+cut;
    const meshURL=`/models/${folder}/${weight}.bin`;
    const bytes=await (await fetch(meshURL)).arrayBuffer();
    const original=readMounting(await expandCatalogueMesh(bytes,meshURL));
    const base=await applySolitaireOgive(original,cut,weight);
    const result=await applyBasketProfile(base,cut,weight);
    const file=readFileSync(path.join(studio,cut,weight+".bin"));
    const expected=readMounting(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
    assert.deepEqual(result.indices,expected.indices);
    assert.deepEqual(result.diamond,expected.diamond);
    assert.equal(result.metal.length,expected.metal.length);
    for (let i=0;i<result.metal.length;i++) {
      const error=Math.abs(result.metal[i]-expected.metal[i]);
      if (i%6<3) maximumPositionError=Math.max(maximumPositionError,error);
      else maximumNormalError=Math.max(maximumNormalError,error);
    }
    assert.ok(maximumPositionError<.00001 && maximumNormalError<.00001,`${cut} ${weight}: ${maximumPositionError}, ${maximumNormalError}`);
    count++;
  }
}
assert.equal(count,36);
console.log({count,maximumPositionError,maximumNormalError});
