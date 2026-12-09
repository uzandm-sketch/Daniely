import {usesWorkshopPave} from "./workshop-pave";

// Registered to the native 1000 px worn plate, including the three shared hands.

export async function drawReferencePaveWorn(context: CanvasRenderingContext2D, id: string, weight: number, gold: string) {
  if (!usesWorkshopPave(id) || ![100, 150, 200, 300, 400].includes(weight) || !["yellow", "white", "rose"].includes(gold)) return;
  const shoulders = new Image();
  shoulders.decoding = "async";
  shoulders.src = `/images/reference-pave-worn-v1/${id}/${weight}/${gold}.webp`;
  await shoulders.decode();
  const scale = context.canvas.width / 1000;
  context.drawImage(shoulders, 230 * scale, 343 * scale, 350 * scale, 205 * scale);
}
