export type PairedProduct = {
  kind: "ear" | "bracelet";
  style: "halo" | "bezel";
  cut: string;
};

const reference = /^(round|oval|pear|marquise|emerald|princess|asscher|radiant|cushion|heart)-(stud-|chain)(halo|bezel)$/;

export function pairedProduct(id: string): PairedProduct | null {
  const match = reference.exec(id);
  if (!match) return null;
  return {
    cut: match[1],
    kind: match[2] === "chain" ? "bracelet" : "ear",
    style: match[3] === "halo" ? "halo" : "bezel",
  };
}
