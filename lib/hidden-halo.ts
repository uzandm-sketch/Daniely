// Diameter of each side-facing brilliant on the hidden gallery, in millimetres.
export function hiddenHaloDiameter(carat: number) {
  return carat >= 3 ? 1 : 0.9;
}
