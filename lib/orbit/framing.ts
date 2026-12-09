export type Point = {x: number; y: number};
export type Framing = Point & {scale: number};
export const fit: Framing = {scale: 1, x: 0, y: 0};
export const maxZoom = 4;
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

// Points and offsets use viewport widths/heights, with the origin at its centre.
export function reframe(old: Framing, factor: number, from: Point, to = from): Framing {
  const scale = Math.max(1, Math.min(maxZoom, old.scale * factor));
  const ratio = scale / old.scale;
  const limit = (scale - 1) / 2;
  return {scale, x: clamp(to.x + (old.x - from.x) * ratio, limit),
    y: clamp(to.y + (old.y - from.y) * ratio, limit)};
}
