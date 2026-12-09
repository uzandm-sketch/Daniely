import {build} from "esbuild";
import {readdir, rename, rm, writeFile} from "node:fs/promises";
import {join, relative, resolve, sep} from "node:path";

import {compactWorkerAssetIndex} from "./compact-worker-assets.mjs";

// Consolidate Vinext's compiled Worker when publishing a single-module release.
const root = resolve("dist/server");
const entry = join(root, "index.js");
const {outputFiles, metafile} = await build({
  entryPoints: [entry], bundle: true, format: "esm", platform: "neutral",
  target: "es2022", mainFields: ["module", "main"], external: ["node:*", "cloudflare:*"],
  minify: true, legalComments: "none", write: false, metafile: true,
});
const chunks = Object.keys(metafile.inputs).map(file => resolve(file))
  .filter(file => file.startsWith(root + sep) && file !== entry && file.endsWith(".js"));
const temporary = entry + ".tmp";
const sourcePublic = resolve("public");
const files = await readdir(sourcePublic, {recursive: true, withFileTypes: true});
const publicPaths = files.filter(file => file.isFile())
  .map(file => "/" + relative(sourcePublic, join(file.parentPath, file.name)).split(sep).join("/"));
await writeFile(temporary, compactWorkerAssetIndex(outputFiles[0].text, publicPaths));
await rename(temporary, entry);
await Promise.all(chunks.map(file => rm(file)));
