/* Derived statistics: sectors, leaderboard, portfolio. */
import { eq } from "../lib/format.js";

export function sectorStats(s, ts, evs) {
  const tiles = ts.filter(t => t.sectorId === s.id), owned = tiles.filter(t => t.owned), avail = tiles.filter(t => !t.owned);
  const dist = new Map(); for (const t of owned) if (t.owner) dist.set(t.owner, (dist.get(t.owner) || 0) + 1);
  const se = evs.filter(e => e.sectorId === s.id);
  return { total: tiles.length, owned: owned.length, available: avail.length, holders: dist.size, acquisitions: se.length, volume: se.reduce((a, e) => a + e.priceUsd, 0n),
    floor: avail.length ? avail.reduce((m, t) => t.price < m ? t.price : m, avail[0].price) : null, top: tiles.reduce((m, t) => t.price > m ? t.price : m, 0n),
    dist: [...dist.entries()].map(([account, count]) => ({ account, count })).sort((a, b) => b.count - a.count) };
}
export function leaderboard(ts, evs, metric) {
  const rows = new Map(), get = a => { const k = a.toLowerCase(); if (!rows.has(k)) rows.set(k, { account: k, owned: 0, acq: 0, value: 0n, last: null }); return rows.get(k); };
  ts.forEach(t => { if (t.owned && t.owner) get(t.owner).owned++; });
  evs.forEach(e => { const r = get(e.buyer); r.acq++; r.value += e.priceUsd; if (e.ts && (!r.last || e.ts > r.last)) r.last = e.ts; });
  const cmp = { value: (a, b) => a.value === b.value ? 0 : a.value > b.value ? -1 : 1, acquisitions: (a, b) => b.acq - a.acq, recent: (a, b) => (b.last || 0) - (a.last || 0), territories: (a, b) => b.owned - a.owned || (b.value > a.value ? 1 : -1) }[metric];
  // Wallets level on the figure being ranked share a rank: 1, 2, 2, 4.
  const figure = { value: r => r.value, acquisitions: r => r.acq, recent: r => r.last || 0, territories: r => r.owned }[metric];
  let rank = 0;
  return [...rows.values()].sort(cmp).map((r, i, all) => { if (!i || figure(r) !== figure(all[i - 1])) rank = i + 1; return { ...r, rank }; });
}
export function portfolio(acct, ts, evs) {
  const mine = ts.filter(t => eq(t.owner, acct)), last = new Map();
  evs.forEach(e => { if (eq(e.buyer, acct)) { const p = last.get(e.territoryId); if (!p || e.block > p.block) last.set(e.territoryId, e); } });
  const holdings = mine.map(t => ({ t, ev: last.get(t.id) || null }));
  const by = new Map(); mine.forEach(t => by.set(t.sectorId, (by.get(t.sectorId) || 0) + 1));
  return { holdings, cost: holdings.reduce((a, h) => a + (h.ev ? h.ev.priceUsd : 0n), 0n), current: mine.reduce((a, t) => a + t.price, 0n), bySector: [...by.entries()].sort((a, b) => b[1] - a[1]),
    history: evs.filter(e => eq(e.buyer, acct) || eq(e.previousOwner, acct)) };
}
