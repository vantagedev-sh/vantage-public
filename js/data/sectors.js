/* Static sector metadata. The contract has four sectors of 64 territories, in this order. */
export const SECTOR_SIZE = 64;

export const SECTOR_META = [
  { name: "AI & Computing", slug: "ai-computing", code: "AIC", description: "Model infrastructure, compute capacity and the platforms built on top of them." },
  { name: "Semiconductors", slug: "semiconductors", code: "SEM", description: "Design, fabrication and equipment across the chip supply chain." },
  { name: "Energy", slug: "energy", code: "NRG", description: "Generation, storage and the grid that moves power to demand." },
  { name: "Healthcare", slug: "healthcare", code: "HLT", description: "Therapeutics, devices and the systems that deliver care." }
];
export function metaFor(name) {
  const k = SECTOR_META.find(m => m.name.toLowerCase() === name.toLowerCase());
  if (k) return k;
  const letters = name.replace(/[^A-Za-z]/g, "").toUpperCase();
  return { name, slug: name.toLowerCase().replace(/&/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""), code: (letters.slice(0, 3) || "SEC").padEnd(3, "X"), description: "On-chain market sector." };
}
