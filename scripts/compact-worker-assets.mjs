// Vinext's public-file Set can contain the same list of filenames in thousands
// of gallery directories. Reconstruct that exact Set from shared file lists.
function expandDirectories(groups) {
  const paths = [];
  for (const [directories, files] of groups)
    for (const directory of directories)
      for (const file of files) paths.push(directory + file);
  return paths.sort();
}

export function compactWorkerAssetIndex(source, publicPaths) {
  const paths = [...publicPaths].sort();
  const csv = paths.join(",");
  if (csv.length < 100000 || paths.some(path => path.includes(","))) return source;

  // Match only the complete known public manifest in the generated Set.
  // A different Vinext encoding or additional assets leave the bundle intact.
  const needle = 'new Set(' + JSON.stringify(csv) + '.split(","))';
  const start = source.indexOf(needle);
  if (start < 0 || source.indexOf(needle, start + needle.length) >= 0) return source;

  const directories = new Map();
  for (const path of paths) {
    const slash = path.lastIndexOf("/") + 1;
    const directory = path.slice(0, slash);
    if (!directories.has(directory)) directories.set(directory, []);
    directories.get(directory).push(path.slice(slash));
  }
  const groups = new Map();
  for (const [directory, files] of directories) {
    const key = JSON.stringify(files);
    if (!groups.has(key)) groups.set(key, [[], files]);
    groups.get(key)[0].push(directory);
  }
  const data = JSON.stringify([...groups.values()]);
  const expanded = expandDirectories(JSON.parse(data));
  if (paths.length !== expanded.length || paths.some((path, i) => path !== expanded[i]))
    throw new Error("Public asset index did not round-trip");

  const compact = 'new Set((' + expandDirectories.toString() + ')(' + data + '))';
  if (compact.length >= needle.length) return source;
  return source.slice(0, start) + compact + source.slice(start + needle.length);
}
