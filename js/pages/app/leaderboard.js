/* Leaderboard page. */
import { LIVE } from "../../config.js";
import { ago, esc, fmtUsd } from "../../lib/format.js";
import { leaderboard } from "../../data/stats.js";
import { S } from "../../state.js";
import { empty, notDeployed, skelRows, srcTag } from "../../ui/components.js";
import { player } from "../../ui/badges.js";
import { competition } from "./competition.js";

export function leaderboardPage() {
  const M = [["territories", "Territories owned"], ["value", "Acquisition value"], ["acquisitions", "Acquisitions"], ["recent", "Recent activity"]];
  const rows = LIVE && S.snap ? leaderboard(S.snap.territories, S.events, S.metric) : [];
  const th = (k, l) => `<th class="r" style="${S.metric === k ? "color:var(--fg)" : ""}">${l}</th>`;
  let body;
  if (!LIVE) body = notDeployed("The leaderboard");
  else if (S.loading || S.evLoading) body = skelRows(6);
  else if (S.evErr) body = empty("Couldn't load rankings", esc(S.evErr.message));
  else if (!rows.length) body = empty("No participants yet", "The first acquisition on-chain will open the leaderboard.");
  else body = `<div class="scroll-x"><table style="min-width:640px"><thead><tr><th style="width:56px">#</th><th>Participant</th>${th("territories", "Territories")}${th("acquisitions", "Acquisitions")}${th("value", "Acquisition value")}${th("recent", "Last active")}</tr></thead><tbody>${rows.map(r => `<tr><td class="mono ${r.rank <= 3 ? "lime" : "subtle"}" style="font-size:12px">${String(r.rank).padStart(2, "0")}</td><td>${player(r.account)}</td><td class="mono tab r">${r.owned}</td><td class="mono tab r">${r.acq}</td><td class="mono tab r">${fmtUsd(r.value)}</td><td class="mono r subtle">${r.last ? ago(r.last) : "—"}</td></tr>`).join("")}</tbody></table></div>`;
  return `<div class="page"><div class="intro"><div><h2>Sector competition</h2><p>Four sectors, one weekly race. Claim and connect land to move yours up.</p></div>${srcTag(LIVE ? "live" : "unconfigured")}</div>
  ${LIVE ? competition() : `<div class="panel">${notDeployed("The sector competition")}</div>`}
  <div class="intro" style="margin-top:40px"><div><h2>Player leaderboard</h2><p>Rankings computed from contract ownership and TerritoryAcquired events. Every number traces back to the chain.</p></div>${srcTag(LIVE ? "live" : "unconfigured")}</div>
  <div class="scroll-x" style="margin-bottom:16px"><div class="seg" role="tablist">${M.map(m => `<button class="${S.metric === m[0] ? "on" : ""}" data-metric="${m[0]}" role="tab" aria-selected="${S.metric === m[0]}">${m[1]}</button>`).join("")}</div></div>
  <div class="panel">${body}</div><p class="faint" style="margin-top:12px;font-size:11.5px">Acquisition value is the USD price of each purchase, whether it was paid in ETH or tokens.</p></div>`;
}
