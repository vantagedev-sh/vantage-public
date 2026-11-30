/* Sectors list and single sector pages. */
import { LIVE } from "../../config.js";
import { eq, esc, fmtEth, fmtUsd, label, pct } from "../../lib/format.js";
import { sectorStats } from "../../data/stats.js";
import { S } from "../../state.js";
import { bar, empty, legend, notDeployed, srcTag, stat } from "../../ui/components.js";
import { player } from "../../ui/badges.js";
import { grid } from "../../ui/grid.js";
import { activityList, snapOrLoading } from "./shared.js";

export function sectorsPage() {
  const w = snapOrLoading(); if (w) return w;
  const sn = S.snap;
  return `<div class="page"><div class="intro"><div><h2>Sectors</h2><p>Each sector is its own board of 64 territories.</p></div>${srcTag(sn.source)}</div>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:20px">${sn.sectors.map(s => { const st = sectorStats(s, sn.territories, S.events);
    return `<a href="#/app/sectors/${s.slug}" class="panel" style="display:grid;grid-template-columns:1fr 120px;gap:24px;padding:20px"><div style="min-width:0"><div><span class="mono subtle" style="font-size:11px;margin-right:8px">${s.code}</span><span style="font-size:15px;font-weight:500">${esc(s.name)}</span></div><p class="subtle" style="margin-top:6px;font-size:12.5px">${esc(s.description)}</p>
    <dl class="mono" style="margin-top:20px;display:grid;grid-template-columns:1fr 1fr;gap:12px 24px;font-size:12px"><div><dt class="subtle" style="font-size:11px">Claimed</dt><dd>${pct(st.owned, st.total)}</dd></div><div><dt class="subtle" style="font-size:11px">Available</dt><dd>${st.available}</dd></div><div><dt class="subtle" style="font-size:11px">Floor</dt><dd>${st.floor !== null ? fmtEth(st.floor) + " ETH" : "—"}</dd></div><div><dt class="subtle" style="font-size:11px">Holders</dt><dd>${sn.source === "live" ? st.holders : "—"}</dd></div></dl><div style="margin-top:20px">${bar(st.owned, st.total)}</div></div>
    <div>${grid(sn, { sectorIds: [s.id], interactive: false, variant: "hero" })}</div></a>`; }).join("")}</div></div>`;
}
export function sectorPage(slug) {
  const w = snapOrLoading(); if (w) return w;
  const sn = S.snap, s = sn.sectors.find(x => x.slug === slug);
  if (!s) return `<div class="page"><div class="panel">${empty("Sector not found", "This sector doesn't exist on the configured contract.", '<a class="btn btn-secondary btn-sm" href="#/app/sectors">All sectors</a>')}</div></div>`;
  const st = sectorStats(s, sn.territories, S.events), live = sn.source === "live";
  const ranked = sn.territories.filter(t => t.sectorId === s.id && t.count > 1).sort((a, b) => b.price > a.price ? 1 : b.price < a.price ? -1 : 0).slice(0, 8);
  return `<div class="page"><nav class="subtle" style="font-size:12px;margin-bottom:16px"><a href="#/app/sectors">Sectors</a><span class="faint" style="margin:0 8px">/</span><span class="muted">${esc(s.name)}</span></nav>
  <div class="intro"><div><div style="display:flex;gap:10px;align-items:center"><span class="mono subtle" style="font-size:12px">${s.code}</span>${srcTag(sn.source)}</div><h2 style="margin-top:6px;font-size:26px">${esc(s.name)}</h2><p>${esc(s.description)}</p></div><a class="btn btn-primary" href="#/app/map?sector=${s.slug}">Open in Market Map</a></div>
  <div class="panel"><div class="stats g5">${stat("Territories", st.total)}${stat("Claimed", pct(st.owned, st.total), st.owned + " owned")}${stat("Floor (available)", st.floor !== null ? fmtEth(st.floor) : "—", "ETH")}${stat("Top price", fmtEth(st.top), "ETH")}${stat("Volume", live ? fmtUsd(st.volume) : "—", live ? st.acquisitions + " acquisitions" : "Needs live data")}</div></div>
  <div class="two" style="grid-template-columns:1.2fr 1fr">
    <div class="panel"><div class="panel-h" style="flex-wrap:wrap"><h2>Territory overview</h2>${legend(!!S.account && live)}</div><div style="padding:20px" data-sectormap="${s.slug}">${grid(sn, { sectorIds: [s.id] })}</div></div>
    <div class="stack">
      <div class="panel"><div class="panel-h"><h2>Ownership distribution</h2></div>${!live ? notDeployed("Ownership distribution") : !st.dist.length ? empty("No holders yet", "Every territory in this sector is still available.") :
        `<ul style="list-style:none;padding:20px">${st.dist.slice(0, 8).map(d => `<li style="margin-bottom:12px"><div style="display:flex;justify-content:space-between">${player(d.account)}<span class="mono tab" style="font-size:12px">${d.count} <span class="subtle">· ${pct(d.count, st.total)}</span></span></div><div style="margin-top:6px">${bar(d.count, st.dist[0].count, eq(d.account, S.account))}</div></li>`).join("")}</ul>`}</div>
      <div class="panel"><div class="panel-h"><div class="l"><h2>Most contested</h2><span class="subtle" style="font-size:11.5px">by current price</span></div></div>${!ranked.length ? empty("Nothing contested yet", "Territories rank here once they've changed hands.") :
        `<ol class="list">${ranked.map((t, i) => `<li style="display:flex;align-items:center;gap:12px;padding:10px 16px"><span class="mono subtle" style="width:16px;font-size:11px">${i + 1}</span><a class="mono" style="flex:1;font-size:12.5px" href="#/app/map?t=${t.id}">${label(s.code, t.index)}</a><span class="mono subtle" style="font-size:11.5px">${t.count}×</span><span class="mono tab r" style="width:112px;font-size:12px">${fmtEth(t.price)} ETH</span></li>`).join("")}</ol>`}</div>
    </div>
  </div>
  <div class="panel mt"><div class="panel-h"><div class="l"><h2>Recent activity</h2>${srcTag(LIVE ? "live" : "unconfigured")}</div></div>${activityList(S.events.filter(e => e.sectorId === s.id), 12)}</div></div>`;
}
