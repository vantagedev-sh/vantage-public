/* Deterministic sample data for preview mode. */
import { SECTOR_META } from "./sectors.js";
import { usdToWei } from "../lib/format.js";

/* The sample assumes ETH at $2,000, the same as the test price source. */
const ETH_USD = 2000000000n, BASE_USD = 2000000n;
export const withUsd = (t, priceUsd) => ({ ...t, priceUsd, price: usdToWei(priceUsd, ETH_USD) });

function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function buildPreview(seed = 7) {
  const r = mulberry32(seed), BASE = usdToWei(BASE_USD, ETH_USD), STEP = 2000, N = 64;
  const sectors = SECTOR_META.map((m, i) => ({ id: i, ...m, first: i * N, count: N, base: BASE }));
  const dens = [0.46, 0.38, 0.27, 0.21], territories = [];
  sectors.forEach((s, si) => { for (let i = 0; i < N; i++) { const owned = r() < dens[si]; const rounds = owned ? 1 + Math.floor(r() * 4) : 0; let usd = BASE_USD; for (let k = 0; k < rounds; k++) usd = usd * BigInt(10000 + STEP) / 10000n; territories.push(withUsd({ id: s.first + i, sectorId: si, index: i, owned, owner: null, count: rounds, last: 0 }, usd)); } });
  return { source: "preview", sectors, territories, feeBps: 500, stepBps: STEP, paused: false };
}
