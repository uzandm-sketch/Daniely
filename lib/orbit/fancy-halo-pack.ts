import {inflateModelDelivery} from "./delivery-compression";
import {readFancyHaloArchive, unpackFancyHalo} from "./fancy-halo-decode.mjs";

let recent: {url: string; archive: ReturnType<typeof readFancyHaloArchive>} | undefined;

export async function loadFancyHaloBuffer(path: string, signal: AbortSignal): Promise<ArrayBuffer> {
  if (process.env.NODE_ENV === "development") {
    const raw = await fetch(path, {signal});
    if (!raw.ok) throw new Error("Halo model unavailable");
    return raw.arrayBuffer();
  }
  const match = path.match(/^(.*\/pendant-fancy-halo)\/([a-z]+)\/(tight|open)\/(100|150|200|300|400)\.bin(\?[^#]*)?$/);
  if (!match) throw new Error("Unknown halo model");
  const [,directory,cut,style,weight,query] = match;
  const version = new URLSearchParams(query);
  version.set("layout", "basket-249-3");
  const url = directory+"/"+cut+".pack?"+version.toString();
  let archive = recent?.url === url ? recent.archive : undefined;
  if (!archive) {
    const response = await fetch(url, {signal});
    if (!response.ok) throw new Error("Halo family unavailable");
    const data = new Uint8Array(await response.arrayBuffer());
    if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
    archive = readFancyHaloArchive(inflateModelDelivery(data));
    recent = {url, archive};
  }
  return unpackFancyHalo(archive, style+"/"+weight);
}
