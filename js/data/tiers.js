/* Territory tiers and the daily drop. Both mirror the contract (baseWeightOf and dropAfter). */
export const TIERS = {
  core: { key: "core", name: "Core", weight: 300, count: 4, note: "the 4 centre tiles of each sector" },
  prime: { key: "prime", name: "Prime", weight: 200, count: 12, note: "the 12 tiles around the Core" },
  standard: { key: "standard", name: "Standard", weight: 100, count: 48, note: "the outer 48 tiles" }
};
export const PAIR_WEIGHT = 20;

export function tierOf(id) {
  const r = Math.floor((id % 64) / 8), c = id % 8;
  if (r >= 3 && r <= 4 && c >= 3 && c <= 4) return TIERS.core;
  if (r >= 2 && r <= 5 && c >= 2 && c <= 5) return TIERS.prime;
  return TIERS.standard;
}
/** The first 02:00 UTC strictly after `t` (seconds). */
export const dropAfter = t => Math.floor((t + 86400 - 7200) / 86400) * 86400 + 7200;
