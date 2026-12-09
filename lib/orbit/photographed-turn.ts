import {cameraBasis, type OrbitRenderer} from "./model";
import type {Framing} from "./framing";

const frameSize = 720;
const frameCount = 144;
const tilesPerSheet = 4;
const sheetCount = frameCount / tilesPerSheet;
const fullTurn = 2 * Math.PI;
type Pose = {yaw: number; pitch: number};

// The horizontal photographs and the free-orbit mesh share this camera target.
// Outside the photographed elevation, progressively reveal the actual 3D view.
export function photographedCamera({yaw,pitch}: Pose, framing: Framing) {
  const basis = cameraBasis(yaw, pitch + .026 + .105 * Math.sin(yaw) ** 2);
  const span = 25.5;
  const framing3d = {
    scale: framing.scale * 34 / span,
    x: framing.x - (basis[1] + .8 * basis[2]) * framing.scale / span,
    y: framing.y + (basis[4] + .8 * basis[5]) * framing.scale / span,
  };
  return {basis, framing: framing3d};
}

export function createPhotographedTurn(canvas: HTMLCanvasElement, directory: string, redraw: () => void) {
  const context = canvas.getContext("2d");
  const sheets = new Map<number, HTMLImageElement>();
  const pending = new Set<number>();
  const failed = new Set<number>();
  let active = true;
  let wanted = 0;
  let painted = -1;

  function load(index: number) {
    if (sheets.has(index) || pending.has(index) || failed.has(index)) return;
    pending.add(index);
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      if (!active) return;
      pending.delete(index);
      sheets.set(index, image);
      // Keep a small neighbourhood decoded on mobile. Distant views remain in HTTP cache.
      for (const key of sheets.keys()) {
        const distance = Math.abs(key - wanted);
        if (Math.min(distance, sheetCount-distance) > 2) sheets.delete(key);
      }
      if (index === wanted) redraw();
    };
    image.onerror = () => { pending.delete(index); failed.add(index); };
    image.src = directory + "/" + index + ".webp";
  }

  return {
    draw({yaw,pitch}: Pose, framing: Framing, renderer: OrbitRenderer | null) {
      const frame = (Math.round(yaw / fullTurn * frameCount) % frameCount + frameCount) % frameCount;
      wanted = Math.floor(frame / tilesPerSheet);
      const distance = Math.abs(Math.atan2(Math.sin(pitch), Math.cos(pitch)));
      load(wanted);
      const sheet = sheets.get(wanted);
      if (sheet) {
        load((wanted + 1) % sheetCount);
        load((wanted + sheetCount - 1) % sheetCount);
      }
      // Prioritise the exact frame at all speeds; use geometry when waiting on a new sheet.
      if (!context || !sheet) {
        canvas.style.opacity = "0";
        renderer?.setTurnPhoto?.(null);
        return false;
      }
      const tile = frame % tilesPerSheet;
      const opacity = Math.max(0, Math.min(1, (.235 - distance) / .21));
      if (opacity > 0 && frame !== painted) {
        context.drawImage(sheet, (tile % 2) * frameSize, Math.floor(tile/2) * frameSize,
          frameSize, frameSize, 0, 0, frameSize, frameSize);
        painted = frame;
      }
      canvas.style.opacity = String(opacity);
      canvas.style.transform = `translate(${framing.x*100}%, ${framing.y*100}%) scale(${framing.scale})`;
      if (opacity < 1) {
        const direction = frame / frameCount * fullTurn;
        const basis = cameraBasis(direction, .026 + .105 * Math.sin(direction) ** 2);
        renderer?.setTurnPhoto?.({sheet,tile,basis});
      }
      return opacity === 1;
    },
    dispose() {
      active = false;
      sheets.clear();
      pending.clear();
    },
  };
}
