/* Helpers shared by app pages. */
import { LIVE } from "../../config.js";
import { ago, esc, fmtUsd, label } from "../../lib/format.js";
import { S } from "../../state.js";
import { empty, notDeployed, paidText, skelRows, txLink } from "../../ui/components.js";
import { player } from "../../ui/badges.js";

export function snapOrLoading() {
  if (S.snapErr) return `<div class="page"><div class="panel">${empty("Couldn't read the territory contract", esc(S.snapErr.message), '<button class="btn btn-secondary btn-sm" data-act="retry">Retry</button>')}</div></div>`;
  if (!S.snap) return `<div class="page"><span class="skel" style="height:24px;width:200px"></span><span class="skel" style="height:320px;margin-top:24px"></span></div>`;
  return null;
}
export function activityList(evs, limit, emptyTitle = "No acquisitions yet") {
  if (!LIVE) return notDeployed("Activity");
  if (S.evErr) return empty("Couldn't load on-chain activity", esc(S.evErr.message));
  if (S.evLoading) return skelRows(5);
  const rows = limit ? evs.slice(0, limit) : evs;
  if (!rows.length) return empty(emptyTitle, "Acquisitions appear here as soon as they are confirmed on-chain.");
  return `<ul class="list">${rows.map(e => { const s = S.snap?.sectors[e.sectorId]; const lbl = label(s?.code || "SEC", s ? e.territoryId - s.first : e.territoryId);
    return `<li class="act"><a class="tag" href="#/app/map?t=${e.territoryId}">${lbl}</a><div style="min-width:0;font-size:12.5px" class="muted"><div>${player(e.buyer)} ${e.previousOwner ? "acquired from " + player(e.previousOwner) : 'claimed <span class="subtle">primary</span>'}</div><div class="subtle" style="font-size:11px;margin-top:2px">${e.ts ? ago(e.ts) : "Block " + e.block} · ${txLink(e.tx)}</div></div><div class="mono tab r" style="font-size:12.5px">${paidText(e)}<div class="subtle" style="font-size:11px">${fmtUsd(e.priceUsd)}</div></div></li>`; }).join("")}</ul>`;
}

