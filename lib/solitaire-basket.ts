// The catalogue's 1 ct mountings and round solitaire provide the reference sizes.
const cuts = new Set(["oval","pear","marquise","emerald","princess","asscher","radiant","cushion","heart"]);
const weights = new Set([150,200,300,400]);

export function hasFittedBasket(cut: string, weight: number): boolean {
  return cuts.has(cut) && weights.has(weight);
}
