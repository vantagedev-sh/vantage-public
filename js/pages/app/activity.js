/* Activity page. */
import { LIVE } from "../../config.js";
import { esc } from "../../lib/format.js";
import { S } from "../../state.js";
import { srcTag } from "../../ui/components.js";
import { activityList } from "./shared.js";

export function activityPage() {
  const evs = S.events.filter(e => (S.actFilter === "all" || (S.actFilter === "primary" ? !e.previousOwner : !!e.previousOwner)) && (S.actSector === "all" || e.sectorId === Number(S.actSector)));
  const f = (k, l) => `<button class="${S.actFilter === k ? "on" : ""}" data-filter="${k}">${l}</button>`;
  return `<div class="page"><div class="intro"><div><h2>Activity</h2><p>Every TerritoryAcquired event emitted by the contract, newest first. Each row links to its transaction.</p></div>${srcTag(LIVE ? "live" : "unconfigured")}</div>
  ${LIVE ? `<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-bottom:16px"><div class="seg">${f("all", "All")}${f("primary", "Primary claims")}${f("resale", "Ownership changes")}</div>
  <select data-sectorsel aria-label="Filter by sector" style="height:36px;border:1px solid var(--line);background:var(--ink-900);color:var(--fg-muted);border-radius:6px;padding:0 12px;font:12.5px var(--sans)"><option value="all">All sectors</option>${(S.snap?.sectors || []).map(s => `<option value="${s.id}" ${String(S.actSector) === String(s.id) ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select>
  <span class="mono subtle" style="margin-left:auto;font-size:11.5px">${evs.length} events</span></div>` : ""}
  <div class="panel">${activityList(evs, S.actShown)}${evs.length > S.actShown ? `<div style="border-top:1px solid var(--line);padding:12px;text-align:center"><button class="muted" data-act="more" style="font-size:12.5px">Show more</button></div>` : ""}</div></div>`;
}

