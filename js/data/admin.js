/* Figures for the Admin page, derived from events and contract state. */

/** What the treasury was credited, using the contract's own integer arithmetic:
 *  all of each first claim, and the 20% of each takeover fee that isn't set aside for holders. */
export function revenue(events) {
  const r = { eth: 0n, token: 0n, volumeUsd: 0n, claims: 0, takeovers: 0, wallets: new Set() };
  for (const e of events) {
    const cut = e.previousOwner ? e.fee - e.fee * 8000n / 10000n : e.paid;
    if (e.inToken) r.token += cut; else r.eth += cut;
    r.volumeUsd += e.priceUsd;
    if (e.previousOwner) r.takeovers++; else r.claims++;
    r.wallets.add(e.buyer.toLowerCase());
  }
  return r;
}

export function activityCsv(events, sectors, symbol) {
  const head = ["block", "time_utc", "territory", "type", "buyer", "previous_owner", "currency", "paid", "price_usd", "fee", "transaction"];
  const dec = (v, d) => { const s = v.toString().padStart(d + 1, "0"); return s.slice(0, -d) + "." + s.slice(-d); };
  const rows = events.map(e => {
    const s = sectors[e.sectorId];
    return [e.block, e.ts ? new Date(e.ts * 1000).toISOString() : "", s.code + "-" + String(e.territoryId - s.first + 1).padStart(2, "0"),
      e.previousOwner ? "takeover" : "claim", e.buyer, e.previousOwner || "", e.inToken ? symbol : "ETH", dec(e.paid, 18), dec(e.priceUsd, 6), dec(e.fee, 18), e.tx];
  });
  // Quote every field; the token symbol comes from a contract, so also defuse spreadsheet formulas.
  const cell = v => { const s = String(v); return '"' + (/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"'; };
  return [head, ...rows].map(r => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
