import {createHash} from "node:crypto";
import {existsSync, readdirSync, readFileSync} from "node:fs";
import {join} from "node:path";

const sheets = ["yellow", "white", "rose"].flatMap(gold =>
  Array.from({length: 9}, (_, index) => gold + "-" + index + ".webp")
);

/** Discover complete three-metal turntables when building the catalogue. */
export function spinIndex(publicDir: string, superseded?: Set<string>) {
  const index: Record<string, Record<string, string>> = {};
  function register(id: string, weight: string, url: string) {
    const path = join(publicDir, url);
    if (!existsSync(path)) return;
    const files = new Set(readdirSync(path));
    if (!sheets.every(name => files.has(name))) return;
    const weights = index[id] ??= {};
    if (weights[weight]) superseded?.add(weights[weight]);
    weights[weight] = url;
  }
  const gallery = join(publicDir, "images/gallery");
  for (const product of readdirSync(gallery, {withFileTypes: true})) {
    if (!product.isDirectory()) continue;
    const productPath = join(gallery, product.name);
    const versions = readdirSync(productPath, {withFileTypes: true})
      .filter(dir => dir.isDirectory() && /^spin-studio-v\d+$/.test(dir.name))
      .sort((a, b) => a.name.localeCompare(b.name, "en", {numeric: true}));
    for (const version of versions) {
      for (const folder of readdirSync(join(productPath, version.name), {withFileTypes: true})) {
        if (!folder.isDirectory() || !/^(?:model|\d+)$/.test(folder.name)) continue;
        register(product.name, folder.name, `/images/gallery/${product.name}/${version.name}/${folder.name}`);
      }
    }
  }
  // The original round collection predates the shared studio directory layout.
  register("round-plain", "100", "/images/9434/spin-1ct");
  for (const dir of readdirSync(join(publicDir, "images/9434"), {withFileTypes: true})) {
    if (dir.isDirectory() && /^\d+$/.test(dir.name) && dir.name !== "100") {
      register("round-plain", dir.name, "/images/9434/" + dir.name + "/spin");
    }
  }
  // A mounting mesh provides continuous rotation about both axes. Register it ahead
  // of photographic turntables for each weight that has a 3D asset.
  const models = join(publicDir, "models/solitaires-v1");
  if (existsSync(models)) {
    for (const cut of readdirSync(models, {withFileTypes:true})) {
      if (!cut.isDirectory()) continue;
      for (const file of readdirSync(join(models,cut.name))) {
        if (!/^\d+\.bin$/.test(file)) continue;
        const version = createHash("sha256").update(readFileSync(join(models,cut.name,file))).digest("hex").slice(0,12);
        const current = index[cut.name+"-plain"]?.[file.slice(0,-4)];
        if (current?.startsWith("/images/")) superseded?.add(current);
        (index[cut.name+"-plain"] ??= {})[file.slice(0,-4)] = `/models/solitaires-v1/${cut.name}/${file}?v=${version}`;
      }
    }
  }
  // A photo series can be shared by several weights. Keep it if any uses it.
  if (superseded) for (const variants of Object.values(index)) {
    for (const url of Object.values(variants)) superseded.delete(url);
  }
  return index;
}
