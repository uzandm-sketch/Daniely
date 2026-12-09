import {productRoute} from "./round-halo-pendants";
import {currentBezelBack, byId, initial, reservedIds, validLine, withdrawnStudWeight, type Line} from "./catalog";

// This is also the stable identity of a configuration. Quantity and viewing angle
// belong to the bag and gallery respectively.
export function pieceRoute(line: Line) {
  const query = new URLSearchParams({gold: line.gold, k: String(line.karat), size: line.size});
  if (line.stoneLengthMm !== undefined) query.set("length", String(line.stoneLengthMm));
  if (line.stoneWidthMm !== undefined) query.set("mm", String(line.stoneWidthMm));
  if (line.ct !== null) query.set("ct", String(line.ct));
  return productRoute(line.id, query);
}

export function parseFavorites(value: unknown) {
  const selections = new Map<string, Line>();
  const reserved: unknown[] = [];
  for (const entry of Array.isArray(value) ? value : []) {
    const oldId = typeof entry === "string";
    const id = oldId ? entry : entry?.id;
    if (reservedIds.has(id) || (!oldId && withdrawnStudWeight(entry))) {
      reserved.push(entry);
      continue;
    }
    const product = byId(id);
    if (!product) continue;
    const line = oldId ? initial(product) : currentBezelBack(entry);
    if (validLine(line)) selections.set(pieceRoute(line), {...line, qty: 1});
  }
  return {lines: [...selections.values()], reserved};
}
