const cache = new Map<string, Promise<Blob>>();

export function renderBezelPhoto(src: string): Promise<Blob> {
  const cached = cache.get(src);
  if (cached) return cached;
  const match = /^\/images\/bezel-pendants\/([a-z]+)\/(yellow|white|rose)-face\.webp#bezel\/(front|back|worn|profile)\/(\d+)\/(open|closed)$/.exec(src);
  if (!match) return Promise.reject(new Error("Unknown bezel photograph"));
  const [, cut, finish, view, hundredths, back] = match;
  const metal = finish as "yellow" | "white" | "rose";
  const weight = Number(hundredths);
  const result = view === "worn"
    ? import("./bezel-hand").then(({renderBezelHand}) => renderBezelHand(cut, weight, metal))
    : view==="front" || view==="back" ? import("./bezel-profile").then(m=>m.renderBezelPlate(cut,weight,back as "open"|"closed",metal,view))
    : import("./bezel-profile").then(({renderBezelProfile}) => renderBezelProfile(cut, weight, back as "open" | "closed", metal));
  cache.set(src, result);
  if (cache.size > 24) cache.delete(cache.keys().next().value!);
  result.catch(() => { if (cache.get(src) === result) cache.delete(src); });
  return result;
}
